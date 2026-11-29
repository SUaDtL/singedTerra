import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { isAbsolute } from 'node:path';

const GAME_STATE = 'singedterra_state';
const GAME_ACTION = 'singedterra_action';
const CAMPAIGN_STATE = 'singedterra_campaign_state';
const CAMPAIGN_ACTION = 'singedterra_campaign_action';

function predatesWebMcp() {
  const dir = process.env['LAST_STAND_ROLLBACK_GIT_DIR'];
  if (!dir) return false;
  const sha = process.env['CANDIDATE_SOURCE_SHA'];
  if (!isAbsolute(dir) || !sha?.match(/^[0-9a-f]{40}$/)) throw new Error('Incomplete rollback source identity');
  const git = (...args: string[]) => execFileSync('git', ['--git-dir', dir, ...args], { encoding: 'utf8' }).trim();
  if (git('rev-parse', '--is-bare-repository') !== 'true' || git('rev-parse', '--verify', 'HEAD^{commit}') !== sha) {
    throw new Error('Rollback reference does not match the verified candidate');
  }
  const marker = git('for-each-ref', '--format=%(objectname) %(refname)', 'refs/qualification/pre-webmcp');
  if (!marker) return false;
  if (marker !== sha + ' refs/qualification/pre-webmcp' || git('ls-tree', 'HEAD', '--', 'client/src/webmcp/gameTools.ts')) {
    throw new Error('Invalid pre-WebMCP rollback reference');
  }
  return true;
}

const legacyRollback = predatesWebMcp();

function state(page: Page) {
  return page.webmcp.callTool(GAME_STATE, {});
}

function act(page: Page, action: string) {
  return page.webmcp.callTool(GAME_ACTION, { action });
}

async function openMenu(page: Page) {
  const { availableActions } = await state(page);
  if (!availableActions.includes('open_menu')) {
    expect(availableActions).toContain('open_match_ledger');
    await act(page, 'open_match_ledger');
  }
  await act(page, 'open_menu');
}

async function discover(page: Page, stateTool: string, actionTool: string) {
  await expect.poll(async () => (await page.webmcp.tools()).map(tool => tool.name).sort())
    .toEqual([actionTool, stateTool].sort());
  const tools = await page.webmcp.tools();
  expect(tools.find(tool => tool.name === stateTool)).toMatchObject({
    annotations: { readOnly: true }, inputSchema: { type: 'object' },
  });
  expect(tools.find(tool => tool.name === actionTool)).toMatchObject({
    inputSchema: { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] },
  });
}

async function navigateByTool(page: Page, tool: string, action: string, destination: URL) {
  await Promise.all([
    page.waitForURL(destination.href, { waitUntil: 'commit' }),
    page.webmcp.callTool(tool, { action }).catch(error => {
      // A successful navigation can destroy the invoking document before its native reply arrives.
      if (!(error instanceof Error && error.message.includes('Execution context was destroyed, most likely because of a navigation'))) {
        throw error;
      }
    }),
  ]);
}

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop-fine', 'The desktop project owns native protocol coverage.');
});

function chromiumWithWebMCP(mode: 'enable' | 'disable') {
  return test.extend({
    launchOptions: async ({ launchOptions }, use) => {
      await use({
        ...launchOptions,
        args: [...(launchOptions.args ?? []), `--${mode}-features=WebMCP`],
      });
    },
  });
}

