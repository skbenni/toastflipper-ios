// Endless mode: one course that never ends, generated a few objects at a time
// from a seed, in the same "gap, then object" steps the code-written story
// levels use (chapter-levels.js), so it follows the same level rules.
// Pure module (no DOM): the leaderboard worker rebuilds a run's course from
// its seed to check the run (checkEndlessRun).
//
// Difficulty follows the distance, in metres (60 px, one grid cell):
//   - the obstacles arrive in story order (UNLOCK_AT), each one common for a
//     while after it appears;
//   - `intensity` (0 at the start, 1 from FULL_INTENSITY_AT on) widens the
//     gaps, narrows the shelves, allows bigger height changes and makes rest
//     shelves rarer;
//   - hazards on top of a step (hanging walls, saws, forks, knives) get more
//     likely, up to HAZARD_CHANCE_MAX at HAZARD_MAX_AT;
//   - from SKY_CUTTER_AT on the sky cutter of the story finale joins in.
//
// Check a change with `node scripts/check-endless.mjs`: it builds many courses
// and searches each for a route with every landing in view, like
// check-levels.mjs does for the story.
import {
  placeStep, emptyParts, START_SHELF_END, sh, pl, bu, st, je, dH, dV, hb, ch, rm,
} from './chapter-levels.js';
import { platform, level } from './level-parts.js';
import { ghostMotionProblem, ghostStartProblem } from './ghost-code.js';

export const ENDLESS_PX_PER_METER = 60;
// Distance counts from the end of the start shelf.
export const ENDLESS_ORIGIN_X = START_SHELF_END;
export const ENDLESS_START = Object.freeze({ x: 690, y: 460 });
export const MAX_ENDLESS_DISTANCE = 1000000;

export const endlessMeters = (x) => Math.max(0, Math.floor((x - ENDLESS_ORIGIN_X) / ENDLESS_PX_PER_METER));

// Metres at which each obstacle first appears.
export const UNLOCK_AT = Object.freeze({
  plate: 30, butter: 70, hang: 100, stove: 120, saws: 150, drawer: 180, honey: 250, jelly: 320,
  fork: 400, knife: 440, room: 500,
});
const FRESH_METERS = 80; // how long a new obstacle stays extra common
const FULL_INTENSITY_AT = 1200;
const HAZARD_CHANCE_MAX = 0.7;
const HAZARD_MAX_AT = 3000;
export const SKY_CUTTER_AT = 1000;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, k) => a + (b - a) * k;

// Small seeded generator (mulberry32): the same seed gives the same course in
// the game and on the server.
function makeRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomEndlessSeed() {
  return Math.floor(Math.random() * 4294967296) >>> 0;
}

