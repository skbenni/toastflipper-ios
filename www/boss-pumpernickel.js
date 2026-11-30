// The Pumpernickel Panzer — Level 100, the last boss. A light bullet-hell
// fight: the tank fills the arena with slow, readable bullets, and every
// pattern has a safe spot the toast reaches by standing still or one hop.
// He can only be hurt while his head is out of the hatch: it hides while he
// shoots and pops out after every two patterns, and then touching any part
// of the tank is a hit. The rest of the time, touching the tank destroys the
// toast, like every boss. He never drives into the toast himself.
// Every attack is announced: he shouts, the tank rumbles and the gun it
// fires from glows hotter through the windup; the barrel tilts toward the
// aim and mortar shells throw shadows on the floor. He keeps his distance
// (KEEP_AWAY) so there is room to read it.
// Patterns (phase = hits taken + 1):
//   fan    – three shells around the toast: lying still, it is in a gap.
//   roll   – big shells bounce along the floor away from him, each aimed so
//            the toast's spot is in the middle of an arc: lying still, they
//            sail over it. A shadow marks where each one lands next.
//   mortar – he tilts up and fires into the sky; shells fall where shadows
//            grow on the floor. One stretch near the toast stays clear.
//   seeds  – short bursts of rye grains skimming the floor: hop each one.
//   flak   – (phase 2+) a shell stops in mid-air, blinks and bursts into a
//            slow ring of grains.
//   wall   – (phase 2+) columns of grains cross the arena one after another
//            (2, then 3 in phase 3). Their gaps alternate between the floor
//            (stay down) and the air (hop through it).
// Phase 2: he creeps toward the toast (never closer than KEEP_AWAY) while firing fans, and the tank goes
// darker and smokes. Phase 3: a light mortar rain falls during fans, rolls,
// flak and walls, the head stays out for less time.
// Art (assets/bosses/pumpernickelpanzer/): PumpernickelPanzer.png (the tank,
// open hatch, no head) and PanzerHead.png share one 1024² frame, so the head
// is drawn at the same offset and clipped by the hatch to duck in; Shell.png
// (points right) and Grain.png are every bullet. Damage, explosions, smoke,
// and the defeat are drawn in code.

const MAX_HP = 3;
// His non-voice sounds, borrowed from the Brioche Baron's set.
const BARON_SFX = { shot: 'dash', burst: 'damage' };
// The tank sprite: 1024², art spans u 40–990, v 242–901, barrel to the left.
const DRAW_SIZE = 280;
const S = DRAW_SIZE / 1024;
const CENTER_U = 515;
const FEET_V = 901;
// Art pixel → offset from his feet (left-facing, y up is negative).
const ax = (u) => (u - CENTER_U) * S;
const ay = (v) => (v - FEET_V) * S;
// Solids, relative to his feet (left-facing).
const HULL = { x0: ax(80), x1: ax(970), top: ay(506) };
const TURRET = { x0: ax(300), x1: ax(790), top: ay(338) };
// The barrel's box (unrotated); the tilt is applied to its corners.
const BARREL = { x0: ax(62), x1: ax(300), y0: ay(436), y1: ay(356) };
// The art is a 3/4 view: the far tread ends higher than the near one, so the
// sprite sits this far into the shelf to stand on it.
const SINK = 22;
const MUZZLE = { x: ax(78), y: ay(397) };
const FRONT_GUN = { x: ax(70), y: -12 };
const EXHAUST = { x: ax(960), y: ay(520) };
// The hatch hole (an ellipse in the art) and the head's touch box when out.
const HOLE = { x: ax(537), y: ay(322), rx: 162 * S, ry: 28 * S };
const HEAD_BOX = { x0: ax(385), x1: ax(690), y0: ay(130), y1: ay(340) };
// Head offset (px down from fully out) while it is hidden in the hatch.
const POP_HIDDEN = 66;
const HALF_W = Math.max(-HULL.x0, HULL.x1);

const SHELL_DRAW = 42;
const SHELL_R = 9;
const BIG_SCALE = 1.35;
const GRAIN_DRAW = 26;
const GRAIN_R = 4.5;

const WINDUP = 1.15;
// Room left between his hull and the toast when he drives or creeps.
const KEEP_AWAY = 300;
// Head out after every this many patterns, for this long per phase.
const PATTERNS_PER_EXPOSE = 2;
const EXPOSE_TIME = [2.6, 2.1, 1.7];
const DRIVE_SPEED = 150;
const MORTAR_FALL_SPEED = 470;
const MORTAR_SAFE_HALF = 95;
const WALL_SPEED = 170;
// Seconds between the walls of one wall pattern.
const WALL_SPACING = 1.5;
const WALL_STEP = 30;
const WALL_TOP = 150;
// The wall's gaps: the floor (a toast lying there is below 478), or a
// stretch in the air a hop reaches (the floor rows are filled then).
const WALL_GAPS = [{ y0: 478, y1: 600 }, { y0: 330, y1: 460 }];
const SEED_BURST = 4;
// Roll shells: gravity, launch speed up, and the bounce periods (s) tried
// when fitting the arcs over the toast.
const ROLL_G = 900;
const ROLL_UP = 136;
const ROLL_PERIODS = [0.85, 0.95, 1.05, 1.15, 1.25];
const ROLL_MIN_VX = 170;
const ROLL_MAX_VX = 320;

const SMOKE_COLORS = ['#3b3632', '#57504a', '#6e665e'];
const FIRE_COLORS = ['#ffd27a', '#ff9a3c', '#f0592a'];
const CRUMB_COLORS = ['#3d2516', '#5a3720', '#7a5232', '#c49a63'];

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function ease(t) { return t * t * (3 - 2 * t); }
function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
function circleHitsRect(cx, cy, r, rect) {
  const nx = clamp(cx, rect.x, rect.x + rect.w);
  const ny = clamp(cy, rect.y, rect.y + rect.h);
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}
const ready = (im) => im && im.complete && im.naturalWidth > 0;

export class PumpernickelPanzer {
  constructor({ x, w, floorY, triggerX }) {
    this.arena = { x, w, floorY, triggerX };
    this.hull = { x: 0, y: 0, w: 0, h: 0 };
    this.turret = { x: 0, y: 0, w: 0, h: 0 };
    this.reset();
  }