const enabled = chromiumWithWebMCP('enable');
const disabled = chromiumWithWebMCP('disable');
const packagedUnity = enabled.extend({
  launchOptions: async ({ launchOptions, playwright }, use) => {
    // Hosted setup grants user namespaces to this exact full Chromium executable.
    // Only the running Unity player needs software WebGL 2 on hosted Linux.
    const renderer = process.platform === 'linux' ? ['--use-gl=angle', '--use-angle=swiftshader'] : [];
    await use({
      ...launchOptions,
      args: [...(launchOptions.args ?? []), ...renderer],
      executablePath: playwright.chromium.executablePath(),
      chromiumSandbox: true,
      ...(process.env['E2E_DENY_EXTERNAL_NETWORK'] === '1' && {
        proxy: { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1,[::1]' },
      }),
    });
  },
  page: async ({ page, playwright }, use) => {
    if (process.env['E2E_DENY_EXTERNAL_NETWORK'] === '1') {
      await page.goto('chrome://version/');
      await expect(page.locator('#executable_path')).toHaveText(playwright.chromium.executablePath());
      const args = await page.locator('#command_line').innerText();
      expect(args).toContain('--proxy-server=http://127.0.0.1:9');
      expect(args).not.toMatch(/--(?:no-sandbox|disable-namespace-sandbox|disable-seccomp-filter-sandbox|disable-setuid-sandbox|single-process)\b/);
    }
    await use(page);
  },
});

enabled.describe('WebMCP enabled', () => {
  if (legacyRollback) return;
  enabled('discovers the production game and plays a local practice turn', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('#st-splash')).toBeVisible();
    await discover(page, GAME_STATE, GAME_ACTION);

    const splash = await state(page);
    expect(splash).toMatchObject({ surface: 'splash', availableActions: ['dismiss_splash'] });
    await expect(act(page, 'fire')).rejects.toThrow();
    await expect(page.webmcp.callTool(GAME_ACTION, { action: 'dismiss_splash', extra: true })).rejects.toThrow();
    await expect(page.webmcp.callTool(GAME_STATE, { extra: true })).rejects.toThrow();
    expect(await state(page)).toEqual(splash);
    await expect(page.locator('#st-splash')).toBeVisible();

    await act(page, 'dismiss_splash');
    await expect.poll(() => state(page)).toMatchObject({ surface: 'lobby' });
    await expect(act(page, 'create_room')).rejects.toThrow();
    await act(page, 'open_skirmishes');
    expect(await act(page, 'select_crosswind_range')).toMatchObject({ selection: 'crosswind-range' });
    expect(await act(page, 'select_standard')).toMatchObject({ selection: 'standard' });
    await expect(page.locator('[data-command-item="standard"][aria-current="true"]:visible')).toHaveCount(1);
    expect(await act(page, 'select_first_salvo')).toMatchObject({ selection: 'first-salvo' });
    await expect(page.getByRole('button', { name: 'Start First Salvo', exact: true })).toBeVisible();
    await act(page, 'start_practice');
    const briefing = page.getByRole('dialog', { name: 'First salvo briefing' });
    await expect(briefing).toBeVisible();
    await expect.poll(() => state(page)).toMatchObject({ availableActions: expect.arrayContaining(['enter_battle']) });
    await expect(act(page, 'fire')).rejects.toThrow();
    await expect(briefing).toBeVisible();
    await act(page, 'enter_battle');
    await expect(briefing).toBeHidden();
    await expect.poll(() => state(page)).toMatchObject({
      surface: 'battle', phase: 'player-turn',
      availableActions: expect.arrayContaining(['aim_left', 'aim_right', 'power_up', 'power_down', 'fire']),
    });

    const opening = await state(page);
    expect(opening).toEqual({
      surface: 'battle', phase: 'player-turn', actor: 'player',
      round: expect.any(Number), turn: expect.any(Number),
      angle: expect.any(Number), power: expect.any(Number), availableActions: expect.any(Array),
    });
    const angle = page.locator('[data-semantic-key="node:output:Angle:43"]');
    const power = page.locator('[data-semantic-key="node:output:Power:52"]');
    await expect(angle).toHaveText(`${opening.angle}°`);
    await expect(power).toHaveText(String(opening.power));
    await act(page, 'aim_left');
    await expect(angle).not.toHaveText(`${opening.angle}°`);
    await expect.poll(async () => (await state(page)).angle).toBe(parseInt(await angle.innerText(), 10));
    await act(page, 'aim_right');
    await expect(angle).toHaveText(`${opening.angle}°`);
    await act(page, 'power_up');
    await expect(power).not.toHaveText(String(opening.power));
    await expect.poll(async () => (await state(page)).power).toBe(Number(await power.innerText()));
    await act(page, 'power_down');
    await expect(power).toHaveText(String(opening.power));

    await openMenu(page);
    const menu = page.getByRole('dialog', { name: 'Command Menu' });
    await expect(menu).toBeVisible();
    const paused = await state(page);
    expect(paused.availableActions).toEqual(expect.arrayContaining(['resume', 'return_to_lobby']));
    expect(paused.availableActions).not.toContain('fire');
    await expect(act(page, 'fire')).rejects.toThrow();
    expect(await state(page)).toEqual(paused);
    await expect(menu).toBeVisible();
    await act(page, 'resume');
    await expect(menu).toBeHidden();
    await expect.poll(async () => (await state(page)).availableActions).toContain('fire');

    const shot = await act(page, 'fire');
    expect(shot.surface).toBe('battle');
    await expect(page.locator('[data-battle-console-surface]')).toHaveAttribute('data-battle-console-phase', /firing|resolving/);
    await expect.poll(async () => (await state(page)).phase).toMatch(/^(firing|resolving)$/);
    await expect(act(page, 'fire')).rejects.toThrow();
    await openMenu(page);
    await act(page, 'return_to_lobby');
    await expect.poll(() => state(page)).toMatchObject({ surface: 'lobby' });
    await expect(page.locator('#lobby')).toBeVisible();
    await expect(act(page, 'fire')).rejects.toThrow();
  });

  enabled('transfers tool ownership to the Last Stand document and back', async ({ page }) => {
    // Hold the engine download so the real shell remains in its loading phase until Return.
    await page.route('**/last-stand/Build/*.wasm', () => {});
    await page.goto('./');
    const entry = page.url();
    await discover(page, GAME_STATE, GAME_ACTION);
    await act(page, 'dismiss_splash');
    await expect.poll(() => state(page)).toMatchObject({ surface: 'lobby' });
    await act(page, 'open_campaigns');
    await expect(page.getByRole('link', { name: /launch last stand/i })).toBeVisible();
    await navigateByTool(page, GAME_ACTION, 'launch_last_stand', new URL('last-stand/', entry));
    await discover(page, CAMPAIGN_STATE, CAMPAIGN_ACTION);
    const loading = await page.webmcp.callTool(CAMPAIGN_STATE, {});
    expect(loading).toMatchObject({ surface: 'last-stand', phase: 'loading', availableActions: ['return'] });
    await expect(page.webmcp.callTool(CAMPAIGN_ACTION, { action: 'next' })).rejects.toThrow();
    await expect(act(page, 'fire')).rejects.toThrow();
    expect(await page.webmcp.callTool(CAMPAIGN_STATE, {})).toEqual(loading);
    await expect(page.getByRole('link', { name: 'Return to Campaigns' })).toBeVisible();
    await navigateByTool(page, CAMPAIGN_ACTION, 'return', new URL('#campaigns/last-stand', entry));
    await discover(page, GAME_STATE, GAME_ACTION);
    await expect(page.webmcp.callTool(CAMPAIGN_STATE, {})).rejects.toThrow();
  });

  packagedUnity('the first ready keyboard action reaches the packaged Unity scene and Return leaves it', { tag: '@last-stand' }, async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('last-stand/');
    const campaigns = new URL('../#campaigns/last-stand', page.url());
    await discover(page, CAMPAIGN_STATE, CAMPAIGN_ACTION);
    const campaignState = () => page.webmcp.callTool(CAMPAIGN_STATE, {});
    const campaignAction = (action: string) => page.webmcp.callTool(CAMPAIGN_ACTION, { action });
    await expect.poll(campaignState, { timeout: 60_000, intervals: [100] }).toMatchObject({
      phase: 'ready', availableActions: expect.arrayContaining(['next', 'previous', 'return']),
    });

    const returnLink = page.getByRole('link', { name: 'Return to Campaigns' });
    await returnLink.focus();
    expect((await campaignState()).focus).toBe('return');
    expect((await campaignAction('next')).focus).toBe('canvas');
    await expect(page.locator('#unity-canvas')).toBeFocused();
    // Only Unity knows which item is first. Stepping back must cross its boundary to the native link.
    expect((await campaignAction('previous')).focus).toBe('return');
    await expect(returnLink).toBeFocused();
    await navigateByTool(page, CAMPAIGN_ACTION, 'return', campaigns);
    await discover(page, GAME_STATE, GAME_ACTION);
  });
});

