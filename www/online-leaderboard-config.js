import { USE_LOCAL_SERVER } from './dev-flags.js';

// Global leaderboard server (Cloudflare Worker in leaderboard-server/). It also
// relays race rooms and hosts community levels.
// Leave url empty to use only the local device leaderboard.
export const ONLINE_LEADERBOARD_CONFIG = Object.freeze({
  // Own domain: *.workers.dev is blocked in mainland China. The workers.dev
  // address stays live for older builds (workers_dev in leaderboard-server/wrangler.jsonc).
  url: 'https://api.lonosgames.com',
  // `npx.cmd wrangler@4 dev` in leaderboard-server/, used with --local-server.
  localUrl: 'http://127.0.0.1:8787',
});

export const ONLINE_SERVER_URL = String(
  (USE_LOCAL_SERVER ? ONLINE_LEADERBOARD_CONFIG.localUrl : ONLINE_LEADERBOARD_CONFIG.url) || '',
).replace(/\/+$/, '');