export class EndlessCourse {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.random = makeRandom(this.seed);
    this.state = { x: START_SHELF_END, group: 0, top: 480 };
    this.top = 480; // height the next step is reached from
    this.lastKind = 'shelf';
    this.sinceRest = 0;
    this.stoveType = 1;
    // After a lift the toast leaves from any height, so hazards placed by the
    // height of the previous object are skipped for one step.
    this.loose = false;
  }

  get x() { return this.state.x; }
  get meters() { return (this.state.x - ENDLESS_ORIGIN_X) / ENDLESS_PX_PER_METER; }

  // → the level parts (level-parts.js objects) of the next stretch.
  next() {
    const out = emptyParts();
    this.lastSteps = this._pattern(); // kept for scripts/check-endless.mjs
    for (const item of this.lastSteps) placeStep(out, item, this.state);
    return out;
  }

  _pick(list) { return list[Math.floor(this.random() * list.length)]; }

  _weighted(entries) {
    let total = 0;
    for (const [, weight] of entries) total += weight;
    let roll = this.random() * total;
    for (const [value, weight] of entries) {
      roll -= weight;
      if (roll < 0) return value;
    }
    return entries[entries.length - 1][0];
  }

  _gap(intensity, choices = [180, 240, 300]) {
    const far = lerp(0.1, 1.6, intensity);
    return this._weighted(choices.map((gap) => [gap, gap === 180 ? lerp(1.6, 0.5, intensity) : gap === 240 ? 1 : far]));
  }

  // The next object's top: a step of 60 or 120 up or down from the last one.
  // A 300 px gap never climbs more than 60.
  _height(gap, intensity, min = 240, max = 540) {
    const reach = intensity < 0.12 ? 60 : 120;
    const steps = [-120, -60, 0, 60, 120].filter((delta) => Math.abs(delta) <= reach
      && (gap < 300 || delta >= -60)
      && this.top + delta >= min && this.top + delta <= max);
    if (!steps.length) return clamp(this.top, min, max);
    return this.top + this._pick(steps);
  }

  _pattern() {
    const meters = this.meters;
    const intensity = clamp(meters / FULL_INTENSITY_AT, 0, 1);
    const open = (key) => meters >= UNLOCK_AT[key];
    // A newly unlocked obstacle is three times as common at first.
    const fresh = (key) => 1 + 2 * (1 - clamp((meters - UNLOCK_AT[key]) / FRESH_METERS, 0, 1));
    const top = this.top;

    const restEvery = Math.round(lerp(2, 7, intensity));
    let kind = 'shelf';
    if (this.sinceRest < restEvery) {
      const options = [['shelf', lerp(3, 0.8, intensity)]];
      if (open('plate')) options.push(['plate', fresh('plate')]);
      if (open('butter')) options.push(['butter', 0.8 * fresh('butter')]);
      if (open('stove')) options.push(['stove', fresh('stove')]);
      if (open('drawer')) options.push(['drawerH', 0.45 * fresh('drawer')], ['drawerV', 0.45 * fresh('drawer')]);
      if (open('honey') && top >= 420 && top <= 480) options.push(['honeyBack', 0.35 * fresh('honey')]);
      if (open('honey') && top >= 360 && top <= 480) options.push(['chimney', 0.35 * fresh('honey')]);
      if (open('jelly') && top >= 360 && top <= 480) options.push(['jelly', 0.8 * fresh('jelly')]);
      if (open('room') && top >= 300 && top <= 480) options.push(['room', 0.5 * fresh('room')]);
      kind = this._weighted(options.map(([value, weight]) => [value, value !== 'shelf' && value === this.lastKind ? weight * 0.4 : weight]));
    }

    const wasLoose = this.loose;
    this.loose = false;
    this.lastKind = kind;
    this.sinceRest += 1;
    const shelfWidth = () => this._pick(intensity < 0.25 ? [240, 300] : intensity < 0.6 ? [180, 240] : [120, 180]);

    switch (kind) {
      case 'shelf': {
        const gap = this._gap(intensity);
        const y = this._height(gap, intensity);
        const w = this.sinceRest > restEvery ? Math.max(180, shelfWidth()) : shelfWidth();
        const opts = this.sinceRest > restEvery || wasLoose ? {} : this._hazard('shelf', gap, y, w, top, meters, intensity);
        if (!Object.keys(opts).length && w >= 180) this.sinceRest = 0;
        this.top = y;
        return [sh(gap, y, w, opts)];
      }
      case 'plate':
      case 'butter':
      case 'stove': {
        const gap = this._gap(intensity);
        const y = this._height(gap, intensity);
        const opts = wasLoose ? {} : this._hazard(kind, gap, y, kind === 'butter' ? 180 : 120, top, meters, intensity);
        this.top = y;
        if (kind === 'plate') return [pl(gap, y, opts)];
        if (kind === 'butter') return [bu(gap, y, opts)];
        this.stoveType = this.stoveType === 1 ? 2 : 1;
        return [st(this.stoveType, gap, y, opts)];
      }
      case 'drawerH': {
        const gap = this._pick([180, 240]);
        const y = this._height(gap, intensity, 300, 480);
        this.top = y;
        return [dH(gap, y, this._pick(intensity < 0.5 ? [240, 300] : [300, 360]))];
      }
      case 'drawerV': {
        // A lift: boarded at the bottom of its travel, left at any height.
        const gap = this._pick([180, 240]);
        const bottom = clamp(top + this._pick([0, 60, 120]), 360, 540);
        const travel = this._pick(bottom >= 420 ? [180, 240] : [180]);
        const dir = this.random() < 0.5 ? 1 : -1;
        this.top = Math.round((bottom - travel / 2) / 60) * 60;
        this.loose = true;
        return [dV(gap, dir > 0 ? bottom - travel : bottom, travel, dir)];
      }
      case 'honeyBack': {
        // Stick to the wall, jump back up onto the upper shelf, cross over.
        this.sinceRest = 0;
        return [hb(300, top), sh(120, top, this._pick([240, 300]))];
      }
      case 'chimney': {
        const y = this._pick([240, 300, 360]);
        this.top = y;
        this.sinceRest = 0;
        return [ch(120), sh(180, y, this._pick([180, 240]))];
      }
      case 'jelly': {
        // The shelf before the pit and the object after it stay 540 px apart
        // at most, so the landing is in view before the bounce.
        const width = this._pick([180, 240]);
        const y = clamp(top + this._pick([-60, 0, 60]), 360, 420);
        const after = this._weighted([['shelf', 1.2], ['plate', 1], ['stove', open('stove') ? 0.8 : 0]]);
        const opts = open('fork') && after !== 'stove' && this.random() < this._hazardChance(meters, intensity) * 0.5
          ? { stab: true } : {};
        this.top = y;
        if (after === 'plate') return [je(120, width), pl(180, y, opts)];
        if (after === 'stove') {
          this.stoveType = this.stoveType === 1 ? 2 : 1;
          return [je(120, width), st(this.stoveType, 180, y)];
        }
        return [je(120, width), sh(180, y, this._pick([120, 180]), opts)];
      }
      case 'room': {
        // A shelf closed by a barrier and the button that opens it.
        const y = clamp(top, 360, 480);
        const type = this._weighted([['front', lerp(1.2, 0.5, intensity)], ['back', 1], ['upper', 0.8]]);
        const opts = type !== 'front' && open('saws') && this.random() < this._hazardChance(meters, intensity) * 0.5
          ? { wallSaw: true } : {};
        this.top = y;
        this.sinceRest = 0;
        return [rm(240, y, type, opts)];
      }
      default: throw new Error(`Unknown endless step ${kind}`);
    }
  }

  _hazardChance(meters, intensity) {
    if (meters < UNLOCK_AT.hang) return 0;
    if (meters <= FULL_INTENSITY_AT) return lerp(0.2, 0.5, intensity);
    return lerp(0.5, HAZARD_CHANCE_MAX, clamp((meters - FULL_INTENSITY_AT) / (HAZARD_MAX_AT - FULL_INTENSITY_AT), 0, 1));
  }

  // At most one hazard on a step, placed the way the story levels place them.
  _hazard(kind, gap, y, w, prevTop, meters, intensity) {
    if (this.random() >= this._hazardChance(meters, intensity)) return {};
    const open = (key) => meters >= UNLOCK_AT[key];
    const low = Math.min(prevTop, y);
    const options = [];
    // A wall hanging over the gap: the jump has to stay low.
    if (open('hang') && gap >= 240 && prevTop >= 420 && y >= 480) options.push({ hang: 300 });
    // A saw over the middle of the gap.
    if (open('saws') && gap >= 240 && low >= 300) options.push({ saws: [[-(gap / 2 + 28), low - 180]] });
    if (open('fork') && (kind === 'plate' || (kind === 'shelf' && w >= 180))) options.push({ stab: true });
    if (open('fork') && gap >= 240) options.push({ rise: true });
    if (open('knife') && gap >= 240 && Math.abs(prevTop - y) <= 60) {
      options.push({ knife: [low - 90, gap >= 300 ? 240 : 220, this.random() < 0.5 ? 1 : -1] });
    }
    if (open('knife') && kind === 'shelf' && w >= 180) options.push({ sweep: w - 40 });
    return options.length ? this._pick(options) : {};
  }
}

