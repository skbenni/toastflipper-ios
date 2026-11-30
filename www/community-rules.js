// Limits for player-made levels. Pure module: the community editor uses it to
// stop players early, and the leaderboard worker imports it to reject uploads
// that break the rules (leaderboard-server/src/index.js).
export const COMMUNITY_LIMITS = Object.freeze({
  grid: 60,
  height: 840,
  minWidth: 60 * 20,
  // No real length or object cap: only the size limit below. This is just a
  // sanity bound on the number (about 16x the old 120-cell cap).
  maxWidth: 60 * 2000,
  maxTravel: 60 * 10,
  maxNameLength: 32,
  // The start toaster floats in the middle of the screen, so the camera must
  // be able to center on the start: half a 21:9 view (980px) of level to its
  // left. The game draws it at mid height whatever start.y is.
  minStartX: 990,
  launcherY: 420,
  minTargetTime: 1,
  maxTargetTime: 600,
  // The size limit: bytes of the packed level JSON. A very big level (about
  // 500 objects) is ~10 KB; this is double that, so only spam levels fail.
  maxPackedBytes: 20 * 1024,
  // Share code text; deflate + base64 of maxPackedBytes always fits in this,
  // so the packed size above is the limit that counts.
  maxCodeLength: 32000,
});

// Publish slots (how many levels a player can have published at once):
//   slot 1        free
//   slots 2–10    bought with crumbs, each dearer than the last (SLOT_PRICES).
//                 For scale: a story level pays up to 100 crumbs and skins
//                 cost 90–420, so all ten slots (4,100) are a long-term goal.
//   slots 11–100  only after all ten are bought, earned by likes: the total
//                 likes players ever gave your levels (players.likes_earned on
//                 the worker; unpublishing a level doesn't take them back).
// The worker is the source of truth: it stores bought slots, counts likes and
// sends the result with /levels/mine, so the like curve can be retuned with a
// worker deploy alone (change LIKE_SLOT_SCALE and redeploy). Dropping below a
// threshold later never removes a published level, it only blocks new ones.
export const FREE_SLOTS = 1;
// Price of slot 2, 3, … 10.
export const SLOT_PRICES = Object.freeze([100, 150, 200, 300, 400, 500, 650, 800, 1000]);
export const BUYABLE_SLOTS = FREE_SLOTS + SLOT_PRICES.length; // 10
export const MAX_SLOTS = 100;
// Like slot n (n = 1 is slot 11) needs round(LIKE_SLOT_SCALE × n^1.5) total
// likes: 5, 14, 26, 40, 56 … slot 20 at 158, slot 30 at 447, slot 60 at 1768,
// slot 100 at 4269. It starts low because nobody knows yet how many players
// a community level gets; raise the scale if slots come too easily.
export const LIKE_SLOT_SCALE = 5;

// Crumbs a creator gets for each like on their levels, paid once per like:
// the worker remembers the highest like count it already paid for
// (players.likes_paid), so unlike + like again or reinstalling pays nothing.
export const LIKE_REWARD = 10;

export function likesForLikeSlot(n) {
  return Math.round(LIKE_SLOT_SCALE * n ** 1.5);
}

// → { slots, bought, likes, likeSlots, nextPrice, nextLikes }
// nextPrice: crumbs for the next slot (0 once all ten are bought).
// nextLikes: total likes for the next like slot (0 while slots are still for
// sale, and once all 100 are unlocked).
export function publishSlots(boughtSlots, likesEarned) {
  const bought = Math.max(0, Math.min(SLOT_PRICES.length, Math.floor(Number(boughtSlots) || 0)));
  const likes = Math.max(0, Math.floor(Number(likesEarned) || 0));
  const allBought = bought === SLOT_PRICES.length;
  let likeSlots = 0;
  while (allBought && BUYABLE_SLOTS + likeSlots < MAX_SLOTS && likes >= likesForLikeSlot(likeSlots + 1)) likeSlots++;
  const slots = FREE_SLOTS + bought + likeSlots;
  return {
    slots,
    bought,
    likes,
    likeSlots,
    nextPrice: SLOT_PRICES[bought] ?? 0,
    nextLikes: allBought && slots < MAX_SLOTS ? likesForLikeSlot(likeSlots + 1) : 0,
  };
}

