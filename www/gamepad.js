import { t as translateText } from './i18n.js';
import { getActiveCursor, onCursorChange, CURSOR_HOTSPOT } from './podium-cursors.js';

// Controller support (standard mapping: Xbox pads, PlayStation pads, Steam Deck,
// anything Steam Input presents as one).
//
// In a level: the left stick pulls back like the mouse drag, so the toast goes
// the opposite way (tilt sets the power), A / ✕ flips, Start / Options opens the settings. A press while the
// toast is in the air flips on landing if it is still held.
//
// Everywhere else the game's menus are plain mouse-driven DOM, and some of them
// (the main menu's toast slices, the builder's grid) are not buttons at all, so
// the stick moves a cursor instead: A / ✕ presses what is under it, B / ○ takes
// the screen's back button, the right stick scrolls. It only appears once the
// controller is used, so mouse and touch players never see it.

const BUTTON_A = 0;
const BUTTON_B = 1;
const BUTTON_START = 9;
const DPAD_UP = 12;
const DPAD_DOWN = 13;
const DPAD_LEFT = 14;
const DPAD_RIGHT = 15;

const STICK_DEADZONE = 0.2;
const STICK_FULL = 0.95; // Worn sticks may never report a full 1.0.
const CURSOR_SPEED = 1.1; // Screen heights per second at full tilt.
const SCROLL_SPEED = 900; // px per second at full tilt.
const CURSOR_POINTER_ID = 9999;

// The menus and the editor capture the pointer on press, which throws for a
// pointer the browser doesn't know about. Drags already follow the press target.
const capturePointer = Element.prototype.setPointerCapture;
Element.prototype.setPointerCapture = function setPointerCapture(pointerId) {
  if (pointerId !== CURSOR_POINTER_ID) capturePointer.call(this, pointerId);
};

// Back buttons by English label (translated at lookup), most specific first.
const BACK_LABELS = ['Close', 'Back to result', 'Back', 'Back to Shop', '← Back to Shop', 'Back to menu', 'Back to main menu'];

// Reads one stick with a round deadzone; x, y are scaled so tilt runs 0..1.
function readStick(pad, xAxis, yAxis) {
  const x = pad.axes[xAxis] || 0;
  const y = pad.axes[yAxis] || 0;
  const length = Math.hypot(x, y);
  if (length < STICK_DEADZONE) return { x: 0, y: 0, tilt: 0 };
  const tilt = Math.min(1, (length - STICK_DEADZONE) / (STICK_FULL - STICK_DEADZONE));
  return { x: (x / length) * tilt, y: (y / length) * tilt, tilt };
}

function isPressed(pad, index) {
  return Boolean(pad.buttons[index]?.pressed);
}

export class GamepadInput {
  constructor(game) {
    this.game = game;
    this.wasPressed = { a: false, b: false, start: false };
    this.flipQueued = false;
    this.inLevel = false;
    this.pressTarget = null;
    this.cursor = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    this.cursorEl = this._buildCursor();
    this.lastTime = performance.now();

    // A real mouse takes over again.
    window.addEventListener('pointermove', (event) => {
      if (event.isTrusted) this._setCursorVisible(false);
    }, true);
    requestAnimationFrame((now) => this._poll(now));
  }

  // The equipped spatula (podium-cursors.js), drawn at the controller's point
  // with the same hotspot as the mouse cursor.
  _buildCursor() {
    const cursor = document.createElement('img');
    cursor.src = getActiveCursor().src;
    cursor.alt = '';
    cursor.draggable = false;
    cursor.style.cssText = 'position:fixed; left:0; top:0; display:none; pointer-events:none; z-index:2147483647;';
    onCursorChange((active) => { cursor.src = active.src; });
    keepInFullscreenLayer(cursor);
    return cursor;
  }

  _setCursorVisible(visible) {
    this.cursorEl.style.display = visible ? 'block' : 'none';
    // The real mouse cursor stays where the mouse left it; hide it meanwhile.
    document.documentElement.classList.toggle('gamepad-cursor', visible);
  }

