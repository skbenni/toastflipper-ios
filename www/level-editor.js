import { SAW_WAVE_ROOMS } from './story-order.js';
import { button as makeButton, barrier as makeBarrier, mergeBarriers, buttonRect } from './level-parts.js';

const GRID_SIZE = 60;
const FORK_WIDTH = 24;
const FORK_HEIGHT = 96;
const BREADCUTTER_SIZE = 56;
const WORLD_ROWS = 14;
const WORLD_HEIGHT = GRID_SIZE * WORLD_ROWS;
// Match the runtime and shelf layout: one grid cell wide, with the body
// artwork split into three equal vertical panels. The middle panel can repeat
// for any requested wardrobe height.
const WARDROBE_WIDTH = GRID_SIZE;
const WARDROBE_PANEL_HEIGHT = GRID_SIZE;
const GOAL_DEFAULT_WIDTH = 100;
const GOAL_DEFAULT_HEIGHT = 80;
const EDITOR_STORAGE_KEY = 'toast_toss_editor_levels';
const EDITOR_STORAGE_SCHEMA = 2;
const CUSTOM_LEVEL_KEY = 'toast_toss_editor_custom_level';
const fingerprintLevel = (level) => {
  const serialized = JSON.stringify(level);
  let hash = 2166136261;
  for (let index = 0; index < serialized.length; index++) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
};
const BUILTIN_BREADCUTTER_ENCOUNTERS = SAW_WAVE_ROOMS;

const TOOL_DEFS = [
  ['select', 'Select / move'],
  ['erase', 'Erase'],
  ['platform', 'Platform'],
  ['stove1', 'Cool stove'],
  ['stove2', 'Hot stove'],
  ['plate', 'Fragile plate'],
  ['butter', 'Butter'],
  ['wardrobe', 'Wardrobe'],
  ['honey', 'Honey wall'],
  ['gello', 'Jelly trampoline'],
  ['drawer', 'Drawer / rail'],
  ['fork', 'Fork / rail'],
  ['button', 'Button (on a wall)'],
  ['barrier', 'Barrier (opened by buttons)'],
  ['breadcutter', 'Breadcutter / saw'],
  ['start', 'Start'],
  ['goal', 'Goal'],
];

const clone = (value) => JSON.parse(JSON.stringify(value));
const snap = (value) => Math.round(value / GRID_SIZE) * GRID_SIZE;
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

function makeDrawer(axis, x, y, travel = GRID_SIZE * 3, travelDirection = 1) {
  const drawerW = 162;
  const drawerH = GRID_SIZE;
  // The base is the exact body position at the start of the editor drag.
  const trackX = x + drawerW / 2;
  const trackY = y + drawerH / 2 + 8;
  return {
    x, y, baseX: x, baseY: y, w: drawerW, h: drawerH, axis,
    travelDirection: travelDirection < 0 ? -1 : 1,
    trackX, trackY, sliderLength: Math.max(GRID_SIZE, travel), travel: Math.max(GRID_SIZE, travel),
    motion: 0, direction: 1, isDrawer: true,
  };
}

function makeWardrobe(height, x, baseY) {
  const snappedHeight = Math.max(
    WARDROBE_PANEL_HEIGHT,
    Math.round(finite(height, WARDROBE_PANEL_HEIGHT) / WARDROBE_PANEL_HEIGHT) * WARDROBE_PANEL_HEIGHT,
  );
  const bottom = Math.max(GRID_SIZE, snap(baseY));
  return {
    x: Math.max(0, snap(x)),
    y: Math.max(0, bottom - snappedHeight),
    w: WARDROBE_WIDTH,
    h: snappedHeight,
    pieces: Math.max(1, Math.round(snappedHeight / WARDROBE_PANEL_HEIGHT)),
    baseY: bottom,
    isWardrobe: true,
  };
}

function makeWardrobeFromDrag(start, end) {
  const baseY = Math.max(GRID_SIZE, snap(start.y));
  const draggedHeight = Math.max(WARDROBE_PANEL_HEIGHT, baseY - snap(end.y));
  return makeWardrobe(draggedHeight, start.x, baseY);
}

// A click places a standing 60 x 180 barrier; a drag sets its length and,
// by the longer axis of the drag, whether it stands or lies.
function makeBarrierFromDrag(start, end, group = 0) {
  const endX = snap(end.x);
  const endY = snap(end.y);
  const dx = Math.abs(endX - start.x);
  const dy = Math.abs(endY - start.y);
  if (dx === 0 && dy === 0) return makeBarrier(start.x, start.y, group);
  return dx > dy
    ? makeBarrier(Math.min(start.x, endX), start.y, group, dx + GRID_SIZE, true)
    : makeBarrier(start.x, Math.min(start.y, endY), group, dy + GRID_SIZE);
}

function makeGelloFromDrag(start, end) {
  const endX = snap(end.x);
  const endY = snap(end.y);
  const dx = Math.abs(endX - start.x);
  const dy = Math.abs(endY - start.y);
  const vertical = dy > dx;
  return vertical
    ? {
      x: Math.max(0, snap(start.x)),
      y: Math.max(0, Math.min(start.y, endY)),
      w: GRID_SIZE,
      h: Math.max(GRID_SIZE, Math.abs(endY - start.y) + GRID_SIZE),
      orientation: 'vertical',
      isGello: true,
    }
    : {
      x: Math.max(0, Math.min(start.x, endX)),
      y: Math.max(0, snap(start.y)),
      w: Math.max(GRID_SIZE, dx + GRID_SIZE),
      h: GRID_SIZE,
      orientation: 'horizontal',
      isGello: true,
    };
}

function makeDrawerFromDrag(start, end) {
  const dx = snap(end.x) - start.x;
  const dy = snap(end.y) - start.y;
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const axis = horizontal ? 'H' : 'V';
  const delta = horizontal ? dx : dy;
  return makeDrawer(axis, start.x, start.y, Math.max(GRID_SIZE, Math.abs(delta)), delta < 0 ? -1 : 1);
}

function makeForkFromDrag(start, end) {
  const dx = snap(end.x) - start.x;
  const dy = snap(end.y) - start.y;
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const axis = horizontal ? 'H' : 'V';
  const delta = horizontal ? dx : dy;
  const direction = delta < 0 ? -1 : 1;
  const travel = Math.max(GRID_SIZE, Math.abs(delta));
  const baseX = start.x + GRID_SIZE / 2;
  const baseY = start.y + GRID_SIZE / 2;
  // The source fork points down. This rotation makes it point along the drag.
  const rotation = horizontal
    ? (direction > 0 ? -Math.PI / 2 : Math.PI / 2)
    : (direction > 0 ? 0 : Math.PI);
  return {
    x: baseX, y: baseY, baseX, baseY,
    w: FORK_WIDTH, h: FORK_HEIGHT,
    axis, travelDirection: direction, rotation,
    travel, motion: 0, direction: 1, isFork: true,
  };
}

const BUTTON_SIDES = ['right', 'left'];
const groupOf = (item) => Math.max(0, Math.round(finite(item.group, 0)));

// Buttons only go on walls: the clicked cell has to touch the side of a
// wardrobe or a barrier. Returns null when there is no wall next to the cell.
function makeButtonAtWall(level, cell) {
  const walls = [...(level.wardrobes || []).filter((wall) => !wall.isHoney), ...(level.barriers || [])];
  const covers = (wall) => wall.y <= cell.y && wall.y + wall.h >= cell.y + GRID_SIZE;
  if (walls.some((wall) => covers(wall) && wall.x === cell.x + GRID_SIZE)) return makeButton(cell.x, cell.y, 'right');
  if (walls.some((wall) => covers(wall) && wall.x + wall.w === cell.x)) return makeButton(cell.x, cell.y, 'left');
  return null;
}

function forkSilhouetteSize(fork) {
  const sideInset = fork.w * 0.22;
  return {
    w: fork.w - sideInset * 2,
    h: fork.h * 0.92,
  };
}

