// The Baguette Bandit — Level 40 boss. A harder follow-up to the Brioche Baron.
// Basic behaviour: high hops that follow the toast, landing just short of it.
// Attacks:
//   kick  – hops to the arena end away from the toast, tips over and flies
//           feet first across the arena just above the floor. Jump over him.
//   whistle – whistles for his bandit crew (black, green and red bandana) and
//           jumps off screen to join them. They all rain down slightly angled
//           from the top left or right, stand for a moment and jump back up
//           out of view. No magic: each crew member is a single baguette, so
//           there is never more than one of each colour on screen. The Bandit
//           comes down last and takes over where he lands. Each has his own
//           landing habit (red on the toast, green where it's heading, black
//           in a corner, the Bandit in the middle; see _crewAim).
//   cut   – first moves away from the toast, then cuts a piece off his own
//           bottom: he loses one health and the piece (a mini baguette)
//           crawls along the floor for the rest of the fight. His third cut
//           goes wrong: he stabs himself by accident and dies (he can't be
//           damaged any other way).
// Any contact with the Bandit, a crew member or a crawling piece destroys
// the toast.

// Two real cuts, the third one is the fatal stab.
const MAX_HP = 3;
// Before cutting he keeps at least this far (centre to centre) from the toast.
const CUT_KEEP_AWAY = 260;
const DRAW_SIZE = 220;
const OFFSCREEN_Y = -460;
// Where the baguette sits inside the square sprites (BaguetteBandit*.png,
// BanditCrew*.png): one frame per number of cuts, each shorter at the bottom.
const SPRITE_TOP_V = 14 / 1024;
const SPRITE_CENTER_U = 515 / 1024;
const FRAME_KEYS = ['bossBaguette', 'bossBaguetteCut1', 'bossBaguetteCut2', 'bossBaguetteCut3'];
const FRAME_FEET_V = [1014, 968, 880, 782].map((v) => v / 1024);
const FULL_BODY_H = (FRAME_FEET_V[0] - SPRITE_TOP_V) * DRAW_SIZE;
const BODY_W = 38;
// While flying feet first his body spans this band above the floor.
const KICK_THICKNESS = 40;
const KICK_HOVER = 6;
// Flying kick: never faster than his starting speed, whatever the phase.
const KICK_MAX_SPEED = 1.12;
// His follow hops land at least this far (centre to centre) from the toast.
const HOP_KEEP_AWAY = 110;
// Bandit crew: fall angle from vertical, time standing before jumping back up.
const CREW = ['bossBaguetteCrewBlack', 'bossBaguetteCrewGreen', 'bossBaguetteCrewRed'];
const CREW_ANGLE = 0.36;
const CREW_STAND = 0.5;
// The crew calls in at most at his phase-2 pace (his speed after one cut), so
// the rain doesn't speed up again after the second cut.
const CREW_MAX_SPEED = 1.22;
// Every drop leaves at least one stretch of floor this wide (between body
// edges) free of crew and crawling pieces, so the toast always has somewhere
// to stand.
const CREW_SAFE_GAP = 150;
const CREW_CLEARANCE = 14;
// The green bandit leads a flying toast by about his fall time, capped.
const CREW_LEAD_TIME = 0.7;
const CREW_LEAD_MAX = 320;
// The Bandit's own entry in the crew list while he rains down with them.
const BOSS_KEY = 'boss';
// Crawling pieces (MiniBaguette.png, loaf inside the 256 px sprite).
const PIECE_LEN = 52;
const PIECE_H = 22;
const PIECE_G = 1500;
const PIECE_SRC = { u: 10 / 256, v: 106 / 256, w: 238 / 256, h: 98 / 256 };

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
function circleHitsRect(cx, cy, r, rect) {
  const nx = clamp(cx, rect.x, rect.x + rect.w);
  const ny = clamp(cy, rect.y, rect.y + rect.h);
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}
const ready = (im) => im && im.complete && im.naturalWidth > 0;

