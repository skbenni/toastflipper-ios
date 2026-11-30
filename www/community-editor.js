import { LevelEditor, normalizeLevel, forkBounds } from './level-editor.js';
import { COMMUNITY_LIMITS, packedLevelSize } from './community-rules.js';
import { packLevel } from './level-code.js';
import { t as translateText } from './i18n.js';

// The player-facing level builder (Multiplayer → Level Builder). It reuses the
// developer editor's placement and hit testing, but swaps its UI for a simple
// palette, draws the level with the game's own art (drawLevel, from
// Game.drawLevelPreview) and adds the community limits: a size cap on the
// packed level (no object or real length cap), fixed object sizes, no free
// coordinates, no level-wide hazards (sky cutter, saw rooms) and no JSON.
// Every change is saved through onSave right away.

const GRID = COMMUNITY_LIMITS.grid;
const WORLD_HEIGHT = COMMUNITY_LIMITS.height;
const UNDO_LIMIT = 100;
// The start toaster as the game draws it: the goal art, floating at mid
// height over start.x (see _placeStartLauncher in game.js). Only its x can be
// chosen, and not closer to the left edge than minStartX.
const LAUNCHER_SIZE = 125;
const LAUNCHER_Y = COMMUNITY_LIMITS.launcherY;
const MIN_START_X = COMMUNITY_LIMITS.minStartX;
const START_Y = 460;
// Sizes the art is made for: butter is always three tiles, a plate two
// (its art scales with its width), shelves and stoves at least two.
const BUTTER_W = GRID * 3;
const PLATE_W = GRID * 2;
const MIN_SHELF_W = GRID * 2;
const MIN_STOVE_W = GRID * 2;
const launcherImage = new Image();
launcherImage.src = 'assets/obstacles/toaster_sprite.png';

// [tool, label, hint, icon]; icon = [image, frames in the sheet]
const TOOLS = [
  ['select', 'Move', 'Drag objects to move them. Arrow keys nudge the selected one. Right-click anything to delete it.', null],
  ['erase', 'Erase', 'Click objects to remove them.', null],
  ['platform', 'Shelf', 'Click for a 2-tile shelf, or drag sideways to make it longer.', ['assets/obstacles/shelf_sprite.png', 1]],
  ['stove1', 'Stove', 'Hot and cold every 2 seconds, starts hot. Click for 2 tiles or drag sideways for more.', ['assets/obstacles/stoveon.png', 1]],
  ['stove2', 'Cold stove', 'Like the stove, but starts cold: hot when the other one is cold.', ['assets/obstacles/stoveoff.png', 1]],
  ['plate', 'Plate', 'Always 2 tiles. Cracks and breaks shortly after the toast lands on it.', ['assets/obstacles/platesheet.png', 5]],
  ['butter', 'Butter', 'Always 3 tiles. Slippery: the toast keeps sliding.', ['assets/obstacles/butter_sprite.png', 1]],
  ['wardrobe', 'Wardrobe', 'A solid wall. Click for one tile, drag up to make it taller.', ['assets/obstacles/wardrobe.png', 1]],
  ['honey', 'Honey wall', 'The toast sticks to it, then slowly slides down. Drag up to make it taller.', ['assets/obstacles/honey_wall.png', 1]],
  ['gello', 'Jelly', 'Bouncy. Drag sideways for a block, or up for a wall.', ['assets/obstacles/gello_block.png', 1]],
  ['drawer', 'Drawer', 'A moving platform. Drag the way it should slide; the faded copy shows where it stops.', ['assets/obstacles/drawer/drawer_sprite.png', 1]],
  ['fork', 'Fork', 'Stabs along its path. Drag the way it should move.', ['assets/obstacles/fork.png', 1]],
  ['breadcutter', 'Saw', 'A spinning blade. Click to place it.', ['assets/obstacles/breadcutter.png', 1]],
  ['start', 'Start', 'The toaster that fires the toast. It floats mid-screen; click to move it sideways (not into the shaded area).', ['assets/player/toastsprite.png', 16]],
  ['goal', 'Goal', 'The goal toaster. Click on a shelf to put it there.', ['assets/obstacles/toaster_sprite.png', 1]],
];
// Palette sections, in order.
const TOOL_GROUPS = [
  ['Edit', ['select', 'erase']],
  ['Ground', ['platform', 'stove1', 'stove2', 'plate', 'butter', 'gello', 'drawer']],
  ['Walls', ['wardrobe', 'honey']],
  ['Hazards', ['fork', 'breadcutter']],
  ['Toasters', ['start', 'goal']],
];
const BUILD_TOOLS = new Set(['platform', 'stove1', 'stove2', 'plate', 'butter', 'wardrobe', 'honey', 'gello', 'drawer', 'fork', 'breadcutter']);
const KIND_NAMES = {
  platform: 'Shelf', stove1: 'Stove', stove2: 'Stove (cold first)', plate: 'Plate', butter: 'Butter',
  wardrobe: 'Wall', gello: 'Jelly', drawer: 'Drawer', fork: 'Fork', breadcutter: 'Saw', start: 'Start', goal: 'Goal',
};

const SHORTCUTS = {
  v: 'select', e: 'erase', p: 'platform', 1: 'stove1', 2: 'stove2', f: 'plate', b: 'butter',
  w: 'wardrobe', y: 'honey', j: 'gello', h: 'drawer', k: 'fork', c: 'breadcutter', s: 'start', g: 'goal',
};
const SHORTCUT_OF = Object.fromEntries(Object.entries(SHORTCUTS).map(([key, tool]) => [tool, key.toUpperCase()]));

const COLORS = {
  bar: '#4a2c17',
  barBorder: '#8e5b34',
  panel: '#5c3a21',
  cream: '#fff4d6',
  accent: '#c8843c',
  accentBorder: '#ffcf7a',
  select: '#ffb43d',
  bad: '#ff5a4a',
};

