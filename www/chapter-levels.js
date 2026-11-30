// Story levels written in code, filling the chapters around the authored ones
// (see saved-levels.js for the chapter plan). Keys are zero-based level
// indexes; saved-levels.js entries win over these.
//
// Each level is a route: a list of steps, each "a gap, then an object". The
// numbers are px; heights are the object's top (shelf tops sit at 240–540,
// jelly pits at 600). Check every change with `node scripts/check-levels.mjs`:
// it searches each level for a route to the toaster on which every landing is
// on screen when the toast is launched (no blind jumps), and with
// `node scripts/check-timing.mjs`, which plays the stoves, plates, forks,
// knives, saws and honey slides with the game's clocks.
//
// Two rules the checker enforces or the steps are built around:
//   - Jelly: the shelf before a pit and the shelf after it are at most 540 px
//     apart, so the landing is in view before the bounce.
//   - Honey is only a wall to jump off (hb, ch, ss), never a post or a wall
//     in the way.
//
// Difficulty inside a chapter: the first new levels use wider objects and
// shorter gaps, later ones longer gaps, more height changes and more of the
// earlier obstacles mixed in, leading up to the authored gauntlets.
import {
  platform, plate, butter, stove, saw, drawer, wardrobe, honey, jelly, fork,
  stab, rise, sweep, knife, button, barrier, gate, chimney, honeyBack, slideShaft, level, sawRoom, ROOM_ENDS,
} from './level-parts.js';

export const START_SHELF_END = 1380; // the start shelf is 1020–1380 at y = 480

// Step builders. `gap` is measured from the end of the previous object.
// Options (last argument) add hazards to the step:
//   stab: fork stabbing down onto this object (value = travel, true = 120)
//   rise: fork rising out of the gap before this object (true = 240)
//   knife: [y, travel, dir] knife sweeping across the gap before this object
//   sweep: travel — knife sliding along this object's top
//   saws: [[dx, y], ...] saws placed relative to this object's left edge
//   hang: h — a wardrobe hanging from y = 60 over the gap before this object
//         (its top stays out of reach), so the jump has to stay low
export const step = (kind, gap, args, opts = {}) => ({ kind, gap, args, opts });
export const sh = (gap, y, w = 180, opts) => step('shelf', gap, { y, w }, opts);
export const pl = (gap, y, opts) => step('plate', gap, { y }, opts);
export const bu = (gap, y, opts) => step('butter', gap, { y }, opts);
export const st = (type, gap, y, opts) => step('stove', gap, { type, y }, opts);
export const je = (gap, w, opts, y = 600) => step('jelly', gap, { y, w }, opts);
export const dH = (gap, y, travel, opts) => step('drawerH', gap, { y, travel }, opts);
export const dV = (gap, y, travel, dir = 1, opts) => step('drawerV', gap, { y, travel, dir }, opts);
// Honey wall with an upper shelf (level-parts.js honeyBack). Come in at about
// its height `y`; the route leaves from the upper shelf at y - 240.
export const hb = (gap, y, opts) => step('honeyBack', gap, { y }, opts);
// Honey chimney (level-parts.js chimney): floor at y = 660, left over the far
// wall's top at 180. The next object goes 180 px on, at 240–360.
// Options knifeAt: y (a knife across the shaft) / sawAt: y (a saw on the
// hanging wall's face) make the climb timed.
export const ch = (gap, opts) => step('chimney', gap, {}, opts);
// Honey slide shaft (level-parts.js slideShaft): entry shelf at y (240 or
// 300, so come in from about y + 120), exit at y + 300 (the next object at
// most 120 px higher). Option stove: 1 | 2 makes the exit a stove.
export const ss = (gap, y, opts) => step('shaft', gap, { y }, opts);
// A button room: a shelf at `y` whose right end is closed by a barrier, and
// the button that opens it. The barrier is always on screen from the button.
//   'front' — the button is on the barrier itself, `reach` px above the shelf
//   'back'  — a wall hangs over the gap before the shelf (so come in low);
//             the button is on its far side: turn round and jump back up at it
//   'upper' — a wall and a small upper shelf hang over the gap (gap 300): go
//             back up onto the shelf, the button is on the wall above it
// Options: w (360), wallSaw: true (a saw under the wall), plus the hazard
// options above. The button is 180 px above the shelf it is jumped at from
// (reach; more than that is out of a jump's range).
export const rm = (gap, y, type, opts) => step('room', type === 'upper' ? Math.max(gap, 300) : gap, { y, type }, opts);
// A set piece (the builders below): build(out, x0, state) adds its objects
// and returns { w, top }. Placed on the 60 px grid.
export const cu = (gap, build, opts) => step('custom', gap, { build }, opts);

// The level parts a course is collected into.
export const emptyParts = () => ({
  platforms: [],
  plates: [], butters: [], stoves: [], gellos: [], drawers: [], wardrobes: [], forks: [], breadcutters: [],
  buttons: [], barriers: [],
});

