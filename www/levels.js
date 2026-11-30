import { normalizeLevel } from './level-editor.js';
import { SAVED_LEVEL_LAYOUTS } from './saved-levels.js';
import { CHAPTER_LEVEL_LAYOUTS } from './chapter-levels.js';
import { DEMO_CONTENT_ONLY, DEMO_LEVEL_COUNT } from './edition.js';
import { STORY_LEVEL_COUNT, BOSS_LEVELS, BOSS_FIGHT_INDEXES, SKY_CUTTER_FROM } from './story-order.js';
import { DEVELOPER_TIMES } from './developer-times.js';

export {
  STORY_LEVEL_COUNT, BOSS_LEVELS, BOSS_LEVEL_INDEXES, BOSS_FIGHT_INDEXES, SAW_WAVE_ROOMS, SKY_CUTTER_FROM,
} from './story-order.js';

// The story: 100 levels, one obstacle per ten (see saved-levels.js for the
// chapter list). Layouts come from the developer's authored levels
// (saved-levels.js) and the code-written ones (chapter-levels.js); an
// authored entry wins when both have one. Bosses and saw-wave rooms: story-order.js.
export const LEVELS = [];

for (let index = 0; index < STORY_LEVEL_COUNT; index++) {
  const layout = SAVED_LEVEL_LAYOUTS[index] || CHAPTER_LEVEL_LAYOUTS[index];
  const name = BOSS_LEVELS[index] || `Level ${index + 1}`;
  if (!layout && !BOSS_FIGHT_INDEXES.has(index)) {
    throw new Error(`Story level ${index + 1} has no layout.`);
  }
  LEVELS.push(normalizeLevel(layout || {}, name));
}

LEVELS[12].name = 'Foltermethode I';
LEVELS[13].name = 'Foltermethode II';

// The boss rooms with a fight: a start shelf, a walled 1080px arena, and an
// exit shelf with the toaster. The toaster stays locked until the boss is
// defeated (boss-brioche.js / boss-baguette.js / boss-graubrot.js / boss-sauerteig.js / boss-pumpernickel.js). The gate saws are ordinary
// breadcutters managed by a room gate: hidden and harmless before the fight.
function bossArena(name, targetTime) {
  const arena = normalizeLevel({
    name,
    width: 3060,
    start: { x: 630, y: 520 },
    goal: { x: 2820, y: 460, w: 100, h: 80 },
    platforms: [
      { x: 840, y: 540, w: 420, h: 60 },
      { x: 1380, y: 540, w: 1080, h: 60 },
      { x: 2580, y: 540, w: 420, h: 60 },
    ],
    wardrobes: [
      { x: 1380, y: 60, w: 60, h: 360, pieces: 6, baseY: 420, isWardrobe: true },
      { x: 2400, y: 60, w: 60, h: 360, pieces: 6, baseY: 420, isWardrobe: true },
    ],
    targetTime,
  }, name);
  arena.bossGateSaws = [
    [1382, 422], [1382, 482], [2402, 422], [2402, 482],
  ].map(([x, y]) => ({ x, y, w: 56, h: 56, rotation: 0, startRotation: 0, spinSpeed: 7, isBreadcutter: true }));
  arena.breadcutters = arena.bossGateSaws;
  arena.breadcutterRoom = {
    x: 1380, y: 420, w: 1080, h: 160,
    triggerX: 1470,
    active: false,
    bossGateRoom: true,
    sawWaves: false,
  };
  return arena;
}
LEVELS[19] = bossArena(BOSS_LEVELS[19], 60);
LEVELS[39] = bossArena(BOSS_LEVELS[39], 75);
LEVELS[59] = bossArena(BOSS_LEVELS[59], 90);
LEVELS[79] = bossArena(BOSS_LEVELS[79], 100);
LEVELS[99] = bossArena(BOSS_LEVELS[99], 120);

// The finale (Levels 90–100) adds the recurring sky cutter, which sweeps over
// the level and switches sides after every pass.
for (let index = SKY_CUTTER_FROM; index < LEVELS.length; index++) LEVELS[index].skyCutterEnabled = true;
// Except the Pumpernickel Panzer's arena: his bullets are enough.
LEVELS[99].skyCutterEnabled = false;

// The developer's own best times (TheLonos, recorded before the release) are
// the target times wherever there is one; scripts/sync-developer-times.mjs
// refreshes them before every build.
for (const [index, time] of Object.entries(DEVELOPER_TIMES)) {
  if (LEVELS[index] && time > 0) LEVELS[index].targetTime = time;
}

// The demo build ends after the first DEMO_LEVEL_COUNT levels. Everything that
// counts levels (level select, Next, unlocks) follows LEVELS.length.
if (DEMO_CONTENT_ONLY) LEVELS.length = Math.min(LEVELS.length, DEMO_LEVEL_COUNT);