export class BaguetteBandit {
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
    this.kickDir = 1;
    this.knifeSwing = 0;
    this.crew = [];
    this.crewTimer = 0;
    this.crewCount = 0;
    this.notes = [];
    this.pieces = [];
    this.dust = [];
    this.lastAttack = null;
    this.attacksSinceCut = 0;
    this.hopsLeft = 1;
    this.retreats = 0;
    this.hudKey = '';
    this.wasPastTrigger = false;
    this.clock = 0;
  }

  get cuts() { return MAX_HP - this.hp; }
  // Faster than the Baron from the start, and faster still with every cut.
  get speed() { return 1.12 + this.cuts * 0.1; }
  get frame() { return Math.min(this.cuts, FRAME_FEET_V.length - 1); }
  get bodyH() { return (FRAME_FEET_V[this.frame] - SPRITE_TOP_V) * DRAW_SIZE; }
  // Height above his feet where the next cut goes (the bottom of the next frame).
  get cutHeight() {
    const f = this.frame;
    return f + 1 < FRAME_FEET_V.length ? (FRAME_FEET_V[f] - FRAME_FEET_V[f + 1]) * DRAW_SIZE : 12;
  }
  get centerX() { return this.arena.x + this.arena.w / 2; }
  get minX() { return this.arena.x + 50; }
  get maxX() { return this.arena.x + this.arena.w - 50; }
  // Ends of the flying kick: his feet reach the arena wall, so the toast
  // can't hide in a corner.
  get kickMinX() { return this.arena.x + this.bodyH / 2 + 4; }
  get kickMaxX() { return this.arena.x + this.arena.w - this.bodyH / 2 - 4; }

  // Follows the toast but lands a little short of it, so the toast never has
  // to slip under him (with crawling pieces on the floor that got unfair).
  // If the wall leaves no room on his side, he hops over to the other side.
  _hopTarget(toastX) {
    const step = 170 * this.speed;
    const target = clamp(this.x + clamp(toastX - this.x, -step, step), this.minX, this.maxX);
    if (Math.abs(target - toastX) >= HOP_KEEP_AWAY) return target;
    const side = Math.sign(this.x - toastX) || -this.facing;
    const near = clamp(toastX + side * HOP_KEEP_AWAY, this.minX, this.maxX);
    if (Math.abs(near - toastX) >= HOP_KEEP_AWAY * 0.8) return near;
    return clamp(toastX - side * HOP_KEEP_AWAY, this.minX, this.maxX);
  }

  // One hop away from the toast before a cut. Backed against a wall, he
  // hops over the toast to the open side instead.
  _retreatTarget(toastX) {
    const step = 170 * this.speed;
    const side = Math.sign(this.x - toastX) || -this.facing;
    const away = clamp(this.x + side * step, this.minX, this.maxX);
    if (Math.abs(away - toastX) >= CUT_KEEP_AWAY || Math.abs(away - this.x) >= step * 0.5) return away;
    return clamp(toastX - side * CUT_KEEP_AWAY, this.minX, this.maxX);
  }

  // Same room-active gate as the Baron's entry/exit saws.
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
    this.squash = 1 + Math.sin(p * Math.PI) * 0.05;
    if (p >= 1) {
      this.jump = null;
      this.squash = 0.92;
      j.onLand?.();
    }
  }

  // His own voice set (BOSS_VOICES.bandit in audio.js: jump, bigjump,
  // landing, dash, damage, whistle, stab); the Baron's sounds are deliberately
  // not reused.
  _sfx(game, name) {
    game.audioManager?.playBanditSfx?.(name);
  }

  _puff(x, y, count, spread = 80, power = 1) {
    for (let i = 0; i < count; i++) {
      this.dust.push({
        x: x + (Math.random() - 0.5) * spread,
        y,
        vx: (Math.random() - 0.5) * 260 * power,
        vy: (-60 - Math.random() * 140) * power,
        life: 0.5,
      });
    }
  }

  _land(game, strength = 1) {
    this.y = this.arena.floorY;
    game.shake = Math.max(game.shake || 0, 6 * strength);
    this._puff(this.x, this.arena.floorY - 4, Math.round(8 * strength), 60);
  }

  _toIdle(wait = 0.25) {
    this.state = 'idle';
    this.timer = wait / this.speed;
  }

  // Chain of normal hops (≤ 170 px each) to reach an attack position.
  _hopToward(game, targetX, state, onArrive) {
    const dist = targetX - this.x;
    if (Math.abs(dist) < 40) { this.x = targetX; onArrive(); return; }
    const hops = Math.ceil(Math.abs(dist) / 170);
    this.state = state;
    this._sfx(game, 'jump');
    this._startJump(this.x + dist / hops, this.arena.floorY, 260, 0.6 / this.speed, () => {
      this._land(game, 0.4);
      this._hopToward(game, targetX, state, onArrive);
    });
  }

  _chooseAttack() {
    // A cut after every two other attacks keeps the fight moving toward its end.
    if (this.attacksSinceCut >= 2) {
      this.attacksSinceCut = 0;
      this.lastAttack = 'cut';
    } else {
      const options = [
        { id: 'kick', weight: 3 },
        { id: 'whistle', weight: 2 },
      ].filter((o) => o.id !== this.lastAttack);
      const total = options.reduce((sum, o) => sum + o.weight, 0);
      let roll = Math.random() * total;
      let pick = options[0].id;
      for (const o of options) {
        roll -= o.weight;
        if (roll <= 0) { pick = o.id; break; }
      }
      this.attacksSinceCut++;
      this.lastAttack = pick;
    }
    this.hopsLeft = 1 + Math.floor(Math.random() * 3);
    return this.lastAttack;
  }

  _beginAttack(game, attack) {
    const toastX = game.toast?.x ?? this.centerX;
    if (attack === 'kick') {
      // Start from the end of the arena away from the toast.
      const startX = toastX >= this.centerX ? this.kickMinX : this.kickMaxX;
      this.kickDir = startX < this.centerX ? 1 : -1;
      this._hopToward(game, startX, 'kickMove', () => this._startKickWindup(0.9));
    } else if (attack === 'whistle') {
      // He whistles on the spot; his crew starts dropping in right after.
      this.state = 'whistle';
      this.timer = 0.9;
      this._sfx(game, 'whistle');
    } else {
      this.state = 'cutWindup';
      this.timer = 1.0 / this.speed;
      this.knifeSwing = 0;
    }
  }

  _startKickWindup(time) {
    this.state = 'kickWindup';
    this.timer = time / this.speed;
    this.lyingDir = -this.kickDir;
    this.facing = this.kickDir;
  }

  getBodyRect() {
    const floor = this.arena.floorY;
    if (this.tilt > 0.5) {
      const len = this.bodyH;
      return { x: this.x - len / 2, y: floor - KICK_HOVER - KICK_THICKNESS, w: len, h: KICK_THICKNESS };
    }
    return { x: this.x - BODY_W / 2, y: this.y - this.bodyH, w: BODY_W, h: this.bodyH };
  }

  _isHarmful() {
    return this.active && !['dormant', 'stabbed', 'defeated'].includes(this.state);
  }

  update(dt, game) {
    this.clock += dt;
    game.audioManager?.preloadBossVoices?.('bandit');
    const toast = game.toast;
    const a = this.arena;

    // Start the fight when the toast crosses into the arena.
    if (!this.active && !this.defeated && toast && !game.launchIntroActive) {
      const past = toast.x >= a.triggerX;
      if (past && !this.wasPastTrigger) {
        this.active = true;
        this.state = 'intro';
        this.x = this.centerX + 200;
        this.y = OFFSCREEN_Y;
        this._startJump(this.x, a.floorY, 0, 0.7, () => {
          this._land(game, 2);
          this._sfx(game, 'landing');
          this._toIdle(0.6);
        });
      }
      this.wasPastTrigger = past;
    }

    this.squash = lerp(this.squash, 1, Math.min(1, dt * 10));
    this.flash = Math.max(0, this.flash - dt);
    this._updateProjectiles(dt, game);
    this._syncGateSaws(game);

    if (!this.active) return;
    const turnable = !this.jump && this.tilt < 0.1 && !['kickWindup', 'kick', 'defeated'].includes(this.state);
    if (toast && turnable) this.facing = toast.x >= this.x ? 1 : -1;

    switch (this.state) {
      case 'intro':
      case 'hop':
      case 'kickMove':
        this._stepJump(dt);
        break;
      case 'idle':
        this.timer -= dt;
        if (this.timer <= 0) {
          if (this.attacksSinceCut >= 2) {
            // A cut is next: no follow hops, back away from the toast first.
            this.hopsLeft = 0;
            const toastX = toast?.x ?? this.x;
            if (Math.abs(toastX - this.x) < CUT_KEEP_AWAY && this.retreats < 3) {
              this.retreats++;
              this.state = 'hop';
              this._sfx(game, 'jump');
              this._startJump(this._retreatTarget(toastX), a.floorY, 320, 0.72 / this.speed, () => {
                this._land(game, 0.5);
                this._toIdle(0.18);
              });
            } else {
              this.retreats = 0;
              this._beginAttack(game, this._chooseAttack());
            }
          } else if (this.hopsLeft > 0) {
            this.hopsLeft--;
            this.state = 'hop';
            this._sfx(game, 'jump');
            this._startJump(this._hopTarget(toast?.x ?? this.x), a.floorY, 320, 0.72 / this.speed, () => {
              this._land(game, 0.5);
              this._toIdle(0.18);
            });
          } else {
            this._beginAttack(game, this._chooseAttack());
          }
        }
        break;
      case 'kickWindup': {
        // Crouch, then tip over until he hangs feet first just above the floor.
        this.timer -= dt;
        const total = 0.9 / this.speed;
        const p = clamp(1 - this.timer / total, 0, 1);
        this.tilt = clamp((p - 0.35) / 0.45, 0, 1);
        this.squash = p < 0.35 ? lerp(1, 0.86, p / 0.35) : 1;
        if (this.timer <= 0) {
          this.tilt = 1;
          this.state = 'kick';
          this._sfx(game, 'dash');
        }
        break;
      }
      case 'kick': {
        // The flying kick keeps his phase-1 speed in every phase.
        this.x += this.kickDir * 1000 * Math.min(this.speed, KICK_MAX_SPEED) * dt;
        if (Math.random() < dt * 40) {
          this._puff(this.x - this.kickDir * this.bodyH / 2, a.floorY - 4, 1, 10, 0.5);
        }
        const end = this.kickDir > 0 ? this.kickMaxX : this.kickMinX;
        if ((this.kickDir > 0 && this.x >= end) || (this.kickDir < 0 && this.x <= end)) {
          this.x = end;
          game.shake = Math.max(game.shake || 0, 7);
          this._sfx(game, 'landing');
          this._puff(this.x + this.kickDir * this.bodyH / 2, a.floorY - 20, 8, 20);
          this.state = 'kickRecover';
          this.timer = 0.45;
        }
        break;
      }
      case 'kickRecover':
        this.timer -= dt;
        this.tilt = clamp(this.timer / 0.45, 0, 1);
        if (this.timer <= 0) {
          this.tilt = 0;
          this._toIdle(0.35);
        }
        break;
      case 'whistle':
        this.timer -= dt;
        this.squash = 1 + Math.sin(this.clock * 30) * 0.03;
        this._whistleNotes(dt, 9);
        if (this.timer <= 0) {
          this.state = 'crew';
          this.timer = 3.6 + this.cuts * 0.4;
          this.crewTimer = 0.1;
          this.crewCount = 0;
          // He jumps up like one of them and is handled as a crew entry until
          // he lands for good.
          this.crew.push({
            key: BOSS_KEY,
            side: this.facing,
            phase: 'leap',
            x: this.x,
            y: a.floorY,
            vx: -this.facing * (40 + Math.random() * 60),
            vy: -700,
            squash: 1.08,
          });
          this.y = OFFSCREEN_Y;
          this._sfx(game, 'bigjump');
          this._puff(this.x, a.floorY - 6, 8, 60);
        }
        break;
      case 'crew':
        // Everyone is only called again once they have jumped back out of view.
        this.timer -= dt;
        this.crewTimer -= dt;
        if (this.crewTimer <= 0 && this.timer > 0) {
          const free = [...CREW, BOSS_KEY].filter((key) => !this.crew.some((c) => c.key === key));
          if (free.length) {
            this._spawnCrew(toast, free[Math.floor(Math.random() * free.length)]);
            this.crewTimer = 0.7 / Math.min(this.speed, CREW_MAX_SPEED);
          }
        }
        if (this.timer <= 0 && this.crew.length === 0) {
          this._spawnCrew(toast, BOSS_KEY, true);
          this.state = 'crewReturn';
        }
        break;
      case 'crewReturn':
        // Waiting for him to land (see _updateProjectiles).
        break;
      case 'cutWindup': {
        this.timer -= dt;
        const total = 1.0 / this.speed;
        this.knifeSwing = clamp(1 - this.timer / total, 0, 1);
        this.squash = 1 + Math.sin(this.clock * 50) * 0.02;
        if (this.timer <= 0) this._cutPiece(game);
        break;
      }
      case 'hurt':
        this.timer -= dt;
        this._stepJump(dt);
        if (this.timer <= 0 && !this.jump) {
          this.hopsLeft = 1;
          this._toIdle(0.3);
        }
        break;
      case 'stabbed':
        // Frozen with the knife in his own crust, then he keels over.
        this.timer -= dt;
        this.squash = 1 + Math.sin(this.clock * 60) * 0.025;
        if (this.timer <= 0) {
          this.state = 'defeated';
          this.timer = 1.6;
          this.lyingDir = -this.facing;
        }
        break;
      case 'defeated':
        this.timer -= dt;
        this.tilt = clamp((1.6 - this.timer) / 0.5, 0, 1);
        this.alpha = clamp(this.timer / 0.8, 0, 1);
        if (this.timer <= 0) this.active = false;
        break;
      default:
        break;
    }

    this._checkToast(game);
  }

  // Music notes drifting up from his mouth while he whistles.
  _whistleNotes(dt, rate) {
    if (Math.random() >= dt * rate) return;
    this.notes.push({
      x: this.x + this.facing * 16,
      y: this.y - this.bodyH * 0.74,
      vx: this.facing * (30 + Math.random() * 40),
      vy: -70 - Math.random() * 40,
      life: 1.1,
      glyph: Math.random() < 0.5 ? '♪' : '♫',
    });
  }

  _crewBodyH(c) { return c.key === BOSS_KEY ? this.bodyH : FULL_BODY_H; }

  // Where each one wants to land — every bandit has his own habit:
  //   red   – lands right on the toast.
  //   green – reads the toast: where it's flying to, or, standing still, the
  //           side it will most likely jump to next (the roomier one).
  //   black – takes the arena corner nearer the toast, no hiding in corners.
  //   the Bandit himself – guards the middle.
  _crewAim(toast, key) {
    const a = this.arena;
    const tx = toast?.x ?? this.centerX;
    const jitter = (r) => (Math.random() - 0.5) * r;
    switch (key) {
      case 'bossBaguetteCrewRed':
        return tx + jitter(40);
      case 'bossBaguetteCrewGreen': {
        if (toast && !toast.onGround && Math.abs(toast.vx || 0) > 40) {
          // Roughly where the toast will be by the time he lands.
          return tx + clamp(toast.vx * CREW_LEAD_TIME, -CREW_LEAD_MAX, CREW_LEAD_MAX);
        }
        const roomRight = a.x + a.w - tx;
        const roomLeft = tx - a.x;
        return tx + (roomRight >= roomLeft ? 1 : -1) * (150 + Math.random() * 60);
      }
      case 'bossBaguetteCrewBlack':
        return tx < this.centerX ? a.x : a.x + a.w;
      case BOSS_KEY:
        return this.centerX + jitter(60);
      default:
        return a.x + 40 + Math.random() * (a.w - 80);
    }
  }

  // One crew member (or the Bandit) dropping in. (x, y) is the leading tip: his
  // feet. With `final` set it's the Bandit coming back for good, anywhere.
  _spawnCrew(toast, key, final = false) {
    const a = this.arena;
    this.crewCount++;
    const margin = key === BOSS_KEY ? 50 : 30;
    const fit = (x) => clamp(x, a.x + margin, a.x + a.w - margin);
    let landX = fit(final ? a.x + 40 + Math.random() * (a.w - 80) : this._crewAim(toast, key));
    // Keep a free spot on the floor: if his spot would close the last gap, he
    // shifts aside as little as possible (keeping his habit), and only falls
    // back to anywhere if that doesn't work.
    if (!final) {
      const aim = landX;
      let bestGap = this._widestFloorGap(landX);
      const tries = [];
      for (let d = 60; d <= 300; d += 60) tries.push(aim + d, aim - d);
      for (let i = 0; i < 10; i++) tries.push(a.x + 40 + Math.random() * (a.w - 80));
      for (const t of tries) {
        if (bestGap >= CREW_SAFE_GAP) break;
        const x = fit(t);
        const gap = this._widestFloorGap(x);
        if (gap > bestGap) { bestGap = gap; landX = x; }
      }
    }
    const side = Math.random() < 0.5 ? -1 : 1;
    const startY = -FULL_BODY_H - 20;
    const dx = side * Math.tan(CREW_ANGLE);
    const len = Math.hypot(dx, 1);
    this.crew.push({
      key,
      final,
      side,
      phase: 'fall',
      x: landX - dx * (a.floorY - startY),
      y: startY,
      dirX: dx / len,
      dirY: 1 / len,
      speed: 380 + Math.random() * 80,
      timer: 0,
      vx: 0,
      vy: 0,
      squash: 1,
    });
  }

  // Widest stretch of arena floor left free if a crew member lands at `newX`,
  // counting everyone falling (at their landing spot) or standing, and the
  // crawling pieces. Those leaping back up are on their way out and don't count.
  _widestFloorGap(newX) {
    const a = this.arena;
    const half = BODY_W / 2 + CREW_CLEARANCE;
    const spans = [[newX - half, newX + half]];
    for (const c of this.crew) {
      if (c.phase === 'fall') {
        const x = c.x + (c.dirX / c.dirY) * (a.floorY - c.y);
        spans.push([x - half, x + half]);
      } else if (c.phase === 'stand') {
        spans.push([c.x - half, c.x + half]);
      }
    }
    const pieceHalf = PIECE_LEN / 2 + CREW_CLEARANCE;
    for (const p of this.pieces) spans.push([p.x - pieceHalf, p.x + pieceHalf]);
    spans.sort((s, t) => s[0] - t[0]);
    let widest = 0;
    let edge = a.x;
    for (const [lo, hi] of spans) {
      widest = Math.max(widest, lo - edge);
      edge = Math.max(edge, hi);
    }
    return Math.max(widest, a.x + a.w - edge);
  }

  _cutPiece(game) {
    const toast = game.toast;
    const a = this.arena;
    if (this.cuts >= MAX_HP - 1) {
      // Nothing left to cut: the knife goes into his own crust instead.
      this.hp = 0;
      this.state = 'stabbed';
      this.timer = 1.1;
      this.flash = 0.6;
      this.defeated = true;
      game.shake = Math.max(game.shake || 0, 12);
      this._sfx(game, 'stab');
      for (const c of this.crew) this._puff(c.x, Math.min(c.y, a.floorY) - 20, 8, 30);
      this.crew = [];
      for (const p of this.pieces) this._puff(p.x, a.floorY - 6, 8, 30);
      this.pieces = [];
      return;
    }
    this.hp--;
    this.flash = 0.5;
    game.shake = Math.max(game.shake || 0, 9);
    this._sfx(game, 'damage');
    this._puff(this.x, a.floorY - 6, 10, 30, 1.2);
    const dir = toast && toast.x < this.x ? -1 : 1;
    // The piece pops out sideways, lands and starts crawling toward the toast.
    this.pieces.push({
      x: this.x + dir * 20,
      y: a.floorY - PIECE_H / 2 - 30,
      vx: dir * 160,
      vy: -420,
      dir,
      airborne: true,
      grace: 0.6,
      phase: Math.random() * Math.PI * 2,
      spin: 0,
    });
    // Startled little hop off the spot, so the piece has room to land.
    this.state = 'hurt';
    this.timer = 0.6;
    this._startJump(clamp(this.x - dir * 90, this.minX, this.maxX), a.floorY, 120, 0.45, () => this._land(game, 0.6));
  }

  _updateProjectiles(dt, game) {
    const a = this.arena;
    const toast = game.toast;
    const canKill = toast && !toast.burning && !game.won && !game.launchIntroActive;
    const toastRect = canKill ? game._getToastAABB() : null;

    for (let i = this.crew.length - 1; i >= 0; i--) {
      const c = this.crew[i];
      if (c.phase === 'fall') {
        c.speed = Math.min(980, c.speed + 900 * dt);
        c.x += c.dirX * c.speed * dt;
        c.y += c.dirY * c.speed * dt;
        if (c.y >= a.floorY && c.final) {
          // The fight goes on from where he lands.
          this.crew.splice(i, 1);
          this.x = clamp(c.x, this.minX, this.maxX);
          this._land(game, 2);
          this._sfx(game, 'landing');
          this._toIdle(0.6);
          continue;
        }
        if (c.y >= a.floorY) {
          c.y = a.floorY;
          c.phase = 'stand';
          c.timer = CREW_STAND;
          c.squash = 0.85;
          game.shake = Math.max(game.shake || 0, 4);
          this._sfx(game, 'landing');
          this._puff(c.x, a.floorY - 4, 6, 40, 0.8);
        }
      } else if (c.phase === 'stand') {
        // Recover from the landing, then crouch for the jump back up.
        c.timer -= dt;
        const p = 1 - c.timer / CREW_STAND;
        c.squash = p < 0.3 ? lerp(0.85, 1, p / 0.3) : lerp(1, 0.88, (p - 0.3) / 0.7);
        if (c.timer <= 0) {
          c.phase = 'leap';
          c.vy = -700;
          c.vx = -c.side * (40 + Math.random() * 60);
          c.squash = 1.08;
          this._sfx(game, 'jump');
          this._puff(c.x, a.floorY - 4, 6, 30);
        }
      } else {
        c.vy -= 1600 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.squash = lerp(c.squash, 1.04, Math.min(1, dt * 8));
        // Gone once his feet are above the top of the screen.
        if (c.y < -20) { this.crew.splice(i, 1); continue; }
      }
      if (!toastRect) continue;
      const bodyH = this._crewBodyH(c);
      if (c.phase === 'fall') {
        for (let k = 0; k < 5; k++) {
          const d = (k / 4) * bodyH * 0.85;
          if (circleHitsRect(c.x - c.dirX * d, c.y - c.dirY * d, BODY_W * 0.6, toastRect)) {
            game._startHazardDeathAnimation('knock', c.dirX >= 0 ? 1 : -1);
            return;
          }
        }
      } else {
        const h = bodyH * c.squash;
        if (overlap(toastRect, { x: c.x - BODY_W / 2, y: c.y - h, w: BODY_W, h })) {
          game._startHazardDeathAnimation('knock', toast.x >= c.x ? 1 : -1);
          return;
        }
      }
    }

    for (const p of this.pieces) {
      p.phase += dt * 7 * this.speed;
      if (p.airborne) {
        p.vy += PIECE_G * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.spin += dt * 9 * p.dir;
        if (p.y >= a.floorY - PIECE_H / 2) {
          p.y = a.floorY - PIECE_H / 2;
          p.airborne = false;
          p.spin = 0;
          this._puff(p.x, a.floorY - 4, 4, 20, 0.6);
        }
      } else {
        p.grace = Math.max(0, p.grace - dt);
        // Inchworm crawl: surges forward while stretching, pauses while bunching up.
        const surge = Math.max(0, Math.sin(p.phase));
        p.x += p.dir * (30 + 170 * surge) * this.speed * 0.6 * dt;
      }
      const lo = a.x + PIECE_LEN / 2 + 2;
      const hi = a.x + a.w - PIECE_LEN / 2 - 2;
      if (p.x < lo) { p.x = lo; p.dir = 1; p.vx = Math.abs(p.vx); }
      if (p.x > hi) { p.x = hi; p.dir = -1; p.vx = -Math.abs(p.vx); }
      if (toastRect && !p.airborne && p.grace <= 0
        && overlap(toastRect, { x: p.x - PIECE_LEN / 2 + 3, y: p.y - PIECE_H / 2 + 4, w: PIECE_LEN - 6, h: PIECE_H - 4 })) {
        game._startHazardDeathAnimation('knock', toast.x >= p.x ? 1 : -1);
        return;
      }
    }

    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.life -= dt;
      d.vy += 600 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.life <= 0) this.dust.splice(i, 1);
    }

    for (let i = this.notes.length - 1; i >= 0; i--) {
      const n = this.notes[i];
      n.life -= dt;
      n.x += (n.vx + Math.sin(n.life * 9) * 30) * dt;
      n.y += n.vy * dt;
      if (n.life <= 0) this.notes.splice(i, 1);
    }
  }

  _checkToast(game) {
    const t = game.toast;
    if (!t || t.burning || game.won || game.launchIntroActive || !this._isHarmful()) return;
    if (this.y < OFFSCREEN_Y + 20) return;
    if (!overlap(game._getToastAABB(), this.getBodyRect())) return;
    game._startHazardDeathAnimation('knock', t.x >= this.x ? 1 : -1);
  }

  getHud() {
    if (this.state === 'stabbed') return { text: 'OOPS! HE STABBED HIMSELF!', sub: '' };
    if (this.defeated) return { text: 'BANDIT DEFEATED — REACH THE TOASTER', sub: '' };
    if (!this.active) return { text: 'BOSS: THE BAGUETTE BANDIT', sub: '' };
    const lastCut = this.cuts >= MAX_HP - 1;
    const text = {
      kickMove: 'FLYING KICK INCOMING!',
      kickWindup: 'JUMP OVER HIM!',
      kick: 'JUMP OVER HIM!',
      whistle: 'HE IS WHISTLING FOR HIS CREW!',
      crew: 'BANDIT CREW! WATCH THE SHADOWS!',
      crewReturn: 'WATCH THE SHADOW!',
      cutWindup: lastCut ? 'THERE IS NOTHING LEFT TO CUT...' : 'HE IS CUTTING HIMSELF!',
      hurt: 'WATCH THE CRAWLING CRUST!',
    }[this.state] || 'THE BAGUETTE BANDIT';
    return { text, sub: '' };
  }

  // Draws a Bandit sprite (his own frame or a crew member) with its feet at (0, 0).
  _drawSprite(ctx, img, feetV) {
    const S = DRAW_SIZE;
    if (ready(img)) {
      ctx.drawImage(img, -SPRITE_CENTER_U * S, -feetV * S, S, S);
    } else {
      ctx.fillStyle = '#c98f45';
      ctx.fillRect(-BODY_W / 2, -(feetV - SPRITE_TOP_V) * S, BODY_W, (feetV - SPRITE_TOP_V) * S);
    }
  }

  _drawKnife(ctx, knife) {
    if (ready(knife)) {
      ctx.drawImage(knife, -10, -36, 20, 72);
    } else {
      ctx.fillStyle = '#d8dde3';
      ctx.fillRect(-4, -34, 8, 50);
      ctx.fillStyle = '#5a3a1c';
      ctx.fillRect(-5, 14, 10, 20);
    }
  }

  _drawPiece(ctx, img) {
    if (ready(img)) {
      const nw = img.naturalWidth;
      const nh = img.naturalHeight;
      ctx.drawImage(img, PIECE_SRC.u * nw, PIECE_SRC.v * nh, PIECE_SRC.w * nw, PIECE_SRC.h * nh,
        -PIECE_LEN / 2, -PIECE_H / 2, PIECE_LEN, PIECE_H);
      return;
    }
    // Procedural fallback until the piece texture exists: a crust chunk lying
    // on its side with the light cut faces at both ends.
    ctx.fillStyle = '#c98f45';
    ctx.strokeStyle = '#1e1208';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-PIECE_LEN / 2, -PIECE_H / 2, PIECE_LEN, PIECE_H, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f4dca0';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * (PIECE_LEN / 2 - 1), 0, 4, PIECE_H / 2 - 1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = '#7a4a1c';
    ctx.beginPath();
    ctx.moveTo(-5, PIECE_H / 2 - 6);
    ctx.lineTo(5, -PIECE_H / 2 + 6);
    ctx.stroke();
  }

  draw(ctx, camX, images = {}) {
    const frame = this.frame;
    const img = images[FRAME_KEYS[frame]] || images.bossBaguette;
    const a = this.arena;
    const floor = a.floorY;

    // Landing shadows of the falling crew.
    ctx.save();
    for (const b of this.crew) {
      if (b.phase !== 'fall') continue;
      const landX = b.x + (b.dirX / b.dirY) * (floor - b.y);
      const k = clamp((b.y + FULL_BODY_H) / (floor + FULL_BODY_H), 0, 1);
      ctx.fillStyle = `rgba(0, 0, 0, ${0.12 + k * 0.3})`;
      ctx.beginPath();
      ctx.ellipse(landX - camX, floor - 2, 14 + k * 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crawling pieces.
    for (const p of this.pieces) {
      ctx.save();
      const stretch = p.airborne ? 0 : Math.sin(p.phase) * 0.14;
      ctx.translate(p.x - camX, p.y + PIECE_H / 2);
      if (p.grace > 0 && !p.airborne && Math.floor(p.grace * 12) % 2 === 0) ctx.globalAlpha = 0.5;
      ctx.scale(p.dir * (1 + stretch), 1 - stretch * 0.6);
      ctx.translate(0, -PIECE_H / 2);
      ctx.rotate(p.spin);
      this._drawPiece(ctx, images.bossBaguettePiece);
      ctx.restore();
    }

    // The Bandit.
    if (this.active && this.y > OFFSCREEN_Y + 20) {
      const bodyH = this.bodyH;
      // Rotate around his body centre; flying feet first he hangs just above the floor.
      const cy = lerp(this.y - bodyH / 2, floor - KICK_HOVER - KICK_THICKNESS / 2, this.state === 'defeated' ? 0 : this.tilt);
      ctx.save();
      ctx.globalAlpha = this.alpha;
      ctx.translate(this.x - camX, cy);
      ctx.rotate(this.tilt * this.lyingDir * (Math.PI / 2));
      ctx.scale(-this.facing * (1 / this.squash), this.squash);
      if (this.flash > 0 && Math.floor(this.flash * 20) % 2 === 0) {
        ctx.filter = 'sepia(1) saturate(6) hue-rotate(-50deg) brightness(1.1)';
      }
      ctx.translate(0, bodyH / 2);
      this._drawSprite(ctx, img, FRAME_FEET_V[frame]);
      if (this.state === 'stabbed' || this.state === 'defeated') {
        // The knife stuck in his side, blade first (sprite space: -x is his front).
        ctx.translate(-BODY_W / 2 - 14, -bodyH * 0.42);
        ctx.rotate(-Math.PI / 2 - 0.25);
        this._drawKnife(ctx, images.knife);
      }
      ctx.restore();

      // Knife swing while he cuts a piece off himself.
      if (this.state === 'cutWindup') {
        const s = this.knifeSwing;
        const raise = s < 0.8 ? s / 0.8 : 1 - (s - 0.8) / 0.2;
        const cutY = this.y - this.cutHeight;
        ctx.save();
        ctx.translate(this.x - camX + this.facing * 26, cutY - raise * 40);
        ctx.rotate(this.facing * (-0.5 - raise * 0.9));
        ctx.scale(this.facing, 1);
        this._drawKnife(ctx, images.knife);
        ctx.restore();
        // Dotted cut line telegraph.
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.4 + 0.4 * Math.sin(this.clock * 20)})`;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(this.x - camX - BODY_W / 2 - 4, cutY);
        ctx.lineTo(this.x - camX + BODY_W / 2 + 4, cutY);
        ctx.stroke();
        ctx.restore();
      }

      // Speed streaks behind him while he flies.
      if (this.state === 'kick') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 2;
        const back = this.x - this.kickDir * (bodyH / 2 + 6) - camX;
        for (let i = 0; i < 4; i++) {
          const yy = floor - KICK_HOVER - 6 - i * 10;
          const l = 30 + ((this.clock * 600 + i * 37) % 40);
          ctx.beginPath();
          ctx.moveTo(back, yy);
          ctx.lineTo(back - this.kickDir * l, yy);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Bandit crew: feet first along the fall direction ((x, y) is the tip:
    // his feet), then upright while standing and jumping back up.
    for (const c of this.crew) {
      ctx.save();
      ctx.translate(c.x - camX, c.y);
      if (c.phase === 'fall') {
        ctx.rotate(Math.atan2(-c.dirX, c.dirY));
        ctx.scale(-c.side, 1);
      } else {
        ctx.scale(-c.side / c.squash, c.squash);
      }
      if (c.key === BOSS_KEY) this._drawSprite(ctx, img, FRAME_FEET_V[frame]);
      else this._drawSprite(ctx, images[c.key] || images.bossBaguette, FRAME_FEET_V[0]);
      ctx.restore();
    }

    // Whistled notes.
    if (this.notes.length) {
      ctx.save();
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#1e1208';
      for (const n of this.notes) {
        ctx.globalAlpha = clamp(n.life * 2, 0, 1);
        ctx.fillStyle = '#fff6dc';
        ctx.strokeText(n.glyph, n.x - camX, n.y);
        ctx.fillText(n.glyph, n.x - camX, n.y);
      }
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
