// Small builders for hand-written level data (saved-levels.js, chapter-levels.js).
// Every object they return is in the level editor's format, so normalizeLevel
// (level-editor.js) fills in the derived fields (tracks, hitboxes, ...).
// Pure data, no DOM: the leaderboard worker bundles this through levels.js.

export const platform = (x, y, w) => ({ x, y, w, h: 60 });
export const plate = (x, y, w = 120) => ({ x, y, w, h: 60, isPlate: true, state: 'IDLE', timer: 0, broken: false });
export const butter = (x, y, w = 180) => ({ x, y, w, h: 60, isButter: true });
// type 1 and type 2 stoves take turns being hot (2 s each, 4 s cycle).
export const stove = (type, x, y, w = 120) => ({ type, x, y, w, h: 60 });
export const saw = (x, y) => ({ x, y, w: 56, h: 56, rotation: 0, spinSpeed: 7, isBreadcutter: true });
// Drawers slide `travel` px along their axis and back (4 s cycle, all drawers
// in step). dir +1 moves right/down first, -1 left/up.
export const drawer = (axis, x, y, travel, travelDirection = 1) => ({ axis, x, y, travel, travelDirection });
// A plain wardrobe (solid). Story rule: its top must be out of reach.
export const wardrobe = (x, y, h) => ({ x, y, w: 60, h, pieces: h / 60, baseY: y + h, isWardrobe: true });
// Honey: a column like a wardrobe. Anything that touches it sticks, and from a
// side face the toast can only launch back the way it came. So honey is a
// wall to jump off, never something in the way: a route does not hop over a
// honey wall or land on a honey post (see honeyBack and chimney below, both
// taken from Level 51). Honey never touches butter (a slide skips the wall
// check, so the toast ends up stuck under the honey).
export const honey = (x, y, h) => ({ x, y, w: 60, h, pieces: h / 60, baseY: y + h, isWardrobe: true, isHoney: true });
// Jelly: perfectly elastic. The toast bounces back up to the height it fell from.
export const jelly = (x, y, w) => ({ x, y, w, h: 60, orientation: 'horizontal', isGello: true });
// Forks/knives are stored by their centre. dir +1 moves down/right first,
// -1 up/left; the blade points the way it moves first. Cycle is 2 s.
export const fork = (x, y, travel, dir = 1) => ({
  x, y, baseX: x, baseY: y, w: 24, h: 96, axis: 'V', travelDirection: dir,
  rotation: dir > 0 ? 0 : Math.PI, travel, isFork: true,
});
export const knife = (x, y, travel, dir = 1) => ({
  x, y, baseX: x, baseY: y, w: 24, h: 96, axis: 'H', travelDirection: dir,
  rotation: dir > 0 ? -Math.PI / 2 : Math.PI / 2, travel, isFork: true, isKnife: true,
});
// Hazard placements used repeatedly. Forks and knives make the way to a
// platform harder; a toast lying on the platform must have somewhere safe to
// stay (scripts/check-timing.mjs warns with PERCH otherwise):
//   stab(x, shelfY)  — hangs over a shelf and stabs down onto its middle.
//   rise(x)          — waits in a pit and pokes up through the jump arc.
//   sweep(x, shelfY) — skims 50 px over a shelf: landing and taking off are
//                      timed, lying on it is safe.
export const stab = (x, shelfY, travel = 120) => fork(x, shelfY - 50 - travel, travel, 1);
export const rise = (x, travel = 240) => fork(x, 600, travel, -1);
export const sweep = (x, shelfY, travel, dir = 1) => knife(x, shelfY - 50, travel, dir);
// Buttons and barriers. A barrier (solid, 60 px thick, any multiple of 60
// long; standing up by default, `horizontal` lays it down as a floor or lid)
// disappears once every button of its `group` has been touched by the toast;
// both come back on a respawn. Buttons only go on walls (wardrobes, barriers):
// a button is stored by the grid cell next to the wall, `side` is the cell
// edge the wall is on: 'right' = mounted on the wall to the cell's right (how
// button.png is drawn), 'left' = on the wall to its left. Pressed, it slides
// into the wall.
export const button = (x, y, side = 'right', group = 0) => ({
  x, y, w: 60, h: 60, side: side === 'left' ? 'left' : 'right', group, isButton: true,
});
export const barrier = (x, y, group = 0, length = 180, horizontal = false) => {
  const size = Math.max(60, Math.round(length / 60) * 60);
  return horizontal
    ? { x, y, w: size, h: 60, group, horizontal: true, isBarrier: true }
    : { x, y, w: 60, h: size, group, isBarrier: true };
};
// One barrier standing on a surface at `bottomY`, tall enough that no jump
// clears it (its top ends above the screen).
export const gate = (x, bottomY, group = 0) => {
  const height = Math.ceil((bottomY + 120) / 180) * 180;
  return [barrier(x, bottomY - height, group, height)];
};
// Joins barriers of one group that touch end to end along the same line
// (older levels built gates from stacked 60 x 180 pieces) into one piece.
export const mergeBarriers = (list) => {
  const out = [];
  const sorted = [...list].sort((a, b) => (a.horizontal ? 1 : 0) - (b.horizontal ? 1 : 0) || a.x - b.x || a.y - b.y);
  for (const item of sorted) {
    const last = out.find((piece) => piece.group === item.group && !!piece.horizontal === !!item.horizontal
      && (item.horizontal
        ? piece.y === item.y && piece.h === item.h && piece.x + piece.w === item.x
        : piece.x === item.x && piece.w === item.w && piece.y + piece.h === item.y));
    if (!last) out.push({ ...item });
    else if (item.horizontal) last.w += item.w;
    else last.h += item.h;
  }
  return out;
};
// The part of a button's cell that the toast has to touch.
export const buttonRect = ({ x, y, side }) => (
  side === 'left' ? { x, y: y + 2, w: 10, h: 56 } : { x: x + 50, y: y + 2, w: 10, h: 56 }
);
// Honey wall with an upper shelf (Level 51's first half): from the low shelf
// jump at the wall, stick, and jump back up onto the upper shelf; from there
// the route goes on over the wall's top. 480 px wide.
export const honeyBack = (x, y) => ({
  walls: [honey(x + 420, y - 240, 300)],
  platforms: [platform(x, y, 240), platform(x, y - 240, 240)],
});
// Honey chimney (Level 51's second half): a floor, a wall hanging over its
// right end, and a second wall across a 240 px shaft with no floor. Jump from
// the floor under the hanging wall onto the far wall, wall-jump up between the
// two and leave over the far wall's top (y - 480). 600 px wide.
// Options make the climb timed:
//   knife: y — a knife sweeps across the shaft at that height, from wall to
//          wall (2 s cycle): hop past it when it is on the other side, and
//          don't hang on a wall at its height.
//   saw: y  — a saw on the hanging wall's face: land above it and you have
//          until the slide gets you there to jump on.
export const chimney = (x, y = 660, { knife: knifeY, saw: sawY } = {}) => ({
  walls: [honey(x + 240, 0, y - 120), honey(x + 540, y - 480, 600)],
  platforms: [platform(x, y, 300)],
  forks: knifeY ? [knife(x + 344, knifeY, 152)] : [],
  saws: sawY ? [saw(x + 294, sawY)] : [],
});
// Honey slide shaft: an entry shelf at y (180 wide), a low honey wall tucked
// under its right end (its top is hidden by the shelf, its bottom is level
// with the exit), a 120 px shaft and a honey wall hanging from the ceiling
// across it down to y + 180. Jump onto the hanging wall, hop back onto the low
// wall, let it slide you down and jump out under the hanging wall onto the
// exit at y + 300. Jumping out while still high up takes a precise dive under
// the hanging wall; once below it there is about a second before the toast
// slides off into the pit. No route to the exit avoids the walls.
// `stove`: the exit is a stove of that type (120 wide) instead of a shelf, so
// the slide also has to meet the stove's cycle. 600 px wide with a shelf exit
// (exitW), 480 with a stove. Use y = 240 (exit 540) or y = 300 (exit 600).
export const slideShaft = (x, y = 240, { stove: type, exitW = 240 } = {}) => ({
  // The low wall starts 60 px below the shelf, so its drawn cap stays clear
  // of the shelf while the shelf still keeps it from being landed on.
  walls: [honey(x + 120, y + 120, 180), honey(x + 300, 0, y + 180)],
  platforms: [platform(x, y, 180), ...(type ? [] : [platform(x + 360, y + 300, exitW)])],
  stoves: type ? [stove(type, x + 360, y + 300)] : [],
  width: 360 + (type ? 120 : exitW),
});

