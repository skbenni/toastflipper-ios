// Crumb rewards. Every reward pays once per level, so replaying a level and
// shaving off hundredths of a second can't farm crumbs:
//   story levels      first clear + beating the developer's target time
//   community levels  half of that: first clear + beating the creator's time,
//                     then scaled by the level's difficulty from its clear rate
//                     (levelDifficulty in community-rules.js: Easy pays 20%,
//                     Very hard 100%), rank tiers too. Applied in community-levels.js.
//   online boards     each rank tier once per level (RANK_TIERS), and only
//                     while the board has more players than the tier holds, so
//                     you have to pass someone to get in. Two players trading
//                     first place get the #1 reward once each, then nothing.
// Claims are kept in the save (toast_toss_* key, mirrored by save-sync.js).

export const STORY_REWARDS = Object.freeze({ firstClear: 50, beatTarget: 50 });
export const COMMUNITY_REWARDS = Object.freeze({ firstClear: 25, beatTarget: 25 });
export const COMMUNITY_RANK_SCALE = 0.5;

// Cumulative: jumping straight to #1 pays all three tiers (300 crumbs).
// Worth far more than a normal clear (100 max per story level) because a
// board spot is much harder to get, and a top-10 spot only counts while
// more than 10 players are on the board.
export const RANK_TIERS = Object.freeze([
  { top: 10, reward: 50 },
  { top: 3, reward: 100 },
  { top: 1, reward: 150 },
]);

const CLAIMS_KEY = 'toast_toss_reward_claims';

function readClaims() {
  try {
    const value = JSON.parse(localStorage.getItem(CLAIMS_KEY) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function writeClaims(claims) {
  try {
    localStorage.setItem(CLAIMS_KEY, JSON.stringify(claims));
  } catch {
    // Storage blocked: the claim lasts for this session only.
  }
}

export function isClaimed(key) {
  return Boolean(readClaims()[key]);
}

// True the first time it is called for a key, false after that.
export function claimOnce(key) {
  const claims = readClaims();
  if (claims[key]) return false;
  claims[key] = 1;
  writeClaims(claims);
  return true;
}

// boardKey: 's<levelIndex>' for story, 'c<levelId>' for community levels.
// Returns the crumbs earned (0 when no new tier was reached) and its message.
export function claimRankReward(boardKey, rank, players, scale = 1) {
  rank = Math.floor(Number(rank));
  players = Math.floor(Number(players));
  if (!(rank >= 1) || !(players >= 2)) return { amount: 0, message: '' };
  const claims = readClaims();
  const key = `rank:${boardKey}`;
  const claimed = Array.isArray(claims[key]) ? claims[key] : [];
  let amount = 0;
  for (const tier of RANK_TIERS) {
    if (rank > tier.top || players <= tier.top || claimed.includes(tier.top)) continue;
    amount += Math.ceil(tier.reward * scale);
    claimed.push(tier.top);
  }
  if (!amount) return { amount: 0, message: '' };
  claims[key] = claimed;
  writeClaims(claims);
  return { amount, message: `Rank #${rank} +${amount} crumbs` };
}
