// Which build is running: the full game or the Steam demo. Both run the same
// code; the Electron host reports the edition (see electron/main.cjs), and in a
// browser it can be forced with ?edition=demo.
const params = new URLSearchParams(globalThis.location?.search || '');

export const EDITION = globalThis.window?.toastHost?.edition || params.get('edition') || 'full';
export const IS_DEMO = EDITION === 'demo';

// The Steam Playtest (App 5444820) is the full game with the demo's content:
// first DEMO_LEVEL_COUNT levels and Wishlist instead of Endless. Set by
// electron/main.cjs for playtest builds; ?playtest=1 in a browser.
export const IS_PLAYTEST = EDITION === 'full'
  && (globalThis.window?.toastHost?.playtest === true || params.get('playtest') === '1');
export const DEMO_CONTENT_ONLY = IS_DEMO || IS_PLAYTEST;

// The demo ships only the first story levels. New levels added later stay
// full-game only automatically.
export const DEMO_LEVEL_COUNT = 20;

// Steam App ID of the FULL game (the wishlist target). Fill in once Steamworks
// assigns it; until then the button opens a store search.
export const FULL_GAME_STEAM_APP_ID = '5404590';

export function openStorePage() {
  const host = globalThis.window?.toastHost;
  if (typeof host?.openStorePage === 'function') {
    host.openStorePage(FULL_GAME_STEAM_APP_ID);
    return;
  }
  const url = FULL_GAME_STEAM_APP_ID
    ? `https://store.steampowered.com/app/${FULL_GAME_STEAM_APP_ID}/`
    : 'https://store.steampowered.com/search/?term=Toast%20Flipper';
  window.open(url, '_blank', 'noopener');
}