// A published level's difficulty comes from its clear rate: how many of the
// players (not counting the creator) who started it reached the toaster.
// rewardScale multiplies the level's crumb rewards (src/rewards.js), so quick
// easy levels can't be farmed. Until enough players tried it a level is "New"
// and pays like a Medium one.
export const MIN_ATTEMPTS_FOR_RATE = 10;
export const DIFFICULTIES = Object.freeze([
  { id: 'veryHard', label: 'Very hard', maxRate: 0.25, rewardScale: 1 },
  { id: 'hard', label: 'Hard', maxRate: 0.5, rewardScale: 0.7 },
  { id: 'medium', label: 'Medium', maxRate: 0.75, rewardScale: 0.4 },
  { id: 'easy', label: 'Easy', maxRate: 1, rewardScale: 0.2 },
]);
const NEW_LEVEL = Object.freeze({ id: 'new', label: 'New', rewardScale: 0.4 });

// → { id, label, rewardScale, rate (0–1, or null while New) }
export function levelDifficulty(attempts, clears) {
  attempts = Math.max(0, Math.floor(Number(attempts) || 0));
  clears = Math.max(0, Math.floor(Number(clears) || 0));
  if (attempts < MIN_ATTEMPTS_FOR_RATE) return { ...NEW_LEVEL, rate: null };
  const rate = Math.min(1, clears / attempts);
  const difficulty = DIFFICULTIES.find((entry) => rate <= entry.maxRate) || DIFFICULTIES[DIFFICULTIES.length - 1];
  return { id: difficulty.id, label: difficulty.label, rewardScale: difficulty.rewardScale, rate };
}

// The object lists of the packed format (see level-code.js) and how many
// numbers each entry holds.
export const PACKED_LISTS = Object.freeze({
  p: 4, // platforms   [x, y, w, h]
  st: 5, // stoves     [x, y, w, h, type 1|2]
  pl: 4, // plates     [x, y, w, h]
  b: 4, // butters     [x, y, w, h]
  wa: 4, // wardrobes  [x, y, h, honey 0|1]
  j: 5, // jellies     [x, y, w, h, vertical 0|1]
  d: 5, // drawers     [x, y, vertical 0|1, travel, direction ±1]
  f: 5, // forks       [x, y, vertical 0|1, travel, direction ±1]
  c: 2, // saws        [x, y]
});

// Size of a packed level as counted against COMMUNITY_LIMITS.maxPackedBytes.
export function packedLevelSize(packed) {
  return new TextEncoder().encode(JSON.stringify(packed)).length;
}

const finiteIn = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

export function cleanLevelName(value) {
  return String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, COMMUNITY_LIMITS.maxNameLength);
}

// Returns '' for a valid packed level, otherwise a message for the player.
export function checkPackedLevel(packed) {
  const L = COMMUNITY_LIMITS;
  if (!packed || typeof packed !== 'object' || Array.isArray(packed)) return 'This is not a level.';
  if (packed.v !== 1) return 'This level was made with a newer version of the game.';
  if (!cleanLevelName(packed.n)) return 'The level needs a name.';
  if (!finiteIn(packed.w, L.minWidth, L.maxWidth)) return 'The level length is out of range.';
  if (!finiteIn(packed.t, L.minTargetTime, L.maxTargetTime)) return 'The target time is out of range.';
  const inside = (point) => Array.isArray(point) && point.length === 2
    && finiteIn(point[0], 0, packed.w) && finiteIn(point[1], 0, L.height);
  if (!inside(packed.s)) return 'The start is outside the level.';
  if (!inside(packed.g)) return 'The goal is outside the level.';
  if (packed.s[0] < L.minStartX) return 'The start is too close to the left edge.';
  // The camera stops at the goal, so a goal left of the start would pull the
  // start toaster away from its spot.
  if (packed.g[0] + 50 < packed.s[0]) return 'The goal toaster must be to the right of the start.';

  for (const [key, size] of Object.entries(PACKED_LISTS)) {
    const list = packed[key] ?? [];
    if (!Array.isArray(list)) return 'The level data is damaged.';
    for (const entry of list) {
      if (!Array.isArray(entry) || entry.length !== size) return 'The level data is damaged.';
      const [x, y] = entry;
      if (!finiteIn(x, 0, packed.w) || !finiteIn(y, 0, L.height)) return 'An object is outside the level.';
      if (['p', 'st', 'pl', 'b', 'j'].includes(key)
        && (!finiteIn(entry[2], L.grid, packed.w) || !finiteIn(entry[3], L.grid, L.height))) return 'An object has an invalid size.';
      if (key === 'wa' && !finiteIn(entry[2], L.grid, L.height)) return 'An object has an invalid size.';
      if ((key === 'd' || key === 'f') && !finiteIn(entry[3], L.grid, L.maxTravel)) return 'A moving object travels too far.';
    }
  }
  if (packedLevelSize(packed) > L.maxPackedBytes) return 'This level is too big.';
  return '';
}