// Hover and press states can't be inline styles, so the builder's chrome
// shares one small stylesheet.
const STYLE_ID = 'tf-builder-style';
const STYLESHEET = `
.tfb-btn { height:38px; padding:0 13px; border:2px solid ${COLORS.barBorder}; border-radius:10px;
  background:linear-gradient(#6b4528, ${COLORS.panel}); color:#fff; font:16px 'Lonos',system-ui,sans-serif;
  cursor:pointer; text-shadow:1px 1px 0 #000; box-shadow:inset 0 1px 0 rgba(255,236,200,.22), 0 2px 0 rgba(0,0,0,.35);
  transition:filter .12s, transform .06s; }
.tfb-btn:hover:not(:disabled) { filter:brightness(1.15); }
.tfb-btn:active:not(:disabled) { transform:translateY(1px); box-shadow:inset 0 1px 0 rgba(255,236,200,.15); }
.tfb-btn:disabled { opacity:.45; cursor:default; }
.tfb-btn.tfb-on, .tfb-btn.tfb-primary { background:linear-gradient(#dc9a4f, ${COLORS.accent}); border-color:${COLORS.accentBorder}; }
.tfb-group { grid-column:1 / -1; margin:4px 2px 0; padding-bottom:3px; border-bottom:1px solid rgba(255,207,122,.22);
  font-size:12px; letter-spacing:.08em; text-transform:uppercase; color:#e8c79a; opacity:.8; }
.tfb-group:first-child { margin-top:0; }
.tfb-tool { position:relative; display:flex; flex-direction:column; align-items:center; gap:2px; padding:5px 2px 4px; white-space:nowrap;
  border:2px solid ${COLORS.barBorder}; border-radius:10px; background:linear-gradient(#66432a, ${COLORS.panel});
  color:${COLORS.cream}; font:12px/1.1 'Lonos',system-ui,sans-serif; cursor:pointer;
  box-shadow:inset 0 1px 0 rgba(255,236,200,.15), 0 2px 0 rgba(0,0,0,.3); transition:transform .08s, filter .12s; }
.tfb-tool:hover { filter:brightness(1.15); transform:translateY(-1px); }
.tfb-tool.tfb-on { background:linear-gradient(#dc9a4f, ${COLORS.accent}); border-color:${COLORS.accentBorder};
  box-shadow:0 0 0 2px rgba(255,207,122,.35), 0 0 12px rgba(255,180,61,.45); color:#fff; text-shadow:1px 1px 0 rgba(0,0,0,.6); }
.tfb-tool-art { width:32px; height:32px; background-repeat:no-repeat; background-position:0 50%;
  filter:drop-shadow(0 2px 1px rgba(0,0,0,.35)); }
.tfb-key { position:absolute; top:3px; right:5px; min-width:13px; padding:0 2px; border-radius:4px;
  background:rgba(0,0,0,.25); font:10px/14px system-ui,sans-serif; text-align:center; opacity:.75; }
.tfb-stage { scrollbar-color:${COLORS.accent} #1c120a; }
.tfb-stage::-webkit-scrollbar { height:12px; }
.tfb-stage::-webkit-scrollbar-track { background:#1c120a; }
.tfb-stage::-webkit-scrollbar-thumb { background:${COLORS.accent}; border:3px solid #1c120a; border-radius:8px; }
.tfb-stage::-webkit-scrollbar-thumb:hover { background:#dc9a4f; }
.tfb-palette::-webkit-scrollbar { width:8px; }
.tfb-palette::-webkit-scrollbar-thumb { background:${COLORS.barBorder}; border-radius:6px; }
`;
function installStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLESHEET;
  document.head.appendChild(style);
}

const clone = (value) => JSON.parse(JSON.stringify(value));
const floorCell = (value) => Math.floor(value / GRID) * GRID;
const snap = (value) => Math.round(value / GRID) * GRID;
// The length slider always reaches this far past the current length, so a
// level can keep growing; the slider range is only the visible part.
const SLIDER_HEADROOM_CELLS = 60;
const SLIDER_MIN_MAX_CELLS = 120;
// Browsers refuse canvases wider than ~32k pixels; very long levels draw at a
// lower backing resolution instead.
const MAX_CANVAS_PIXELS = 32000;
const levelSize = (level) => packedLevelSize(packLevel(level));

// Outlines follow the art, not the hit box: an object is drawn alone onto a
// scratch canvas, its solid pixels become a mask, and an outline is that mask
// grown by a few pixels minus the mask itself. Traced once per shape and zoom.
const ART_PAD = 140; // how far (world px) the art may reach past an object's box
const ALPHA_CUTOFF = 110; // pixels fainter than this (shadows, glows) are not art
const RING_MAX = 8; // widest outline, world px
const ART_CACHE_LIMIT = 400;
const MAX_TRACE_PIXELS = 6e6;
const POSITION_FIELDS = { x: 'x', baseX: 'x', trackX: 'x', y: 'y', baseY: 'y', trackY: 'y' };
// The parts of an object that change its art, with the position made relative.
function shapeKey(kind, object) {
  const parts = [kind];
  for (const key of Object.keys(object).sort()) {
    const value = object[key];
    if (value !== null && typeof value === 'object') continue;
    const axis = POSITION_FIELDS[key];
    parts.push(`${key}:${axis && key !== axis ? value - object[axis] : axis ? '' : value}`);
  }
  return parts.join('|');
}
const clampWidth = (width) => Math.max(COMMUNITY_LIMITS.minWidth,
  Math.min(COMMUNITY_LIMITS.maxWidth, Math.ceil(width / GRID) * GRID));

export function newCommunityLevel(name = 'My Level') {
  return normalizeLevel({
    name,
    width: GRID * 45,
    start: { x: MIN_START_X, y: START_Y },
    goal: { x: 2280, y: 460, w: 100, h: 80 },
    platforms: [
      { x: 840, y: 540, w: 360, h: 60 },
      { x: 1440, y: 480, w: 240, h: 60 },
      { x: 2040, y: 540, w: 420, h: 60 },
    ],
    targetTime: 10,
  });
}

// Strips everything the community builder cannot make, so drafts, share codes
// and uploads only ever hold supported objects. (Published levels play through
// this too, so it must not change their geometry: size rules live in the editor.)
export function toCommunityLevel(level) {
  const normalized = normalizeLevel(level, 'My Level');
  normalized.breadcutterRoom = null;
  normalized.skyCutterEnabled = false;
  normalized.tutorials = [];
  normalized.goal.w = 100;
  normalized.goal.h = 80;
  normalized.start = { x: Math.max(MIN_START_X, normalized.start.x), y: START_Y };
  normalized.width = clampWidth(Math.max(normalized.width, normalized.start.x + GRID * 4));
  return normalized;
}

// Brings older drafts in line with the builder's object sizes. Returns true
// when anything changed.
function applySizeRules(level) {
  let changed = false;
  for (const butter of level.butters) {
    if (butter.w === BUTTER_W) continue;
    butter.x = Math.max(0, butter.x + snap((butter.w - BUTTER_W) / 2));
    butter.w = BUTTER_W;
    changed = true;
  }
  for (const plate of level.plates) {
    if (plate.w === PLATE_W) continue;
    plate.x = Math.max(0, plate.x + snap((plate.w - PLATE_W) / 2));
    plate.w = PLATE_W;
    changed = true;
  }
  for (const [list, minimum] of [[level.platforms, MIN_SHELF_W], [level.stoves, MIN_STOVE_W]]) {
    for (const item of list) {
      if (item.w >= minimum) continue;
      item.w = minimum;
      changed = true;
    }
  }
  return changed;
}

export class CommunityEditor extends LevelEditor {
  constructor(container, { onSave, onTest, onClose, drawLevel, assetsReady }) {
    super(container, { levels: [], onPlaytest: onTest, onClose });
    this.onSave = onSave;
    this.drawLevel = drawLevel || null;
    this.undoStack = [];
    this.redoStack = [];
    this.hover = null;
    this.showGrid = true;
    this.artCache = new Map();
    Promise.resolve(assetsReady?.()).then(() => {
      this.artCache.clear(); // shapes traced before the art loaded are empty
      this.render();
    }).catch(() => {});
  }

  // The community builder never edits the built-in levels.
  _loadSavedLevels() {}

