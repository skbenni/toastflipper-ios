// Keeps the browser save (localStorage) mirrored to a save.json file through
// the Electron host. That file is the source of truth on startup, which gives
// Steam Cloud a single file to sync, and lets the full game pick up demo
// progress on its first launch. Without the host (browser play) this is a no-op.
import { IS_DEMO } from './edition.js';

const SAVE_VERSION = 1;
const MIRROR_INTERVAL_MS = 3000;

function isSaveKey(key) {
  return key.startsWith('toast_toss_') || key === 'toastLanguage';
}

function collectSave() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (isSaveKey(key)) data[key] = localStorage.getItem(key);
  }
  return data;
}

// The game writes some housekeeping keys on every boot, so only these count as
// a player actually having played.
const PROGRESS_KEYS = ['toast_toss_unlocked', 'toast_toss_completed_levels', 'toast_toss_best_times', 'toast_toss_crumbs'];

function hasProgress(data) {
  return PROGRESS_KEYS.some((key) => {
    const value = data?.[key];
    return value != null && !['0', '[]', '{}', ''].includes(value);
  });
}

function applySave(data) {
  for (const key of Object.keys(collectSave())) localStorage.removeItem(key);
  for (const [key, value] of Object.entries(data || {})) {
    if (isSaveKey(key) && typeof value === 'string') localStorage.setItem(key, value);
  }
}

// The demo cannot unlock past its last level, so beating the demo's final
// level leaves "unlocked" one short. Derive it from completed levels instead.
function unlockAfterCompletedLevels() {
  let completed = [];
  try {
    completed = JSON.parse(localStorage.getItem('toast_toss_completed_levels') || '[]');
  } catch { /* keep empty */ }
  const highest = Math.max(-1, ...completed.map((key) => Number(String(key).replace(/^level_/, ''))).filter(Number.isFinite));
  const unlocked = Number.parseInt(localStorage.getItem('toast_toss_unlocked'), 10) || 0;
  localStorage.setItem('toast_toss_unlocked', String(Math.max(unlocked, highest + 1)));
}

// Call before the game reads any save data.
export async function restoreSave() {
  const host = globalThis.window?.toastHost;
  if (typeof host?.readSaves !== 'function') return;
  try {
    const { own, demo } = await host.readSaves();
    if (own?.data) applySave(own.data);
    // Full game that has not been played yet: carry over the demo's progress.
    if (!IS_DEMO && hasProgress(demo?.data) && !hasProgress(collectSave())) {
      applySave(demo.data);
      unlockAfterCompletedLevels();
      localStorage.setItem('toast_toss_imported_demo', 'true');
    }
  } catch (error) {
    console.warn('Could not restore save file:', error);
  }
}

export function startSaveMirror() {
  const host = globalThis.window?.toastHost;
  if (typeof host?.writeSave !== 'function') return;
  let lastJson = '';
  const snapshot = () => JSON.stringify({ version: SAVE_VERSION, savedAt: new Date().toISOString(), data: collectSave() });
  const changed = () => {
    const json = JSON.stringify(collectSave());
    if (json === lastJson) return false;
    lastJson = json;
    return true;
  };
  const flush = () => { if (changed()) host.writeSave(snapshot()); };
  flush();
  setInterval(flush, MIRROR_INTERVAL_MS);
  // Closing the window must not lose the last few seconds of progress.
  window.addEventListener('beforeunload', () => {
    if (changed()) host.writeSaveSync(snapshot());
  });
}