const EMPTY = () => ({
  stoves: [], plates: [], butters: [], gellos: [], wardrobes: [], drawers: [], forks: [], breadcutters: [],
  buttons: [], barriers: [],
  breadcutterRoom: null, tutorials: [], skyCutterEnabled: false,
});

// A normal level. `start` and `goal` are [x, y] (toast spawn / toaster top-left).
export const level = (name, start, goal, extra) => ({
  name, width: 10020,
  start: { x: start[0], y: start[1] },
  goal: { x: goal[0], y: goal[1], w: 100, h: 80 },
  platforms: [],
  ...EMPTY(),
  ...extra,
});

// The saw-wave rooms (and boss arenas) share one frame: a start shelf, two
// hanging walls with door saws (tops at y = 60, out of reach), an exit shelf
// with the toaster. Only the room floor changes. Floor gaps are at most one
// lane (60 px) so every 3-lane safe corridor has footing. The game restores
// the room's saws and wave settings from SAW_WAVE_ROOMS (levels.js).
export const ROOM_ENDS = [platform(840, 540, 420), platform(2580, 540, 420)];
export const sawRoom = (name, extra) => ({
  name, width: 3060, start: { x: 630, y: 520 }, goal: { x: 2820, y: 460, w: 100, h: 80 },
  ...EMPTY(),
  platforms: [...ROOM_ENDS],
  wardrobes: [wardrobe(1380, 60, 360), wardrobe(2460, 60, 360)],
  breadcutters: [saw(1380, 420), saw(1380, 480), saw(2460, 420), saw(2460, 480)],
  breadcutterRoom: { x: 1380, y: 420, w: 1080, h: 160, triggerX: 1470, duration: 30, challengeText: 'SURVIVE THE SAW WAVES' },
  targetTime: 18,
  ...extra,
});