// Places one step into `out`. state: { x: end of the previous object,
// group: next button group }, both moved on; state.top is the placed object's
// top. Also used by the endless mode's generator (endless.js).
export function placeStep(out, { kind, gap, args, opts }, state) {
  const x = state.x;
  const gapStart = x;
  // Walls sit on the 60 px grid (drawers leave the route between grid lines).
  const onGrid = kind === 'room' || kind === 'custom' || kind === 'chimney' || kind === 'honeyBack' || kind === 'shaft';
  const x0 = onGrid ? Math.round((x + gap) / 60) * 60 : x + gap;
  let w = 120;
  let top = args.y;
  switch (kind) {
    case 'shelf': w = args.w; out.platforms.push(platform(x0, args.y, w)); break;
    case 'plate': out.plates.push(plate(x0, args.y)); break;
    case 'butter': w = 180; out.butters.push(butter(x0, args.y)); break;
    case 'stove': out.stoves.push(stove(args.type, x0, args.y)); break;
    case 'jelly': w = args.w; out.gellos.push(jelly(x0, args.y, w)); break;
    case 'drawerH': w = 162 + args.travel; out.drawers.push(drawer('H', x0, args.y, args.travel)); break;
    case 'drawerV': w = 162; out.drawers.push(drawer('V', x0, args.y, args.travel, args.dir)); break;
    case 'honeyBack': {
      const c = honeyBack(x0, args.y);
      w = 480; top = args.y - 240;
      out.platforms.push(...c.platforms);
      out.wardrobes.push(...c.walls);
      break;
    }
    case 'chimney': {
      const c = chimney(x0, 660, { knife: opts.knifeAt, saw: opts.sawAt });
      w = 600; top = 660;
      out.platforms.push(...c.platforms);
      out.wardrobes.push(...c.walls);
      out.forks.push(...c.forks);
      out.breadcutters.push(...c.saws);
      break;
    }
    case 'shaft': {
      const c = slideShaft(x0, args.y, { stove: opts.stove });
      w = c.width; top = args.y + 300;
      out.platforms.push(...c.platforms);
      out.wardrobes.push(...c.walls);
      out.stoves.push(...c.stoves);
      break;
    }
    case 'room': {
      const { y, type } = args;
      w = opts.w || 360;
      out.platforms.push(platform(x0, y, w));
      out.barriers.push(...gate(x0 + w - 60, y, state.group));
      let wallX = null;
      let wallBottom = 0;
      if (type === 'front') {
        out.buttons.push(button(x0 + w - 120, y - (opts.reach || 180) - 60, 'right', state.group));
      } else if (type === 'back') {
        wallX = x0 - 60;
        wallBottom = Math.max(120, y - (opts.reach || 180));
        out.buttons.push(button(x0, wallBottom - 60, 'left', state.group));
      } else {
        wallX = x0 - 240;
        wallBottom = y - 180;
        out.platforms.push(platform(x0 - 180, y - 180, 120));
        out.buttons.push(button(x0 - 180, Math.max(60, y - 180 - (opts.reach || 180)), 'left', state.group));
      }
      if (wallX !== null) {
        out.wardrobes.push(wardrobe(wallX, 60, wallBottom - 60));
        if (opts.wallSaw) out.breadcutters.push(saw(wallX + 2, wallBottom + 2));
      }
      state.group += 1;
      break;
    }
    case 'custom': {
      const piece = args.build(out, x0, state);
      w = piece.w;
      top = piece.top;
      break;
    }
    default: throw new Error(`Unknown step ${kind}`);
  }
  if (opts.stab) out.forks.push(stab(x0 + w / 2, top, opts.stab === true ? 120 : opts.stab));
  if (opts.rise) out.forks.push(rise(gapStart + gap / 2, opts.rise === true ? 240 : opts.rise));
  if (opts.knife) {
    const [ky, travel, dir = 1] = opts.knife;
    out.forks.push(knife(dir > 0 ? gapStart : x0, ky, travel, dir));
  }
  if (opts.sweep) out.forks.push(sweep(x0, top, opts.sweep));
  for (const [dx, sy] of opts.saws || []) out.breadcutters.push(saw(x0 + dx, sy));
  if (opts.hang) out.wardrobes.push(wardrobe(gapStart + Math.round(gap / 120) * 60 - 30, 60, opts.hang));
  state.x = x0 + w;
  state.top = top;
}

// ── Set pieces (placed with cu) ──────────────────────────────────────────
// Forks and knives in these always guard a jump that starts on a safe shelf:
// the player can lie still, watch the rhythm and go.

// "Under the counter": a long shelf with a low ceiling of cabinets hanging
// over it. Forks stab down through slots in the ceiling (`n` of them, 240 px
// apart) all the way to the floor; between them the floor is safe. Hop from
// gap to gap under the ceiling while each fork is up. `alt`: neighbouring
// forks move in turn (one is up while the next is down), otherwise all
// together. Open sky over the first and last 120 px to jump in and out.
export const counter = (n = 3, { y = 420, alt = true, travel = 160 } = {}) => (out, x0) => {
  const w = 240 + n * 240;
  const ceiling = y - 180;
  out.platforms.push(platform(x0, y, w));
  const slots = Array.from({ length: n }, (_, i) => x0 + 240 + i * 240);
  for (let cx = x0 + 120; cx < x0 + w - 120; cx += 60) {
    if (!slots.includes(cx)) out.wardrobes.push(wardrobe(cx, 60, ceiling - 60));
  }
  slots.forEach((sx, i) => {
    const up = ceiling - 30; // tip just below the ceiling
    const first = !alt || i % 2 === 0;
    // Both point down; the second kind starts at the bottom and rises first.
    out.forks.push(first ? fork(sx + 30, up, travel, 1) : { ...fork(sx + 30, up + travel, travel, -1), rotation: 0 });
  });
  return { w, top: y };
};

// "Knife block": a zigzag tower of four shelves, 120 px up each, left and
// right. A knife skims over each of the upper three: land and take off when it
// is at the other end, lying flat under it is safe. Left from the top floor
// (top = 180): put the next shelf 300 px on at y = 240, out of reach from the
// second floor, so the tower can't be cut short.
export const knifeTower = ({ y = 540, travel = 150 } = {}) => (out, x0) => {
  out.platforms.push(
    platform(x0, y, 240), platform(x0 + 360, y - 120, 240),
    platform(x0, y - 240, 240), platform(x0 + 360, y - 360, 240),
  );
  out.forks.push(
    sweep(x0 + 360 + 44, y - 120, travel), sweep(x0 + 240 - 44, y - 240, travel, -1),
    sweep(x0 + 360 + 44, y - 360, travel),
  );
  return { w: 600, top: y - 360 };
};

