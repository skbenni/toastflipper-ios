// Story level slots that the code treats specially, by zero-based level index.
// Pure data (no imports) so levels.js, level-editor.js, game.js and the
// leaderboard worker can all use it without import cycles.

export const STORY_LEVEL_COUNT = 100;

// From this level index on (Level 90), the recurring sky cutter is on.
export const SKY_CUTTER_FROM = 89;

// Every 20th level is a boss; all five fights exist.
export const BOSS_LEVELS = Object.freeze({
  19: 'The Brioche Baron',
  39: 'The Baguette Bandit',
  59: 'The Graubrot Golem',
  79: 'The Sauerteig Schamane',
  99: 'The Pumpernickel Panzer',
});
export const BOSS_LEVEL_INDEXES = new Set(Object.keys(BOSS_LEVELS).map(Number));
// Levels whose boss fight is implemented (boss-brioche.js, boss-baguette.js,
// boss-graubrot.js, boss-sauerteig.js, boss-pumpernickel.js). Their arena changes mid-fight, so the worker skips the
// ghost's wall check.
export const BOSS_FIGHT_INDEXES = new Set([19, 39, 59, 79, 99]);

// Saw-wave rooms: every 10th level between bosses. The game rebuilds each room's door saws and wave settings
// from here (endingX: x of the exit door saws), so an editor draft can't break
// the encounter.
const ROOM = Object.freeze({ endingX: 2460, roomWidth: 1080, laneOffset: 4, sawWaveExtraLanes: 1, startRotation: 0 });
export const SAW_WAVE_ROOMS = Object.freeze({
  9: { endingX: 2340, roomWidth: 1020, laneOffset: 4, startRotation: 0 },
  29: { ...ROOM, startRotation: 7.3745 },
  49: ROOM,
  // Level 70: no floor, only honey posts. Every gap is centred on a post top
  // (gapOnFooting), and the waves are slower: getting from post to post
  // takes a wall jump or two.
  69: { ...ROOM, gapOnFooting: true, warningDuration: 2.4, recoveryDuration: 1.2, dropSpeedScale: 0.7 },
  // Level 90: the room without saw waves: 30 seconds among the forks that
  // rise through the floor gaps (the developer's 2026-11-28 layout).
  89: { ...ROOM, sawWaves: false },
});
