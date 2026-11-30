// The Sauerteig Schamane — Level 80 boss. He floats out of reach above the
// arena and casts starter orbs (Orb.png spins, OrbShadow.png stays put on top
// of it). Touching him does nothing; only the clone shuffle can hurt him.
// Attacks (phase = hits taken + 1):
//   volley  – a few orbs aimed at the toast, one after another. From phase 2
//             each one splits on the floor into two orbs that skim the floor
//             to the walls (jump over them).
//   rain    – orbs fall straight down from the ceiling; a faint orb marks each
//             spot first, and one stretch of the floor always stays clear.
//   spiral  – (phase 2+) rings of orbs from his body, each ring turned a bit.
//   geyser  – (phase 2+) bubbles on the floor under the toast and a few other
//             spots, then a column of orbs shoots straight up from each.
//   wisp    – (phase 3) one big, slow orb that follows the toast for a while.
//   shuffle – after every two other attacks: he sinks into reach and splits
//             into copies. The clones show see-through for a moment, then turn
//             as solid as him, and the copies swap places (every shuffle of
//             the fight faster than the last), then hold still. Touching the real one
//             hits him; touching a clone pops it and the next attack starts at
//             once (lost time, no death). Waiting too long: every copy fires
//             an orb and the next attack starts. From phase 2 the copies also
//             shoot while they wait.

const MAX_HP = 3;
// SauerteigSchamane.png: 1024² sprite, art spans u 1–1009, v 9–944.
const DRAW_SIZE = 176;
const K = DRAW_SIZE / 210;
const SPRITE_CENTER_U = 505 / 1024;
const SPRITE_FEET_V = 944 / 1024;
const BODY_H = (935 / 1024) * DRAW_SIZE;
// Touch box around the bread (cape and staff left out), relative to his feet.
const HIT = { x0: -80 * K, x1: 80 * K, y0: -178 * K, y1: -8 * K };
// The swirl at the top of his staff (unmirrored), relative to his feet.
const STAFF_TIP = { x: -88 * K, y: -110 * K };
// Feet height while casting: the toast jumps at most ~263 px, so it can't
// reach him from the floor (540) up here.
const HIGH_Y = 238;
// Feet height of the copies during the shuffle: low enough to jump into,
// high enough that the toast can roll under them on the floor.
const LOW_OFFSET = 70;
const BOB = 6;

const ORB_R = 15;
const ORB_DRAW = 44;
const WISP_R = 26;
const WISP_DRAW = 74;
const ORB_SPIN = 7;
const CAST_TIME = 0.55;
const RAIN_WARNING = 0.55;
const RAIN_SAFE_GAP_HALF = 90;
const GEYSER_WARNING = 0.9;
const SKIM_SPEED = 250;

// Per phase: copies, swaps, pick window.
const SHUFFLE = [
  { copies: 3, swaps: 3, pick: 5 },
  { copies: 4, swaps: 5, pick: 4.5 },
  { copies: 4, swaps: 7, pick: 4 },
];
const SPLIT_TIME = 0.8;
// The clones show see-through for this long after the split, then turn solid
// like him before the swaps start: from there on the player has to follow him.
const CLONE_REVEAL_ALPHA = 0.45;
const REVEAL_TIME = 0.8;
const SOLIDIFY_TIME = 0.4;
// Seconds per swap: every shuffle of the fight is faster than the one before.
const SWAP_TIME_FIRST = 0.75;
const SWAP_TIME_FACTOR = 0.82;
const SWAP_TIME_MIN = 0.26;

const FLOUR_COLORS = ['#f4efe4', '#e9e0cc', '#fffaf0'];
const MAGIC_COLORS = ['#c98bff', '#f0d6ff', '#ffe9a8'];

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function ease(t) { return t * t * (3 - 2 * t); }
function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
function circleHitsRect(cx, cy, r, rect) {
  const nx = clamp(cx, rect.x, rect.x + rect.w);
  const ny = clamp(cy, rect.y, rect.y + rect.h);
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}
const ready = (im) => im && im.complete && im.naturalWidth > 0;

export class SauerteigSchamane {
  constructor({ x, w, floorY, triggerX }) {
    this.arena = { x, w, floorY, triggerX };
    this.reset();
  }