export function forkBounds(fork) {
  const angle = Number.isFinite(fork.rotation) ? fork.rotation : 0;
  const { w: localW, h: localH } = forkSilhouetteSize(fork);
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const w = localW * cos + localH * sin;
  const h = localW * sin + localH * cos;
  return { x: fork.x - w / 2, y: fork.y - h / 2, w, h };
}

export function normalizeLevel(level, fallbackName = 'Custom Level') {
  const source = level && typeof level === 'object' ? clone(level) : {};
  const result = {
    name: String(source.name || fallbackName).slice(0, 40),
    width: Math.max(GRID_SIZE * 12, finite(source.width, GRID_SIZE * 30)),
    start: source.start && typeof source.start === 'object'
      ? { x: finite(source.start.x, 180), y: finite(source.start.y, 520) }
      : { x: 180, y: 520 },
    goal: source.goal && typeof source.goal === 'object'
      ? {
        x: finite(source.goal.x, 1560), y: finite(source.goal.y, 460),
        w: Math.max(GRID_SIZE, finite(source.goal.w, 100)), h: Math.max(GRID_SIZE, finite(source.goal.h, 80)),
      }
      : { x: 1560, y: 460, w: 100, h: 80 },
    platforms: Array.isArray(source.platforms) ? source.platforms.map((item) => ({
      x: finite(item.x), y: finite(item.y), w: Math.max(GRID_SIZE, finite(item.w, GRID_SIZE)), h: Math.max(GRID_SIZE, finite(item.h, GRID_SIZE)),
    })) : [],
    stoves: Array.isArray(source.stoves) ? source.stoves.map((item) => ({
      type: item.type === 2 ? 2 : 1, x: finite(item.x), y: finite(item.y), w: Math.max(GRID_SIZE, finite(item.w, GRID_SIZE)), h: Math.max(GRID_SIZE, finite(item.h, GRID_SIZE)),
    })) : [],
    plates: Array.isArray(source.plates) ? source.plates.map((item) => ({
      x: finite(item.x), y: finite(item.y), w: Math.max(GRID_SIZE, finite(item.w, GRID_SIZE * 2)), h: Math.max(GRID_SIZE, finite(item.h, GRID_SIZE)),
      isPlate: true, state: 'IDLE', timer: 0, broken: false,
    })) : [],
    butters: Array.isArray(source.butters) ? source.butters.map((item) => ({
      x: finite(item.x), y: finite(item.y), w: Math.max(GRID_SIZE, finite(item.w, GRID_SIZE * 3)), h: Math.max(GRID_SIZE, finite(item.h, GRID_SIZE)), isButter: true,
    })) : [],
    gellos: Array.isArray(source.gellos) ? source.gellos.map((item) => {
      const orientation = item.orientation === 'vertical' ? 'vertical' : 'horizontal';
      const x = Math.max(0, snap(finite(item.x)));
      const y = Math.max(0, snap(finite(item.y)));
      const w = orientation === 'vertical'
        ? GRID_SIZE
        : Math.max(GRID_SIZE, Math.round(finite(item.w, GRID_SIZE) / GRID_SIZE) * GRID_SIZE);
      const h = orientation === 'vertical'
        ? Math.max(GRID_SIZE, Math.round(finite(item.h, GRID_SIZE) / GRID_SIZE) * GRID_SIZE)
        : GRID_SIZE;
      return { ...item, x, y, w, h, orientation, isGello: true };
    }) : [],
    wardrobes: Array.isArray(source.wardrobes) ? source.wardrobes.map((item) => {
      const rawHeight = finite(item.h, 0) > 0
        ? finite(item.h)
        : Math.max(1, finite(item.pieces, 1)) * WARDROBE_PANEL_HEIGHT;
      const h = Math.max(
        WARDROBE_PANEL_HEIGHT,
        Math.round(rawHeight / WARDROBE_PANEL_HEIGHT) * WARDROBE_PANEL_HEIGHT,
      );
      const x = Math.max(0, snap(finite(item.x)));
      const y = Math.max(0, snap(finite(item.y)));
      const baseY = Math.max(h, finite(item.baseY, y + h));
      return {
        ...item,
        x, y, w: WARDROBE_WIDTH, h,
        pieces: Math.max(1, Math.round(h / WARDROBE_PANEL_HEIGHT)),
        baseY,
        isWardrobe: true,
      };
    }) : [],
    drawers: Array.isArray(source.drawers) ? source.drawers.map((item) => {
      const axis = item.axis === 'V' ? 'V' : 'H';
      const x = finite(item.x);
      const y = finite(item.y);
      const drawer = makeDrawer(
        axis,
        x,
        y,
        finite(item.travel, GRID_SIZE * 3),
        finite(item.travelDirection, 1),
      );
      return {
        ...drawer,
        ...item,
        axis,
        x,
        y,
        w: 162,
        h: GRID_SIZE,
        travelDirection: finite(item.travelDirection, 1) < 0 ? -1 : 1,
        baseX: finite(item.baseX, x),
        baseY: finite(item.baseY, y),
        trackX: x + 162 / 2,
        trackY: y + GRID_SIZE / 2 + 8,
      };
    }) : [],
    forks: Array.isArray(source.forks) ? source.forks.map((item) => {
      // New forks are center-based and can travel on either axis. Migrate
      // older vertical entries from their legacy top-left Y coordinate.
      const sourceHeight = Math.max(48, finite(item.h, FORK_HEIGHT));
      const legacyBaseX = finite(item.baseX, finite(item.x, GRID_SIZE / 2));
      const legacyBaseY = Number.isFinite(Number(item.baseY))
        ? Number(item.baseY)
        : finite(item.bottomY, finite(item.y) + sourceHeight) - sourceHeight / 2;
      const axis = item.axis === 'H' ? 'H' : 'V';
      const direction = finite(item.travelDirection, axis === 'V' ? -1 : 1) < 0 ? -1 : 1;
      return {
        ...item,
        x: legacyBaseX,
        y: legacyBaseY,
        baseX: legacyBaseX,
        baseY: legacyBaseY,
        w: FORK_WIDTH,
        h: sourceHeight,
        axis,
        travelDirection: direction,
        rotation: Number.isFinite(Number(item.rotation)) ? Number(item.rotation) : 0,
        travel: Math.max(0, finite(item.travel, 0)),
        motion: 0,
        direction: 1,
        isFork: true,
      };
    }) : [],
    buttons: Array.isArray(source.buttons) ? source.buttons.map((item) => (
      makeButton(finite(item.x), finite(item.y), item.side, groupOf(item))
    )) : [],
    barriers: Array.isArray(source.barriers) ? mergeBarriers(source.barriers.map((item) => (
      item.horizontal
        ? makeBarrier(finite(item.x), finite(item.y), groupOf(item), finite(item.w, 180), true)
        : makeBarrier(finite(item.x), finite(item.y), groupOf(item), finite(item.h, 180))
    ))) : [],
    breadcutters: Array.isArray(source.breadcutters) ? source.breadcutters.map((item) => ({
      ...item,
      x: finite(item.x),
      y: finite(item.y),
      w: BREADCUTTER_SIZE,
      h: BREADCUTTER_SIZE,
      rotation: finite(item.rotation),
      spinSpeed: finite(item.spinSpeed, 7) || 7,
      isBreadcutter: true,
    })) : [],
    breadcutterRoom: source.breadcutterRoom && typeof source.breadcutterRoom === 'object'
      ? {
        x: finite(source.breadcutterRoom.x),
        y: finite(source.breadcutterRoom.y),
        w: Math.max(GRID_SIZE, finite(source.breadcutterRoom.w, GRID_SIZE * 8)),
        h: Math.max(GRID_SIZE, finite(source.breadcutterRoom.h, GRID_SIZE * 2)),
        triggerX: finite(
          source.breadcutterRoom.triggerX,
          Array.isArray(source.breadcutters) && source.breadcutters.length
            ? Math.min(...source.breadcutters.map((item) => finite(item.x, Infinity)))
            : finite(source.breadcutterRoom.x),
        ),
        duration: Math.max(1, finite(source.breadcutterRoom.duration, 30)),
        challengeText: typeof source.breadcutterRoom.challengeText === 'string'
          ? source.breadcutterRoom.challengeText
          : 'SURVIVE 30 SECONDS',
        knifeRain: source.breadcutterRoom.knifeRain === true,
      }
      : null,
    tutorials: Array.isArray(source.tutorials) ? source.tutorials : [],
    targetTime: Math.max(1, finite(source.targetTime, 10)),
    skyCutterEnabled: source.skyCutterEnabled === true,
  };
  result.width = Math.max(
    result.width,
    result.goal.x + result.goal.w + GRID_SIZE,
    ...result.platforms.map((p) => p.x + p.w),
    ...result.stoves.map((p) => p.x + p.w),
    ...result.wardrobes.map((wardrobe) => wardrobe.x + wardrobe.w),
    ...result.gellos.map((gello) => gello.x + gello.w),
    ...result.forks.map((fork) => fork.x + fork.w / 2 + GRID_SIZE),
    ...result.barriers.map((barrier) => barrier.x + barrier.w),
    ...result.buttons.map((button) => button.x + button.w),
    ...result.breadcutters.map((cutter) => cutter.x + cutter.w + GRID_SIZE),
  );
  return result;
}

