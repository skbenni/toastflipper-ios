// Podium cursors: holding the 1st / 2nd / 3rd best time on any story level's
// global leaderboard unlocks the gold / silver / bronze spatula cursor. They
// are held, not owned: the worker (POST /podium) says which places the player
// holds right now, and when someone beats the time the cursor goes with it.
// A better place also unlocks the lower cursors. The equipped cursor drops to
// the best one still held (or the classic spatula) as soon as a check shows
// it is lost.
// Two more work the same way: the diamond spatula needs the #1 time on at
// least DIAMOND_GOLDS story levels, the community spatula the #1 time on a
// community level someone else made.
import { serverPost } from './online-leaderboard.js';
import { canUseOnline } from './identity.js';
import { ONLINE_SERVER_URL } from './online-leaderboard-config.js';

const SELECTED_KEY = 'toast_toss_cursor';
const PODIUM_KEY = 'toast_toss_podium';
const STYLE_ID = 'toast-cursor-style';
// Hotspot of every cursor image: the spatula's tip (see index.html).
export const CURSOR_HOTSPOT = { x: 4, y: 4 };

export const DIAMOND_GOLDS = 5;

// held(podium): whether the player holds it right now. ladder: part of the
// story podium ladder, which a lost cursor falls back down (the community
// cursor isn't, so losing it falls back to the best ladder cursor held).
export const CURSORS = [
  { id: 'classic', name: 'Classic Spatula', src: 'assets/ui/cursorskin.png', ladder: true, color: '#a7a7a7', held: () => true },
  { id: 'bronze', name: 'Bronze Spatula', src: 'assets/ui/BronzeCursor.png', ladder: true, color: '#c27a3a', held: (p) => p.gold + p.silver + p.bronze > 0 },
  { id: 'silver', name: 'Silver Spatula', src: 'assets/ui/SilverCursor.png', ladder: true, color: '#b9c3cc', held: (p) => p.gold + p.silver > 0 },
  { id: 'gold', name: 'Gold Spatula', src: 'assets/ui/GoldCursor.png', ladder: true, color: '#ffc533', held: (p) => p.gold > 0 },
  { id: 'diamond', name: 'Diamond Spatula', src: 'assets/ui/DiamondCursor.png', ladder: true, color: '#7fe3f2', held: (p) => p.gold >= DIAMOND_GOLDS },
  { id: 'community', name: 'Community Spatula', src: 'assets/ui/CommunityCursor.png', ladder: false, color: '#8fcf5a', held: (p) => p.community > 0 },
];

const listeners = new Set();

function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Without storage the choice lasts for this session only.
  }
}

const PODIUM_FIELDS = ['gold', 'silver', 'bronze', 'community'];

function readPodium(source) {
  const count = (value) => Math.max(0, Math.floor(Number(value) || 0));
  return Object.fromEntries(PODIUM_FIELDS.map((field) => [field, count(source?.[field])]));
}

// { gold, silver, bronze, community }: the counts from the last check (kept
// offline). community: community levels (not the player's own) they are #1 on.
export function getPodium() {
  return readPodium(readJson(PODIUM_KEY));
}

export function isCursorUnlocked(cursor, podium = getPodium()) {
  // TOASTMODS_CURSOR_UNLOCKS
  let toastModsAllSkins = false;
  try { toastModsAllSkins = JSON.parse(localStorage.getItem('toastmods_settings_v1') || '{}').skins === true; } catch {}
  return toastModsAllSkins || cursor.held(podium);
}

export function getSelectedCursor() {
  let id = null;
  try {
    id = localStorage.getItem(SELECTED_KEY);
  } catch {
    // Falls back to the classic cursor.
  }
  return CURSORS.find((cursor) => cursor.id === id) || CURSORS[0];
}

// The cursor actually shown: the selected one if still held, else the best held one below it.
export function getActiveCursor(podium = getPodium()) {
  const selected = getSelectedCursor();
  if (isCursorUnlocked(selected, podium)) return selected;
  const ladder = CURSORS.filter((cursor) => cursor.ladder);
  const start = selected.ladder ? ladder.indexOf(selected) - 1 : ladder.length - 1;
  for (let i = start; i >= 0; i--) {
    if (isCursorUnlocked(ladder[i], podium)) return ladder[i];
  }
  return CURSORS[0];
}

export function selectCursor(id) {
  const cursor = CURSORS.find((entry) => entry.id === id);
  if (!cursor || !isCursorUnlocked(cursor)) return false;
  writeStorage(SELECTED_KEY, cursor.id);
  applyCursor();
  return true;
}

// Listener: (activeCursor, { downgradedFrom }) on every change.
export function onCursorChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Points the game-wide cursor rule (index.html) at the active cursor. Same
// selector and !important, declared later, so it wins.
export function applyCursor(info = {}) {
  const cursor = getActiveCursor();
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = `#game-container, #game-container * { cursor: url('${cursor.src}') ${CURSOR_HOTSPOT.x} ${CURSOR_HOTSPOT.y}, auto !important; }`;
  for (const listener of listeners) listener(cursor, info);
  return cursor;
}

let pending = null;

// Asks the worker which places the player holds now. Offline, logged out or
// on an older worker the last known podium stays. Resolves to the podium.
export function refreshPodium() {
  if (!ONLINE_SERVER_URL || !canUseOnline()) return Promise.resolve(getPodium());
  if (pending) return pending;
  pending = serverPost('/podium').then((result) => {
    const before = getActiveCursor();
    const podium = getPodium();
    const next = readPodium(result);
    writeStorage(PODIUM_KEY, JSON.stringify(next));
    const after = getActiveCursor(next);
    const changed = PODIUM_FIELDS.some((field) => next[field] !== podium[field]);
    if (after.id !== before.id) {
      // Lost the place: the selection follows, so it doesn't jump back up later.
      writeStorage(SELECTED_KEY, after.id);
      applyCursor({ downgradedFrom: before });
    } else if (changed) {
      applyCursor();
    }
    return next;
  }).catch(() => getPodium()).finally(() => {
    pending = null;
  });
  return pending;
}