  reset() {
    const a = this.arena;
    this.active = false;
    this.defeated = false;
    this.hp = MAX_HP;
    this.maxHp = MAX_HP;
    this.x = a.x + a.w / 2;
    this.y = HIGH_Y;
    this.vy = 0;
    this.state = 'dormant';
    this.timer = 0;
    this.facing = -1;
    this.alpha = 0;
    this.squash = 1;
    this.flash = 0;
    this.glow = 0;
    this.bobPhase = 0;
    this.glide = null;
    this.attack = null;
    this.lastAttack = null;
    this.attacksSinceShuffle = 0;
    this.left = 0;
    this.shotTimer = 0;
    this.spiralTurn = 0;
    this.orbs = [];
    this.rainMarks = [];
    this.geysers = [];
    this.copies = [];
    this.swap = null;
    this.swapsLeft = 0;
    this.shuffleCount = 0;
    this.safeGapX = 0;
    this.particles = [];
    this.hudKey = '';
    this.wasPastTrigger = false;
    this.clock = 0;
  }

  get hits() { return MAX_HP - this.hp; }
  get speed() { return 1 + this.hits * 0.14; }
  get phase() { return this.hits + 1; }
  get centerX() { return this.arena.x + this.arena.w / 2; }
  get minX() { return this.arena.x + 110; }
  get maxX() { return this.arena.x + this.arena.w - 110; }
  get lowY() { return this.arena.floorY - LOW_OFFSET; }
  get shuffleRules() { return SHUFFLE[clamp(this.hits, 0, SHUFFLE.length - 1)]; }

  _syncGateSaws(game) {
    const level = game.level;
    const room = level?.breadcutterRoom;
    if (!level?.bossGateSaws || !room?.bossGateRoom) return;
    level.breadcutters = level.bossGateSaws;
    room.active = this.active && !this.defeated;
  }

  // His voice (BOSS_VOICES.schamane in audio.js: intro, cast, split, shuffle,
  // swap, damage, mock); his fall still borrows the Brioche Baron's landing.
  _sfx(game, name) {
    const audio = game.audioManager;
    if (audio?.playBossVoice?.('schamane', name)) return;
    audio?.playBossSfx?.(name);
  }

  _canKill(game) {
    const t = game.toast;
    return Boolean(t && !t.burning && !t.hidden && !game.won && !game.launchIntroActive);
  }

  _bodyCenter(x = this.x, y = this.y) {
    return { x, y: y - BODY_H * 0.5 };
  }

  _staffTip() {
    return { x: this.x + STAFF_TIP.x * this.facing, y: this.y + STAFF_TIP.y };
  }

  _touchRect(x, y) {
    return { x: x + HIT.x0, y: y + HIT.y0, w: HIT.x1 - HIT.x0, h: HIT.y1 - HIT.y0 };
  }

  // ---- particles -------------------------------------------------------