function blankLevel() {
  return normalizeLevel({
    name: 'Custom Level', width: GRID_SIZE * 30,
    start: { x: 180, y: 520 }, goal: { x: 1560, y: 460, w: 100, h: 80 },
    platforms: [
      { x: 120, y: 540, w: 360, h: 60 },
      { x: 720, y: 480, w: 240, h: 60 },
      { x: 1320, y: 540, w: 420, h: 60 },
    ], targetTime: 10,
  });
}

export class LevelEditor {
  constructor(container, { levels = [], onApply, onPlaytest, onClose }) {
    this.container = container;
    this.levels = levels;
    this.onApply = onApply;
    this.onPlaytest = onPlaytest;
    this.onClose = onClose;
    this.currentIndex = 0;
    this.workingLevel = normalizeLevel(levels[0], 'Level 1');
    this.baseLevelFingerprints = levels.map((level) => fingerprintLevel(level));
    this.selected = null;
    this.tool = 'select';
    this.drag = null;
    this.placement = null;
    this._loadSavedLevels();
    this._build();
  }

  _loadSavedLevels() {
    try {
      // Read both legacy and wrapped drafts. Drafts for recently refreshed
      // built-ins only apply when saved against the current shipped baseline.
      for (const [key, savedEntry] of Object.entries(this._readSavedMap())) {
        const index = Number(key);
        if (!Number.isInteger(index) || index < 0 || index >= this.levels.length) continue;
        const value = savedEntry?.level;
        if (!value) continue;
        // A shipped layout change (or the story reorder) must not be shadowed
        // by an old browser draft: a draft only loads onto the exact level it
        // was saved against. Export drafts before updating the levels.
        if (savedEntry?.baseFingerprint !== this.baseLevelFingerprints[index]) continue;
        const encounter = BUILTIN_BREADCUTTER_ENCOUNTERS[index];
        // Built-in encounters must retain their room metadata and four saws;
        // otherwise a saved draft could replace the authored room.
        if (encounter && (!value?.breadcutterRoom
          || !Array.isArray(value.breadcutters)
          || value.breadcutters.length < 4)) continue;
        const normalized = normalizeLevel(value, this.levels[index]?.name);
        if (encounter) {
          // Migrate saved drafts to deterministic opening and ending saws.
          const positions = [
            { x: 1380, y: 420 },
            { x: 1380, y: 480 },
            { x: encounter.endingX, y: 420 },
            { x: encounter.endingX, y: 480 },
          ];
          normalized.breadcutters = positions.map((position, cutterIndex) => ({
            ...normalized.breadcutters[cutterIndex],
            ...position,
            w: BREADCUTTER_SIZE,
            h: BREADCUTTER_SIZE,
          }));
          normalized.breadcutterRoom = normalized.breadcutterRoom || {};
          normalized.breadcutterRoom.x = 1380;
          normalized.breadcutterRoom.y = 420;
          normalized.breadcutterRoom.w = encounter.roomWidth;
          normalized.breadcutterRoom.h = 160;
          // Reveal the encounter only after the toast clears the opening pair.
          normalized.breadcutterRoom.triggerX = 1470;
          normalized.breadcutterRoom.duration = 30;
          normalized.breadcutterRoom.challengeText = 'SURVIVE 30 SECONDS';
          normalized.breadcutterRoom.knifeRain = true;
        }
        this.levels[index] = normalized;
      }
    } catch {
      // A malformed developer draft should never prevent the game from loading.
    }
  }

  _build() {
    this.overlay = document.createElement('div');
    this.overlay.style.cssText = 'position:absolute; inset:0; z-index:300; display:none; flex-direction:column; background:#15202a; color:#f7ecd7; font-family:system-ui,sans-serif; overflow:hidden;';
    this.container.appendChild(this.overlay);

    const header = document.createElement('div');
    header.style.cssText = 'display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:10px 12px; background:#243544; border-bottom:2px solid #506b7d; flex:0 0 auto;';
    this.overlay.appendChild(header);
    const title = document.createElement('strong');
    title.textContent = 'LEVEL EDITOR';
    title.style.cssText = 'font-size:20px; letter-spacing:1px; color:#ffd27a; margin-right:6px;';
    header.appendChild(title);
    this.levelSelect = document.createElement('select');
    this.levelSelect.title = 'Level to edit';
    this.levelSelect.style.cssText = 'height:36px; max-width:190px; padding:0 8px; border-radius:6px; border:1px solid #7890a0; background:#10202b; color:#fff; font:inherit;';
    this.levelSelect.onchange = () => this._selectLevel(Number(this.levelSelect.value));
    header.appendChild(this.levelSelect);
    this.newButton = this._button('New draft', '#537b68');
    this.newButton.onclick = () => this._newDraft();
    header.appendChild(this.newButton);
    this.saveButton = this._button('Save changes', '#bd7c35');
    this.saveButton.onclick = () => this._save();
    header.appendChild(this.saveButton);
    this.playButton = this._button('▶ Playtest', '#3b9b88');
    this.playButton.onclick = () => this._playtest();
    header.appendChild(this.playButton);
    this.exportButton = this._button('Export JSON', '#536d9b');
    this.exportButton.onclick = () => this._export();
    header.appendChild(this.exportButton);
    this.exportAllButton = this._button('Choose levels to export', '#7a5a9b');
    this.exportAllButton.onclick = () => this._openExportPicker();
    header.appendChild(this.exportAllButton);
    this.importButton = this._button('Import JSON', '#536d9b');
    this.importButton.onclick = () => this._import();
    header.appendChild(this.importButton);
    this.closeButton = this._button('Close', '#6b4650');
    this.closeButton.style.marginLeft = 'auto';
    this.closeButton.onclick = () => this.close();
    header.appendChild(this.closeButton);

    this.body = document.createElement('div');
    this.body.style.cssText = 'display:flex; min-height:0; flex:1;';
    this.overlay.appendChild(this.body);
    this.stageWrap = document.createElement('div');
    this.stageWrap.style.cssText = 'position:relative; flex:1 1 auto; min-width:0; min-height:0; overflow:auto; background:#0e171e;';
    this.body.appendChild(this.stageWrap);
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'display:block; image-rendering:auto; background:#d6e5e9; touch-action:none;';
    this.stageWrap.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.canvas.addEventListener('pointerdown', (event) => this._pointerDown(event));
    this.canvas.addEventListener('pointermove', (event) => this._pointerMove(event));
    this.canvas.addEventListener('pointerup', (event) => this._pointerUp(event));
    this.canvas.addEventListener('pointercancel', (event) => this._pointerUp(event));

    this.sidebar = document.createElement('aside');
    this.sidebar.style.cssText = 'width:min(300px, 34vw); min-width:240px; overflow-y:auto; padding:12px; box-sizing:border-box; background:#20313e; border-left:2px solid #506b7d;';
    this.body.appendChild(this.sidebar);
    this._buildSidebar();
    this._buildToolButtons(header);
    this._buildExportPicker();
    window.addEventListener('keydown', (event) => this._keydown(event));
  }

