import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerGameTools } from './gameTools';
import type { GameTool, LocalBattle } from './gameTools';

describe('the game WebMCP adapter', () => {
  const tools = new Map<string, GameTool>();
  let battle: LocalBattle | null = null;

  function mount(surface: 'pregame' | 'battle' = 'pregame') {
    Object.defineProperty(document, 'modelContext', {
      configurable: true,
      value: { registerTool(tool: GameTool) { tools.set(tool.name, tool); } },
    });
    // jsdom has no layout. The browser suite exercises computed visibility on both surfaces.
    Object.defineProperty(HTMLElement.prototype, 'checkVisibility', {
      configurable: true, value: () => true,
    });
    return registerGameTools(document, { surface: () => surface, localBattle: () => battle, startPractice: control => control.click() });
  }

  afterEach(() => {
    Reflect.deleteProperty(document, 'modelContext');
    Reflect.deleteProperty(HTMLElement.prototype, 'checkVisibility');
    tools.clear();
    battle = null;
    document.body.replaceChildren();
  });

  it('rejects invalid or stale inputs without activating covered controls', async () => {
    document.body.innerHTML = '<div id="lobby"><button data-local-practice-launch>Start</button></div>';
    await mount();
    const launch = vi.fn();
    document.querySelector('button')!.addEventListener('click', launch);
    const action = tools.get('singedterra_action')!;
    const state = tools.get('singedterra_state')!;
    expect(state.execute({})).toMatchObject({ surface: 'lobby', availableActions: ['start_practice'] });
    expect(() => state.execute({ room: 'private' })).toThrow();
    for (const input of [null, [], {}, { action: 'unknown' }, { action: 'start_practice', extra: 1 }]) {
      expect(() => action.execute(input)).toThrow();
    }
    document.querySelector('#lobby')!.insertAdjacentHTML('beforeend', '<section role="dialog" aria-modal="true">Settings</section>');
    expect(() => action.execute({ action: 'start_practice' })).toThrow();
    expect(launch).not.toHaveBeenCalled();
  });

  it('only forwards an enabled control for the current local human turn', async () => {
    document.body.innerHTML = '<div id="app"><button data-battle-console-target-key="fire">Fire</button></div>';
    await mount('battle');
    const button = document.querySelector('button')!;
    const fire = vi.fn();
    button.addEventListener('click', fire);
    const action = () => tools.get('singedterra_action')!.execute({ action: 'fire' });
    expect(action).toThrow();
    battle = { phase: 'player-turn', turn: 3, round: 1, actor: 'player', angle: 45, power: 50, canAim: false };
    expect(action).toThrow();
    battle = { ...battle, canAim: true };
    button.disabled = true;
    expect(action).toThrow();
    button.disabled = false;
    action();
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it('withdraws its own tool if the browser rejects the second registration', async () => {
    const registrations: string[] = [];
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      Object.defineProperty(document, 'modelContext', {
        configurable: true,
        value: { async registerTool(tool: GameTool, { signal }: { signal: AbortSignal }) {
          if (registrations.length) throw new Error('Unavailable');
          registrations.push(tool.name);
          signal.addEventListener('abort', () => { registrations.pop(); });
        } },
      });
      await registerGameTools(document, { surface: () => 'pregame', localBattle: () => null, startPractice: vi.fn() });
      expect(warn).toHaveBeenCalledOnce();
      expect(registrations).toEqual([]);
    } finally {
      warn.mockRestore();
    }
  });
});
