import { deflate, fromBase64Url, inflate, toBase64Url } from './level-code.js';

// Leaderboard ghosts: the toast's path through one run, recorded while the
// timer runs and sent with the time. The worker keeps ghosts for the top runs
// of each board (ghostSlots) in R2, and a top time is only accepted with a
// ghost that passes checkGhost. Pure module (no DOM): the worker imports it.
//
// Frames are [t ms since the timer started, x, y, angle, faceUp 0|1], one at
// most every GHOST_SAMPLE_MS (the race ghost in race-mode.js uses the same
// shape). Stored as deltas of whole numbers, deflated, base64url behind TG1-.
//
// checkGhost can't prove a run is real (only re-running the physics from the
// inputs could), but a faked time now needs a faked path that starts at the
// start toaster, ends at the goal, never outruns the toast's top speed, never
// sits inside a platform, and is never sampled faster than the recorder does,
// which also catches a real run with its timestamps squeezed together.

const GHOST_PREFIX = 'TG1-';
export const GHOST_SAMPLE_MS = 50;
export const GHOST_MAX_SAMPLES = 12000; // 10 minutes
const MAX_GHOST_BYTES = 400 * 1024; // unpacked JSON
export const MAX_GHOST_CODE_LENGTH = 200 * 1024;

// How many of a board's top runs keep their ghost. Story boards always keep
// ten; community boards keep more as more players try them, so the many
// levels only a few people play cost one ghost each.
export function ghostSlots(players, story) {
  if (story) return 10;
  players = Math.floor(Number(players) || 0);
  if (players >= 200) return 10;
  if (players >= 50) return 5;
  if (players >= 10) return 3;
  return 1;
}

// Records frames during a run. sample() is called every game frame.
export class GhostRecorder {
  constructor() {
    this.reset();
  }

  // thin: a run with no time limit (endless mode). When the recording is
  // full, every second frame is dropped and sampling slows to half the rate,
  // so the whole run stays covered however long it gets.
  reset({ thin = false } = {}) {
    this.frames = [];
    this.lastAt = -Infinity;
    this.thin = thin;
    this.interval = GHOST_SAMPLE_MS;
  }

  // force: record now, whatever the sample rate (a run's last moment).
  sample(elapsedMs, toast, force = false) {
    if (this.frames.length >= GHOST_MAX_SAMPLES) {
      if (!this.thin) return;
      this.frames = this.frames.filter((_, index) => index % 2 === 0);
      this.interval *= 2;
    }
    if (force ? elapsedMs - this.lastAt < GHOST_SAMPLE_MS : elapsedMs - this.lastAt < this.interval) return;
    this.lastAt = elapsedMs;
    this.frames.push([
      Math.round(elapsedMs),
      Math.round(toast.x),
      Math.round(toast.y),
      Math.round(toast.angle * 100) / 100,
      toast.faceUp === false ? 0 : 1,
    ]);
  }
}

export async function encodeGhost(frames) {
  const deltas = [];
  let previous = [0, 0, 0, 0];
  for (const [t, x, y, angle, faceUp] of frames) {
    const a = Math.round(angle * 100);
    deltas.push(t - previous[0], x - previous[1], y - previous[2], a - previous[3], faceUp ? 1 : 0);
    previous = [t, x, y, a];
  }
  const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, d: deltas }));
  return GHOST_PREFIX + toBase64Url(await deflate(bytes));
}

// → frames, or throws with a short message.
export async function decodeGhost(code) {
  const text = String(code || '');
  if (!text.startsWith(GHOST_PREFIX) || text.length > MAX_GHOST_CODE_LENGTH
    || !/^[A-Za-z0-9_-]+$/.test(text.slice(GHOST_PREFIX.length))) {
    throw new Error('The ghost is damaged.');
  }
  let data;
  try {
    const bytes = await inflate(fromBase64Url(text.slice(GHOST_PREFIX.length)), MAX_GHOST_BYTES);
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error('The ghost is damaged.');
  }
  const deltas = data?.v === 1 && Array.isArray(data.d) ? data.d : null;
  if (!deltas || deltas.length % 5 || deltas.length / 5 > GHOST_MAX_SAMPLES
    || !deltas.every((value) => Number.isInteger(value))) {
    throw new Error('The ghost is damaged.');
  }
  const frames = [];
  let t = 0;
  let x = 0;
  let y = 0;
  let a = 0;
  for (let index = 0; index < deltas.length; index += 5) {
    t += deltas[index];
    x += deltas[index + 1];
    y += deltas[index + 2];
    a += deltas[index + 3];
    frames.push([t, x, y, a / 100, deltas[index + 4] ? 1 : 0]);
  }
  return frames;
}

