// The Steam side of the achievements in achievements.js. electron/main.cjs
// grants the API names in its GAME_ACHIEVEMENTS list and refuses any other.
import { ACHIEVEMENTS } from './achievements.js';

// Achievement key → its API name in Steamworks.
export const STEAM_ACHIEVEMENTS = Object.freeze(Object.fromEntries(
  Object.values(ACHIEVEMENTS).map((achievement) => [achievement.key, achievement.steamId]),
));

const ALLOWED_ACHIEVEMENTS = new Set(Object.values(STEAM_ACHIEVEMENTS));

// Steamworks is exposed by the Electron preload, never imported into the
// browser renderer. The game remains playable when that optional bridge is
// absent (for example, in the web preview).
export class SteamAchievements {
  constructor() {
    this.requested = new Set();
  }

  unlock(achievementId) {
    if (!ALLOWED_ACHIEVEMENTS.has(achievementId) || this.requested.has(achievementId)) return false;

    const bridge = globalThis.window?.toastSteam;
    if (typeof bridge?.unlockAchievement !== 'function') return false;

    this.requested.add(achievementId);
    try {
      const result = bridge.unlockAchievement(achievementId);
      if (result === false) {
        this.requested.delete(achievementId);
        return false;
      }
      if (result && typeof result.then === 'function') {
        result.then((granted) => {
          if (granted === false) this.requested.delete(achievementId);
        }, () => this.requested.delete(achievementId));
      }
      return true;
    } catch {
      this.requested.delete(achievementId);
      return false;
    }
  }
}
