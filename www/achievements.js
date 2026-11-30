// Achievements. Each pays its crumbs once (claimed in rewards.js under
// 'ach:<key>', so it rides along in the save and Steam Cloud) and unlocks the
// Steam achievement of the same name when the Steam bridge is there.
// steamId: the API name in Steamworks (defaults to the key). electron/main.cjs
// only grants the names in its GAME_ACHIEVEMENTS list, so a new achievement
// goes there too once it exists in Steamworks; the crumbs are paid either way.
// Unlocked through Game._unlockAchievement (game.js).
import { BOSS_LEVELS } from './story-order.js';
import { claimOnce, isClaimed } from './rewards.js';

export const ACHIEVEMENTS = Object.freeze({
  FIRST_FLIP: { steamId: 'TestAchievement', name: 'First Flip', description: 'Flip the toast for the first time.', crumbs: 10 },
  LEVEL_100_CLEAR: { name: 'Toast Master', description: 'Complete the story.', crumbs: 1000 },
  // Clearing the last story level on Super Hard (SUPER_HARD_CLEAR_LEVEL).
  HARD_MODE_CLEAR: { name: 'Extra Crispy', description: 'Complete the story on the harder difficulty.', crumbs: 2000 },
  BOSS_BRIOCHE_BARON: { name: 'Baron Buttered', description: 'Defeat the Brioche Baron.', crumbs: 200, level: 19 },
  BOSS_BAGUETTE_BANDIT: { name: 'Bandit Busted', description: 'Defeat the Baguette Bandit.', crumbs: 300, level: 39 },
  BOSS_GRAUBROT_GOLEM: { name: 'Golem Crumbled', description: 'Defeat the Graubrot Golem.', crumbs: 400, level: 59 },
  BOSS_SAUERTEIG_SCHAMANE: { name: 'Starter Stopped', description: 'Defeat the Sauerteig Schamane.', crumbs: 500, level: 79 },
  BOSS_PUMPERNICKEL_PANZER: { name: 'Panzer Toasted', description: 'Defeat the Pumpernickel Panzer.', crumbs: 750, level: 99 },
  ONE_FLIP_CLEAR: { name: 'One and Done', description: 'Complete a level in one flip.', crumbs: 100 },
  // Hidden: wait 60 s in a start toaster (also unlocks the Burnt Toast skin).
  BURNT_TOAST: { name: 'Burnt Toast', description: 'Leave the toast in the toaster way too long.', crumbs: 100, hidden: true },
  // Hidden: lie still in a level for 10 minutes (also unlocks the Mold Toast skin).
  TOAST_SIMULATOR: { name: 'Toast Simulator', description: 'Lie around until you grow fuzzy.', crumbs: 100, hidden: true },
  ONLINE_DEBUT: { name: 'Going Online', description: 'Post a time to an online leaderboard.', crumbs: 50 },
  FIRST_CURSOR: { name: 'Spatula Upgrade', description: 'Unlock a spatula cursor.', crumbs: 150 },
  FIRST_RACE: { name: 'Friendly Race', description: 'Finish a race against a friend.', crumbs: 100 },
  FIRST_RACE_WIN: { name: 'Photo Finish', description: 'Win a race against a friend.', crumbs: 150 },
  FIRST_PUBLISH: { name: 'Level Baker', description: 'Publish your first community level.', crumbs: 150 },
  FIRST_LIKE: { name: 'Crowd Pleaser', description: 'Get a like on one of your levels.', crumbs: 100 },
  COMMUNITY_CLEAR: { name: 'Taste Tester', description: "Complete another player's community level.", crumbs: 50 },
  FIRST_PACK: { name: 'Pack Opener', description: 'Open your first toast pack.', crumbs: 25 },
});

for (const [key, achievement] of Object.entries(ACHIEVEMENTS)) {
  achievement.key = key;
  achievement.steamId ??= key;
  Object.freeze(achievement);
}

// Story level index → the achievements clearing it unlocks.
export const STORY_CLEAR_ACHIEVEMENTS = new Map([
  [99, ['LEVEL_100_CLEAR']],
]);
for (const achievement of Object.values(ACHIEVEMENTS)) {
  if (achievement.level === undefined || !(achievement.level in BOSS_LEVELS)) continue;
  const list = STORY_CLEAR_ACHIEVEMENTS.get(achievement.level) || [];
  STORY_CLEAR_ACHIEVEMENTS.set(achievement.level, [achievement.key, ...list]); // the boss first
}

// Clearing this story level on Super Hard unlocks HARD_MODE_CLEAR (Level 100).
export const SUPER_HARD_CLEAR_LEVEL = 99;

// Keys of the achievements this save has already earned.
export function earnedAchievements() {
  return Object.keys(ACHIEVEMENTS).filter((key) => isClaimed(`ach:${key}`));
}

// Claims the achievement's crumbs. → the achievement the first time, else null.
export function claimAchievement(key) {
  const achievement = ACHIEVEMENTS[key];
  if (!achievement || !claimOnce(`ach:${key}`)) return null;
  return achievement;
}