// The level a run starts with: the start toaster and its shelf. The game adds
// course.next() parts as the toast moves on. The goal toaster is out of reach.
export function endlessStartLevel() {
  return level('Endless', [ENDLESS_START.x, ENDLESS_START.y], [1e9, 340], {
    ...emptyParts(),
    platforms: [platform(1020, 480, 360)],
    width: 10020,
    targetTime: 0,
  });
}

// ---- Checking a run (leaderboard worker) ----------------------------------

const DISTANCE_SLACK = 300; // px between the last landing and the nearest sample
const FALL_Y = 1000; // below this the toast is lost
const INSIDE_INSET = 20;
const MAX_INSIDE_SAMPLES = 2;
const BUCKET = 600;

// frames: the run's ghost (ghost-code.js). Like checkGhost this can't prove a
// run, only refuse one that isn't plausible: it has to start at the start
// toaster, never outrun the toast, reach the claimed distance before it falls,
// and never sit inside a shelf of the course its seed builds.
// → '' when plausible, otherwise the reason.
export function checkEndlessRun(frames, { seed, distance }) {
  if (!Array.isArray(frames) || frames.length < 2) return 'The run is too short to check.';
  const problem = ghostStartProblem(frames, ENDLESS_START.x) || ghostMotionProblem(frames);
  if (problem) return problem;

  let alive = frames.length;
  for (let index = 0; index < frames.length; index++) {
    if (frames[index][2] > FALL_Y) { alive = index; break; }
  }
  let reached = -Infinity;
  for (let index = 0; index < alive; index++) reached = Math.max(reached, frames[index][1]);
  const claimedX = ENDLESS_ORIGIN_X + distance * ENDLESS_PX_PER_METER;
  if (reached < claimedX - DISTANCE_SLACK) return 'The run does not reach that distance.';

  const course = new EndlessCourse(seed);
  const buckets = new Map();
  const add = (p) => {
    if (p.w <= INSIDE_INSET * 2 || p.h <= INSIDE_INSET * 2) return;
    for (let b = Math.floor(p.x / BUCKET); b <= Math.floor((p.x + p.w) / BUCKET); b++) {
      if (!buckets.has(b)) buckets.set(b, []);
      buckets.get(b).push(p);
    }
  };
  add(platform(1020, 480, 360));
  while (course.x < reached + 1200) course.next().platforms.forEach(add);
  let inside = 0;
  for (let index = 0; index < alive; index++) {
    const [, x, y] = frames[index];
    const solid = (buckets.get(Math.floor(x / BUCKET)) || []).some((p) => x > p.x + INSIDE_INSET
      && x < p.x + p.w - INSIDE_INSET && y > p.y + INSIDE_INSET && y < p.y + p.h - INSIDE_INSET);
    if (solid && ++inside > MAX_INSIDE_SAMPLES) return 'The toast went through a wall.';
  }
  return '';
}
