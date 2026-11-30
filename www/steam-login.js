import { getIdentity, setPlatformIdentity } from './identity.js';
import { serverRequest } from './online-leaderboard.js';
import { ONLINE_SERVER_URL } from './online-leaderboard-config.js';

// Trades a Steam login ticket for the player's online identity. The server
// checks the ticket with Valve and reads the Steam name and avatar, then moves
// any guest progress this save has to the Steam account. Refreshes on every
// launch, so a new Steam name or avatar shows up on the leaderboards.
export async function loginWithSteam() {
  const ticket = await globalThis.window?.toastSteam?.getAuthTicket?.();
  if (!ticket || !ONLINE_SERVER_URL) return null;
  const result = await serverRequest('/auth/steam', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...getIdentity().credentials, ticket }),
  });
  return setPlatformIdentity({ id: result.playerId, token: result.token, name: result.name, avatar: result.avatar });
}
