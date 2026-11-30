import { COMMUNITY_LIMITS, checkPackedLevel, cleanLevelName } from './community-rules.js';

// Storage format for player-made levels: the level's authored fields packed
// into short number arrays, deflated and base64url-encoded behind a version
// tag. This is what the game uploads and the community server stores; players
// only ever see the level ID. Pure module (no DOM): the worker imports it too.
//
// packLevel/unpackLevel convert between the game's level objects and the
// packed form; unpacked levels still go through normalizeLevel before play.

const CODE_PREFIX = 'TF1-';
const FORK_HEIGHT = 96;
const round = (value) => Math.round(Number(value) || 0);

export function packLevel(level) {
  return {
    v: 1,
    n: cleanLevelName(level.name) || 'My Level',
    w: round(level.width),
    t: Math.round((Number(level.targetTime) || 10) * 100) / 100,
    s: [round(level.start.x), round(level.start.y)],
    g: [round(level.goal.x), round(level.goal.y)],
    p: level.platforms.map((o) => [round(o.x), round(o.y), round(o.w), round(o.h)]),
    st: level.stoves.map((o) => [round(o.x), round(o.y), round(o.w), round(o.h), o.type === 2 ? 2 : 1]),
    pl: level.plates.map((o) => [round(o.x), round(o.y), round(o.w), round(o.h)]),
    b: level.butters.map((o) => [round(o.x), round(o.y), round(o.w), round(o.h)]),
    wa: level.wardrobes.map((o) => [round(o.x), round(o.y), round(o.h), o.isHoney ? 1 : 0]),
    j: level.gellos.map((o) => [round(o.x), round(o.y), round(o.w), round(o.h), o.orientation === 'vertical' ? 1 : 0]),
    d: level.drawers.map((o) => [round(o.baseX ?? o.x), round(o.baseY ?? o.y), o.axis === 'V' ? 1 : 0, round(o.travel), o.travelDirection < 0 ? -1 : 1]),
    f: level.forks.map((o) => [round(o.baseX ?? o.x), round(o.baseY ?? o.y), o.axis === 'V' ? 1 : 0, round(o.travel), o.travelDirection < 0 ? -1 : 1]),
    c: level.breadcutters.map((o) => [round(o.x), round(o.y)]),
  };
}

// Packed → raw level in the shape normalizeLevel (level-editor.js) expects.
export function unpackLevel(packed) {
  const list = (key) => (Array.isArray(packed[key]) ? packed[key] : []);
  return {
    name: cleanLevelName(packed.n) || 'Community Level',
    width: packed.w,
    targetTime: packed.t,
    start: { x: packed.s[0], y: packed.s[1] },
    goal: { x: packed.g[0], y: packed.g[1], w: 100, h: 80 },
    platforms: list('p').map(([x, y, w, h]) => ({ x, y, w, h })),
    stoves: list('st').map(([x, y, w, h, type]) => ({ type, x, y, w, h })),
    plates: list('pl').map(([x, y, w, h]) => ({ x, y, w, h })),
    butters: list('b').map(([x, y, w, h]) => ({ x, y, w, h })),
    wardrobes: list('wa').map(([x, y, h, honey]) => ({ x, y, h, baseY: y + h, ...(honey ? { isHoney: true } : {}) })),
    gellos: list('j').map(([x, y, w, h, vertical]) => ({ x, y, w, h, orientation: vertical ? 'vertical' : 'horizontal' })),
    drawers: list('d').map(([x, y, vertical, travel, direction]) => ({
      x, y, baseX: x, baseY: y, axis: vertical ? 'V' : 'H', travel, travelDirection: direction,
    })),
    // Community forks always point along their travel, as the editor places them.
    forks: list('f').map(([x, y, vertical, travel, direction]) => ({
      x, y, baseX: x, baseY: y, h: FORK_HEIGHT, axis: vertical ? 'V' : 'H', travel, travelDirection: direction,
      rotation: vertical ? (direction > 0 ? 0 : Math.PI) : (direction > 0 ? -Math.PI / 2 : Math.PI / 2),
    })),
    breadcutters: list('c').map(([x, y]) => ({ x, y, rotation: 0, spinSpeed: 7 })),
  };
}

export function toBase64Url(bytes) {
  let binary = '';
  for (let index = 0; index < bytes.length; index++) binary += String.fromCharCode(bytes[index]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text) {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function deflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Stops reading past maxBytes, so a hostile code cannot unpack into megabytes.
export async function inflate(bytes, maxBytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error('This level is too big.');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export async function encodeLevelCode(packed) {
  const bytes = new TextEncoder().encode(JSON.stringify(packed));
  return CODE_PREFIX + toBase64Url(await deflate(bytes));
}

// Resolves to a valid packed level or throws with a message for the player.
export async function decodeLevelCode(code) {
  const match = String(code || '').match(/TF1-[A-Za-z0-9_-]+/);
  if (!match) throw new Error('That is not a level code.');
  if (match[0].length > COMMUNITY_LIMITS.maxCodeLength) throw new Error('This level is too big.');
  let packed;
  try {
    const bytes = await inflate(fromBase64Url(match[0].slice(CODE_PREFIX.length)), COMMUNITY_LIMITS.maxPackedBytes);
    packed = JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    throw new Error(error?.message === 'This level is too big.' ? error.message : 'This level code is damaged or incomplete.');
  }
  const problem = checkPackedLevel(packed);
  if (problem) throw new Error(problem);
  return { code: match[0], packed };
}