  open(level, clearInfo = '') {
    this.workingLevel = toCommunityLevel(level);
    const resized = applySizeRules(this.workingLevel);
    this.workingLevel.width = Math.max(this.workingLevel.width, clampWidth(this._contentRight() + GRID));
    this.undoStack = [];
    this.redoStack = [];
    this.selected = null;
    this.drag = null;
    this.placement = null;
    this.hover = null;
    this.nameInput.value = this.workingLevel.name;
    this.setClearInfo(clearInfo);
    this._setTool('platform');
    this.overlay.style.display = 'flex';
    this._syncLength();
    this._refreshProperties();
    this.render();
    this.stageWrap.scrollLeft = 0;
    if (resized) {
      this._changed();
      this._message('Some objects were resized to the builder sizes (butter 3 tiles, plates 2, shelves and stoves at least 2).');
    }
  }

  setClearInfo(text) {
    this.clearChip.textContent = text || 'Not cleared yet';
    this.clearChip.style.background = text ? '#3c7a37' : '#7a4a2a';
  }

  // ------------------------------------------------------------------- UI

  _build() {
    installStyles();
    const font = "'Lonos',system-ui,sans-serif";
    this.overlay = this._div(`position:absolute; inset:0; z-index:300; display:none; flex-direction:column; background:#2b1a0e; color:${COLORS.cream}; font-family:${font}; overflow:hidden; user-select:none;`);
    this.container.appendChild(this.overlay);

    const bar = this._div(`display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:8px 12px; background:${COLORS.bar}; border-bottom:3px solid ${COLORS.barBorder}; flex:0 0 auto;`);
    this.overlay.appendChild(bar);

    const back = this._button('◀ Back');
    back.onclick = () => this.close();
    bar.appendChild(back);

    this.nameInput = document.createElement('input');
    this.nameInput.type = 'text';
    this.nameInput.maxLength = COMMUNITY_LIMITS.maxNameLength;
    this.nameInput.placeholder = 'Level name';
    this.nameInput.setAttribute('aria-label', 'Level name');
    this.nameInput.style.cssText = `height:38px; width:min(260px, 40vw); box-sizing:border-box; padding:0 10px; border:2px solid ${COLORS.accent}; border-radius:10px; background:${COLORS.cream}; color:#332014; font:18px ${font};`;
    this.nameInput.oninput = () => {
      this.workingLevel.name = this.nameInput.value.slice(0, COMMUNITY_LIMITS.maxNameLength);
      this._changed(false);
    };
    bar.appendChild(this.nameInput);

    const lengthLabel = this._div('display:flex; align-items:center; gap:6px; font-size:16px;');
    lengthLabel.title = 'Level length in tiles';
    lengthLabel.appendChild(document.createTextNode('Length'));
    this.lengthSlider = document.createElement('input');
    this.lengthSlider.type = 'range';
    this.lengthSlider.min = String(COMMUNITY_LIMITS.minWidth / GRID);
    this.lengthSlider.max = String(SLIDER_MIN_MAX_CELLS);
    this.lengthSlider.step = '5';
    this.lengthSlider.setAttribute('aria-label', 'Level length');
    this.lengthSlider.style.cssText = `width:130px; accent-color:${COLORS.accent}; cursor:pointer;`;
    this.lengthValue = this._div('min-width:28px; font-size:15px; color:#ffcf7a;');
    this.lengthSlider.oninput = () => this._setLength(Number(this.lengthSlider.value) * GRID);
    this.lengthSlider.onchange = () => {
      this._lengthDragging = false;
      this._commitUndo();
      this._syncLength();
    };
    this.lengthSlider.onpointerdown = () => {
      this._lengthDragging = true;
      this._before = JSON.stringify(this.workingLevel);
    };
    lengthLabel.append(this.lengthSlider, this.lengthValue);
    bar.appendChild(lengthLabel);

    this.undoButton = this._button('↶ Undo');
    this.undoButton.title = 'Undo (Ctrl+Z)';
    this.undoButton.onclick = () => this._undo();
    this.redoButton = this._button('↷ Redo');
    this.redoButton.title = 'Redo (Ctrl+Y)';
    this.redoButton.onclick = () => this._redo();
    bar.append(this.undoButton, this.redoButton);

    this.gridButton = this._button('▦ Grid');
    this.gridButton.classList.add('tfb-on');
    this.gridButton.title = 'Show or hide the tile grid';
    this.gridButton.onclick = () => {
      this.showGrid = !this.showGrid;
      this.gridButton.classList.toggle('tfb-on', this.showGrid);
      this.render();
    };
    bar.appendChild(this.gridButton);

    const spacer = this._div('flex:1 1 auto;');
    bar.appendChild(spacer);

    this.clearChip = this._div('padding:6px 12px; border-radius:999px; font-size:14px; box-shadow:inset 0 1px 0 rgba(255,255,255,.18);');
    bar.appendChild(this.clearChip);

    this.playButton = this._button('▶ Test level');
    this.playButton.classList.add('tfb-primary');
    this.playButton.onclick = () => this._playtest();
    bar.appendChild(this.playButton);

    this.body = this._div('display:flex; min-height:0; flex:1;');
    this.overlay.appendChild(this.body);

    const palette = this._div(`flex:0 0 auto; width:188px; overflow-y:auto; padding:8px 10px; box-sizing:border-box; background:${COLORS.bar}; border-right:3px solid ${COLORS.barBorder}; display:grid; grid-template-columns:1fr 1fr; gap:4px 5px; align-content:start;`);
    palette.className = 'tfb-palette';
    this.body.appendChild(palette);
    this.toolButtons = new Map();
    for (const [heading, ids] of TOOL_GROUPS) {
      palette.appendChild(this._div('', heading)).className = 'tfb-group';
      for (const id of ids) {
        const [, label, hint, icon] = TOOLS.find(([tool]) => tool === id);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'tfb-tool';
        button.title = `${label}${SHORTCUT_OF[id] ? ` (${SHORTCUT_OF[id]})` : ''}: ${hint}`;
        const art = this._div('');
        art.className = 'tfb-tool-art';
        if (icon) {
          const [src, frames] = icon;
          art.style.backgroundImage = `url('${src}')`;
          art.style.backgroundSize = frames > 1 ? `${frames * 100}% 100%` : 'contain';
          if (frames === 1) art.style.backgroundPosition = 'center';
        } else {
          art.textContent = id === 'select' ? '✋' : '🧽';
          art.style.cssText = 'font-size:24px; line-height:32px; text-align:center;';
        }
        button.append(art, this._div('', label));
        if (SHORTCUT_OF[id]) {
          const key = this._div('', SHORTCUT_OF[id]);
          key.className = 'tfb-key';
          button.appendChild(key);
        }
        button.onclick = () => this._setTool(id);
        palette.appendChild(button);
        this.toolButtons.set(id, button);
      }
    }

    const stageColumn = this._div('display:flex; flex-direction:column; flex:1 1 auto; min-width:0; min-height:0;');
    this.body.appendChild(stageColumn);
    this.stageWrap = this._div('position:relative; flex:1 1 auto; min-height:0; overflow-x:auto; overflow-y:hidden; background:#1c120a; box-shadow:inset 0 0 18px rgba(0,0,0,.6);');
    this.stageWrap.className = 'tfb-stage';
    stageColumn.appendChild(this.stageWrap);
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'display:block; background:#d6e5e9; touch-action:none;';
    this.stageWrap.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    launcherImage.addEventListener('load', () => this.render(), { once: true });
    this.canvas.addEventListener('pointerdown', (event) => this._pointerDown(event));
    this.canvas.addEventListener('pointermove', (event) => this._pointerMove(event));
    this.canvas.addEventListener('pointerup', (event) => this._pointerUp(event));
    this.canvas.addEventListener('pointercancel', (event) => this._pointerUp(event));
    this.canvas.addEventListener('pointerleave', () => {
      if (this.drag || this.placement) return;
      this.hover = null;
      this._queueRender();
    });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    // A mouse wheel scrolls the level sideways.
    this.stageWrap.addEventListener('wheel', (event) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      this.stageWrap.scrollLeft += event.deltaY;
    }, { passive: false });