  _activePad() {
    for (const pad of navigator.getGamepads?.() || []) {
      if (pad?.connected && pad.axes.length >= 2 && pad.buttons.length) return pad;
    }
    return null;
  }

  // True while a level is on screen with nothing open above it.
  _isInLevel() {
    const game = this.game;
    if (game.state !== 'PLAY' || game.won || game.inMenu || game.leaderboardOpen
      || game.settingsOpen || game.levelSelectOpen) return false;
    return document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2) === game.canvas;
  }

  _poll(now) {
    requestAnimationFrame((time) => this._poll(time));
    const dt = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;
    const pad = this._activePad();
    if (!pad) {
      this._leaveLevel();
      return;
    }

    const pressed = {
      a: isPressed(pad, BUTTON_A),
      b: isPressed(pad, BUTTON_B),
      start: isPressed(pad, BUTTON_START),
    };
    const justPressed = (name) => pressed[name] && !this.wasPressed[name];
    if (justPressed('a') || justPressed('b') || justPressed('start')) {
      this.game.controllerActive = true;
      this.game._unlockAudio();
    }

    const inLevel = this._isInLevel();
    if (inLevel) this._updateLevel(pad, pressed, justPressed('a'));
    else this._updateMenu(pad, pressed, justPressed, dt);
    if (inLevel !== this.inLevel) this._onModeChange(inLevel);
    if (justPressed('start') && this.game.state === 'PLAY' && !this.game.won) this.game._toggleSettings();
    this.wasPressed = pressed;
  }

  _onModeChange(inLevel) {
    this.inLevel = inLevel;
    if (inLevel) return;
    this._leaveLevel();
    // The result screen is the one players hit constantly, so land on Next.
    const next = this.game.gameUI.winContinueBtn;
    if (this.game.won && next?.isConnected) {
      const rect = next.getBoundingClientRect();
      if (rect.width) this._moveCursor(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
  }

  _leaveLevel() {
    this.flipQueued = false;
    this.game._setControllerAim(0, 0);
  }

  _updateLevel(pad, pressed, justPressedA) {
    const game = this.game;
    this._setCursorVisible(false);
    if (this.pressTarget) this._releasePress();
    const stick = readStick(pad, 0, 1);
    if (stick.tilt > 0) game.controllerActive = true;
    game._setControllerAim(stick.x, stick.y);

    if (justPressedA) {
      if (game.ghostWatch) game._endGhostWatch();
      else if (game.launchIntroActive) game._fireStartToaster();
      else this.flipQueued = true;
    }
    if (!pressed.a) this.flipQueued = false;
    if (this.flipQueued && game.pull?.fromController && game._canLaunchFlip()) {
      this.flipQueued = false;
      game._releaseFlip();
    }
  }

  _updateMenu(pad, pressed, justPressed, dt) {
    const stick = readStick(pad, 0, 1);
    let moveX = stick.x;
    let moveY = stick.y;
    if (isPressed(pad, DPAD_LEFT)) moveX = -1;
    if (isPressed(pad, DPAD_RIGHT)) moveX = 1;
    if (isPressed(pad, DPAD_UP)) moveY = -1;
    if (isPressed(pad, DPAD_DOWN)) moveY = 1;

    if (moveX || moveY || pressed.a || justPressed('b')) {
      this.game.controllerActive = true;
      this._setCursorVisible(true);
    }
    if (moveX || moveY) {
      // Slow near the center of the stick, so small buttons are easy to hit.
      const length = Math.hypot(moveX, moveY);
      const speed = CURSOR_SPEED * window.innerHeight * (0.25 + 0.75 * Math.min(1, length)) * dt;
      this._moveCursor(this.cursor.x + (moveX / length) * speed, this.cursor.y + (moveY / length) * speed);
      this._send('pointermove', this.pressTarget || this._elementAtCursor());
    }

    const scroll = readStick(pad, 2, 3);
    if (scroll.tilt > 0) this._scroll(scroll.y * SCROLL_SPEED * dt);

    if (justPressed('a')) this._press();
    else if (!pressed.a && this.pressTarget) this._releasePress();
    else if (pressed.a && this.pressTarget?.type === 'range') this._setRangeFromCursor(this.pressTarget);
    if (justPressed('b')) this._goBack();
  }

  _moveCursor(x, y) {
    this.cursor.x = Math.max(0, Math.min(window.innerWidth - 1, x));
    this.cursor.y = Math.max(0, Math.min(window.innerHeight - 1, y));
    this.cursorEl.style.transform = `translate(${this.cursor.x - CURSOR_HOTSPOT.x}px, ${this.cursor.y - CURSOR_HOTSPOT.y}px)`;
  }

  _elementAtCursor() {
    return document.elementFromPoint(this.cursor.x, this.cursor.y);
  }

  _send(type, target) {
    if (!target) return;
    const init = {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: this.cursor.x,
      clientY: this.cursor.y,
      button: 0,
      buttons: type === 'pointerup' || type === 'mouseup' || type === 'click' ? 0 : 1,
    };
    if (type.startsWith('pointer')) target.dispatchEvent(new PointerEvent(type, { ...init, pointerId: CURSOR_POINTER_ID, pointerType: 'mouse', isPrimary: true }));
    else target.dispatchEvent(new MouseEvent(type, init));
  }

  _press() {
    const target = this._elementAtCursor();
    if (!target) return;
    this.pressTarget = target;
    this._send('pointerdown', target);
    this._send('mousedown', target);
    if (target.type === 'range') this._setRangeFromCursor(target);
    if (target.matches?.('input, textarea, select')) target.focus();
  }

  _releasePress() {
    const pressed = this.pressTarget;
    this.pressTarget = null;
    const target = this._elementAtCursor();
    this._send('pointerup', target || pressed);
    this._send('mouseup', target || pressed);
    // Like a mouse: it only counts as a click if released over the same control.
    if (target && pressed.isConnected && (target === pressed || target.contains(pressed) || pressed.contains(target))) {
      this._send('click', target);
    }
  }

  // Native sliders ignore synthetic pointer events.
  _setRangeFromCursor(slider) {
    const rect = slider.getBoundingClientRect();
    const min = Number(slider.min) || 0;
    const max = Number(slider.max) || 100;
    const share = Math.max(0, Math.min(1, (this.cursor.x - rect.left) / (rect.width || 1)));
    slider.value = String(min + (max - min) * share);
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    slider.dispatchEvent(new Event('change', { bubbles: true }));
  }

  _scroll(amount) {
    let element = this._elementAtCursor();
    while (element && element !== document.body) {
      const style = getComputedStyle(element);
      if (/(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight) {
        element.scrollTop += amount;
        return;
      }
      element = element.parentElement;
    }
  }

  _goBack() {
    pressScreenBackButton();
  }
}

// Element fullscreen (Settings → Fullscreen fullscreens #game-container) only
// shows that element's subtree, so overlays kept on <body> would vanish: move
// the element into the fullscreen element and back out with it.
export function keepInFullscreenLayer(element) {
  const place = () => {
    const parent = document.fullscreenElement || document.webkitFullscreenElement || document.body;
    if (element.parentNode !== parent) parent.appendChild(element);
  };
  document.addEventListener('fullscreenchange', place);
  document.addEventListener('webkitfullscreenchange', place);
  place();
}

// Clicks the back button of whichever screen is on top; false when there is
// none. Also used by the Android Back button (android.js).
export function pressScreenBackButton() {
  const labels = BACK_LABELS.map((label) => translateText(label));
  const buttons = [...document.querySelectorAll('button')].filter((button) => {
    if (!labels.includes(button.textContent.trim())) return false;
    if (!button.getBoundingClientRect().width) return false;
    // On small windows it may be further down a scrolling panel.
    button.scrollIntoView({ block: 'nearest' });
    const rect = button.getBoundingClientRect();
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return top === button || button.contains(top);
  });
  buttons.sort((a, b) => labels.indexOf(a.textContent.trim()) - labels.indexOf(b.textContent.trim()));
  if (!buttons[0]) return false;
  buttons[0].click();
  return true;
}
