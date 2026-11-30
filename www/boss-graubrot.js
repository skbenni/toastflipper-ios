// The Graubrot Golem — Level 60 boss. Solid stone: touching him anywhere
// destroys the toast. He can only be hurt through his own crust.
// Basic behaviour: short, heavy stomps that follow the toast. Every stomp
// shakes the screen.
// Attacks:
//   pillars – stomps; magenta floor cracks run from him toward the far wall,
//             one after another, and a stone pillar bursts out of each. Being
//             on a crack when it bursts destroys the toast; standing pillars
//             are platforms (and cover from the glare) until they crumble.
//   rocks   – headbutts the ceiling; boulders fall (pebbles trickle where
//             each will drop, a shadow grows under it) and shatter on the
//             floor or a pillar. There is always one stretch without rocks.
//   glare   – (from the second phase on) always right after a pillar burst:
//             his eyes charge, then a petrifying beam sweeps from above the
//             toast down to the floor. Pillars block it. In the last phase it
//             follows the toast. A hit turns the toast to stone.
//   roll    – stomps up a row of pillars first, waits for the toast to
//             climb one, then tumbles along the row to the far wall,
//             smashing the pillars. Tumbling he is too tall to clear from the
//             floor: the toast has to jump over him from a pillar top. At the
//             wall he crashes face first: his crust breaks open
//             (GraubrotGolemOpen.png) and he is stuck and dizzy for a moment.
//             Touching the hole deals damage; the rest of him is harmless
//             while he is stuck. Then the crust grows back. He rolls after
//             every two other attacks.

const MAX_HP = 3;
// GraubrotGolem.png / GraubrotGolemOpen.png: 1024² sprites, body spans
// u 202–818, v 18–993.
const DRAW_SIZE = 226;
const SPRITE_CENTER_U = 510 / 1024;
const SPRITE_FEET_V = 993 / 1024;
const BODY_H = (975 / 1024) * DRAW_SIZE;
const BODY_W = (616 / 1024) * DRAW_SIZE;
// Hitbox inset from the drawn egg.
const HIT_W = BODY_W * 0.82;
const HIT_H = BODY_H * 0.94;
// The crust hole (brown area of the Open sprite), relative to his feet with
// x toward the side the hole is on. Slightly larger than the art.
const HOLE = { x0: 2, x1: 62, y0: -152, y1: -22 };
// Eyes, relative to his feet (unmirrored).
// Centres of the magenta eyes in GraubrotGolem.png (measured, then scaled).
const EYE_Y = -167;
const EYE_DX = [-31, 32];
const OFFSCREEN_Y = -460;
// Stomp hops: never land closer than this to the toast (centre to centre).
const HOP_KEEP_AWAY = 150;
// Pillars (StonePillar.png, 128 × 512, open at the bottom: a shorter pillar
// is the same sprite sitting deeper in the floor). Shown 60 px wide, 240 tall.
const PILLAR_W = 60;
const PILLAR_FULL_H = 240;
const PILLAR_ART_TOP = 4;
const PILLAR_HEIGHTS = [120, 180, 240];
// Centre to centre: leaves 240 px of floor between pillars, room to stand
// between two cracks and to land on a pillar without clipping the next one.
const PILLAR_SPACING = 300;
// The first pillar's centre, measured from his centre.
const PILLAR_FIRST = BODY_W / 2 + 150;
const CRACK_WARNING = 0.6;
const CRACK_STAGGER = 0.3;
const PILLAR_RISE = 0.14;
const PILLAR_LIFE = 4.2;
const PILLAR_SHAKE = 0.9;
// Rockfall (Boulder.png, 256², rock spans about 208 × 224).
const BOULDER_SIZE = 96;
const BOULDER_R = 33;
const BOULDER_WARNING = 0.55;
const BOULDER_G = 1500;
const ROCK_SAFE_GAP_HALF = 90;
// Glare.
const GLARE_CHARGE = 1.1;
const GLARE_SWEEP = 1.5;
const GLARE_TRACK = 1.9;
const GLARE_TRACK_RATE = 0.45;
// Half thickness of the beam for hits, and its drawn height (GazeBeam.png,
// a horizontally tileable strip, is scaled to it).
const BEAM_HALF = 11;
const BEAM_DRAW_H = 34;
// How fast the beam texture scrolls away from his eyes (px/s).
const BEAM_SCROLL = 420;
// Roll. The toast jumps at most about 263 px high (MAX_POWER 1000, GRAVITY
// 1900 in game.js); tumbling, his hitbox reaches ROLL_HEIGHT + up to
// ROLL_HOP above the floor, so only a jump from a pillar top clears him.
const ROLL_SPEED = 400;
const ROLL_HEIGHT = 226;
const ROLL_HOP = 26;
// Time between the last pillar rising and the roll, to climb one.
const ROLL_PREP = 1.3;
const ROLL_WINDUP = 0.8;
const STUCK_TIME = 2.6;

const STONE_COLORS = ['#5b5b5b', '#6e6e6e', '#858585', '#9a9a9a', '#b0b0b0'];
const STAR_IMG = new Image();
STAR_IMG.src = 'assets/bosses/briochebaron/star.png';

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
// Distance along the ray (ox, oy) + t·(dx, dy) to where it enters `rect`, or Infinity.
function rayHitsRect(ox, oy, dx, dy, rect) {
  let t0 = 0;
  let t1 = Infinity;
  for (const [o, d, lo, hi] of [[ox, dx, rect.x, rect.x + rect.w], [oy, dy, rect.y, rect.y + rect.h]]) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return Infinity;
      continue;
    }
    let a = (lo - o) / d;
    let b = (hi - o) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return Infinity;
  }
  return t0;
}
const ready = (im) => im && im.complete && im.naturalWidth > 0;

// A jagged crack line along the floor for a pillar's warning, made once per crack.
function makeCrackShape() {
  const points = [];
  const n = 7;
  for (let i = 0; i <= n; i++) {
    points.push([-PILLAR_W * 0.9 + (i / n) * PILLAR_W * 1.8, (Math.random() - 0.5) * 6]);
  }
  const branches = [];
  for (let i = 0; i < 4; i++) {
    const [bx, by] = points[1 + Math.floor(Math.random() * (n - 1))];
    branches.push([bx, by, bx + (Math.random() - 0.5) * 24, by - 4 - Math.random() * 10]);
  }
  return { points, branches };
}

