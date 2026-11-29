# WebMCP game controls

Open the game over HTTPS or on localhost in Chromium with `--enable-features=WebMCP`. In Chrome DevTools, **Application → WebMCP** lists the current document’s tools and lets you run them with JSON input. Browsers without WebMCP can play through the usual controls. [WebMCP specification](https://webmachinelearning.github.io/webmcp/#dom-document-modelcontext) · [Chrome DevTools guide](https://developer.chrome.com/docs/devtools/application/webmcp)

| Tool | Input | Result |
|---|---|---|
| `singedterra_state` | `{}` | Game surface and currently available actions. The lobby reports its visible scenario selection. Local practice reports phase, round, turn, actor, angle and power. |
| `singedterra_action` | `{"action":"aim_left"}` | Activates one available game control and returns the resulting snapshot. |
| `singedterra_campaign_state` | `{}` | Last Stand phase (`loading`, `ready` or `error`), focus (`canvas`, `return`, `retry` or `none`) and available actions. |
| `singedterra_campaign_action` | `{"action":"next"}` | Uses Last Stand’s keyboard navigation or Return control and reports the resulting shell state. |

Start an artillery test with `start_practice`. That match and its rematches are unscored, including when a player is signed in. Matches started by hand keep their normal progression and remain under player control.

Read `availableActions` before acting. The game checks the named control against the screen at the moment the call arrives. A splash, briefing, menu, portrait orientation or opponent’s turn can change which controls are available. An unavailable action or unexpected input rejects the call. After a launch, shot or navigation, read again when the screen changes. Each document owns its own tool names.

## Try a practice turn

1. Call `singedterra_state`. At the splash, use `dismiss_splash` and wait for `surface: "lobby"`.
2. Choose `open_skirmishes`. On compact screens, use `open_modes` first. Choosing Skirmishes or Campaigns keeps the Modes sheet open, so use `close_modes` to reach the chosen workspace. Use `select_first_salvo` for the guided duel or `select_crosswind_range` for a repeatable operation with seed 42. Check `selection` before `start_practice`.
3. Use `enter_battle` if the briefing appears. On your turn, try `aim_left` or `power_up`, check the readings, then `fire`. The phase changes from `player-turn` as the shot resolves.
4. Use `open_menu` when available. If Match is collapsed, use `open_match_ledger` first. The menu offers `resume` and `return_to_lobby`.

To reach Last Stand, choose `open_campaigns` in the lobby, close the Modes sheet if it is open, and use `launch_last_stand`. Discover the campaign tools on the new page. Once ready, `next` and `previous` move the Unity keyboard selection. Press **Enter** using normal keyboard input to activate the selected Unity control. `return` uses the normal Return to Campaigns control, including the campaign’s save checks. Navigation can replace the calling document before its response arrives. Check the destination URL and discover the new page’s tools before retrying.

## Run the browser checks

From the repository root, run the production-browser tests with the pinned Playwright installation.

```sh
npm run test:e2e -- e2e/webmcp.spec.ts --project=desktop-fine
```

Set `E2E_LIVE_URL` to run the same checks against an already-served candidate. To inspect that build directly, run this ES module from the repository root. It defaults to the local production preview. [Playwright WebMCP reference](https://playwright.dev/docs/api/class-webmcp)

```js
import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({ args: ['--enable-features=WebMCP'] });
try {
  const page = await browser.newPage();
  await page.goto(process.env.E2E_LIVE_URL ?? 'http://localhost:4173/');
  await expect.poll(async () => (await page.webmcp.tools()).map(tool => tool.name)).toContain('singedterra_state');
  console.log(await page.webmcp.callTool('singedterra_state', {}));
} finally {
  await browser.close();
}
```