  reset() {
    const a = this.arena;
    this.active = false;
    this.defeated = false;
    this.hp = MAX_HP;
    this.maxHp = MAX_HP;
    this.x = a.x + a.w - 260;
    this.dropY = 0;
    this.dropVy = 0;
    this.facing = -1;
    this.turnSquash = 1;
    this.tilt = 0;
    this.tiltTarget = 0;
    this.pop = POP_HIDDEN;
    this.popTarget = POP_HIDDEN;
    this.state = 'dormant';
    this.timer = 0;
    this.pattern = null;
    this.lastPattern = null;
    this.patternsSinceExpose = 0;
    this.driveTo = null;
    this.rumble = 0;
    this.flash = 0;
    this.muzzleFlash = 0;
    this.bullets = [];
    this.particles = [];
    this.head = null;
    this.hudKey = '';
    this.wasPastTrigger = false;
    this.clock = 0;
    this.shakeX = 0;
    this._placeSolids();
  }

  get hits() { return MAX_HP - this.hp; }
  get phase() { return Math.min(3, this.hits + 1); }
  get speed() { return 1 + this.hits * 0.12; }
  get mirror() { return -this.facing; }
  get centerX() { return this.arena.x + this.arena.w / 2; }
  get minX() { return this.arena.x + HALF_W + 45; }
  get maxX() { return this.arena.x + this.arena.w - HALF_W - 45; }
  get feetY() { return this.arena.floorY + this.dropY; }

  _rectFor(box, x = this.x) {
    const m = this.mirror;
    const l = x + Math.min(box.x0 * m, box.x1 * m);
    const r = x + Math.max(box.x0 * m, box.x1 * m);
    return { l, r };
  }

  _placeSolids(x = this.x) {
    const floor = this.feetY;
    const h = this._rectFor(HULL, x);
    Object.assign(this.hull, { x: h.l, y: floor + HULL.top, w: h.r - h.l, h: -HULL.top });
    const t = this._rectFor(TURRET, x);
    Object.assign(this.turret, { x: t.l, y: floor + TURRET.top, w: t.r - t.l, h: HULL.top - TURRET.top });
  }

  _syncGateSaws(game) {
    const level = game.level;
    const room = level?.breadcutterRoom;
    if (!level?.bossGateSaws || !room?.bossGateRoom) return;
    level.breadcutters = level.bossGateSaws;
    room.active = this.active && !this.defeated;
  }

  // His voice (BOSS_VOICES.panzer in audio.js: fire, pop, duck, damage,
  // wreck); shots, grain bursts and landings still borrow the Brioche Baron's
  // sounds.
  _sfx(game, name) {
    const audio = game.audioManager;
    if (audio?.playBossVoice?.('panzer', name)) return;
    audio?.playBossSfx?.(BARON_SFX[name] ?? name);
  }

  _canKill(game) {
    const t = game.toast;
    return Boolean(t && !t.burning && !t.hidden && !game.won && !game.launchIntroActive);
  }

  // A point on the tank (left-facing offsets) in the world, tilt included.
  _local(p) {
    const c = Math.cos(this.tilt);
    const s = Math.sin(this.tilt);
    const rx = p.x * c - p.y * s;
    const ry = p.x * s + p.y * c;
    return { x: this.x + this.shakeX + rx * this.mirror, y: this.feetY + ry };
  }

