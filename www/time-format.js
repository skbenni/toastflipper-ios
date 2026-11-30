// Run times, speedrun style: kept in whole milliseconds and always truncated
// (never rounded up), so the HUD, result screen and every leaderboard show the
// same digits for the same run. Also imported by the leaderboard worker, so
// keep this free of DOM code.

// Seconds → whole milliseconds, rounded down. The tiny epsilon keeps values
// that already are whole milliseconds (12.345 → 12344.999…) from losing one.
export function timeToMs(seconds) {
  return Math.floor(Number(seconds) * 1000 + 1e-6);
}

// Seconds → "12.345", "1:02.345" or "1:02:03.456" (milliseconds, truncated).
export function formatTime(seconds) {
  if (!Number.isFinite(Number(seconds))) return '—';
  const ms = Math.max(0, timeToMs(seconds));
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor(ms / 60000) % 60;
  const secs = Math.floor(ms / 1000) % 60;
  const millis = String(ms % 1000).padStart(3, '0');
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${millis}`;
  if (minutes > 0) return `${minutes}:${String(secs).padStart(2, '0')}.${millis}`;
  return `${secs}.${millis}`;
}
