export class InputController {
  constructor(canvas, { getPosition, onDown, onMove, onUp }) {
    this.canvas = canvas;
    this.getPosition = getPosition;
    this.onDown = onDown;
    this.onMove = onMove;
    this.onUp = onUp;

    canvas.addEventListener('pointerdown', this._handleDown, { passive: false });
    canvas.addEventListener('pointermove', this._handleMove, { passive: false });
    canvas.addEventListener('pointerup', this._handleUp, { passive: false });
    canvas.addEventListener('pointercancel', this._handleUp, { passive: false });
    canvas.addEventListener('pointerleave', this._handleLeave, { passive: false });
  }

  _handleDown = (event) => {
    event.preventDefault();
    this.onDown(event, this.getPosition(event));
  };

  _handleMove = (event) => {
    if (!this.onMove) return;
    event.preventDefault();
    this.onMove(event, this.getPosition(event));
  };

  _handleUp = (event) => {
    if (!this.onUp) return;
    event.preventDefault();
    this.onUp(event, this.getPosition(event));
  };

  _handleLeave = (event) => {
    if (this.onUp) this.onUp(event, this.getPosition(event));
  };

  destroy() {
    this.canvas.removeEventListener('pointerdown', this._handleDown);
    this.canvas.removeEventListener('pointermove', this._handleMove);
    this.canvas.removeEventListener('pointerup', this._handleUp);
    this.canvas.removeEventListener('pointercancel', this._handleUp);
    this.canvas.removeEventListener('pointerleave', this._handleLeave);
  }
}
