// Redeemable skin codes (creator skins, holiday skins, ...). The worker
// (POST /codes/redeem, /codes/mine) checks the code and says which skin ids it
// grants; the game only honours ids that exist in its own skin list, so a code
// can be handed out before the skin ships and works after the next update.
import { serverPost } from './online-leaderboard.js';

const SKIN_ID = /^[A-Za-z0-9_-]{1,40}$/;

function cleanGrants(result) {
  return Array.isArray(result?.grants)
    ? result.grants.filter((id) => typeof id === 'string' && SKIN_ID.test(id))
    : [];
}

// → { grants: [skinId, ...], again }. Rejects with the server's message
// (invalid, expired, used up) or the Steam login message when logged out.
export async function redeemCode(code) {
  const result = await serverPost('/codes/redeem', { code });
  return { grants: cleanGrants(result), again: Boolean(result?.again) };
}

// Every skin id the player ever redeemed, to restore them on a new install.
export async function fetchRedeemedSkins() {
  return cleanGrants(await serverPost('/codes/mine'));
}
