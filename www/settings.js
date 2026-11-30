// Player preferences for the Graphics and Gameplay settings tabs. Stored as
// toast_toss_* keys so save-sync.js mirrors them into save.json like the rest.

// Graphics quality. Low renders 25% fewer pixels per side, drops blurred
// shadows and uses cheaper image filtering (read in game.js _resize).
export const QUALITIES = ['high', 'low'];
export const LOW_QUALITY_RENDER_SCALE = 0.75;

export const FPS_LIMITS = [0, 30, 60, 120, 144, 240]; // 0 = unlimited (display refresh)

// null = native: render at the window's own size.
export const RESOLUTIONS = [
  null,
  { w: 640, h: 360 },
  { w: 960, h: 540 },
  { w: 1280, h: 720 },
  { w: 1600, h: 900 },
  { w: 1920, h: 1080 },
  { w: 2560, h: 1440 },
  { w: 3840, h: 2160 },
];

// Key bindings are strings: 'mouse:<MouseEvent.button>' or 'key:<KeyboardEvent.code>'.
export const DEFAULT_AIM_BINDING = 'mouse:0';
export const DEFAULT_CANCEL_BINDING = 'mouse:2';

const MOUSE_LABELS = ['Left mouse button', 'Middle mouse button', 'Right mouse button', 'Mouse button 4', 'Mouse button 5'];
const KEY_NAMES = {
  Space: 'Space', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Escape: 'Esc',
  ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl',
  AltLeft: 'Left Alt', AltRight: 'Right Alt', MetaLeft: 'Left Win', MetaRight: 'Right Win',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', CapsLock: 'Caps Lock',
};

export function mouseBinding(button) { return `mouse:${button}`; }
export function keyBinding(code) { return `key:${code}`; }

function isBinding(value) {
  return typeof value === 'string' && (/^mouse:[0-4]$/.test(value) || /^key:\w+$/.test(value));
}

export function bindingLabel(binding) {
  if (!binding) return 'Not set';
  const [type, code] = binding.split(':');
  if (type === 'mouse') return MOUSE_LABELS[Number(code)] ?? `Mouse button ${Number(code) + 1}`;
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return `Numpad ${code.slice(6)}`;
  return code.replace(/([a-z])([A-Z0-9])/g, '$1 $2');
}

const KEYS = {
  fpsLimit: 'toast_toss_fps_limit',
  quality: 'toast_toss_graphics_quality',
  resolution: 'toast_toss_resolution',
  stretch: 'toast_toss_stretch',
  aimBinding: 'toast_toss_bind_aim',
  cancelBinding: 'toast_toss_bind_cancel_aim',
  recenterMouse: 'toast_toss_recenter_mouse',
  legacyFlipButton: 'toast_toss_flip_button',
};

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key, value) {
  try { localStorage.setItem(key, String(value)); } catch { /* storage is optional */ }
}

export function resolutionId(resolution) {
  return resolution ? `${resolution.w}x${resolution.h}` : 'native';
}

export function resolutionLabel(resolution) {
  return resolution ? `${resolution.w} × ${resolution.h}` : 'Native';
}

export function qualityLabel(quality) {
  return quality === 'low' ? 'Low' : 'High';
}

export function fpsLabel(limit) {
  return limit ? `${limit} FPS` : 'Unlimited';
}

export function loadSettings() {
  const fps = Number(read(KEYS.fpsLimit));
  const resolution = RESOLUTIONS.find((entry) => resolutionId(entry) === read(KEYS.resolution)) ?? null;
  // The first version of this menu stored only a mouse button for flipping.
  const legacy = read(KEYS.legacyFlipButton);
  let aimBinding = read(KEYS.aimBinding) ?? (legacy !== null ? mouseBinding(legacy) : null);
  if (!isBinding(aimBinding)) aimBinding = DEFAULT_AIM_BINDING;
  let cancelBinding = read(KEYS.cancelBinding);
  if (cancelBinding !== '' && !isBinding(cancelBinding)) cancelBinding = DEFAULT_CANCEL_BINDING;
  if (cancelBinding === aimBinding) cancelBinding = aimBinding === DEFAULT_CANCEL_BINDING ? DEFAULT_AIM_BINDING : '';
  return {
    fpsLimit: FPS_LIMITS.includes(fps) ? fps : 0,
    quality: QUALITIES.includes(read(KEYS.quality)) ? read(KEYS.quality) : 'high',
    resolution,
    stretch: read(KEYS.stretch) === 'true',
    aimBinding,
    cancelBinding,
    recenterMouse: read(KEYS.recenterMouse) === 'true',
  };
}

export function saveSettings(settings) {
  write(KEYS.fpsLimit, settings.fpsLimit);
  write(KEYS.quality, settings.quality);
  write(KEYS.resolution, resolutionId(settings.resolution));
  write(KEYS.stretch, settings.stretch ? 'true' : 'false');
  write(KEYS.aimBinding, settings.aimBinding);
  write(KEYS.cancelBinding, settings.cancelBinding);
  write(KEYS.recenterMouse, settings.recenterMouse ? 'true' : 'false');
  try { localStorage.removeItem(KEYS.legacyFlipButton); } catch { /* storage is optional */ }
}
