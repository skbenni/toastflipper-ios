// One-time save migrations for story reorders (see saved-levels.js). Per-level
// progress is keyed by the level's zero-based index, so each kept level's
// clear, best time, reward claims and local board move to its new index.
// Levels that left the story drop their entries.
//   version 2 (2026-11): one obstacle per ten levels. The old procedural
//     levels and the old Level 10 plate saw room left the story.
//   version 3 (2026-11-15): forks and knives share Levels 71–80, Levels 81–89
//     are the new button levels. The code-written fork and knife levels left.
// Runs before the game reads the save; the flag travels with the save file.

const FLAG_KEY = 'toast_toss_story_order';
const ORDER_VERSION = 3;

// Version 2: old index → new index
const REORDER = new Map([
  [0, 0], [1, 2], [2, 4], [3, 8], [4, 9],
  [5, 10], [6, 13], [7, 15], [8, 18], [19, 19],
  [10, 20], [11, 23], [12, 26], [13, 28], [14, 29],
  [15, 30], [16, 33], [17, 36], [18, 38], [39, 39],
  [20, 40], [21, 43], [22, 46], [23, 48], [24, 49],
  [25, 50], [26, 53], [27, 56], [28, 58], [29, 59],
  [30, 60], [31, 63], [32, 66], [33, 68], [34, 69],
  [35, 70], [36, 73], [37, 76], [38, 78],
  [40, 80], [41, 83], [42, 86], [43, 88], [44, 89],
]);

// Version 3: Levels 71–89 (indexes 70–88) change, everything else stays.
const FORKS_AND_KNIVES = new Map([
  [70, 70], [80, 71], [73, 73], [83, 74], [76, 75], [86, 76], [78, 77], [88, 78],
]);
for (let index = 0; index < 100; index++) {
  if (index < 70 || index > 88) FORKS_AND_KNIVES.set(index, index);
}

const readJson = (key, fallback) => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
};

export function migrateStoryOrder() {
  try {
    const version = Number(localStorage.getItem(FLAG_KEY)) || 0;
    if (version >= ORDER_VERSION) return;
    if (version < 2) moveProgress(REORDER, true);
    moveProgress(FORKS_AND_KNIVES, false);
    localStorage.setItem(FLAG_KEY, String(ORDER_VERSION));
  } catch (error) {
    console.warn('Story order migration failed:', error);
  }
}

// Moves every per-level entry of the save along NEW_INDEX (old → new index).
function moveProgress(NEW_INDEX, recountUnlocked) {
  const remapLevelKey = (key) => {
    const match = /^level_(\d+)$/.exec(String(key));
    if (!match) return null;
    const next = NEW_INDEX.get(Number(match[1]));
    return next === undefined ? null : `level_${next}`;
  };
  {
    const completed = readJson('toast_toss_completed_levels', []);
    if (Array.isArray(completed)) {
      const moved = completed.map(remapLevelKey).filter(Boolean);
      localStorage.setItem('toast_toss_completed_levels', JSON.stringify([...new Set(moved)]));
    }

    const bestTimes = readJson('toast_toss_best_times', {});
    if (bestTimes && typeof bestTimes === 'object') {
      const moved = {};
      for (const [key, time] of Object.entries(bestTimes)) {
        const next = remapLevelKey(key);
        if (next) moved[next] = time;
      }
      localStorage.setItem('toast_toss_best_times', JSON.stringify(moved));
    }

    // Local (offline) leaderboards are keyed by the plain index.
    const boards = readJson('toast_toss_leaderboards', {});
    if (boards && typeof boards === 'object') {
      const moved = {};
      for (const [key, entries] of Object.entries(boards)) {
        const next = NEW_INDEX.get(Number(key));
        if (/^\d+$/.test(key) && next !== undefined) moved[next] = entries;
      }
      localStorage.setItem('toast_toss_leaderboards', JSON.stringify(moved));
    }

    // Story reward claims: target:level_N and rank:sN. Others stay as they are.
    const claims = readJson('toast_toss_reward_claims', {});
    if (claims && typeof claims === 'object') {
      const moved = {};
      for (const [key, value] of Object.entries(claims)) {
        const target = /^target:(level_\d+)$/.exec(key);
        const rank = /^rank:s(\d+)$/.exec(key);
        if (target) {
          const next = remapLevelKey(target[1]);
          if (next) moved[`target:${next}`] = value;
        } else if (rank) {
          const next = NEW_INDEX.get(Number(rank[1]));
          if (next !== undefined) moved[`rank:s${next}`] = value;
        } else {
          moved[key] = value;
        }
      }
      localStorage.setItem('toast_toss_reward_claims', JSON.stringify(moved));
    }

    // Unlocks: everything up to the furthest level the player had reached,
    // counted in the new order. Levels new to the story in between are open.
    // (Version 3 keeps the count: the levels only swap places.)
    const unlocked = Number.parseInt(localStorage.getItem('toast_toss_unlocked'), 10);
    if (recountUnlocked && Number.isFinite(unlocked) && unlocked > 0) {
      let furthest = 0;
      for (const [oldIndex, newIndex] of NEW_INDEX) {
        if (oldIndex <= unlocked) furthest = Math.max(furthest, newIndex);
      }
      for (const key of readJson('toast_toss_completed_levels', [])) {
        furthest = Math.max(furthest, Number(String(key).replace(/^level_/, '')) + 1);
      }
      localStorage.setItem('toast_toss_unlocked', String(Math.min(99, furthest)));
    }
  }
}