  _barrelRect() {
    const pts = [[BARREL.x0, BARREL.y0], [BARREL.x0, BARREL.y1], [BARREL.x1, BARREL.y0], [BARREL.x1, BARREL.y1]]
      .map(([x, y]) => this._local({ x, y }));
    const xs = pts.map((q) => q.x);
    const ys = pts.map((q) => q.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }

  // Everything that destroys the toast on touch: hull, turret, barrel.
  _touchesTank(rect) {
    return overlap(rect, this.hull) || overlap(rect, this.turret) || overlap(rect, this._barrelRect());
  }

  _muzzle() { return this._local(MUZZLE); }

  _headRect() {
    const r = this._rectFor(HEAD_BOX);
    return { x: r.l, y: this.feetY + HEAD_BOX.y0 + this.pop, w: r.r - r.l, h: HEAD_BOX.y1 - HEAD_BOX.y0 };
  }

  _toastPoint(game) {
    const t = game.toast;
    return { x: t?.x ?? this.centerX, y: t?.y ?? this.arena.floorY - 10 };
  }

  // ---- particles -------------------------------------------------------

  _particle(p) { this.particles.push(p); }

  _smoke(x, y, count = 1, spread = 10, power = 1) {
    for (let i = 0; i < count; i++) {
      this._particle({
        x: x + rand(-spread, spread), y: y + rand(-spread, spread) * 0.5,
        vx: rand(-20, 20) * power, vy: rand(-70, -30) * power,
        r: rand(5, 9), grow: rand(10, 18), life: rand(0.8, 1.4), max: 1.4,
        color: SMOKE_COLORS[Math.floor(Math.random() * SMOKE_COLORS.length)], kind: 'smoke',
      });
    }
  }

  _sparks(x, y, count = 6, power = 1, colors = FIRE_COLORS) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = rand(80, 260) * power;
      this._particle({
        x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 40,
        r: rand(1.5, 3.5), grow: 0, life: rand(0.25, 0.5), max: 0.5,
        color: colors[Math.floor(Math.random() * colors.length)], kind: 'spark',
      });
    }
  }

  _explosion(x, y, size = 1) {
    this._sparks(x, y, Math.round(14 * size), 1.2 * size);
    this._smoke(x, y, Math.round(8 * size), 22 * size, 1.4);
    this._particle({ x, y, vx: 0, vy: 0, r: 10 * size, grow: 90 * size, life: 0.22, max: 0.22, color: '#ffe2a0', kind: 'flash' });
    for (let i = 0; i < 6 * size; i++) this._crumb(x, y, 1.2);
  }

  _crumb(x, y, power = 1) {
    const ang = -Math.PI / 2 + rand(-1.2, 1.2);
    const sp = rand(120, 320) * power;
    this._particle({
      x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
      r: rand(2, 4), grow: 0, life: rand(0.5, 0.9), max: 0.9, gravity: 1300,
      color: CRUMB_COLORS[Math.floor(Math.random() * CRUMB_COLORS.length)], kind: 'crumb',
    });
  }

  _updateParticles(dt) {
    const floor = this.arena.floorY;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += p.grow * dt;
      if (p.gravity) {
        p.vy += p.gravity * dt;
        if (p.y > floor - 2) { p.y = floor - 2; p.vy *= -0.3; p.vx *= 0.6; }
      } else if (p.kind === 'spark') {
        p.vx *= 1 - Math.min(1, dt * 3);
        p.vy = p.vy * (1 - Math.min(1, dt * 3)) + 200 * dt;
      } else if (p.kind === 'smoke') {
        p.vx *= 1 - Math.min(1, dt * 1.5);
      }
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  // ---- bullets ---------------------------------------------------------

  _bullet(x, y, vx, vy, extra = {}) {
    const grain = extra.grain;
    const scale = extra.scale || 1;
    this.bullets.push({
      x, y, vx, vy,
      r: (grain ? GRAIN_R : SHELL_R) * scale,
      size: (grain ? GRAIN_DRAW : SHELL_DRAW) * scale,
      g: 0,
      grow: extra.grow ?? 0,
      ...extra,
    });
  }

  _fireShell(angle, speed, extra = {}) {
    const m = this._muzzle();
    this._bullet(m.x, m.y, Math.cos(angle) * speed, Math.sin(angle) * speed, extra);
    this._muzzleBlast(m.x, m.y);
  }

  _muzzleBlast(x, y) {
    this.muzzleFlash = 0.1;
    this._sparks(x, y, 5, 0.6);
    this._smoke(x, y, 2, 4, 0.6);
  }

  _popBullet(b, i, puff = true) {
    if (puff) {
      if (b.grain) this._sparks(b.x, b.y, 3, 0.4, CRUMB_COLORS);
      else this._explosion(b.x, b.y, 0.45 * (b.scale || 1));
    }
    this.bullets.splice(i, 1);
  }

  _updateBullets(dt, game) {
    const a = this.arena;
    const floor = a.floorY;
    const toast = game.toast;
    const toastRect = this._canKill(game) ? game._getToastAABB() : null;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.grow = Math.min(1, b.grow + dt * 8);
      if (b.flak) {
        // Slows to a stop at its point, blinks, then bursts into a ring.
        b.t += dt;
        const p = ease(clamp(b.t / b.travel, 0, 1));
        b.x = lerp(b.fromX, b.toX, p);
        b.y = lerp(b.fromY, b.toY, p) - Math.sin(p * Math.PI) * 40;
        b.vx = b.toX - b.fromX;
        b.vy = b.toY - b.fromY;
        if (b.t >= b.travel + b.arm) {
          const n = b.ring;
          const turn = Math.random() * Math.PI;
          for (let k = 0; k < n; k++) {
            const ang = turn + (k / n) * Math.PI * 2;
            this._bullet(b.x, b.y, Math.cos(ang) * b.ringSpeed, Math.sin(ang) * b.ringSpeed, { grain: true, grow: 0.5 });
          }
          this._sfx(game, 'burst');
          this._popBullet(b, i);
          continue;
        }
      } else {
        b.vy += b.g * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }

      if (b.decor) {
        if (b.y < -80) this.bullets.splice(i, 1);
        continue;
      }
      if (toastRect && circleHitsRect(b.x, b.y, b.r, toastRect)) {
        this._popBullet(b, i);
        game._startHazardDeathAnimation('knock', toast.x >= b.x ? 1 : -1);
        continue;
      }
      if (b.skip) {
        if (b.y + b.r >= floor && b.vy > 0) {
          b.y = floor - b.r;
          b.vy = -b.skip;
          this._sparks(b.x, floor - 2, 3, 0.4, CRUMB_COLORS);
        }
        if (b.x < a.x - 10 || b.x > a.x + a.w + 10) this._popBullet(b, i);
        continue;
      }
      if (!b.wall && b.y + b.r * 0.6 >= floor && b.vy > 0) {
        if (b.mortar) game.shake = Math.max(game.shake || 0, 3);
        this._popBullet(b, i);
        continue;
      }
      if (b.x < a.x - 60 || b.x > a.x + a.w + 60 || b.y > floor + 40 || b.y < -400) this.bullets.splice(i, 1);
    }
  }

  // ---- patterns --------------------------------------------------------

  _choosePattern() {
    const pool = ['fan', 'roll', 'mortar', 'seeds'];
    if (this.phase >= 2) pool.push('flak', 'wall');
    const options = pool.filter((id) => id !== this.lastPattern);
    const pick = options[Math.floor(Math.random() * options.length)];
    this.lastPattern = pick;
    return pick;
  }

  _faceToast(game) {
    const t = game.toast;
    if (!t) return;
    const want = t.x >= this.x ? 1 : -1;
    if (want !== this.facing) {
      this.facing = want;
      this.turnSquash = 0.6;
      this._placeSolids();
    }
  }

  _startWindup(game) {
    const id = this._choosePattern();
    const a = this.arena;
    this.pattern = { id, t: 0, left: 0, shot: 0 };
    this.state = 'windup';
    this.timer = WINDUP;
    // The tell, the same for every attack: his shout, a rumble through the
    // whole windup, and the gun it fires from glowing up (drawn in _drawTank).
    this.rumble = WINDUP;
    this._sfx(game, 'fire');
    if (id !== 'mortar' && id !== 'wall') this._faceToast(game);
    const tp = this._toastPoint(game);
    const p = this.pattern;
    switch (id) {
      case 'mortar':
        this.tiltTarget = 0.28;
        break;
      case 'seeds':
        this.rumble = WINDUP;
        break;
      case 'flak': {
        p.points = [];
        const n = this.phase >= 3 ? 3 : 2;
        for (let k = 0; k < n; k++) {
          const x = clamp(tp.x + rand(-180, 180), a.x + 120, a.x + a.w - 120);
          p.points.push({ x, y: rand(250, 330) });
        }
        break;
      }
      case 'wall': {
        // Starts at the arena side away from the toast so there is time to
        // see the gap coming.
        const fromLeft = tp.x > this.centerX;
        p.dir = fromLeft ? 1 : -1;
        p.startX = fromLeft ? a.x + 12 : a.x + a.w - 12;
        this.rumble = WINDUP;
        break;
      }
      default:
        break;
    }
  }

  _startPattern(game) {
    const p = this.pattern;
    const a = this.arena;
    const tp = this._toastPoint(game);
    this.state = 'fire';
    p.shot = 0;
    switch (p.id) {
      case 'fan':
        p.left = this.phase >= 2 ? 2 : 1;
        break;
      case 'roll':
        p.left = this.phase >= 2 ? 4 : 3;
        break;
      case 'mortar':
        p.left = 8 + this.hits * 2;
        p.safeX = clamp(tp.x + rand(-160, 160), a.x + MORTAR_SAFE_HALF + 10, a.x + a.w - MORTAR_SAFE_HALF - 10);
        p.decor = 4;
        break;
      case 'seeds':
        p.left = this.phase >= 2 ? 4 : 3;
        p.inBurst = 0;
        break;
      case 'flak':
        p.left = p.points.length;
        break;
      case 'wall': {
        p.left = this.phase >= 3 ? 3 : 2;
        // Gaps alternate, starting with either one.
        const first = Math.floor(Math.random() * WALL_GAPS.length);
        p.gaps = Array.from({ length: p.left }, (_, k) => WALL_GAPS[(first + k) % WALL_GAPS.length]);
        p.time = (p.left - 1) * WALL_SPACING + (a.w + 40) / WALL_SPEED;
        break;
      }
      default:
        break;
    }
    // Phase 3: a light mortar rain on top of the aimed patterns.
    p.overlay = this.phase >= 3 && ['fan', 'roll', 'flak', 'wall'].includes(p.id)
      ? { left: 5, shot: 0.5, safeX: clamp(tp.x + rand(-140, 140), a.x + MORTAR_SAFE_HALF + 10, a.x + a.w - MORTAR_SAFE_HALF - 10) }
      : null;
  }

  // Grain heights of the wall: every WALL_STEP from WALL_TOP, plus one just
  // above the floor so a toast lying there is covered too.
  _wallYs(gap) {
    const floor = this.arena.floorY;
    const ys = [];
    for (let y = WALL_TOP; y <= floor - 20; y += WALL_STEP) ys.push(y);
    ys.push(floor - 9);
    return ys.filter((y) => y <= gap.y0 || y >= gap.y1);
  }

  _spawnWall(p, gap) {
    for (const y of this._wallYs(gap)) {
      this._bullet(p.startX, y, p.dir * WALL_SPEED, 0, { grain: true, wall: true, grow: 0.3 });
    }
  }

  _mortarDrop(safeX) {
    const a = this.arena;
    let x = rand(a.x + 20, a.x + a.w - 20);
    const edge = MORTAR_SAFE_HALF + SHELL_R;
    if (Math.abs(x - safeX) < edge) {
      const left = safeX - edge;
      const right = safeX + edge;
      x = (x < safeX && left > a.x + 20) || right > a.x + a.w - 20 ? left : right;
    }
    // Falls point first; its shadow shows where it lands.
    this._bullet(x, -60, 0, MORTAR_FALL_SPEED, { mortar: true, grow: 1 });
  }

  // Runs the current pattern; true once it has fired everything.
  _updatePattern(dt, game) {
    const p = this.pattern;
    const tp = this._toastPoint(game);
    p.t += dt;
    p.shot -= dt;
    const muzzle = this._muzzle();
    const aimAngle = Math.atan2(tp.y - muzzle.y, tp.x - muzzle.x);
    if (p.overlay && p.overlay.left > 0) {
      p.overlay.shot -= dt;
      if (p.overlay.shot <= 0) {
        p.overlay.left--;
        p.overlay.shot = 0.45;
        this._mortarDrop(p.overlay.safeX);
      }
    }
    switch (p.id) {
      case 'fan': {
        this._aimTilt(tp);
        // Phase 2+: creeps toward the toast while firing.
        if (this.phase >= 2) this._creep(dt, game, tp.x);
        if (p.shot <= 0 && p.left > 0) {
          p.left--;
          p.shot = 0.9;
          // Three shells, the toast's spot between two of them (the gap
          // switches side every volley): lying still is safe, a hop is not
          // needed. The gap is ~0.36 rad, over 100 px wide at his distance.
          const n = 3;
          const step = 0.36;
          const offset = (p.left % 2 ? 1 : -1) * step / 2;
          const speed = Math.min(240, 200 * this.speed);
          for (let k = 0; k < n; k++) this._fireShell(aimAngle + (k - (n - 1) / 2) * step + offset, speed);
          this._sfx(game, 'shot');
          game.shake = Math.max(game.shake || 0, 3);
        }
        return p.left <= 0 && p.shot <= 0.3;
      }
      case 'roll':
        this.tiltTarget = -0.06;
        if (p.shot <= 0 && p.left > 0) {
          p.left--;
          p.shot = 1.05 / this.speed;
          const arc = this._rollArc(muzzle, tp);
          this._bullet(muzzle.x, muzzle.y, arc.vx, arc.vy, { scale: BIG_SCALE, g: ROLL_G, skip: arc.skip });
          this._muzzleBlast(muzzle.x, muzzle.y);
          this._sfx(game, 'shot');
          game.shake = Math.max(game.shake || 0, 4);
        }
        return p.left <= 0 && p.shot <= 0.4;
      case 'mortar':
        this.tiltTarget = 0.28;
        if (p.decor > 0 && p.shot <= 0) {
          // Fires up out of sight first; the rain follows.
          p.decor--;
          p.shot = 0.18;
          this._fireShell(-Math.PI / 2 + (this.facing > 0 ? 0.35 : -0.35), 900, { decor: true, grow: 1 });
          this._sfx(game, 'shot');
          return false;
        }
        if (p.decor <= 0 && p.shot <= 0 && p.left > 0) {
          p.left--;
          p.shot = 0.28 / this.speed;
          this._mortarDrop(p.safeX);
        }
        return p.decor <= 0 && p.left <= 0;
      case 'seeds': {
        // Short bursts skimming the floor, a hop apart.
        this.tiltTarget = 0;
        if (p.shot <= 0) {
          if (p.inBurst > 0) {
            p.inBurst--;
            p.shot = p.inBurst > 0 ? 0.09 : 1.0 / this.speed;
            const g = this._local(FRONT_GUN);
            this._bullet(g.x, this.arena.floorY - 11, this.facing * 260, 0, { grain: true, grow: 1 });
            this.muzzleFlash = 0.06;
            this._sparks(g.x, this.arena.floorY - 11, 1, 0.4);
            if (p.inBurst === 0) this._sfx(game, 'shot');
          } else if (p.left > 0) {
            p.left--;
            p.inBurst = SEED_BURST;
          }
        }
        return p.left <= 0 && p.inBurst <= 0 && p.shot <= 0.4;
      }
      case 'flak': {
        if (p.shot <= 0 && p.left > 0) {
          const pt = p.points[p.points.length - p.left];
          p.left--;
          p.shot = 0.55;
          this._aimTilt(pt);
          this._bullet(muzzle.x, muzzle.y, 0, 0, {
            flak: true, scale: 1.2, t: 0, travel: 0.85, arm: 0.55,
            fromX: muzzle.x, fromY: muzzle.y, toX: pt.x, toY: pt.y,
            ring: this.phase >= 3 ? 12 : 10, ringSpeed: 140,
          });
          this._muzzleBlast(muzzle.x, muzzle.y);
          this._sfx(game, 'shot');
        }
        return p.left <= 0 && p.shot <= 0;
      }
      case 'wall':
        if (p.shot <= 0 && p.left > 0) {
          this._spawnWall(p, p.gaps[p.gaps.length - p.left]);
          p.left--;
          p.shot = WALL_SPACING;
          this._sfx(game, 'shot');
        }
        p.time -= dt;
        return p.time <= 0;
      default:
        return true;
    }
  }

  // A roll shell's speed and bounce, fitted so the toast's spot (tp) lies
  // halfway between two landings: the shell is at the top of its arc there,
  // well above a toast lying still. Picks the fit closest to his normal pace.
  _rollArc(m, tp) {
    const r = SHELL_R * BIG_SCALE;
    const vy = -ROLL_UP;
    const drop = Math.max(0, this.arena.floorY - r - m.y);
    const t1 = (-vy + Math.sqrt(vy * vy + 2 * ROLL_G * drop)) / ROLL_G;
    const d = (tp.x - m.x) * this.facing;
    const pace = Math.min(250, 210 * this.speed);
    let best = null;
    if (d > 60) {
      for (let k = 0; k <= 8; k++) {
        for (const T of ROLL_PERIODS) {
          const vx = d / (t1 + (k + 0.5) * T);
          if (vx < ROLL_MIN_VX || vx > ROLL_MAX_VX) continue;
          const score = Math.abs(vx - pace);
          if (!best || score < best.score) best = { vx, T, score };
        }
      }
    }
    // Too close for that: the first drop clears the toast and lands beyond it.
    if (!best && d > 0) best = { vx: clamp((d + 110) / t1, ROLL_MIN_VX, 400), T: 0.95 };
    if (!best) best = { vx: pace, T: 0.95 };
    return { vx: this.facing * best.vx, vy, skip: best.T * ROLL_G / 2 };
  }

  _aimTilt(tp) {
    const m = this._muzzle();
    this.tiltTarget = clamp(Math.atan2(-(tp.y - m.y), Math.abs(tp.x - m.x) + 1), -0.12, 0.22);
  }

  // Moves toward x without ever pushing into the toast.
  _moveBy(dx, game) {
    if (!dx) return 0;
    const nx = clamp(this.x + dx, this.minX, this.maxX);
    dx = nx - this.x;
    if (!dx) return 0;
    if (game.toast && !game.toast.hidden) {
      const tr = game._getToastAABB();
      const h = this._rectFor(HULL, nx);
      const pad = 40;
      if (overlap(tr, { x: h.l - pad, y: this.feetY + TURRET.top - 4, w: h.r - h.l + pad * 2, h: -TURRET.top + 4 })) return 0;
    }
    this.x = nx;
    this._placeSolids();
    return dx;
  }

  _creep(dt, game, targetX) {
    const keep = HALF_W + KEEP_AWAY;
    const want = targetX > this.x ? targetX - keep : targetX + keep;
    const dx = clamp(want - this.x, -45 * dt, 45 * dt);
    if (Math.abs(want - this.x) > 4) this.treadPhase = (this.treadPhase || 0) + Math.abs(this._moveBy(dx, game));
  }

  _pickDriveTarget(game) {
    const t = game.toast;
    let to = rand(this.minX, this.maxX);
    if (Math.abs(to - this.x) < 200) to = this.x < this.centerX ? Math.min(this.maxX, this.x + 280) : Math.max(this.minX, this.x - 280);
    // Keeps KEEP_AWAY between his hull and the toast: picks a spot that far
    // away on the toast's far side, or the furthest spot when none is.
    if (t) {
      const keep = HALF_W + KEEP_AWAY;
      const spots = [];
      if (t.x - keep >= this.minX) spots.push([this.minX, t.x - keep]);
      if (t.x + keep <= this.maxX) spots.push([t.x + keep, this.maxX]);
      // Stays on his side of the toast (he never drives past it); with no
      // such spot he backs off to his end of the arena.
      const mine = spots.filter(([lo, hi]) => (this.x < t.x ? hi <= t.x : lo >= t.x));
      if (mine.length) {
        const [lo, hi] = mine[0];
        if (Math.abs(to - t.x) < keep || to < lo || to > hi) to = rand(lo, hi);
      } else {
        to = this.x < t.x ? this.minX : this.maxX;
      }
    }
    // Never drives through the toast: stops short of it.
    if (t) {
      const lo = Math.min(this.x, to);
      const hi = Math.max(this.x, to);
      if (t.x > lo - HALF_W && t.x < hi + HALF_W) {
        const stop = HALF_W + 60;
        to = to > this.x ? Math.min(to, t.x - stop) : Math.max(to, t.x + stop);
        if ((to - this.x) * (t.x - this.x) < 0 || Math.abs(to - this.x) < 30) to = this.x;
      }
    }
    return clamp(to, this.minX, this.maxX);
  }

  _toDrive(game, wait = 0.9) {
    this.state = 'drive';
    this.timer = wait / this.speed;
    this.driveTo = this._pickDriveTarget(game);
    this.tiltTarget = 0;
    this.pattern = null;
  }

  // ---- damage ----------------------------------------------------------

  _hit(game, at) {
    this.hp--;
    this.flash = 0.6;
    game.shake = Math.max(game.shake || 0, 14);
    this._sfx(game, 'damage');
    // The blast goes off where the toast hit him.
    const hx = at ? at.x + at.w / 2 : this.x;
    const hy = at ? at.y + at.h / 2 : this.feetY + TURRET.top;
    this._explosion(hx, hy, 0.8);
    for (let i = 0; i < 10; i++) this._crumb(hx, hy, 1);
    for (let i = this.bullets.length - 1; i >= 0; i--) this._popBullet(this.bullets[i], i, !this.bullets[i].decor);
    this.pattern = null;

    // The toast bounces back off the tank.
    const t = game.toast;
    if (t && !t.burning) {
      const away = t.x < this.x ? -1 : 1;
      Object.assign(t, {
        vx: away * 360, vy: -560, angVel: away * 9,
        resting: false, onGround: false, settling: false, settleGroundSolid: null,
      });
    }

    if (this.hp <= 0) {
      this.defeated = true;
      this.state = 'dying';
      this.timer = 2.4;
      this.popTarget = POP_HIDDEN;
      return;
    }
    this.state = 'hurt';
    this.timer = 1.3;
    this.popTarget = POP_HIDDEN;
  }

  // ---- main update -----------------------------------------------------

  update(dt, game) {
    this.clock += dt;
    game.audioManager?.preloadBossVoices?.('panzer');
    const toast = game.toast;
    const a = this.arena;

    if (!this.active && !this.defeated && toast && !game.launchIntroActive) {
      const past = toast.x >= a.triggerX;
      if (past && !this.wasPastTrigger) {
        this.active = true;
        this.state = 'intro';
        this.timer = 2.4;
        this.dropY = -620;
        this.dropVy = 0;
        this.facing = -1;
        this._placeSolids();
      }
      this.wasPastTrigger = past;
    }

    this._updateBullets(dt, game);
    this._updateParticles(dt);
    this._syncGateSaws(game);
    this.flash = Math.max(0, this.flash - dt);
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt);
    this.turnSquash = lerp(this.turnSquash, 1, Math.min(1, dt * 10));
    this.tilt = lerp(this.tilt, this.tiltTarget, Math.min(1, dt * 6));
    this.pop = lerp(this.pop, this.popTarget, Math.min(1, dt * 12));
    this._updateHead(dt, game);

    if (!this.active) return;

    // Drop in / bump: falls back onto the floor.
    if (this.dropY < 0 || this.dropVy !== 0) {
      this.dropVy += 2200 * dt;
      this.dropY += this.dropVy * dt;
      if (this.dropY >= 0) {
        if (this.dropVy > 600) {
          game.shake = Math.max(game.shake || 0, 16);
          this._sfx(game, 'landing');
          for (const side of [-1, 1]) this._smoke(this.x + side * 110, a.floorY - 6, 6, 30, 1.6);
        }
        this.dropY = 0;
        this.dropVy = 0;
      }
      this._placeSolids();
    }

    // Damage shows as smoke from the engine.
    const smokeRate = this.defeated ? 18 : this.hits * 5;
    if (smokeRate && Math.random() < dt * smokeRate) {
      const ex = this._local(EXHAUST);
      this._smoke(ex.x, ex.y, 1, 6);
    }

    this.shakeX = this.rumble > 0 ? Math.sin(this.clock * 70) * 2.5 : 0;
    this.rumble = Math.max(0, this.rumble - dt);

    // Contact: while his head is out, touching any part of him is a hit;
    // otherwise the tank destroys the toast. Harmless while he reels from a
    // hit and once he is beaten.
    if (this._canKill(game) && !this.defeated && this.state !== 'hurt') {
      const tr = game._getToastAABB();
      if (this.state === 'exposed') {
        if (this._touchesTank(tr) || overlap(tr, this._headRect())) this._hit(game, tr);
      } else if (this._touchesTank(tr)) {
        game._startHazardDeathAnimation('knock', game.toast.x >= this.x ? 1 : -1);
      }
    }

    switch (this.state) {
      case 'intro':
        this.timer -= dt;
        // Lands and rumbles; the head stays in until it can be hit.
        this.popTarget = POP_HIDDEN;
        if (this.timer < 1.2 && this.timer > 0.4) this.rumble = Math.max(this.rumble, 0.05);
        if (this.timer <= 0) this._toDrive(game, 0.4);
        break;
      case 'drive': {
        this.timer -= dt;
        this.popTarget = POP_HIDDEN;
        const dx = this.driveTo - this.x;
        if (Math.abs(dx) > 3) {
          const moved = this._moveBy(clamp(dx, -DRIVE_SPEED * this.speed * dt, DRIVE_SPEED * this.speed * dt), game);
          this.treadPhase = (this.treadPhase || 0) + Math.abs(moved);
          if (!moved) this.driveTo = this.x;
        }
        if (this.timer <= 0 && Math.abs(this.driveTo - this.x) <= 3) this._startWindup(game);
        break;
      }
      case 'windup':
        this.timer -= dt;
        this.popTarget = POP_HIDDEN;
        if (this.pattern.id === 'fan' || this.pattern.id === 'roll') this._aimTilt(this._toastPoint(game));
        if (this.timer <= 0) this._startPattern(game);
        break;
      case 'fire':
        this.popTarget = POP_HIDDEN;
        if (this._updatePattern(dt, game)) {
          this.state = 'cool';
          this.timer = 0.6;
          this.patternsSinceExpose++;
        }
        break;
      case 'cool':
        this.timer -= dt;
        this.tiltTarget = 0;
        // Phase 3's overlay rain finishes before he moves on.
        if (this.pattern?.overlay?.left > 0) {
          this._updatePattern(dt, game);
          break;
        }
        if (this.timer <= 0) {
          if (this.patternsSinceExpose >= PATTERNS_PER_EXPOSE) {
            this.patternsSinceExpose = 0;
            this.state = 'exposed';
            this.timer = EXPOSE_TIME[this.phase - 1];
            this.popTarget = 0;
            this._sfx(game, 'pop');
          } else this._toDrive(game);
        }
        break;
      case 'exposed':
        this.timer -= dt;
        this.popTarget = Math.sin(this.clock * 9) * 3;
        this.tiltTarget = 0;
        if (this.timer <= 0) {
          this.popTarget = POP_HIDDEN;
          this._sfx(game, 'duck');
          this._toDrive(game, 0.6);
        }
        break;
      case 'hurt':
        this.timer -= dt;
        this.rumble = Math.max(this.rumble, 0.05);
        if (Math.random() < dt * 8) {
          const ex = this._local({ x: rand(HULL.x0, HULL.x1), y: rand(TURRET.top, -20) });
          this._explosion(ex.x, ex.y, 0.5);
        }
        if (this.timer <= 0) this._toDrive(game, 0.5);
        break;
      case 'dying': {
        // Sputters to the middle of the arena, blows up, and his head flies out.
        this.timer -= dt;
        this.rumble = Math.max(this.rumble, 0.05);
        this.tiltTarget = Math.sin(this.clock * 6) * 0.04;
        const dx = this.centerX - this.x;
        if (Math.abs(dx) > 3) this._moveBy(clamp(dx, -110 * dt, 110 * dt), game);
        if (Math.random() < dt * 12) {
          const ex = this._local({ x: rand(HULL.x0, HULL.x1), y: rand(TURRET.top, -20) });
          this._explosion(ex.x, ex.y, 0.7);
          if (Math.random() < 0.4) this._sfx(game, 'landing');
          game.shake = Math.max(game.shake || 0, 5);
        }
        if (this.timer <= 0) {
          const hole = this._local(HOLE);
          this._explosion(hole.x, hole.y, 1.6);
          game.shake = Math.max(game.shake || 0, 18);
          this._sfx(game, 'wreck');
          const dir = (toast?.x ?? this.x) < this.x ? 1 : -1;
          this.head = { x: hole.x, y: hole.y, vx: dir * 210, vy: -620, rot: 0, spin: dir * 9, landed: false };
          this.state = 'wreck';
          this.tiltTarget = 0;
          this.popTarget = POP_HIDDEN;
        }
        break;
      }
      case 'wreck':
        this.rumble = 0;
        break;
      default:
        break;
    }
  }

  _updateHead(dt, game) {
    const h = this.head;
    if (!h || h.landed) return;
    const a = this.arena;
    h.vy += 1500 * dt;
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    h.rot += h.spin * dt;
    const minX = a.x + 50;
    const maxX = a.x + a.w - 50;
    if (h.x < minX || h.x > maxX) { h.x = clamp(h.x, minX, maxX); h.vx *= -0.5; }
    // The head's sprite bottom rests on the floor.
    const bottom = h.y + 18;
    if (bottom >= a.floorY && h.vy > 0) {
      h.y = a.floorY - 18;
      if (h.vy > 260) {
        h.vy *= -0.35;
        h.vx *= 0.6;
        h.spin *= 0.5;
        this._sparks(h.x, a.floorY - 4, 6, 0.5, CRUMB_COLORS);
        this._sfx(game, 'landing');
      } else {
        h.vy = 0;
        h.landed = true;
        h.rot = 0.35 * Math.sign(h.spin || 1);
      }
    }
  }

  getHud() {
    if (this.state === 'dying') return { text: 'THE PANZER IS BREAKING DOWN!', sub: '' };
    if (this.defeated) return { text: 'PANZER DEFEATED — REACH THE TOASTER', sub: '' };
    if (!this.active) return { text: 'BOSS: THE PUMPERNICKEL PANZER', sub: '' };
    if (this.state === 'windup' || this.state === 'fire') {
      const id = this.pattern?.id;
      if (id === 'wall') return { text: 'GRAIN WALLS! FIND THE GAP!', sub: '' };
      if (this.state === 'windup') {
        return { text: {
          fan: 'HE IS AIMING!',
          roll: 'BIG SHELLS!',
          mortar: 'WATCH THE SKY!',
          seeds: 'SEED GUN!',
          flak: 'FLAK!',
        }[id] || 'HE IS AIMING!', sub: '' };
      }
      return { text: {
        fan: 'FIND THE GAP!',
        roll: 'HOP OVER THEM!',
        mortar: 'FIND THE CLEAR SPOT!',
        seeds: 'HOP THE SEEDS!',
        flak: 'STAY BETWEEN THE GRAINS!',
      }[id] || 'DODGE!', sub: '' };
    }
    const text = {
      intro: 'THE PUMPERNICKEL PANZER',
      drive: 'THE PUMPERNICKEL PANZER',
      cool: 'THE PUMPERNICKEL PANZER',
      exposed: 'HIT THE TANK!',
      hurt: this.hp === 1 ? 'ONE MORE HIT!' : 'HE FELT THAT!',
    }[this.state] || 'THE PUMPERNICKEL PANZER';
    return { text, sub: '' };
  }

  // ---- drawing ---------------------------------------------------------

  _drawBullet(ctx, camX, b, images) {
    const img = b.grain ? images.bossPanzerGrain : images.bossPanzerShell;
    const s = b.size * (0.5 + 0.5 * b.grow);
    const x = b.x - camX;
    ctx.save();
    ctx.translate(x, b.y);
    // A soft glow so every bullet reads against the kitchen.
    const glowR = s * (b.grain ? 0.9 : 0.75);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, glowR);
    const blink = b.flak && b.t > b.travel ? 0.5 + 0.5 * Math.sin(this.clock * 40) : 0;
    g.addColorStop(0, `rgba(255, ${blink ? 120 : 210}, ${blink ? 80 : 140}, ${0.45 + blink * 0.4})`);
    g.addColorStop(1, 'rgba(255, 210, 140, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-glowR, -glowR, glowR * 2, glowR * 2);
    const angle = b.flak ? Math.atan2(b.toY - b.fromY, b.toX - b.fromX) : Math.atan2(b.vy, b.vx);
    ctx.rotate(angle);
    if (ready(img)) {
      ctx.drawImage(img, -s / 2, -s / 2, s, s);
    } else {
      ctx.fillStyle = '#4a2c1a';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.45, s * (b.grain ? 0.18 : 0.28), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Falling mortar shells and bouncing roll shells: a shadow that grows
  // where each lands next.
  _drawMortarShadows(ctx, camX) {
    const floor = this.arena.floorY;
    ctx.save();
    for (const b of this.bullets) {
      if (b.skip) {
        const h = floor - b.r - b.y;
        const t = (-b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * b.g * h))) / b.g;
        const k = clamp(1 - t / 0.9, 0, 1);
        ctx.globalAlpha = 0.15 + 0.4 * k;
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.ellipse(b.x + b.vx * t - camX, floor - 2, 8 + 14 * k, 3 + 3 * k, 0, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      if (!b.mortar) continue;
      const k = clamp(1 - (floor - b.y) / (floor + 60), 0, 1);
      ctx.globalAlpha = 0.2 + 0.45 * k;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(b.x - camX, floor - 2, 8 + 18 * k, 3 + 4 * k, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawTank(ctx, camX, images) {
    const img = images.bossPanzer;
    const headImg = images.bossPanzerHead;
    const floor = this.arena.floorY;
    const bounce = this.state === 'drive' && Math.abs(this.driveTo - this.x) > 3 ? Math.sin(this.clock * 30) * 1.2 : 0;

    // Shadow.
    const lift = clamp(-this.dropY / 600, 0, 1);
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${0.3 - lift * 0.2})`;
    ctx.beginPath();
    ctx.ellipse(this.x - camX, floor - 2, (HALF_W + 10) * (1 - lift * 0.5), 10 * (1 - lift * 0.5), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(this.x + this.shakeX - camX, this.feetY + SINK + bounce);
    ctx.scale(this.mirror * this.turnSquash, 1);
    ctx.rotate(this.tilt);
    // Damage: darker and scorched with every hit.
    const hits = this.defeated && this.state === 'wreck' ? 3.5 : this.hits;
    if (hits > 0) ctx.filter = `brightness(${1 - 0.14 * hits}) saturate(${1 - 0.15 * hits}) sepia(${0.12 * hits})`;
    const top = -FEET_V * S;
    const left = -CENTER_U * S;
    if (ready(img)) ctx.drawImage(img, left, top, DRAW_SIZE, DRAW_SIZE);
    else {
      ctx.fillStyle = '#6b7048';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.fillRect(HULL.x0, HULL.top, HULL.x1 - HULL.x0, -HULL.top);
      ctx.fillRect(TURRET.x0, TURRET.top, TURRET.x1 - TURRET.x0, HULL.top - TURRET.top);
    }
    ctx.filter = 'none';

    // The head, clipped by the hatch: everything above the hole's middle
    // plus the hole itself, so the front rim hides what has ducked in.
    if (!this.head && this.pop < POP_HIDDEN - 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(-DRAW_SIZE, top - DRAW_SIZE, DRAW_SIZE * 2, HOLE.y - (top - DRAW_SIZE));
      ctx.ellipse(HOLE.x, HOLE.y, HOLE.rx, HOLE.ry, 0, 0, Math.PI * 2);
      ctx.clip();
      const flashing = this.flash > 0 && Math.floor(this.flash * 20) % 2 === 0;
      if (flashing) ctx.filter = 'brightness(2.2)';
      if (ready(headImg)) ctx.drawImage(headImg, left, top + this.pop, DRAW_SIZE, DRAW_SIZE);
      ctx.restore();
    }
    ctx.restore();

    // Windup: the gun about to fire glows brighter and brighter.
    if (this.state === 'windup' && this.pattern) {
      const charge = clamp(1 - this.timer / WINDUP, 0, 1);
      const m = this.pattern.id === 'seeds' ? this._local(FRONT_GUN) : this._muzzle();
      const pulse = 0.75 + 0.25 * Math.sin(this.clock * (12 + charge * 26));
      const r = (8 + charge * 18) * pulse;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(m.x - camX, m.y, 0, m.x - camX, m.y, r);
      g.addColorStop(0, `rgba(255, 235, 180, ${0.35 + 0.6 * charge})`);
      g.addColorStop(0.55, `rgba(255, 140, 50, ${0.25 + 0.45 * charge})`);
      g.addColorStop(1, 'rgba(255, 100, 30, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(m.x - camX, m.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Muzzle flash.
    if (this.muzzleFlash > 0) {
      const m = this.pattern?.id === 'seeds' ? this._local(FRONT_GUN) : this._muzzle();
      const r = 16 + Math.random() * 6;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(m.x - camX, m.y, 0, m.x - camX, m.y, r);
      g.addColorStop(0, 'rgba(255, 240, 200, 0.95)');
      g.addColorStop(0.5, 'rgba(255, 160, 60, 0.6)');
      g.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(m.x - camX, m.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawLooseHead(ctx, camX, images) {
    const h = this.head;
    if (!h) return;
    const img = images.bossPanzerHead;
    // The head art's centre in its frame (u 537, v 236), drawn at the same scale.
    const cx = 537 * S;
    const cy = 236 * S;
    ctx.save();
    ctx.translate(h.x - camX, h.y);
    ctx.rotate(h.rot);
    ctx.scale(this.mirror, 1);
    if (h.landed) ctx.filter = 'brightness(0.75)';
    if (ready(img)) ctx.drawImage(img, -cx, -cy, DRAW_SIZE, DRAW_SIZE);
    ctx.restore();
    if (h.landed) {
      // Dizzy stars.
      const star = images.deathStar;
      for (let i = 0; i < 3; i++) {
        const ang = this.clock * 3 + (i / 3) * Math.PI * 2;
        const sx = h.x - camX + Math.cos(ang) * 34;
        const sy = h.y - 34 + Math.sin(ang) * 8;
        if (ready(star)) ctx.drawImage(star, sx - 9, sy - 9, 18, 18);
        else {
          ctx.fillStyle = '#ffe066';
          ctx.beginPath();
          ctx.arc(sx, sy, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  draw(ctx, camX, images = {}, game = null) {
    this._drawMortarShadows(ctx, camX);
    if (this.active || this.defeated) {
      this._drawTank(ctx, camX, images);
      this._drawLooseHead(ctx, camX, images);
    }
    for (const b of this.bullets) this._drawBullet(ctx, camX, b, images);

    ctx.save();
    for (const p of this.particles) {
      const k = clamp(p.life / p.max, 0, 1);
      if (p.kind === 'flash') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = k;
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = p.kind === 'smoke' ? k * 0.55 : Math.min(1, k * 2);
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - camX, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