  _buildExportPicker() {
    this.exportPicker = document.createElement('div');
    this.exportPicker.style.cssText = 'position:absolute; inset:0; z-index:20; display:none; align-items:center; justify-content:center; padding:16px; box-sizing:border-box; background:rgba(5,12,17,.78);';
    this.exportPicker.addEventListener('pointerdown', (event) => {
      if (event.target === this.exportPicker) this.exportPicker.style.display = 'none';
    });

    const panel = document.createElement('section');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Choose levels to export');
    panel.style.cssText = 'display:flex; flex-direction:column; width:min(620px, 100%); max-height:100%; padding:18px; box-sizing:border-box; border:1px solid #7890a0; border-radius:10px; background:#20313e; box-shadow:0 18px 60px rgba(0,0,0,.5);';
    panel.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.exportPicker.appendChild(panel);

    const title = document.createElement('h2');
    title.textContent = 'Choose levels to export';
    title.style.cssText = 'margin:0 0 6px; color:#ffd27a; font:700 20px system-ui,sans-serif;';
    panel.appendChild(title);
    const description = document.createElement('p');
    description.textContent = 'Select the layouts you want included in the JSON. The level number and name are shown for each one.';
    description.style.cssText = 'margin:0 0 12px; color:#d0dce2; font:13px/1.4 system-ui,sans-serif;';
    panel.appendChild(description);

    const selectionTools = document.createElement('div');
    selectionTools.style.cssText = 'display:flex; gap:8px; margin-bottom:8px;';
    const selectAllButton = this._button('Select all', '#385464');
    selectAllButton.onclick = () => this.exportChecks.forEach(({ checkbox }) => { checkbox.checked = true; });
    selectionTools.appendChild(selectAllButton);
    const selectNoneButton = this._button('Select none', '#385464');
    selectNoneButton.onclick = () => this.exportChecks.forEach(({ checkbox }) => { checkbox.checked = false; });
    selectionTools.appendChild(selectNoneButton);
    panel.appendChild(selectionTools);

    this.exportList = document.createElement('div');
    this.exportList.setAttribute('aria-label', 'Available levels');
    this.exportList.style.cssText = 'min-height:80px; max-height:55vh; overflow:auto; padding:4px 8px; border:1px solid #506b7d; border-radius:6px; background:#14232d;';
    panel.appendChild(this.exportList);

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex; justify-content:flex-end; gap:8px; margin-top:14px;';
    const cancelButton = this._button('Cancel', '#6b4650');
    cancelButton.onclick = () => { this.exportPicker.style.display = 'none'; };
    actions.appendChild(cancelButton);
    const exportSelectedButton = this._button('Export selected', '#7a5a9b');
    exportSelectedButton.onclick = () => this._exportSelectedLevels();
    actions.appendChild(exportSelectedButton);
    panel.appendChild(actions);
    this.overlay.appendChild(this.exportPicker);
  }

  _openExportPicker() {
    this.exportList.replaceChildren();
    this.exportChecks = [];
    for (let index = 0; index < this.levels.length; index++) {
      const row = document.createElement('label');
      row.style.cssText = 'display:flex; align-items:center; gap:10px; min-height:36px; padding:2px 4px; border-bottom:1px solid rgba(120,144,160,.18); color:#f7ecd7; font:14px system-ui,sans-serif; cursor:pointer;';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = index === this.currentIndex;
      checkbox.style.cssText = 'width:18px; height:18px; flex:0 0 auto; accent-color:#d08a3d;';
      const name = index === this.currentIndex ? this.workingLevel?.name : this.levels[index]?.name;
      const label = document.createElement('span');
      label.textContent = `${index + 1}. ${name || `Level ${index + 1}`}`;
      row.append(checkbox, label);
      this.exportList.appendChild(row);
      this.exportChecks.push({ index, checkbox });
    }
    this.exportPicker.style.display = 'flex';
  }

