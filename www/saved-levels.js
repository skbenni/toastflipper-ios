// The developer's hand-authored story levels (level editor export of
// 2026-11-13), in the story order. Keys are zero-based level indexes in the
// CURRENT order, so a level editor export can be pasted over an entry as is.
// New levels written in code live in chapter-levels.js; entries here win over
// those (levels.js). Comments name each level's number before the reorder.
//
// Story order: one obstacle per ten levels, a saw-wave room on every 10th
// level between bosses and a boss on every 20th:
//   1–10 shelves (10 saw waves) · 11–20 plates (20 Brioche Baron)
//   21–30 butter (30 waves) · 31–40 stoves (40 Baguette Bandit)
//   41–50 drawers (50 waves) · 51–60 honey (60 Graubrot Golem)
//   61–70 jelly (70 waves) · 71–80 forks and knives (80 Sauerteig Schamane)
//   81–90 buttons (90 waves) · 91–100 finale (100 Pumpernickel Panzer)
import {
  platform as P, plate, butter, stove, saw, drawer, wardrobe, honey, jelly,
  stab, rise, sweep, knife, fork, level, sawRoom, ROOM_ENDS, slideShaft, button, barrier,
} from './level-parts.js';

// Spreads a level-parts.js group (slideShaft, chimney, ...) into level fields.
const parts = (...groups) => {
  const out = { platforms: [], wardrobes: [], stoves: [], forks: [], breadcutters: [] };
  for (const g of groups) {
    out.platforms.push(...(g.platforms || []));
    out.wardrobes.push(...(g.walls || []));
    out.stoves.push(...(g.stoves || []));
    out.forks.push(...(g.forks || []));
    out.breadcutters.push(...(g.saws || []));
  }
  return out;
};


