import { QUICK_OPERATIONS } from '../client/quickOperations';
import type { ApplicationSurfaceState } from '../ui/ApplicationSurface';

export interface LocalBattle {
  readonly phase: string;
  readonly round: number;
  readonly turn: number;
  readonly actor: 'player' | 'cpu';
  readonly angle: number;
  readonly power: number;
  readonly canAim: boolean;
}

interface GameAccess {
  surface(): ApplicationSurfaceState;
  localBattle(): LocalBattle | null;
  startPractice(control: HTMLElement): void;
}

const lobbyControls = {
  open_modes: 'button.command-center__modes-trigger',
  close_modes: 'button.command-center__modes-close',
  open_skirmishes: 'button[data-command-category="skirmishes"]',
  open_campaigns: 'button[data-command-category="campaigns"]',
  ...Object.fromEntries(QUICK_OPERATIONS.map(({ id }) => [
    'select_' + id.replaceAll('-', '_'), `button[data-command-item="${id}"]`,
  ])),
  start_practice: 'button[data-local-practice-launch]',
  launch_last_stand: 'a[data-command-action="launch-last-stand"]',
};

const battleControls = {
  enter_battle: 'button[data-first-salvo-enter]',
  open_menu: 'button.st-hud__menu',
  open_match_ledger: 'button[data-ui="match-drawer-toggle"][aria-expanded="false"]',
  close_match_ledger: 'button.st-hud__match-drawer-close',
  resume: 'button[data-command-menu-action="resume"]',
  return_to_lobby: 'button[data-command-menu-action="return-to-lobby"], button[data-terminal-menu]',
};

const shotControls = {
  aim_left: 'button[data-battle-console-target-key="angle-decrease"]',
  aim_right: 'button[data-battle-console-target-key="angle-increase"]',
  power_down: 'button[data-battle-console-target-key="power-decrease"]',
  power_up: 'button[data-battle-console-target-key="power-increase"]',
  fire: 'button[data-battle-console-target-key="fire"]',
};

const actionNames = ['dismiss_splash', ...Object.keys(lobbyControls), ...Object.keys(battleControls), ...Object.keys(shotControls)];

interface Snapshot extends Partial<Omit<LocalBattle, 'canAim'>> {
  surface: 'splash' | 'orientation' | 'lobby' | 'launching' | 'battle';
  selection?: string;
  availableActions: string[];
}

export interface GameTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: { readOnlyHint: boolean; debugging: boolean };
  execute(input: unknown): Snapshot;
}

interface GameDocument extends Document {
  readonly modelContext?: {
    registerTool(tool: GameTool, options: { signal: AbortSignal }): Promise<void>;
  };
}

function visible(element: HTMLElement): boolean {
  return !element.closest('[hidden], [inert], [aria-hidden="true"]')
    && element.checkVisibility({ visibilityProperty: true });
}

function controlsIn(root: HTMLElement, selectors: Record<string, string>): Map<string, HTMLElement> {
  // A dialog can cover an otherwise enabled control, including the compact Modes sheet.
  const modals = root.querySelectorAll<HTMLElement>('[aria-modal="true"]');
  const owner = Array.from(modals).filter(visible).at(-1) ?? root;
  const controls = new Map<string, HTMLElement>();
  for (const [action, selector] of Object.entries(selectors)) {
    const control = Array.from(owner.querySelectorAll<HTMLElement>(selector))
      .find(element => visible(element) && !element.matches(':disabled, [aria-disabled="true"]'));
    if (control) controls.set(action, control);
  }
  return controls;
}

interface Scene {
  snapshot: Snapshot;
  controls: Map<string, HTMLElement>;
}

function readScene(doc: Document, game: GameAccess): Scene {
  const splash = doc.getElementById('st-splash');
  if (splash && visible(splash)) {
    const controls = new Map<string, HTMLElement>();
    if (!splash.classList.contains('st-splash--out')) controls.set('dismiss_splash', splash);
    return { snapshot: { surface: 'splash', availableActions: [...controls.keys()] }, controls };
  }
  const orientation = doc.getElementById('portrait-warn');
  if (orientation && visible(orientation)) {
    return { snapshot: { surface: 'orientation', availableActions: [] }, controls: new Map() };
  }

  const surface = game.surface();
  let controls = new Map<string, HTMLElement>();
  const snapshot: Snapshot = { surface: surface === 'pregame' ? 'lobby' : surface, availableActions: [] };
  if (surface === 'pregame') {
    const lobby = doc.getElementById('lobby');
    if (lobby) {
      controls = controlsIn(lobby, lobbyControls);
      const mount = lobby.querySelector<HTMLElement>('[data-command-workspace-mount]');
      const selected = mount?.dataset['commandItem'];
      if (mount && visible(mount) && (selected === 'last-stand' || QUICK_OPERATIONS.some(({ id }) => id === selected))) {
        snapshot.selection = selected;
      }
    }
  } else if (surface === 'battle') {
    const root = doc.getElementById('app');
    const battle = game.localBattle();
    if (root && battle) {
      const { canAim, ...readings } = battle;
      Object.assign(snapshot, readings);
      controls = controlsIn(root, canAim ? { ...battleControls, ...shotControls } : battleControls);
    }
  }
  snapshot.availableActions = [...controls.keys()];
  return { snapshot, controls };
}

function objectInput(input: unknown): input is Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input);
}

/** Register once per game document. The normal UI remains the owner of every action. */
export async function registerGameTools(doc: GameDocument, game: GameAccess): Promise<void> {
  const registration = new AbortController();
  const options = { signal: registration.signal };
  try {
    const registry = doc.modelContext;
    if (typeof registry?.registerTool !== 'function') return;
    await registry.registerTool({
      name: 'singedterra_state',
      description: 'Read the current game screen, local duel readings, and actions available to the player now.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, debugging: true },
      execute(input) {
        if (!objectInput(input) || Object.keys(input).length !== 0) throw new Error('Expected an empty object.');
        return readScene(doc, game).snapshot;
      },
    }, options);
    await registry.registerTool({
      name: 'singedterra_action',
      description: 'Activate one available player control. Read singedterra_state again after a launch, shot, or navigation.',
      inputSchema: {
        type: 'object', properties: { action: { type: 'string', enum: actionNames } },
        required: ['action'], additionalProperties: false,
      },
      annotations: { readOnlyHint: false, debugging: true },
      execute(input) {
        if (!objectInput(input) || Object.keys(input).length !== 1 || !Object.hasOwn(input, 'action')
          || typeof input['action'] !== 'string') throw new Error('Expected an object with one action name.');
        const target = readScene(doc, game).controls.get(input['action']);
        if (!target) throw new Error('Action unavailable. Read singedterra_state for the current controls.');
        if (input['action'] === 'start_practice') game.startPractice(target);
        else target.click();
        return readScene(doc, game).snapshot;
      },
    }, options);
  } catch (error) {
    registration.abort();
    console.warn('Game WebMCP tools could not be registered.', error);
  }
}