if (legacyRollback) {
  packagedUnity('pre-WebMCP rollback loads the playable Unity scene and returns to Campaigns', { tag: '@last-stand' }, async ({ page }) => {
    test.setTimeout(90_000);
    await Promise.all([
      page.waitForEvent('console', { timeout: 60_000, predicate: message => {
        const text = message.text();
        if (!text.startsWith('ST_LS_STATE ')) return false;
        const state = JSON.parse(text.slice('ST_LS_STATE '.length));
        return state.action === 'ready' && state.phase === 'garage' && state.saveState === 'ready';
      } }),
      page.goto('last-stand/'),
    ]);
    const campaigns = new URL('../#campaigns/last-stand', page.url());
    await page.getByRole('link', { name: 'Return to Campaigns' }).click();
    await expect(page).toHaveURL(campaigns.href);
    await expect(page.locator('#lobby')).toBeVisible();
  });
}

disabled('plays First Salvo with ordinary controls when WebMCP is unavailable', async ({ page }) => {
  await page.goto('./');
  expect(await page.evaluate(() => 'modelContext' in document)).toBe(false);
  await page.locator('#st-splash').click();
  await page.getByRole('button', { name: 'Start First Salvo', exact: true }).click();
  const briefing = page.getByRole('dialog', { name: 'First salvo briefing' });
  await briefing.getByRole('button', { name: 'Enter battle', exact: true }).click();
  await expect(briefing).toBeHidden();
  await page.getByRole('button', { name: 'Fire Baby Missile', exact: true }).click();
  await expect(page.locator('[data-battle-console-surface]')).toHaveAttribute('data-battle-console-phase', /firing|resolving/);
});