export const SAVED_LEVEL_LAYOUTS = {
  // ── 1–10 shelves ───────────────────────────────────────────────────────
  // Level 1 (was 1): the tutorial.
  0: {
    ...level('Level 1', [870, 520], [2940, 460], {
      platforms: [P(1140, 540, 1200), P(2460, 540, 600)],
      tutorials: [
        null,
        { anchor: 'launcher', lines: ['Tap to shoot the toast'], offsetY: -150 },
        { anchor: 'toast', lines: ['Pull back from the toast'], offsetY: -100 },
        { anchor: 'toast', lines: ['Aim with angle', 'set power with distance'], offsetY: -120 },
        { anchor: 'toast', lines: ['And repeat!'], offsetY: -100 },
        { anchor: 'goal', lines: ['This is the goal toaster'], offsetY: -112 },
        null,
        null,
      ],
      targetTime: 3.51,
    }),
    width: 4080,
  },
  // Level 2 (was 90)
  1: {
    ...level('Level 2', [750, 520], [3120, 340], {
      platforms: [P(1020, 540, 300), P(1440, 540, 240), P(1800, 480, 240), P(2160, 540, 240), P(2520, 480, 240), P(2880, 420, 360)],
      targetTime: 5,
    }),
    width: 4440,
  },
  // Level 3 (was 2)
  2: {
    ...level('Level 3', [750, 520], [5140, 280], {
      platforms: [
        P(1140, 480, 300), P(1620, 420, 240), P(2040, 480, 300), P(2460, 360, 240), P(2880, 480, 240),
        P(3300, 420, 240), P(3720, 360, 240), P(4140, 480, 240), P(4560, 420, 240), P(4980, 360, 360),
      ],
      targetTime: 7.93,
    }),
    width: 5760,
  },
  // Level 4 (was 92)
  3: {
    ...level('Level 4', [690, 520], [4560, 460], {
      platforms: [
        P(1020, 540, 300), P(1500, 420, 300), P(2040, 420, 180), P(2400, 540, 240), P(2820, 480, 180),
        P(3120, 360, 180), P(3480, 480, 240), P(3960, 480, 180), P(4380, 540, 300),
      ],
      targetTime: 8,
    }),
    width: 6000,
  },
  // Level 5 (was 3)
  4: level('Level 5', [870, 460], [5220, 400], {
    platforms: [
      P(1200, 480, 240), P(1620, 360, 120), P(1920, 420, 180), P(2340, 360, 120), P(2640, 480, 120),
      P(3000, 420, 180), P(3420, 480, 120), P(3720, 360, 120), P(4080, 420, 180), P(4560, 360, 240), P(5040, 480, 360),
    ],
    targetTime: 11.86,
  }),
  // Level 6 (was 96)
  5: {
    ...level('Level 6', [810, 460], [5340, 400], {
      platforms: [
        P(1200, 480, 180), P(1560, 360, 180), P(1920, 360, 180), P(2280, 540, 180), P(2700, 420, 180), P(3120, 480, 180),
        P(3540, 420, 180), P(3960, 360, 180), P(4380, 480, 180), P(4800, 540, 180), P(5160, 480, 300),
      ],
      targetTime: 11,
    }),
    width: 7020,
  },
  // Level 7 (was 97)
  6: level('Level 7', [750, 460], [6240, 400], {
    platforms: [
      P(1080, 480, 180), P(1440, 360, 180), P(1860, 360, 120), P(2220, 420, 180), P(2640, 300, 120),
      P(2940, 360, 180), P(3240, 540, 180), P(3600, 480, 120), P(3900, 600, 180), P(4260, 480, 180),
      P(4620, 420, 180), P(5040, 480, 180), P(5400, 360, 120), P(5760, 420, 120), P(6060, 480, 300),
    ],
    targetTime: 15,
  }),
  // Level 8 (was 98)
  7: level('Level 8', [810, 460], [5940, 400], {
    platforms: [
      P(1140, 480, 180), P(1500, 360, 120), P(1860, 420, 180), P(2280, 540, 120), P(2640, 420, 120),
      P(2940, 300, 180), P(3360, 420, 120), P(3780, 420, 120), P(4080, 540, 180), P(4440, 420, 120),
      P(4680, 240, 120), P(4920, 360, 120), P(5280, 360, 180), P(5640, 300, 120), P(5820, 480, 240),
    ],
    targetTime: 16,
  }),
  // Level 9 (was 4)
  8: level('Level 9', [870, 460], [8160, 400], {
    platforms: [
      ...[
        [1140, 420], [1440, 300], [1740, 420], [2040, 600], [2340, 480], [2640, 360], [3000, 480], [3360, 420],
        [3660, 540], [3960, 420], [4200, 240], [4500, 360], [4860, 360], [5220, 300], [5580, 420], [5820, 600],
        [6180, 540], [6420, 360], [6720, 480], [7140, 480], [7440, 360], [7800, 360],
      ].map(([x, y]) => P(x, y, 120)),
      P(8100, 480, 180),
    ],
    targetTime: 25.14,
  }),
  // Level 10 (was 5): first saw-wave room, shelves only.
  9: {
    ...sawRoom('Level 10', {
      platforms: [P(840, 540, 420), P(1380, 540, 1020), P(2520, 540, 420)],
      wardrobes: [wardrobe(1380, 60, 360), wardrobe(2340, 60, 360)],
      breadcutters: [saw(1380, 420), saw(1380, 480), saw(2340, 420), saw(2340, 480)],
    }),
    width: 3000,
    goal: { x: 2760, y: 460, w: 100, h: 80 },
    breadcutterRoom: { x: 1380, y: 420, w: 1020, h: 160, triggerX: 1470, duration: 30, challengeText: 'SURVIVE THE SAW WAVES' },
  },

  // ── 11–20 plates ───────────────────────────────────────────────────────
  // Level 11 (was 6)
  10: {
    ...level('Level 11', [870, 460], [3900, 400], {
      platforms: [P(1200, 420, 240), P(1620, 300, 240), P(2340, 300, 240), P(3360, 360, 240), P(3780, 480, 240)],
      plates: [plate(2040, 300), plate(2760, 300), plate(3060, 300)],
      targetTime: 5.95,
    }),
    width: 4500,
  },
  // Level 12 (was 82)
  11: level('Level 12', [870, 460], [5520, 280], {
    platforms: [P(1260, 480, 240), P(2460, 360, 180), P(3540, 360, 240), P(4680, 420, 240), P(5400, 360, 240)],
    plates: [plate(1740, 420), plate(2100, 420), plate(2880, 420), plate(3180, 360), plate(4020, 360), plate(4320, 480), plate(5100, 300)],
    targetTime: 9,
  }),
  // Level 13 (was 83)
  12: level('Level 13', [930, 460], [7260, 400], {
    platforms: [P(1260, 480, 180), P(2700, 420, 240), P(4140, 360, 240), P(5400, 480, 120), P(5760, 420, 120), P(6780, 420, 180), P(7140, 480, 240)],
    plates: [
      plate(1680, 420), plate(1980, 540), plate(2340, 480), plate(3120, 540), plate(3420, 420), plate(3780, 420),
      plate(4560, 480), plate(4800, 660), plate(5160, 600), plate(6060, 540), plate(6360, 420), plate(6540, 300),
    ],
    targetTime: 14,
  }),
  // Level 14 (was 7)
  13: level('Level 14', [990, 400], [6480, 340], {
    platforms: [P(1440, 420, 240), P(2640, 420, 180), P(4320, 420, 240), P(6360, 420, 240)],
    plates: [
      plate(1800, 300), plate(2100, 420), plate(2340, 300), plate(3000, 420), plate(3240, 300), plate(3720, 480),
      plate(4020, 360), plate(4680, 360), plate(5100, 540), plate(5400, 420), plate(5580, 240), plate(6000, 300),
    ],
    targetTime: 15.29,
  }),
  // Level 16 (2026-11-27 export)
  15: level('Level 16', [1230, 520], [7140, 400], {
    platforms: [P(1500, 480, 240), P(3180, 300, 240), P(5100, 480, 240), P(7020, 480, 240)],
    plates: [plate(1920, 420), plate(2160, 240), plate(2520, 480), plate(2880, 360), plate(3660, 360), plate(3900, 540), plate(4320, 540), plate(4680, 420), plate(5580, 480), plate(5820, 360), plate(6060, 540), plate(6420, 480), plate(6720, 360)],
    targetTime: 17.36,
  }),
  // Level 19 (was 9): plates only, no safe shelf after the start.
  18: level('Level 19', [1230, 520], [7320, 400], {
    plates: [
      [1560, 480], [1920, 360], [2220, 540], [2640, 540], [3000, 420], [3360, 300], [3780, 480], [4140, 360],
      [4440, 540], [4800, 480], [4980, 300], [5160, 120], [5640, 360], [6060, 480], [6300, 300], [6600, 420],
      [6960, 480], [7320, 480],
    ].map(([x, y]) => plate(x, y)),
    targetTime: 19.79,
  }),

  // ── 21–30 butter ───────────────────────────────────────────────────────
  // Level 21 (was 11)
  20: level('Level 21', [750, 460], [3960, 460], {
    platforms: [P(1080, 480, 240), P(1500, 360, 240), P(2280, 360, 240), P(3420, 360, 240), P(3840, 540, 240)],
    butters: [butter(1920, 300), butter(2700, 360), butter(3060, 360)],
    targetTime: 4.92,
  }),
  // Level 24 (was 12)
  23: level('Level 24', [690, 460], [5460, 340], {
    platforms: [P(1020, 480, 360), P(2760, 540, 240), P(5340, 420, 240)],
    plates: [plate(1980, 360), plate(3240, 480), plate(4920, 420)],
    butters: [butter(1620, 420), butter(2340, 420), butter(3600, 420), butter(4020, 540), butter(4500, 540)],
    targetTime: 8.14,
  }),
  // Level 27 (was 13)
  26: level('Level 27', [690, 460], [7560, 340], {
    platforms: [P(1020, 480, 360), P(7440, 420, 240)],
    plates: [plate(2460, 480), plate(2880, 480), plate(4920, 420), plate(3600, 660), plate(4920, 660), plate(5220, 660), plate(7020, 480)],
    butters: [
      butter(1560, 360), butter(1980, 480), butter(3360, 480), butter(3780, 600), butter(4080, 420),
      butter(4380, 240), butter(5460, 480), butter(5820, 540), butter(6240, 420), butter(6600, 240),
    ],
    wardrobes: [wardrobe(5100, 180, 360)],
    targetTime: 18.33,
  }),
  // Level 29 (was 14)
  28: level('Level 29', [690, 460], [7560, 340], {
    platforms: [P(7440, 420, 240)],
    plates: [plate(1860, 420), plate(2340, 660), plate(3420, 660), plate(4980, 420), plate(6900, 480), plate(7140, 360)],
    butters: [
      butter(1080, 540), butter(1440, 420), butter(2700, 600), butter(3780, 600), butter(2940, 660), butter(4200, 480),
      butter(4680, 480), butter(5340, 360), butter(5580, 420), butter(5820, 480), butter(6060, 480), butter(6480, 420),
    ],
    wardrobes: [
      wardrobe(2760, 360, 180), wardrobe(3000, 420, 180), wardrobe(3840, 360, 180), wardrobe(4260, 240, 180),
      wardrobe(4740, 240, 180), wardrobe(5700, 180, 180), wardrobe(5460, 120, 180), wardrobe(5940, 240, 180),
      wardrobe(6120, 240, 180),
    ],
    targetTime: 19.28,
  }),
  // Level 30 (was 15): saw-wave room on a butter floor.
  29: sawRoom('Level 30', {
    butters: [butter(1380, 540), butter(1620, 420), butter(1860, 540), butter(2100, 420), butter(2340, 540)],
  }),

  // ── 31–40 stoves ───────────────────────────────────────────────────────
  // Level 31 (was 16)
  30: level('Level 31', [750, 460], [3960, 460], {
    platforms: [P(1080, 480, 240), P(1500, 360, 240), P(2220, 360, 240), P(3420, 360, 240), P(3840, 540, 240)],
    stoves: [stove(1, 1920, 300), stove(2, 2700, 360), stove(1, 3060, 360)],
    targetTime: 7,
  }),
  // Level 34 (was 17)
  33: level('Level 34', [690, 460], [5460, 340], {
    platforms: [P(1020, 480, 360), P(2760, 540, 240), P(5340, 420, 240)],
    stoves: [
      stove(1, 1680, 420), stove(2, 2040, 360), stove(1, 2400, 540), stove(1, 3300, 480), stove(2, 3540, 360),
      stove(1, 3900, 360), stove(2, 4380, 480), stove(1, 4740, 420), stove(2, 5040, 300),
    ],
    butters: [butter(4200, 360)],
    targetTime: 20.09,
  }),
  // Level 37 (was 18)
  36: level('Level 37', [690, 460], [6780, 340], {
    platforms: [P(1020, 480, 360), P(6660, 420, 240), P(1860, 420, 120), P(3420, 360, 120), P(4500, 420, 120), P(5640, 420, 120)],
    stoves: [
      stove(2, 1620, 420), stove(1, 2220, 300), stove(2, 2580, 360), stove(2, 3780, 480),
      stove(2, 4740, 300), stove(1, 5340, 300), stove(1, 6000, 540), stove(2, 6240, 420),
    ],
    plates: [plate(3000, 360), plate(5040, 420)],
    butters: [butter(4140, 420)],
    targetTime: 24.23,
  }),
  // Level 38 (2026-11-26 export): the saws over the stove route moved.
  37: level('Level 38', [690, 460], [7200, 340], {
    platforms: [P(1020, 480, 360), P(2040, 360, 120), P(4380, 420, 120), P(7080, 420, 240)],
    stoves: [stove(1, 1680, 420), stove(2, 2460, 420), stove(1, 3120, 300), stove(2, 3960, 480), stove(1, 4680, 300), stove(2, 5460, 420), stove(1, 6300, 360)],
    plates: [plate(2820, 360), plate(5100, 300), plate(6720, 420)],
    butters: [butter(3540, 360), butter(5880, 480)],
    breadcutters: [saw(2280, 180), saw(3360, 60), saw(3360, 120), saw(4920, 120)],
    targetTime: 14.5,
  }),
  // Level 39 (was 19): stoves, plates and butter with saw clusters.
  38: level('Level 39', [810, 400], [6600, 340], {
    platforms: [P(6420, 420, 360), P(1560, 360, 120), P(3540, 420, 120), P(4800, 540, 120), P(5460, 300, 120)],
    stoves: [
      stove(2, 1140, 420), stove(2, 2280, 480), stove(1, 2880, 240), stove(1, 3960, 420),
      stove(2, 4620, 240), stove(2, 5280, 540), stove(2, 5820, 240),
    ],
    plates: [plate(2580, 360), plate(5160, 360), plate(6180, 180)],
    butters: [butter(2040, 360), butter(3300, 300), butter(4260, 360)],
    breadcutters: [
      saw(3780, 360), saw(3780, 300), saw(4802, 62), saw(4862, 122), saw(4862, 182), saw(5100, 300), saw(5100, 360),
      saw(5402, 542), saw(5402, 482), saw(5402, 422), saw(5402, 362), saw(5402, 302),
      saw(4742, 542), saw(4742, 422), saw(4742, 482), saw(4742, 362),
    ],
    targetTime: 5.85,
  }),

  // ── 41–50 drawers ──────────────────────────────────────────────────────
  // Level 41 (was 21)
  40: level('Level 41', [750, 460], [3840, 340], {
    platforms: [P(1080, 480, 240), P(1500, 480, 240), P(2220, 300, 240), P(3300, 300, 240), P(3720, 420, 240)],
    drawers: [drawer('V', 1920, 480, 180, -1), drawer('H', 2640, 300, 300)],
    targetTime: 5.5,
  }),
  // Level 44 (was 22)
  43: level('Level 44', [690, 460], [5340, 280], {
    platforms: [P(1020, 480, 360), P(5220, 360, 240), P(2220, 480, 180), P(3000, 240, 180), P(4020, 480, 180), P(4800, 240, 180)],
    drawers: [drawer('H', 1620, 420, 240), drawer('V', 2640, 300, 180), drawer('H', 3360, 360, 300), drawer('V', 4440, 480, 180, -1)],
    targetTime: 7.5,
  }),
  // Level 46 (2026-11-26 export): a saw column over the second drawer.
  45: level('Level 46', [690, 460], [5910, 340], {
    platforms: [P(1020, 480, 360), P(2202, 360, 120), P(5790, 420, 240)],
    stoves: [stove(1, 3966, 420)],
    plates: [plate(2964, 420), plate(4728, 360)],
    drawers: [drawer('H', 1560, 420, 300), drawer('V', 2562, 240, 300), drawer('H', 3264, 360, 360), drawer('V', 4326, 480, 240, -1), drawer('H', 5028, 420, 300)],
    breadcutters: [saw(2820, 180), saw(2820, 120), saw(2820, 240), saw(2820, 60), saw(2822, 302)],
    targetTime: 10,
  }),
  // Level 47 (was 23)
  46: level('Level 47', [690, 460], [6660, 340], {
    platforms: [P(1020, 480, 360), P(6540, 420, 240), P(5160, 420, 180), P(5460, 360, 180)],
    plates: [plate(2760, 300), plate(4620, 420)],
    drawers: [
      drawer('H', 1620, 540, 300), drawer('V', 2340, 240, 300), drawer('H', 3540, 360, 420, -1),
      drawer('H', 3840, 360, 420), drawer('V', 4860, 420, 300, -1), drawer('H', 5820, 420, 420),
    ],
    breadcutters: [
      saw(2582, 542), saw(2580, 420), saw(2582, 482), saw(2582, 362), saw(2582, 302), saw(2582, 242),
      saw(5042, 242), saw(5042, 362), saw(5040, 120), saw(5042, 302), saw(5040, 180), saw(5042, 422),
    ],
    targetTime: 8.5,
  }),
  // Level 48 (2026-11-26 export): rest shelves instead of the stoves.
  47: level('Level 48', [690, 460], [6612, 340], {
    platforms: [P(1020, 480, 360), P(6492, 420, 240), P(3660, 360, 120), P(4740, 360, 120), P(5460, 420, 120)],
    plates: [plate(1962, 360)],
    butters: [butter(2904, 360)],
    drawers: [drawer('V', 1560, 540, 240, -1), drawer('H', 2262, 300, 300), drawer('V', 3324, 480, 300, -1), drawer('H', 4026, 420, 360), drawer('V', 5028, 300, 240), drawer('H', 5730, 360, 300)],
    breadcutters: [saw(2820, 120), saw(2820, 60), saw(5280, 60), saw(5280, 180), saw(5280, 120), saw(5282, 302), saw(5282, 242)],
    targetTime: 12,
  }),
  // Level 49 (2026-11-28 export)
  48: level('Level 49', [690, 460], [7800, 340], {
    platforms: [P(1020, 480, 360), P(7680, 420, 240), P(6540, 420, 180), P(4320, 360, 120)],
    plates: [plate(3420, 300), plate(6240, 300)],
    butters: [butter(5460, 360)],
    drawers: [drawer('H', 1560, 420, 300), drawer('V', 2280, 540, 240, -1), drawer('H', 2760, 360, 300), drawer('V', 3780, 540, 300, -1), drawer('H', 4740, 420, 360), drawer('V', 5880, 420, 240, -1), drawer('H', 6960, 360, 300)],
    breadcutters: [saw(2582, 422), saw(2582, 482), saw(4502, 362), saw(4502, 422), saw(4502, 482)],
    targetTime: 33.83,
  }),
  // Level 50 (2026-11-26 export): saw-wave room over a pit crossed by five
  // lifts going up and down in turn.
  49: sawRoom('Level 50', {
    platforms: [...ROOM_ENDS, P(1380, 540, 120), P(2400, 540, 120)],
    drawers: [
      drawer('V', 1500, 420, 240), drawer('V', 1680, 660, 240, -1), drawer('V', 1860, 420, 240),
      drawer('V', 2040, 660, 240, -1), drawer('V', 2220, 420, 240),
    ],
  }),

  // ── 51–60 honey ────────────────────────────────────────────────────────
  // Level 51 (was 26)
  50: level('Level 51', [750, 460], [4020, 340], {
    platforms: [P(1080, 480, 240), P(1620, 480, 240), P(3420, 360, 240), P(3900, 420, 240), P(1620, 240, 240), P(2220, 480, 300), P(2640, 660, 300)],
    wardrobes: [honey(2040, 240, 300), honey(3180, 180, 600), honey(2880, 0, 540)],
    targetTime: 6,
  }),
  // Level 52 (2026-11-27 export)
  51: level('Level 52', [690, 460], [6480, 340], {
    platforms: [P(1020, 480, 360), P(1680, 480, 240), P(1680, 240, 240), P(2280, 480, 300), P(3240, 240, 180), P(3600, 540, 240), P(4080, 420, 240), P(4560, 360, 180), P(4980, 300, 180), P(5340, 600, 240), P(5820, 480, 240), P(6360, 420, 240), P(2400, 240, 180), P(2820, 240, 180)],
    wardrobes: [honey(2100, 240, 300), honey(3360, 360, 180), honey(3540, 0, 420), honey(5100, 420, 180), honey(5340, 240, 180)],
    breadcutters: [saw(5282, 422), saw(5342, 422), saw(5342, 182), saw(5342, 122), saw(2402, 182)],
    targetTime: 9,
  }),
  // Level 53 (2026-11-26 export)
  52: level('Level 53', [690, 460], [7140, 340], {
    platforms: [P(1020, 480, 360), P(1560, 420, 240), P(2040, 480, 240), P(2400, 660, 300), P(3180, 360, 240), P(3660, 420, 240), P(4200, 420, 240), P(4200, 180, 240), P(4800, 420, 300), P(5340, 480, 240), P(5700, 660, 300), P(6480, 360, 240), P(7020, 420, 240)],
    wardrobes: [honey(4620, 180, 300), honey(6240, 480, 180), honey(5940, 240, 180), honey(2880, 420, 180), honey(2640, 240, 180)],
    breadcutters: [saw(6242, 422)],
    targetTime: 11,
  }),
  // Level 54 (was 27). The previous finished version: the 2026-11-13 export
  // of this level is unfinished (see DRAFT_LAYOUTS below).
  53: level('Level 54', [690, 460], [6120, 340], {
    platforms: [P(1020, 480, 360), P(1680, 480, 240), P(1680, 240, 240), P(2280, 420, 180), P(3090, 300, 120), P(3720, 420, 180), P(5010, 240, 120), P(5880, 420, 360)],
    butters: [butter(4200, 360)],
    stoves: [stove(1, 3420, 360), stove(2, 4680, 300)],
    plates: [plate(2760, 360), plate(5400, 360)],
    wardrobes: [honey(2100, 240, 300)],
    targetTime: 8,
  }),
  // Level 55 (2026-11-27 export)
  54: level('Level 55', [690, 460], [7380, 340], {
    platforms: [P(1020, 480, 360), P(1920, 360, 240), P(2820, 360, 180), P(3240, 240, 180), P(3960, 420, 180), P(4740, 420, 120), P(4980, 660, 300), P(5760, 300, 180), P(7260, 420, 240)],
    stoves: [stove(2, 6180, 360)],
    plates: [plate(1620, 420), plate(4380, 360), plate(6900, 420), plate(3600, 540)],
    butters: [butter(6540, 420)],
    wardrobes: [honey(3360, 360, 180), honey(3540, 0, 420), honey(5220, 0, 540), honey(5520, 180, 600), honey(2460, 240, 120), honey(2220, 60, 120)],
    breadcutters: [saw(5280, 420)],
    targetTime: 13.5,
  }),
  // Level 56 (2026-11-27 export)
  55: level('Level 56', [690, 460], [7644, 340], {
    platforms: [P(1020, 480, 360), P(2142, 420, 240), P(2880, 660, 300), P(3660, 300, 180), P(4482, 360, 120), P(4860, 240, 180), P(5220, 540, 240), P(7524, 420, 240)],
    stoves: [stove(1, 6222, 420)],
    plates: [plate(2622, 360), plate(6600, 420)],
    drawers: [drawer('H', 1560, 420, 240), drawer('V', 4080, 360, 180), drawer('H', 5640, 420, 240)],
    wardrobes: [honey(4980, 360, 180), honey(5160, 0, 420), honey(3120, 360, 120), honey(3420, 540, 120), honey(3420, 240, 120), honey(3120, 60, 120), honey(7140, 360, 180), honey(6840, 60, 180)],
    breadcutters: [saw(2442, 180), saw(3122, 242), saw(3122, 182), saw(3122, 302), saw(3422, 362), saw(3422, 422), saw(3422, 482), saw(6842, 242), saw(7142, 542), saw(7142, 302), saw(6842, 2)],
    targetTime: 13,
  }),
  // Level 57 (2026-11-27 export)
  56: level('Level 57', [690, 460], [6960, 340], {
    platforms: [P(1020, 480, 360), P(2640, 240, 180), P(3000, 540, 240), P(3480, 420, 300), P(5070, 360, 120), P(5400, 540, 180), P(6840, 420, 240), P(5880, 420, 180)],
    stoves: [stove(1, 4800, 420)],
    plates: [plate(1620, 420), plate(4020, 360), plate(6240, 180)],
    drawers: [drawer('H', 1980, 360, 300), drawer('V', 4380, 480, 240, -1)],
    wardrobes: [honey(2760, 360, 180), honey(2940, 0, 420), honey(5820, 60, 240)],
    breadcutters: [saw(2580, 240), saw(4320, 240), saw(4322, 182), saw(4322, 122)],
    targetTime: 9,
  }),
  // Level 58 (2026-11-27 export)
  57: {
  ...level('Level 58', [690, 460], [9042, 340], {
    platforms: [P(1020, 480, 360), P(1860, 660, 300), P(2640, 240, 180), P(3462, 360, 120), P(3840, 240, 180), P(4560, 420, 180), P(5460, 420, 240), P(5460, 180, 240), P(6060, 420, 240), P(6780, 660, 300), P(7560, 300, 180), P(8922, 420, 240)],
    plates: [plate(1620, 420), plate(6540, 420), plate(7980, 360), plate(4200, 540)],
    butters: [butter(4980, 360)],
    drawers: [drawer('V', 3060, 300, 240), drawer('H', 8280, 420, 240)],
    wardrobes: [honey(2100, 0, 540), honey(2400, 180, 600), honey(3960, 360, 180), honey(4140, 0, 420), honey(5880, 180, 300), honey(7020, 0, 540), honey(7320, 180, 600)],
    breadcutters: [saw(7080, 420), saw(7262, 302)],
    targetTime: 15.5,
  }),
    width: 10140,
  },
  // Level 59 (2026-11-27 export)
  58: level('Level 59', [690, 460], [8100, 340], {
    platforms: [P(1020, 480, 360), P(2250, 360, 120), P(2880, 240, 180), P(3600, 480, 180), P(4500, 300, 180), P(6840, 420, 180), P(7980, 420, 240), P(3180, 600, 240), P(4860, 600, 180), P(5700, 420, 240)],
    plates: [plate(2580, 300), plate(6180, 300), plate(6540, 360)],
    drawers: [drawer('H', 1620, 420, 300), drawer('V', 4080, 540, 300, -1), drawer('H', 7260, 360, 300)],
    wardrobes: [honey(3180, 0, 420), honey(3000, 360, 300), honey(4980, 360, 120), honey(5280, 480, 120), honey(5280, 180, 120), honey(4980, 60, 120)],
    breadcutters: [saw(2160, 300), saw(6420, 120), saw(6420, 180), saw(3182, 422), saw(4982, 302), saw(4982, 242), saw(4982, 182), saw(5282, 302), saw(5282, 362), saw(5282, 422), saw(5042, 422), saw(5222, 542), saw(5042, 122), saw(5222, 242)],
    targetTime: 11,
  }),
  // Level 60 (was 30): The Graubrot Golem's arena. Unused since the fight
  // exists (levels.js replaces it with the boss arena); kept as the old
  // saw-wave room on a honey floor.
  59: sawRoom('The Graubrot Golem', {
    platforms: [...ROOM_ENDS, P(1380, 540, 240), P(1740, 540, 240), P(2100, 540, 240), P(2400, 540, 120)],
    wardrobes: [
      wardrobe(1380, 60, 360), wardrobe(2460, 60, 360),
      honey(1620, 540, 120), honey(2040, 540, 120), honey(2340, 480, 180),
    ],
    targetTime: 60,
  }),

  // ── 61–70 jelly ────────────────────────────────────────────────────────
  // Level 61 (was 31)
  60: level('Level 61', [750, 460], [3120, 280], {
    platforms: [P(1080, 480, 240), P(1500, 360, 240), P(2220, 360, 240), P(3000, 360, 240)],
    gellos: [jelly(1860, 540, 300), jelly(2640, 600, 240)],
    targetTime: 6,
  }),
  // Level 64 (was 32)
  63: level('Level 64', [690, 460], [5280, 340], {
    platforms: [P(1020, 480, 360), P(2220, 480, 180), P(3660, 360, 240), P(4080, 420, 180), P(5160, 420, 240)],
    butters: [butter(1560, 420)],
    stoves: [stove(1, 2640, 360), stove(2, 4620, 360)],
    plates: [plate(3000, 300)],
    gellos: [jelly(1860, 600, 240), jelly(3300, 600, 240)],
    targetTime: 8,
  }),
  // Level 67 (2026-11-27 export)
  66: level('Level 67', [750, 460], [6540, 340], {
    platforms: [P(1020, 480, 360), P(2580, 420, 180), P(3000, 300, 300), P(4380, 300, 180), P(6420, 420, 240), P(3540, 600, 240)],
    stoves: [stove(2, 4740, 420)],
    plates: [plate(5460, 300), plate(6120, 360)],
    gellos: [jelly(2160, 600, 300), jelly(5760, 600, 240), { x: 3540, y: 180, w: 60, h: 240, orientation: 'vertical', isGello: true }],
    drawers: [drawer('H', 1560, 420, 300), drawer('V', 5100, 480, 240, -1), drawer('V', 4020, 600, 300, -1)],
    wardrobes: [honey(3240, 420, 180)],
    breadcutters: [saw(2312, 180), saw(5802, 300)],
    targetTime: 9.5,
  }),
  // Level 68 (2026-11-27 export)
  67: level('Level 68', [690, 460], [6540, 340], {
    platforms: [P(1020, 480, 360), P(1920, 420, 180), P(3480, 240, 300), P(6420, 420, 240), P(3960, 600, 300)],
    plates: [plate(3222, 360), plate(6000, 420), plate(4980, 420)],
    butters: [butter(5280, 360)],
    gellos: [jelly(1500, 600, 240), jelly(2820, 600, 240), jelly(4500, 600, 240), jelly(5580, 600, 240), { x: 4020, y: 180, w: 60, h: 180, orientation: 'vertical', isGello: true }],
    drawers: [drawer('H', 2280, 360, 240)],
    wardrobes: [honey(4740, 420, 120), honey(4500, 240, 120), honey(3720, 360, 180)],
    breadcutters: [saw(2922, 240), saw(3960, 360), saw(4020, 360)],
    targetTime: 13,
  }),
  // Level 69 (2026-11-27 export)
  68: level('Level 69', [690, 460], [7440, 340], {
    platforms: [P(1020, 480, 360), P(1920, 420, 180), P(3660, 660, 300), P(5100, 420, 180), P(5820, 420, 180), P(7320, 420, 240), P(4260, 300, 180)],
    plates: [plate(3000, 300), plate(6960, 360)],
    gellos: [jelly(1620, 600, 180), jelly(3240, 600, 240), jelly(5520, 600, 180), { x: 3900, y: 120, w: 60, h: 120, orientation: 'vertical', isGello: true }],
    drawers: [drawer('H', 2340, 360, 240), drawer('V', 4740, 540, 300, -1), drawer('H', 6240, 360, 300)],
    wardrobes: [honey(4140, 480, 120), honey(3900, 360, 120), honey(4140, 240, 120)],
    breadcutters: [saw(1832, 422), saw(1832, 482), saw(5622, 300), saw(4142, 422), saw(4142, 362), saw(3902, 242), saw(3902, 302), saw(3902, 482), saw(4142, 182), saw(3542, 602), saw(3542, 542), saw(3542, 482), saw(3542, 422), saw(3542, 362)],
    targetTime: 11.5,
  }),
  // Level 70 (2026-11-28 export)
  69: sawRoom('Level 70', {
    platforms: [...ROOM_ENDS],
    wardrobes: [honey(2460, 60, 360), honey(1380, 60, 360), honey(2280, 480, 180), honey(1800, 360, 180), honey(2040, 360, 180), honey(1560, 480, 180), honey(1620, 240, 120), honey(2220, 240, 120)],
  }),
  // ── 71–80 forks and knives ─────────────────────────────────────────────
  // Levels 71–79 are in chapter-levels.js (rebuilt 2026-11-27).

  // ── 81–90 buttons ──────────────────────────────────────────────────────
  // Levels 81–89 replace the code-written courses in chapter-levels.js.
  // Level 81 (2026-11-28 export)
  80: level('Level 81', [690, 460], [5100, 340], {
    platforms: [P(1020, 480, 360), P(1620, 480, 360), P(2220, 420, 180), P(2640, 420, 360), P(3240, 420, 180), P(3660, 420, 660), P(4560, 420, 180), P(4980, 420, 240)],
    wardrobes: [wardrobe(2580, 60, 180), wardrobe(3960, 60, 240)],
    buttons: [button(2640, 180, 'left', 1), button(3900, 240, 'right', 2)],
    barriers: [barrier(2940, -120, 1, 540), barrier(4260, -120, 2, 540)],
    targetTime: 7.5,
  }),
  // Level 82 (2026-11-28 export)
  81: level('Level 82', [690, 460], [6480, 340], {
    platforms: [P(1020, 480, 360), P(1620, 420, 180), P(2040, 420, 240), P(2520, 420, 300), P(2340, 540, 180), P(3060, 360, 180), P(3540, 420, 360), P(3360, 240, 120), P(4500, 360, 180), P(4920, 420, 240), P(5400, 420, 300), P(5160, 540, 180), P(5940, 420, 180), P(6360, 420, 240)],
    plates: [plate(4140, 420)],
    wardrobes: [wardrobe(3300, 60, 180)],
    buttons: [button(2460, 420, 'right', 0), button(3360, 60, 'left', 1), button(5280, 480, 'right', 2)],
    barriers: [barrier(2760, -120, 0, 540), barrier(3840, -120, 1, 540), barrier(5340, 480, 2, 60), barrier(5640, -120, 2, 540)],
    targetTime: 9,
  }),
  // Level 83 (2026-11-28 export)
  82: level('Level 83', [690, 460], [6600, 340], {
    platforms: [P(1020, 480, 360), P(2040, 360, 240), P(2520, 360, 300), P(3000, 360, 120), P(2820, 600, 780), P(3840, 480, 180), P(4680, 360, 180), P(5100, 420, 360), P(6060, 420, 180), P(6480, 420, 240)],
    plates: [plate(1680, 420), plate(5700, 360)],
    butters: [butter(4260, 420)],
    wardrobes: [wardrobe(5040, 60, 180), wardrobe(3120, 120, 180)],
    buttons: [button(3060, 180, 'right', 0), button(5100, 180, 'left', 1)],
    barriers: [barrier(5400, -120, 1, 540), barrier(2820, 360, 0, 180, true)],
    breadcutters: [saw(3122, 302), saw(3122, 362), saw(3122, 2), saw(3122, 62)],
    targetTime: 10,
  }),
  // Level 84 (2026-11-28 export)
  83: level('Level 84', [690, 460], [6180, 340], {
    platforms: [P(1020, 480, 360), P(1980, 420, 240), P(2460, 420, 240), P(3000, 420, 360), P(3960, 360, 180), P(4380, 420, 660), P(5640, 360, 180), P(6060, 420, 240)],
    stoves: [stove(1, 1620, 420), stove(2, 3600, 420), stove(1, 5280, 420)],
    wardrobes: [wardrobe(2940, 60, 120), wardrobe(4680, 60, 240)],
    drawers: [drawer('V', 2760, 600, 240, -1)],
    buttons: [button(2880, 120, 'right', 0), button(4620, 240, 'right', 1), button(4740, 240, 'left', 1)],
    barriers: [barrier(3300, -120, 0, 540), barrier(4980, -120, 1, 540)],
    targetTime: 9,
  }),
  // Level 85 (2026-11-28 export)
  84: level('Level 85', [690, 460], [6600, 340], {
    platforms: [P(1020, 480, 360), P(1620, 420, 180), P(2040, 420, 360), P(3000, 420, 240), P(3240, 540, 180), P(4020, 360, 180), P(4860, 420, 360), P(5460, 360, 180), P(5880, 420, 360), P(6480, 420, 240), P(3420, 480, 120), P(3540, 420, 180)],
    plates: [plate(2640, 360)],
    butters: [butter(4440, 420)],
    wardrobes: [wardrobe(2220, 60, 240), wardrobe(5040, 60, 240)],
    buttons: [button(2160, 240, 'right', 9), button(3360, 480, 'right', 9), button(5100, 240, 'left', 9)],
    barriers: [barrier(3960, 180, 0, 240), barrier(6180, -120, 9, 540)],
    targetTime: 10,
  }),
  // Level 86 (2026-11-28 export)
  85: level('Level 86', [690, 460], [6960, 340], {
    platforms: [P(1020, 480, 360), P(1620, 420, 240), P(2100, 420, 180), P(2280, 660, 540), P(3000, 480, 180), P(3480, 420, 240), P(3480, 180, 240), P(4080, 420, 240), P(4560, 420, 360), P(5160, 360, 180), P(5580, 240, 180), P(5940, 540, 240), P(6420, 480, 180), P(6840, 420, 240)],
    wardrobes: [wardrobe(2100, 0, 180), honey(2460, 0, 480), honey(3900, 180, 300), wardrobe(4500, 60, 180), honey(5700, 360, 180), honey(5880, 0, 420)],
    buttons: [button(2160, 60, 'left', 0), button(4560, 180, 'left', 1)],
    barriers: [barrier(4860, -120, 1, 540), barrier(2280, 420, 0, 180, true)],
    breadcutters: [saw(4502, 242)],
    targetTime: 10,
  }),
  // Level 87 (2026-11-28 export)
  86: level('Level 87', [690, 460], [7560, 340], {
    platforms: [P(1020, 480, 360), P(1620, 420, 240), P(2160, 480, 240), P(2580, 420, 300), P(3000, 360, 240), P(3600, 420, 660), P(4500, 420, 240), P(4980, 420, 720), P(5940, 360, 180), P(6360, 420, 360), P(6960, 360, 240), P(7440, 420, 240)],
    wardrobes: [wardrobe(3900, 60, 240), wardrobe(5100, 60, 180), wardrobe(5160, 60, 180), wardrobe(5280, 60, 180), wardrobe(5340, 60, 180), wardrobe(5400, 60, 180), wardrobe(5520, 60, 180), wardrobe(6300, 60, 180)],
    forks: [fork(1740, 250, 120), knife(4260, 360, 240), fork(5250, 210, 160), { ...fork(5490, 370, 160, -1), rotation: 0 }, knife(6960, 310, 200)],
    buttons: [button(2940, 240, 'right', 0), button(3840, 240, 'right', 1), button(6360, 180, 'left', 2)],
    barriers: [barrier(3000, 180, 0, 180), barrier(4200, -120, 1, 540), barrier(6660, -120, 2, 540)],
    targetTime: 10,
  }),
  // Level 88 (2026-11-28 export)
  87: level('Level 88', [690, 460], [8220, 340], {
    platforms: [P(1020, 480, 360), P(2142, 360, 240), P(2640, 360, 300), P(3120, 360, 120), P(3300, 360, 300), P(2940, 600, 780), P(4302, 420, 240), P(4800, 420, 240), P(5340, 420, 360), P(6480, 420, 360), P(7080, 360, 180), P(7500, 420, 360), P(8100, 420, 240)],
    wardrobes: [wardrobe(3240, 60, 360), wardrobe(5280, 60, 120), wardrobe(6660, 60, 240)],
    drawers: [drawer('H', 1560, 420, 240), drawer('V', 3900, 480, 180), drawer('V', 5100, 600, 240, -1), drawer('H', 5880, 420, 240)],
    buttons: [button(3180, 180, 'right', 0), button(5220, 120, 'right', 9), button(6720, 240, 'left', 9)],
    barriers: [barrier(7020, 120, 0, 300), barrier(2940, 360, 0, 180, true)],
    targetTime: 11,
  }),
  // Level 89 (2026-11-28 export)
  88: {
  ...level('Level 89', [690, 460], [10260, 340], {
    platforms: [P(1020, 480, 360), P(1980, 420, 240), P(2460, 420, 300), P(2280, 540, 180), P(3360, 420, 240), P(3840, 360, 300), P(4320, 360, 120), P(4500, 360, 300), P(4140, 600, 780), P(5460, 420, 240), P(5940, 420, 240), P(6480, 420, 360), P(7080, 420, 180), P(7500, 420, 180), P(7680, 660, 540), P(8400, 480, 180), P(8820, 420, 660), P(9720, 360, 180), P(10140, 420, 240)],
    stoves: [stove(2, 3000, 360)],
    plates: [plate(1620, 420)],
    gellos: [jelly(5040, 600, 240)],
    wardrobes: [wardrobe(4440, 60, 360), wardrobe(6420, 60, 120), wardrobe(7500, 0, 180), honey(7860, 0, 480), wardrobe(9120, 60, 240)],
    drawers: [drawer('V', 6240, 600, 240, -1)],
    forks: [fork(7170, 250, 120), knife(9720, 280, 220, -1)],
    buttons: [button(2400, 420, 'right', 0), button(4380, 180, 'right', 1), button(6360, 120, 'right', 2), button(7560, 60, 'left', 3), button(9060, 240, 'right', 4)],
    barriers: [barrier(2700, -120, 0, 540), barrier(6780, -120, 2, 540), barrier(9420, -120, 4, 540), barrier(4140, 360, 1, 180, true), barrier(7680, 420, 3, 180, true)],
    targetTime: 13.5,
  }),
    width: 11340,
  },
  // Level 90 (2026-11-28 export)
  89: sawRoom('Level 90', {
    platforms: [...ROOM_ENDS, P(1380, 540, 180), P(1620, 540, 180), P(1860, 540, 180), P(2100, 540, 180), P(2340, 540, 180)],
    wardrobes: [wardrobe(1380, 60, 360), wardrobe(2460, 60, 360)],
    forks: [fork(1590, 690, 240, -1), fork(1830, 690, 240, -1), fork(2070, 690, 240, -1), fork(2310, 690, 240, -1)],
  }),

  // ── 91–100 finale ──────────────────────────────────────────────────────
  // The forks and knives the export had over jelly (Levels 91, 95, 97, 98,
  // 99) were taken out on 2026-11-28: too hard on a bounce.
  // Levels 91–99 replace the code-written courses in chapter-levels.js.
  // Level 91 (2026-11-28 export)
  90: level('Level 91', [690, 460], [6840, 340], {
    platforms: [P(1020, 480, 360), P(1980, 360, 240), P(2760, 360, 240), P(3240, 420, 720), P(4560, 420, 240), P(5340, 360, 300), P(6300, 360, 180), P(6720, 420, 240)],
    plates: [plate(1620, 420), plate(4200, 360)],
    butters: [butter(5880, 420)],
    gellos: [jelly(2340, 600, 240), jelly(4920, 600, 240)],
    wardrobes: [wardrobe(3360, 60, 180), wardrobe(3420, 60, 180), wardrobe(3540, 60, 180), wardrobe(3600, 60, 180), wardrobe(3660, 60, 180), wardrobe(3780, 60, 180)],
    forks: [fork(3510, 210, 160), { ...fork(3750, 370, 160, -1), rotation: 0 }, knife(5340, 310, 200)],
    targetTime: 12,
  }),
  // Level 92 (2026-11-28 export)
  91: level('Level 92', [690, 460], [7500, 340], {
    platforms: [P(1020, 480, 360), P(1620, 420, 180), P(2040, 420, 240), P(2280, 540, 180), P(4362, 420, 180), P(4800, 420, 660), P(6000, 360, 300), P(6900, 360, 240), P(7380, 420, 240), P(2580, 420, 240), P(2460, 480, 120)],
    stoves: [stove(1, 3480, 420)],
    plates: [plate(6540, 420)],
    butters: [butter(3060, 360)],
    gellos: [jelly(5580, 600, 240)],
    wardrobes: [wardrobe(5100, 60, 240)],
    drawers: [drawer('H', 3780, 420, 240)],
    forks: [fork(6150, 190, 120), fork(6780, 600, 240, -1)],
    buttons: [button(2400, 480, 'right', 0), button(5160, 240, 'left', 1)],
    barriers: [barrier(2760, -120, 0, 540), barrier(5400, -120, 1, 540)],
    breadcutters: [saw(5162, 182)],
    targetTime: 12,
  }),
  // Level 93 (2026-11-28 export)
  92: level('Level 93', [690, 460], [7626, 340], {
    platforms: [P(1020, 480, 360), P(3264, 420, 240), P(3720, 420, 240), P(4260, 420, 360), P(7506, 420, 240)],
    stoves: [stove(2, 2202, 360), stove(1, 2964, 420), stove(2, 5682, 420), stove(1, 6444, 420)],
    plates: [plate(5382, 360)],
    wardrobes: [wardrobe(4200, 60, 120)],
    drawers: [drawer('H', 1560, 420, 300), drawer('V', 2562, 300, 240), drawer('V', 4020, 600, 240, -1), drawer('H', 4800, 420, 240), drawer('V', 6042, 480, 240, -1), drawer('H', 6744, 360, 300)],
    buttons: [button(4140, 120, 'right', 0)],
    barriers: [barrier(4560, -120, 0, 540)],
    breadcutters: [saw(1800, 180), saw(2844, 240)],
    targetTime: 13,
  }),
  // Level 94 (2026-11-28 export)
  93: level('Level 94', [690, 460], [8760, 340], {
    platforms: [P(1020, 480, 360), P(1980, 420, 240), P(2460, 420, 180), P(2640, 660, 540), P(3360, 480, 240), P(3900, 420, 240), P(3900, 180, 240), P(4500, 420, 240), P(4860, 660, 300), P(5640, 300, 240), P(6120, 420, 240), P(6600, 420, 960), P(8220, 420, 180), P(8640, 420, 240)],
    butters: [butter(1560, 420), butter(7800, 360)],
    wardrobes: [wardrobe(2460, 0, 180), honey(2820, 0, 480), honey(4320, 180, 300), honey(5100, 0, 540), honey(5400, 180, 600), wardrobe(6720, 60, 180), wardrobe(6780, 60, 180), wardrobe(6900, 60, 180), wardrobe(6960, 60, 180), wardrobe(7020, 60, 180), wardrobe(7140, 60, 180), wardrobe(7200, 60, 180), wardrobe(7260, 60, 180), wardrobe(7380, 60, 180)],
    forks: [fork(1860, 600, 240, -1), knife(5204, 420, 152), fork(5760, 130, 120), fork(6870, 210, 160), { ...fork(7110, 370, 160, -1), rotation: 0 }, fork(7350, 210, 160)],
    buttons: [button(2520, 60, 'left', 0)],
    barriers: [barrier(2640, 420, 0, 180, true)],
    targetTime: 13,
  }),
  // Level 95 (2026-11-28 export)
  94: level('Level 95', [690, 460], [7902, 340], {
    platforms: [P(1020, 480, 360), P(1620, 420, 240), P(2400, 360, 180), P(3222, 480, 240), P(3720, 540, 240), P(4080, 420, 240), P(3720, 300, 240), P(4080, 180, 240), P(4620, 240, 240), P(5460, 420, 240), P(6240, 360, 240), P(7242, 360, 300), P(7782, 420, 240)],
    plates: [plate(5100, 360)],
    gellos: [jelly(1980, 600, 240), jelly(5820, 600, 240)],
    drawers: [drawer('V', 2820, 420, 180), drawer('H', 6660, 420, 240)],
    forks: [knife(4124, 370, 150), knife(3916, 250, 150, -1), knife(4124, 130, 150), knife(7242, 310, 200)],
    targetTime: 13.5,
  }),
  // Level 96 (2026-11-28 export)
  95: level('Level 96', [690, 460], [8820, 340], {
    platforms: [P(1020, 480, 360), P(2040, 420, 360), P(1860, 240, 120), P(2640, 360, 240), P(3120, 360, 300), P(3600, 360, 120), P(3780, 360, 300), P(3420, 600, 780), P(4440, 480, 180), P(5220, 360, 180), P(5640, 240, 180), P(6000, 540, 240), P(6480, 420, 240), P(7320, 420, 360), P(8280, 420, 180), P(8700, 420, 240)],
    stoves: [stove(2, 6960, 360)],
    plates: [plate(1620, 420), plate(4860, 420), plate(7920, 360)],
    wardrobes: [wardrobe(1800, 60, 180), wardrobe(3720, 60, 360), honey(5760, 360, 180), honey(5940, 0, 420), wardrobe(7260, 60, 180)],
    forks: [fork(6600, 250, 120)],
    buttons: [button(1860, 60, 'left', 0), button(3660, 180, 'right', 1), button(7320, 180, 'left', 2)],
    barriers: [barrier(2340, -120, 0, 540), barrier(7620, -120, 2, 540), barrier(3420, 360, 1, 180, true)],
    targetTime: 13.5,
  }),
  // Level 97 (2026-11-28 export)
  96: {
  ...level('Level 97', [690, 460], [10302, 340], {
    platforms: [P(1020, 480, 360), P(2640, 420, 240), P(3420, 360, 240), P(3900, 420, 960), P(5460, 420, 180), P(5760, 660, 300), P(6540, 300, 180), P(7320, 420, 180), P(7740, 420, 240), P(7980, 540, 180), P(9702, 360, 240), P(10182, 420, 240), P(8160, 480, 120), P(8280, 420, 240)],
    stoves: [stove(1, 2280, 420), stove(2, 6960, 360)],
    plates: [plate(1620, 420), plate(5100, 360)],
    butters: [butter(1920, 360), butter(8760, 360)],
    gellos: [jelly(3000, 600, 240)],
    wardrobes: [wardrobe(4020, 60, 180), wardrobe(4080, 60, 180), wardrobe(4200, 60, 180), wardrobe(4260, 60, 180), wardrobe(4320, 60, 180), wardrobe(4440, 60, 180), wardrobe(4500, 60, 180), wardrobe(4560, 60, 180), wardrobe(4680, 60, 180), honey(6000, 0, 540), honey(6300, 180, 600)],
    drawers: [drawer('H', 9120, 420, 240)],
    forks: [fork(4170, 210, 160), { ...fork(4410, 370, 160, -1), rotation: 0 }, fork(4650, 210, 160), knife(9720, 240, 240, -1)],
    buttons: [button(8100, 480, 'right', 0)],
    barriers: [barrier(8460, -120, 0, 540)],
    breadcutters: [saw(6060, 420)],
    targetTime: 17.5,
  }),
    width: 11400,
  },
  // Level 98 (2026-11-28 export)
  97: {
  ...level('Level 98', [690, 460], [9240, 340], {
    platforms: [P(1020, 480, 360), P(1980, 420, 240), P(2460, 420, 360), P(3420, 420, 240), P(3900, 420, 240), P(4440, 420, 360), P(5400, 420, 240), P(6180, 420, 180), P(6600, 420, 240), P(6840, 540, 180), P(8040, 420, 240), P(8520, 420, 360), P(9120, 420, 240), P(7020, 480, 120), P(7140, 420, 240)],
    stoves: [stove(2, 1620, 420), stove(1, 5040, 360)],
    plates: [plate(3060, 360)],
    butters: [butter(7620, 360)],
    gellos: [jelly(5760, 600, 240)],
    wardrobes: [wardrobe(2640, 60, 240), wardrobe(4380, 60, 120)],
    drawers: [drawer('V', 4200, 600, 240, -1)],
    forks: [fork(3300, 600, 240, -1), knife(8040, 370, 200)],
    buttons: [button(2580, 240, 'right', 9), button(4320, 120, 'right', 9), button(6960, 480, 'right', 9)],
    barriers: [barrier(2760, 0, 0, 420), barrier(4740, 0, 0, 420), barrier(7320, 0, 0, 420)],
    targetTime: 14.5,
  }),
    width: 10320,
  },
  // Level 99 (2026-11-28 export)
  98: {
  ...level('Level 99', [690, 460], [11040, 340], {
    platforms: [P(1020, 480, 360), P(1980, 480, 240), P(2460, 540, 240), P(2820, 420, 240), P(2460, 300, 240), P(2820, 180, 240), P(3360, 240, 240), P(3840, 420, 720), P(4800, 360, 240), P(5280, 360, 300), P(5760, 360, 120), P(5940, 360, 300), P(5580, 600, 780), P(6600, 480, 180), P(6900, 660, 300), P(7680, 300, 180), P(8100, 240, 180), P(8820, 420, 180), P(9240, 420, 660), P(10440, 360, 240), P(10920, 420, 240)],
    stoves: [stove(2, 8460, 540)],
    plates: [plate(1620, 420)],
    gellos: [jelly(10020, 600, 240)],
    wardrobes: [wardrobe(3960, 60, 180), wardrobe(4020, 60, 180), wardrobe(4140, 60, 180), wardrobe(4200, 60, 180), wardrobe(4260, 60, 180), wardrobe(4380, 60, 180), wardrobe(5880, 60, 360), honey(7140, 0, 540), honey(7440, 180, 600), honey(8220, 360, 180), honey(8400, 0, 420), wardrobe(9540, 60, 240)],
    forks: [knife(2864, 370, 150), knife(2656, 250, 150, -1), knife(2864, 130, 150), fork(4110, 210, 160), { ...fork(4350, 370, 160, -1), rotation: 0 }, knife(7244, 420, 152), fork(10560, 190, 120)],
    buttons: [button(5820, 180, 'right', 0), button(9480, 240, 'right', 1)],
    barriers: [barrier(9840, -120, 1, 540), barrier(5580, 360, 0, 180, true)],
    targetTime: 15.5,
  }),
    width: 12120,
  },
};

// Unfinished editor work, not in the story. Level 54's export from 2026-11-13
// ends at x ≈ 2880 while its goal shelf is at x = 5280. Finish it in the level
// editor, then move it into SAVED_LEVEL_LAYOUTS[53].
export const DRAFT_LAYOUTS = {
  53: level('Level 54', [870, 460], [5400, 340], {
    platforms: [P(1200, 540, 360), P(5280, 420, 240), P(2040, 540, 240)],
    plates: [plate(1440, 300), plate(2160, 300)],
    wardrobes: [honey(1800, 300, 300), honey(2820, 120, 420), honey(2520, 60, 300)],
    breadcutters: [saw(1802, 242), saw(2282, 542), saw(2282, 482), saw(2282, 422), saw(2282, 362), saw(2282, 302)],
    targetTime: 8,
  }),
};