// Button set pieces. Each takes the next button group (state.group) unless
// `group` is given: pieces sharing one group need every one of their buttons
// pressed (see `cageGate`).
const takeGroup = (state, group) => (group ?? state.group++);

// Cellar: a dip in the floor, 120 px deep, closed by a red post with the
// button; the far shelf starts just past the post (open sky above the button,
// so the hop out is easy). Drop in, bump the button (post and gate open
// together), hop out onto the far shelf, whose end is the gate.
export const cellar = ({ y = 420, group, gate: closes = true } = {}) => (out, x0, state) => {
  const g = takeGroup(state, group);
  out.platforms.push(platform(x0, y, 240), platform(x0 + 480, y, 300), platform(x0 + 240, y + 120, 180));
  out.barriers.push(barrier(x0 + 420, y + 60, g, 60));
  out.buttons.push(button(x0 + 360, y + 60, 'right', g));
  if (closes) out.barriers.push(...gate(x0 + 720, y, g));
  return { w: 780, top: y };
};

// Both sides: a wall hangs over a long shelf with a button on each face; the
// gate opens once both are pressed. Bump the near one, hop under the wall,
// turn round for the far one.
export const bothSides = ({ y = 420 } = {}) => (out, x0, state) => {
  const g = takeGroup(state);
  out.platforms.push(platform(x0, y, 660));
  out.wardrobes.push(wardrobe(x0 + 300, 60, y - 180));
  out.buttons.push(button(x0 + 240, y - 180, 'right', g), button(x0 + 360, y - 180, 'left', g));
  out.barriers.push(...gate(x0 + 600, y, g));
  return { w: 660, top: y };
};

// Hatch: the way on is blocked by a wall standing on the shelf; the button on
// it opens a trapdoor in the floor (a lying barrier). Drop through into the
// low corridor underneath and leave it at the far end, 240 px lower. A barrier
// post of the same group closes the corridor's near end until then.
export const hatch = ({ y = 360 } = {}) => (out, x0, state) => {
  const g = takeGroup(state);
  // The shelf beyond the trapdoor is split by the wall (down to the shelf's
  // underside), so nothing counts the far half as reachable from the near one.
  out.platforms.push(
    platform(x0, y, 300), platform(x0 + 480, y, 120), platform(x0 + 660, y, 300), platform(x0 + 300, y + 240, 780),
  );
  out.barriers.push(barrier(x0 + 300, y, g, 180, true), barrier(x0 + 240, y + 60, g, 180));
  out.wardrobes.push(wardrobe(x0 + 600, 60, y));
  out.buttons.push(button(x0 + 540, y - 180, 'right', g));
  return { w: 1080, top: y + 240 };
};

// Lift button: the button is too high to jump at from the shelf; ride the
// lift (a drawer rising out of the pit) and jump from its top. The gated exit
// is under the button's wall.
export const liftButton = ({ y = 420, group, gate: closes = true } = {}) => (out, x0, state) => {
  const g = takeGroup(state, group);
  out.platforms.push(platform(x0, y, 240), platform(x0 + 540, y, 360));
  out.drawers.push(drawer('V', x0 + 300, 600, 240, -1));
  out.wardrobes.push(wardrobe(x0 + 480, 60, 120));
  out.buttons.push(button(x0 + 420, 120, 'right', g));
  if (closes) out.barriers.push(...gate(x0 + 840, y, g));
  return { w: 900, top: y };
};

// Honey hatch: a shelf with a trapdoor, a honey wall at its far end and a wall
// hanging over its near end with the button high on its far face, out of a
// jump's reach. Jump high onto the honey, launch straight back across the room
// into the button, then drop through the trapdoor and leave under the honey.
export const honeyHatch = ({ y = 420 } = {}) => (out, x0, state) => {
  const g = takeGroup(state);
  out.platforms.push(platform(x0, y, 180), platform(x0 + 180, y + 240, 540));
  out.barriers.push(barrier(x0 + 180, y, g, 180, true), barrier(x0 + 120, y + 60, g, 180));
  out.wardrobes.push(wardrobe(x0, 0, 180), honey(x0 + 360, 0, y + 60));
  out.buttons.push(button(x0 + 60, 60, 'left', g));
  return { w: 720, top: y + 240 };
};

// A gate for buttons placed elsewhere with the same `group` (cellar and
// liftButton with gate: false, wall buttons from `wallButton`).
export const cageGate = (group, { y = 420 } = {}) => (out, x0) => {
  out.platforms.push(platform(x0, y, 360));
  out.barriers.push(...gate(x0 + 300, y, group));
  return { w: 360, top: y };
};
// A shelf under a hanging wall with a button on the wall's near face (bump it
// on the way) or far face (turn back for it).
export const wallButton = (group, { y = 420, side = 'near', w = 360 } = {}) => (out, x0) => {
  out.platforms.push(platform(x0, y, w));
  const wallX = x0 + 180;
  out.wardrobes.push(wardrobe(wallX, 60, y - 180));
  out.buttons.push(side === 'near' ? button(wallX - 60, y - 180, 'right', group) : button(wallX + 60, y - 180, 'left', group));
  return { w, top: y };
};

