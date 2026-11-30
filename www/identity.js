import { guestName } from './player-names.js';
import { IS_DEV } from './dev-flags.js';

// Who the player is online. Every id is "<platform>:<id>" and the display name
// always comes from the platform, never typed by the player.
//
//   anon:<uuid>    dev only (npm run dev / localhost), for testing without a
//                  platform account — named Guest-1234. Release builds have no
//                  guests: without a platform login the player is "none" (no
//                  credentials) and can only read leaderboards and levels.
//   steam:<id64>   set by steam-login.js after the worker checked a Steam login
//                  ticket; Steam persona name and avatar
//   gplay:/gc:     later: Play Games / Game Center
//
// A platform provider plugs in through setPlatformIdentity with what its login
// returned; the rest of the game only uses getIdentity().

// Stored under a toast_toss_* key so save-sync keeps it in save.json (and
// Steam Cloud) with the progress.
const PLAYER_STORAGE_KEY = 'toast_toss_online_player';

function randomId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

// Guests exist only while developing; the live server refuses them too.
export const GUESTS_ALLOWED = IS_DEV;

const NO_IDENTITY = Object.freeze({ platform: 'none', id: null, name: 'Player', avatar: null, credentials: null });

function savedIdentity() {
  try {
    const saved = JSON.parse(localStorage.getItem(PLAYER_STORAGE_KEY) || 'null');
    if (saved && typeof saved.id === 'string' && typeof saved.token === 'string') {
      // Saves from before platform ids stored the bare uuid.
      if (!saved.id.includes(':')) {
        saved.id = `anon:${saved.id}`;
        localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(saved));
      }
      return saved;
    }
  } catch {
    // Fall through and create a fresh identity.
  }
  if (!GUESTS_ALLOWED) return null;
  const created = { id: `anon:${randomId()}`, token: `${randomId()}-${randomId()}` };
  try {
    localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(created));
  } catch {
    // Without storage the identity lasts for this session only.
  }
  return created;
}

let cached = null;

export function getIdentity() {
  if (cached) return cached;
  const saved = savedIdentity();
  const platform = saved ? saved.id.slice(0, saved.id.indexOf(':')) : 'none';
  // A guest left in an older release save is ignored, not used online.
  if (!saved || (platform === 'anon' && !GUESTS_ALLOWED)) {
    cached = NO_IDENTITY;
    return cached;
  }
  cached = Object.freeze({
    platform,
    id: saved.id,
    name: (platform !== 'anon' && saved.name) || guestName(saved.id),
    avatar: saved.avatar || null,
    // What the worker checks on every write.
    credentials: Object.freeze({ playerId: saved.id, token: saved.token }),
  });
  return cached;
}

// True when the player may write to the server (times, levels, likes).
export function canUseOnline() {
  return Boolean(getIdentity().credentials);
}

// The player logged in with a platform account: { id, token, name, avatar }.
export function setPlatformIdentity(player) {
  try {
    localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(player));
    cached = null;
  } catch {
    // Without storage this session keeps the identity it has.
  }
  return getIdentity();
}
