// Developer-only switches. Electron passes them from `npm run dev -- <flag>`
// (see electron/main.cjs); in a browser on localhost they come from the URL.
// Packaged builds never set any of them.
//
//   --unlock-all    / ?unlock=all     every level playable, every skin owned
//   --local-server  / ?server=local   use `wrangler dev` (leaderboard-server/)
//                                     instead of the live server
const host = globalThis.window?.toastHost;
const params = new URLSearchParams(globalThis.location?.search || '');
const isLocalPage = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(globalThis.location?.hostname || '');

export const IS_DEV = host ? host.dev === true : false;
const toastMods = (() => { try { return JSON.parse(localStorage.getItem('toastmods_settings_v1') || '{}'); } catch { return {}; } })();
export const UNLOCK_ALL = IS_DEV && (host?.unlockAll === true || params.get('unlock') === 'all');
export const TOASTMODS_ALL_SKINS = toastMods.skins === true;
export const TOASTMODS_ALL_LEVELS = toastMods.levels === true;
export const TOASTMODS_SUPER_HARD = toastMods.superHard === true;
export const USE_LOCAL_SERVER = IS_DEV && (host?.localServer === true || params.get('server') === 'local');