export function course(name, steps, { goalGap = 300, goalY = 420, targetTime, extra = {} } = {}) {
  const out = emptyParts();
  out.platforms.push(platform(1020, 480, 360));
  const state = { x: START_SHELF_END, group: 0 };
  for (const item of steps) placeStep(out, item, state);
  const x = state.x;
  const goalShelfX = x + goalGap;
  out.platforms.push(platform(goalShelfX, goalY, 240));
  const goalX = goalShelfX + 120;
  return level(name, [690, 460], [goalX, goalY - 80], {
    ...out,
    width: Math.max(10020, goalShelfX + 1200),
    targetTime: targetTime ?? Math.round((steps.length * 0.9 + 2) * 2) / 2,
    ...extra,
  });
}

export const CHAPTER_LEVEL_LAYOUTS = {
  // ── 11–20 plates ───────────────────────────────────────────────────────
  // Level 15: plate pairs between rest shelves.
  14: course('Level 15', [
    pl(300, 420), pl(240, 360), sh(300, 420), pl(300, 480), pl(300, 420), pl(240, 360),
    sh(300, 360, 180), pl(300, 420), pl(240, 360), pl(300, 360),
  ], { goalGap: 300 }),
  // Level 17: a plate staircase up, a drop, and another climb.
  16: course('Level 17', [
    pl(240, 420), pl(180, 300), pl(180, 240), sh(180, 300, 120), pl(300, 420), pl(300, 540),
    pl(240, 480), pl(180, 360), pl(180, 240), sh(180, 300, 180), pl(300, 420), pl(240, 360),
    pl(300, 480), pl(240, 360),
  ], { goalGap: 300 }),
  // Level 18: long plate runs, wider gaps, only two rest shelves.
  17: course('Level 18', [
    pl(300, 420), pl(240, 300), pl(300, 420), pl(240, 300), sh(300, 360, 120), pl(300, 480),
    pl(240, 360), pl(240, 240), pl(300, 360), pl(300, 480), sh(240, 420, 120), pl(240, 300),
    pl(300, 420), pl(240, 360),
  ], { goalGap: 300 }),

  // ── 21–30 butter ───────────────────────────────────────────────────────
  // Level 22: butter between wide shelves; a slide carries you on.
  21: course('Level 22', [
    bu(240, 420), sh(240, 420, 240), bu(300, 360), sh(240, 360, 180), bu(240, 420), bu(240, 480), bu(180, 420),
  ], { goalGap: 180 }),
  // Level 23: butter and plates.
  22: course('Level 23', [
    pl(300, 420), bu(240, 360), sh(300, 420), bu(240, 480), pl(240, 420), bu(240, 300), pl(300, 360),
    sh(240, 300), bu(300, 420), pl(240, 480), pl(300, 420),
  ], { goalGap: 240 }),
  // Level 25: butter at changing heights, plates in between.
  24: course('Level 25', [
    bu(240, 420), bu(240, 300), pl(240, 360), bu(240, 480), pl(240, 420), sh(240, 300, 120), bu(300, 360),
    bu(240, 480), pl(240, 420), bu(240, 300), pl(300, 360), bu(240, 480), pl(240, 420), pl(300, 360),
  ], { goalGap: 240 }),
  // Level 26: hanging wardrobes force low arcs over the butter.
  25: course('Level 26', [
    bu(240, 420), pl(300, 480), bu(240, 480, { hang: 300 }), sh(300, 420), pl(240, 360), bu(300, 420),
    pl(240, 480, { hang: 300 }), bu(300, 420), pl(300, 300), sh(300, 420, 120), bu(240, 480, { hang: 300 }),
    pl(300, 420), bu(240, 480), pl(300, 360), pl(300, 420),
  ], { goalGap: 180 }),
  // Level 28: the long butter run before Level 29.
  27: course('Level 28', [
    bu(240, 480), bu(300, 360), pl(240, 240), bu(300, 420), bu(240, 540), pl(300, 420), bu(240, 300),
    pl(300, 240), bu(300, 360), bu(240, 480), pl(300, 360), bu(240, 300), pl(300, 420), bu(240, 480),
    pl(300, 360), bu(240, 300), pl(300, 420),
  ], { goalGap: 180 }),

  // ── 31–40 stoves ───────────────────────────────────────────────────────
  // Level 32: stoves between shelves.
  31: course('Level 32', [
    st(1, 240, 420), sh(300, 360), st(2, 240, 420), st(1, 300, 360), sh(240, 420), st(2, 300, 360), st(1, 240, 420),
  ], { goalGap: 300 }),
  // Level 33: stoves and plates.
  32: course('Level 33', [
    pl(300, 420), st(1, 240, 360), st(2, 300, 420), pl(240, 360), sh(240, 300), st(1, 300, 360),
    pl(240, 420), st(2, 240, 480), st(1, 300, 420), pl(240, 360),
  ], { goalGap: 240 }),
  // Level 35: stoves, butter and plates.
  34: course('Level 35', [
    bu(240, 420), st(2, 180, 360), pl(240, 300), st(1, 240, 360), bu(300, 420), st(2, 240, 480),
    sh(240, 360, 180), pl(240, 300), st(1, 240, 360), bu(240, 420), st(2, 300, 480), pl(180, 420), st(1, 240, 360),
  ], { goalGap: 240 }),
  // Level 36: a long climb and drop over stoves.
  35: course('Level 36', [
    st(1, 240, 420), st(2, 180, 300), st(1, 180, 240), sh(240, 300, 120), st(2, 300, 420), pl(240, 540),
    st(1, 180, 480), bu(240, 360), st(2, 180, 300), pl(300, 360), st(1, 240, 480), st(2, 180, 420),
    pl(180, 300), st(1, 300, 360), bu(240, 420),
  ], { goalGap: 300 }),
  // Level 38: the first saws hang over the stove route (Level 39 has many).
  37: course('Level 38', [
    st(1, 300, 420), sh(240, 360, 120), st(2, 300, 420, { saws: [[-180, 240]] }), pl(240, 360), st(1, 180, 300),
    bu(300, 360, { saws: [[-180, 420], [-180, 480]] }), st(2, 240, 480), sh(300, 420, 120), st(1, 180, 300),
    pl(300, 300, { saws: [[-180, 180]] }), st(2, 240, 420), bu(300, 480), st(1, 240, 360), pl(300, 420),
  ], { goalGap: 240 }),

  // ── 41–50 drawers ──────────────────────────────────────────────────────
  // Level 42: drawers alone, longer rides.
  41: course('Level 42', [
    dH(180, 420, 240), sh(240, 360), dV(240, 240, 180), sh(240, 300), dH(240, 360, 240), sh(240, 420),
  ], { goalGap: 300 }),
  // Level 43: drawers and plates.
  42: course('Level 43', [
    dH(180, 420, 240), pl(240, 360), dV(240, 300, 240), pl(240, 420), dH(180, 360, 300), sh(240, 420),
    dV(240, 480, 240, -1), pl(240, 360), pl(180, 420),
  ], { goalGap: 180 }),
  // Level 45: drawers with butter, plates and stoves.
  44: course('Level 45', [
    dH(180, 420, 300), bu(180, 360), dV(240, 300, 240), st(1, 240, 420), dH(180, 360, 300), pl(180, 420),
    st(2, 180, 360), dV(240, 420, 240, -1), bu(240, 360), pl(180, 420),
  ], { goalGap: 240 }),
  // Level 46: drawers under hanging saws.
  45: course('Level 46', [
    dH(180, 420, 300, { saws: [[240, 180]] }), sh(180, 360, 120), dV(240, 240, 300), pl(240, 420, { saws: [[-120, 180]] }),
    dH(180, 360, 360), st(1, 180, 420), dV(240, 480, 240, -1), pl(240, 360), dH(180, 420, 300),
  ], { goalGap: 300 }),
  // Level 48: the long drawer gauntlet before Level 49.
  47: course('Level 48', [
    dV(180, 540, 240, -1), pl(240, 360), dH(180, 300, 300), bu(180, 360, { saws: [[-120, 180]] }),
    dV(240, 480, 300, -1), st(2, 240, 360), dH(180, 420, 360), pl(180, 360), dV(180, 300, 240),
    st(1, 240, 420, { saws: [[-120, 180]] }), dH(180, 360, 300),
  ], { goalGap: 300 }),

  // ── 51–60 honey ────────────────────────────────────────────────────────
  // Level 52: the slide. The honey wall once more, then the slide shaft twice:
  // stick to the hanging wall, hop back onto the low one, let it slide you
  // down and jump out under the hanging wall before you slide off.
  51: course('Level 52', [
    hb(300, 480), sh(120, 480, 300), sh(240, 360, 180), ss(240, 240), sh(240, 420, 240),
    sh(240, 360, 180), ss(240, 300), sh(240, 480, 240),
  ], { goalGap: 300 }),
  // (Level 53 is the developer's offset honey walls, saved-levels.js.)
  // Level 55: the slide ends on a stove (slide and stove have to agree), a
  // chimney with a saw on the hanging wall, plates and butter around them.
  54: course('Level 55', [
    pl(240, 420), sh(180, 360, 240), bu(240, 420), sh(240, 360, 180), ss(240, 240, { stove: 1 }),
    sh(240, 420, 180), pl(240, 360), sh(240, 420, 120), ch(120, { sawAt: 420 }), sh(180, 300),
    st(2, 240, 360), bu(240, 420), pl(180, 420),
  ], { goalGap: 240 }),
  // Level 56: a knife sweeps across the chimney (hop past it when it's on the
  // other side), drawers and saws, then a slide.
  55: course('Level 56', [
    dH(180, 420, 240), sh(180, 420, 240), pl(240, 360, { saws: [[-180, 180]] }), ch(120, { knifeAt: 420 }),
    sh(180, 300), dV(240, 360, 180), sh(240, 360, 120, { saws: [[-120, 180]] }), ss(240, 240),
    dH(180, 420, 240), st(1, 180, 420), pl(240, 360), dH(180, 420, 240),
  ], { goalGap: 240 }),
  // Level 58: the honey gauntlet before Level 59: knife chimney, a slide onto
  // a stove, the honey wall, and a chimney with a saw.
  57: course('Level 58', [
    pl(240, 420), ch(120, { knifeAt: 420 }), sh(180, 240), dV(240, 300, 240), sh(240, 360, 120),
    ss(240, 240, { stove: 2 }), sh(240, 420, 180), bu(240, 360), hb(300, 420), sh(120, 420, 240),
    pl(240, 420), ch(120, { sawAt: 420 }), sh(180, 300), pl(240, 360), dH(180, 420, 240),
  ], { goalGap: 240 }),

  // ── 61–70 jelly ────────────────────────────────────────────────────────
  // Level 62: jelly pads between shelves.
  61: course('Level 62', [
    sh(180, 420), je(120, 240), sh(180, 420), je(120, 240), sh(180, 360), je(120, 240), sh(180, 420),
  ], { goalGap: 300 }),
  // Level 63: jelly and plates.
  62: course('Level 63', [
    pl(240, 420), je(120, 240), sh(180, 360), pl(240, 420), je(120, 240), pl(180, 360), sh(180, 420),
    je(120, 240), pl(180, 360), je(120, 240),
  ], { goalGap: 180 }),
  // Level 65: jelly with butter and stoves.
  64: course('Level 65', [
    bu(240, 420), je(120, 180), st(1, 180, 360), sh(240, 420, 180), je(120, 240), st(2, 180, 360), bu(240, 420),
    je(120, 240), sh(180, 360, 120), st(1, 240, 420), je(120, 180),
  ], { goalGap: 180 }),
  // Level 66: jelly with honey and drawers.
  65: course('Level 66', [
    dH(180, 420, 240), je(120, 240), sh(180, 360, 240), je(120, 240), sh(180, 360, 120), dV(240, 300, 240),
    je(120, 240), sh(180, 360), pl(180, 420), je(120, 180),
  ], { goalGap: 180 }),
  // Level 68: the long jelly run before Level 69, with saws over the pits.
  67: course('Level 68', [
    je(120, 240), sh(180, 420), dH(180, 360, 240), je(120, 240, { saws: [[120, 240]] }), pl(180, 360), ch(120),
    sh(180, 300), je(120, 240, { saws: [[120, 240]] }), st(2, 180, 420), bu(180, 360), je(120, 240), pl(180, 420),
  ], { goalGap: 300 }),

  // ── 71–80 forks and knives ─────────────────────────────────────────────
  // Rebuilt 2026-11-27. Every fork or knife guards a jump that starts on a
  // safe shelf (wait, watch, go); plates, butter and stoves sit on the legs
  // in between. Each level has its own set piece.
  // Level 71: forks alone. Stabbing into the middle of wide shelves (land on
  // the near end) and rising out of the gaps (go when they are down).
  70: course('Level 71', [
    sh(240, 420, 300, { stab: true }), sh(240, 420, 180, { rise: true }), sh(240, 360, 300, { stab: true }),
    sh(240, 420, 240, { rise: true }), sh(240, 360, 300, { stab: true }), sh(240, 420, 180, { rise: true }),
  ], { goalGap: 240 }),
  // Level 72: knives alone. Across the gaps at jump height, and skimming over
  // shelves (lie flat under them, land and leave when they are away).
  71: course('Level 72', [
    sh(240, 420, 240, { knife: [360, 240] }), sh(240, 420, 300, { sweep: 200 }), sh(240, 360, 240, { knife: [300, 240] }),
    sh(240, 420, 300, { sweep: 200 }), sh(240, 360, 240, { knife: [290, 240, -1] }), sh(240, 420, 300, { sweep: 200 }),
  ], { goalGap: 240 }),
  // Level 73: under the counter. Forks stab down through the cabinets over a
  // long shelf, taking turns; plates and butter on the way.
  72: course('Level 73', [
    pl(240, 420), sh(240, 420, 240), cu(240, counter(2)), pl(240, 360), sh(240, 420, 240),
    sh(240, 360, 240, { rise: true }), bu(240, 420), sh(240, 360, 240), cu(240, counter(3)),
  ], { goalGap: 240 }),
  // Level 74: jelly. A knife crosses the pit at bounce height, a fork stabs
  // into the middle of a jelly pad (bounce off its ends).
  73: course('Level 74', [
    sh(240, 420, 240), je(120, 240, { knife: [480, 240] }), sh(180, 360, 240), pl(240, 420),
    je(120, 240, { stab: 160 }), sh(180, 360, 240), bu(240, 420), sh(240, 420, 240, { sweep: 200 }),
    je(120, 240, { knife: [470, 240, -1] }), sh(180, 360, 240),
  ], { goalGap: 240 }),
  // Level 75: the knife block, a tower with a knife over every floor, between
  // drawers and stoves.
  74: course('Level 75', [
    dH(180, 420, 240), sh(180, 480, 240), cu(240, knifeTower()), sh(300, 240, 240), st(2, 240, 360),
    dV(240, 420, 180), sh(240, 420, 240, { rise: true }), pl(240, 360), sh(240, 420, 240, { sweep: 200 }),
  ], { goalGap: 240 }),
  // Level 76: honey. A fork rises in front of the honey wall, the counter,
  // and a knife sweeping through the honey chimney.
  75: course('Level 76', [
    sh(240, 420, 240), hb(300, 420, { rise: true }), sh(120, 420, 240), cu(240, counter(3)),
    ch(120, { knifeAt: 420 }), sh(180, 300, 240), pl(240, 360), sh(240, 420, 300, { stab: true }),
  ], { goalGap: 240 }),
  // Level 77: stoves keep their own rhythm next to the forks; the counter's
  // forks all move together here (run through in one go, or one by one).
  76: course('Level 77', [
    sh(240, 420, 240), st(1, 240, 360), sh(240, 420, 300, { stab: true }), st(2, 240, 360), sh(240, 420, 240),
    cu(240, counter(3, { alt: false })), sh(240, 360, 240), st(1, 240, 420, { rise: true }), sh(240, 360, 300, { sweep: 200 }),
  ], { goalGap: 240 }),
  // Level 78: the first mix: counter, jelly under a knife, the knife block.
  77: course('Level 78', [
    pl(240, 420), sh(240, 360, 240), cu(240, counter(2)), je(120, 240, { knife: [480, 240] }), sh(180, 360, 240),
    dH(180, 420, 240), sh(180, 480, 240), cu(240, knifeTower()), sh(300, 240, 240), bu(240, 360),
    sh(240, 420, 240, { rise: true }),
  ], { goalGap: 240 }),
  // Level 79: everything from the chapter before the Sauerteig Schamane.
  78: course('Level 79', [
    sh(240, 420, 240, { knife: [360, 240] }), st(2, 240, 360), sh(240, 420, 240), cu(240, counter(3)),
    je(120, 240, { stab: 160 }), sh(180, 480, 240), cu(240, knifeTower()), sh(300, 240, 240),
    ch(180, { knifeAt: 420 }), sh(180, 300, 240), pl(240, 360), sh(240, 420, 300, { sweep: 200 }),
    st(1, 240, 360), sh(240, 420, 240, { rise: true }),
  ], { goalGap: 240 }),
  // ── 81–90 buttons ──────────────────────────────────────────────────────
  // Rebuilt 2026-11-27: every level has button ideas of its own (cellar, both
  // sides, hatch, lift, honey, collecting) instead of the same room again.
  // Level 81: the button is on the red wall itself, then on a wall behind you,
  // then one gate with a button on each side of a wall.
  80: course('Level 81', [
    rm(240, 480, 'front'), sh(240, 420, 180), rm(240, 420, 'back'), sh(240, 420, 180), cu(240, bothSides()),
    sh(240, 420, 180),
  ], { goalGap: 240 }),
  // Level 82: the cellar (drop into the dip for the button), the upper
  // shelf, and the cellar again with plates around it.
  81: course('Level 82', [
    sh(240, 420, 180), cu(240, cellar()), sh(240, 360, 180), rm(300, 420, 'upper'), pl(240, 420), sh(240, 360, 180),
    cu(240, cellar()), sh(240, 420, 180),
  ], { goalGap: 240 }),
  // Level 83: the hatch. The button opens the floor under you; the way on is
  // the corridor below. Butter and plates on the way.
  82: course('Level 83', [
    pl(300, 420), sh(240, 360, 240), cu(240, hatch()), sh(240, 480, 180), bu(240, 420), sh(240, 360, 180),
    rm(240, 420, 'back'), pl(240, 360), sh(240, 420, 180),
  ], { goalGap: 240 }),
  // Level 84: the lift button (ride up to it), with stoves.
  83: course('Level 84', [
    st(1, 240, 420), sh(240, 420, 240), cu(240, liftButton()), st(2, 240, 420), sh(240, 360, 180),
    cu(240, bothSides()), st(1, 240, 420), sh(240, 360, 180),
  ], { goalGap: 240 }),
  // Level 85: one gate in front of the toaster, three buttons on the way: on
  // a wall you pass, down a cellar, and on the back of a wall.
  84: course('Level 85', [
    sh(240, 420, 180), cu(240, wallButton(9)), pl(240, 360), cu(240, cellar({ group: 9, gate: false })),
    sh(240, 360, 180), bu(240, 420), cu(240, wallButton(9, { side: 'far' })), sh(240, 360, 180), cu(240, cageGate(9)),
  ], { goalGap: 240 }),
  // Level 86: honey. Launch off the honey wall into the button, drop through
  // the hatch; then the honey wall and a slide.
  85: course('Level 86', [
    sh(240, 420, 240), cu(240, honeyHatch()), sh(180, 480, 180), hb(300, 420), sh(120, 420, 240),
    rm(240, 420, 'back', { wallSaw: true }), sh(240, 360, 180), ss(240, 240), sh(240, 480, 180),
  ], { goalGap: 240 }),
  // Level 87: forks and knives around the buttons.
  86: course('Level 87', [
    sh(240, 420, 240, { stab: true }), cu(240, cellar()), sh(240, 360, 240, { rise: true }), cu(240, bothSides()),
    sh(240, 420, 240, { knife: [360, 240] }), cu(240, counter(2)), sh(240, 360, 180), rm(240, 420, 'back'),
    sh(240, 360, 240, { sweep: 200 }),
  ], { goalGap: 240 }),
  // Level 88: drawers and the hatch, then a collect gate with buttons above a
  // lift and on the back of a wall.
  87: course('Level 88', [
    dH(180, 420, 240), sh(180, 360, 240), cu(240, hatch()), dV(180, 480, 180), sh(240, 420, 240),
    cu(240, liftButton({ group: 9, gate: false })), dH(180, 420, 240), cu(180, wallButton(9, { side: 'far' })),
    sh(240, 360, 180), cu(240, cageGate(9)),
  ], { goalGap: 240 }),
  // Level 89: the button gauntlet.
  88: course('Level 89', [
    pl(240, 420), cu(240, cellar()), st(2, 240, 360), sh(240, 420, 240), cu(240, hatch()), je(120, 240),
    sh(180, 420, 240), cu(240, liftButton()), sh(240, 420, 180, { stab: true }), cu(240, honeyHatch()),
    sh(180, 480, 180), cu(240, bothSides()), sh(240, 360, 180, { knife: [280, 220, -1] }),
  ], { goalGap: 240 }),
  // ── 91–100 finale: everything ──────────────────────────────────────────
  // Rebuilt 2026-11-27: each level mixes the chapters around a theme of its
  // own (the sky cutter sweeps over all of them, levels.js).
  // Level 91: a bouncy warm-up: jelly under knives, the counter, plates.
  [91 - 1]: course('Level 91', [
    pl(240, 420), sh(240, 360, 240), je(120, 240, { knife: [460, 240] }), sh(180, 360, 240), cu(240, counter(2)),
    pl(240, 360), sh(240, 420, 240), je(120, 240), sh(180, 360, 300, { sweep: 200 }), bu(240, 420), sh(240, 360, 180),
  ], { goalGap: 240 }),
  // Level 92: buttons in the kitchen: the cellar, stoves and drawers, both
  // sides of a wall, forks.
  [92 - 1]: course('Level 92', [
    sh(240, 420, 180), cu(240, cellar()), bu(240, 360), st(1, 240, 420), dH(180, 420, 240), sh(180, 420, 180),
    cu(240, bothSides()), je(120, 240), sh(180, 360, 300, { stab: true }), pl(240, 420), sh(240, 360, 240, { rise: true }),
  ], { goalGap: 240 }),
  // Level 93: drawers, stoves and saws, with the lift button in the middle.
  [93 - 1]: course('Level 93', [
    dH(180, 420, 300, { saws: [[240, 180]] }), st(2, 180, 360), dV(240, 300, 240), st(1, 240, 420, { saws: [[-120, 240]] }),
    sh(180, 420, 240), cu(240, liftButton()), dH(180, 420, 240), pl(180, 360), st(2, 180, 420),
    dV(240, 480, 240, -1), st(1, 240, 420), dH(180, 360, 300),
  ], { goalGap: 300 }),
  // Level 94: honey and forks: the honey hatch, the honey wall, the knife
  // chimney, and the counter.
  [94 - 1]: course('Level 94', [
    bu(180, 420), sh(240, 420, 240, { rise: true }), cu(240, honeyHatch()), sh(180, 480, 240), hb(300, 420),
    sh(120, 420, 240), ch(120, { knifeAt: 420 }), sh(180, 300, 240, { stab: true }), sh(240, 420, 240),
    cu(240, counter(3)), bu(240, 360), sh(240, 420, 180),
  ], { goalGap: 240 }),
  // Level 95: up and down: jelly under knives, a lift, the knife block.
  [95 - 1]: course('Level 95', [
    sh(240, 420, 240), je(120, 240, { knife: [470, 240] }), sh(180, 360, 180), dV(240, 420, 180), sh(240, 480, 240),
    cu(240, knifeTower()), sh(300, 240, 240), pl(240, 360), sh(240, 420, 240), je(120, 240, { stab: 160 }),
    sh(180, 360, 240), dH(180, 420, 240), sh(180, 360, 300, { sweep: 200 }),
  ], { goalGap: 240 }),
  // Level 96: down through the floors: the upper shelf, the hatch, the honey
  // slide.
  [96 - 1]: course('Level 96', [
    pl(240, 420), rm(300, 420, 'upper'), sh(240, 360, 240), cu(240, hatch()), sh(240, 480, 180), pl(240, 420),
    sh(240, 360, 180), ss(240, 240), sh(240, 420, 240, { stab: true }), st(2, 240, 360), rm(240, 420, 'back'),
    pl(240, 360), sh(240, 420, 180),
  ], { goalGap: 240 }),
  // Level 97: the long kitchen: everything once, with rest shelves between.
  [97 - 1]: course('Level 97', [
    pl(240, 420), bu(180, 360), st(1, 180, 420), sh(240, 420, 240), je(120, 240, { stab: 160 }), sh(180, 360, 240),
    cu(240, counter(3)), pl(240, 360), sh(240, 420, 180), ch(120, { sawAt: 420 }), sh(180, 300, 180), st(2, 240, 360),
    sh(240, 420, 180), cu(240, cellar()), bu(240, 360), dH(180, 420, 240), sh(180, 360, 240, { knife: [290, 240, -1] }),
  ], { goalGap: 240 }),
  // Level 98: collect three buttons for the gate before the toaster: on a
  // wall over a stove run, above a lift, and down a cellar.
  [98 - 1]: course('Level 98', [
    st(2, 240, 420), sh(240, 420, 240), cu(240, wallButton(9)), pl(240, 360), sh(240, 420, 240, { rise: true }),
    cu(240, liftButton({ group: 9, gate: false })), st(1, 240, 360), sh(240, 420, 240), je(120, 240, { knife: [470, 240] }),
    sh(180, 420, 180), cu(240, cellar({ group: 9, gate: false })), bu(240, 360), sh(240, 420, 240, { sweep: 200 }),
    cu(240, cageGate(9)),
  ], { goalGap: 240 }),
  // Level 99: the last gauntlet before the Pumpernickel Panzer: knife block,
  // counter, hatch, honey chimney, slide onto a stove, both sides of a wall.
  [99 - 1]: course('Level 99', [
    pl(240, 420), sh(240, 480, 240), cu(240, knifeTower()), sh(300, 240, 240), cu(240, counter(2)),
    sh(240, 360, 240), cu(240, hatch()), sh(240, 480, 180), ch(120, { knifeAt: 420 }),
    sh(180, 300, 180), ss(240, 240, { stove: 2 }), sh(240, 420, 180), cu(240, bothSides()),
    je(120, 240, { knife: [470, 240] }), sh(180, 360, 240, { stab: true }),
  ], { goalGap: 240 }),
  // ── Boss arenas without a boss yet: saw-wave rooms ─────────────────────
  // Level 80: The Sauerteig Schamane — forks rise through the floor gaps.
  79: sawRoom('The Sauerteig Schamane', {
    platforms: [...ROOM_ENDS, platform(1380, 540, 300), platform(1740, 540, 300), platform(2100, 540, 360)],
    forks: [rise(1710, 180), rise(2070, 180)],
    targetTime: 60,
  }),
  // Level 100: The Pumpernickel Panzer. Unused since the fight exists
  // (levels.js replaces it with the boss arena); kept as the old saw-wave room.
  99: sawRoom('The Pumpernickel Panzer', {
    platforms: [...ROOM_ENDS, platform(1380, 540, 240), platform(1860, 540, 240), platform(2340, 540, 120)],
    plates: [plate(1620, 540), plate(2100, 540)],
    gellos: [jelly(1740, 540, 60), jelly(2220, 540, 60)],
    forks: [knife(1500, 300, 900)],
    targetTime: 60,
  }),
};