export class GraubrotGolem {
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
    this.facing = -1;
    this.mirror = 1;
    this.squash = 1;
    this.flash = 0;
    this.alpha = 1;
    this.rollAngle = 0;
    this.rollDir = 1;
    this.stompThen = 'hold';
    this.open = false;
    this.glow = 0;
    this.beam = null;
    this.pillars = [];
    this.boulders = [];
    this.rocksLeft = 0;
    this.rockTimer = 0;
    this.rockCount = 0;
    this.safeGapX = 0;
    this.shards = [];
    this.dust = [];
    this.lastAttack = null;
    this.attacksSinceRoll = 0;
    this.hopsLeft = 1;
    this.hudKey = '';
    this.wasPastTrigger = false;
    this.clock = 0;
  }

  get hits() { return MAX_HP - this.hp; }
  get speed() { return 1 + this.hits * 0.14; }
  get phase() { return this.hits + 1; }
  get centerX() { return this.arena.x + this.arena.w / 2; }
  get minX() { return this.arena.x + BODY_W / 2 + 6; }
  get maxX() { return this.arena.x + this.arena.w - BODY_W / 2 - 6; }

  // Standing pillars are solid for the toast (game.js adds these to its solids).
  getSolids() {
    return this.pillars.filter((p) => p.solid);
  }

  _syncGateSaws(game) {
    const level = game.level;
    const room = level?.breadcutterRoom;
    if (!level?.bossGateSaws || !room?.bossGateRoom) return;
    level.breadcutters = level.bossGateSaws;
    room.active = this.active && !this.defeated;
  }

  // His voice set (BOSS_VOICES.golem in audio.js: jump, charge, beam, rumble,
  // crash, damage). stomp, landing, roll and pillar have no sound yet.
  _sfx(game, name) {
    game.audioManager?.playGolemSfx?.(name);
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
    if (p >= 1) {
      this.jump = null;
      this.squash = 0.86;
      j.onLand?.();
    }
  }

  _dustPuff(x, y, count, spread = 80, power = 1) {
    for (let i = 0; i < count; i++) {
      this.dust.push({
        x: x + (Math.random() - 0.5) * spread,
        y,
        vx: (Math.random() - 0.5) * 240 * power,
        vy: (-50 - Math.random() * 130) * power,
        life: 0.55,
        r: 3 + Math.random() * 3,
      });
    }
  }

  _shardBurst(x, y, count, power = 1, crumb = false) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
      const speed = (180 + Math.random() * 320) * power;
      this.shards.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 16,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 14,
        size: 4 + Math.random() * 6,
        color: crumb && Math.random() < 0.35 ? '#6a4a26' : STONE_COLORS[Math.floor(Math.random() * STONE_COLORS.length)],
        life: 0.9 + Math.random() * 0.4,
      });
    }
  }

  _land(game, strength = 1) {
    this.y = this.arena.floorY;
    game.shake = Math.max(game.shake || 0, 7 * strength);
    this._dustPuff(this.x, this.arena.floorY - 4, Math.round(8 * strength), 90);
  }

  _toIdle(wait = 0.35) {
    this.state = 'idle';
    this.timer = wait / this.speed;
  }

  // Is any standing (or rising) pillar between x0 and x1, counting his width?
  _pillarBetween(x0, x1) {
    const lo = Math.min(x0, x1) - BODY_W / 2;
    const hi = Math.max(x0, x1) + BODY_W / 2;
    return this.pillars.some((p) => p.state !== 'crack' && p.x < hi && p.x + PILLAR_W > lo);
  }

  // Heavy stomp toward the toast, stopping short of it and of pillars.
  _hopTarget(toastX) {
    const step = 110 * this.speed;
    let target = clamp(this.x + clamp(toastX - this.x, -step, step), this.minX, this.maxX);
    if (Math.abs(target - toastX) < HOP_KEEP_AWAY) {
      const side = Math.sign(this.x - toastX) || 1;
      target = clamp(toastX + side * HOP_KEEP_AWAY, this.minX, this.maxX);
      if (Math.abs(target - this.x) > step) target = this.x;
    }
    return this._pillarBetween(this.x, target) ? this.x : target;
  }

  // Chain of long stomps to an attack position.
  _hopToward(game, targetX, onArrive) {
    const dist = targetX - this.x;
    if (Math.abs(dist) < 30) { this.x = targetX; onArrive(); return; }
    const hops = Math.ceil(Math.abs(dist) / 180);
    this.state = 'move';
    this._sfx(game, 'jump');
    this._startJump(this.x + dist / hops, this.arena.floorY, 70, 0.5 / Math.min(this.speed, 1.2), () => {
      this._land(game, 0.7);
      this._sfx(game, 'stomp');
      this._hopToward(game, targetX, onArrive);
    });
  }

  _chooseAttack() {
    if (this.attacksSinceRoll >= 2) {
      this.attacksSinceRoll = 0;
      this.lastAttack = 'roll';
    } else {
      // From the second phase on, every pillar burst ends with the glare.
      const options = [
        { id: 'pillars', weight: 3 },
        { id: 'rocks', weight: 2 },
      ].filter((o) => o.id !== this.lastAttack);
      const total = options.reduce((sum, o) => sum + o.weight, 0);
      let roll = Math.random() * total;
      let pick = options[0].id;
      for (const o of options) {
        roll -= o.weight;
        if (roll <= 0) { pick = o.id; break; }
      }
      this.attacksSinceRoll++;
      this.lastAttack = pick;
    }
    this.hopsLeft = 1 + Math.floor(Math.random() * 2);
    return this.lastAttack;
  }

  _beginAttack(game, attack) {
    if (attack === 'roll') {
      // Backs up to the wall away from the toast first, so the whole arena
      // is in front of him: room for a full row of pillars to climb.
      const toastX = game.toast?.x ?? this.centerX;
      const wallX = toastX >= this.x ? this.minX : this.maxX;
      this.stompThen = 'roll';
      this._hopToward(game, wallX, () => {
        this.facing = toastX >= this.x ? 1 : -1;
        this.state = 'stompWindup';
        this.timer = 0.65 / this.speed;
      });
    } else if (attack === 'pillars') {
      this.stompThen = 'hold';
      this.state = 'stompWindup';
      this.timer = 0.65 / this.speed;
    } else if (attack === 'rocks') {
      this.state = 'headbuttWindup';
      this.timer = 0.7 / this.speed;
    }
  }

  // Floor cracks from beside him to the far wall in the toast's direction,
  // each bursting a little after the previous one.
  _spawnPillars(game) {
    const a = this.arena;
    const toastX = game.toast?.x ?? this.centerX;
    let dir = toastX >= this.x ? 1 : -1;
    const roomAhead = dir > 0 ? a.x + a.w - this.x : this.x - a.x;
    if (roomAhead < PILLAR_FIRST + PILLAR_W / 2 + 10) dir = -dir;
    this.facing = dir;
    const offset = Math.floor(Math.random() * PILLAR_HEIGHTS.length);
    let cx = this.x + dir * PILLAR_FIRST;
    let i = 0;
    while (cx - PILLAR_W / 2 > a.x + 10 && cx + PILLAR_W / 2 < a.x + a.w - 10) {
      this.pillars.push({
        x: cx - PILLAR_W / 2,
        y: a.floorY,
        w: PILLAR_W,
        h: 0,
        targetH: PILLAR_HEIGHTS[(i + offset) % PILLAR_HEIGHTS.length],
        state: 'crack',
        timer: CRACK_WARNING + i * CRACK_STAGGER / this.speed,
        crack: makeCrackShape(),
        solid: false,
        gone: false,
        isBossPillar: true,
      });
      cx += dir * PILLAR_SPACING;
      i++;
    }
    // The roll needs at least one pillar tall enough for an easy jump over him.
    const row = this.pillars.slice(-i);
    const tallest = Math.max(...PILLAR_HEIGHTS);
    // Before the glare, the pillar nearest him is short enough to hop over:
    // a toast caught between him and the row can still get behind it.
    if (this.stompThen === 'hold' && this.phase >= 2 && row.length) row[0].targetH = Math.min(...PILLAR_HEIGHTS);
    if (this.stompThen === 'roll' && row.length && !row.some((p) => p.targetH === tallest)) {
      row[row.length - 1].targetH = tallest;
    }
  }

  _crumblePillar(p, power = 1) {
    if (p.gone) return;
    p.gone = true;
    p.solid = false;
    p.state = 'gone';
    const top = this.arena.floorY - p.h;
    for (let k = 0; k < 3; k++) this._shardBurst(p.x + PILLAR_W / 2, top + (p.h * (k + 0.5)) / 3, 5, 0.7 * power);
    this._dustPuff(p.x + PILLAR_W / 2, this.arena.floorY - 4, 5, 50);
  }

  _startRocks() {
    const a = this.arena;
    this.state = 'rocks';
    this.rocksLeft = 7 + this.hits * 2;
    this.rockTimer = 0.25;
    this.rockCount = 0;
    this.safeGapX = a.x + 140 + Math.random() * (a.w - 280);
  }

  _spawnBoulder(toast) {
    const a = this.arena;
    this.rockCount++;
    const targeted = toast && this.rockCount % 3 === 0;
    let bx = targeted
      ? clamp(toast.x + (Math.random() - 0.5) * 40, a.x + BOULDER_R, a.x + a.w - BOULDER_R)
      : a.x + BOULDER_R + Math.random() * (a.w - BOULDER_R * 2);
    const edge = ROCK_SAFE_GAP_HALF + BOULDER_R;
    if (Math.abs(bx - this.safeGapX) < edge) {
      const left = this.safeGapX - edge;
      const right = this.safeGapX + edge;
      bx = (bx < this.safeGapX && left > a.x + BOULDER_R) || right > a.x + a.w - BOULDER_R ? left : right;
    }
    this.boulders.push({
      x: bx,
      y: -BOULDER_SIZE,
      vy: 0,
      warn: BOULDER_WARNING,
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 6,
    });
  }

  // Between his eyes: where the glare aims from.
  _eyePoint() {
    return { x: this.x + this.mirror * (EYE_DX[0] + EYE_DX[1]) / 2, y: this.y + EYE_Y * this.squash };
  }

  // The beam comes from the eye on the side he faces, so it never crosses
  // his face (a beam from the far eye would run over the near one).
  _eyePoints() {
    const lead = Math.max(...EYE_DX.map((dx) => this.mirror * dx * this.facing));
    return [{ x: this.x + lead * this.facing, y: this.y + EYE_Y * this.squash }];
  }

  _angleTo(px, py) {
    const o = this._eyePoint();
    return Math.atan2(py - o.y, Math.max(20, (px - o.x) * this.facing));
  }

  _startGlare(game) {
    const toast = game.toast;
    if (toast) this.facing = toast.x >= this.x ? 1 : -1;
    this.state = 'glareCharge';
    this.timer = GLARE_CHARGE / Math.min(this.speed, 1.2);
    this.beam = null;
    this._sfx(game, 'charge');
  }

  _fireBeam(game) {
    const a = this.arena;
    const toast = game.toast;
    const wallX = this.facing > 0 ? a.x + a.w : a.x;
    const floorAngle = this._angleTo(wallX, a.floorY);
    const toastAngle = toast ? this._angleTo(toast.x, toast.y) : floorAngle;
    const track = this.phase >= 3;
    const start = clamp(Math.min(toastAngle, floorAngle) - 0.32, -0.6, 1.2);
    this.beam = {
      angle: start,
      start,
      end: clamp(Math.max(floorAngle, toastAngle + 0.3), start + 0.2, 1.3),
      track,
      t: 0,
      duration: track ? GLARE_TRACK : GLARE_SWEEP,
      lengths: [0],
    };
    this.state = 'glare';
    this._sfx(game, 'beam');
  }

  // Where a beam from `o` stops: the first pillar, the floor or the arena wall.
  _beamLength(o) {
    const a = this.arena;
    const dx = Math.cos(this.beam.angle) * this.facing;
    const dy = Math.sin(this.beam.angle);
    let best = Infinity;
    for (const p of this.pillars) {
      if (!p.solid && p.state !== 'rise') continue;
      best = Math.min(best, rayHitsRect(o.x, o.y, dx, dy, { x: p.x, y: a.floorY - p.h, w: PILLAR_W, h: p.h }));
    }
    if (dy > 0) best = Math.min(best, (a.floorY - o.y) / dy);
    const wallX = this.facing > 0 ? a.x + a.w : a.x;
    best = Math.min(best, (wallX - o.x) / dx);
    if (dy < 0) best = Math.min(best, (0 - o.y) / dy);
    return Math.max(0, best);
  }

  // Where his stuck-in-the-wall body sits for a roll that ends at `dir`'s wall.
  _wallX(dir) {
    return dir > 0 ? this.maxX : this.minX;
  }

  // He tumbles in small hops while rolling (two per turn).
  _rollHop() {
    return this.state === 'roll' ? ROLL_HOP * Math.abs(Math.sin(this.rollAngle)) : 0;
  }

  // Half extents of the rolling egg's bounding box at the current angle.
  _rollExtents() {
    const ax = BODY_W / 2;
    const ay = BODY_H / 2;
    const c = Math.cos(this.rollAngle);
    const s = Math.sin(this.rollAngle);
    return {
      hx: Math.sqrt((ax * c) ** 2 + (ay * s) ** 2),
      hy: Math.sqrt((ax * s) ** 2 + (ay * c) ** 2),
    };
  }

  getBodyRect() {
    if (this.state === 'roll') {
      const { hx } = this._rollExtents();
      const top = this.arena.floorY - ROLL_HEIGHT - this._rollHop();
      return { x: this.x - hx * 0.8, y: top, w: hx * 1.6, h: this.arena.floorY - top };
    }
    const h = HIT_H * this.squash;
    return { x: this.x - HIT_W / 2, y: this.y - h, w: HIT_W, h };
  }

  _holeRect() {
    const m = this.mirror;
    const x0 = this.x + (m > 0 ? HOLE.x0 : -HOLE.x1);
    const x1 = this.x + (m > 0 ? HOLE.x1 : -HOLE.x0);
    return { x: x0, y: this.y + HOLE.y0, w: x1 - x0, h: HOLE.y1 - HOLE.y0 };
  }

  _isHarmful() {
    return this.active && !['dormant', 'stuck', 'hurt', 'defeated'].includes(this.state);
  }

  update(dt, game) {
    this.clock += dt;
    game.audioManager?.preloadBossVoices?.('golem');
    const toast = game.toast;
    const a = this.arena;

    if (!this.active && !this.defeated && toast && !game.launchIntroActive) {
      const past = toast.x >= a.triggerX;
      if (past && !this.wasPastTrigger) {
        this.active = true;
        this.state = 'intro';
        this.x = this.centerX + 200;
        this.y = OFFSCREEN_Y;
        this._startJump(this.x, a.floorY, 0, 0.75, () => {
          this._land(game, 2.2);
          this._shardBurst(this.x, a.floorY - 6, 10, 0.8);
          this._sfx(game, 'landing');
          this._toIdle(0.8);
        });
      }
      this.wasPastTrigger = past;
    }

    this.squash = lerp(this.squash, 1, Math.min(1, dt * 9));
    this.flash = Math.max(0, this.flash - dt);
    this._updatePillars(dt, game);
    this._updateParticles(dt, game);
    this._syncGateSaws(game);

    if (!this.active) return;
    const turnable = !this.jump && ['idle', 'hop', 'headbuttWindup'].includes(this.state);
    if (toast && turnable) this.facing = toast.x >= this.x ? 1 : -1;
    if (!['stuck', 'regrow', 'hurt'].includes(this.state)) this.mirror = this.facing;
    this.glow = Math.max(0, this.glow - dt * 2);

    switch (this.state) {
      case 'intro':
      case 'hop':
      case 'move':
        this._stepJump(dt);
        break;
      case 'idle':
        this.timer -= dt;
        if (this.timer <= 0) {
          if (this.hopsLeft > 0 && this.attacksSinceRoll < 2) {
            this.hopsLeft--;
            const target = this._hopTarget(toast?.x ?? this.x);
            this.state = 'hop';
            this._sfx(game, 'jump');
            this._startJump(target, a.floorY, 46, 0.5 / this.speed, () => {
              this._land(game, 0.7);
              this._sfx(game, 'stomp');
              this._toIdle(0.25);
            });
          } else {
            this._beginAttack(game, this._chooseAttack());
          }
        }
        break;
      case 'stompWindup': {
        // Rises on his toes, then slams down.
        this.timer -= dt;
        const total = 0.65 / this.speed;
        const p = clamp(1 - this.timer / total, 0, 1);
        this.squash = p < 0.7 ? lerp(1, 1.1, p / 0.7) : lerp(1.1, 0.8, (p - 0.7) / 0.3);
        if (this.timer <= 0) {
          this._land(game, 1.6);
          this._shardBurst(this.x, a.floorY - 4, 6, 0.6);
          this._sfx(game, 'stomp');
          this._spawnPillars(game);
          if (this.stompThen === 'roll') {
            // Rolls along the row of pillars he just raised.
            this.rollDir = this.facing;
            this.state = 'rollPrep';
            this.timer = ROLL_PREP;
          } else {
            this.state = 'pillarHold';
            this.timer = 0.9 / this.speed;
          }
        }
        break;
      }
      case 'rollPrep':
        // Waits until every pillar is up, then a moment more to climb one.
        if (!this.pillars.some((p) => p.state === 'crack' || p.state === 'rise')) this.timer -= dt;
        if (this.timer <= 0) {
          this.state = 'rollWindup';
          this.timer = ROLL_WINDUP;
          // No pillar crumbles before he gets there: they stay until smashed.
          const rollTime = ROLL_WINDUP + this.arena.w / ROLL_SPEED + 1;
          for (const p of this.pillars) p.timer = Math.max(p.timer, rollTime);
        }
        break;
      case 'pillarHold':
        // Watches the pillars burst; from phase 2 on the glare follows.
        this.timer -= dt;
        if (this.timer <= 0 && !this.pillars.some((p) => p.state === 'crack')) {
          if (this.phase >= 2) this._startGlare(game);
          else this._toIdle(0.6);
        }
        break;
      case 'glareCharge':
        this.timer -= dt;
        this.glow = Math.min(1, this.glow + dt * 3);
        this.squash = 1 + Math.sin(this.clock * 40) * 0.015;
        if (Math.random() < dt * 30) {
          const o = this._eyePoint();
          this.shards.push({
            x: o.x + (Math.random() - 0.5) * 80,
            y: o.y + (Math.random() - 0.5) * 30,
            vx: 0, vy: -40, rot: 0, spin: 0, size: 3, color: '#ff4dff', life: 0.35, spark: true,
          });
        }
        if (this.timer <= 0) this._fireBeam(game);
        break;
      case 'glare': {
        const b = this.beam;
        this.glow = 1;
        b.t += dt;
        if (b.track && toast) {
          const want = this._angleTo(toast.x, toast.y);
          b.angle += clamp(want - b.angle, -GLARE_TRACK_RATE * dt, GLARE_TRACK_RATE * dt);
          if (b.t < 0.35) b.angle = lerp(b.start, b.angle, b.t / 0.35);
        } else {
          b.angle = lerp(b.start, b.end, clamp(b.t / b.duration, 0, 1));
        }
        b.lengths = this._eyePoints().map((o) => this._beamLength(o));
        this._checkBeam(game);
        if (b.t >= b.duration) {
          this.beam = null;
          this._toIdle(0.7);
        }
        break;
      }
      case 'headbuttWindup': {
        // Leans back, then slams his head into the ceiling's shadow.
        this.timer -= dt;
        const total = 0.7 / this.speed;
        const p = clamp(1 - this.timer / total, 0, 1);
        this.squash = p < 0.6 ? lerp(1, 0.86, p / 0.6) : lerp(0.86, 1.16, (p - 0.6) / 0.4);
        if (this.timer <= 0) {
          game.shake = Math.max(game.shake || 0, 12);
          this._sfx(game, 'rumble');
          this.state = 'hop';
          this._startJump(this.x, a.floorY, 120, 0.5, () => {
            this._land(game, 1.2);
            this._startRocks();
          });
        }
        break;
      }
      case 'rocks':
        this.rockTimer -= dt;
        if (this.rockTimer <= 0 && this.rocksLeft > 0) {
          this.rocksLeft--;
          this._spawnBoulder(toast);
          this.rockTimer = 0.42 / this.speed;
        }
        if (this.rocksLeft <= 0 && this.boulders.length === 0) this._toIdle(0.5);
        break;
      case 'rollWindup': {
        this.timer -= dt;
        const p = clamp(1 - this.timer / ROLL_WINDUP, 0, 1);
        this.squash = lerp(1, 0.85, p);
        this.rollAngle = p * 0.25 * this.rollDir;
        if (this.timer <= 0) {
          this.state = 'roll';
          this.squash = 1;
          this._sfx(game, 'roll');
        }
        break;
      }
      case 'roll': {
        // Same speed in every phase: the jump from a pillar is tight enough.
        const v = ROLL_SPEED;
        this.x += this.rollDir * v * dt;
        this.rollAngle += this.rollDir * (v / (BODY_H * 0.4)) * dt;
        this.y = a.floorY;
        if (Math.random() < dt * 25) this._dustPuff(this.x - this.rollDir * 30, a.floorY - 3, 1, 10, 0.5);
        // Pillars in his way shatter.
        const body = this.getBodyRect();
        for (const p of this.pillars) {
          if (p.gone || p.state === 'crack') continue;
          if (overlap(body, { x: p.x, y: a.floorY - p.h, w: PILLAR_W, h: p.h })) {
            this._crumblePillar(p, 1.4);
            game.shake = Math.max(game.shake || 0, 6);
          }
        }
        const wall = this._wallX(this.rollDir);
        if ((this.rollDir > 0 && this.x >= wall) || (this.rollDir < 0 && this.x <= wall)) {
          this.x = wall;
          game.shake = Math.max(game.shake || 0, 10);
          this._shardBurst(this.x + this.rollDir * BODY_W / 2, a.floorY - 80, 8, 0.8);
          this._crash(game);
        }
        break;
      }
      case 'stuck':
        this.timer -= dt;
        this.squash = 1 + Math.sin(this.clock * 6) * 0.01;
        if (this.timer <= 0) {
          this.state = 'regrow';
          this.timer = 0.6;
        }
        break;
      case 'regrow':
        // The crust creeps back over the hole (flickers closed).
        this.timer -= dt;
        this.open = this.timer > 0.4 || Math.floor(this.timer * 20) % 2 === 0;
        if (Math.random() < dt * 20) this._dustPuff(this.x + this.mirror * 30, this.y - 90, 1, 40, 0.3);
        if (this.timer <= 0) {
          // Pulls free of the wall where he stands; his normal stomps (which
          // keep their distance from the toast) take him back into the arena.
          this.open = false;
          this.hopsLeft = 1;
          this._toIdle(0.5);
        }
        break;
      case 'hurt':
        // Staggers in place against the wall while the toast bounces clear.
        this.timer -= dt;
        this.squash = 1 + Math.sin(this.clock * 45) * 0.03 * clamp(this.timer, 0, 1);
        if (this.timer <= 0) {
          this.open = false;
          this.hopsLeft = 1;
          this._toIdle(0.5);
        }
        break;
      case 'defeated':
        this.timer -= dt;
        this.squash = 1 + Math.sin(this.clock * 50) * 0.03 * clamp(this.timer, 0, 1);
        if (Math.random() < dt * 30) this._shardBurst(this.x + (Math.random() - 0.5) * BODY_W, this.y - Math.random() * BODY_H, 1, 0.6, true);
        this.alpha = clamp(this.timer / 0.6, 0, 1);
        if (this.timer <= 0) {
          this.active = false;
          this._shardBurst(this.x, this.y - BODY_H / 2, 40, 1.4, true);
          this._dustPuff(this.x, a.floorY - 4, 16, 140, 1.2);
          game.shake = Math.max(game.shake || 0, 14);
        }
        break;
      default:
        break;
    }

    this._checkToast(game);
  }

  // Face first into the wall: the crust breaks open and he is stuck.
  _crash(game) {
    const a = this.arena;
    this._sfx(game, 'crash');
    game.shake = Math.max(game.shake || 0, 16);
    this.state = 'stuck';
    this.timer = STUCK_TIME / (this.phase >= 3 ? 1.12 : 1);
    this.rollAngle = 0;
    this.y = a.floorY;
    this.squash = 0.84;
    this.open = true;
    // The hole faces the arena, away from the wall he hit.
    this.mirror = -this.rollDir;
    this.facing = this.mirror;
    const hole = this._holeRect();
    this._shardBurst(hole.x + hole.w / 2, hole.y + hole.h / 2, 16, 1, true);
    this._dustPuff(this.x, a.floorY - 4, 10, 100);
  }

  _hit(game) {
    const a = this.arena;
    this.hp--;
    this.flash = 0.5;
    game.shake = Math.max(game.shake || 0, 12);
    this._sfx(game, 'damage');
    const hole = this._holeRect();
    this._shardBurst(hole.x + hole.w / 2, hole.y + hole.h / 2, 22, 1.2, true);
    if (this.hp <= 0) {
      this.defeated = true;
      this.state = 'defeated';
      this.timer = 1.6;
      this.beam = null;
      for (const p of this.pillars) this._crumblePillar(p);
      for (const b of this.boulders) this._shardBurst(b.x, Math.max(0, b.y), 6, 0.6);
      this.boulders = [];
      this.rocksLeft = 0;
      return;
    }
    // The toast bounces back out of the soft crumb, away from him, and he
    // staggers in place (harmless) while it gets clear.
    const t = game.toast;
    if (t && !t.burning) {
      Object.assign(t, {
        vx: this.mirror * 380, vy: -520, angVel: this.mirror * 9,
        resting: false, onGround: false, settling: false, settleGroundSolid: null,
      });
    }
    this.state = 'hurt';
    this.timer = 1.0;
  }

  _updatePillars(dt, game) {
    const a = this.arena;
    const toast = game.toast;
    const canKill = toast && !toast.burning && !game.won && !game.launchIntroActive;
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i];
      if (p.state === 'crack') {
        p.timer -= dt;
        if (p.timer <= 0) {
          p.state = 'rise';
          p.timer = PILLAR_RISE;
          game.shake = Math.max(game.shake || 0, 4);
          this._shardBurst(p.x + PILLAR_W / 2, a.floorY - 4, 6, 0.7);
          this._dustPuff(p.x + PILLAR_W / 2, a.floorY - 4, 4, 50);
          this._sfx(game, 'pillar');
        }
      } else if (p.state === 'rise') {
        p.timer -= dt;
        p.h = p.targetH * clamp(1 - p.timer / PILLAR_RISE, 0, 1);
        p.y = a.floorY - p.h;
        if (canKill && overlap(game._getToastAABB(), { x: p.x + 4, y: p.y, w: PILLAR_W - 8, h: p.h })) {
          game._startHazardDeathAnimation('knock', toast.x >= p.x + PILLAR_W / 2 ? 1 : -1);
        }
        if (p.timer <= 0) {
          p.h = p.targetH;
          p.y = a.floorY - p.h;
          p.state = 'up';
          p.solid = true;
          p.timer = PILLAR_LIFE / Math.min(this.speed, 1.15);
        }
      } else if (p.state === 'up') {
        p.timer -= dt;
        if (p.timer <= PILLAR_SHAKE && Math.random() < dt * 8) {
          this._dustPuff(p.x + Math.random() * PILLAR_W, p.y + Math.random() * p.h, 1, 4, 0.3);
        }
        if (p.timer <= 0) this._crumblePillar(p);
      }
      if (p.gone) this.pillars.splice(i, 1);
    }
  }

  _updateParticles(dt, game) {
    const a = this.arena;
    const toast = game.toast;
    const canKill = toast && !toast.burning && !game.won && !game.launchIntroActive;
    const toastRect = canKill ? game._getToastAABB() : null;

    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const b = this.boulders[i];
      if (b.warn > 0) {
        // Pebbles trickle down where the boulder will fall.
        b.warn -= dt;
        if (Math.random() < dt * 22) {
          this.shards.push({
            x: b.x + (Math.random() - 0.5) * 30, y: 0, vx: 0, vy: 120 + Math.random() * 80,
            rot: Math.random() * 6, spin: 3, size: 3 + Math.random() * 2,
            color: STONE_COLORS[Math.floor(Math.random() * STONE_COLORS.length)], life: 0.9,
          });
        }
        continue;
      }
      b.vy += BOULDER_G * dt;
      b.y += b.vy * dt;
      b.rot += b.spin * dt;
      let landY = a.floorY;
      for (const p of this.pillars) {
        if ((p.solid || p.state === 'rise') && b.x + BOULDER_R * 0.6 > p.x && b.x - BOULDER_R * 0.6 < p.x + PILLAR_W) {
          landY = Math.min(landY, a.floorY - p.h);
        }
      }
      if (toastRect && circleHitsRect(b.x, b.y, BOULDER_R, toastRect)) {
        game._startHazardDeathAnimation('knock', toast.x >= b.x ? 1 : -1);
      }
      if (b.y + BOULDER_R >= landY) {
        this._shardBurst(b.x, landY - 8, 12, 0.9);
        this._dustPuff(b.x, landY - 4, 6, 50);
        game.shake = Math.max(game.shake || 0, 5);
        this._sfx(game, 'landing');
        this.boulders.splice(i, 1);
      }
    }

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.life -= dt;
      if (!s.spark) s.vy += 1400 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.spin * dt;
      if (!s.spark && s.y > a.floorY - s.size / 2 && s.vy > 0) {
        s.y = a.floorY - s.size / 2;
        s.vy *= -0.3;
        s.vx *= 0.6;
        s.spin *= 0.5;
      }
      if (s.life <= 0) this.shards.splice(i, 1);
    }

    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.life -= dt;
      d.vy += 500 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.life <= 0) this.dust.splice(i, 1);
    }

  }

  _checkBeam(game) {
    const t = game.toast;
    const b = this.beam;
    if (!t || !b || t.burning || game.won || game.launchIntroActive) return;
    const dx = Math.cos(b.angle) * this.facing;
    const dy = Math.sin(b.angle);
    // Closest point of the beam to the toast's centre.
    const hit = this._eyePoints().some((o, i) => {
      const along = clamp((t.x - o.x) * dx + (t.y - o.y) * dy, 0, b.lengths[i]);
      return Math.hypot(o.x + dx * along - t.x, o.y + dy * along - t.y) <= BEAM_HALF + 12;
    });
    if (!hit) return;
    this._shardBurst(t.x, t.y, 14, 0.7);
    game._startHazardDeathAnimation('stone');
  }

  _checkToast(game) {
    const t = game.toast;
    if (!t || t.burning || game.won || game.launchIntroActive) return;
    if (this.y < OFFSCREEN_Y + 20) return;
    const toastRect = game._getToastAABB();
    if (this.state === 'stuck' || (this.state === 'regrow' && this.timer > 0.4)) {
      if (overlap(toastRect, this._holeRect())) this._hit(game);
      return;
    }
    if (!this._isHarmful()) return;
    if (!overlap(toastRect, this.getBodyRect())) return;
    game._startHazardDeathAnimation('knock', t.x >= this.x ? 1 : -1);
  }

  getHud() {
    if (this.state === 'defeated' && this.active) return { text: 'THE GOLEM CRUMBLES!', sub: '' };
    if (this.defeated) return { text: 'GOLEM DEFEATED — REACH THE TOASTER', sub: '' };
    if (!this.active) return { text: 'BOSS: THE GRAUBROT GOLEM', sub: '' };
    const text = {
      stompWindup: 'WATCH THE FLOOR!',
      pillarHold: this.phase >= 2 ? 'HIDE BEHIND A PILLAR!' : 'STONE PILLARS!',
      rollPrep: 'CLIMB A PILLAR!',
      move: 'HE IS BACKING UP...',
      glareCharge: 'HIDE BEHIND A PILLAR!',
      glare: 'DON\'T LOOK INTO HIS EYES!',
      headbuttWindup: 'ROCKFALL INCOMING!',
      rocks: 'ROCKFALL! WATCH THE PEBBLES!',
      rollWindup: 'HE IS ROLLING! GET HIGH!',
      roll: 'JUMP OVER HIM FROM A PILLAR!',
      stuck: 'HIT THE CRACK!',
      regrow: 'HIT THE CRACK!',
      hurt: 'HIS CRUST IS CRUMBLING!',
    }[this.state] || 'THE GRAUBROT GOLEM';
    return { text, sub: '' };
  }

  _drawPillar(ctx, camX, p, img) {
    const floor = this.arena.floorY;
    if (p.state === 'crack') {
      const pulse = 0.55 + 0.45 * Math.sin(this.clock * 18);
      const grow = clamp(1 - p.timer / CRACK_WARNING, 0.25, 1);
      ctx.save();
      ctx.translate(p.x + PILLAR_W / 2 - camX, floor - 2);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const [width, style] of [[6, '#111'], [2.5, `rgba(255, 60, 255, ${pulse})`]]) {
        ctx.lineWidth = width;
        ctx.strokeStyle = style;
        ctx.beginPath();
        p.crack.points.forEach(([x, y], k) => (k ? ctx.lineTo(x * grow, y) : ctx.moveTo(x * grow, y)));
        for (const [x0, y0, x1, y1] of p.crack.branches) {
          ctx.moveTo(x0 * grow, y0);
          ctx.lineTo(x1 * grow, y1);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 0.25 * pulse;
      ctx.fillStyle = '#ff3cff';
      ctx.beginPath();
      ctx.ellipse(0, 0, PILLAR_W * grow, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (p.h <= 0) return;
    const shaking = p.state === 'up' && p.timer < PILLAR_SHAKE;
    const jx = shaking ? (Math.random() - 0.5) * 3 : 0;
    const top = floor - p.h - PILLAR_ART_TOP;
    const drawH = p.h + PILLAR_ART_TOP;
    if (ready(img)) {
      const srcH = (drawH / (PILLAR_FULL_H + PILLAR_ART_TOP)) * img.naturalHeight;
      ctx.drawImage(img, 0, 0, img.naturalWidth, Math.min(img.naturalHeight, srcH), p.x - camX + jx, top, PILLAR_W, drawH);
    } else {
      ctx.fillStyle = '#8f8f8f';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.fillRect(p.x - camX + jx, floor - p.h, PILLAR_W, p.h);
      ctx.strokeRect(p.x - camX + jx, floor - p.h, PILLAR_W, p.h);
    }
  }

  _drawBody(ctx, img) {
    const S = DRAW_SIZE;
    if (ready(img)) {
      ctx.drawImage(img, -SPRITE_CENTER_U * S, -SPRITE_FEET_V * S, S, S);
      return;
    }
    ctx.fillStyle = '#9a9a9a';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, -BODY_H / 2, BODY_W / 2, BODY_H / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (this.open) {
      ctx.fillStyle = '#674a26';
      ctx.fillRect(HOLE.x0, HOLE.y0, HOLE.x1 - HOLE.x0, HOLE.y1 - HOLE.y0);
    }
  }

  // One beam from (x, y) along the glare's angle. With the drawn texture it
  // is tiled along the beam and scrolls away from the eye; until it exists a
  // gradient stands in.
  _drawBeam(ctx, x, y, L, img) {
    const flicker = 1 + Math.sin(this.clock * 50) * 0.1;
    const h = BEAM_DRAW_H * flicker;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.facing > 0 ? this.beam.angle : Math.PI - this.beam.angle);
    if (img) {
      const scale = h / img.naturalHeight;
      const pattern = ctx.createPattern(img, 'repeat-x');
      const offset = (this.clock * BEAM_SCROLL / scale) % img.naturalWidth;
      pattern.setTransform(new DOMMatrix().translate(offset, 0));
      ctx.scale(scale, scale);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, -img.naturalHeight / 2, L / scale, img.naturalHeight);
    } else {
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, 'rgba(255, 0, 255, 0)');
      g.addColorStop(0.3, 'rgba(255, 40, 255, 0.75)');
      g.addColorStop(0.5, 'rgba(255, 255, 255, 1)');
      g.addColorStop(0.7, 'rgba(255, 40, 255, 0.75)');
      g.addColorStop(1, 'rgba(255, 0, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, -h / 2, L, h);
      // Sparks where it hits.
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 4; i++) ctx.fillRect(L - 6 + (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 20, 3, 3);
    }
    ctx.restore();
  }

  draw(ctx, camX, images = {}) {
    const a = this.arena;
    const floor = a.floorY;

    for (const p of this.pillars) this._drawPillar(ctx, camX, p, images.bossGolemPillar);

    // Boulder shadows.
    ctx.save();
    for (const b of this.boulders) {
      const k = b.warn > 0 ? 0.2 * (1 - b.warn / BOULDER_WARNING) : clamp(0.2 + (b.y + BOULDER_SIZE) / (floor + BOULDER_SIZE), 0.2, 1);
      ctx.fillStyle = `rgba(0, 0, 0, ${0.1 + k * 0.32})`;
      ctx.beginPath();
      ctx.ellipse(b.x - camX, floor - 2, 12 + k * 24, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // The Golem.
    if (this.active && this.y > OFFSCREEN_Y + 20) {
      const rolling = ['rollWindup', 'roll'].includes(this.state);
      const img = this.open && images.bossGolemOpen && ready(images.bossGolemOpen) ? images.bossGolemOpen : images.bossGolem;
      ctx.save();
      ctx.globalAlpha = this.alpha;
      if (rolling) {
        const { hy } = this._rollExtents();
        const cy = this.state === 'rollWindup' ? this.y - BODY_H / 2 : floor - hy - this._rollHop();
        ctx.translate(this.x - camX, cy);
        ctx.rotate(this.rollAngle);
        ctx.scale(this.mirror / this.squash, this.squash);
        ctx.translate(0, BODY_H / 2);
      } else {
        ctx.translate(this.x - camX, this.y);
        ctx.scale(this.mirror / this.squash, this.squash);
      }
      if (this.flash > 0 && Math.floor(this.flash * 20) % 2 === 0) ctx.filter = 'brightness(2.2)';
      this._drawBody(ctx, img);
      ctx.filter = 'none';
      // Glowing eyes while he charges and fires the glare.
      if (this.glow > 0 && !rolling) {
        ctx.globalCompositeOperation = 'lighter';
        for (const ex of EYE_DX) {
          const r = 10 + this.glow * 16 + Math.sin(this.clock * 30) * 2;
          const g = ctx.createRadialGradient(ex, EYE_Y, 0, ex, EYE_Y, r);
          g.addColorStop(0, `rgba(255, 255, 255, ${this.glow})`);
          g.addColorStop(0.35, `rgba(255, 60, 255, ${0.8 * this.glow})`);
          g.addColorStop(1, 'rgba(255, 0, 255, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(ex, EYE_Y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      // Soft pulse on the crust hole so it reads as the target.
      if (this.open && this.state !== 'defeated') {
        ctx.globalCompositeOperation = 'lighter';
        const hx = (HOLE.x0 + HOLE.x1) / 2;
        const hyc = (HOLE.y0 + HOLE.y1) / 2;
        const g = ctx.createRadialGradient(hx, hyc, 0, hx, hyc, 70);
        g.addColorStop(0, `rgba(255, 70, 255, ${0.22 + 0.14 * Math.sin(this.clock * 8)})`);
        g.addColorStop(1, 'rgba(255, 70, 255, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(hx - 70, hyc - 70, 140, 140);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();

      // Dizzy stars while he is stuck in the wall.
      if (this.state === 'stuck' || this.state === 'regrow') {
        const starReady = ready(STAR_IMG);
        const cx = this.x - camX;
        const cy = this.y - BODY_H - 10;
        for (let i = 0; i < 4; i++) {
          const ang = this.clock * 4 + (i / 4) * Math.PI * 2;
          ctx.save();
          ctx.translate(cx + Math.cos(ang) * 44, cy + Math.sin(ang) * 10);
          ctx.rotate(Math.sin(this.clock * 6 + i) * 0.4);
          const s = 1 + Math.sin(this.clock * 8 + i * 1.7) * 0.15;
          ctx.scale(s, s);
          if (starReady) ctx.drawImage(STAR_IMG, -9, -9, 18, 18);
          else {
            ctx.fillStyle = '#ffe14d';
            ctx.fillRect(-5, -5, 10, 10);
          }
          ctx.restore();
        }
      }
    }

    // Petrifying beam from his leading eye.
    if (this.beam) {
      const img = images.bossGolemBeam;
      this._eyePoints().forEach((o, i) => {
        const L = this.beam.lengths[i];
        if (L > 0) this._drawBeam(ctx, o.x - camX, o.y, L, ready(img) ? img : null);
      });
    }

    // Boulders.
    for (const b of this.boulders) {
      if (b.warn > 0) continue;
      ctx.save();
      ctx.translate(b.x - camX, b.y);
      ctx.rotate(b.rot);
      const img = images.bossGolemBoulder;
      if (ready(img)) ctx.drawImage(img, -BOULDER_SIZE * 0.45, -BOULDER_SIZE * 0.52, BOULDER_SIZE, BOULDER_SIZE);
      else {
        ctx.fillStyle = '#8a8a8a';
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, BOULDER_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Shards, sparks and dust.
    ctx.save();
    for (const s of this.shards) {
      ctx.globalAlpha = clamp(s.life * 2.5, 0, 1);
      ctx.fillStyle = s.color;
      ctx.save();
      ctx.translate(s.x - camX, s.y);
      ctx.rotate(s.rot);
      if (s.spark) {
        ctx.fillRect(-s.size / 2, -s.size / 2, s.size, s.size);
      } else {
        ctx.beginPath();
        ctx.moveTo(-s.size / 2, s.size / 3);
        ctx.lineTo(0, -s.size / 2);
        ctx.lineTo(s.size / 2, s.size / 4);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#151515';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const d of this.dust) {
      ctx.globalAlpha = clamp(d.life * 1.6, 0, 1) * 0.7;
      ctx.fillStyle = '#b9b4ab';
      ctx.beginPath();
      ctx.arc(d.x - camX, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