  _button(label, background) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = label;
    button.style.cssText = `height:36px; padding:0 11px; border:1px solid #afc1cc; border-radius:6px; background:${background}; color:#fff; font:600 14px system-ui,sans-serif; cursor:pointer;`;
    return button;
  }

  _buildToolButtons(header) {
    const tools = document.createElement('div');
    tools.style.cssText = 'display:flex; flex-wrap:wrap; gap:5px; width:100%; padding-top:5px;';
    header.appendChild(tools);
    this.toolButtons = new Map();
    for (const [id, label] of TOOL_DEFS) {
      const button = this._button(label, id === 'select' ? '#d08a3d' : '#385464');
      button.style.height = '30px'; button.style.fontSize = '12px'; button.title = label;
      button.onclick = () => this._setTool(id);
      tools.appendChild(button);
      this.toolButtons.set(id, button);
    }
  }

  _buildSidebar() {
    const heading = document.createElement('h2');
    heading.textContent = 'Level properties';
    heading.style.cssText = 'font-size:18px; margin:0 0 10px; color:#ffd27a;';
    this.sidebar.appendChild(heading);
    this.propertyPanel = document.createElement('div');
    this.sidebar.appendChild(this.propertyPanel);
    this.importArea = document.createElement('textarea');
    this.importArea.placeholder = 'Exported level JSON appears here. Paste JSON here, then press Import JSON.';
    this.importArea.style.cssText = 'display:block; width:100%; min-height:130px; margin-top:16px; box-sizing:border-box; resize:vertical; padding:8px; border:1px solid #7890a0; border-radius:6px; background:#10202b; color:#eaf3f5; font:12px ui-monospace,monospace;';
    this.sidebar.appendChild(this.importArea);
    this.status = document.createElement('div');
    this.status.style.cssText = 'min-height:36px; padding-top:8px; color:#b9d6c2; font-size:12px; line-height:1.35;';
    this.sidebar.appendChild(this.status);
    const help = document.createElement('div');
    help.innerHTML = '<b>Tips</b><br>Click-drag to place objects. Editor objects use simple colored boxes to keep layouts easy to read. Drawer / rail and Fork / rail use the drag start as their base and show START / STOP footprints with a dashed travel path. Forks point the way you pull them. Breadcutters spin continuously and kill the toast on contact; use Spin speed to tune them. Select / move drags existing objects. Goal bases snap to the clicked surface or the next grid line, matching the toaster height. Delete removes the selected object. All placements snap to the 60px gameplay grid. Save changes stores a local developer draft.';
    help.style.cssText = 'margin-top:8px; padding:10px; border-radius:6px; background:rgba(0,0,0,.18); color:#c5d4db; font-size:12px; line-height:1.45;';
    this.sidebar.appendChild(help);
  }

  _fillLevelSelect() {
    this.levelSelect.replaceChildren();
    for (let index = 0; index < this.levels.length; index++) {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = `${index + 1}. ${this.levels[index]?.name || `Level ${index + 1}`}`;
      this.levelSelect.appendChild(option);
    }
    const custom = document.createElement('option');
    custom.value = '-1'; custom.textContent = 'Custom draft';
    this.levelSelect.appendChild(custom);
    this.levelSelect.value = String(this.currentIndex);
  }

  open(index = 0) {
    this.currentIndex = Number.isInteger(index) && index >= 0 && index < this.levels.length ? index : 0;
    this._fillLevelSelect();
    this._loadWorkingLevel();
    this.overlay.style.display = 'flex';
    this.render();
  }

  show() {
    this.overlay.style.display = 'flex';
    this.render();
  }

  hide() { this.overlay.style.display = 'none'; }

  close() {
    this.hide();
    this.onClose?.();
  }

  _loadWorkingLevel() {
    if (this.currentIndex === -1) {
      try {
        this.workingLevel = normalizeLevel(JSON.parse(localStorage.getItem(CUSTOM_LEVEL_KEY) || '{}'));
      } catch {
        this.workingLevel = blankLevel();
      }
    } else {
      this.workingLevel = normalizeLevel(this.levels[this.currentIndex], `Level ${this.currentIndex + 1}`);
    }
    this.selected = null;
    this.importArea.value = '';
    this._refreshProperties();
    this._resizeCanvas();
  }

  _selectLevel(index) {
    if (index === this.currentIndex) return;
    this.currentIndex = index;
    this._loadWorkingLevel();
    this.render();
  }

  _newDraft() {
    this.currentIndex = -1;
    this.workingLevel = blankLevel();
    this.levelSelect.value = '-1';
    this.selected = null;
    this._refreshProperties();
    this._resizeCanvas();
    this._message('New unsaved draft.');
    this.render();
  }

  _save() {
    const saved = clone(this.workingLevel);
    if (this.currentIndex === -1) {
      localStorage.setItem(CUSTOM_LEVEL_KEY, JSON.stringify(saved));
      this._message('Custom draft saved locally. Export it to commit it to levels.js.');
    } else {
      const storage = this._readSavedMap();
      storage[this.currentIndex] = {
        baseFingerprint: this.baseLevelFingerprints[this.currentIndex],
        level: saved,
      };
      localStorage.setItem(EDITOR_STORAGE_KEY, JSON.stringify({
        schema: EDITOR_STORAGE_SCHEMA,
        levels: storage,
      }));
      this.levels[this.currentIndex] = clone(saved);
      this.onApply?.(clone(saved), this.currentIndex);
      this._fillLevelSelect();
      this.levelSelect.value = String(this.currentIndex);
      this._message('Saved locally and applied to this session.');
    }
    this.render();
  }

  _readSavedMap() {
    try {
      const value = JSON.parse(localStorage.getItem(EDITOR_STORAGE_KEY) || 'null');
      if (!value || typeof value !== 'object') return {};
      if (value.schema === EDITOR_STORAGE_SCHEMA && value.levels && typeof value.levels === 'object') {
        return value.levels;
      }
      // Legacy format: { "0": levelObject, ... }
      const converted = {};
      for (const [key, level] of Object.entries(value)) {
        if (level && typeof level === 'object') converted[key] = { level };
      }
      return converted;
    } catch { return {}; }
  }

  _exportSelectedLevels() {
    const selected = this.exportChecks.filter(({ checkbox }) => checkbox.checked);
    if (!selected.length) {
      this._message('Choose at least one level to export.', true);
      return;
    }

    const exportedLevels = {};
    for (const { index } of selected) {
      const source = index === this.currentIndex ? this.workingLevel : this.levels[index];
      exportedLevels[index] = clone(source);
    }

    this.importArea.value = JSON.stringify(exportedLevels, null, 2);
    this.importArea.focus();
    this.importArea.select();
    navigator.clipboard?.writeText(this.importArea.value).catch(() => {});
    this.exportPicker.style.display = 'none';
    const names = selected.map(({ index }) => {
      const level = index === this.currentIndex ? this.workingLevel : this.levels[index];
      return `${index + 1}. ${level?.name || `Level ${index + 1}`}`;
    }).join(', ');
    this._message(`${selected.length} selected layout(s) exported and copied: ${names}.`);
  }

  _playtest() {
    this._save();
    this.hide();
    this.onPlaytest?.(clone(this.workingLevel));
  }

  _export() {
    this.importArea.value = JSON.stringify(this.workingLevel, null, 2);
    this.importArea.focus();
    this.importArea.select();
    navigator.clipboard?.writeText(this.importArea.value).catch(() => {});
    this._message('JSON exported to the text box and clipboard.');
  }

  _import() {
    try {
      const parsed = JSON.parse(this.importArea.value);
      this.workingLevel = normalizeLevel(parsed);
      this.selected = null;
      this._refreshProperties();
      this._resizeCanvas();
      this._message('JSON imported. Save the draft when ready.');
      this.render();
    } catch {
      this._message('Import failed: paste a valid level JSON object.', true);
    }
  }

  _message(text, error = false) {
    this.status.textContent = text;
    this.status.style.color = error ? '#ff9c9c' : '#b9d6c2';
  }

  _setTool(tool) {
    this.tool = tool;
    for (const [id, button] of this.toolButtons) button.style.background = id === tool ? '#d08a3d' : '#385464';
    this.canvas.style.cursor = tool === 'erase' ? 'not-allowed' : tool === 'select' ? 'grab' : 'crosshair';
  }

  _resizeCanvas() {
    const width = Math.max(GRID_SIZE * 12, Math.ceil(this.workingLevel.width / GRID_SIZE) * GRID_SIZE);
    this.workingLevel.width = width;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = width * this.dpr;
    this.canvas.height = WORLD_HEIGHT * this.dpr;
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${WORLD_HEIGHT}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  _worldPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (this.canvas.width / (rect.width * this.dpr)),
      y: (event.clientY - rect.top) * (this.canvas.height / (rect.height * this.dpr)),
    };
  }

  _objects() {
    const items = [];
    const add = (kind, object, index) => items.push({ kind, object, index });
    this.workingLevel.platforms.forEach((object, index) => add('platform', object, index));
    this.workingLevel.stoves.forEach((object, index) => add(object.type === 2 ? 'stove2' : 'stove1', object, index));
    this.workingLevel.plates.forEach((object, index) => add('plate', object, index));
    this.workingLevel.butters.forEach((object, index) => add('butter', object, index));
    this.workingLevel.wardrobes.forEach((object, index) => add('wardrobe', object, index));
    this.workingLevel.gellos.forEach((object, index) => add('gello', object, index));
    this.workingLevel.drawers.forEach((object, index) => add('drawer', object, index));
    this.workingLevel.forks.forEach((object, index) => add('fork', object, index));
    (this.workingLevel.barriers || []).forEach((object, index) => add('barrier', object, index));
    (this.workingLevel.buttons || []).forEach((object, index) => add('button', object, index));
    this.workingLevel.breadcutters.forEach((object, index) => add('breadcutter', object, index));
    return items;
  }

  _hitTest(point) {
    const goal = this.workingLevel.goal;
    if (point.x >= goal.x && point.x <= goal.x + goal.w && point.y >= goal.y && point.y <= goal.y + goal.h) return { kind: 'goal', object: goal, index: -1 };
    if (Math.hypot(point.x - this.workingLevel.start.x, point.y - this.workingLevel.start.y) < 34) return { kind: 'start', object: this.workingLevel.start, index: -1 };
    const items = this._objects();
    for (let index = items.length - 1; index >= 0; index--) {
      const item = items[index]; const object = item.object;
      const bounds = item.kind === 'fork' ? forkBounds(object) : object;
      if (point.x >= bounds.x && point.x <= bounds.x + bounds.w
        && point.y >= bounds.y && point.y <= bounds.y + bounds.h) return item;
    }
    return null;
  }

  _pointerDown(event) {
    event.preventDefault();
    const point = this._worldPoint(event);
    if (this.tool === 'select' || this.tool === 'erase') {
      const hit = this._hitTest(point);
      this.selected = hit;
      if (this.tool === 'erase' && hit) {
        this._remove(hit);
        this.selected = null;
      } else if (hit) {
        this.drag = { pointerId: event.pointerId, start: point, originalX: hit.object.x, originalY: hit.object.y };
        this.canvas.setPointerCapture?.(event.pointerId);
      }
      this._refreshProperties(); this.render();
      return;
    }
    if (this.tool === 'start' || this.tool === 'goal') {
      this._placePoint(point);
      this.render();
      return;
    }
    this.placement = { pointerId: event.pointerId, start: { x: snap(point.x), y: snap(point.y) }, current: point };
    this.canvas.setPointerCapture?.(event.pointerId);
    this.render();
  }

  _pointerMove(event) {
    const point = this._worldPoint(event);
    if (this.drag) {
      const dx = snap(point.x - this.drag.start.x);
      const dy = snap(point.y - this.drag.start.y);
      this.drag.item = this.selected;
      this._moveObject(this.selected, this.drag.originalX + dx, this.drag.originalY + dy);
      this._refreshProperties(); this.render();
    } else if (this.placement) {
      this.placement.current = point;
      this.render();
    }
  }

  _pointerUp(event) {
    if (this.drag) { this.drag = null; this._message('Object moved.'); }
    if (this.placement) {
      this._placeObject(this.placement.start, this.placement.current);
      this.placement = null;
      this._refreshProperties(); this._resizeCanvas(); this.render();
    }
  }

  _placePoint(point) {
    if (this.tool === 'start') {
      this.workingLevel.start = { x: snap(point.x) + GRID_SIZE / 2, y: snap(point.y) + GRID_SIZE - 20 };
      this.selected = { kind: 'start', object: this.workingLevel.start, index: -1 };
    } else {
      // Goals are authored above a landing surface: their bottom edge, not
      // their top edge, must meet the platform/grid line. Prefer a nearby
      // surface so clicking either the surface or the cell above it works.
      const landingY = this._goalLandingY(point);
      this.workingLevel.goal = {
        x: snap(point.x),
        y: Math.max(0, landingY - GOAL_DEFAULT_HEIGHT),
        w: GOAL_DEFAULT_WIDTH,
        h: GOAL_DEFAULT_HEIGHT,
      };
      this.selected = { kind: 'goal', object: this.workingLevel.goal, index: -1 };
    }
    this._message(`${this.tool === 'start' ? 'Start' : 'Goal'} placed.`);
    this._resizeCanvas(); this._refreshProperties();
  }

  _placeObject(start, end) {
    const object = this._buildObject(start, end);
    if (!object) {
      if (this.tool === 'button') this._message('Buttons go on a wall: click the cell next to a wardrobe or barrier.');
      return;
    }
    const collection = this._collectionFor(this.tool);
    collection.push(object);
    this.selected = { kind: this.tool === 'honey' ? 'wardrobe' : this.tool, object, index: collection.length - 1 };
    this.workingLevel.width = Math.max(this.workingLevel.width, object.x + object.w + GRID_SIZE);
    this._message(`${TOOL_DEFS.find(([id]) => id === this.tool)?.[1] || 'Object'} placed.`);
  }

  _collectionFor(tool) {
    const level = this.workingLevel;
    return tool === 'platform' ? level.platforms
      : tool === 'stove1' || tool === 'stove2' ? level.stoves
        : tool === 'plate' ? level.plates
          : tool === 'butter' ? level.butters
            : tool === 'wardrobe' || tool === 'honey' ? level.wardrobes
              : tool === 'gello' ? level.gellos
                : tool === 'fork' ? level.forks
                  : tool === 'button' ? (level.buttons ||= [])
                  : tool === 'barrier' ? (level.barriers ||= [])
                  : tool === 'breadcutter' ? level.breadcutters
                    : tool === 'drawer' ? level.drawers : null;
  }

  // The object a drag from start (snapped) to end would place with the
  // current tool, without placing it.
  _buildObject(start, end) {
    const x = Math.min(start.x, snap(end.x));
    const y = snap(start.y);
    const w = Math.max(GRID_SIZE, Math.abs(snap(end.x) - start.x) + GRID_SIZE);
    const h = GRID_SIZE;
    let object;
    if (this.tool === 'platform') object = { x, y, w, h };
    if (this.tool === 'stove1' || this.tool === 'stove2') object = { type: this.tool === 'stove2' ? 2 : 1, x, y, w, h };
    if (this.tool === 'plate') object = { x, y, w: Math.max(GRID_SIZE * 2, w), h, isPlate: true, state: 'IDLE', timer: 0, broken: false };
    if (this.tool === 'butter') object = { x, y, w: Math.max(GRID_SIZE * 3, w), h, isButter: true };
    if (this.tool === 'wardrobe') object = makeWardrobeFromDrag(start, end);
    // Honey walls share wardrobe sizing; jelly trampolines choose vertical
    // wall or horizontal block according to the dominant editor drag axis.
    if (this.tool === 'honey') object = { ...makeWardrobeFromDrag(start, end), isHoney: true };
    if (this.tool === 'gello') object = makeGelloFromDrag(start, end);
    if (this.tool === 'drawer') object = makeDrawerFromDrag(start, end);
    if (this.tool === 'fork') object = makeForkFromDrag(start, end);
    if (this.tool === 'button') object = makeButtonAtWall(this.workingLevel, start);
    if (this.tool === 'barrier') object = makeBarrierFromDrag(start, end);
    if (this.tool === 'breadcutter') {
      object = {
        x: start.x + (GRID_SIZE - BREADCUTTER_SIZE) / 2,
        y: start.y + (GRID_SIZE - BREADCUTTER_SIZE) / 2,
        w: BREADCUTTER_SIZE,
        h: BREADCUTTER_SIZE,
        rotation: 0,
        spinSpeed: 7,
        isBreadcutter: true,
      };
    }
    return object || null;
  }

  _goalLandingY(point) {
    const nearbySurfaces = this._objects()
      .map(({ object }) => object)
      .filter((object) => {
        const insideSurface = point.y >= object.y && point.y <= object.y + object.h;
        const aboveSurface = object.y >= point.y - GRID_SIZE * 0.25
          && object.y <= point.y + GRID_SIZE * 1.25;
        const left = object.isFork ? object.x - object.w / 2 : object.x;
        return !object.isFork && point.x >= left && point.x <= left + object.w
          && (insideSurface || aboveSurface);
      })
      .sort((a, b) => Math.abs(a.y - point.y) - Math.abs(b.y - point.y));
    if (nearbySurfaces[0]) return nearbySurfaces[0].y;
    return Math.floor(Math.max(0, point.y) / GRID_SIZE + 1) * GRID_SIZE;
  }

  _moveObject(selection, x, y) {
    if (!selection) return;
    const object = selection.object;
    if (selection.kind === 'start') {
      object.x = Math.max(GRID_SIZE / 2, snap(x - GRID_SIZE / 2) + GRID_SIZE / 2);
      object.y = Math.max(20, snap(y - (GRID_SIZE - 20)) + GRID_SIZE - 20);
      return;
    }
    if (selection.kind === 'fork') {
      object.x = Math.max(GRID_SIZE / 2, snap(x));
      object.y = Math.max(GRID_SIZE / 2, snap(y));
      object.baseX = object.x;
      object.baseY = object.y;
      return;
    }
    object.x = Math.max(0, snap(x));
    object.y = selection.kind === 'goal'
      ? Math.max(0, snap(y + object.h) - object.h)
      : Math.max(0, snap(y));
    if (selection.kind === 'drawer') {
      object.baseX = object.x; object.baseY = object.y;
      object.trackX = object.x + object.w / 2;
      object.trackY = object.y + object.h / 2 + 8;
    } else if (selection.kind === 'wardrobe') {
      object.baseY = object.y + object.h;
    }
    this.workingLevel.width = Math.max(this.workingLevel.width, object.x + (object.w || 0) + GRID_SIZE);
  }

  _remove(selection) {
    if (selection.kind === 'start') this.workingLevel.start = { x: 180, y: 520 };
    else if (selection.kind === 'goal') this.workingLevel.goal = { x: 1560, y: 460, w: GOAL_DEFAULT_WIDTH, h: GOAL_DEFAULT_HEIGHT };
    else {
      const collection = selection.kind === 'platform' ? this.workingLevel.platforms
        : selection.kind === 'stove1' || selection.kind === 'stove2' ? this.workingLevel.stoves
          : selection.kind === 'plate' ? this.workingLevel.plates
            : selection.kind === 'butter' ? this.workingLevel.butters
              : selection.kind === 'wardrobe' ? this.workingLevel.wardrobes
                : selection.kind === 'gello' ? this.workingLevel.gellos
                  : selection.kind === 'fork' ? this.workingLevel.forks
                  : selection.kind === 'button' ? this.workingLevel.buttons
                  : selection.kind === 'barrier' ? this.workingLevel.barriers
                  : selection.kind === 'breadcutter' ? this.workingLevel.breadcutters : this.workingLevel.drawers;
      collection.splice(selection.index, 1);
    }
    this._message('Object erased.');
  }

  _propertyInput(label, value, onChange, type = 'number') {
    const row = document.createElement('label');
    row.style.cssText = 'display:grid; grid-template-columns:86px 1fr; gap:6px; align-items:center; margin:6px 0; font-size:12px; color:#c9d6dc;';
    row.appendChild(document.createTextNode(label));
    const input = document.createElement('input');
    input.type = type; input.value = String(value ?? '');
    input.style.cssText = 'width:100%; box-sizing:border-box; padding:6px; border:1px solid #7890a0; border-radius:4px; background:#10202b; color:#fff;';
    input.oninput = () => onChange(input.value);
    row.appendChild(input); this.propertyPanel.appendChild(row);
  }

  _refreshProperties() {
    if (!this.propertyPanel) return;
    this.propertyPanel.replaceChildren();
    this._propertyInput('Name', this.workingLevel.name, (value) => { this.workingLevel.name = value.slice(0, 40); });
    this._propertyInput('Width', this.workingLevel.width, (value) => { this.workingLevel.width = Math.max(GRID_SIZE * 12, snap(finite(value, this.workingLevel.width))); this._resizeCanvas(); this.render(); });
    this._propertyInput('Target sec', this.workingLevel.targetTime, (value) => { this.workingLevel.targetTime = Math.max(1, finite(value, 10)); });
    const skyCutterRow = document.createElement('label');
    skyCutterRow.title = 'Enable the recurring overhead cutter on this level.';
    skyCutterRow.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:8px; margin:10px 0; font-size:12px; color:#c9d6dc; cursor:pointer;';
    skyCutterRow.appendChild(document.createTextNode('Recurring sky cutter'));
    const skyCutterToggle = document.createElement('input');
    skyCutterToggle.type = 'checkbox';
    skyCutterToggle.checked = this.workingLevel.skyCutterEnabled === true;
    skyCutterToggle.style.cssText = 'width:18px; height:18px; accent-color:#d08a3d; cursor:pointer;';
    skyCutterToggle.onchange = () => { this.workingLevel.skyCutterEnabled = skyCutterToggle.checked; };
    skyCutterRow.appendChild(skyCutterToggle);
    this.propertyPanel.appendChild(skyCutterRow);
    const selectedTitle = document.createElement('h3');
    selectedTitle.textContent = this.selected ? `Selected: ${this.selected.kind}` : 'Selected object';
    selectedTitle.style.cssText = 'font-size:14px; color:#ffd27a; margin:18px 0 8px;';
    this.propertyPanel.appendChild(selectedTitle);
    if (!this.selected) return;
    const object = this.selected.object;
    this._propertyInput('X', object.x, (value) => { this._moveObject(this.selected, finite(value, object.x), object.y); this._refreshProperties(); this.render(); });
    this._propertyInput('Y', object.y, (value) => { this._moveObject(this.selected, object.x, finite(value, object.y)); this._refreshProperties(); this.render(); });
    if (this.selected.kind === 'start') return;
    if (this.selected.kind === 'button' || this.selected.kind === 'barrier') {
      // A barrier opens once every button with its group number is pressed.
      this._propertyInput('Group', object.group, (value) => { object.group = groupOf({ group: value }); this.render(); });
      if (this.selected.kind === 'barrier') {
        const reshape = (next) => {
          delete object.horizontal;
          Object.assign(object, next);
          this._resizeCanvas(); this._refreshProperties(); this.render();
        };
        this._propertyInput('Length', object.horizontal ? object.w : object.h, (value) => {
          reshape(makeBarrier(object.x, object.y, object.group, finite(value, 180), !!object.horizontal));
        });
        this._propertyInput('Orientation', object.horizontal ? 'horizontal' : 'vertical', (value) => {
          if (value !== 'horizontal' && value !== 'vertical') return;
          reshape(makeBarrier(object.x, object.y, object.group, object.horizontal ? object.w : object.h, value === 'horizontal'));
        }, 'text');
      }
      if (this.selected.kind === 'button') {
        this._propertyInput('Side', object.side, (value) => {
          if (BUTTON_SIDES.includes(value)) { object.side = value; this.render(); }
        }, 'text');
      }
      return;
    }
    if (this.selected.kind !== 'fork' && this.selected.kind !== 'wardrobe' && this.selected.kind !== 'breadcutter'
      && (this.selected.kind === 'goal' || object.w !== undefined)) this._propertyInput('Width', object.w, (value) => { object.w = Math.max(GRID_SIZE, snap(finite(value, object.w))); this._resizeCanvas(); this.render(); });
    if (this.selected.kind !== 'fork' && this.selected.kind !== 'wardrobe' && this.selected.kind !== 'breadcutter'
      && (this.selected.kind === 'goal' || object.h !== undefined)) this._propertyInput('Height', object.h, (value) => { object.h = Math.max(GRID_SIZE, snap(finite(value, object.h))); this.render(); });
    if (this.selected.kind === 'stove1' || this.selected.kind === 'stove2') {
      this._propertyInput('Type', object.type, (value) => { object.type = Number(value) === 2 ? 2 : 1; this.render(); }, 'number');
    }
    if (this.selected.kind === 'wardrobe') {
      this._propertyInput('Height', object.h, (value) => {
        object.h = Math.max(
          WARDROBE_PANEL_HEIGHT,
          snap(finite(value, object.h)),
        );
        object.pieces = Math.max(1, Math.round(object.h / WARDROBE_PANEL_HEIGHT));
        object.y = Math.max(0, object.baseY - object.h);
        this._resizeCanvas();
        this.render();
      });
    }
    if (this.selected.kind === 'drawer') {
      this._propertyInput('Travel', object.travel, (value) => {
        object.travel = Math.max(GRID_SIZE, snap(finite(value, object.travel)));
        object.sliderLength = object.travel;
        this.render();
      });
    }
    if (this.selected.kind === 'fork') {
      this._propertyInput('Travel', object.travel, (value) => {
        object.travel = Math.max(GRID_SIZE, snap(finite(value, object.travel)));
        this.render();
      });
    }
    if (this.selected.kind === 'breadcutter') {
      this._propertyInput('Spin speed', object.spinSpeed, (value) => {
        object.spinSpeed = finite(value, object.spinSpeed);
        this.render();
      });
    }
  }

  _keydown(event) {
    if (this.overlay.style.display === 'none') return;
    if (event.key === 'Escape') { event.preventDefault(); this.close(); return; }
    if (event.key === 'Delete' && this.selected) { this._remove(this.selected); this.selected = null; this._refreshProperties(); this.render(); return; }
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
    const shortcuts = { 'v': 'select', 'e': 'erase', 'p': 'platform', '1': 'stove1', '2': 'stove2', 'f': 'plate', 'k': 'fork', 'b': 'butter', 'w': 'wardrobe', 'y': 'honey', 'j': 'gello', 'h': 'drawer', 'c': 'breadcutter', 't': 'button', 'x': 'barrier', 's': 'start', 'g': 'goal' };
    if (shortcuts[event.key.toLowerCase()]) { event.preventDefault(); this._setTool(shortcuts[event.key.toLowerCase()]); }
  }

  render() {
    if (!this.ctx || !this.workingLevel) return;
    this._resizeCanvas();
    const ctx = this.ctx; const width = this.workingLevel.width;
    ctx.clearRect(0, 0, width, WORLD_HEIGHT);
    ctx.fillStyle = '#cfe2e6'; ctx.fillRect(0, 0, width, WORLD_HEIGHT);
    ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(0, 0, width, 90);
    ctx.strokeStyle = 'rgba(43,75,88,.18)'; ctx.lineWidth = 1;
    for (let x = 0; x <= width; x += GRID_SIZE) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_HEIGHT); ctx.stroke(); }
    for (let y = 0; y <= WORLD_HEIGHT; y += GRID_SIZE) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
    ctx.fillStyle = 'rgba(24,58,72,.55)'; ctx.font = '12px system-ui';
    for (let x = 0; x < width; x += GRID_SIZE * 5) ctx.fillText(`${x}`, x + 4, 15);
    const drawRect = (object, color, label) => {
      ctx.fillStyle = color;
      ctx.fillRect(object.x, object.y, object.w, object.h);
      ctx.strokeStyle = 'rgba(18,34,42,.82)';
      ctx.lineWidth = 2;
      ctx.strokeRect(object.x + 1, object.y + 1, Math.max(0, object.w - 2), Math.max(0, object.h - 2));
      if (label) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(object.x, object.y, object.w, object.h);
        ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,.92)';
        ctx.font = 'bold 11px system-ui';
        ctx.textAlign = 'left';
        ctx.fillText(label, object.x + 5, object.y + 16);
        ctx.restore();
      }
    };
    const drawMovementGuide = (object, kind) => {
      const isFork = kind === 'fork';
      const startX = finite(object.baseX, object.x);
      const startY = finite(object.baseY, object.y);
      const travel = Math.max(0, finite(object.travel, 0));
      const direction = finite(object.travelDirection, 1) < 0 ? -1 : 1;
      const dx = object.axis === 'H' ? travel * direction : 0;
      const dy = object.axis === 'V' ? travel * direction : 0;
      const boundsAt = (x, y) => isFork
        ? forkBounds({ ...object, x, y })
        : { x, y, w: object.w, h: object.h };
      const startBounds = boundsAt(startX, startY);
      const stopBounds = boundsAt(startX + dx, startY + dy);
      const center = (bounds) => ({ x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 });
      const startCenter = center(startBounds);
      const stopCenter = center(stopBounds);

      ctx.save();
      ctx.strokeStyle = 'rgba(24,65,78,.72)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(startCenter.x, startCenter.y);
      ctx.lineTo(stopCenter.x, stopCenter.y);
      ctx.stroke();
      const drawEndpoint = (bounds, label, color) => {
        const point = center(bounds);
        ctx.fillStyle = `${color}24`;
        ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(bounds.x + 1, bounds.y + 1, Math.max(0, bounds.w - 2), Math.max(0, bounds.h - 2));
        ctx.setLineDash([]);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = 'bold 10px system-ui';
        ctx.textAlign = 'center';
        const labelWidth = ctx.measureText(label).width + 10;
        const labelY = Math.max(2, bounds.y - 18);
        ctx.fillStyle = 'rgba(14,23,30,.9)';
        ctx.fillRect(point.x - labelWidth / 2, labelY, labelWidth, 15);
        ctx.fillStyle = color;
        ctx.fillText(label, point.x, labelY + 11);
      };
      drawEndpoint(startBounds, 'START', '#28a77a');
      drawEndpoint(stopBounds, 'STOP', '#e36c57');
      ctx.restore();
    };

    this.workingLevel.platforms.forEach((item) => drawRect(item, '#98653e', 'PLAT'));
    this.workingLevel.stoves.forEach((item) => drawRect(item, item.type === 2 ? '#c84f3e' : '#718b9a', item.type === 2 ? 'HOT' : 'STOVE'));
    this.workingLevel.plates.forEach((item) => drawRect(item, '#b7c4c7', 'PLATE'));
    this.workingLevel.butters.forEach((item) => drawRect(item, '#d8ad35', 'BUTTER'));
    this.workingLevel.wardrobes.forEach((item) => drawRect(item, item.isHoney ? '#d99a22' : '#b76d2f', item.isHoney ? 'HONEY' : 'WARD.'));
    this.workingLevel.gellos.forEach((item) => drawRect(item, '#d64a93', item.orientation === 'vertical' ? 'JELLY V' : 'JELLY H'));
    this.workingLevel.drawers.forEach((item) => drawRect(item, '#687c91', `DRAW ${item.axis}`));
    this.workingLevel.forks.forEach((item) => drawRect(forkBounds(item), '#71818f', `${item.isKnife ? 'KNIFE' : 'FORK'} ${item.axis}`));
    (this.workingLevel.barriers || []).forEach((item) => drawRect(item, '#e0301c', `GATE ${item.group}`));
    (this.workingLevel.buttons || []).forEach((item) => drawRect(buttonRect(item), '#ff5a3c', `B${item.group}`));
    this.workingLevel.breadcutters.forEach((item) => drawRect(item, '#aab2b8', 'SAW'));
    // Draw these guides over the color boxes so both travel limits stay
    // readable even when an endpoint overlaps another level object.
    this.workingLevel.drawers.forEach((item) => drawMovementGuide(item, 'drawer'));
    this.workingLevel.forks.forEach((item) => drawMovementGuide(item, 'fork'));
    const goal = this.workingLevel.goal;
    drawRect(goal, 'rgba(190,48,60,.85)', 'GOAL');
    drawRect({ x: this.workingLevel.start.x - 17, y: this.workingLevel.start.y - 17, w: 34, h: 34 }, '#237c58', 'S');
    if (this.placement) {
      const start = this.placement.start; const end = this.placement.current;
      ctx.save(); ctx.strokeStyle = '#ffb84d'; ctx.setLineDash([6, 4]); ctx.lineWidth = 3;
      if (this.tool === 'gello') {
        const preview = makeGelloFromDrag(start, end);
        ctx.strokeRect(preview.x, preview.y, preview.w, preview.h);
        ctx.fillStyle = '#ffb84d'; ctx.font = '12px system-ui';
        ctx.fillText(`jelly ${preview.orientation}`, preview.x + 4, preview.y - 6);
      } else if (this.tool === 'wardrobe' || this.tool === 'honey') {
        const preview = makeWardrobeFromDrag(start, end);
        ctx.strokeRect(preview.x, preview.y, preview.w, preview.h);
        ctx.fillStyle = '#ffb84d'; ctx.font = '12px system-ui';
        ctx.fillText(this.tool === 'honey' ? 'honey' : 'wardrobe', preview.x + 4, preview.y - 6);
      } else if (this.tool === 'breadcutter') {
        const preview = {
          x: start.x + (GRID_SIZE - BREADCUTTER_SIZE) / 2,
          y: start.y + (GRID_SIZE - BREADCUTTER_SIZE) / 2,
          w: BREADCUTTER_SIZE,
          h: BREADCUTTER_SIZE,
        };
        ctx.strokeRect(preview.x, preview.y, preview.w, preview.h);
        ctx.fillStyle = '#ffb84d'; ctx.font = '12px system-ui';
        ctx.fillText('saw', preview.x + 4, preview.y - 6);
      } else if (this.tool === 'fork') {
        const preview = makeForkFromDrag(start, end);
        drawMovementGuide(preview, 'fork');
        const bounds = forkBounds(preview);
        ctx.strokeRect(bounds.x, bounds.y, bounds.w, bounds.h);
      } else if (this.tool === 'button' || this.tool === 'barrier') {
        const wallButton = this.tool === 'button' ? makeButtonAtWall(this.workingLevel, start) : null;
        const preview = this.tool === 'barrier' ? makeBarrierFromDrag(start, end)
          : wallButton ? buttonRect(wallButton) : null;
        if (preview) ctx.strokeRect(preview.x, preview.y, preview.w, preview.h);
      } else if (this.tool === 'drawer') {
        const preview = makeDrawerFromDrag(start, end);
        drawMovementGuide(preview, 'drawer');
        ctx.strokeRect(preview.x, preview.y, preview.w, preview.h);
      } else {
        const x = Math.min(start.x, snap(end.x)); const y = start.y; const w = Math.max(GRID_SIZE, Math.abs(snap(end.x) - start.x) + GRID_SIZE);
        ctx.strokeRect(x, y, w, GRID_SIZE);
      }
      ctx.restore();
    }
    if (this.selected) {
      const object = this.selected.object;
      if (this.selected.kind === 'start') {
        ctx.strokeStyle = '#ff9e3d'; ctx.lineWidth = 3; ctx.strokeRect(object.x - 22, object.y - 22, 44, 44);
      } else {
        ctx.strokeStyle = '#ff9e3d'; ctx.lineWidth = 3; ctx.setLineDash([7, 4]);
        const bounds = this.selected.kind === 'fork' ? forkBounds(object) : object;
        ctx.strokeRect(bounds.x - 3, bounds.y - 3, bounds.w + 6, bounds.h + 6);
        ctx.setLineDash([]);
      }
    }
  }
}