// Tolerances, all generous so real runs never fail: a false alarm would throw
// away an honest top time.
const MIN_GAP_MS = 45; // the recorder never samples faster than every 50 ms
const MAX_SPEED = 3500; // px/s; the toast launches at 1000 and falls ~1800 at most
const SPEED_SLACK = 40; // px, rounding and frame jitter
const START_Y = 420; // the start toaster floats at mid height
const START_SLACK = 200;
// The launcher sits at the start, or further right (mid-screen) when the
// start is near the left edge: up to half the widest screen, ~1500 px on
// 32:9, more across several monitors. It is never left of the start.
const START_MAX_SCREEN_HALF = 2500;
const GOAL_RANGE = 450; // the goal pulls the toast in from 240 px
const INSIDE_INSET = 20; // px a sample may overlap a platform's edge
const MAX_INSIDE_SAMPLES = 2;

// The first sample is taken as the timer starts, at the start toaster.
export function ghostStartProblem(frames, startX) {
  const first = frames[0];
  if (first[0] < 0 || first[0] > 150) return 'The run does not start with the timer.';
  const startMin = startX - START_SLACK;
  const startMax = Math.max(startX, START_MAX_SCREEN_HALF) + START_SLACK;
  if (first[1] < startMin || first[1] > startMax || Math.abs(first[2] - START_Y) > START_SLACK) {
    return 'The run does not start at the start toaster.';
  }
  return '';
}

// Samples are never closer together than the recorder takes them, and the
// toast never moves faster than it can.
export function ghostMotionProblem(frames) {
  for (let index = 1; index < frames.length; index++) {
    const [t0, x0, y0] = frames[index - 1];
    const [t1, x1, y1] = frames[index];
    const gap = t1 - t0;
    if (gap < MIN_GAP_MS) return 'The run was recorded too fast.';
    if (Math.hypot(x1 - x0, y1 - y0) > MAX_SPEED * (gap / 1000) + SPEED_SLACK) return 'The toast moved impossibly fast.';
  }
  return '';
}

// level: { start: {x}, goal: {x, y, w, h}, platforms: [{x, y, w, h}] }, the
// static platforms only (movers and breakables are left out). Pass
// checkWalls: false for levels whose platforms can change (the boss level).
// → '' when the ghost is plausible, otherwise the reason.
export function checkGhost(frames, { time, level, checkWalls = true }) {
  if (!Array.isArray(frames) || frames.length < 2) return 'The run is too short to check.';
  const timeMs = time * 1000;
  const last = frames[frames.length - 1];
  if (last[0] > timeMs + 5 || last[0] < timeMs - 1000) return 'The run does not match the time.';

  const startProblem = ghostStartProblem(frames, level.start.x);
  if (startProblem) return startProblem;
  const goalX = level.goal.x + (level.goal.w || 100) / 2;
  const goalY = level.goal.y + (level.goal.h || 80) * 0.4;
  if (Math.hypot(last[1] - goalX, last[2] - goalY) > GOAL_RANGE) return 'The run does not reach the goal.';

  const motionProblem = ghostMotionProblem(frames);
  if (motionProblem) return motionProblem;

  if (checkWalls) {
    let inside = 0;
    for (const [, x, y] of frames) {
      const solid = level.platforms.some((p) => p.w > INSIDE_INSET * 2 && p.h > INSIDE_INSET * 2
        && x > p.x + INSIDE_INSET && x < p.x + p.w - INSIDE_INSET
        && y > p.y + INSIDE_INSET && y < p.y + p.h - INSIDE_INSET);
      if (solid && ++inside > MAX_INSIDE_SAMPLES) return 'The toast went through a wall.';
    }
  }
  return '';
}

// The ghost's pose elapsedMs into its run (interpolated), or null once over.
export function ghostPose(frames, elapsedMs) {
  if (!frames?.length || elapsedMs > frames[frames.length - 1][0]) return null;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid][0] <= elapsedMs) lo = mid;
    else hi = mid - 1;
  }
  const a = frames[lo];
  const b = frames[Math.min(lo + 1, frames.length - 1)];
  const span = b[0] - a[0];
  const k = span > 0 ? Math.max(0, Math.min(1, (elapsedMs - a[0]) / span)) : 0;
  return {
    x: a[1] + (b[1] - a[1]) * k,
    y: a[2] + (b[2] - a[2]) * k,
    angle: a[3] + (b[3] - a[3]) * k,
    faceUp: (k < 0.5 ? a[4] : b[4]) !== 0,
  };
}
