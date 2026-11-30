// The Brioche Baron — Level 20 boss.
// Basic behaviour: small hops that follow the toast.
// Attacks:
//   shock – hops to the arena center, big jump, landing sends two ground
//           shockwaves outward that must be jumped over.
//   dive  – hops to one side of the arena, then dives at the toast and lies
//           on his back (stunned). Landing on him while stunned deals damage.
//   rain  – leaps off screen and rains small brioche buns over the arena,
//           then slams back down where the toast was. (Uncommon.)
// Any contact with the Baron, a shockwave or a bun destroys the toast.

const BODY_W = 100;
const BODY_H = 160;
const LYING_W = 165;
const LYING_H = 92;
const DRAW_SIZE = 200;
const OFFSCREEN_Y = -440;
const MAX_HP = 3;
// Vertical sprite offset; smaller = drawn higher.
const DRAW_OFFSET_Y = 8;
// Half-width of the bun-free gap during the brioche rain.
const SAFE_GAP_HALF = 90;
// Seconds between buns (divided by the phase speed) and every how many-th bun
// aims at the toast. Thinned out after playtesters found the rain too hard
// for the first boss (was 0.24 s and every 3rd).
const BUN_INTERVAL = 0.36;
const BUN_TARGET_EVERY = 4;
// Shockwave crumb particles: brioche crust and crumb tones.
const CRUMB_G = 1400;
// Shockwave look: 'filled' = a travelling wave silhouette filled with brioche crumbs,
//                 'crest'  = the original ground-burst crumbs kicked into a hump,
//                 'sine'   = crumbs laid out along a rippling wave line.
// Keep the original style selectable for an easy side-by-side comparison.
export const SHOCKWAVE_STYLE = 'crest';
const BRIOCHE_COLORS = ['#7a3410', '#a8521c', '#c9752e', '#e3a24a', '#f4cc7a', '#fbe3a8'];
const STAR_IMG = new Image();
STAR_IMG.src = 'assets/bosses/briochebaron/star.png';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
function waveFillHeight(distance, length, maxHeight) {
  if (length <= 0 || distance < 0 || distance > length) return 0;
  return maxHeight * Math.sqrt(Math.max(0, 1 - distance / length));
}
function waveParticleNoise(column, row, seed) {
  const value = Math.sin((column + 1) * 127.1 + (row + 1) * 311.7 + seed * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

let waveMaskSource = null;
let waveMaskCache = null;
function getWaveSilhouetteMask(image) {
  if (!image || !image.complete || image.naturalWidth <= 0 || image.naturalHeight <= 0) return null;
  if (image === waveMaskSource) return waveMaskCache;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let minX = canvas.width;
    let minY = canvas.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (pixels[(y * canvas.width + x) * 4 + 3] < 24) continue;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
    if (maxX < minX || maxY < minY) return null;

    const heightProfile = new Float32Array(maxX - minX + 1);
    for (let x = minX; x <= maxX; x++) {
      let top = maxY;
      for (let y = minY; y <= maxY; y++) {
        if (pixels[(y * canvas.width + x) * 4 + 3] >= 24) {
          top = y;
          break;
        }
      }
      heightProfile[x - minX] = (maxY - top) / Math.max(1, maxY - minY);
    }

    waveMaskSource = image;
    waveMaskCache = { pixels, width: canvas.width, height: canvas.height, minX, minY, maxX, maxY, heightProfile };
    return waveMaskCache;
  } catch (error) {
    // Keep the procedural fallback if the browser cannot read the texture pixels.
    return null;
  }
}

export class BriocheBaron {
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
    this.y = OFFSCREEN_Y;
    this.state = 'dormant';
    this.timer = 0;
    this.jump = null;
    this.tilt = 0;
    this.lyingDir = 1;
    this.facing = -1;
    this.squash = 1;
    this.flash = 0;
    this.alpha = 1;
    this.waves = [];
    this.buns = [];
    this.dust = [];
    this.crumbs = [];
    this.lastAttack = null;
    this.hopsLeft = 2;
    this.bunTimer = 0;
    this.bunCount = 0;
    this.slamX = null;
    this.diveTargetX = null;
    this.hudKey = '';
    this.wasPastTrigger = false;
    this.clock = 0;
  }

  get speed() { return this.hp <= 1 ? 1.3 : this.hp === 2 ? 1.12 : 1; }
  get centerX() { return this.arena.x + this.arena.w / 2; }
  get minX() { return this.arena.x + 70; }
  get maxX() { return this.arena.x + this.arena.w - 70; }
  // Landing spots for dives/slams keep enough room between him and the walls
  // for the toast, since it can't jump over him.
  get safeMinX() { return this.arena.x + 190; }
  get safeMaxX() { return this.arena.x + this.arena.w - 190; }

  // Always hop toward the toast, high enough that it can flip through underneath.
  _hopTarget(toastX) {
    const step = 140 * this.speed;
    const target = clamp(this.x + clamp(toastX - this.x, -step, step), this.minX, this.maxX);
    return { x: target, peak: 280 };
  }

  // Use the same room-active gate as Level 5's fixed entry/exit saws.
  // Unlike timed survival rooms, this gate stays active for the whole boss fight.
  _syncGateSaws(game) {
    const level = game.level;
    const room = level?.breadcutterRoom;
    if (!level?.bossGateSaws || !room?.bossGateRoom) return;
    level.breadcutters = level.bossGateSaws;
    room.active = this.active && !this.defeated;
  }

  _startJump(x1, y1, peak, duration, onLand) {
    this.jump = { x0: this.x, y0: this.y, x1, y1, peak, d: Math.max(0.05, duration), t: 0, onLand };
  }

  _stepJump(dt) {
    const j = this.jump;
    if (!j) return;
    j.t = Math.min(1, j.t + dt / j.d);
    const p = j.t;
    this.x = lerp(j.x0, j.x1, p);
    this.y = lerp(j.y0, j.y1, p) - j.peak * 4 * p * (1 - p);
    this.squash = 1 + Math.sin(p * Math.PI) * 0.04;
    if (p >= 1) {
      this.jump = null;
      this.squash = 0.93;
      j.onLand?.();
    }
  }

  _land(game, strength = 1) {
    this.y = this.arena.floorY;
    game.shake = Math.max(game.shake || 0, 6 * strength);
    for (let i = 0; i < 8 * strength; i++) {
      this.dust.push({
        x: this.x + (Math.random() - 0.5) * 80,
        y: this.arena.floorY - 4,
        vx: (Math.random() - 0.5) * 260,
        vy: -60 - Math.random() * 140,
        life: 0.5,
      });
    }
  }

  _toIdle(wait = 0.3) {
    this.state = 'idle';
    this.timer = wait / this.speed;
  }

  // Reach an attack position with a chain of normal-sized hops. Distances are
  // split into even steps (50–150 px); if he's already within 50 px he accepts
  // being slightly off instead of doing a tiny shuffle hop.
  _hopToward(game, targetX, state, onArrive) {
    const dist = targetX - this.x;
    if (Math.abs(dist) < 50) { onArrive(); return; }
    const hops = Math.ceil(Math.abs(dist) / 150);
    this.state = state;
    game.audioManager?.playBossSfx('jump');
    this._startJump(this.x + dist / hops, this.arena.floorY, 280, 0.7 / this.speed, () => {
      this._land(game, 0.4);
      this._hopToward(game, targetX, state, onArrive);
    });
  }

  _travelTime(targetX) {
    return 0.45 + Math.abs(targetX - this.x) / 1400;
  }

  _chooseAttack() {
    const options = [
      { id: 'shock', weight: 3 },
      { id: 'dive', weight: 3 },
      { id: 'rain', weight: 1.3 },
    ].filter((o) => o.id !== this.lastAttack);
    const total = options.reduce((sum, o) => sum + o.weight, 0);
    let roll = Math.random() * total;
    let pick = options[0].id;
    for (const o of options) {
      roll -= o.weight;
      if (roll <= 0) { pick = o.id; break; }
    }
    this.lastAttack = pick;
    this.hopsLeft = 2 + Math.floor(Math.random() * 3);
    return pick;
  }

  _beginAttack(game, attack) {
    if (attack === 'shock') {
      this._hopToward(game, this.centerX, 'shockMove', () => {
        this.state = 'shockWindup';
        this.timer = 0.45 / this.speed;
      });
    } else if (attack === 'dive') {
      // Dive toward the toast with at least half the arena ahead of him.
      // Only reposition if he doesn't already have that much room.
      const toastX = game.toast?.x ?? this.centerX;
      const dir = toastX >= this.x ? 1 : -1;
      const span = this.maxX - this.minX;
      const room = dir > 0 ? this.maxX - this.x : this.x - this.minX;
      const windup = () => {
        this.state = 'diveWindup';
        this.timer = 0.65 / this.speed;
      };
      if (room >= span * 0.5) {
        windup();
      } else {
        const sideX = dir > 0 ? this.maxX - span * 0.55 : this.minX + span * 0.55;
        this._hopToward(game, sideX, 'diveMove', windup);
      }
    } else {
      this.state = 'rainLeap';
      game.audioManager?.playBossSfx('bigjump');
      this.squash = 0.9;
      this._startJump(this.x, OFFSCREEN_Y, 0, 0.55, () => {
        this.state = 'raining';
        this.timer = 5.2;
        // A bun-free gap somewhere in the arena (away from the walls) for the toast.
        const a = this.arena;
        this.safeGapX = a.x + 140 + Math.random() * (a.w - 280);
        this.bunTimer = 0.2;
        this.bunCount = 0;
      });
    }
  }

  getBodyRect() {
    if (this.tilt > 0.5) {
      return { x: this.x - LYING_W / 2, y: this.y - LYING_H, w: LYING_W, h: LYING_H };
    }
    return { x: this.x - BODY_W / 2, y: this.y - BODY_H, w: BODY_W, h: BODY_H };
  }

  _isHarmful() {
    return this.active && !['dormant', 'stunned', 'hurt', 'getUp', 'defeated', 'raining'].includes(this.state);
  }

  update(dt, game) {
    this.clock += dt;
    game.audioManager?.preloadBossSfx?.();
    const toast = game.toast;
    const a = this.arena;

    // Start the fight when the toast crosses into the arena.
    if (!this.active && !this.defeated && toast && !game.launchIntroActive) {
      const past = toast.x >= a.triggerX;
      if (past && !this.wasPastTrigger) {
        this.active = true;
        this.state = 'intro';
        this.x = this.centerX + 180;
        this.y = OFFSCREEN_Y;
        this._startJump(this.x, a.floorY, 0, 0.75, () => {
          this._land(game, 2);
          this._toIdle(0.7);
        });
      }
      this.wasPastTrigger = past;
    }

    this.squash = lerp(this.squash, 1, Math.min(1, dt * 10));
    this.flash = Math.max(0, this.flash - dt);
    this._updateProjectiles(dt, game);
    this._syncGateSaws(game);

    if (!this.active) return;
    if (toast && !this.jump && this.tilt < 0.1 && this.state !== 'raining') {
      this.facing = toast.x >= this.x ? 1 : -1;
    }

    switch (this.state) {
      case 'intro':
      case 'hop':
      case 'shockMove':
      case 'shockJump':
      case 'diveMove':
      case 'rainLeap':
        this._stepJump(dt);
        break;
      case 'idle':
        this.timer -= dt;
        if (this.timer <= 0) {
          if (this.hopsLeft > 0) {
            this.hopsLeft--;
            const toastX = toast?.x ?? this.x;
            const hop = this._hopTarget(toastX);
            this.state = 'hop';
            game.audioManager?.playBossSfx('jump');
            this._startJump(hop.x, a.floorY, hop.peak, 0.8 / this.speed, () => {
              this._land(game, 0.4);
              this._toIdle(0.24);
            });
          } else {
            this._beginAttack(game, this._chooseAttack());
          }
        }
        break;
      case 'shockWindup':
        this.timer -= dt;
        // Gentle crouch that eases in instead of snapping flat.
        this.squash = lerp(this.squash, 0.92, Math.min(1, dt * 8));
        if (this.timer <= 0) {
          this.state = 'shockJump';
          game.audioManager?.playBossSfx('bigjump');
          this._startJump(this.x, a.floorY, 300, 1.0 / this.speed, () => {
            this._land(game, 2.5);
            const speed = 520 * this.speed;
            this.waves.push({ x: this.x - 30, x0: this.x - 30, dir: -1, speed, age: 0, seed: Math.random() * 1000 });
            this.waves.push({ x: this.x + 30, x0: this.x + 30, dir: 1, speed, age: 0, seed: Math.random() * 1000 });
            this._toIdle(0.75);
          });
        }
        break;
      case 'diveWindup':
        this.timer -= dt;
        this.squash = 0.85 + Math.sin(this.clock * 60) * 0.04;
        if (this.timer <= 0) {
          const toastX = toast?.x ?? this.centerX;
          this.diveTargetX = clamp(toastX, this.safeMinX, this.safeMaxX);
          this.lyingDir = this.diveTargetX >= this.x ? 1 : -1;
          this.state = 'dive';
          game.audioManager?.playBossSfx('dash');
          this._startJump(this.diveTargetX, a.floorY, 230, 0.95 / this.speed, () => {
            this._land(game, 1.6);
            this.tilt = 1;
            this.state = 'stunned';
            this.timer = 3.0;
          });
        }
        break;
      case 'dive':
        this._stepJump(dt);
        if (this.jump) this.tilt = clamp(this.jump.t * 1.6, 0, 1);
        break;
      case 'stunned':
        this.timer -= dt;
        if (this.timer <= 0) {
          this.state = 'getUp';
          this.timer = 0.4;
        }
        break;
      case 'getUp':
      case 'hurt':
        this.timer -= dt;
        this.tilt = Math.max(0, this.tilt - dt / 0.4);
        if (this.timer <= 0) {
          this.tilt = 0;
          this.hopsLeft = 1;
          this._toIdle(0.35);
        }
        break;
      case 'raining':
        this.timer -= dt;
        this.bunTimer -= dt;
        if (this.bunTimer <= 0) {
          this.bunTimer = BUN_INTERVAL / this.speed;
          this.bunCount++;
          const targeted = this.bunCount % BUN_TARGET_EVERY === 0 && toast;
          let bx = targeted
            ? clamp(toast.x + (Math.random() - 0.5) * 50, a.x + 30, a.x + a.w - 30)
            : a.x + 30 + Math.random() * (a.w - 60);
          // Never drop into the safe gap: push the bun out to the nearer side.
          const gapEdge = SAFE_GAP_HALF + 15;
          if (Math.abs(bx - this.safeGapX) < gapEdge) {
            const left = this.safeGapX - gapEdge;
            const right = this.safeGapX + gapEdge;
            bx = (bx < this.safeGapX && left > a.x + 30) || right > a.x + a.w - 30 ? left : right;
          }
          this.buns.push({ x: bx, y: -30, vy: 260 + Math.random() * 120, r: 15, spin: Math.random() * 6 });
        }
        if (this.timer <= 0) {
          this.state = 'rainAim';
          this.timer = 0.9;
          this.slamX = clamp(toast?.x ?? this.centerX, this.safeMinX, this.safeMaxX);
        }
        break;
      case 'rainAim':
        this.timer -= dt;
        // Track the toast for a moment, then lock the landing spot.
        if (this.timer > 0.35 && toast) {
          this.slamX = lerp(this.slamX, clamp(toast.x, this.safeMinX, this.safeMaxX), Math.min(1, dt * 6));
        }
        if (this.timer <= 0) {
          this.x = this.slamX;
          this.state = 'rainReturn';
          this._startJump(this.slamX, a.floorY, 0, 0.32, () => {
            this._land(game, 2);
            game.audioManager?.playBossSfx('landing');
            this.slamX = null;
            this._toIdle(0.9);
          });
        }
        break;
      case 'rainReturn':
        this._stepJump(dt);
        break;
      case 'defeated':
        this.timer -= dt;
        this.alpha = clamp(this.timer / 1.6, 0, 1);
        if (this.timer <= 0) this.active = false;
        break;
      default:
        break;
    }

    this._checkToast(game);
  }

  _updateProjectiles(dt, game) {
    const a = this.arena;
    const toast = game.toast;
    const canKill = toast && !toast.burning && !game.won && !game.launchIntroActive;
    const toastRect = canKill ? game._getToastAABB() : null;
    const waveMask = getWaveSilhouetteMask(game.images?.bossBriocheWave);

    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.x += w.dir * w.speed * dt;
      w.age += dt;
      if (w.x < a.x - 20 || w.x > a.x + a.w + 20) { this.waves.splice(i, 1); continue; }
      const ws = this._waveScale(w);
      // Kick crumbs up along a hump-shaped crest so the wave is made of particles.
      w.emit = SHOCKWAVE_STYLE === 'crest' ? (w.emit || 0) + dt * 260 : 0;
      while (w.emit >= 1) {
        w.emit -= 1;
        const u = Math.random();
        const hump = Math.sin(u * Math.PI);
        const height = 70 * ws * hump + 4;
        this.crumbs.push({
          x: w.x - w.dir * (u - 0.5) * 56 * ws,
          y: a.floorY - 2,
          vx: w.dir * w.speed * (0.25 + Math.random() * 0.2),
          vy: -Math.sqrt(2 * CRUMB_G * height) * (0.85 + Math.random() * 0.25),
          angle: Math.random() * Math.PI * 2,
          angVel: (Math.random() - 0.5) * 20,
          size: (1.5 + Math.random() * 2.5) * (0.7 + ws * 0.5),
          life: 0.55 + Math.random() * 0.25,
          color: BRIOCHE_COLORS[(Math.random() * BRIOCHE_COLORS.length) | 0],
        });
      }
      const waveHit = toastRect && (SHOCKWAVE_STYLE === 'filled'
        ? this._filledWaveHitsToast(w, toastRect, a.floorY, ws, waveMask)
        : overlap(toastRect, { x: w.x - 20 * ws, y: a.floorY - 50 * ws, w: 40 * ws, h: 50 * ws }));
      if (waveHit) {
        game._startHazardDeathAnimation('knock', w.dir);
        return;
      }
    }

    for (let i = this.buns.length - 1; i >= 0; i--) {
      const b = this.buns[i];
      b.vy = Math.min(900, b.vy + 700 * dt);
      b.y += b.vy * dt;
      b.spin += dt * 4;
      if (b.y + b.r >= a.floorY) {
        this.buns.splice(i, 1);
        for (let k = 0; k < 4; k++) {
          this.dust.push({ x: b.x, y: a.floorY - 4, vx: (Math.random() - 0.5) * 160, vy: -80 - Math.random() * 80, life: 0.35 });
        }
        continue;
      }
      if (toastRect && overlap(toastRect, { x: b.x - b.r * 0.8, y: b.y - b.r * 0.8, w: b.r * 1.6, h: b.r * 1.6 })) {
        game._startHazardDeathAnimation('knock', toast.x >= b.x ? 1 : -1);
        return;
      }
    }

    for (let i = this.crumbs.length - 1; i >= 0; i--) {
      const c = this.crumbs[i];
      c.life -= dt;
      c.vy += CRUMB_G * dt;
      c.vx *= Math.pow(0.9, dt * 60);
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.angle += c.angVel * dt;
      if (c.y > a.floorY - c.size / 2) { c.y = a.floorY - c.size / 2; c.vy = 0; c.vx *= 0.5; }
      if (c.life <= 0) this.crumbs.splice(i, 1);
    }

    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.life -= dt;
      d.vy += 600 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.life <= 0) this.dust.splice(i, 1);
    }
  }

  _checkToast(game) {
    const t = game.toast;
    if (!t || t.burning || game.won || game.launchIntroActive || !this.active) return;
    const toastRect = game._getToastAABB();
    const body = this.getBodyRect();
    if (!overlap(toastRect, body)) return;

    if (this.state === 'stunned') {
      // Only a landing from above counts as a stomp on his back.
      const falling = !t.resting && !t.settling && t.vy > 0;
      if (falling && t.y < body.y + body.h * 0.5) this._takeHit(game);
      return;
    }
    if (!this._isHarmful()) return;
    // Any hit knocks the toast spinning off the platform, away from the Baron.
    game._startHazardDeathAnimation('knock', t.x >= this.x ? 1 : -1);
  }

  _takeHit(game) {
    const t = game.toast;
    const away = t.x < this.x ? -1 : 1;
    t.vy = -820;
    t.vx = away * 240;
    t.angVel = away * 11;
    t.resting = false;
    t.settling = false;
    t.onGround = false;
    t.butterSliding = false;
    this.hp--;
    game.audioManager?.playBossSfx('damage');
    this.flash = 0.5;
    game.shake = Math.max(game.shake || 0, 10);
    if (this.hp <= 0) {
      this.state = 'defeated';
      this.timer = 1.6;
      this.defeated = true;
      this.waves = [];
      this.buns = [];
    } else {
      this.state = 'hurt';
      this.timer = 0.75;
    }
  }

  // Shockwaves start small at the Baron, swell mid-travel, then shrink at the wall.
  _waveScale(w) {
    const a = this.arena;
    const start = Number.isFinite(w.x0) ? w.x0 : w.x;
    const total = Math.max(1, w.dir > 0 ? a.x + a.w - start : start - a.x);
    const p = clamp(Math.abs(w.x - start) / total, 0, 1);
    return 0.3 + 0.7 * Math.pow(Math.sin(p * Math.PI), 0.7);
  }

  _filledWaveHitsToast(w, toastRect, floorY, scale, mask) {
    const start = Number.isFinite(w.x0) ? w.x0 : w.x;
    const length = Math.min(150 * scale + 30, Math.abs(w.x - start));
    if (length <= 0) return false;
    const waveEnd = w.x - w.dir * length;
    const left = Math.max(toastRect.x, Math.min(w.x, waveEnd));
    const right = Math.min(toastRect.x + toastRect.w, Math.max(w.x, waveEnd));
    if (left > right) return false;

    const maxHeight = 70 * scale;
    const slices = Math.max(1, Math.ceil((right - left) / 4));
    for (let i = 0; i <= slices; i++) {
      const x = left + (right - left) * i / slices;
      const distance = clamp((w.x - x) * w.dir, 0, length);
      let height = waveFillHeight(distance, length, maxHeight);
      if (mask?.heightProfile?.length) {
        const profileIndex = Math.round(distance / length * (mask.heightProfile.length - 1));
        height = mask.heightProfile[profileIndex] * maxHeight;
      }
      const top = floorY - height;
      if (height > 0 && toastRect.y < floorY && toastRect.y + toastRect.h > top) return true;
    }
    return false;
  }

  getHud() {
    if (this.defeated) return { text: 'BARON DEFEATED — REACH THE TOASTER', sub: '' };
    if (!this.active) return { text: 'BOSS: THE BRIOCHE BARON', sub: '' };
    const sub = '';
    const text = {
      shockMove: 'GET READY TO JUMP!',
      shockWindup: 'JUMP THE SHOCKWAVE!',
      shockJump: 'JUMP THE SHOCKWAVE!',
      diveMove: 'HE IS GOING TO DIVE!',
      diveWindup: 'HE IS GOING TO DIVE!',
      dive: 'HE IS GOING TO DIVE!',
      stunned: 'STOMP HIS BACK!',
      rainLeap: 'BRIOCHE RAIN!',
      raining: 'BRIOCHE RAIN!',
      rainAim: 'WATCH THE SHADOW!',
      rainReturn: 'WATCH THE SHADOW!',
    }[this.state] || 'THE BRIOCHE BARON';
    return { text, sub };
  }

  draw(ctx, camX, img, bunImg, waveImg) {
    const ready = (im) => im && im.complete && im.naturalWidth > 0;
    const a = this.arena;
    const floor = a.floorY;

    // Slam shadow while he is off screen and coming back down.
    if ((this.state === 'rainAim' || this.state === 'rainReturn') && this.slamX !== null) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.beginPath();
      ctx.ellipse(this.slamX - camX, floor - 2, 62, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Bun shadows.
    ctx.save();
    for (const b of this.buns) {
      const k = clamp(b.y / floor, 0, 1);
      ctx.fillStyle = `rgba(0, 0, 0, ${0.12 + k * 0.3})`;
      ctx.beginPath();
      ctx.ellipse(b.x - camX, floor - 2, 8 + k * 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Filled style: use the uploaded wave texture's alpha as the exact particle silhouette.
    if (SHOCKWAVE_STYLE === 'filled') {
      const mask = getWaveSilhouetteMask(waveImg);
      for (const w of this.waves) {
        const ws = this._waveScale(w);
        const start = Number.isFinite(w.x0) ? w.x0 : w.x;
        const length = Math.min(150 * ws + 30, Math.abs(w.x - start));
        const maxHeight = 70 * ws;
        const spacing = 4.3;
        const seed = w.seed ?? 0;
        if (length <= 0) continue;

        ctx.save();
        for (let d = spacing * 0.4, column = 0; d < length; d += spacing, column++) {
          const sourceX = mask
            ? clamp(Math.round(mask.minX + (d / length) * (mask.maxX - mask.minX)), mask.minX, mask.maxX)
            : 0;
          const fallbackHeight = mask ? 0 : waveFillHeight(d, length, maxHeight);
          for (let yOffset = spacing * 0.4, row = 0; yOffset < maxHeight; yOffset += spacing, row++) {
            let alpha = 255;
            if (mask) {
              const sourceY = clamp(
                Math.round(mask.maxY - (yOffset / maxHeight) * (mask.maxY - mask.minY)),
                mask.minY,
                mask.maxY,
              );
              alpha = mask.pixels[(sourceY * mask.width + sourceX) * 4 + 3];
              if (alpha < 32) continue;
            } else if (yOffset > fallbackHeight) {
              continue;
            }

            const jitterX = (waveParticleNoise(column, row, seed) - 0.5) * 0.8;
            const jitterY = (waveParticleNoise(column + 41, row + 17, seed) - 0.5) * 0.8;
            const size = 5.1 + waveParticleNoise(column + 13, row + 29, seed) * 0.7;
            const colorRoll = waveParticleNoise(column + 67, row + 53, seed);
            const colorIndex = row === 0
              ? 3 + Math.floor(colorRoll * 3)
              : Math.floor(colorRoll * BRIOCHE_COLORS.length);
            ctx.globalAlpha = mask ? clamp(0.55 + alpha / 255 * 0.43, 0.55, 0.98) : 0.96;
            ctx.fillStyle = BRIOCHE_COLORS[colorIndex];
            ctx.fillRect(
              w.x - w.dir * d + jitterX - camX - size / 2,
              floor - yOffset + jitterY - size / 2,
              size,
              size,
            );
          }
        }
        ctx.restore();
      }
    }

    // Shockwaves ('sine' style): a rippling line of crumbs trailing behind the front.
    if (SHOCKWAVE_STYLE === 'sine') {
      for (const w of this.waves) {
        const ws = this._waveScale(w);
        const start = Number.isFinite(w.x0) ? w.x0 : w.x;
        const length = Math.min(160 * ws + 40, Math.abs(w.x - start));
        for (let d = 0; d <= length; d += 4) {
          const fade = 1 - d / (length + 1);
          const ripple = 0.5 + 0.5 * Math.sin(d * 0.07 - w.age * 22);
          const y = floor - 4 - (6 + 46 * ws * ripple) * (0.35 + 0.65 * fade);
          const idx = (d / 4) | 0;
          const size = (2 + (idx % 3)) * (0.7 + ws * 0.5);
          ctx.save();
          ctx.globalAlpha = clamp(fade * 1.4, 0, 1);
          ctx.translate(w.x - w.dir * d - camX, y);
          ctx.rotate(idx * 1.7 + w.age * 8);
          ctx.fillStyle = BRIOCHE_COLORS[idx % BRIOCHE_COLORS.length];
          ctx.fillRect(-size / 2, -size / 2, size, size);
          ctx.restore();
        }
      }
    }

    // Shockwaves ('crest' style) are built from brioche-coloured crumb particles.
    for (const c of this.crumbs) {
      ctx.save();
      ctx.globalAlpha = clamp(c.life / 0.2, 0, 1);
      ctx.translate(c.x - camX, c.y);
      ctx.rotate(c.angle);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size);
      ctx.restore();
    }

    // The Baron.
    if (this.active && this.y > OFFSCREEN_Y + 20) {
      const bodyH = lerp(BODY_H, BODY_W, this.tilt);
      ctx.save();
      ctx.globalAlpha = this.alpha;
      if (this.state === 'defeated') {
        // Pancaked flat: feet stay planted, he squashes down onto the floor.
        const elapsed = 1.6 - this.timer;
        const flat = clamp(elapsed / 0.15, 0, 1);
        const sy = lerp(1, 0.16, flat);
        const sx = lerp(1, 1.45, flat);
        const feetY = this.y + DRAW_OFFSET_Y - BODY_H / 2 + DRAW_SIZE * 0.53;
        ctx.globalAlpha = clamp(this.timer / 0.5, 0, 1);
        ctx.translate(this.x - camX, feetY);
        ctx.scale(-this.facing * sx, sy);
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, -DRAW_SIZE / 2, -DRAW_SIZE, DRAW_SIZE, DRAW_SIZE);
        } else {
          ctx.fillStyle = '#8c2f18';
          ctx.fillRect(-BODY_W / 2, -BODY_H, BODY_W, BODY_H);
        }
        ctx.restore();
      } else {
      ctx.translate(this.x - camX, this.y - bodyH / 2 + DRAW_OFFSET_Y);
      ctx.rotate(this.tilt * this.lyingDir * (Math.PI / 2));
      ctx.scale(-this.facing * (1 / this.squash), this.squash);
      if (this.flash > 0 && Math.floor(this.flash * 20) % 2 === 0) {
        ctx.filter = 'sepia(1) saturate(6) hue-rotate(-50deg) brightness(1.1)';
      }
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, -DRAW_SIZE / 2, -DRAW_SIZE * 0.47, DRAW_SIZE, DRAW_SIZE);
      } else {
        ctx.fillStyle = '#8c2f18';
        ctx.fillRect(-BODY_W / 2, -BODY_H / 2, BODY_W, BODY_H);
      }
      ctx.restore();
      }

      // Dizzy stars while stunned.
      if (this.state === 'stunned') {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#ffe066';
        const starReady = STAR_IMG.complete && STAR_IMG.naturalWidth > 0;
        for (let i = 0; i < 3; i++) {
          const ang = this.clock * 5 + (i * Math.PI * 2) / 3;
          const px = Math.round(this.x - camX + Math.cos(ang) * 40);
          const py = Math.round(this.y - LYING_H - 18 + Math.sin(ang) * 8);
          // Each star wobbles and pulses slightly, offset from the others.
          const wob = Math.sin(this.clock * 9 + i * 2.1) * 0.35;
          const s = 1 + Math.sin(this.clock * 7 + i * 1.7) * 0.12;
          ctx.save();
          const sway = Math.sin(this.clock * 11 + i * 2.6) * 3;
          ctx.translate(px + sway, py);
          ctx.rotate(wob);
          ctx.scale(s, s);
          if (starReady) ctx.drawImage(STAR_IMG, -8, -8, 16, 16);
          else { ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill(); }
          ctx.restore();
        }
        ctx.restore();
      }
    }

    // Falling brioche buns.
    for (const b of this.buns) {
      ctx.save();
      ctx.translate(b.x - camX, b.y);
      ctx.rotate(Math.sin(b.spin) * 0.3);
      if (ready(bunImg)) {
        const s = b.r * 2.6;
        ctx.drawImage(bunImg, -s / 2, -s / 2, s, s);
        ctx.restore();
        continue;
      }
      ctx.fillStyle = '#b9561f';
      ctx.strokeStyle = '#3d1a0a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, b.r, b.r * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#9b3f15';
      ctx.beginPath();
      ctx.arc(0, -b.r * 0.62, b.r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#f0c070';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-3, 1, b.r * 0.55, Math.PI * 1.1, Math.PI * 1.6);
      ctx.stroke();
      ctx.restore();
    }

    // Dust.
    ctx.save();
    for (const d of this.dust) {
      ctx.fillStyle = `rgba(240, 215, 170, ${clamp(d.life * 2, 0, 1)})`;
      ctx.beginPath();
      ctx.arc(d.x - camX, d.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
