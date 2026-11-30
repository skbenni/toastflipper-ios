// Display names for players without a platform account. Shared by the game and
// the leaderboard worker (leaderboard-server/src/index.js imports this file),
// so both always show the same name for the same anonymous id.
export function guestName(playerId) {
  let hash = 2166136261;
  const text = String(playerId || '');
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `Guest-${String((hash >>> 0) % 9000 + 1000)}`;
}