    const footer = this._div(`display:flex; flex-wrap:wrap; gap:6px 16px; align-items:center; padding:8px 12px; background:${COLORS.bar}; border-top:3px solid ${COLORS.barBorder}; font-size:15px; flex:0 0 auto;`);
    this.hint = this._div('flex:1 1 320px; color:#ffe2a8;');
    this.status = this._div('flex:0 1 auto; color:#b9e3a6;');
    this.counts = this._div('flex:0 0 auto; color:#e8c79a;');
    footer.append(this.hint, this.status, this.counts);
    stageColumn.appendChild(footer);

    window.addEventListener('keydown', (event) => this._keydown(event));
    window.addEventListener('resize', () => {
      if (this.overlay.style.display !== 'none') this.render();
    });
  }

  _div(css, text = '') {
    const element = document.createElement('div');
    element.style.cssText = css;
    if (text) element.textContent = text;
    return element;
  }

  _button(label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tfb-btn';
    button.textContent = label;
    return button;
  }

  _setTool(tool) {
    this.tool = tool;
    for (const [id, button] of this.toolButtons) {
      button.classList.toggle('tfb-on', id === tool);
    }
    this._updateCursor();
    this._showHint();
    this._queueRender();
  }

  _showHint() {
    if (!this.hint) return;
    if (this.selected && this.tool === 'select') {
      const name = KIND_NAMES[this.selected.kind] || 'Object';
      const removable = this.selected.kind !== 'start' && this.selected.kind !== 'goal';
      this.hint.textContent = `${name} selected: drag or use the arrow keys to move it${removable ? ', Delete removes it' : ''}.`;
      return;
    }
    const entry = TOOLS.find(([id]) => id === this.tool);
    const extra = BUILD_TOOLS.has(this.tool) ? ' Click an existing object to move it instead.' : '';
    this.hint.textContent = entry ? `${entry[1]}: ${entry[2]}${extra}` : '';
  }

  _updateCursor() {
    if (!this.canvas) return;
    let cursor = this.tool === 'erase' ? 'not-allowed' : this.tool === 'select' ? 'default' : 'crosshair';
    if (this.drag) cursor = 'grabbing';
    else if (this.hover?.hit && this.tool !== 'erase' && (this.tool === 'select' || BUILD_TOOLS.has(this.tool))) cursor = 'grab';
    this.canvas.style.cursor = cursor;
  }

  _message(text, error = false) {
    this.status.textContent = text;
    this.status.style.color = error ? '#ff9c8a' : '#b9e3a6';
  }

  _refreshProperties() {
    if (!this.counts) return;
    const kb = (bytes) => (bytes / 1024).toFixed(1);
    this.counts.textContent = `Objects ${this._objectCount()} · Size ${kb(levelSize(this.workingLevel))}/${kb(COMMUNITY_LIMITS.maxPackedBytes)} KB`;
    this.undoButton.disabled = !this.undoStack.length;
    this.redoButton.disabled = !this.redoStack.length;
    this._showHint();
  }

  // ---------------------------------------------------------- level length

  _contentRight() {
    const level = this.workingLevel;
    let right = level.goal.x + level.goal.w;
    right = Math.max(right, level.start.x + GRID / 2);
    for (const { kind, object } of this._objects()) {
      right = Math.max(right, kind === 'fork' ? object.x + GRID / 2 : object.x + object.w);
    }
    return right;
  }

  _setLength(width) {
    const minimum = clampWidth(this._contentRight() + GRID);
    const next = Math.max(minimum, clampWidth(width));
    if (next !== width) this._message('Move objects away from the end to make the level shorter.', true);
    this.workingLevel.width = next;
    this._syncLength();
    this.render();
  }

  _syncLength() {
    // Only grow the range while not dragging, or the thumb would run away.
    const cells = this.workingLevel.width / GRID;
    const sliderMax = Math.min(COMMUNITY_LIMITS.maxWidth / GRID,
      Math.max(SLIDER_MIN_MAX_CELLS, Math.ceil((cells + SLIDER_HEADROOM_CELLS) / 5) * 5));
    if (!this._lengthDragging) this.lengthSlider.max = String(sliderMax);
    this.lengthSlider.value = String(this.workingLevel.width / GRID);
    this.lengthValue.textContent = String(this.workingLevel.width / GRID);
  }

  _resizeCanvas() {
    const width = this.workingLevel.width;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const available = Math.max(240, (this.stageWrap.clientHeight || WORLD_HEIGHT) - 14);
    this.viewScale = Math.min(1.2, available / WORLD_HEIGHT);
    const pixel = Math.min(this.dpr * this.viewScale, MAX_CANVAS_PIXELS / width);
    this.pixelRatio = pixel;
    const canvasW = Math.round(width * pixel);
    const canvasH = Math.round(WORLD_HEIGHT * pixel);
    if (this.canvas.width !== canvasW || this.canvas.height !== canvasH) {
      this.canvas.width = canvasW;
      this.canvas.height = canvasH;
    }
    this.canvas.style.width = `${Math.round(width * this.viewScale)}px`;
    this.canvas.style.height = `${Math.round(WORLD_HEIGHT * this.viewScale)}px`;
    this.ctx.setTransform(pixel, 0, 0, pixel, 0, 0);
  }

  // ------------------------------------------------------------- drawing

  _queueRender() {
    if (this._renderQueued) return;
    this._renderQueued = true;
    requestAnimationFrame(() => {
      this._renderQueued = false;
      this.render();
    });
  }

  render() {
    if (!this.ctx || !this.workingLevel) return;
    if (!this.drawLevel) {
      this._renderBoxes();
      return;
    }
    this._resizeCanvas();
    const ctx = this.ctx;
    const level = this.workingLevel;
    ctx.clearRect(0, 0, level.width, WORLD_HEIGHT);
    this.drawLevel(ctx, level, { launcherY: LAUNCHER_Y });
    if (this.showGrid) this._drawGrid(ctx);
    this._drawStartZone(ctx);
    for (const drawer of level.drawers) this._drawTravelGuide(ctx, 'drawer', drawer);
    for (const fork of level.forks) this._drawTravelGuide(ctx, 'fork', fork);
    this._drawTag(ctx, 'START', level.start.x, LAUNCHER_Y - LAUNCHER_SIZE / 2 - 6);
    this._drawTag(ctx, 'GOAL', level.goal.x + level.goal.w / 2, level.goal.y - 58);
    this._drawPreview(ctx);
    if (this.selected) this._drawSelection(ctx);
  }

  _drawSelection(ctx) {
    const selection = this.selected;
    this._highlight(ctx, selection.kind, selection.object, 'select');
    if (selection.kind === 'start' || selection.kind === 'goal') return; // they have their tags
    const box = this._art(selection.kind, selection.object) || this._bounds(selection);
    this._drawTag(ctx, this._describe(selection.kind, selection.object), box.x + box.w / 2, box.y - 8);
  }

  // "Shelf · 5 long", for the tag over the selected or growing object.
  _describe(kind, object) {
    const name = object.isHoney ? 'Honey wall' : object.isKnife ? 'Knife' : KIND_NAMES[kind] || 'Object';
    const tiles = (value) => Math.round(value / GRID);
    if (kind === 'platform' || kind === 'stove1' || kind === 'stove2') return `${name} · ${tiles(object.w)} long`;
    if (kind === 'wardrobe') return `${name} · ${tiles(object.h)} tall`;
    if (kind === 'gello') return object.orientation === 'vertical' ? `${name} · ${tiles(object.h)} tall` : `${name} · ${tiles(object.w)} long`;
    if (kind === 'drawer' || kind === 'fork') return `${name} · moves ${tiles(object.travel || 0)}`;
    return name;
  }

  // ------------------------------------------------------- art outlines

  // The box the art is drawn around, in world px.
  _artBox(kind, object) {
    if (kind === 'start') return { x: object.x - LAUNCHER_SIZE / 2, y: LAUNCHER_Y - LAUNCHER_SIZE / 2, w: LAUNCHER_SIZE, h: LAUNCHER_SIZE };
    if (kind === 'fork') return forkBounds(object);
    return object;
  }

  // The object's traced art: { x, y, w, h } in world px plus its mask, or
  // null without the game renderer or when nothing was drawn.
  _art(kind, object) {
    if (!this.drawLevel) return null;
    const scale = this.pixelRatio || 1;
    const key = `${scale}|${shapeKey(kind, object)}`;
    let art = this.artCache.get(key);
    if (art === undefined) {
      art = this._traceArt(kind, object, scale);
      if (this.artCache.size >= ART_CACHE_LIMIT) this.artCache.clear();
      this.artCache.set(key, art);
    }
    if (!art) return null;
    const box = this._artBox(kind, object);
    return { ...art, x: box.x + art.dx, y: box.y + art.dy };
  }

  _traceArt(kind, object, viewScale) {
    const box = this._artBox(kind, object);
    const left = box.x - ART_PAD;
    const top = box.y - ART_PAD;
    const worldW = box.w + ART_PAD * 2;
    const worldH = box.h + ART_PAD * 2;
    const scale = Math.min(viewScale, Math.sqrt(MAX_TRACE_PIXELS / (worldW * worldH)));
    const width = Math.ceil(worldW * scale);
    const height = Math.ceil(worldH * scale);
    const scratch = document.createElement('canvas');
    scratch.width = width;
    scratch.height = height;
    const sctx = scratch.getContext('2d', { willReadFrequently: true });
    sctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    const drawKind = kind === 'drawer' ? 'drawerBody' : kind;
    const drawObject = kind === 'start' ? { x: object.x, y: LAUNCHER_Y } : object;
    this.drawLevel(sctx, this.workingLevel, { objects: [{ kind: drawKind, object: drawObject }] });
    const image = sctx.getImageData(0, 0, width, height);
    const pixels = image.data;
    let minX = width; let minY = height; let maxX = -1; let maxY = -1;
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i += 4) {
        if (pixels[i + 3] >= ALPHA_CUTOFF) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    // Crop to the art plus room for the widest outline.
    const margin = Math.ceil(RING_MAX * scale) + 2;
    const cropX = minX - margin;
    const cropY = minY - margin;
    const cropW = maxX - minX + 1 + margin * 2;
    const cropH = maxY - minY + 1 + margin * 2;
    const solid = new Uint8Array(cropW * cropH);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (pixels[(y * width + x) * 4 + 3] >= ALPHA_CUTOFF) solid[(y - cropY) * cropW + (x - cropX)] = 1;
      }
    }
    // Fill holes (the opening of a shelf), so only the outside gets outlined:
    // whatever empty space the border cannot reach becomes solid.
    const outside = new Uint8Array(cropW * cropH);
    const stack = [0];
    outside[0] = 1;
    while (stack.length) {
      const index = stack.pop();
      const x = index % cropW;
      for (const next of [index - cropW, index + cropW, x > 0 ? index - 1 : -1, x < cropW - 1 ? index + 1 : -1]) {
        if (next < 0 || next >= solid.length || outside[next] || solid[next]) continue;
        outside[next] = 1;
        stack.push(next);
      }
    }
    const maskImage = new ImageData(cropW, cropH);
    for (let index = 0; index < solid.length; index++) {
      if (outside[index]) continue;
      solid[index] = 1;
      maskImage.data[index * 4] = 255;
      maskImage.data[index * 4 + 1] = 255;
      maskImage.data[index * 4 + 2] = 255;
      maskImage.data[index * 4 + 3] = 255;
    }
    const mask = document.createElement('canvas');
    mask.width = cropW;
    mask.height = cropH;
    mask.getContext('2d').putImageData(maskImage, 0, 0);
    return {
      mask, solid, scale, cropW, cropH,
      dx: left + cropX / scale - box.x,
      dy: top + cropY / scale - box.y,
      w: cropW / scale,
      h: cropH / scale,
      rings: new Map(),
    };
  }

  // The mask grown by `radius` world px, minus the mask, in `color`.
  _ring(art, color, radius) {
    const key = `${color}|${radius}`;
    let ring = art.rings.get(key);
    if (ring) return ring;
    const r = Math.max(1, Math.round(radius * art.scale));
    ring = document.createElement('canvas');
    ring.width = art.cropW;
    ring.height = art.cropH;
    const rctx = ring.getContext('2d');
    for (let step = 1; step <= r; step++) {
      const count = Math.max(8, Math.ceil(step * 6));
      for (let k = 0; k < count; k++) {
        const angle = (k / count) * Math.PI * 2;
        rctx.drawImage(art.mask, Math.round(Math.cos(angle) * step), Math.round(Math.sin(angle) * step));
      }
    }
    rctx.globalCompositeOperation = 'source-in';
    rctx.fillStyle = color;
    rctx.fillRect(0, 0, ring.width, ring.height);
    rctx.globalCompositeOperation = 'destination-out';
    rctx.drawImage(art.mask, 0, 0);
    art.rings.set(key, ring);
    return ring;
  }

  // The art's silhouette in one color, laid over the art.
  _tint(art, color) {
    const key = `tint|${color}`;
    let tint = art.rings.get(key);
    if (tint) return tint;
    tint = document.createElement('canvas');
    tint.width = art.cropW;
    tint.height = art.cropH;
    const tctx = tint.getContext('2d');
    tctx.drawImage(art.mask, 0, 0);
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = color;
    tctx.fillRect(0, 0, tint.width, tint.height);
    art.rings.set(key, tint);
    return tint;
  }

  // Outlines an object along its art. Styles: select (gold), hover (cream),
  // ghost (a preview that fits), bad (erase target or a preview that does not fit).
  _highlight(ctx, kind, object, style) {
    const art = this._art(kind, object);
    const looks = {
      select: { inner: COLORS.select, innerWidth: 4.5, outerWidth: 7, tint: 'rgba(255,200,90,.16)' },
      hover: { inner: 'rgba(255,244,214,.95)', innerWidth: 2.5, outerWidth: 4.5 },
      ghost: { inner: 'rgba(255,244,214,.95)', innerWidth: 2.5, outerWidth: 4.5 },
      bad: { inner: COLORS.bad, innerWidth: 3, outerWidth: 5, tint: 'rgba(255,70,50,.42)' },
    }[style];
    if (!art) {
      this._outline(ctx, this._bounds({ kind, object }), looks.inner, style === 'select' || style === 'ghost');
      return;
    }
    const draw = (canvas) => ctx.drawImage(canvas, art.x, art.y, art.w, art.h);
    if (looks.tint) draw(this._tint(art, looks.tint));
    draw(this._ring(art, 'rgba(43,26,14,.8)', looks.outerWidth));
    draw(this._ring(art, looks.inner, looks.innerWidth));
  }

  // Whether the point is on the object's drawn art (not just its box).
  _onArt(kind, object, point) {
    const art = this._art(kind, object);
    if (!art) return false;
    const x = Math.floor((point.x - art.x) * art.scale);
    const y = Math.floor((point.y - art.y) * art.scale);
    if (x < 0 || y < 0 || x >= art.cropW || y >= art.cropH) return false;
    return art.solid[y * art.cropW + x] === 1;
  }

  // The developer editor's box view, used only without the game renderer.
  _renderBoxes() {
    const start = this.workingLevel.start;
    const startY = start.y;
    start.y = LAUNCHER_Y;
    super.render();
    start.y = startY;
    this._drawStartZone(this.ctx);
    const ctx = this.ctx;
    if (launcherImage.complete && launcherImage.naturalWidth) {
      ctx.drawImage(launcherImage, start.x - LAUNCHER_SIZE / 2, LAUNCHER_Y - LAUNCHER_SIZE / 2, LAUNCHER_SIZE, LAUNCHER_SIZE);
    }
  }

  _drawGrid(ctx) {
    const width = this.workingLevel.width;
    ctx.save();
    // Fine lines every tile, stronger ones every five, numbered along the top.
    for (const major of [false, true]) {
      ctx.strokeStyle = major ? 'rgba(40,22,10,.2)' : 'rgba(40,22,10,.08)';
      ctx.lineWidth = major ? 1.5 : 1;
      ctx.beginPath();
      for (let x = GRID; x < width; x += GRID) {
        if ((x / GRID) % 5 === 0 !== major) continue;
        ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, WORLD_HEIGHT);
      }
      for (let y = GRID; y < WORLD_HEIGHT; y += GRID) {
        if ((y / GRID) % 5 === 0 !== major) continue;
        ctx.moveTo(0, y + 0.5); ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();
    }
    ctx.font = 'bold 11px system-ui,sans-serif';
    ctx.fillStyle = 'rgba(40,22,10,.45)';
    for (let x = GRID * 5; x < width; x += GRID * 5) ctx.fillText(String(x / GRID), x + 4, 13);
    ctx.restore();
  }

  // Shade where the start may not go: the screen needs that much level to
  // the left to center the start toaster.
  _drawStartZone(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(43,26,14,.22)';
    ctx.fillRect(0, 0, MIN_START_X - GRID / 2, WORLD_HEIGHT);
    ctx.strokeStyle = 'rgba(43,26,14,.55)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(MIN_START_X - GRID / 2, 0);
    ctx.lineTo(MIN_START_X - GRID / 2, WORLD_HEIGHT);
    ctx.stroke();
    ctx.restore();
  }

  _drawTag(ctx, label, x, bottom) {
    const text = translateText(label); // canvas text: the DOM translator never sees it
    ctx.save();
    ctx.font = 'bold 14px system-ui,sans-serif';
    const width = ctx.measureText(text).width + 14;
    const top = Math.max(2, bottom - 20);
    ctx.fillStyle = 'rgba(43,26,14,.85)';
    ctx.beginPath();
    ctx.roundRect?.(x - width / 2, top, width, 20, 10);
    if (!ctx.roundRect) ctx.rect(x - width / 2, top, width, 20);
    ctx.fill();
    ctx.fillStyle = '#ffe2a8';
    ctx.textAlign = 'center';
    ctx.fillText(text, x, top + 15);
    ctx.restore();
  }

  // Where a drawer or fork ends up: a dashed path and a faded copy.
  _drawTravelGuide(ctx, kind, object, alpha = 0.4) {
    const travel = Math.max(0, Number(object.travel) || 0);
    const direction = object.travelDirection < 0 ? -1 : 1;
    const dx = object.axis === 'H' ? travel * direction : 0;
    const dy = object.axis === 'V' ? travel * direction : 0;
    const baseX = Number.isFinite(object.baseX) ? object.baseX : object.x;
    const baseY = Number.isFinite(object.baseY) ? object.baseY : object.y;
    const stop = { ...object, x: baseX + dx, y: baseY + dy, baseX: baseX + dx, baseY: baseY + dy };
    const from = kind === 'fork' ? { x: baseX, y: baseY } : { x: baseX + object.w / 2, y: baseY + object.h / 2 };
    const to = { x: from.x + dx, y: from.y + dy };
    ctx.save();
    ctx.globalAlpha = alpha;
    this.drawLevel(ctx, this.workingLevel, { objects: [{ kind: kind === 'drawer' ? 'drawerBody' : 'fork', object: stop }] });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,244,214,.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    // Arrow head at the stop.
    const angle = Math.atan2(dy, dx);
    if (travel > 0) {
      ctx.fillStyle = 'rgba(255,244,214,.95)';
      ctx.beginPath();
      ctx.moveTo(to.x, to.y);
      ctx.lineTo(to.x - Math.cos(angle - 0.5) * 14, to.y - Math.sin(angle - 0.5) * 14);
      ctx.lineTo(to.x - Math.cos(angle + 0.5) * 14, to.y - Math.sin(angle + 0.5) * 14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _bounds(selection) {
    const { kind, object } = selection;
    if (kind === 'start') {
      return { x: object.x - LAUNCHER_SIZE / 2, y: LAUNCHER_Y - LAUNCHER_SIZE / 2, w: LAUNCHER_SIZE, h: LAUNCHER_SIZE };
    }
    if (kind === 'fork') return forkBounds(object);
    return object;
  }

  _outline(ctx, bounds, color, dashed = false) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    if (dashed) ctx.setLineDash([8, 5]);
    ctx.strokeRect(bounds.x - 3, bounds.y - 3, bounds.w + 6, bounds.h + 6);
    ctx.restore();
  }

  // The object the current tool would place: while dragging, or under the
  // pointer before clicking. Drawn with the real art, faded; red when it
  // does not fit in the level.
  _drawPreview(ctx) {
    if (this.drag) return;
    const hover = this.hover;
    if (!this.placement) {
      if (!hover) return;
      if (hover.hit && this.tool !== 'start' && this.tool !== 'goal') {
        const { kind, object } = hover.hit;
        const fixed = kind === 'start' || kind === 'goal';
        if (this.selected?.object === object && this.tool !== 'erase') return;
        this._highlight(ctx, kind, object, this.tool === 'erase' && !fixed ? 'bad' : 'hover');
        return;
      }
    }
    if (this.tool === 'start' || this.tool === 'goal') {
      if (!hover || this.placement) return;
      this._drawPointPreview(ctx, hover.point);
      return;
    }
    if (!BUILD_TOOLS.has(this.tool)) return;
    const start = this.placement ? this.placement.start : this._cell(hover.point);
    const end = this.placement ? this.placement.current : hover.point;
    const object = this._buildObject(start, end);
    if (!object) return;
    const kind = this._kindOf(object);
    const fits = this._fits({ kind, object });
    ctx.save();
    ctx.globalAlpha = 0.6;
    this.drawLevel(ctx, this.workingLevel, { objects: [{ kind, object }] });
    ctx.restore();
    if (kind === 'drawer' || kind === 'fork') this._drawTravelGuide(ctx, kind, object, 0.3);
    this._highlight(ctx, kind, object, fits ? 'ghost' : 'bad');
    if (this.placement) {
      const box = this._art(kind, object) || this._bounds({ kind, object });
      this._drawTag(ctx, this._describe(kind, object), box.x + box.w / 2, box.y - 8);
    }
  }

  _drawPointPreview(ctx, point) {
    let kind; let object; let ok = true;
    if (this.tool === 'start') {
      kind = 'start';
      object = { x: snap(point.x - GRID / 2) + GRID / 2, y: START_Y };
      ok = object.x >= MIN_START_X;
      if (object.x === this.workingLevel.start.x) return;
    } else {
      kind = 'goal';
      const landingY = this._goalLandingY(point);
      object = { x: snap(point.x), y: Math.max(0, landingY - 80), w: 100, h: 80 };
      if (object.x === this.workingLevel.goal.x && object.y === this.workingLevel.goal.y) return;
    }
    ctx.save();
    ctx.globalAlpha = 0.55;
    this.drawLevel(ctx, this.workingLevel, { objects: [{ kind, object: kind === 'start' ? { x: object.x, y: LAUNCHER_Y } : object }] });
    ctx.restore();
    this._highlight(ctx, kind, object, ok ? 'ghost' : 'bad');
  }

  _cell(point) {
    return { x: floorCell(point.x), y: floorCell(point.y) };
  }

  _kindOf(object) {
    if (object.isHoney || object.isWardrobe) return 'wardrobe';
    return this.tool;
  }

  // ------------------------------------------------------- object building

  // Like the developer editor, but with the builder's sizes. Fixed-size
  // objects (butter, plate, saw) sit under the pointer; shelves and stoves
  // stretch from the pressed tile to the pointer, at least two tiles.
  _buildObject(start, end) {
    const cell = this._cell(end);
    let object;
    switch (this.tool) {
      case 'platform':
      case 'stove1':
      case 'stove2': {
        const minimum = this.tool === 'platform' ? MIN_SHELF_W : MIN_STOVE_W;
        const left = Math.min(start.x, cell.x);
        let w = Math.abs(cell.x - start.x) + GRID;
        if (w < minimum) w = minimum;
        object = this.tool === 'platform'
          ? { x: left, y: start.y, w, h: GRID }
          : { type: this.tool === 'stove2' ? 2 : 1, x: left, y: start.y, w, h: GRID };
        break;
      }
      case 'butter':
        object = { x: Math.max(0, cell.x - GRID), y: cell.y, w: BUTTER_W, h: GRID, isButter: true };
        break;
      case 'plate':
        object = { x: Math.max(0, snap(end.x) - GRID), y: cell.y, w: PLATE_W, h: GRID, isPlate: true, state: 'IDLE', timer: 0, broken: false };
        break;
      case 'breadcutter':
        object = super._buildObject(cell, cell);
        break;
      case 'wardrobe':
      case 'honey':
        // The pressed tile is the wall's bottom tile; dragging up grows it.
        object = super._buildObject({ x: start.x, y: start.y + GRID }, { x: start.x, y: Math.min(cell.y, start.y) });
        break;
      default:
        object = super._buildObject(start, cell);
    }
    if (object && (object.isDrawer || object.isFork) && object.travel > COMMUNITY_LIMITS.maxTravel) {
      object.travel = COMMUNITY_LIMITS.maxTravel;
      if (object.isDrawer) object.sliderLength = object.travel;
    }
    return object;
  }

  _hitTest(point) {
    const { start } = this.workingLevel;
    if (Math.abs(point.x - start.x) <= LAUNCHER_SIZE / 2 - 20 && Math.abs(point.y - LAUNCHER_Y) <= LAUNCHER_SIZE / 2 - 10) {
      return { kind: 'start', object: start, index: -1 };
    }
    // The base editor also hit-tests a start marker at start.y; the
    // builder's start is only the floating toaster, so move that marker away.
    const startY = start.y;
    start.y = -1e6;
    const hit = super._hitTest(point);
    start.y = startY;
    if (hit) return hit;
    // Art that reaches past its box (a wardrobe's top, the goal toaster) can
    // be grabbed too, since that is what the outline shows.
    const items = this._objects();
    for (let index = items.length - 1; index >= 0; index--) {
      if (this._onArt(items[index].kind, items[index].object, point)) return items[index];
    }
    const goal = this.workingLevel.goal;
    if (this._onArt('goal', goal, point)) return { kind: 'goal', object: goal, index: -1 };
    return null;
  }

  _worldPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (this.workingLevel.width / rect.width),
      y: (event.clientY - rect.top) * (WORLD_HEIGHT / rect.height),
    };
  }

  // ---------------------------------------------------------- restrictions

  _objectCount() {
    return this._objects().length;
  }

  _fits({ kind, object }) {
    if (kind === 'fork' || kind === 'start') {
      return object.x >= 0 && object.x <= this.workingLevel.width && object.y >= 0 && object.y <= WORLD_HEIGHT;
    }
    return object.x >= 0 && object.y >= 0
      && object.x + object.w <= this.workingLevel.width && object.y + object.h <= WORLD_HEIGHT;
  }

  _placeObject(start, end) {
    const width = this.workingLevel.width;
    const before = this._objectCount();
    super._placeObject(start, end);
    this.workingLevel.width = width;
    if (this._objectCount() === before || !this.selected) return;
    if (!this._fits(this.selected)) {
      this._remove(this.selected);
      this.selected = null;
      this._message('That does not fit inside the level. Make the level longer first.', true);
      return;
    }
    if (levelSize(this.workingLevel) > COMMUNITY_LIMITS.maxPackedBytes) {
      this._remove(this.selected);
      this.selected = null;
      this._message('The level is full: it has reached the size limit.', true);
      return;
    }
    this._message(`${KIND_NAMES[this.selected.kind] || 'Object'} placed.`);
  }

  // The start only moves sideways and never into the shaded area; the goal
  // must stay right of it (the camera stops at the goal).
  _startGoalProblem() {
    const { start, goal } = this.workingLevel;
    if (start.x < MIN_START_X) return 'The start needs the shaded space to its left.';
    if (goal.x + goal.w / 2 < start.x) return 'The goal toaster must be to the right of the start.';
    return '';
  }

  _placePoint(point) {
    const previous = clone({ start: this.workingLevel.start, goal: this.workingLevel.goal });
    const width = this.workingLevel.width;
    super._placePoint(point);
    this.workingLevel.width = width;
    this.workingLevel.start.y = START_Y;
    const problem = this._startGoalProblem() || (this.selected && !this._fits(this.selected)
      ? 'That does not fit inside the level.' : '');
    if (problem) {
      this.workingLevel.start = previous.start;
      this.workingLevel.goal = previous.goal;
      this.selected = null;
      this._message(problem, true);
    }
  }

  _moveObject(selection, x, y) {
    if (!selection) return;
    if (selection.kind === 'start' || selection.kind === 'goal') {
      const previous = { x: selection.object.x, y: selection.object.y };
      const width = this.workingLevel.width;
      LevelEditor.prototype._moveObject.call(this, selection, x, y);
      this.workingLevel.width = width;
      this.workingLevel.start.y = START_Y;
      if (this._startGoalProblem() || !this._fits(selection)) {
        selection.object.x = previous.x;
        selection.object.y = previous.y;
      }
      return;
    }
    const width = this.workingLevel.width;
    const previous = { x: selection.object.x, y: selection.object.y };
    super._moveObject(selection, x, y);
    if (!this._fits(selection)) super._moveObject(selection, previous.x, previous.y);
    this.workingLevel.width = width;
  }

  // ---------------------------------------------------------- input + undo

  _pointerDown(event) {
    event.preventDefault();
    this._before = JSON.stringify(this.workingLevel);
    const point = this._worldPoint(event);
    const hit = this._hitTest(point);
    if (event.button === 2 || this.tool === 'erase') {
      if (hit && hit.kind !== 'start' && hit.kind !== 'goal') {
        this._remove(hit);
        this.selected = null;
        this.hover = null;
      } else if (hit) {
        this._message('The start and goal can be moved, but not removed.', true);
      }
      this._commitUndo();
      this._refreshProperties();
      this.render();
      return;
    }
    // Any tool but Start/Goal picks up an object it is pressed on, so there
    // is no need to switch to Move first.
    if (hit && (this.tool === 'select' || BUILD_TOOLS.has(this.tool))) {
      this.selected = hit;
      this.drag = { pointerId: event.pointerId, start: point, originalX: hit.object.x, originalY: hit.object.y };
      this.canvas.setPointerCapture?.(event.pointerId);
      this._updateCursor();
      this._refreshProperties();
      this.render();
      return;
    }
    if (this.tool === 'select') {
      this.selected = null;
      this._refreshProperties();
      this._commitUndo();
      this.render();
      return;
    }
    if (this.tool === 'start' || this.tool === 'goal') {
      this._placePoint(point);
      this._commitUndo();
      this._refreshProperties();
      this.render();
      return;
    }
    this.placement = { pointerId: event.pointerId, start: this._cell(point), current: point };
    this.canvas.setPointerCapture?.(event.pointerId);
    this.render();
  }

  _pointerMove(event) {
    const point = this._worldPoint(event);
    if (this.drag) {
      const dx = snap(point.x - this.drag.start.x);
      const dy = snap(point.y - this.drag.start.y);
      this._moveObject(this.selected, this.drag.originalX + dx, this.drag.originalY + dy);
      this._queueRender();
      return;
    }
    if (this.placement) {
      this.placement.current = point;
      this._queueRender();
      return;
    }
    this.hover = { point, hit: this._hitTest(point) };
    this._updateCursor();
    this._queueRender();
  }

  _pointerUp(event) {
    if (this.drag) {
      this.drag = null;
      this.canvas.releasePointerCapture?.(event.pointerId);
    }
    if (this.placement) {
      this._placeObject(this.placement.start, this.placement.current);
      this.placement = null;
      this.canvas.releasePointerCapture?.(event.pointerId);
    }
    this.hover = event.type === 'pointercancel' ? null : { point: this._worldPoint(event), hit: null };
    if (this.hover) this.hover.hit = this._hitTest(this.hover.point);
    this._commitUndo();
    this._updateCursor();
    this._refreshProperties();
    this.render();
  }

  _remove(selection) {
    // The start and the toaster can be moved but never removed.
    if (selection.kind === 'start' || selection.kind === 'goal') return;
    super._remove(selection);
    this._message(`${KIND_NAMES[selection.kind] || 'Object'} removed.`);
  }

  _commitUndo() {
    if (this._before === undefined) return;
    const before = this._before;
    this._before = undefined;
    if (before === JSON.stringify(this.workingLevel)) return;
    this.undoStack.push(before);
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this._changed();
  }

  _undo() {
    if (!this.undoStack.length) return;
    this.redoStack.push(JSON.stringify(this.workingLevel));
    this._restore(this.undoStack.pop());
  }

  _redo() {
    if (!this.redoStack.length) return;
    this.undoStack.push(JSON.stringify(this.workingLevel));
    this._restore(this.redoStack.pop());
  }

  _restore(serialized) {
    this.workingLevel = normalizeLevel(JSON.parse(serialized), 'My Level');
    this.selected = null;
    this.nameInput.value = this.workingLevel.name;
    this._syncLength();
    this._changed();
  }

  // Saves the draft; a layout change also means the level must be cleared again.
  _changed(render = true) {
    this.onSave?.(clone(this.workingLevel));
    this._refreshProperties();
    if (render) this.render();
  }

  _playtest() {
    this.hide();
    this.onPlaytest?.(clone(this.workingLevel));
  }

  _nudge(dx, dy) {
    if (!this.selected) return;
    this._before = JSON.stringify(this.workingLevel);
    const { object } = this.selected;
    this._moveObject(this.selected, object.x + dx, object.y + dy);
    this._commitUndo();
    this.render();
  }

  _keydown(event) {
    if (this.overlay.style.display === 'none') return;
    const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (typing) event.target.blur();
      else if (this.selected) {
        this.selected = null;
        this._refreshProperties();
        this.render();
      } else this.close();
      return;
    }
    if (typing) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
      event.preventDefault();
      if (key === 'y' || event.shiftKey) this._redo();
      else this._undo();
      return;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && this.selected) {
      event.preventDefault();
      this._before = JSON.stringify(this.workingLevel);
      this._remove(this.selected);
      if (this.selected.kind !== 'start' && this.selected.kind !== 'goal') this.selected = null;
      this._commitUndo();
      this._refreshProperties();
      this.render();
      return;
    }
    const arrows = { arrowleft: [-GRID, 0], arrowright: [GRID, 0], arrowup: [0, -GRID], arrowdown: [0, GRID] };
    if (arrows[key] && this.selected) {
      event.preventDefault();
      this._nudge(...arrows[key]);
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey && SHORTCUTS[key]) {
      event.preventDefault();
      this._setTool(SHORTCUTS[key]);
    }
  }
}