  _puff(x, y, count, spread = 60, colors = FLOUR_COLORS, power = 1) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (40 + Math.random() * 160) * power;
      this.particles.push({
        x: x + (Math.random() - 0.5) * spread,
        y: y + (Math.random() - 0.5) * spread * 0.6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        r: 3 + Math.random() * 5,
        life: 0.6 + Math.random() * 0.5,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  _sparkle(x, y, count = 1, spread = 30) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * spread,
        y: y + (Math.random() - 0.5) * spread,
        vx: (Math.random() - 0.5) * 40,
        vy: -30 - Math.random() * 50,
        r: 1.5 + Math.random() * 2,
        life: 0.4 + Math.random() * 0.3,
        color: MAGIC_COLORS[Math.floor(Math.random() * MAGIC_COLORS.length)],
        spark: true,
      });
    }
  }

  // ---- orbs ------------------------------------------------------------

  _orb(x, y, vx, vy, extra = {}) {
    this.orbs.push({
      x, y, vx, vy,
      r: ORB_R,
      size: ORB_DRAW,
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() < 0.5 ? -1 : 1) * ORB_SPIN,
      grow: 0,
      ...extra,
    });
  }

  _aimedOrb(from, toast, speed, extra) {
    const tx = toast?.x ?? this.centerX;
    const ty = toast?.y ?? this.arena.floorY - 20;
    const d = Math.hypot(tx - from.x, ty - from.y) || 1;
    this._orb(from.x, from.y, ((tx - from.x) / d) * speed, ((ty - from.y) / d) * speed, extra);
  }

  _popOrb(o, i) {
    this._puff(o.x, o.y, 5, 14, MAGIC_COLORS, 0.6);
    this.orbs.splice(i, 1);
  }

  _updateOrbs(dt, game) {
    const a = this.arena;
    const toast = game.toast;
    const canKill = this._canKill(game);
    const toastRect = canKill ? game._getToastAABB() : null;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.grow = Math.min(1, o.grow + dt * 6);
      o.rot += o.spin * dt;
      if (o.wisp) {
        // Steers toward the toast at a limited turn rate.
        o.life -= dt;
        if (toast) {
          const want = Math.atan2(toast.y - o.y, toast.x - o.x);
          const have = Math.atan2(o.vy, o.vx);
          let turn = want - have;
          while (turn > Math.PI) turn -= Math.PI * 2;
          while (turn < -Math.PI) turn += Math.PI * 2;
          const angle = have + clamp(turn, -2.1 * dt, 2.1 * dt);
          const speed = Math.hypot(o.vx, o.vy);
          o.vx = Math.cos(angle) * speed;
          o.vy = Math.sin(angle) * speed;
        }
        if (Math.random() < dt * 20) this._sparkle(o.x, o.y, 1, o.r);
        if (o.life <= 0) { this._popOrb(o, i); continue; }
      }
      o.x += o.vx * dt;
      o.y += o.vy * dt;

      if (toastRect && circleHitsRect(o.x, o.y, o.r * 0.9, toastRect)) {
        this._popOrb(o, i);
        game._startHazardDeathAnimation('knock', toast.x >= o.x ? 1 : -1);
        continue;
      }
      if (o.skim) {
        if (o.x < a.x + o.r || o.x > a.x + a.w - o.r) this._popOrb(o, i);
        continue;
      }
      if (o.y + o.r >= a.floorY && o.vy > 0) {
        if (o.split) {
          // Splits into two orbs skimming the floor toward the walls.
          for (const dir of [-1, 1]) {
            this._orb(o.x, a.floorY - ORB_R, dir * SKIM_SPEED * Math.min(this.speed, 1.2), 0, { skim: true, grow: 1 });
          }
        }
        this._popOrb(o, i);
        continue;
      }
      if (o.x < a.x - 40 || o.x > a.x + a.w + 40 || o.y < -120) this.orbs.splice(i, 1);
    }
  }

  // ---- attacks ---------------------------------------------------------

  _chooseAttack() {
    if (this.attacksSinceShuffle >= 2) {
      this.attacksSinceShuffle = 0;
      this.lastAttack = 'shuffle';
      return 'shuffle';
    }
    const pool = ['volley', 'rain'];
    if (this.phase >= 2) pool.push('spiral', 'geyser');
    if (this.phase >= 3) pool.push('wisp');
    const options = pool.filter((id) => id !== this.lastAttack);
    const pick = options[Math.floor(Math.random() * options.length)];
    this.attacksSinceShuffle++;
    this.lastAttack = pick;
    return pick;
  }

  // Raises his staff; the attack goes off when the charge is full.
  _startCast(attack = this._chooseAttack()) {
    this.attack = attack;
    this.state = 'cast';
    this.timer = CAST_TIME / this.speed;
    this.glide = null;
  }

  _fireAttack(game) {
    const a = this.arena;
    const toast = game.toast;
    this._sfx(game, 'cast');
    switch (this.attack) {
      case 'volley':
        this.state = 'volley';
        this.left = 2 + this.phase;
        this.shotTimer = 0;
        break;
      case 'rain':
        this.state = 'rain';
        this.left = 8 + this.hits * 3;
        this.shotTimer = 0;
        this.safeGapX = a.x + 140 + Math.random() * (a.w - 280);
        break;
      case 'spiral':
        this.state = 'spiral';
        this.left = 3 + this.hits;
        this.shotTimer = 0;
        this.spiralTurn = Math.random() * Math.PI;
        break;
      case 'geyser': {
        this.state = 'geyser';
        const xs = [clamp(toast?.x ?? this.centerX, a.x + 40, a.x + a.w - 40)];
        const extra = 1 + Math.floor(Math.random() * 2) + (this.phase >= 3 ? 1 : 0);
        for (let tries = 0; xs.length < extra + 1 && tries < 40; tries++) {
          const x = a.x + 40 + Math.random() * (a.w - 80);
          if (xs.every((other) => Math.abs(other - x) > 170)) xs.push(x);
        }
        this.geysers = xs.map((x) => ({ x, warn: GEYSER_WARNING / Math.sqrt(this.speed), shots: 4, shotTimer: 0 }));
        break;
      }
      case 'wisp': {
        this.state = 'wisp';
        const c = this._bodyCenter();
        this._orb(c.x + this.facing * 50, c.y, this.facing * 170, 60, {
          wisp: true, r: WISP_R, size: WISP_DRAW, life: 5.5, spin: this.facing * 4,
        });
        this.timer = 1.2;
        break;
      }
      case 'shuffle':
        this._startShuffle(game);
        break;
      default:
        this._toIdle();
    }
  }

  _toIdle(wait = 0.8) {
    this.state = 'idle';
    this.timer = wait / this.speed;
    // Drifts somewhere else over the arena while he waits.
    let to = this.minX + Math.random() * (this.maxX - this.minX);
    if (Math.abs(to - this.x) < 160) to = this.x < this.centerX ? Math.min(this.maxX, this.x + 260) : Math.max(this.minX, this.x - 260);
    this.glide = { from: this.x, to, t: 0, d: this.timer };
  }

  _spawnRainMark() {
    const a = this.arena;
    let x = a.x + ORB_R + Math.random() * (a.w - ORB_R * 2);
    const edge = RAIN_SAFE_GAP_HALF + ORB_R;
    if (Math.abs(x - this.safeGapX) < edge) {
      const left = this.safeGapX - edge;
      const right = this.safeGapX + edge;
      x = (x < this.safeGapX && left > a.x + ORB_R) || right > a.x + a.w - ORB_R ? left : right;
    }
    this.rainMarks.push({ x, warn: RAIN_WARNING });
  }

  _updateRainAndGeysers(dt) {
    for (let i = this.rainMarks.length - 1; i >= 0; i--) {
      const m = this.rainMarks[i];
      m.warn -= dt;
      if (m.warn <= 0) {
        this._orb(m.x, -ORB_R, 0, 360 * Math.min(this.speed, 1.25), { grow: 1 });
        this.rainMarks.splice(i, 1);
      }
    }
    const floor = this.arena.floorY;
    for (let i = this.geysers.length - 1; i >= 0; i--) {
      const g = this.geysers[i];
      if (g.warn > 0) {
        g.warn -= dt;
        if (Math.random() < dt * 25) this._sparkle(g.x, floor - 6, 1, 40);
        continue;
      }
      g.shotTimer -= dt;
      if (g.shotTimer <= 0 && g.shots > 0) {
        g.shots--;
        g.shotTimer = 0.08;
        this._orb(g.x + (Math.random() - 0.5) * 6, floor - ORB_R, 0, -720, { grow: 1 });
      }
      if (g.shots <= 0) this.geysers.splice(i, 1);
    }
  }

  // ---- shuffle ---------------------------------------------------------

  _slotXs(n) {
    const a = this.arena;
    const margin = 120;
    const span = a.w - margin * 2;
    return Array.from({ length: n }, (_, i) => a.x + margin + (n === 1 ? span / 2 : (span * i) / (n - 1)));
  }

  _startShuffle(game) {
    const rules = this.shuffleRules;
    const xs = this._slotXs(rules.copies);
    const realSlot = Math.floor(Math.random() * xs.length);
    this.copies = xs.map((x, slot) => ({
      real: slot === realSlot,
      fromX: this.x,
      fromY: this.y,
      x: this.x,
      y: this.y,
      slotX: x,
      alpha: slot === realSlot ? 1 : 0,
      targetAlpha: slot === realSlot ? 1 : CLONE_REVEAL_ALPHA,
      bobPhase: Math.random() * Math.PI * 2,
      arc: 0,
      gone: false,
    }));
    this.state = 'split';
    this.shuffleCount++;
    this.timer = SPLIT_TIME;
    this.swapsLeft = rules.swaps;
    this.swap = null;
    this._puff(this.x, this.y - BODY_H / 2, 14, 80, MAGIC_COLORS, 0.8);
    this._sfx(game, 'split');
  }

  _realCopy() {
    return this.copies.find((c) => c.real);
  }

  _nextSwap(game) {
    const n = this.copies.length;
    const i = Math.floor(Math.random() * n);
    let j = Math.floor(Math.random() * (n - 1));
    if (j >= i) j++;
    // Mostly neighbours, sometimes across the arena.
    if (Math.random() < 0.65) j = i + 1 < n ? i + 1 : i - 1;
    const up = Math.random() < 0.5;
    this.swap = {
      a: this.copies[i], b: this.copies[j],
      ax: this.copies[i].x, bx: this.copies[j].x,
      t: 0, d: this._swapTime(),
      up,
    };
    this._sfx(game, 'swap');
  }

  _endShuffle(game, { burst = false } = {}) {
    const toast = game.toast;
    for (const c of this.copies) {
      if (c.gone) continue;
      if (burst) this._aimedOrb(this._bodyCenter(c.x, c.y), toast, 300 * Math.min(this.speed, 1.2));
      this._puff(c.x, c.y - BODY_H / 2, c.real ? 10 : 8, 70);
    }
    this.copies = [];
    this.swap = null;
    // He reappears up high and goes straight into the next attack.
    this.x = clamp(this.centerX + (Math.random() - 0.5) * 400, this.minX, this.maxX);
    this.y = HIGH_Y;
    this.alpha = 0;
    this._startCast();
    this.timer += 0.25;
  }

  _pickCopy(game, copy) {
    if (copy.real) {
      this._hit(game, copy);
      return;
    }
    // A clone: pops into flour, and the fight moves on without him.
    copy.gone = true;
    this._sfx(game, 'mock');
    this._puff(copy.x, copy.y - BODY_H / 2, 22, 90, FLOUR_COLORS, 1.1);
    game.shake = Math.max(game.shake || 0, 4);
    this._endShuffle(game);
  }

  _swapTime() {
    return Math.max(SWAP_TIME_MIN, SWAP_TIME_FIRST * SWAP_TIME_FACTOR ** (this.shuffleCount - 1));
  }

  _updateCopies(dt, game) {
    const rules = this.shuffleRules;
    for (const c of this.copies) c.alpha = lerp(c.alpha, c.targetAlpha, Math.min(1, dt * 8));
    if (this.state === 'split') {
      this.timer -= dt;
      const p = ease(clamp(1 - this.timer / SPLIT_TIME, 0, 1));
      for (const c of this.copies) {
        c.x = lerp(c.fromX, c.slotX, p);
        c.y = lerp(c.fromY, this.lowY, p) - Math.sin(p * Math.PI) * 40;
      }
      if (this.timer <= 0) {
        this.state = 'reveal';
        this.timer = REVEAL_TIME;
      }
    } else if (this.state === 'reveal') {
      // Last look at which one he is; then the clones turn as solid as him.
      this.timer -= dt;
      if (this.timer <= 0) {
        for (const c of this.copies) c.targetAlpha = 1;
        this._sfx(game, 'shuffle');
        this.state = 'shuffling';
        this.timer = SOLIDIFY_TIME;
      }
    } else if (this.state === 'shuffling') {
      if (!this.swap) {
        this.timer -= dt;
        if (this.timer <= 0) {
          if (this.swapsLeft <= 0) {
            this.state = 'pick';
            this.timer = rules.pick;
            this.shotTimer = 1.2;
          } else {
            this.swapsLeft--;
            this._nextSwap(game);
          }
        }
      } else {
        const s = this.swap;
        s.t += dt;
        const p = ease(clamp(s.t / s.d, 0, 1));
        const lift = Math.sin(p * Math.PI);
        s.a.x = lerp(s.ax, s.bx, p);
        s.b.x = lerp(s.bx, s.ax, p);
        s.a.arc = (s.up ? -70 : 30) * lift;
        s.b.arc = (s.up ? 30 : -70) * lift;
        if (s.t >= s.d) {
          s.a.arc = 0;
          s.b.arc = 0;
          this.swap = null;
          this.timer = 0.08;
        }
      }
    } else if (this.state === 'pick') {
      this.timer -= dt;
      // From phase 2 the copies shoot while they wait.
      if (this.phase >= 2) {
        this.shotTimer -= dt;
        if (this.shotTimer <= 0) {
          const live = this.copies.filter((c) => !c.gone);
          const c = live[Math.floor(Math.random() * live.length)];
          if (c) this._aimedOrb(this._bodyCenter(c.x, c.y), game.toast, 280);
          this.shotTimer = 1.1 / this.speed;
        }
      }
      if (this.timer <= 0) {
        this._endShuffle(game, { burst: true });
        return;
      }
      if (!this._canKill(game)) return;
      const toast = game.toast;
      const toastRect = game._getToastAABB();
      let best = null;
      let bestD = Infinity;
      for (const c of this.copies) {
        if (c.gone || !overlap(toastRect, this._touchRect(c.x, this._copyY(c)))) continue;
        const d = Math.abs(c.x - toast.x);
        if (d < bestD) { best = c; bestD = d; }
      }
      if (best) this._pickCopy(game, best);
    }
    const real = this._realCopy();
    if (real) {
      this.x = real.x;
      this.y = real.y;
    }
  }

  _copyY(c) {
    return c.y + c.arc + Math.sin(this.clock * 2.4 + c.bobPhase) * BOB;
  }

  // ---- damage ----------------------------------------------------------

  _hit(game, copy) {
    this.hp--;
    this.flash = 0.6;
    this.squash = 0.8;
    game.shake = Math.max(game.shake || 0, 12);
    this._sfx(game, 'damage');
    this.x = copy.x;
    this.y = this._copyY(copy);
    for (const c of this.copies) {
      if (!c.real) this._puff(c.x, c.y - BODY_H / 2, 10, 70);
    }
    this.copies = [];
    this.swap = null;
    this.alpha = 1;
    this._puff(this.x, this.y - BODY_H / 2, 24, 90, FLOUR_COLORS, 1.3);
    for (let i = this.orbs.length - 1; i >= 0; i--) this._popOrb(this.orbs[i], i);
    this.rainMarks = [];
    this.geysers = [];

    // The toast bounces back off his crust.
    const t = game.toast;
    if (t && !t.burning) {
      const away = t.x < this.x ? -1 : 1;
      Object.assign(t, {
        vx: away * 380, vy: -520, angVel: away * 9,
        resting: false, onGround: false, settling: false, settleGroundSolid: null,
      });
    }

    if (this.hp <= 0) {
      this.defeated = true;
      this.state = 'defeated';
      this.timer = 2;
      this.vy = -200;
      return;
    }
    this.state = 'hurt';
    this.timer = 1.1;
    this.hurtFromY = this.y;
  }

  // ---- main update -----------------------------------------------------

  update(dt, game) {
    this.clock += dt;
    game.audioManager?.preloadBossVoices?.('schamane');
    const toast = game.toast;
    const a = this.arena;

    if (!this.active && !this.defeated && toast && !game.launchIntroActive) {
      const past = toast.x >= a.triggerX;
      if (past && !this.wasPastTrigger) {
        this.active = true;
        this.state = 'intro';
        this.timer = 1.2;
        this.x = this.centerX + 160;
        this.y = HIGH_Y;
        this.alpha = 0;
        this._sfx(game, 'intro');
      }
      this.wasPastTrigger = past;
    }

    this.squash = lerp(this.squash, 1, Math.min(1, dt * 8));
    this.flash = Math.max(0, this.flash - dt);
    this._updateOrbs(dt, game);
    this._updateRainAndGeysers(dt);
    this._updateParticles(dt);
    this._syncGateSaws(game);

    if (!this.active) return;
    if (toast && this.state !== 'defeated') this.facing = toast.x >= this.x ? 1 : -1;
    if (!['split', 'reveal', 'shuffling', 'pick'].includes(this.state)) this.alpha = Math.min(1, this.alpha + dt * 3);
    this.glow = Math.max(0, this.glow - dt * 2.5);

    switch (this.state) {
      case 'intro':
        this.timer -= dt;
        if (Math.random() < dt * 40) this._sparkle(this.x, this.y - BODY_H / 2, 1, 160);
        if (this.timer <= 0) this._toIdle(0.6);
        break;
      case 'idle': {
        this.timer -= dt;
        const g = this.glide;
        if (g) {
          g.t += dt;
          this.x = lerp(g.from, g.to, ease(clamp(g.t / g.d, 0, 1)));
        }
        if (this.timer <= 0) this._startCast();
        break;
      }
      case 'cast': {
        this.timer -= dt;
        this.glow = Math.min(1, this.glow + dt * 4);
        if (Math.random() < dt * 30) {
          const tip = this._staffTip();
          this._sparkle(tip.x, tip.y, 1, 24);
        }
        if (this.timer <= 0) this._fireAttack(game);
        break;
      }
      case 'volley':
        this.glow = 0.7;
        this.shotTimer -= dt;
        if (this.shotTimer <= 0 && this.left > 0) {
          this.left--;
          this.shotTimer = 0.4 / this.speed;
          const c = this._bodyCenter();
          this._aimedOrb({ x: c.x + this.facing * 50, y: c.y }, toast, 330 * Math.min(this.speed, 1.25), { split: this.phase >= 2 });
          this.squash = 0.92;
        }
        if (this.left <= 0 && this.shotTimer <= 0) this._toIdle();
        break;
      case 'rain':
        this.glow = 0.7;
        this.shotTimer -= dt;
        if (this.shotTimer <= 0 && this.left > 0) {
          this.left--;
          this.shotTimer = 0.32 / this.speed;
          this._spawnRainMark();
        }
        if (this.left <= 0 && this.rainMarks.length === 0) this._toIdle(0.6);
        break;
      case 'spiral':
        this.glow = 0.8;
        this.shotTimer -= dt;
        if (this.shotTimer <= 0 && this.left > 0) {
          this.left--;
          this.shotTimer = 0.75 / this.speed;
          const c = this._bodyCenter();
          const n = 8;
          for (let k = 0; k < n; k++) {
            const ang = this.spiralTurn + (k / n) * Math.PI * 2;
            this._orb(c.x + Math.cos(ang) * 40, c.y + Math.sin(ang) * 40, Math.cos(ang) * 200, Math.sin(ang) * 200);
          }
          this.spiralTurn += Math.PI / n;
          this.squash = 1.08;
        }
        if (this.left <= 0 && this.shotTimer <= 0) this._toIdle();
        break;
      case 'geyser':
        this.glow = 0.7;
        if (this.geysers.length === 0) this._toIdle(0.5);
        break;
      case 'wisp':
        // Drifts while his wisp hunts; the next attack waits until it fizzles.
        this.timer -= dt;
        this.x = clamp(this.x + Math.sin(this.clock * 0.8) * 40 * dt, this.minX, this.maxX);
        if (this.timer <= 0 && !this.orbs.some((o) => o.wisp)) this._toIdle(0.4);
        break;
      case 'split':
      case 'reveal':
      case 'shuffling':
      case 'pick':
        this._updateCopies(dt, game);
        break;
      case 'hurt': {
        // Floats back up, wobbling.
        this.timer -= dt;
        const p = ease(clamp(1 - this.timer / 1.1, 0, 1));
        this.y = lerp(this.hurtFromY, HIGH_Y, p);
        this.squash = 1 + Math.sin(this.clock * 40) * 0.04 * clamp(this.timer, 0, 1);
        if (this.timer <= 0) {
          this.y = HIGH_Y;
          this._toIdle(0.5);
        }
        break;
      }
      case 'defeated': {
        // Drops to the floor and crumbles into flour.
        this.timer -= dt;
        this.vy += 1400 * dt;
        this.y = Math.min(a.floorY, this.y + this.vy * dt);
        if (this.y >= a.floorY && this.vy > 0) {
          if (this.vy > 300) {
            game.shake = Math.max(game.shake || 0, 10);
            this._puff(this.x, a.floorY - 10, 18, 140);
            this._sfx(game, 'landing');
          }
          this.vy = 0;
        }
        this.squash = 1 + Math.sin(this.clock * 50) * 0.03 * clamp(this.timer, 0, 1);
        if (Math.random() < dt * 25) this._puff(this.x + (Math.random() - 0.5) * 150, this.y - Math.random() * BODY_H, 1, 10);
        this.alpha = clamp(this.timer / 0.7, 0, 1);
        if (this.timer <= 0) {
          this.active = false;
          this._puff(this.x, this.y - BODY_H / 2, 40, 160, FLOUR_COLORS, 1.4);
        }
        break;
      }
      default:
        break;
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      // Flour drifts and slows; sparks float up.
      p.vx *= 1 - Math.min(1, dt * 2.5);
      p.vy = p.spark ? p.vy : p.vy * (1 - Math.min(1, dt * 2.5)) + 120 * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  getHud() {
    if (this.state === 'defeated' && this.active) return { text: 'THE SCHAMANE FALLS!', sub: '' };
    if (this.defeated) return { text: 'SCHAMANE DEFEATED — REACH THE TOASTER', sub: '' };
    if (!this.active) return { text: 'BOSS: THE SAUERTEIG SCHAMANE', sub: '' };
    if (this.state === 'cast') {
      return { text: {
        volley: 'STARTER ORBS!',
        rain: 'WATCH THE CEILING!',
        spiral: 'ORB SPIRAL!',
        geyser: 'WATCH THE FLOOR!',
        wisp: 'A WISP IS COMING!',
        shuffle: 'HE IS SPLITTING!',
      }[this.attack] || 'HE IS CASTING!', sub: '' };
    }
    const text = {
      intro: 'THE SAUERTEIG SCHAMANE',
      volley: 'DODGE THE ORBS!',
      rain: 'FIND THE GAP!',
      spiral: 'SLIP THROUGH THE RINGS!',
      geyser: 'GET OFF THE BUBBLES!',
      wisp: 'KEEP MOVING!',
      split: 'REMEMBER WHICH ONE HE IS!',
      reveal: 'REMEMBER WHICH ONE HE IS!',
      shuffling: 'KEEP YOUR EYE ON HIM!',
      pick: 'HIT THE REAL ONE!',
      hurt: 'HIS CRUST IS CRACKING!',
    }[this.state] || 'THE SAUERTEIG SCHAMANE';
    return { text, sub: '' };
  }

  // ---- drawing ---------------------------------------------------------

  _drawShadow(ctx, camX, x, feetY, alpha) {
    const floor = this.arena.floorY;
    const height = clamp((floor - feetY) / (floor - HIGH_Y), 0, 1);
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.28 - height * 0.14) * alpha})`;
    ctx.beginPath();
    ctx.ellipse(x - camX, floor - 2, 70 - height * 25, 9 - height * 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawSprite(ctx, camX, img, x, feetY, alpha, flash = false) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x - camX, feetY);
    ctx.scale(this.facing / this.squash, this.squash);
    if (flash) ctx.filter = 'brightness(2.2)';
    if (ready(img)) {
      ctx.drawImage(img, -SPRITE_CENTER_U * DRAW_SIZE, -SPRITE_FEET_V * DRAW_SIZE, DRAW_SIZE, DRAW_SIZE);
    } else {
      ctx.fillStyle = '#b46a3a';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, -BODY_H / 2, 95 * K, BODY_H / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawOrb(ctx, camX, o, img, shadowImg) {
    const s = o.size * (0.4 + 0.6 * o.grow);
    ctx.save();
    ctx.translate(o.x - camX, o.y);
    if (o.wisp) {
      // A soft glow so the hunting orb stands out.
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.9);
      g.addColorStop(0, 'rgba(210, 150, 255, 0.45)');
      g.addColorStop(1, 'rgba(210, 150, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(-s, -s, s * 2, s * 2);
    }
    ctx.save();
    ctx.rotate(o.rot);
    if (ready(img)) ctx.drawImage(img, -s / 2, -s / 2, s, s);
    else {
      ctx.fillStyle = '#c8a26a';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, s / 2 - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    // The shading stays put while the orb spins under it.
    if (ready(shadowImg)) ctx.drawImage(shadowImg, -s / 2, -s / 2, s, s);
    ctx.restore();
  }

  draw(ctx, camX, images = {}) {
    const floor = this.arena.floorY;
    const img = images.bossSchamane;

    // Geyser warnings: starter bubbling on the floor.
    for (const g of this.geysers) {
      if (g.warn <= 0) continue;
      const k = 1 - g.warn / GEYSER_WARNING;
      const pulse = 0.55 + 0.45 * Math.sin(this.clock * 18);
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.35 * pulse;
      ctx.fillStyle = '#c98bff';
      ctx.beginPath();
      ctx.ellipse(g.x - camX, floor - 2, 18 + 14 * k, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#f3e8d2';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) {
        const bx = g.x - camX + Math.sin(this.clock * 7 + i * 1.9) * 16;
        const by = floor - 6 - ((this.clock * 40 + i * 9) % (12 + 18 * k));
        ctx.beginPath();
        ctx.arc(bx, by, 3 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Rain warnings: a faint orb at the ceiling.
    for (const m of this.rainMarks) {
      const k = 1 - m.warn / RAIN_WARNING;
      ctx.save();
      ctx.globalAlpha = 0.15 + 0.3 * k;
      this._drawOrb(ctx, camX, { x: m.x, y: 18, size: ORB_DRAW * 0.8, grow: 1, rot: this.clock * 3 }, images.bossSchamaneOrb, images.bossSchamaneOrbShadow);
      ctx.restore();
    }

    if (this.active) {
      if (this.copies.length) {
        // Clones first, the real one on top.
        const sorted = [...this.copies].filter((c) => !c.gone).sort((p, q) => Number(p.real) - Number(q.real));
        for (const c of sorted) this._drawShadow(ctx, camX, c.x, this._copyY(c), c.alpha);
        for (const c of sorted) this._drawSprite(ctx, camX, img, c.x, this._copyY(c), c.alpha);
      } else {
        const bob = ['defeated'].includes(this.state) ? 0 : Math.sin(this.clock * 2.4) * BOB;
        const feetY = this.y + bob;
        this._drawShadow(ctx, camX, this.x, feetY, this.alpha);
        const flashing = this.flash > 0 && Math.floor(this.flash * 20) % 2 === 0;
        this._drawSprite(ctx, camX, img, this.x, feetY, this.alpha, flashing);
        // Glow on the staff swirl while he casts.
        if (this.glow > 0 && this.state !== 'defeated') {
          const tip = this._staffTip();
          const r = 14 + this.glow * 22 + Math.sin(this.clock * 30) * 2;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(tip.x - camX, tip.y + bob, 0, tip.x - camX, tip.y + bob, r);
          g.addColorStop(0, `rgba(255, 245, 220, ${this.glow})`);
          g.addColorStop(0.4, `rgba(200, 120, 255, ${0.7 * this.glow})`);
          g.addColorStop(1, 'rgba(200, 120, 255, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(tip.x - camX, tip.y + bob, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    for (const o of this.orbs) this._drawOrb(ctx, camX, o, images.bossSchamaneOrb, images.bossSchamaneOrbShadow);

    ctx.save();
    for (const p of this.particles) {
      ctx.globalAlpha = clamp(p.life * 2, 0, 1) * (p.spark ? 1 : 0.8);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - camX, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
