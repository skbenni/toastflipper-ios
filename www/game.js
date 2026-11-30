import { formatTime } from './time-format.js';
import { LEVELS, BOSS_LEVEL_INDEXES, BOSS_FIGHT_INDEXES, SAW_WAVE_ROOMS } from './levels.js';
import { SteamAchievements, STEAM_ACHIEVEMENTS } from './steam-achievements.js';
import { ACHIEVEMENTS, STORY_CLEAR_ACHIEVEMENTS, SUPER_HARD_CLEAR_LEVEL, claimAchievement, earnedAchievements } from './achievements.js';
import { GhostRecorder, ghostPose } from './ghost-code.js';
import { AudioManager } from './audio.js';
import { InputController } from './input.js';
import { loadSettings, saveSettings, mouseBinding, keyBinding, LOW_QUALITY_RENDER_SCALE } from './settings.js';
import { GameUI } from './ui/game-ui.js';
import { CloudStore } from './backend.js';
import { PlayFabStore } from './playfab.js';
import { OnlineLeaderboard } from './online-leaderboard.js';
import { LevelEditor, normalizeLevel } from './level-editor.js';
import { EndlessCourse, endlessStartLevel, endlessMeters, randomEndlessSeed, SKY_CUTTER_AT } from './endless.js';
import { buttonRect } from './level-parts.js';
import { t as translateText } from './i18n.js';
import { BriocheBaron } from './boss-brioche.js';
import { BaguetteBandit } from './boss-baguette.js';
import { GraubrotGolem } from './boss-graubrot.js';
import { SauerteigSchamane } from './boss-sauerteig.js';
import { PumpernickelPanzer } from './boss-pumpernickel.js';
import { RaceMode } from './race-mode.js';
import { CommunityLevels } from './community-levels.js';
import { getIdentity, canUseOnline } from './identity.js';
import { redeemCode, fetchRedeemedSkins } from './redeem-codes.js';
import { IS_DEV, UNLOCK_ALL, TOASTMODS_ALL_SKINS, TOASTMODS_ALL_LEVELS, TOASTMODS_SUPER_HARD } from './dev-flags.js';
import { STORY_REWARDS, claimOnce, claimRankReward } from './rewards.js';
import { GamepadInput, keepInFullscreenLayer } from './gamepad.js';
import { applyCursor, getActiveCursor, getPodium, onCursorChange, refreshPodium, CURSORS, CURSOR_HOTSPOT } from './podium-cursors.js';

const GRAVITY = 1900;
const RESTITUTION = 0.005; // Very low bounciness for a "thud" feel
const GROUND_FRICTION = 0.75;
const AIR_DRAG = 0.9994; // per 60fps frame
// Fixed-timestep simulation: physics, hazards and the run timer all advance in
// steps of exactly SIM_STEP, no matter the display rate or how much the game
// lags, so the same flip always takes the same time. Per-frame factors tuned
// at 60fps are converted to per-step factors below.
const SIM_HZ = 240;
const SIM_STEP = 1 / SIM_HZ;
const SIM_MAX_CATCHUP = 0.25; // s of simulation run at most per displayed frame
const PER_60FPS_FRAME = 60 / SIM_HZ;
const AIR_DRAG_STEP = Math.pow(AIR_DRAG, PER_60FPS_FRAME);
const ANG_DAMP_STEP = Math.pow(0.995, PER_60FPS_FRAME);
const CAM_LERP_STEP = 1 - Math.pow(1 - 0.12, PER_60FPS_FRAME);
const PREVIEW_FRAME = 1 / 60;
const PREVIEW_SUBSTEPS = SIM_HZ / 60;
// Advances a predicted flight by one 60fps preview frame using the exact same
// fixed steps as gameplay, so aim previews match the real arc.
function stepBallistic(s) {
  for (let i = 0; i < PREVIEW_SUBSTEPS; i++) {
    s.vy += GRAVITY * SIM_STEP;
    s.vx *= AIR_DRAG_STEP;
    s.x += s.vx * SIM_STEP;
    s.y += s.vy * SIM_STEP;
    s.angle += s.angVel * SIM_STEP;
    s.angVel *= ANG_DAMP_STEP;
  }
}
// Endless mode (endless.js): the course is built this far ahead of the toast
// (more than the widest screen shows) and dropped this far behind it.
const ENDLESS_BUILD_AHEAD = 4200;
const ENDLESS_KEEP_BEHIND = 3000;
const ENDLESS_PART_KEYS = [
  'platforms', 'stoves', 'plates', 'butters', 'gellos', 'wardrobes', 'drawers', 'forks', 'buttons', 'barriers', 'breadcutters',
];
const MAX_PULL = 300; // px of drag that maps to max power
const MAX_POWER = 1000; // launch speed px/s
const MIN_POWER = 100;
const MIN_CONTROLLER_PULL = 20; // A shorter pull cancels the flip (see _releaseFlip).
const START_LAUNCH_SPEED = MAX_POWER; // the toaster fires like a fully charged toast
const START_LAUNCH_ARC = Math.PI / 2;
// Fraction of the launch speed the start toaster recoils with (it is much
// heavier than the toast, so it kicks back slower).
const START_LAUNCHER_RECOIL = 0.4;
// The start toaster is placed as if every screen were 16:9 (the view the
// levels and scripts/check-levels.mjs are built for), so its spot, and with
// it the first jump, is the same on every aspect ratio.
const START_REFERENCE_VIEW_W = 14 * 60 * 16 / 9;
const TOAST_DISPLAY_SIZE = 56; // rendered size in world px
const GOAL_SUCTION_RADIUS = 240;
const GOAL_SUCTION_DURATION = 0.9;
const GOAL_SUCTION_FADE_END = 0.72;
// The drawer sprite includes an upper rail above the actual drawer face.
// Keep the texture at its shelf-aligned position even when the collision body
// is moved lower for toast landings.
const DRAWER_ART_Y_OFFSET = 16;
const DRAWER_FACE_SOURCE_LEFT_X = 14;
const DRAWER_FACE_SOURCE_RIGHT_X = 752;
const DRAWER_FACE_SOURCE_TOP_Y = 115;
const DRAWER_FACE_SOURCE_BOTTOM_Y = 374;
const DRAWER_FACE_SOURCE_CENTER_X = (DRAWER_FACE_SOURCE_LEFT_X + DRAWER_FACE_SOURCE_RIGHT_X) / 2;
const DRAWER_FACE_SOURCE_CENTER_Y = (DRAWER_FACE_SOURCE_TOP_Y + DRAWER_FACE_SOURCE_BOTTOM_Y) / 2;
const TOAST_HITBOX_W = 42; // visual width of toast pixels when flat (scaled)
const TOAST_HITBOX_H = 16; // visual height of toast pixels when flat (scaled)
const REST_SPEED = 120; // Increased significantly for instant settling
const FRAME_COUNT = 16;
const SHEET_FRAME_SIZE = 256;
const SETTLE_RATE = 16; // how quickly the toast rotates in-place to a flat side after landing
const SETTLE_EPS = 0.02; // radians threshold to consider the settle rotation complete
const STOVE_CYCLE_DURATION = 4.0;
const FORK_DRAW_WIDTH = 24;
const FORK_DRAW_HEIGHT = 96;
const DRAWER_CYCLE_DURATION = 4;
const FORK_CYCLE_DURATION = DRAWER_CYCLE_DURATION / 2;
const BREADCUTTER_DEFAULT_SIZE = 56;
const BREADCUTTER_ROOM_DEFAULT_DURATION = 30;
const BREADCUTTER_DEFAULT_SPIN_SPEED = 7;
const SKY_CUTTER_PERIOD = 5;
// The arc is picked when the warning starts: long enough to aim (~0.9 s)
// and flip away from that spot.
const SKY_CUTTER_WARNING_DURATION = 1.25;
const SKY_CUTTER_SWEEP_DURATION = 2.1;
const SKY_CUTTER_WAIT_DURATION = Math.max(0, SKY_CUTTER_PERIOD - SKY_CUTTER_WARNING_DURATION - SKY_CUTTER_SWEEP_DURATION);
const SKY_CUTTER_SIZE = 82;
const SKY_CUTTER_REST_DROP = 100; // Keep the parked cutter clear of the top HUD.
const SAW_WAVE_GRID_SIZE = 60;
const FRAGILE_PLATE_RESPAWN_DURATION = 0.8;
const SAW_WAVE_SIZE = BREADCUTTER_DEFAULT_SIZE;
const SAW_WAVE_GAP_LANES = 3;
const SAW_WAVE_SAFE_ZONE_STEP = 4;
const SAW_WAVE_APPROACH_SPEED = 720;
const SAW_WAVE_SPEED = 1280;
const SAW_WAVE_WARNING_DURATION = 1.3;
const SAW_WAVE_RECOVERY_DURATION = 0.65;
// Wardrobes occupy one gameplay grid column. Their 512x768 body artwork is
// sliced into three equal vertical panels, matching the shelf repeat logic.
const WARDROBE_WIDTH = 60;
const WARDROBE_PANEL_COUNT = 3;
const WARDROBE_PANEL_HEIGHT = 60;
const WARDROBE_TOP_VISIBLE_HEIGHT = 18;
const WARDROBE_TOP_OFFSET = 6;
// The source has transparent padding on both sides; keep a little more of it
// in the crop so the right-hand border is not clipped.
const WARDROBE_SOURCE_LEFT_RATIO = 0.23;
const WARDROBE_SOURCE_WIDTH_RATIO = 0.55;
// Honey wall art spans x 135..390 of its 512px-wide files.
const HONEY_SOURCE_LEFT_RATIO = 0.262;
const HONEY_SOURCE_WIDTH_RATIO = 0.504;
const HONEY_VISUAL_HALF_THICKNESS = 4;
const HONEY_SOURCE_TOP_RATIO = 10 / 768;
const HONEY_SOURCE_BOTTOM_RATIO = 758 / 768;
const GELLO_BLOCK_SOURCE_X = 8 / 768;
const GELLO_BLOCK_SOURCE_Y = 8 / 512;
const GELLO_BLOCK_SOURCE_W = 752 / 768;
const GELLO_BLOCK_SOURCE_H = 372 / 512;
// Each end of the block art (slanted corner, side shading, highlight).
const GELLO_BLOCK_CAP_RATIO = 0.17;
const HONEY_GRIP_TIME = 0.6; // seconds held still before oozing down
const HONEY_SLIDE_ACCEL = 70; // px/sÃ‚Â² slide acceleration
const HONEY_SLIDE_MAX = 260; // px/s slide speed cap
// Butter keeps enough momentum to slide, while still slowing down naturally.
const BUTTER_FRICTION = 0.985; // per 60fps frame
const BUTTER_DRAG_DECEL = 180; // px/sÃ‚Â² of constant drag on butter
const BUTTER_STOP_SPEED = 12; // below this the toast comes to rest
const BUTTER_MAX_SLIDE_SPEED = 520;
const BUTTER_SPEED_KEEP = 0.8; // share of incoming horizontal speed kept as slide
const BUTTER_SOURCE_CROP_H = 384; // The lower 128px of the 768x512 art is transparent.
// Shown instead of the touch/mouse tutorial lines once a controller is in use.
const CONTROLLER_TUTORIAL_LINES = Object.freeze({
  'Tap to shoot the toast': 'Press A / Ã¢Å“â€¢ to shoot the toast',
  'Press anywhere to start aiming': 'Aim with the left stick',
  'Pull back from the toast': 'Aim with the left stick',
  'Drag to set angle': 'Tilt further for more power',
  'Aim with angle': 'Tilt further for more power',
  'and power with distance': 'Press A / Ã¢Å“â€¢ to flip',
  'set power with distance': 'Press A / Ã¢Å“â€¢ to flip',
});
const COSMETIC_GRANT_MIGRATION_PREFIX = 'toast_toss_cosmetic_grant_migrated:';
const CRUMB_EMIT_RATE = 20;
const IMPACT_CRUMB_BURST = 75;
const CRUMB_GRAVITY = GRAVITY * 0.82;
const CRUMB_AIR_DRAG = 0.985;
const CRUMB_BOUNCE = 0.24;
// Gas trail skins float upward instead of falling, and linger a bit longer.
const GAS_RISE_SPEED = -55;
const GAS_FADE_RATE = 0.85;
// Confetti trails flutter: paper strips that tumble, sway and drift down slowly.
const CONFETTI_FALL_SPEED = 70;
const CONFETTI_FADE_RATE = 0.75;
const CONFETTI_COLORS = ['#ff4d6d', '#ffd166', '#52d273', '#43b5e5', '#b15cff', '#ff9f1c', '#ffffff'];
const FLOOR_TOPPING_SPOT_MAX = 3;
const FLOOR_TOPPING_CENTER_SCALE = 0.4; // inner stain size for two-topping skins
const FLOOR_TOPPING_SPOT_WIDTH = 44;
const FLOOR_TOPPING_SPOT_ASPECT = 0.42;
const RAINBOW_TRAIL_COLORS = ['#ff4d6d', '#ff9f1c', '#ffd166', '#52d273', '#43b5e5', '#8b5cf6'];
const PACK_PRICE = 100;
const PACK_RARITIES = [
  { id: 'common', name: 'Common', color: '#a7a7a7', chance: 49 },
  { id: 'uncommon', name: 'Uncommon', color: '#48bd68', chance: 29 },
  { id: 'rare', name: 'Rare', color: '#4da9ff', chance: 14 },
  { id: 'epic', name: 'Epic', color: '#b15cff', chance: 5 },
  { id: 'legendary', name: 'Legendary', color: '#ffc533', chance: 3 },
];
const DUPLICATE_CRUMB_REWARDS = { common: 25, uncommon: 50, rare: 100, epic: 250, legendary: 500 };
// The charred look of a toast burning on a stove top, also worn by the Burnt Toast skin.
const STOVE_BURN_FILTER = 'brightness(0.15) contrast(2) sepia(1) hue-rotate(-50deg) saturate(3)';
const STONE_TOAST_FILTER = 'grayscale(1) brightness(0.85) contrast(1.25)';

const SHOP_ITEMS = [
  { id: 'classicToast', name: 'Standard Toast', cost: 0, description: 'The trusty original slice.', imageKey: 'toast', preview: 'assets/player/toastsprite.png', rarity: 'common' },
  { id: 'coolToast', name: 'Cool Toast', cost: 90, description: 'A crisp, classic slice with extra style.', imageKey: 'toastCool', preview: 'assets/player/toastspritecool.png', rarity: 'epic' },
  { id: 'strawberryHoney', name: 'Strawberry Jam & Honey', cost: 180, description: 'Sweet strawberry jam with a golden honey drizzle.', imageKey: 'toastStrawberryHoney', preview: 'assets/player/toastspriteerdeermhonig.png', floorSpotColor: '#e42704', floorSpotCenterColor: '#feef04', rarity: 'legendary' },
  { id: 'cheeseToast', name: 'Cheese Toast', cost: 200, description: 'Melted, golden cheese on every flip.', imageKey: 'toastCheese', preview: 'assets/player/toastspritekÃƒÂ¤se.png', floorSpotColor: '#f2b900', rarity: 'rare' },
  { id: 'jamToast', name: 'Jam Toast', cost: 225, description: 'A glossy berry-red spread for your parkour run.', imageKey: 'toastJam', preview: 'assets/player/toastspritemarmelade.png', floorSpotColor: '#9b1220', rarity: 'uncommon' },
  { id: 'nutellaToast', name: 'Chocolate Creme Toast', cost: 270, description: 'Smooth, rich chocolate creme goodness.', imageKey: 'toastNutella', preview: 'assets/player/toastspritenutella.png', floorSpotColor: '#5b2a12', rarity: 'uncommon' },
  { id: 'salamiToast', name: 'Salami Toast', cost: 290, description: 'Savory salami topping for a bold, crispy flip.', imageKey: 'toastSalami', preview: 'assets/player/toastspritesalami.png', floorSpotColor: '#b93636', rarity: 'rare' },
  { id: 'honeyToast', name: 'Honey Toast', cost: 315, description: 'Golden honey glaze with a warm, sweet finish.', imageKey: 'toastHoney', preview: 'assets/player/toastspritehonig.png', floorSpotColor: '#e79b08', rarity: 'uncommon' },
  { id: 'pinkToast', name: 'Pink Toast', cost: 360, description: 'A rosy, playful slice for a bright parkour run.', imageKey: 'toastPink', preview: 'assets/player/toastspritepink.png', floorSpotColor: '#e85d9e', rarity: 'epic' },
  { id: 'qualleToast', name: 'Qualle Toast', cost: 420, description: 'A glossy pink-glazed slice with a dreamy berry shimmer.', imageKey: 'toastQualle', preview: 'assets/player/toastspritequalle.png', floorSpotColor: '#c449d8', rarity: 'epic' },
  { id: 'eggToast', name: 'Fried Egg Toast', cost: 330, description: 'A sunny-side-up egg riding along for every flip.', imageKey: 'toastEgg', preview: 'assets/player/toastspriteegg.png', floorSpotColor: '#ece8da', floorSpotCenterColor: '#f2b31c', rarity: 'rare' },
  // Secret: only unlocked by leaving the toast lying still in a level for
  // MOLD_TOAST_WAIT_SECONDS (see _updateMoldWait). Never in packs; players who
  // pulled it from a pack before it went secret keep it.
  { id: 'moldToast', name: 'Mold Toast', cost: 0, description: 'Left lying around way too long. A fuzzy green finish.', imageKey: 'toastMold', preview: 'assets/player/toastspritemold.png', doubleSided: true, rarity: 'epic', shopAvailable: false, secret: true },
  { id: 'doodlyToast', name: 'Doodly Eyes', cost: 0, description: 'A goofy, hand-drawn-eyed slice ready for a flip.', imageKey: 'toastDoodly', preview: 'assets/player/toastspritedoodly.png', rarity: 'epic', shopAvailable: false },
  { id: 'nirukiToast', name: 'Niruki Toast', cost: 0, description: 'A legendary custom slice for your collection.', imageKey: 'toastNiruki', preview: 'assets/player/toastspriteniruki.png', rarity: 'legendary', shopAvailable: false },
  { id: 'lonosToast', name: 'Lonos Toast', cost: 0, description: 'The developer\'s own slice, spread thick with bright red jam.', imageKey: 'toastLonos', preview: 'assets/player/toastspritelonos.png', floorSpotColor: '#e01010', rarity: 'legendary', shopAvailable: false },
  // Secret: only unlocked by waiting BURNT_TOAST_WAIT_SECONDS in a start
  // toaster (never sold, never in packs). Until it has its own sprite it draws
  // the standard sheet through skinFilter; with a hand-drawn sheet, set
  // imageKey/preview to it and drop skinFilter.
  // Launch-week code reward (code DAY1, together with the Party Confetti trail).
  // One-sided with its own back sheet: the hat on top, its string underneath.
  { id: 'partyToast', name: 'Party Toast', cost: 0, description: 'Party hat on, string under the chin. Let the flipping begin!', imageKey: 'toastParty', backImageKey: 'toastPartyBack', preview: 'assets/player/toastspriteparty.png', rarity: 'legendary', shopAvailable: false, codeOnly: true },
  { id: 'burntToast', name: 'Burnt Toast', cost: 0, description: 'Left in the toaster way too long. Extra crispy.', imageKey: 'toast', preview: 'assets/player/toastsprite.png', skinFilter: STOVE_BURN_FILTER, doubleSided: true, rarity: 'legendary', shopAvailable: false, secret: true },
  { id: 'defaultTrail', name: 'Classic Crumbs', cost: 0, description: 'The classic golden crumb trail.', category: 'trail', defaultTrail: true, rarity: 'common' },
  { id: 'rainbowTrail', name: 'Rainbow Trail', cost: 0, description: 'A colorful rainbow trail that follows every flip.', category: 'trail', trailColors: RAINBOW_TRAIL_COLORS, rarity: 'uncommon' },
  { id: 'toastTrail', name: 'Toast Trail', cost: 0, description: 'Tiny toast icons trail behind every daring flip.', category: 'trail', trailSpriteKey: 'trailToast', preview: 'assets/trailskin/toasttrail.png', rarity: 'epic', shopAvailable: false },
  { id: 'beeTrail', name: 'Bee Trail', cost: 0, description: 'A tiny buzzing bee follows your toast through the kitchen.', category: 'trail', trailSpriteKey: 'trailBee', preview: 'assets/trailskin/beetrail.png', rarity: 'legendary', shopAvailable: false },
  { id: 'poisonSpiralTrail', name: 'Poison Spirals', cost: 0, description: 'Toxic green swirls bubble up and drift away behind your toast.', category: 'trail', trailSpriteKey: 'trailPoisonSpiral', trailBehavior: 'gas', preview: 'assets/trailskin/PoisonSpiral.png', rarity: 'epic', shopAvailable: false },
  { id: 'poisonCloudTrail', name: 'Poison Cloud', cost: 0, description: 'Little clouds of poison gas rise from every flip and fade into the air.', category: 'trail', trailSpriteKey: 'trailPoisonCloud', trailBehavior: 'gas', preview: 'assets/trailskin/PoisonCloud.png', rarity: 'epic', shopAvailable: false },
  { id: 'cocoaTrail', name: 'Cocoa Crumbs', cost: 0, description: 'Rich chocolatey crumbs for a cozy run.', category: 'trail', trailColors: ['#4a291b', '#815238', '#bd8b61'], rarity: 'uncommon', shopAvailable: false },
  { id: 'emberTrail', name: 'Ember Trail', cost: 0, description: 'A bright, sizzling trail of warm embers.', category: 'trail', trailColors: ['#ff4d20', '#ff9f1c', '#ffd166'], rarity: 'rare', shopAvailable: false },
  { id: 'starlightTrail', name: 'Starlight Trail', cost: 0, description: 'A legendary shimmer of midnight crumbs.', category: 'trail', trailColors: ['#7b61ff', '#52d9ff', '#fff2ad'], rarity: 'rare', shopAvailable: false },
  // Launch-week code reward (codeOnly: never in packs, only from a redeem code).
  { id: 'confettiTrail', name: 'Party Confetti', cost: 0, description: 'A shower of party confetti follows every flip.', category: 'trail', trailColors: CONFETTI_COLORS, trailBehavior: 'confetti', rarity: 'legendary', shopAvailable: false, codeOnly: true },
  // Secret: unlocked together with Burnt Toast (see _updateToasterWait).
  { id: 'burntTrail', name: 'Burnt Crumbs', cost: 0, description: 'Charred black crumbs from a toast left in way too long.', category: 'trail', trailColors: ['#050505', '#141211', '#262220'], rarity: 'legendary', shopAvailable: false, secret: true },
];
const TOASTMODS_CUSTOM_TOAST_ID = 'toastmodsCustom';
const TOASTMODS_CUSTOM_TOAST_KEY = 'toastmods_custom_skin_data';
const TOASTMODS_CUSTOM_BACKGROUND_KEY = 'toastmods_background_data';
const toastmodsCustomToast = {
  id: TOASTMODS_CUSTOM_TOAST_ID,
  name: 'Eigener Toast',
  cost: 0,
  description: 'Dein eigenes Toast-Design.',
  imageKey: 'toastmodsCustom',
  preview: localStorage.getItem(TOASTMODS_CUSTOM_TOAST_KEY) || 'assets/player/toastsprite.png',
  rarity: 'common',
  shopAvailable: false,
  doubleSided: true,
};
SHOP_ITEMS.push(toastmodsCustomToast);
const TOASTMODS_PORTRAIT_ID = 'toastmodsBenni';
const toastmodsBenniToast = { id: TOASTMODS_PORTRAIT_ID, name: 'Benni Toast', cost: 0, description: 'Ein eigener Toast-Skin.', imageKey: 'toastmodsBenni', preview: 'assets/player/BenniToast.png', rarity: 'epic', shopAvailable: false, doubleSided: true };
SHOP_ITEMS.push(toastmodsBenniToast);

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function assetUrl(path) { return new URL(path, import.meta.url).href; }

// Topping skins are one-sided by default. Future metallic skins can opt into
// both sides with doubleSided: true, or by using Gold/Silver in their id/name.
// Seconds the player has to leave the toast in the start toaster.
const BURNT_TOAST_WAIT_SECONDS = 60;
// Real-time seconds the toast has to lie still in a level to go moldy, and how
// long before that the mold starts fading in over the toast as a hint.
const MOLD_TOAST_WAIT_SECONDS = 600;
const MOLD_FADE_SECONDS = 60;

function skinHasTwoSides(skin) {
  if (!skin) return false;
  return skin.doubleSided === true || /gold|silver/i.test(`${skin.id} ${skin.name}`);
}

// Picks the sprite-sheet frame for an angle. The sheets show a 0-180 degree
// turn in which a topping drifts to the far end of the slice, but a topping
// that is up only ever tilts -90..+90 degrees, where it stays on its own end.
// So for the tilt to the negative side (the sheet's second half) this draws
// the mirror frame of the first half, rotated back across flat: frame k
// (+k steps) turned by -2k steps is the -k pose with the topping where it
// belongs. Plain toast looks the same either way and keeps the sheet frames.
function toastSpriteFrame(angle, frameCount, toppingUp) {
  const normAngle = ((angle % Math.PI) + Math.PI) % Math.PI;
  const frame = Math.round((normAngle / Math.PI) * frameCount) % frameCount;
  if (!toppingUp || frame <= frameCount / 2) return { frame, rotation: 0 };
  const mirror = frameCount - frame;
  return { frame: mirror, rotation: -2 * mirror * Math.PI / frameCount };
}

function skinShowsTopping(skin) {
  return Boolean(skin && skin.imageKey !== 'toast' && !skinHasTwoSides(skin));
}

// The sprite sheet loops through a single 180-degree face rotation, so its
// frame number cannot tell us which physical side is facing up after landing.
// Track that side separately and toggle it when the unwrapped angle crosses an
// edge-on midpoint. This preserves the face through the sheet's frame reset.
function syncToastFace(toast) {
  if (!toast) return;
  if (typeof toast.faceUp !== 'boolean') toast.faceUp = true;
  if (!Number.isFinite(toast.faceTrackingAngle)) {
    toast.faceTrackingAngle = toast.angle;
    return;
  }

  const previousHalfTurn = Math.floor((toast.faceTrackingAngle + Math.PI / 2) / Math.PI);
  const currentHalfTurn = Math.floor((toast.angle + Math.PI / 2) / Math.PI);
  if (Math.abs(currentHalfTurn - previousHalfTurn) % 2 === 1) {
    toast.faceUp = !toast.faceUp;
  }
  toast.faceTrackingAngle = toast.angle;
}

export class Game {
  constructor(container) {
    this.container = container;
    // Menus shown without the gameplay canvas sit on the standard level backdrop
    // instead of a bare black page.
    this.container.style.background = "#cfe8f5 url('assets/backgroundkitchen.png') center / cover no-repeat";
    this.steamAchievements = new SteamAchievements();
    // The current run's path, sent with the time (ghost-code.js), and a
    // leaderboard ghost the player chose to race: { board, frames, name }.
    this.ghostRecorder = new GhostRecorder();
    this.leaderGhost = null;
    this.canvas = document.createElement('canvas');
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.touchAction = 'none';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    // Graphics + gameplay preferences (settings.js): FPS cap, render
    // resolution, stretch-to-fill and the mouse button that flips.
    this.settings = loadSettings();
    this.lastFrameAt = 0;
    this.simSteps = 0; // fixed simulation steps since boot (see SIM_HZ)
    this.simAccumulator = 0;
    this.levelStartStep = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this._resize();
    this._applyWindowResolution();
    window.addEventListener('resize', () => this._resize());

    this.levelIndex = 0;
    const savedUnlockedLevel = Number.parseInt(localStorage.getItem('toast_toss_unlocked'), 10);
    this.maxUnlockedLevel = Number.isFinite(savedUnlockedLevel)
      ? clamp(savedUnlockedLevel, 0, LEVELS.length - 1)
      : 0;
    this.flips = 0;
    this.best = {};
    this.bestTimes = JSON.parse(localStorage.getItem('toast_toss_best_times') || '{}');
    this.endlessBest = Math.max(0, Math.floor(Number(localStorage.getItem('toast_toss_endless_best')) || 0));
    let savedCompletedLevels = [];
    try {
      const parsedCompletedLevels = JSON.parse(localStorage.getItem('toast_toss_completed_levels') || '[]');
      if (Array.isArray(parsedCompletedLevels)) savedCompletedLevels = parsedCompletedLevels;
    } catch {
      savedCompletedLevels = [];
    }
    this.completedLevels = new Set(savedCompletedLevels.map(String));
    // Existing best times prove that these levels were already completed before
    // the first-clear reward was introduced, so do not reward them again.
    for (const levelKey of Object.keys(this.bestTimes)) this.completedLevels.add(levelKey);
    const savedCrumbs = Number.parseInt(localStorage.getItem('toast_toss_crumbs'), 10);
    this.crumbs = Number.isFinite(savedCrumbs) && savedCrumbs >= 0 ? savedCrumbs : 0;
    // The display name comes from the platform identity (Guest-1234 until
    // Steam is integrated); players no longer pick one.
    this.username = getIdentity().name;
    this.cloudStore = new CloudStore();
    this.shopOwned = this._loadShopOwned();
    this._grantAllCosmetics();
    this.pendingToastPack = this._loadPendingToastPack();
    const savedSelectedTrail = localStorage.getItem('toast_toss_selected_trail');
    if (savedSelectedTrail === 'rainbowTrail') this.shopOwned.rainbowTrail = true;
    const savedTrailItem = SHOP_ITEMS.find((item) => item.id === savedSelectedTrail && item.category === 'trail');
    this.selectedTrail = savedTrailItem && (savedTrailItem.defaultTrail || this.shopOwned[savedTrailItem.id])
      ? savedTrailItem.id
      : 'defaultTrail';
    const savedSelectedSkin = localStorage.getItem('toast_toss_selected_skin');
    const savedSkinItem = SHOP_ITEMS.find((item) => item.id === savedSelectedSkin && item.imageKey);
    this.selectedSkin = savedSkinItem && (savedSkinItem.id === 'classicToast' || savedSkinItem.id === TOASTMODS_PORTRAIT_ID || (savedSkinItem.id === TOASTMODS_CUSTOM_TOAST_ID && Boolean(localStorage.getItem(TOASTMODS_CUSTOM_TOAST_KEY))) || this.shopOwned[savedSkinItem.id])
      ? savedSkinItem.id
      : 'classicToast';
    this.gameMode = 'STORY';
    this.settingsOpen = false;
    this.levelSelectOpen = false;
    this.leaderboardOpen = false;
    this.leaderboards = this._loadLeaderboards();
    // Story difficulty, picked each time Story Mode opens. Super Hard (no aim
    // preview) unlocks once the last story level is cleared; saves that had
    // already beaten the story before the picker existed get it at boot.
    this.storyDifficulty = localStorage.getItem('toast_toss_story_difficulty') === 'superHard' ? 'superHard' : 'hard';
    this.superHardUnlocked = localStorage.getItem('toast_toss_super_hard_unlocked') === 'true' || TOASTMODS_SUPER_HARD;
    if (!this.superHardUnlocked && this.completedLevels.has(`level_${LEVELS.length - 1}`)) this._unlockSuperHard(false);
    if (!this.superHardUnlocked) this.storyDifficulty = 'hard';
    // Super Hard has its own level progress: levels open one by one again,
    // starting from Level 1. Best times, rewards and boards stay shared.
    const savedSuperHardLevel = Number.parseInt(localStorage.getItem('toast_toss_super_hard_level'), 10);
    this.superHardMaxLevel = Number.isFinite(savedSuperHardLevel) ? clamp(savedSuperHardLevel, 0, LEVELS.length - 1) : 0;
    let savedSuperHardCleared = [];
    try {
      const parsed = JSON.parse(localStorage.getItem('toast_toss_super_hard_cleared') || '[]');
      if (Array.isArray(parsed)) savedSuperHardCleared = parsed;
    } catch {
      // A damaged list only loses the cleared marks, not the unlocked levels.
    }
    this.superHardCleared = new Set(savedSuperHardCleared.map(String));

    this.images = {};
    this.toastFrames = [];
    this.floorToppingSpots = [];
    this.floorToppingTextures = new Map();
    this.assetsReady = false;
    this.assetsReadyPromise = new Promise((resolve) => {
      this.resolveAssetsReady = resolve;
    });
    this._loadAssets();
    const customToastData = localStorage.getItem(TOASTMODS_CUSTOM_TOAST_KEY);
    if (customToastData) { const customToastImage = new Image(); customToastImage.src = customToastData; this.images.toastmodsCustom = customToastImage; }
    const benniToastImage = new Image();
    benniToastImage.src = 'assets/player/BenniToast.png';
    this.images.toastmodsBenni = benniToastImage;
    const customBackgroundData = localStorage.getItem(TOASTMODS_CUSTOM_BACKGROUND_KEY);
    if (customBackgroundData) { const customBackgroundImage = new Image(); customBackgroundImage.onload = () => { this.bgCache = null; }; customBackgroundImage.src = customBackgroundData; this.images.bg = customBackgroundImage; }

    this.audioManager = new AudioManager();
    this.sfxLand = this.audioManager.sfxLand;
    this.sfxToasterOut = this.audioManager.sfxToasterOut;
    this.musicVolume = this.audioManager.musicVolume;
    this.sfxVolume = this.audioManager.sfxVolume;
    this.muted = this.audioManager.muted;
    this.audioUnlocked = false;

    this.camX = 0;
    this.shake = 0;
    this.stoveCycleStartTime = this.simTime;
    this.moverClock = 0;

    this.pull = null; // { anchor:{x,y}, current:{x,y} }
    this.toastScreenPos = { x: 0, y: 0 };

    this.state = 'MENU';
    this.cloudProfile = null;
    this.playFabStore = new PlayFabStore();
    this.playFabError = null;
    this.playFabSubmission = null;
    this.onlineLeaderboard = new OnlineLeaderboard({
      getSkin: () => this.selectedSkin,
      onSubmitted: () => this._unlockAchievement('ONLINE_DEBUT'),
    });
    this.onlineSubmission = null;
    this.onlineLeaderboardError = null;

    this.inMenu = false;
    this._buildModularUI();
    this.race = new RaceMode(this);
    this.community = new CommunityLevels(this);
    this._syncAchievements();
    // Open on the toast-slice main menu. Story Mode loads the first level.
    this._showMainMenu();
    this._bindInput();
    this.controllerActive = false;
    this.gamepad = new GamepadInput(this);
    this._initializeCloudProfile();
    this._initializePlayFab();

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this._loop(t));
    // The game loop stops while the window is hidden; the mold timer runs on
    // the wall clock, so this still unlocks it while the player is tabbed out.
    setInterval(() => this._checkMoldUnlock(), 5000);
  }

  // Graphics quality (settings.js): Low skips blurred shadows and uses
  // cheaper image filtering in the draw code, and renders fewer pixels.
  // Simulation clock in ms. Everything that decides a run's time reads this,
  // never the wall clock.
  get simTime() {
    return this.simSteps * 1000 / SIM_HZ;
  }

  // Exact run time in ms: an integer number of fixed steps since the timer
  // started, so it never depends on frame rate or lag.
  get runElapsedMs() {
    return (this.simSteps - this.levelStartStep) * 1000 / SIM_HZ;
  }

  get lowQuality() {
    return this.settings?.quality === 'low';
  }

  get smoothingQuality() {
    return this.lowQuality ? 'low' : 'high';
  }

  _resize() {
    const windowW = window.innerWidth;
    const windowH = window.innerHeight;
    const resolution = this.settings.resolution;
    const style = this.canvas.style;
    style.position = 'absolute';
    if (!resolution) {
      // Native: render at the window's size (sharp on high-DPI screens).
      // Low quality ignores high-DPI scaling and renders below window size.
      this.dpr = this.lowQuality
        ? Math.min(window.devicePixelRatio || 1, 1) * LOW_QUALITY_RENDER_SCALE
        : Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = windowW;
      this.viewH = windowH;
      style.left = '0px';
      style.top = '0px';
      style.width = windowW + 'px';
      style.height = windowH + 'px';
    } else {
      // Fixed resolution: render at exactly that many pixels, then either
      // stretch the picture over the window or fit it with black bars.
      this.dpr = this.lowQuality ? LOW_QUALITY_RENDER_SCALE : 1;
      this.viewW = resolution.w;
      this.viewH = resolution.h;
      let displayW = windowW;
      let displayH = windowH;
      if (!this.settings.stretch) {
        const fit = Math.min(windowW / resolution.w, windowH / resolution.h);
        displayW = resolution.w * fit;
        displayH = resolution.h * fit;
      }
      style.left = (windowW - displayW) / 2 + 'px';
      style.top = (windowH - displayH) / 2 + 'px';
      style.width = displayW + 'px';
      style.height = displayH + 'px';
    }
    // Black bars around a letterboxed picture (the container clips the shadow).
    style.boxShadow = resolution && !this.settings.stretch ? '0 0 0 100vmax #000' : '';
    this.canvas.width = Math.floor(this.viewW * this.dpr);
    this.canvas.height = Math.floor(this.viewH * this.dpr);

    // Fourteen 60px grid rows fill the complete logical playfield.
    this.logicalH = 14 * 60;
    this.gameScale = this.viewH / this.logicalH;
    this.logicalW = this.viewW / this.gameScale;
    
    // All source artwork is authored as illustrated texture, so use smooth
    // interpolation when the logical playfield is scaled to the viewport.
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = this.smoothingQuality;
    this.bgCache = null;
  }

  _loadAssets() {
    const names = {
      toast: 'assets/player/toastsprite.png',
      toastCool: 'assets/player/toastspritecool.png',
      toastStrawberryHoney: 'assets/player/toastspriteerdeermhonig.png',
      toastCheese: 'assets/player/toastspritekÃƒÂ¤se.png',
      toastJam: 'assets/player/toastspritemarmelade.png',
      toastNutella: 'assets/player/toastspritenutella.png',
      toastSalami: 'assets/player/toastspritesalami.png',
      toastHoney: 'assets/player/toastspritehonig.png',
      toastPink: 'assets/player/toastspritepink.png',
      toastQualle: 'assets/player/toastspritequalle.png',
      toastMold: 'assets/player/toastspritemold.png',
      toastEgg: 'assets/player/toastspriteegg.png',
      toastDoodly: 'assets/player/toastspritedoodly.png',
      toastNiruki: 'assets/player/toastspriteniruki.png',
      toastLonos: 'assets/player/toastspritelonos.png',
      toastParty: 'assets/player/toastspriteparty.png',
      toastPartyBack: 'assets/player/toastspritepartyback.png',
      trailToast: 'assets/trailskin/toasttrail.png',
      trailBee: 'assets/trailskin/beetrail.png',
      trailPoisonSpiral: 'assets/trailskin/PoisonSpiral.png',
      trailPoisonCloud: 'assets/trailskin/PoisonCloud.png',
      floorTrailAlpha: 'assets/player/floortrailalpha.png',
      bg: 'assets/backgroundkitchen.png',
      shelf: 'assets/obstacles/shelf_sprite.png',
      stoveOff: 'assets/obstacles/stoveoff.png',
      stoveOn: 'assets/obstacles/stoveon.png',
      plate: 'assets/obstacles/platesheet.png',
      butter: 'assets/obstacles/butter_sprite.png',
      wardrobe: 'assets/obstacles/wardrobe.png',
      wardrobeTop: 'assets/obstacles/wardrobetop.png',
      honeyWall: 'assets/obstacles/honey_wall.png',
      honeyWallTop: 'assets/obstacles/honey_wall_top.png',
      gelloWall: 'assets/obstacles/gello_wall.png',
      gelloWallTop: 'assets/obstacles/gello_wall_top.png',
      gelloBlock: 'assets/obstacles/gello_block.png',
      drawer: 'assets/obstacles/drawer/drawer_sprite.png',
      drawerSlideHorizontal: 'assets/obstacles/drawer/drawer_slide_horizontal.png',
      drawerSlideVertical: 'assets/obstacles/drawer/drawer_sslide_vertical.png',
      fork: 'assets/obstacles/fork.png',
      deathStar: 'assets/bosses/briochebaron/star.png',
      breadcutter: 'assets/obstacles/breadcutter.png',
      knife: 'assets/obstacles/knife.png',
      button: 'assets/obstacles/button.png',
      barrier: 'assets/obstacles/barrier.png',
      goal: 'assets/obstacles/toaster_sprite.png',
      bossBrioche: 'assets/bosses/briochebaron/briochebaronmain.png',
      bossBriocheBun: 'assets/bosses/briochebaron/projectilebrioche.png',
      bossBriocheWave: 'assets/bosses/briochebaron/wavebrioche.png',
      bossBaguette: 'assets/bosses/BaguetteBandit/BaguetteBandit.png',
      bossBaguetteCut1: 'assets/bosses/BaguetteBandit/BaguetteBanditCut1.png',
      bossBaguetteCut2: 'assets/bosses/BaguetteBandit/BaguetteBanditCut2.png',
      bossBaguetteCut3: 'assets/bosses/BaguetteBandit/BaguetteBanditCut3.png',
      bossBaguetteCrewBlack: 'assets/bosses/BaguetteBandit/BanditCrewBlack.png',
      bossBaguetteCrewGreen: 'assets/bosses/BaguetteBandit/BanditCrewGreen.png',
      bossBaguetteCrewRed: 'assets/bosses/BaguetteBandit/BanditCrewRed.png',
      bossBaguettePiece: 'assets/bosses/BaguetteBandit/MiniBaguette.png',
      bossGolem: 'assets/bosses/graubrotgolem/GraubrotGolem.png',
      bossGolemOpen: 'assets/bosses/graubrotgolem/GraubrotGolemOpen.png',
      bossGolemBoulder: 'assets/bosses/graubrotgolem/Boulder.png',
      bossGolemPillar: 'assets/bosses/graubrotgolem/StonePillar.png',
      bossSchamane: 'assets/bosses/sauerteigschamane/SauerteigSchamane.png',
      bossSchamaneOrb: 'assets/bosses/sauerteigschamane/Orb.png',
      bossSchamaneOrbShadow: 'assets/bosses/sauerteigschamane/OrbShadow.png',
      bossPanzer: 'assets/bosses/pumpernickelpanzer/PumpernickelPanzer.png',
      bossPanzerHead: 'assets/bosses/pumpernickelpanzer/PanzerHead.png',
      bossPanzerShell: 'assets/bosses/pumpernickelpanzer/Shell.png',
      bossPanzerGrain: 'assets/bosses/pumpernickelpanzer/Grain.png',
      // Not drawn yet: the glare uses a gradient until this file exists.
      bossGolemBeam: 'assets/bosses/graubrotgolem/GazeBeam.png',
    };
    let remaining = Object.keys(names).length;
    for (const key of Object.keys(names)) {
      const img = new Image();
      // Chromium desktop exports commonly run from file://. CORS mode is
      // useful for a hosted build, but it rejects local file assets because
      // file origins are opaque. Let local exports use normal image loading.
      if (/^https?:$/.test(window.location.protocol)) {
        img.crossOrigin = 'anonymous';
      }
      const markAssetReady = () => {
        remaining--;
        if (remaining <= 0 && !this.assetsReady) {
          this.assetsReady = true;
          this.resolveAssetsReady?.();
        }
      };
      img.onload = markAssetReady;
      img.onerror = markAssetReady;
      img.src = assetUrl(names[key]);
      this.images[key] = img;
    }
  }

  _buildModularUI() {
    window.toastModsSetCustomSkin = (dataUrl, announce = true) => this._setCustomToastSkin(dataUrl, announce);
    window.toastModsSetBackground = (dataUrl) => this._setCustomBackground(dataUrl);
    window.toastModsResetBackground = () => this._resetCustomBackground();
    this.gameUI = new GameUI(this.container, {
      musicVolume: this.musicVolume,
      sfxVolume: this.sfxVolume,
      settings: this.settings,
      currency: this.crumbs,
      onSettingsToggle: (force) => this._toggleSettings(force),
      onFullscreenToggle: () => this._toggleFullscreen(),
      onSettingsBackToMenu: () => {
        if (this.state === 'PLAY') this.gameUI.runScreenTransition(() => this._showMainMenu());
        else this._showMainMenu();
      },
      onMusicVolumeChange: (value) => this._setMusicVolume(value),
      onSfxVolumeChange: (value) => this._setSfxVolume(value),
      onSettingsChange: (changes) => this._updateSettings(changes),
      onMute: () => this._toggleMute(),
      onRestart: () => {
        this._toggleSettings(false);
        this._loadLevel(this.levelIndex);
      },
      onLevelSelect: (index) => {
        this._toggleSettings(false);
        if (typeof index === 'number' && index >= 0 && index <= this._storyUnlockLimit()) {
          this._loadLevel(index, 'STORY');
        } else if (typeof index !== 'number') {
          this._showLevelSelect();
        }
      },
      onLevelSelectBack: () => this._closeLevelSelect(),
      onRetry: () => this.gameMode === 'EDITOR' || this.gameMode === 'CUSTOM'
        ? this._loadLevel(-1, this.gameMode)
        : this._loadLevel(this.levelIndex),
      onContinue: () => {
        if (this.gameMode === 'EDITOR') this._returnToLevelEditor();
        else if (this.gameMode === 'CUSTOM') this._exitCustomLevel();
        else if (this.gameMode === 'ENDLESS') this._loadEndlessLevel();
        else if (this.levelIndex + 1 < LEVELS.length) this._loadLevel(this.levelIndex + 1);
        else this._showLevelSelect();
      },
      onMenu: () => {
        if (this.gameMode === 'EDITOR') this._returnToLevelEditor();
        else if (this.gameMode === 'CUSTOM') this._exitCustomLevel();
        else if (this.gameMode === 'ENDLESS') this._showMainMenu();
        else this._showLevelSelect();
      },
      onLeaderboard: () => this._showLeaderboard(),
      onLeaderboardBack: () => this._hideLeaderboard(),
      onStoryMode: () => this._chooseStoryDifficulty(),
      onEndlessMode: () => this._startEndlessMode(),
      onMultiplayer: () => this._startMultiplayer(),
      shopItems: SHOP_ITEMS,
      selectedSkin: [TOASTMODS_CUSTOM_TOAST_ID, TOASTMODS_PORTRAIT_ID].includes(this.selectedSkin) ? 'classicToast' : this.selectedSkin,
      selectedTrail: this.selectedTrail,
      onShop: () => this._showShop(),
      onShopBuy: (itemId) => this._buyShopItem(itemId),
      onToastPackPurchase: () => this._buyToastPack(),
      onToastPackProgress: (progress) => this._saveToastPackProgress(progress),
      onToastPackSound: (growthUnits) => {
        this.audioManager.unlock();
        this.audioManager.playToastPackUpgrade(growthUnits);
      },
      onToastPackReveal: (rarity) => {
        const rarityIndex = PACK_RARITIES.findIndex((entry) => entry.id === rarity);
        this.audioManager.playToastPackReward(Math.max(0, rarityIndex));
        this._revealToastPack(rarity);
      },
      onToastPackBack: () => this._showShop(),
      onCollectionOpen: () => this.gameUI.showCollection(this.shopOwned, this.selectedSkin, this.selectedTrail),
      onCollectionEquip: (itemId) => this._equipCollectionItem(itemId),
      onCollectionBack: () => this._showShop(),
      onRedeemCode: (code) => this._redeemCode(code),
      onCollectionSync: () => this._syncCodeSkins(),
      onShopBack: () => {
        this._hideShop();
        this._showMainMenu();
      },

      onLevelEditor: () => this._showLevelEditor(),
      onMenuUnavailable: (label) => this.gameUI.showMenuNotice(label),
      onExit: () => this._exitGame(),
      onExitBack: () => this._showMainMenu(),
    });

    Object.assign(this, this.gameUI.refs);
    this.levelEditor = new LevelEditor(this.container, {
      levels: LEVELS,
      onApply: (level, index) => this._applyEditorLevel(level, index),
      onPlaytest: (level) => this._playtestEditorLevel(level),
      onClose: () => this._closeLevelEditor(),
    });
    if (this.pendingToastPack) this._showToastPackOpening();
  }

  _buildUI() {
    const wrap = document.createElement('div');
    wrap.style.cssText = `
      position:absolute; inset:0; pointer-events:none; font-family:'Lonos',system-ui,sans-serif;
    `;
    this.container.style.position = 'relative';
    this.container.appendChild(wrap);
    this.uiWrap = wrap;

    // Top HUD bar: keep gameplay readouts here; secondary controls live in Settings.
    const hud = document.createElement('div');
    hud.style.cssText = `
      position:absolute; top:max(5%, 12px); left:3%; right:3%;
      display:flex; justify-content:space-between; align-items:center;
      pointer-events:none;
    `;
    wrap.appendChild(hud);

    this.levelLabel = document.createElement('div');
    this.levelLabel.style.cssText = `
      color:#ffe9c2; font-size:22px; letter-spacing:0.5px;
      text-shadow: 2px 2px 0 rgba(0,0,0,0.8);
    `;
    hud.appendChild(this.levelLabel);

    this.timerLabel = document.createElement('div');
    this.timerLabel.style.cssText = `
      position:absolute; left:50%; transform:translateX(-50%);
      color:#fff; font-size:32px; letter-spacing:1px;
      text-shadow: 2px 2px 0 rgba(0,0,0,0.8); pointer-events:none;
    `;
    hud.appendChild(this.timerLabel);

    this.settingsBtn = document.createElement('button');
    this.settingsBtn.type = 'button';
    this.settingsBtn.title = 'Settings';
    this.settingsBtn.setAttribute('aria-label', 'Settings');
    this.settingsBtn.style.cssText = `
      position:fixed; top:max(5%, 12px); right:3%; z-index:20;
      width:48px; height:48px; padding:0; border:0; border-radius:0;
      background:transparent; cursor:pointer; display:flex;
      align-items:center; justify-content:center;
      box-sizing:border-box; pointer-events:auto;
    `;
    const settingsIcon = document.createElement('img');
    settingsIcon.src = 'assets/ui/settings.png';
    settingsIcon.alt = '';
    settingsIcon.draggable = false;
    settingsIcon.style.cssText = 'width:100%; height:100%; object-fit:contain; image-rendering:auto;';
    this.settingsBtn.appendChild(settingsIcon);
    this.settingsBtn.onclick = () => this._toggleSettings();
    wrap.appendChild(this.settingsBtn);

    // Hint text
    this.hint = document.createElement('div');
    this.hint.style.cssText = `
      position:absolute; left:50%; transform:translateX(-50%); bottom:max(6%, 18px);
      color:#ffe9c2; font-size:20px; text-align:center;
      text-shadow: 2px 2px 0 rgba(0,0,0,0.8); max-width:80%;
    `;
    this.hint.textContent = 'Press anywhere, drag to aim, then release to flip!';
    wrap.appendChild(this.hint);

    // Win banner
    this.winBanner = document.createElement('div');
    this.winBanner.style.cssText = `
      position:absolute; top:50%; left:50%; transform:translate(-50%,-50%);
      box-sizing:border-box; width:min(460px, calc(100vw - 16px));
      height:min(414px, calc(100vh - 16px));
      color:#332014; padding:46px 47px 47px;
      text-align:center; display:none; pointer-events:auto; overflow:hidden;
      background:transparent;
      filter:drop-shadow(0 12px 24px rgba(0,0,0,0.4)); z-index:50;
    `;
    wrap.appendChild(this.winBanner);
    this._addNineSliceFrame(this.winBanner, 47);

    this.winTimeLabel = document.createElement('div');
    this.winTimeLabel.style.cssText = `font-size:42px; margin-bottom:15px; color:#332014; text-shadow: 1px 1px 0 #fff;`;
    this.winBanner.appendChild(this.winTimeLabel);

    const winBtnRow = document.createElement('div');
    winBtnRow.style.cssText = `display:flex; justify-content:space-between; gap:15px;`;
    this.winBanner.appendChild(winBtnRow);

    this.winRetryBtn = document.createElement('button');
    this.winRetryBtn.textContent = 'Retry';
    this.winRetryBtn.style.cssText = `
      flex:1; background:#c8843c; color:#fff; border:2px solid #ffcf7a; border-radius:12px;
      padding:12px 0; font-family:'Lonos',system-ui,sans-serif; font-size:20px; cursor:pointer;
      text-shadow:1px 1px 0 #000; margin-right:8px;
    `;
    this.winRetryBtn.onclick = () => this._loadLevel(this.levelIndex);
    winBtnRow.appendChild(this.winRetryBtn);

    this.winContinueBtn = document.createElement('button');
    this.winContinueBtn.textContent = 'Next';
    this.winContinueBtn.style.cssText = `
      flex:1; background:#c8843c; color:#fff; border:2px solid #ffcf7a; border-radius:12px;
      padding:12px 0; font-family:'Lonos',system-ui,sans-serif; font-size:20px; cursor:pointer;
      text-shadow:1px 1px 0 #000; margin-right:8px;
    `;
    this.winContinueBtn.onclick = () => {
       if (this.levelIndex + 1 < LEVELS.length) {
         this._loadLevel(this.levelIndex + 1);
       } else {
         this._showLevelSelect();
       }
    };
    winBtnRow.appendChild(this.winContinueBtn);

    this.winLeaderboardBtn = document.createElement('button');
    this.winLeaderboardBtn.innerHTML = 'Menu';
    this.winLeaderboardBtn.style.cssText = `
      flex:1; background:#5c3a21; color:#fff; border:2px solid #8e5b34; border-radius:12px;
      padding:12px 0; font-family:'Lonos',system-ui,sans-serif; font-size:20px; cursor:pointer;
      text-shadow:1px 1px 0 #000;
    `;
    this.winLeaderboardBtn.onclick = () => this._showLevelSelect();
    winBtnRow.appendChild(this.winLeaderboardBtn);

    // Level Select Menu
    this.levelMenuWrap = document.createElement('div');
    this.levelMenuWrap.style.cssText = `
      position:absolute; inset:0; 
      display:none; justify-content:center; align-items:center;
      pointer-events:auto; z-index:100;
      background: rgba(0,0,0,0.5);
    `;
    this.container.appendChild(this.levelMenuWrap);

    // Add a quick style block for custom scrollbars so they fit the UI
    const style = document.createElement('style');
    style.textContent = `
      .custom-scroll::-webkit-scrollbar { width: 12px; }
      .custom-scroll::-webkit-scrollbar-track { background: transparent; }
      .custom-scroll::-webkit-scrollbar-thumb { background-color: #c8843c; border-radius: 10px; border: 3px solid #fdf9f0; }
    `;
    document.head.appendChild(style);

    this.levelMenu = document.createElement('div');
    this.levelMenu.style.cssText = `
      position:relative; width:min(900px, calc(100vw - 16px)); height:min(680px, calc(100vh - 16px));
      box-sizing:border-box; padding:46px 47px 47px; overflow:hidden;
      background:transparent;
      display:flex; flex-direction:column;
      filter:drop-shadow(0 16px 32px rgba(0,0,0,0.5));
    `;
    this.levelMenuWrap.appendChild(this.levelMenu);
    this._addNineSliceFrame(this.levelMenu, 47);

    this.levelMenuScroll = document.createElement('div');
    this.levelMenuScroll.className = 'custom-scroll';
    this.levelMenuScroll.style.cssText = `
      flex: 1; width: 100%; overflow-y: auto; overflow-x: hidden;
      display: flex; flex-direction: column; align-items: center;
      padding: 10px 0 20px 0;
    `;
    this.levelMenu.appendChild(this.levelMenuScroll);

    const menuTitle = document.createElement('div');
    menuTitle.textContent = "Select Level";
    menuTitle.style.cssText = `
      font-size:42px; font-weight:900; color:#332014; text-shadow:2px 2px 0 #fff;
      margin-bottom:30px; letter-spacing:1px; flex-shrink:0;
    `;
    this.levelMenuScroll.appendChild(menuTitle);

    this.gridWrap = document.createElement('div');
    this.gridWrap.style.cssText = `
      display:grid; grid-template-columns:repeat(10, 1fr);
      gap:max(1vw, 8px); width:95%; justify-content:center;
      margin: 0 auto; flex-shrink:0; padding-bottom:40px;
    `;
    this.levelMenuScroll.appendChild(this.gridWrap);

    // Settings window
    this.settingsOverlay = document.createElement('div');
    this.settingsOverlay.style.cssText = `
      position:absolute; inset:0; display:none; align-items:center; justify-content:center;
      pointer-events:auto; z-index:80; background:rgba(0,0,0,0.52);
    `;
    wrap.appendChild(this.settingsOverlay);

    this.settingsPanel = document.createElement('div');
    this.settingsPanel.style.cssText = `
      position:relative; box-sizing:border-box; width:min(420px, calc(100vw - 28px));
      min-height:390px; padding:42px 42px 34px; color:#332014;
      filter:drop-shadow(0 14px 28px rgba(0,0,0,0.45));
    `;
    this.settingsOverlay.appendChild(this.settingsPanel);
    this._addNineSliceFrame(this.settingsPanel, 42);

    const settingsTitle = document.createElement('div');
    settingsTitle.textContent = 'Settings';
    settingsTitle.style.cssText = `
      font-size:36px; font-weight:900; text-align:center; margin-bottom:28px;
      color:#332014; text-shadow:2px 2px 0 #fff;
    `;
    this.settingsPanel.appendChild(settingsTitle);

    const volumeRow = document.createElement('div');
    volumeRow.style.cssText = 'margin-bottom:24px;';
    const volumeHeader = document.createElement('div');
    volumeHeader.style.cssText = 'display:flex; justify-content:space-between; align-items:center; font-size:21px; margin-bottom:10px;';
    volumeHeader.appendChild(document.createTextNode('Music volume'));
    this.musicVolumeLabel = document.createElement('span');
    this.musicVolumeLabel.style.cssText = 'font-size:18px; color:#8e5b34; font-weight:bold;';
    volumeHeader.appendChild(this.musicVolumeLabel);
    volumeRow.appendChild(volumeHeader);

    this.musicSlider = document.createElement('input');
    this.musicSlider.type = 'range';
    this.musicSlider.min = '0';
    this.musicSlider.max = '1';
    this.musicSlider.step = '0.01';
    this.musicSlider.value = this.musicVolume.toString();
    this.musicSlider.style.cssText = 'width:100%; accent-color:#c8843c; cursor:pointer;';
    this.musicSlider.oninput = () => this._setMusicVolume(this.musicSlider.value);
    volumeRow.appendChild(this.musicSlider);
    this.settingsPanel.appendChild(volumeRow);
    this.musicVolumeLabel.textContent = `${Math.round(this.musicVolume * 100)}%`;

    const settingsActions = document.createElement('div');
    settingsActions.style.cssText = `
      display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:18px;
    `;
    this.settingsMuteBtn = document.createElement('button');
    this.settingsMuteBtn.type = 'button';
    this.settingsMuteBtn.textContent = 'Ã°Å¸â€Å  Sound on';
    this.settingsMuteBtn.style.cssText = this._settingsActionStyle();
    this.settingsMuteBtn.onclick = () => this._toggleMute();
    settingsActions.appendChild(this.settingsMuteBtn);

    this.settingsRestartBtn = document.createElement('button');
    this.settingsRestartBtn.type = 'button';
    this.settingsRestartBtn.textContent = 'Restart';
    this.settingsRestartBtn.style.cssText = this._settingsActionStyle();
    this.settingsRestartBtn.onclick = () => {
      this._toggleSettings(false);
      this._loadLevel(this.levelIndex);
    };
    settingsActions.appendChild(this.settingsRestartBtn);

    this.settingsMenuBtn = document.createElement('button');
    this.settingsMenuBtn.type = 'button';
    this.settingsMenuBtn.textContent = 'Level select';
    this.settingsMenuBtn.style.cssText = `${this._settingsActionStyle()} grid-column:1 / -1;`;
    this.settingsMenuBtn.onclick = () => {
      this._toggleSettings(false);
      this._showLevelSelect();
    };
    settingsActions.appendChild(this.settingsMenuBtn);
    this.settingsPanel.appendChild(settingsActions);

    this.settingsCloseBtn = document.createElement('button');
    this.settingsCloseBtn.type = 'button';
    this.settingsCloseBtn.textContent = 'Close';
    this.settingsCloseBtn.style.cssText = `
      display:block; width:150px; margin:0 auto; padding:10px 18px;
      background:#5c3a21; color:#fff; border:2px solid #8e5b34; border-radius:12px;
      font-family:'Lonos',system-ui,sans-serif; font-size:19px; cursor:pointer;
      text-shadow:1px 1px 0 #000;
    `;
    this.settingsCloseBtn.onclick = () => this._toggleSettings(false);
    this.settingsPanel.appendChild(this.settingsCloseBtn);
    this.settingsOverlay.addEventListener('click', (event) => {
      if (event.target === this.settingsOverlay) this._toggleSettings(false);
    });

    // Keep the legacy builder consistent with saved level progression.
    this.maxUnlockedLevel = this.maxUnlockedLevel ?? 0;
  }

  _addNineSliceFrame(panel, slice) {
    const frame = document.createElement('div');
    frame.setAttribute('aria-hidden', 'true');
    panel.style.isolation = 'isolate';
    frame.style.cssText = `
      position:absolute; inset:0; z-index:-1; pointer-events:none; overflow:hidden;
    `;

    const overlap = 1;
    const positions = [0, slice - overlap, null];
    const sizes = [slice + overlap, null, slice + overlap];
    positions[2] = `calc(100% - ${slice + overlap}px)`;
    sizes[1] = `calc(100% - ${slice * 2}px + ${overlap * 2}px)`;

    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const tile = document.createElement('div');
        const left = col === 2 ? positions[2] : `${positions[col]}px`;
        const top = row === 2 ? positions[2] : `${positions[row]}px`;
        const width = col === 1 ? sizes[1] : `${sizes[col]}px`;
        const height = row === 1 ? sizes[1] : `${sizes[row]}px`;
        tile.style.cssText = `
          position:absolute; left:${left}; top:${top}; width:${width}; height:${height};
          background-image:url('assets/ui/uifaces.png'); background-repeat:no-repeat;
          background-size:300% 300%; background-position:${col * 50}% ${row * 50}%;
        `;
        frame.appendChild(tile);
      }
    }

    panel.insertBefore(frame, panel.firstChild);
  }

  _showMainMenu() {
    this.race?.onLeaveLevel();
    // Menu theme: keeps playing across menu screens, replaced by a level's track.
    this.audioManager.startLevelMusic('menu');
    this.state = 'MENU';
    this.canvas.style.display = 'none';
    this.levelSelectOpen = false;
    this.gameUI.hideLevelSelect();
    this.settingsOpen = false;
    this.gameUI.setSettingsOpen(false);
    const menuReady = this.gameUI.showMainMenu();
    return Promise.all([menuReady, this._getAssetsReadyPromise()]);
  }

  _getAssetsReadyPromise() {
    return this.assetsReady ? Promise.resolve() : this.assetsReadyPromise;
  }

  _startStoryMode() {
    this.gameMode = 'STORY';
    this._showLevelSelect();
    return true;
  }

  _startEndlessMode() {
    this.gameMode = 'ENDLESS';
    this._loadEndlessLevel();
    return true;
  }

  _startMultiplayer() {
    this.race.open();
    return true;
  }

  // Every load of the endless mode (start, retry, restart) is a new run on a
  // new course.
  _loadEndlessLevel() {
    return this._loadLevel(-1, 'ENDLESS');
  }

  // A run's level starts as the start shelf alone; _extendEndlessCourse adds
  // the course (endless.js, built from the run's seed) ahead of the toast.
  _newEndlessRun() {
    const seed = randomEndlessSeed();
    this.endless = { seed, course: new EndlessCourse(seed), reachedX: 0, meters: 0, prunedX: 0, over: false };
    this.endlessLevel = normalizeLevel(endlessStartLevel(), 'Endless');
  }

  get endlessOver() {
    return this.gameMode === 'ENDLESS' && Boolean(this.endless?.over);
  }

  _extendEndlessCourse() {
    const run = this.endless;
    const lvl = this.level;
    while (run.course.x < this.toast.x + ENDLESS_BUILD_AHEAD) {
      const parts = normalizeLevel(run.course.next(), 'Endless');
      for (const key of ENDLESS_PART_KEYS) lvl[key].push(...parts[key]);
    }
    const behind = this.toast.x - ENDLESS_KEEP_BEHIND;
    if (behind > run.prunedX + 600) {
      run.prunedX = behind;
      for (const key of ENDLESS_PART_KEYS) {
        lvl[key] = lvl[key].filter((object) => object.x + (object.w || 0) + (object.travel || 0) >= behind);
      }
    }
  }

  // The run's distance is the furthest point the toast has landed at, in
  // metres (endlessMeters). The course gets harder with it (endless.js).
  _updateEndless() {
    const run = this.endless;
    if (!run || run.over) return;
    this._extendEndlessCourse();
    const t = this.toast;
    if (this.launchIntroActive || t.burning || !(t.resting || t.settling || t.butterSliding)) return;
    if (t.x <= run.reachedX) return;
    run.reachedX = t.x;
    const meters = endlessMeters(t.x);
    if (meters === run.meters) return;
    run.meters = meters;
    this.gameUI.setLevel(`${meters} m`);
    if (meters >= SKY_CUTTER_AT) this.level.skyCutterEnabled = true;
  }

  // The toast is lost: the run is over. Shows the result with the distance,
  // keeps the best one, and posts a new best to the global board with the
  // run's seed and ghost, which the server checks against the course.
  _endEndlessRun() {
    const run = this.endless;
    run.over = true;
    this.ghostRecorder.sample(this.runElapsedMs, this.toast, true);
    this.timerRunning = false;
    this.finalTime = Math.floor(this.runElapsedMs) / 1000;
    this.gameUI.setTimer(formatTime(this.finalTime));
    this._cancelAim();
    this.toast.burning = false;
    this.toast.hidden = true;
    this.toast.trail = [];

    const distance = run.meters;
    const previousBest = this.endlessBest;
    const isNewBest = distance > previousBest;
    if (isNewBest) {
      this.endlessBest = distance;
      localStorage.setItem('toast_toss_endless_best', String(distance));
    }
    if (distance > 0) this._recordEndlessDistance(distance);
    const winData = {
      endless: true,
      distance,
      bestDistance: Math.max(distance, previousBest),
      isNewBest: isNewBest && previousBest > 0,
      finalTime: this.finalTime,
      rewards: [],
      get rewardText() { return this.rewards.join(' Ã‚Â· '); },
    };
    this.lastWinData = winData;

    // Only a distance that beats what this save already posted is sent.
    const posted = Number(localStorage.getItem('toast_toss_endless_posted')) || 0;
    this.onlineSubmission = this.onlineLeaderboard.enabled && distance > posted
      ? this.onlineLeaderboard.submitEndless({
        distance,
        seed: run.seed,
        ghostFrames: this.ghostRecorder.frames.slice(),
      }).then((result) => {
        localStorage.setItem('toast_toss_endless_posted', String(distance));
        const { amount, message } = claimRankReward('endless', result?.rank, result?.players);
        this._addLateWinReward(winData, amount, message);
      }).catch((error) => {
        this.onlineLeaderboardError = error;
        // A run that failed its check: say why it isn't on the board.
        if (error?.status === 422) this._addWinNote(winData, error.message);
      })
      : null;
    this.gameUI.showEndlessResult(winData);
  }

  // The device's own endless board (shown when the global one is unreachable).
  _loadEndlessBoard() {
    try {
      const parsed = JSON.parse(localStorage.getItem('toast_toss_endless_board') || '[]');
      return (Array.isArray(parsed) ? parsed : [])
        .map((entry) => ({ username: this._normalizeUsername(entry?.username || 'Guest'), distance: Math.floor(Number(entry?.distance)) }))
        .filter((entry) => entry.username && entry.distance > 0)
        .sort((a, b) => b.distance - a.distance || a.username.localeCompare(b.username));
    } catch {
      return [];
    }
  }

  _recordEndlessDistance(distance) {
    const entries = this._loadEndlessBoard();
    const current = entries.find((entry) => this._usernameKey(entry.username) === this._usernameKey(this.username));
    if (current) current.distance = Math.max(current.distance, distance);
    else entries.push({ username: this.username, distance });
    entries.sort((a, b) => b.distance - a.distance || a.username.localeCompare(b.username));
    localStorage.setItem('toast_toss_endless_board', JSON.stringify(entries.slice(0, 100)));
  }

  async _showEndlessLeaderboard() {
    let entries = null;
    let sourceLabel = 'Local Ã‚Â· This device';
    if (this.onlineLeaderboard.enabled) {
      try {
        await this.onlineSubmission;
        entries = await this.onlineLeaderboard.getEndlessLeaderboard();
        sourceLabel = 'Global';
      } catch (error) {
        this.onlineLeaderboardError = error;
      }
    }
    if (!entries) entries = this._loadEndlessBoard();
    if (!this.leaderboardOpen) return;
    this.gameUI.showLeaderboard({
      levelName: 'Endless',
      entries,
      playerDistance: this.lastWinData.distance,
      sourceLabel,
    });
  }

  _exitGame() {
    // Exported desktop builds can close their own window from this user gesture.
    // A normal browser tab may reject window.close(), in which case it simply
    // stays on the current menu rather than opening an exit screen.
    try {
      // The Android app's WebView ignores window.close().
      if (window.toastAndroid) window.toastAndroid.exit();
      else window.close();
    } catch {
      // Browser security can block closing a tab that was not script-opened.
    }
  }

  _showLevelSelect() {
    this.race?.onLeaveLevel();
    this.levelSelectOpen = true;
    this._hideShop();
    const superHard = this._isSuperHardStory();
    this.gameUI.showLevelSelect(this._storyUnlockLimit(), {
      cleared: (index) => (superHard ? this.superHardCleared : this.completedLevels).has(`level_${index}`),
      onBoard: (index) => this._showLevelBoard(index),
    });
  }

  // Highest playable level index. The dev --unlock-all flag plays every level
  // without touching the saved progress.
  _levelUnlockLimit() {
    return UNLOCK_ALL ? LEVELS.length - 1 : this.maxUnlockedLevel;
  }

  // Highest story level playable on the chosen difficulty: Super Hard keeps
  // its own progress (races and the rest still use the normal one).
  _storyUnlockLimit() {
    if (UNLOCK_ALL || TOASTMODS_ALL_LEVELS) return LEVELS.length - 1;
    return this._isSuperHardStory() ? this.superHardMaxLevel : this.maxUnlockedLevel;
  }

  _isSuperHardStory() {
    return this.superHardUnlocked && this.storyDifficulty === 'superHard';
  }

  // Called on every story clear on Super Hard: marks the level and opens the
  // next one in the Super Hard progress.
  _recordSuperHardClear(levelIndex) {
    const levelKey = `level_${levelIndex}`;
    if (!this.superHardCleared.has(levelKey)) {
      this.superHardCleared.add(levelKey);
      localStorage.setItem('toast_toss_super_hard_cleared', JSON.stringify([...this.superHardCleared]));
    }
    const next = Math.min(levelIndex + 1, LEVELS.length - 1);
    if (next > this.superHardMaxLevel) {
      this.superHardMaxLevel = next;
      localStorage.setItem('toast_toss_super_hard_level', String(next));
    }
  }

  _showShop() {
    this.settingsOpen = false;
    this.levelSelectOpen = false;
    this.gameUI.setSettingsOpen(false);
    this.gameUI.hideLevelSelect();
    this.gameUI.hasPendingPack = Boolean(this.pendingToastPack);
    this.gameUI.showShop(this.shopOwned, this.crumbs, '', this.selectedSkin, this.selectedTrail);
    return true;
  }

  _hideShop() {
    this.gameUI.hideShop?.();
  }

  _loadPendingToastPack() {
    try {
      const saved = JSON.parse(localStorage.getItem('toast_toss_pending_pack') || 'null');
      const rarityIds = PACK_RARITIES.map((rarity) => rarity.id);
      if (!saved || !rarityIds.includes(saved.targetRarity)) return null;
      const targetIndex = rarityIds.indexOf(saved.targetRarity);
      const currentIndex = rarityIds.indexOf(saved.currentRarity);
      return {
        targetRarity: saved.targetRarity,
        currentRarity: rarityIds[Math.max(0, Math.min(targetIndex, currentIndex))] || 'common',
        sameCount: Math.max(0, Math.min(2, Math.floor(Number(saved.sameCount) || 0))),
        // The pack's content, decided when it was bought (null = crumbs).
        // Packs saved before this existed have none yet: picked on opening.
        ...('itemId' in saved ? { itemId: typeof saved.itemId === 'string' ? saved.itemId : null } : {}),
      };
    } catch {
      return null;
    }
  }

  _saveToastPackProgress(progress) {
    if (!this.pendingToastPack || !progress) return;
    this.pendingToastPack = {
      ...this.pendingToastPack,
      currentRarity: progress.currentRarity,
      sameCount: Math.max(0, Math.min(2, Math.floor(Number(progress.sameCount) || 0))),
    };
    localStorage.setItem('toast_toss_pending_pack', JSON.stringify(this.pendingToastPack));
  }

  _buyToastPack() {
    if (this.pendingToastPack) {
      this._showToastPackOpening();
      return true;
    }
    if (this.crumbs < PACK_PRICE) {
      this.gameUI.showShop(this.shopOwned, this.crumbs, `A toast pack costs ${PACK_PRICE} crumbs.`, this.selectedSkin, this.selectedTrail);
      return false;
    }

    let roll = Math.random() * 100;
    let rarity = PACK_RARITIES[PACK_RARITIES.length - 1];
    for (const entry of PACK_RARITIES) {
      roll -= entry.chance;
      if (roll < 0) {
        rarity = entry;
        break;
      }
    }
    this.crumbs -= PACK_PRICE;
    localStorage.setItem('toast_toss_crumbs', String(this.crumbs));
    this.gameUI.setCurrency(this.crumbs);
    // The pack's whole content is settled here, before the opening starts;
    // the opening animation only plays up to this result.
    this.pendingToastPack = {
      targetRarity: rarity.id, currentRarity: 'common', sameCount: 0, itemId: this._pickPackItem(rarity.id),
    };
    localStorage.setItem('toast_toss_pending_pack', JSON.stringify(this.pendingToastPack));
    this.gameUI.hasPendingPack = true;
    this._showToastPackOpening();
    return true;
  }

  _showToastPackOpening() {
    if (!this.pendingToastPack || !this.gameUI) return;
    if (!('itemId' in this.pendingToastPack)) {
      this.pendingToastPack.itemId = this._pickPackItem(this.pendingToastPack.targetRarity);
      localStorage.setItem('toast_toss_pending_pack', JSON.stringify(this.pendingToastPack));
    }
    this.gameUI.hasPendingPack = true;
    this.gameUI.showPackOpening(this.pendingToastPack);
  }

  // A skin of this rarity the player doesn't own yet, or null (crumbs) once
  // they own every skin of it.
  _pickPackItem(rarityId) {
    const availableItems = SHOP_ITEMS.filter((item) => item.rarity === rarityId
      && (item.imageKey || item.category === 'trail')
      && item.id !== 'classicToast'
      && item.id !== 'defaultTrail'
      && !item.secret
      && !item.codeOnly
      && !this.shopOwned[item.id]);
    if (!availableItems.length) return null;
    return availableItems[Math.floor(Math.random() * availableItems.length)].id;
  }

  _revealToastPack(rarityId) {
    const pack = this.pendingToastPack;
    if (!pack || pack.targetRarity !== rarityId) return;
    const rarity = PACK_RARITIES.find((entry) => entry.id === rarityId);
    if (!rarity) return;

    // Hand out the content decided at purchase. Only if that skin got owned in
    // the meantime (a redeemed code) is another one of the same rarity picked.
    let reward;
    let item = SHOP_ITEMS.find((entry) => entry.id === pack.itemId);
    if (item && this.shopOwned[item.id]) {
      const otherId = this._pickPackItem(rarityId);
      item = SHOP_ITEMS.find((entry) => entry.id === otherId);
    }
    if (item && !this.shopOwned[item.id]) {
      this.shopOwned[item.id] = true;
      this._saveShopOwned();
      reward = { kind: 'skin', item, rarity: rarityId };
    } else {
      const amount = DUPLICATE_CRUMB_REWARDS[rarityId] || 50;
      this._addCrumbs(amount);
      reward = { kind: 'crumbs', amount, rarity: rarityId, duplicate: true };
    }

    this.pendingToastPack = null;
    localStorage.removeItem('toast_toss_pending_pack');
    this.gameUI.hasPendingPack = false;
    this.gameUI.showPackReward(reward);
    this._unlockAchievement('FIRST_PACK');
  }

  _equipCollectionItem(itemId) {
    const item = SHOP_ITEMS.find((entry) => entry.id === itemId);
    if (!item) return false;
    const isOwned = item.id === 'classicToast' || item.defaultTrail || item.id === TOASTMODS_PORTRAIT_ID || (item.id === TOASTMODS_CUSTOM_TOAST_ID && Boolean(localStorage.getItem(TOASTMODS_CUSTOM_TOAST_KEY))) || Boolean(this.shopOwned[item.id]);
    if (!isOwned) return false;

    if (item.category === 'trail') {
      this.selectedTrail = item.id;
      localStorage.setItem('toast_toss_selected_trail', this.selectedTrail);
    } else if (item.imageKey) {
      this.selectedSkin = item.id;
      localStorage.setItem('toast_toss_selected_skin', this.selectedSkin);
    } else {
      return false;
    }
    this.gameUI.showCollection(
      this.shopOwned,
      this.selectedSkin,
      this.selectedTrail,
      item.category === 'trail' ? 'trail' : 'toast',
      `${item.name} equipped!`,
    );
    return true;
  }

  _setCustomBackground(dataUrl) {
    if (typeof dataUrl !== 'string' || !/^data:image\/(png|jpeg);base64,/.test(dataUrl)) return false;
    try { localStorage.setItem(TOASTMODS_CUSTOM_BACKGROUND_KEY, dataUrl); }
    catch { return false; }
    const image = new Image();
    image.onload = () => { this.images.bg = image; this.bgCache = null; };
    image.onerror = () => { localStorage.removeItem(TOASTMODS_CUSTOM_BACKGROUND_KEY); };
    image.src = dataUrl;
    return true;
  }

  _resetCustomBackground() {
    localStorage.removeItem(TOASTMODS_CUSTOM_BACKGROUND_KEY);
    const image = new Image();
    image.onload = () => { this.images.bg = image; this.bgCache = null; };
    image.src = assetUrl('assets/backgroundkitchen.png');
    return true;
  }
  _setCustomToastSkin(dataUrl, announce = true) {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) return false;
    try { localStorage.setItem(TOASTMODS_CUSTOM_TOAST_KEY, dataUrl); }
    catch { return false; }
    toastmodsCustomToast.preview = dataUrl;
    this.shopOwned[TOASTMODS_CUSTOM_TOAST_ID] = true;
    this._saveShopOwned();
    const image = new Image();
    image.onload = () => this.gameUI?.refreshCollectionView();
    image.src = dataUrl;
    this.images.toastmodsCustom = image;
    this.selectedSkin = TOASTMODS_CUSTOM_TOAST_ID;
    localStorage.setItem('toast_toss_selected_skin', this.selectedSkin);
    if (announce) this.gameUI?.showCollection(this.shopOwned, this.selectedSkin, this.selectedTrail, 'toast', 'Eigener Toast hochgeladen und ausgewÃ¤hlt.');
    return true;
  }
  // Skins from redeemed codes. Only ids this build has (with their art) are
  // granted; the rest wait until a later update, when the next sync grants them.
  _grantCodeSkins(ids) {
    const granted = [];
    for (const id of ids) {
      const item = SHOP_ITEMS.find((entry) => entry.id === id
        && entry.id !== 'classicToast'
        && (entry.imageKey || entry.category === 'trail')
        && !entry.defaultTrail);
      if (!item || this.shopOwned[item.id]) continue;
      this.shopOwned[item.id] = true;
      granted.push(item);
    }
    if (granted.length) this._saveShopOwned();
    return granted;
  }

  // The collection's code field. Resolves to the notice to show; rejects with
  // the server's message (invalid, expired, used up, not logged in).
  async _redeemCode(code) {
    const { grants, again } = await redeemCode(code);
    const granted = this._grantCodeSkins(grants);
    if (granted.length) return `Unlocked: ${granted.map((item) => item.name).join(', ')}!`;
    if (grants.some((id) => SHOP_ITEMS.some((item) => item.id === id))) return 'You already own everything from this code.';
    return again
      ? 'Code accepted.'
      : 'Code accepted! Its skin arrives with the next game update.';
  }

  // Restores skins from codes redeemed earlier (new install, other PC, or a skin
  // that shipped after the code was used). Quiet: offline or logged out does nothing.
  async _syncCodeSkins() {
    if (this._codeSyncPending || !canUseOnline()) return;
    this._codeSyncPending = true;
    try {
      const granted = this._grantCodeSkins(await fetchRedeemedSkins());
      if (granted.length) this.gameUI.refreshCollectionView();
    } catch {
      // Offline or an older server: keep what is already owned.
    } finally {
      this._codeSyncPending = false;
    }
  }

  _showLevelEditor() {
    if (!IS_DEV) return;
    this.settingsOpen = false;
    this.levelSelectOpen = false;
    this.leaderboardOpen = false;
    this.gameUI.setSettingsOpen(false);
    this.gameUI.hideLevelSelect();
    this.gameUI.hideLeaderboard();
    this.gameUI.hideWin();
    this._hideShop();
    this.audioManager.stopLevelMusic();
    this.state = 'EDITOR';
    this.canvas.style.display = 'none';
    this.levelEditor.open(this.levelIndex >= 0 ? this.levelIndex : 0);
  }

  _returnToLevelEditor() {
    this.won = false;
    this.gameUI.hideWin();
    this.state = 'EDITOR';
    this.canvas.style.display = 'none';
    this.levelEditor.show();
  }

  _closeLevelEditor() {
    this.levelEditor.hide();
    this.state = 'MENU';
    this.canvas.style.display = 'none';
    this._showMainMenu();
  }

  _applyEditorLevel(level, index) {
    if (!Number.isInteger(index) || index < 0 || index >= LEVELS.length) return;
    LEVELS[index] = level;
    if (this.levelIndex === index && this.state === 'PLAY' && this.gameMode !== 'EDITOR') {
      this.level = level;
    }
  }

  _playtestEditorLevel(level) {
    this.editorLevel = level;
    this._loadLevel(-1, 'EDITOR');
  }

  // Player-made levels (community-levels.js). Like editor playtests they never
  // touch story progress or its leaderboard. context: { label, onWin(time,
  // addLateReward(amount, message), ghostFrames, addNote(message)) Ã¢â€ â€™ result
  // text, onExit(), getLeaderboard()?, showBoardAfterWin()?, board? } Ã¢â‚¬â€ onExit runs from the win screen's Back button;
  // getLeaderboard (published levels only) shows the win screen's Leaderboard
  // button; showBoardAfterWin returning true opens that board after a clear;
  // board ('c<level id>') lets a leaderboard ghost run on it.
  _playCustomLevel(level, context) {
    this.editorLevel = level;
    this.customContext = context;
    this._loadLevel(-1, 'CUSTOM');
  }

  _exitCustomLevel() {
    const context = this.customContext;
    this.audioManager.startLevelMusic('menu');
    this.won = false;
    this.gameUI.hideWin();
    this.state = 'MENU';
    this.canvas.style.display = 'none';
    if (context?.onExit) context.onExit();
    else this._showMainMenu();
  }

  _closeLevelSelect() {
    this.levelSelectOpen = false;
    this.gameUI.hideLevelSelect();
    // Nothing is behind the level select outside gameplay, so return to the
    // main menu instead of leaving an empty screen.
    if (this.state !== 'PLAY') this._showMainMenu();
  }

  _settingsActionStyle() {
    return `
      min-height:44px; padding:8px 10px; background:#c8843c; color:#fff;
      border:2px solid #ffcf7a; border-radius:10px;
      font-family:'Lonos',system-ui,sans-serif; font-size:16px; cursor:pointer;
      text-shadow:1px 1px 0 #000;
    `;
  }

  _toggleMute() {
    this.muted = this.audioManager.toggleMute();
    this.gameUI.setMuted(this.muted);
  }

  _setMusicVolume(value) {
    this.musicVolume = this.audioManager.setMusicVolume(value);
    this.muted = this.audioManager.muted;
    this.gameUI.setMusicVolume(this.musicVolume);
    this.gameUI.setMuted(this.muted);
  }

  _setSfxVolume(value) {
    this.sfxVolume = this.audioManager.setSfxVolume(value);
    this.muted = this.audioManager.muted;
    this.gameUI.setSfxVolume(this.sfxVolume);
    this.gameUI.setMuted(this.muted);
  }

  _updateSettings(changes) {
    Object.assign(this.settings, changes);
    saveSettings(this.settings);
    this.gameUI.setGraphicsSettings(this.settings);
    if ('resolution' in changes) this._applyWindowResolution();
    this._resize();
  }

  // Electron only: a windowed game takes the chosen resolution as its window
  // size. Fullscreen and the browser just scale the picture (see _resize).
  _applyWindowResolution() {
    const resolution = this.settings.resolution;
    if (resolution) window.toastHost?.setWindowSize?.(resolution.w, resolution.h);
  }

  // The aim preview is shown everywhere except story levels on Super Hard.
  get aimAssistEnabled() {
    return !(this.gameMode === 'STORY' && this.storyDifficulty === 'superHard');
  }

  _chooseStoryDifficulty() {
    this.gameUI.showDifficultyPicker({
      superHardUnlocked: this.superHardUnlocked,
      onPick: (difficulty) => {
        this.storyDifficulty = difficulty === 'superHard' && this.superHardUnlocked ? 'superHard' : 'hard';
        localStorage.setItem('toast_toss_story_difficulty', this.storyDifficulty);
        this._startStoryMode();
      },
    });
    return true;
  }

  _unlockSuperHard(announce = true) {
    if (this.superHardUnlocked) return;
    this.superHardUnlocked = true;
    localStorage.setItem('toast_toss_super_hard_unlocked', 'true');
    if (announce) {
      this.gameUI.showAchievement({ title: 'Super Hard unlocked!', name: 'Super Hard', description: 'Story Mode without aim preview', crumbs: 0 });
    }
  }

  _toggleSettings(force) {
    this.settingsOpen = typeof force === 'boolean' ? force : !this.settingsOpen;
    this.gameUI.setSettingsOpen(this.settingsOpen);
    if (!this.settingsOpen) this._restoreScreenBehindSettings();
  }

  // Closing Settings must never leave an empty window: if nothing is showing
  // behind it, bring back the main menu (in menus) or the HUD (in a level).
  _restoreScreenBehindSettings() {
    const ui = this.gameUI;
    if (this.state === 'PLAY') {
      if (this.won) return;
      this.canvas.style.display = 'block';
      ui.uiWrap.style.display = 'block';
      ui._setHudVisible(true);
      return;
    }
    if (this.state === 'MENU' && !ui.hasVisibleScreen()) this._showMainMenu();
  }

  async _toggleFullscreen() {
    const fullscreenElement = document.fullscreenElement || document.webkitFullscreenElement;
    try {
      if (fullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
        return;
      }

      const requestFullscreen = this.container.requestFullscreen || this.container.webkitRequestFullscreen;
      if (typeof requestFullscreen !== 'function') return;
      await requestFullscreen.call(this.container);
    } catch {
      this.gameUI.setFullscreen(false);
    }
  }

  _unlockAudio() {
    if (this.audioUnlocked) return;
    this.audioUnlocked = true;
    this.audioManager.unlock();
  }

  _playSfx(audio) {
    this.audioManager.playSfx(audio);
  }

  _loadLevel(idx, mode = this.gameMode) {
    const requestedIndex = Number.isInteger(idx) ? idx : 0;
    const isEndless = mode === 'ENDLESS';
    const isCustom = mode === 'CUSTOM';
    // Custom levels play like editor playtests: this.editorLevel, no index.
    const isEditor = mode === 'EDITOR' || isCustom;
    // Race levels are agreed between both players in the lobby.
    const isRace = mode === 'RACE';
    // A race on a community level (race-mode.js) loads this.raceLevel, no index.
    const isRaceCustom = isRace && requestedIndex === -1 && Boolean(this.raceLevel);
    if (!isEditor && !isRaceCustom && !isEndless && (requestedIndex < 0 || requestedIndex >= LEVELS.length
      || (!isRace && requestedIndex > this._storyUnlockLimit()))) {
      this._showLevelSelect();
      return;
    }
    if (isEditor && !this.editorLevel) return;
    if (isEndless) this._newEndlessRun();

    this.state = 'PLAY';
    this.gameMode = isEndless ? 'ENDLESS' : isCustom ? 'CUSTOM' : isEditor ? 'EDITOR' : isRace ? 'RACE' : 'STORY';
    // Story: main theme, boss theme on the boss levels (every 20th); the
    // endless mode plays the main theme too.
    // Community levels and races (the Multiplayer menu): multiplayer theme.
    if (this.gameMode === 'STORY' || this.gameMode === 'ENDLESS') {
      this.audioManager.startLevelMusic(BOSS_LEVEL_INDEXES.has(requestedIndex) ? 'boss' : 'main');
    } else if (this.gameMode === 'CUSTOM' || this.gameMode === 'RACE') {
      this.audioManager.startLevelMusic('multiplayer');
    } else this.audioManager.stopLevelMusic();
    this.gameUI.setWinMode(this.gameMode, Boolean(isCustom && this.customContext?.getLeaderboard));
    this._hideShop();
    this.levelSelectOpen = false;
    this.gameUI.hideLevelSelect();
    this.leaderboardOpen = false;
    this.gameUI.hideLeaderboard();
    this.gameUI.showPlay();
    this.canvas.style.display = 'block';

    this.levelIndex = isEditor || isRaceCustom || isEndless ? -1 : requestedIndex;
    // Any load (restart, level select) ends a ghost replay being watched.
    this.ghostWatch = null;
    // A leaderboard ghost belongs to its level; retries keep it.
    if (this.leaderGhost && this.leaderGhost.board !== this._currentBoard()) this.leaderGhost = null;
    const lvl = isEditor ? this.editorLevel : isRaceCustom ? this.raceLevel : isEndless ? this.endlessLevel : LEVELS[this.levelIndex];
    this._ensureBreadcutterEncounter(lvl);
    // Level 20 is the Brioche Baron boss room, Level 40 the Baguette Bandit's,
    // Level 60 the Graubrot Golem's, Level 80 the Sauerteig Schamane's,
    // Level 100 the Pumpernickel Panzer's.
    const BossClass = isEditor || isEndless || isRace ? null
      : this.levelIndex === 19 ? BriocheBaron
        : this.levelIndex === 39 ? BaguetteBandit
          : this.levelIndex === 59 ? GraubrotGolem
            : this.levelIndex === 79 ? SauerteigSchamane
              : this.levelIndex === 99 ? PumpernickelPanzer
                : null;
    this.boss = BossClass ? new BossClass({ x: 1440, w: 960, floorY: 540, triggerX: 1470 }) : null;
    this.level = lvl;
    this.tutorialStep = !isEditor && !isRace && this.levelIndex === 0 && lvl.tutorials ? 1 : 0;
    this.gameUI.hideTutorialNotes?.();
    // Reset hazard and moving-obstacle clocks so every level attempt starts
    // at the same deterministic phase.
    this.stoveCycleStartTime = this.simTime;
    this._resetStoveAudioStates();
    this.moverClock = 0;
    // Reset any fragile plates so retries/replays start with unbroken plates
    if (lvl.plates) {
      for (const p of lvl.plates) {
        p.state = 'IDLE';
        p.timer = 0;
        p.broken = false;
      }
    }
    this.flips = 0;
    this.floorToppingSpots = [];
    this.toast = {
      x: lvl.start.x,
      y: lvl.start.y,
      vx: 0,
      vy: 0,
      angle: 0,
      faceUp: true,
      faceTrackingAngle: 0,
      angVel: 0,
      resting: true,
      onGround: true,
      settling: false,
      settleTarget: 0,
      settleGroundY: null,
      settleGroundSolid: null,
      settleDelay: 0,
      butterSliding: false,
      burning: false,
      deathType: null,
      deathAngle: 0,
      deathDuration: 0,
      deathKnife: null,
      deathCutX: null,
      trail: [],
      crumbEmitAccumulator: 0,
      impactCrumbBurstEmitted: false,
      floorToppingSpotEmitted: false,
      landingSoundPlayed: false,
    };
    if (isEndless) this._extendEndlessCourse();
    this.launchIntroActive = true;
    this.toasterWaitTime = 0;
    this.moldRestStart = null;
    this.launchAimProgress = 0;
    this.launchAimDirection = 1;
    this.launchAimAngle = -Math.PI / 2;
    this.launchLandingPoint = null;
    this.launcherRecoil = null;
    this._placeStartLauncher(lvl);
    this._resetDrawers();
    this._resetForks();
    this._resetButtons();
    this._resetBreadcutters();
    this._resetSkyCutter();
    this._updateBreadcutterHUD();
    this._updateLauncherPose(0);
    this.gameUI.hideWin();
    this.gameUI.setHint(this.tutorialStep ? '' : this._fireHint(), !this.tutorialStep);
    this.gameUI.setLevel(this.gameMode === 'ENDLESS'
      ? '0 m'
      : this.gameMode === 'CUSTOM'
        ? this.customContext?.label || lvl.name
      : this.gameMode === 'EDITOR'
        ? `Editor Ã‚Â· ${lvl.name}`
        : this.gameMode === 'RACE'
          ? `Race Ã‚Â· ${lvl.name}`
          : `Level ${this.levelIndex + 1}: ${lvl.name}`);
    this.gameUI.setTimer(formatTime(0));
    this._updateBreadcutterHUD();
    this.levelStartTime = null;
    this.timerRunning = false;
    this.pull = null;
    this.won = false;
    this.race?.onAttemptReset();
    return this._getAssetsReadyPromise();
  }

  _bindInput() {
    const toGame = (dx, dy) => {
      const rect = this.canvas.getBoundingClientRect();
      // The canvas may be shown larger or smaller than it renders (fixed
      // resolution), so map screen pixels back to render pixels first.
      return {
        x: dx * (this.viewW / (rect.width || 1)) / this.gameScale,
        y: dy * (this.viewH / (rect.height || 1)) / this.gameScale,
      };
    };
    const getPosition = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      const point = event.touches ? event.touches[0] : event;
      return toGame(point.clientX - rect.left, point.clientY - rect.top);
    };
    // Last known cursor position, so a keyboard aim key starts where the mouse is.
    this.pointerPos = { x: 0, y: 0 };
    const isMouse = (event) => event.pointerType === 'mouse';
    const isLocked = () => document.pointerLockElement === this.canvas;
    // Pointer lock hides the system cursor, so while it is on a copy of the
    // game cursor (index.html) is drawn where the real one would be.
    this.lockCursor = document.createElement('img');
    this.lockCursor.src = getActiveCursor().src;
    this.lockCursor.alt = '';
    this.lockCursor.draggable = false;
    this.lockCursor.style.cssText = 'position:fixed; left:0; top:0; display:none; pointer-events:none; z-index:2147483647;';
    keepInFullscreenLayer(this.lockCursor);
    // Podium cursors (podium-cursors.js): the equipped one, or the one it
    // dropped to when someone beat the player's time.
    onCursorChange((cursor, { downgradedFrom }) => {
      this.lockCursor.src = cursor.src;
      if (downgradedFrom) this.gameUI.noteCursorDowngrade(downgradedFrom, cursor);
      this._checkCursorAchievement();
    });
    applyCursor();
    this.lastClient = { x: 0, y: 0 };
    const placeLockCursor = () => {
      this.lockCursor.style.transform = `translate(${this.lastClient.x - CURSOR_HOTSPOT.x}px, ${this.lastClient.y - CURSOR_HOTSPOT.y}px)`;
    };
    let lockStart = null;
    document.addEventListener('pointerlockchange', () => {
      if (isLocked()) {
        lockStart = { ...this.lastClient };
        placeLockCursor();
        this.lockCursor.style.display = 'block';
      } else {
        // The real cursor comes back where the lock began (the recenter).
        if (lockStart) this.lastClient = lockStart;
        lockStart = null;
        this.lockCursor.style.display = 'none';
      }
    });

    // Mouse buttons and keys go through the Aim / Cancel aim bindings
    // (Settings Ã¢â€ â€™ Gameplay); touch and pens always aim with the finger.
    this.inputController = new InputController(this.canvas, {
      getPosition,
      onDown: (event, position) => {
        if (event.isTrusted) this.controllerActive = false;
        this._unlockAudio();
        if (!isLocked()) {
          this.pointerPos = position;
          this.lastClient = { x: event.clientX, y: event.clientY };
        }
        if (!isMouse(event)) this._beginAim(position, 'touch');
        else if (event.isTrusted) this._bindingDown(mouseBinding(event.button));
      },
      onMove: (event, position) => {
        // Pressing or letting go of a second mouse button while one is held
        // arrives as a pointermove with that button set, not as down/up.
        if (isMouse(event) && event.isTrusted && event.button >= 0) {
          const bit = [1, 4, 2, 8, 16][event.button] ?? 0;
          if (event.buttons & bit) this._bindingDown(mouseBinding(event.button));
          else this._bindingUp(mouseBinding(event.button));
        }
        if (isLocked()) {
          // Pointer lock (recenter option): the cursor stays put, so aim
          // from the raw mouse movement instead of its position.
          if (this.pull?.source && this.pull.source !== 'touch') {
            const delta = toGame(event.movementX || 0, event.movementY || 0);
            this.pull.current = { x: this.pull.current.x + delta.x, y: this.pull.current.y + delta.y };
          }
          this.lastClient = {
            x: Math.max(0, Math.min(window.innerWidth, this.lastClient.x + (event.movementX || 0))),
            y: Math.max(0, Math.min(window.innerHeight, this.lastClient.y + (event.movementY || 0))),
          };
          placeLockCursor();
          return;
        }
        this.pointerPos = position;
        this.lastClient = { x: event.clientX, y: event.clientY };
        if (this.pull && !this.pull.fromController) this.pull.current = position;
      },
      onUp: (event) => {
        if (!this.pull || this.pull.fromController) return;
        if (event.type === 'pointerleave') {
          // Leaving the picture lets go, except while the cursor is locked.
          if (!isLocked()) this._releaseFlip();
          return;
        }
        if (this.pull.source === 'touch' && !isMouse(event)) this._releaseFlip();
      },
    });

    // Right mouse button and the side buttons can be bound, so keep the
    // browser's context menu, middle-click scrolling and back/forward away.
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    // (InputController cancels pointerdown, which also stops mousedown and
    // middle-click scrolling, so mouse buttons are read from pointer events.)
    // On window, so a button let go outside the picture still counts.
    window.addEventListener('pointerup', (event) => {
      if (!event.isTrusted || !isMouse(event)) return;
      if (event.button === 3 || event.button === 4) event.preventDefault();
      this._bindingUp(mouseBinding(event.button));
    });
    window.addEventListener('keydown', (event) => {
      if (event.repeat || !event.isTrusted || this.state !== 'PLAY') return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      const binding = keyBinding(event.code);
      if (binding !== this.settings.aimBinding && binding !== this.settings.cancelBinding) return;
      if (this.settingsOpen || this.levelSelectOpen) return;
      event.preventDefault();
      this._unlockAudio();
      this._bindingDown(binding);
    });
    window.addEventListener('keyup', (event) => {
      if (!event.isTrusted) return;
      this._bindingUp(keyBinding(event.code));
    });
  }

  _bindingDown(binding) {
    if (binding === this.settings.cancelBinding && this.pull && !this.pull.fromController) {
      this._cancelAim();
      return;
    }
    if (binding === this.settings.aimBinding) this._beginAim(this.pointerPos, binding);
  }

  _bindingUp(binding) {
    if (this.pull?.source === binding) this._releaseFlip();
  }

  // source: 'touch' or the binding that started it (released by the same one).
  _beginAim(position, source) {
    if (this.leaderboardOpen || this.won || this.inMenu || this.endlessOver) return;
    if (this.ghostWatch) {
      this._endGhostWatch();
      return;
    }
    if (this.launchIntroActive) {
      this._fireStartToaster();
      return;
    }
    if (!this.toast || this.toast.burning) return;
    // Aiming can begin anywhere while the toast is flying. The anchor is
    // the exact cursor/thumb position captured at press time, so the player
    // can charge the next flip before the current one lands.
    // Butter slides keep moving while the player aims.
    if (this.tutorialStep === 2) this.tutorialStep = 3;
    this.pull = {
      source,
      anchor: { x: position.x, y: position.y },
      current: { x: position.x, y: position.y },
    };
    // Recenter option: lock the cursor while aiming. It reappears where the
    // aim began, so the next flip starts from the same spot without moving back.
    if (source !== 'touch' && this.settings.recenterMouse && this.canvas.requestPointerLock) {
      try {
        const request = this.canvas.requestPointerLock({ unadjustedMovement: true });
        request?.catch?.(() => this.canvas.requestPointerLock()?.catch?.(() => {}));
      } catch { /* aiming still works without the lock */ }
    }
  }

  _cancelAim() {
    this.pull = null;
    this._releaseAimLock();
  }

  _releaseAimLock() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  _fireHint() {
    return this.controllerActive ? 'Press A / Ã¢Å“â€¢ to fire the toaster!' : 'Tap to fire the toaster!';
  }

  _canLaunchFlip() {
    const toast = this.toast;
    return Boolean(toast && !toast.burning && !this.endlessOver && (toast.resting || toast.settling || toast.butterSliding));
  }

  // Controller aim (gamepad.js): the stick vector (length = tilt, 0..1) points
  // where the toast should go. It drives the same pull as the mouse, drawn from
  // the toast, so aiming, the preview and the power meter all work the same.
  _setControllerAim(x, y) {
    const tilt = Math.hypot(x, y);
    if (!tilt || this.ghostWatch || this.launchIntroActive || !this.toast || this.toast.burning || this.endlessOver) {
      if (this.pull?.fromController) this.pull = null;
      return;
    }
    if (this.pull && !this.pull.fromController) return;
    if (!this.pull && this.tutorialStep === 2) this.tutorialStep = 3;
    const anchor = { x: this.toast.x - this.camX, y: this.toast.y };
    const length = Math.max(MIN_CONTROLLER_PULL, tilt * MAX_PULL) / tilt;
    this.pull = {
      fromController: true,
      anchor,
      // The stick pulls back like the mouse drag: the toast flies the other way.
      current: { x: anchor.x + x * length, y: anchor.y + y * length },
    };
  }

  _fireStartToaster() {
    if (!this.launchIntroActive) return;
    this._updateLauncherPose(0);
    const angle = this.launchAimAngle;
    const muzzle = this._getLauncherMuzzle();
    this.toast.impactCrumbBurstEmitted = false;
    this.toast.floorToppingSpotEmitted = false;
    this.toast.landingSoundPlayed = false;
    this.toast.x = muzzle.x;
    this.toast.y = muzzle.y;
    this.toast.vx = Math.cos(angle) * START_LAUNCH_SPEED;
    this.toast.vy = Math.sin(angle) * START_LAUNCH_SPEED;
    this.toast.angle = angle;
    this.toast.angVel = (Math.random() < 0.5 ? -1 : 1) * 8;
    this.toast.resting = false;
    this.toast.onGround = false;
    this.toast.settling = false;
    this.toast.settleGroundSolid = null;
    this.toast.butterSliding = false;
    this.launchIntroActive = false;
    this.launchLandingPoint = null;
    // Recoil: the toaster is kicked opposite to the toast, then falls away.
    this.launcherRecoil = {
      x: this.launcherCenter.x,
      y: this.launcherCenter.y,
      vx: -Math.cos(angle) * START_LAUNCH_SPEED * START_LAUNCHER_RECOIL,
      vy: -Math.sin(angle) * START_LAUNCH_SPEED * START_LAUNCHER_RECOIL,
      rot: angle + Math.PI / 2,
      angVel: -this.toast.angVel * 0.5,
    };
    this.flips = 1;
    this.gameUI.setHint('Press anywhere, drag to aim, then release to flip!', false);
    this.levelStartTime = this.simTime;
    this.levelStartStep = this.simSteps;
    this.timerRunning = true;
    this.ghostRecorder.reset({ thin: this.gameMode === 'ENDLESS' });
    this._playSfx(this.sfxToasterOut);
  }

  _releaseFlip() {
    if (!this.pull || !this.toast || this.toast.burning) return;
    const pull = this.pull;
    this._releaseAimLock();
    const dx = pull.anchor.x - pull.current.x;
    const dy = pull.anchor.y - pull.current.y;
    const dist = Math.hypot(dx, dy);
    const wasTutorialPull = this.tutorialStep === 3;
    const canLaunchNow = this._canLaunchFlip();
    this.pull = null;
    if (wasTutorialPull) this.tutorialStep = 4;
    // Releasing before touchdown cancels the charge instead of creating an
    // unintended mid-air double launch. Release during settling launches on
    // that same landing frame.
    if (!canLaunchNow || dist < 14) return;
    const pullClamped = clamp(dist, 0, MAX_PULL);
    const power = lerp(MIN_POWER, MAX_POWER, pullClamped / MAX_PULL);
    const nx = dx / dist;
    const ny = dy / dist;
    // A release during the landing settle window should become a real launch
    // immediately, rather than being overwritten by the settle animation.
    this.toast.settling = false;
    this.toast.settleGroundY = null;
    this.toast.settleGroundSolid = null;
    this.toast.settleDelay = 0;
    this.toast.vx = nx * power;
    this.toast.vy = ny * power;
    this.toast.impactCrumbBurstEmitted = false;
    this.toast.floorToppingSpotEmitted = false;
    this.toast.landingSoundPlayed = false;
    this.toast.honeyIgnore = null;
    this.toast.resting = false;
    this.toast.onGround = false;
    this.toast.butterSliding = false;
    
    // Scale down the rotation speed for a cleaner, more readable flip
    this.toast.angVel = (power / MAX_POWER) * 6 * (nx >= 0 ? 1 : -1) + (nx >= 0 ? 3.5 : -3.5);
    // Harder flips sound a little higher.
    this.audioManager.playSound('flip', { rate: lerp(0.9, 1.12, pullClamped / MAX_PULL) });

    if (this.flips === 0 && !this.timerRunning) {
      this.levelStartTime = this.simTime;
      this.levelStartStep = this.simSteps;
      this.timerRunning = true;
      this.ghostRecorder.reset({ thin: this.gameMode === 'ENDLESS' });
    }
    
    this.flips++;
    if (this.gameMode !== 'EDITOR') {
      this._unlockAchievement('FIRST_FLIP');
    }
    this.gameUI.setHint('', false);
  }

  // Secret: leaving the toast in the start toaster for a full minute burns it,
  // which unlocks the Burnt Toast skin, the Burnt Crumbs trail and the hidden
  // Steam achievement. Players who burned it before the trail existed get the
  // trail the next time they wait it out.
  _updateToasterWait(dt) {
    if (this.gameMode === 'EDITOR' || this.gameMode === 'RACE') return;
    this.toasterWaitTime = (this.toasterWaitTime || 0) + Math.max(0, dt);
    if (this.toasterWaitTime < BURNT_TOAST_WAIT_SECONDS) return;
    this._unlockAchievement('BURNT_TOAST');
    if (this.shopOwned.burntToast && this.shopOwned.burntTrail) return;
    const hadSkin = Boolean(this.shopOwned.burntToast);
    this.shopOwned.burntToast = true;
    this.shopOwned.burntTrail = true;
    this._saveShopOwned();
    this.audioManager.playBurnSfx();
    this.gameUI.setHint(hadSkin
      ? 'Secret unlocked: Burnt Crumbs trail! Equip it in your collection.'
      : 'Secret unlocked: Burnt Toast + Burnt Crumbs trail! Equip them in your collection.', true);
  }

  // Secret: leaving the toast lying still in a level for ten minutes molds it,
  // which unlocks the Mold Toast skin and the hidden TOAST_SIMULATOR
  // achievement. Counted on the wall clock from the moment the toast came to
  // rest, so it keeps going while menus are open or the window is in the
  // background. Any movement, flip, death or new level starts it over; moving
  // the cursor or aiming does not.
  _moldRestCounts() {
    const t = this.toast;
    return Boolean(this.state === 'PLAY' && this.gameMode !== 'EDITOR' && this.gameMode !== 'RACE'
      && !this.launchIntroActive && !this.won && !this.ghostWatch && !this.endless?.over
      && t && t.resting && !t.burning && !t.hidden);
  }

  _updateMoldWait() {
    if (!this._moldRestCounts()) {
      this.moldRestStart = null;
      return;
    }
    this.moldRestStart ??= Date.now();
    this._checkMoldUnlock();
  }

  _moldRestSeconds() {
    return this.moldRestStart == null ? 0 : (Date.now() - this.moldRestStart) / 1000;
  }

  // 0 Ã¢â€ â€™ 1 over the last MOLD_FADE_SECONDS of the wait: how much of the Mold
  // Toast sprite is drawn over the toast (_drawToast).
  _moldBlend() {
    if (!this._moldRestCounts()) return 0;
    return clamp((this._moldRestSeconds() - (MOLD_TOAST_WAIT_SECONDS - MOLD_FADE_SECONDS)) / MOLD_FADE_SECONDS, 0, 1);
  }

  _checkMoldUnlock() {
    if (this.moldRestStart == null || !this._moldRestCounts()) return;
    if (this._moldRestSeconds() < MOLD_TOAST_WAIT_SECONDS) return;
    this._unlockAchievement('TOAST_SIMULATOR');
    if (this.shopOwned.moldToast) return;
    this.shopOwned.moldToast = true;
    this._saveShopOwned();
    this.gameUI.setHint('Secret unlocked: Mold Toast! Equip it in your collection.', true);
  }

  _updateLauncherPose(dt) {
    if (!this.launchIntroActive) return;
    this.launchAimProgress += dt * this.launchAimDirection * 0.82;
    if (this.launchAimProgress >= 1) {
      this.launchAimProgress = 1;
      this.launchAimDirection = -1;
    } else if (this.launchAimProgress <= 0) {
      this.launchAimProgress = 0;
      this.launchAimDirection = 1;
    }
    this.launchAimAngle = -Math.PI / 2 + this.launchAimProgress * START_LAUNCH_ARC;
    const muzzle = this._getLauncherMuzzle();
    this.toast.x = muzzle.x;
    this.toast.y = muzzle.y;
    this.toast.vx = 0;
    this.toast.vy = 0;
    this.toast.angle = this.launchAimAngle;
  }

  // The start toaster floats in the middle of the opening view of a 16:9
  // screen. It is only over start.x when that view can center there, so
  // player-made levels keep the start far enough from the left edge
  // (COMMUNITY_LIMITS.minStartX). The real screen's width only moves the
  // camera, never the toaster: a narrower or wider screen used to shift it,
  // which moved the first landing.
  _placeStartLauncher(lvl) {
    const half = START_REFERENCE_VIEW_W / 2;
    const goalCenter = lvl.goal.x + lvl.goal.w / 2;
    const x = clamp(lvl.start.x, half, Math.max(half, goalCenter));
    this.launcherCenter = { x, y: this.logicalH / 2 };
    const maxCamX = Math.max(0, goalCenter - this.logicalW / 2);
    this.camX = clamp(x - this.logicalW * 0.5, 0, maxCamX);
  }

  _getLauncherMuzzle() {
    const distance = 51;
    return {
      x: this.launcherCenter.x + Math.cos(this.launchAimAngle) * distance,
      y: this.launcherCenter.y + Math.sin(this.launchAimAngle) * distance,
    };
  }

  _getAABBAt(x, y, angle) {
    const cos = Math.abs(Math.cos(angle));
    const sin = Math.abs(Math.sin(angle));
    // Calculate bounding box size based on rotation.
    const w = cos * TOAST_HITBOX_W + sin * TOAST_HITBOX_H;
    const h = cos * TOAST_HITBOX_H + sin * TOAST_HITBOX_W;
    return {
      x: x - w / 2,
      y: y - h / 2,
      w,
      h,
    };
  }

  _getToastAABB() {
    return this._getAABBAt(this.toast.x, this.toast.y, this.toast.angle);
  }

  _getFloorToppingTexture(color) {
    if (!color) return null;
    const cached = this.floorToppingTextures.get(color);
    if (cached) return cached;

    const alphaImage = this.images.floorTrailAlpha;
    if (!alphaImage?.complete || !alphaImage.naturalWidth) return null;

    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = alphaImage.naturalWidth;
    maskCanvas.height = alphaImage.naturalHeight;
    const maskCtx = maskCanvas.getContext('2d');
    maskCtx.drawImage(alphaImage, 0, 0);

    // Crop away the mask's transparent top and bottom padding before tinting.
    // This keeps the stain's natural, wide contact shape instead of squashing
    // the full square source into a short rectangle.
    const pixels = maskCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height).data;
    let minX = maskCanvas.width;
    let minY = maskCanvas.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < maskCanvas.height; y++) {
      for (let x = 0; x < maskCanvas.width; x++) {
        if (pixels[(y * maskCanvas.width + x) * 4 + 3] > 8) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    }
    if (maxX < 0) return null;

    const padding = 3;
    const cropX = Math.max(0, minX - padding);
    const cropY = Math.max(0, minY - padding);
    const cropRight = Math.min(maskCanvas.width, maxX + padding + 1);
    const cropBottom = Math.min(maskCanvas.height, maxY + padding + 1);
    const texture = document.createElement('canvas');
    texture.width = cropRight - cropX;
    texture.height = cropBottom - cropY;
    const textureCtx = texture.getContext('2d');
    textureCtx.drawImage(
      maskCanvas,
      cropX, cropY, texture.width, texture.height,
      0, 0, texture.width, texture.height,
    );
    textureCtx.globalCompositeOperation = 'source-in';
    textureCtx.fillStyle = color;
    textureCtx.fillRect(0, 0, texture.width, texture.height);
    this.floorToppingTextures.set(color, texture);
    return texture;
  }

  _emitFloorToppingSpot(hit, solid) {
    const t = this.toast;
    if (!t || t.floorToppingSpotEmitted || hit?.ny >= 0) return;
    if (!t.resting || !t.onGround || Math.abs(Math.sin(t.angle)) > 0.03) return;

    syncToastFace(t);
    const skin = this._getSelectedToastSkin();
    if (skin?.noTrail) {
      t.floorToppingSpotEmitted = true;
      return;
    }
    const color = skin?.floorSpotColor;
    // The topping face is the tracked face that is visible when faceUp is true.
    // A floor imprint is made only when that face is turned downward.
    if (!color || t.faceUp) return;

    const spotScale = 0.92 + Math.random() * 0.16;
    const desiredSpotWidth = FLOOR_TOPPING_SPOT_WIDTH * spotScale;
    // Keep the topping comfortably in from the surface edge. The larger inset
    // gives edge landings a little visual breathing room, while the width
    // calculation still adapts cleanly to narrow platforms.
    const surfacePadding = Math.min(8, Math.max(3, (solid.w - 4) / 2));
    const spotWidth = Math.min(
      desiredSpotWidth,
      Math.max(4, solid.w - surfacePadding * 2),
    );
    const texture = this._getFloorToppingTexture(color);
    const spotHeight = spotWidth * (texture?.height / texture?.width || FLOOR_TOPPING_SPOT_ASPECT);
    const minX = solid.x + surfacePadding + spotWidth / 2;
    const maxX = solid.x + solid.w - surfacePadding - spotWidth / 2;
    // A topping mark is only valid while the toast's center of mass is over
    // the surface. This prevents an edge imprint during the same frame it
    // starts falling away.
    if (t.x < solid.x || t.x > solid.x + solid.w) return;
    t.floorToppingSpotEmitted = true;
    const spotX = clamp(t.x, minX, maxX);
    // Keep the owning surface on every mark so static and moving geometry can
    // both clip the mark cleanly at their visible edges.
    this.floorToppingSpots.push({
      x: spotX,
      y: solid.y + 10,
      width: spotWidth,
      height: spotHeight,
      color,
      centerColor: skin.floorSpotCenterColor || null,
      rotation: (Math.random() - 0.5) * 0.12,
      surface: solid,
    });
    while (this.floorToppingSpots.length > FLOOR_TOPPING_SPOT_MAX) {
      this.floorToppingSpots.shift();
    }
  }

  _pruneFloorToppingSpots() {
    for (let i = this.floorToppingSpots.length - 1; i >= 0; i--) {
      const spot = this.floorToppingSpots[i];
      const halfWidth = spot.width / 2;
      const halfHeight = spot.height / 2;
      const screenX = spot.x - this.camX;
      const plateHasStartedDisappearing = spot.surface?.isPlate
        && (spot.surface.broken || spot.surface.state === 'HIDDEN');
      const offscreen = screenX < -halfWidth
        || screenX > this.logicalW + halfWidth
        || spot.y < -halfHeight
        || spot.y > this.logicalH + halfHeight;
      if (offscreen || plateHasStartedDisappearing) this.floorToppingSpots.splice(i, 1);
    }
  }

  _drawFloorToppingSpots(ctx) {
    if (!this.floorToppingSpots.length) return;

    for (const spot of this.floorToppingSpots) {
      const texture = this._getFloorToppingTexture(spot.color);
      if (!texture) continue;
      ctx.save();
      ctx.globalAlpha = 1;
      if (spot.surface) {
        // The topping is painted over the platform, but never beyond the
        // collision surface's horizontal bounds at an edge landing.
        ctx.beginPath();
        ctx.rect(
          spot.surface.x - this.camX,
          spot.surface.y,
          spot.surface.w,
          spot.surface.h,
        );
        ctx.clip();
      }
      ctx.translate(spot.x - this.camX, spot.y);
      ctx.rotate(spot.rotation);
      ctx.drawImage(texture, -spot.width / 2, -spot.height / 2, spot.width, spot.height);
      // Two-topping skins (e.g. jam & honey) get the same stain shape again,
      // scaled down, in the second topping's color at the center.
      const centerTexture = spot.centerColor && this._getFloorToppingTexture(spot.centerColor);
      if (centerTexture) {
        const w = spot.width * FLOOR_TOPPING_CENTER_SCALE;
        const h = spot.height * FLOOR_TOPPING_CENTER_SCALE;
        ctx.drawImage(centerTexture, -w / 2, -h / 2, w, h);
      }
      ctx.restore();
    }
  }

  _emitImpactCrumbs(hit, solid) {
    const t = this.toast;
    if (!t || t.impactCrumbBurstEmitted) return;

    t.impactCrumbBurstEmitted = true;
    if (this._getSelectedToastSkin()?.noTrail) return;
    if (this._isGasTrail()) {
      // Gas trails don't scatter debris on landing; they puff out a small
      // cloud that rises from the toast instead.
      for (let i = 0; i < 6; i++) t.trail.push(this._makeGasParticle(t, 24, 40));
      return;
    }
    if (this._isConfettiTrail()) {
      // Confetti pops up out of the landing like a party popper.
      for (let i = 0; i < 28; i++) {
        const p = this._makeConfettiParticle(t, 20);
        p.vx = (Math.random() - 0.5) * 260;
        p.vy = -140 - Math.random() * 220;
        t.trail.push(p);
      }
      return;
    }
    const toastAABB = this._getToastAABB();
    const normalX = hit?.nx ?? 0;
    const normalY = hit?.ny ?? -1;
    const tangentX = -normalY;
    const tangentY = normalX;
    const support = Math.abs(normalX) * toastAABB.w / 2 + Math.abs(normalY) * toastAABB.h / 2;
    const contactX = t.x - normalX * support;
    const contactY = t.y - normalY * support;
    const incomingSpeed = Math.max(0, -(t.vx * normalX + t.vy * normalY));
    const normalKick = 72 + Math.min(170, incomingSpeed * 0.28);
    const tangentMomentum = t.vx * tangentX + t.vy * tangentY;
    const spread = Math.min(30, Math.max(12, (solid?.w || 60) * 0.16));

    for (let i = 0; i < IMPACT_CRUMB_BURST; i++) {
      // Most crumbs leave through the impact face, with a narrow tangent
      // spread. This reads as debris being squeezed out of the landing,
      // rather than a uniformly random particle explosion.
      const tangentOffset = (Math.random() - 0.5) * spread;
      const outwardOffset = 2 + Math.random() * 5;
      const tangentKick = (Math.random() - 0.5) * (95 + incomingSpeed * 0.12);
      const kick = normalKick * (0.65 + Math.random() * 0.75);
      const size = 1.5 + Math.random() * 2.5;
      t.trail.push({
        x: contactX + tangentX * tangentOffset + normalX * outwardOffset,
        y: contactY + tangentY * tangentOffset + normalY * outwardOffset,
        vx: normalX * kick + tangentX * (tangentMomentum * 0.12 + tangentKick),
        vy: normalY * kick + tangentY * (tangentMomentum * 0.12 + tangentKick),
        angle: Math.random() * Math.PI * 2,
        angVel: (Math.random() - 0.5) * 22,
        life: 0.85 + Math.random() * 0.6,
        size,
        physics: true,
        color: this._getTrailParticleColor(t),
      });
    }
  }

  _updateImpactCrumb(p, dt) {
    const previousX = p.x;
    const previousY = p.y;
    p.vy += CRUMB_GRAVITY * dt;
    p.vx *= Math.pow(CRUMB_AIR_DRAG, dt * 60);
    p.vy *= Math.pow(CRUMB_AIR_DRAG, dt * 60);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.angVel * dt;

    const solids = [
      ...(this.level?.platforms || []),
      ...(this.level?.stoves || []),
      ...(this.level?.plates || []).filter((plate) => !plate.broken),
      ...(this.level?.butters || []),
      ...(this.level?.wardrobes || []),
      ...this._closedBarriers(),
      ...(this.level?.drawers || []),
      ...this._bossSolids(),
    ];
    const halfSize = p.size / 2;
    for (const platform of solids) {
      const crossedTop = previousY + halfSize <= platform.y && p.y + halfSize >= platform.y;
      const overSurface = p.x + halfSize > platform.x && p.x - halfSize < platform.x + platform.w;
      if (!crossedTop || !overSurface || p.vy <= 0) continue;
      p.y = platform.y - halfSize;
      p.vy = -p.vy * CRUMB_BOUNCE;
      p.vx *= 0.62;
      p.angVel *= 0.72;
      p.bounces = (p.bounces || 0) + 1;
      if (Math.abs(p.vy) < 32 || p.bounces >= 2) {
        p.vy = 0;
        p.vx *= 0.72;
      }
      break;
    }
  }

  _getSynchronizedMotion(cycleDuration, travel) {
    if (!Number.isFinite(travel) || travel <= 0) return 0;
    const normalizedTime = (((this.moverClock % cycleDuration) + cycleDuration) % cycleDuration) / cycleDuration;
    const triangle = normalizedTime < 0.5
      ? normalizedTime * 2
      : 2 - normalizedTime * 2;
    return triangle * travel;
  }

  _resetDrawers() {
    for (const drawer of this.level?.drawers || []) {
      drawer.motion = 0;
      drawer.direction = 1;
      drawer.pause = 0;
      drawer.x = drawer.baseX ?? drawer.trackX - drawer.w / 2;
      drawer.y = drawer.baseY ?? drawer.trackY - drawer.h / 2;
    }
  }

  _updateDrawers() {
    for (const drawer of this.level?.drawers || []) {
      const previousX = drawer.x;
      const previousY = drawer.y;
      drawer.motion = this._getSynchronizedMotion(DRAWER_CYCLE_DURATION, drawer.travel);
      const signedMotion = drawer.motion * (drawer.travelDirection === -1 ? -1 : 1);
      const baseX = drawer.baseX ?? drawer.trackX - drawer.w / 2;
      const baseY = drawer.baseY ?? drawer.trackY - drawer.h / 2;

      if (drawer.axis === 'H') {
        drawer.x = baseX + signedMotion;
        drawer.y = baseY;
      } else {
        drawer.x = baseX;
        drawer.y = baseY + signedMotion;
      }

      const deltaX = drawer.x - previousX;
      const deltaY = drawer.y - previousY;
      if (deltaX || deltaY) {
        const t = this.toast;
        if (t && t.settleGroundSolid === drawer && (t.resting || t.settling || t.butterSliding)) {
          t.x += deltaX;
          t.y += deltaY;
          // Keep the settling reference attached to the moving drawer. The
          // settle pass runs later in the frame and otherwise writes the toast
          // back to the drawer's old Y position.
          if (t.settling) t.settleGroundY += deltaY;
        }

        // Topping marks are world objects, so carry them by the same drawer
        // delta instead of leaving them behind at their original coordinates.
        for (const spot of this.floorToppingSpots) {
          if (spot.surface === drawer) {
            spot.x += deltaX;
            spot.y += deltaY;
          }
        }
      }
    }
  }

  _resetForks() {
    for (const fork of this.level?.forks || []) {
      fork.motion = 0;
      fork.direction = 1;
      fork.pause = 0;
      fork.x = fork.baseX ?? fork.x;
      fork.y = fork.baseY ?? (fork.bottomY - fork.h / 2);
    }
  }

  // Buttons and barriers start every attempt unpressed and closed.
  _resetButtons() {
    for (const button of this.level?.buttons || []) {
      button.pressed = false;
      button.slide = 0;
      button.gone = false;
    }
    for (const barrier of this.level?.barriers || []) {
      barrier.open = false;
      barrier.fade = 0;
    }
  }

  // Platforms a boss makes mid-fight (the Graubrot Golem's stone pillars).
  _bossSolids() {
    return this.boss?.getSolids?.() || [];
  }

  // The barriers that still block the way.
  _closedBarriers() {
    return (this.level?.barriers || []).filter((barrier) => !barrier.open);
  }

  // A button goes down when the toast touches it and stays down until the
  // respawn. A barrier disappears once every button of its group is down.
  _pressButtons() {
    const buttons = this.level?.buttons;
    if (!buttons?.length) return;
    const toastAABB = this._getToastAABB();
    let pressed = false;
    for (const button of buttons) {
      if (button.pressed || !this._rectRectCollision(toastAABB, buttonRect(button))) continue;
      button.pressed = true;
      pressed = true;
    }
    if (!pressed) return;
    if (!this.audioManager.playSound('button')) this.audioManager.playStoveSwitchSfx();
    let opened = false;
    for (const barrier of this._closedBarriers()) {
      if (buttons.some((button) => button.group === barrier.group && !button.pressed)) continue;
      if (!opened) this.audioManager.playSound('barrier');
      opened = true;
      barrier.open = true;
      barrier.fade = 1;
      // A button mounted on the barrier itself goes with it.
      for (const button of buttons) {
        const wallX = button.side === 'left' ? button.x - barrier.w : button.x + button.w;
        if (wallX === barrier.x && button.y >= barrier.y && button.y < barrier.y + barrier.h) button.gone = true;
      }
    }
  }

  _updateForks() {
    for (const fork of this.level?.forks || []) {
      fork.motion = this._getSynchronizedMotion(FORK_CYCLE_DURATION, fork.travel);
      const signedMotion = fork.motion * (fork.travelDirection === -1 ? -1 : 1);
      const baseX = fork.baseX ?? fork.x;
      const baseY = fork.baseY ?? (fork.bottomY - fork.h / 2);
      if (fork.axis === 'H') {
        fork.x = baseX + signedMotion;
        fork.y = baseY;
      } else {
        fork.x = baseX;
        fork.y = baseY + signedMotion;
      }
    }
  }

  _ensureBreadcutterEncounter(level) {
    if (!level || this.gameMode === 'EDITOR' || this.gameMode === 'CUSTOM') return;

    // Boss gates (Levels 20 and 40). Editor drafts are normalized without the
    // boss gate fields, so always restore the gate saws and boss-controlled room.
    if (BOSS_FIGHT_INDEXES.has(this.levelIndex) && this.gameMode === 'STORY') {
      const gateSaw = (x, y) => ({ x, y, w: 56, h: 56, rotation: 0, startRotation: 0, spinSpeed: 7, isBreadcutter: true });
      level.bossGateSaws = [
        gateSaw(1382, 422), gateSaw(1382, 482),
        gateSaw(2402, 422), gateSaw(2402, 482),
      ];
      level.breadcutters = level.bossGateSaws;
      level.breadcutterRoom = {
        x: 1380, y: 420, w: 1080, h: 160,
        triggerX: 1470,
        active: false,
        bossGateRoom: true,
        sawWaves: false,
      };
      return;
    }

    // Saw-wave rooms (every 10th level between bosses, and the boss arenas
    // whose boss isn't built yet): see SAW_WAVE_ROOMS in story-order.js.
    const encounter = SAW_WAVE_ROOMS[this.levelIndex];
    if (!encounter) return;

    const startRotation = encounter.startRotation ?? 0;
    level.breadcutters = [
      { x: 1380, y: 420, w: 56, h: 56, rotation: startRotation, startRotation, spinSpeed: 7, isBreadcutter: true },
      { x: 1380, y: 480, w: 56, h: 56, rotation: startRotation, startRotation, spinSpeed: 7, isBreadcutter: true },
      { x: encounter.endingX, y: 420, w: 56, h: 56, rotation: startRotation, startRotation, spinSpeed: 7, isBreadcutter: true },
      { x: encounter.endingX, y: 480, w: 56, h: 56, rotation: startRotation, startRotation, spinSpeed: 7, isBreadcutter: true },
    ];
    level.breadcutterRoom = {
      ...(level.breadcutterRoom || {}),
      x: 1380,
      y: 420,
      w: encounter.roomWidth,
      h: 160,
      // The toast must be just beyond the opening pair before the saw waves start.
      triggerX: 1470,
      duration: 30,
      challengeText: encounter.sawWaves === false ? 'SURVIVE 30 SECONDS' : 'SURVIVE THE SAW WAVES',
      sawWaves: encounter.sawWaves !== false,
      storyRoom: true,
      laneOffset: encounter.laneOffset,
      sawWaveExtraLanes: encounter.sawWaveExtraLanes || 0,
      // Per-room pacing and footing (story-order.js SAW_WAVE_ROOMS).
      warningDuration: encounter.warningDuration || SAW_WAVE_WARNING_DURATION,
      recoveryDuration: encounter.recoveryDuration || SAW_WAVE_RECOVERY_DURATION,
      dropSpeedScale: encounter.dropSpeedScale || 1,
      gapOnFooting: Boolean(encounter.gapOnFooting),
    };
  }

  _resetBreadcutters() {
    this.boss?.reset();
    this.audioManager.stopAllSawWaveSfx();
    const room = this.level?.breadcutterRoom;
    if (room) {
      room.active = false;
      room.remaining = Math.max(1, Number(room.duration) || BREADCUTTER_ROOM_DEFAULT_DURATION);
      room.wasInRoom = false;
      room.wasPastTrigger = false;
      room.saws = [];
      room.sawWaveAudio = null;
      room.wavePhase = 'warning';
      room.waveTimer = room.warningDuration || SAW_WAVE_WARNING_DURATION;
      room.waveNumber = 0;
      room.safeLaneIndex = this._getSawWaveSafeLane(room, 0);
    }
    for (const cutter of this.level?.breadcutters || []) {
      cutter.rotation = Number.isFinite(cutter.startRotation) ? cutter.startRotation : 0;
      cutter.w = Number.isFinite(cutter.w) ? cutter.w : BREADCUTTER_DEFAULT_SIZE;
      cutter.h = Number.isFinite(cutter.h) ? cutter.h : BREADCUTTER_DEFAULT_SIZE;
      cutter.spinSpeed = Number.isFinite(cutter.spinSpeed)
        ? cutter.spinSpeed
        : BREADCUTTER_DEFAULT_SPIN_SPEED;
    }
  }

  _resetSkyCutter() {
    const corner = SKY_CUTTER_SIZE / 2 + 8;
    this.skyCutter = {
      phase: 'wait',
      timer: 1.5,
      warningElapsed: 0,
      sweepProgress: 0,
      direction: 1,
      visible: true,
      x: corner,
      y: corner + SKY_CUTTER_REST_DROP,
      rotation: 0,
      w: SKY_CUTTER_SIZE,
      h: SKY_CUTTER_SIZE,
      curve: null,
    };
  }

  _getSawWaveLaneCount(room) {
    const roomWidth = Number(room?.w) || SAW_WAVE_GRID_SIZE * 9;
    const extraLanes = Math.max(0, Math.floor(Number(room?.sawWaveExtraLanes) || 0));
    return Math.max(3, Math.floor(roomWidth / SAW_WAVE_GRID_SIZE) + extraLanes);
  }

  _getSawWaveSafeLane(room, waveNumber) {
    const laneCount = this._getSawWaveLaneCount(room);
    const firstGap = 1;
    const lastGap = Math.max(firstGap, laneCount - 1 - SAW_WAVE_GAP_LANES);
    const configuredStart = clamp(Math.floor(Number(room?.laneOffset) || firstGap), firstGap, lastGap);
    const waveCount = Math.max(0, Math.floor(Number(waveNumber) || 0));
    if (Array.isArray(room?.safeLanePattern) && room.safeLanePattern.length) {
      const patternLane = Number(room.safeLanePattern[waveCount % room.safeLanePattern.length]);
      if (Number.isFinite(patternLane)) return clamp(Math.floor(patternLane), firstGap, lastGap);
    }
    let safeLane = configuredStart;
    let direction = 1;

    // Move the corridor by four grid cells per wave. At either room edge, turn
    // around without squeezing the spacing between adjacent safe zones.
    for (let wave = 0; wave < waveCount; wave += 1) {
      let nextLane = safeLane + direction * SAW_WAVE_SAFE_ZONE_STEP;
      if (nextLane < firstGap || nextLane > lastGap) {
        direction *= -1;
        nextLane = safeLane + direction * SAW_WAVE_SAFE_ZONE_STEP;
      }
      safeLane = clamp(nextLane, firstGap, lastGap);
    }
    return safeLane;
  }

  _getSawWaveLandingLane(room) {
    const toast = this.toast;
    if (!room || !toast || toast.burning) return null;

    const laneCount = this._getSawWaveLaneCount(room);
    const waveOriginX = room.x;
    const getInteriorLane = (x) => {
      const lane = Math.floor((x - waveOriginX) / SAW_WAVE_GRID_SIZE);
      return lane >= 1 && lane < laneCount - 1 ? lane : null;
    };

    // When the toast has already landed, its current lane is the next landing
    // target. Keeping that lane under the saw pattern makes the player move
    // instead of letting a stationary toast become safe by default.
    if (toast.resting || toast.settling || toast.butterSliding) return getInteriorLane(toast.x);

    const roomBottom = room.y + room.h;
    const landingSurfaces = [
      ...(this.level?.platforms || []),
      ...(this.level?.stoves || []),
      ...(this.level?.plates || []).filter((plate) => !plate.broken),
      ...(this.level?.butters || []),
      ...(this.level?.drawers || []),
      ...(this.level?.wardrobes || []).filter((wall) => wall.isHoney),
    ].filter((surface) => surface.y >= room.y - TOAST_HITBOX_H
      && surface.y <= roomBottom
      && surface.x < room.x + room.w
      && surface.x + surface.w > room.x);
    if (!landingSurfaces.length) return null;

    // Follow the toast's current arc to its next supported landing. This keeps
    // the upcoming gap from shifting away from a destination already in flight.
    const s = { x: toast.x, y: toast.y, vx: toast.vx, vy: toast.vy, angle: toast.angle, angVel: toast.angVel };
    for (let frame = 0; frame < 180; frame += 1) {
      const previousAABB = this._getAABBAt(s.x, s.y, s.angle);
      stepBallistic(s);
      const { x, y, vy, angle } = s;
      if (vy <= 0) continue;

      const currentAABB = this._getAABBAt(x, y, angle);
      const crossedSurface = landingSurfaces.find((surface) => {
        const overlapsSurface = x >= surface.x && x <= surface.x + surface.w;
        return overlapsSurface
          && previousAABB.y + previousAABB.h <= surface.y
          && currentAABB.y + currentAABB.h >= surface.y;
      });
      if (crossedSurface) return getInteriorLane(x);
      if (y > roomBottom + TOAST_DISPLAY_SIZE) break;
    }

    // If the projected arc leaves the room without crossing a tracked surface,
    // keep the toast's current interior lane exposed rather than making it the
    // safe corridor by falling back to an unconstrained wave.
    return getInteriorLane(toast.x);
  }

  // Lanes whose middle has a static top to stand on (shelves, honey posts).
  _getSawWaveFootingLanes(room) {
    const lanes = new Set();
    const laneCount = this._getSawWaveLaneCount(room);
    const surfaces = [
      ...(this.level?.platforms || []),
      ...(this.level?.wardrobes || []).filter((wall) => wall.isHoney),
    ];
    for (let lane = 1; lane < laneCount - 1; lane += 1) {
      const centre = room.x + SAW_WAVE_GRID_SIZE * (lane + 0.5);
      if (surfaces.some((s) => s.x <= centre - 20 && s.x + s.w >= centre + 20 && s.y > 0 && s.y <= room.y + room.h)) {
        lanes.add(lane);
      }
    }
    return lanes;
  }

  _getSawWaveSafeLaneForToast(room, waveNumber) {
    const preferredLane = this._getSawWaveSafeLane(room, waveNumber);
    const plannedLane = this._getSawWaveLandingLane(room);
    const laneCount = this._getSawWaveLaneCount(room);
    const firstGap = 1;
    const lastGap = Math.max(firstGap, laneCount - 1 - SAW_WAVE_GAP_LANES);
    const unavailablePlateLanes = new Set();
    const waveOriginX = room.x;

    // A fragile plate is available to the gap only once its respawn animation
    // has fully settled. Never open a corridor over a plate being broken,
    // hidden, or faded back in.
    for (const plate of this.level?.plates || []) {
      if (!plate.broken && plate.state === 'IDLE') continue;
      const left = Math.max(plate.x, room.x);
      const right = Math.min(plate.x + plate.w, room.x + room.w);
      if (right <= left) continue;
      const firstPlateLane = Math.floor((left - waveOriginX) / SAW_WAVE_GRID_SIZE);
      const lastPlateLane = Math.ceil((right - waveOriginX) / SAW_WAVE_GRID_SIZE) - 1;
      for (let lane = firstPlateLane; lane <= lastPlateLane; lane += 1) {
        if (lane >= firstGap && lane <= lastGap + SAW_WAVE_GAP_LANES - 1) {
          unavailablePlateLanes.add(lane);
        }
      }
    }

    // Rooms without a floor (Level 70's honey posts): the gap is only ever
    // centred on a lane with something to stand on, so every corridor has a
    // spot the toast can stay on through the drop.
    const footingLanes = room.gapOnFooting ? this._getSawWaveFootingLanes(room) : null;
    const candidates = [];
    for (let start = firstGap; start <= lastGap; start += 1) {
      const end = start + SAW_WAVE_GAP_LANES;
      if (footingLanes && !footingLanes.has(start + Math.floor(SAW_WAVE_GAP_LANES / 2))) continue;
      const overlapsLanding = plannedLane !== null && plannedLane >= start && plannedLane < end;
      const overlapsRespawningPlate = [...unavailablePlateLanes]
        .some((lane) => lane >= start && lane < end);
      if (!overlapsLanding && !overlapsRespawningPlate) candidates.push(start);
    }

    // Candidate gaps can use any room lanes; the normal wave pattern is only a
    // preference. The toast's predicted lane stays covered by saws, and lanes
    // over unavailable plates are removed from the safe-gap choices.
    candidates.sort((a, b) => Math.abs(a - preferredLane) - Math.abs(b - preferredLane));
    return candidates[0] ?? null;
  }

  _updateBreadcutterHUD() {
    if (this.boss) {
      const hud = this.boss.getHud();
      this.gameUI?.setBossHealth(null);
      const key = `${hud.text}|${hud.sub}`;
      if (key !== this.boss.hudKey) {
        this.boss.hudKey = key;
        this.gameUI?.setChallenge(hud.text, hud.sub);
      }
      return;
    }
    this.gameUI?.setBossHealth?.(null);
    const room = this.level?.breadcutterRoom;
    if (!room?.sawWaves && !room?.storyRoom) {
      this.gameUI?.setChallenge('', '');
      return;
    }

    const remaining = Math.max(0, Number(room.remaining) || 0);
    const challengeText = remaining <= 0
      ? 'ROOM CLEAR Ã¢â‚¬â€ REACH THE TOASTER'
      : !room.active || !room.sawWaves
        ? (room.challengeText || `SURVIVE ${Math.ceil(Number(room.duration) || BREADCUTTER_ROOM_DEFAULT_DURATION)} SECONDS`)
        : room.wavePhase === 'warning'
          ? 'MOVE TO THE OPEN GAP'
          : room.wavePhase === 'fall'
            ? 'SAWS DROPPING Ã¢â‚¬â€ HOLD THE OPEN GAP'
            : 'NEXT WAVE SOON';
    this.gameUI?.setChallenge(challengeText, remaining.toFixed(2));
  }

  _isToastInBreadcutterRoom() {
    const room = this.level?.breadcutterRoom;
    const toast = this.toast;
    if (!room || !toast) return false;
    return toast.x >= room.x && toast.x <= room.x + room.w
      && toast.y >= room.y && toast.y <= room.y + room.h;
  }

  _getBreadcutterRoomTriggerX() {
    const room = this.level?.breadcutterRoom;
    if (!room) return null;
    if (Number.isFinite(room.triggerX)) return room.triggerX;
    const firstCutter = (this.level?.breadcutters || [])
      .slice()
      .sort((a, b) => a.x - b.x)[0];
    return firstCutter?.x ?? room.x;
  }

  _checkBreadcutterRoomEntry() {
    const room = this.level?.breadcutterRoom;
    const toast = this.toast;
    if (!room || !toast || room.bossGateRoom) return;

    const triggerX = this._getBreadcutterRoomTriggerX();
    const pastTrigger = Number.isFinite(triggerX) && toast.x >= triggerX;
    // Trigger on the actual left-to-right crossing of the first saw's X,
    // rather than requiring the toast to land inside the room rectangle. This
    // also catches a high-power launch that clears the room in one frame.
    if (pastTrigger && !room.wasPastTrigger && !room.active) {
      room.active = true;
      room.remaining = Math.max(1, Number(room.duration) || BREADCUTTER_ROOM_DEFAULT_DURATION);
      room.saws = [];
      room.waveNumber = 0;
      // A room without saw waves (Level 90) is only the timer and its doors.
      room.safeLaneIndex = room.sawWaves ? this._getSawWaveSafeLaneForToast(room, room.waveNumber) : null;
      if (!room.sawWaves) {
        room.wavePhase = 'clear';
      } else if (Number.isFinite(room.safeLaneIndex)) {
        room.wavePhase = 'warning';
        room.waveTimer = room.warningDuration || SAW_WAVE_WARNING_DURATION;
        this._spawnSawWave(room);
      } else {
        room.wavePhase = 'recovery';
        room.waveTimer = 0.1;
      }
    }
    room.wasPastTrigger = pastTrigger;
    room.wasInRoom = this._isToastInBreadcutterRoom();
  }

  _areBreadcuttersActive() {
    const room = this.level?.breadcutterRoom;
    if (room?.bossGateRoom) return Boolean(this.boss?.active && !this.boss.defeated);
    return !room || Boolean(room.active);
  }

  _updateBreadcutters(dt) {
    const room = this.level?.breadcutterRoom;
    this._checkBreadcutterRoomEntry();
    if (room?.active && !room.bossGateRoom) {
      room.remaining -= dt;
      if (room.remaining <= 0) {
        room.remaining = 0;
        room.active = false;
        room.saws = [];
        this.audioManager.stopSawWaveSfx(room.sawWaveAudio);
        room.sawWaveAudio = null;
        room.wavePhase = 'clear';
      } else if (room.sawWaves) {
        if (room.wavePhase === 'warning') {
          // Saws enter from the top, then park high above the room so the open
          // lanes are obvious before the dangerous fast drop begins.
          this._updateRoomSaws(room, dt);
          room.waveTimer -= dt;
          if (room.waveTimer <= 0) {
            room.wavePhase = 'fall';
            room.waveTimer = 0;
            for (const saw of room.saws) saw.vy = saw.dropVy;
            this.audioManager.playSound('saw-wave-drop');
          }
        } else if (room.wavePhase === 'fall') {
          this._updateRoomSaws(room, dt);
          if (!room.saws.length) {
            this.audioManager.stopSawWaveSfx(room.sawWaveAudio);
            room.sawWaveAudio = null;
            room.wavePhase = 'recovery';
            room.waveTimer = room.recoveryDuration || SAW_WAVE_RECOVERY_DURATION;
          }
        } else if (room.wavePhase === 'recovery') {
          room.waveTimer -= dt;
          if (room.waveTimer <= 0) {
            const nextWaveNumber = room.waveNumber + 1;
            const nextSafeLane = this._getSawWaveSafeLaneForToast(room, nextWaveNumber);
            if (Number.isFinite(nextSafeLane)) {
              room.waveNumber = nextWaveNumber;
              room.safeLaneIndex = nextSafeLane;
              room.wavePhase = 'warning';
              room.waveTimer = room.warningDuration || SAW_WAVE_WARNING_DURATION;
              this._spawnSawWave(room);
            } else {
              // Retry shortly if every possible corridor conflicts with the
              // predicted landing lane or a plate that is still respawning.
              room.waveTimer = 0.1;
            }
          }
        }
      }
    }
    this._updateBreadcutterHUD();

    if (!this._areBreadcuttersActive()) return;
    for (const cutter of this.level?.breadcutters || []) {
      cutter.rotation += (Number.isFinite(cutter.spinSpeed) ? cutter.spinSpeed : BREADCUTTER_DEFAULT_SPIN_SPEED) * dt;
    }
  }

  _updateSkyCutter(dt) {
    const cutter = this.skyCutter;
    if (!cutter || !this.level?.skyCutterEnabled || this.launchIntroActive || this.won) return;

    const topMargin = SKY_CUTTER_SIZE / 2 + 8;
    const restingY = topMargin + SKY_CUTTER_REST_DROP;
    const leftX = topMargin;
    const rightX = Math.max(leftX + 1, this.logicalW - topMargin);

    if (cutter.phase === 'wait') {
      // Keep the saw parked at the endpoint it just reached instead of
      // hiding it or resetting it to the left before its return pass.
      cutter.x = cutter.direction === 1 ? leftX : rightX;
      cutter.y = restingY;
      cutter.timer -= dt;
      if (cutter.timer <= 0) {
        cutter.phase = 'warning';
        cutter.timer = SKY_CUTTER_WARNING_DURATION;
        cutter.warningElapsed = 0;
        cutter.visible = true;
        cutter.rotation = 0;
        // Pick the arc when the warning starts, through where the toast is
        // now, and fix it in the world: moving away from that spot during
        // the warning (sideways too, since the camera follows the toast)
        // dodges it. No drawn path: the player has to read it.
        const startX = cutter.direction === 1 ? leftX : rightX;
        const endX = cutter.direction === 1 ? rightX : leftX;
        const target = {
          x: clamp(this.toast.x - this.camX, leftX, rightX),
          y: clamp(this.toast.y, topMargin, this.logicalH - topMargin),
        };
        const start = { x: this.camX + startX, y: restingY };
        const end = { x: this.camX + endX, y: restingY };
        const control = {
          x: this.camX + target.x * 2 - (startX + endX) / 2,
          y: target.y * 2 - (start.y + end.y) / 2,
        };
        cutter.curve = { start, control, end };
      }
    } else if (cutter.phase === 'warning') {
      cutter.timer -= dt;
      cutter.warningElapsed += dt;
      const start = cutter.curve?.start;
      const startX = start ? start.x - this.camX : (cutter.direction === 1 ? leftX : rightX);
      cutter.x = startX + Math.sin(cutter.warningElapsed * 48) * 4;
      cutter.y = restingY + Math.sin(cutter.warningElapsed * 61) * 3;
      cutter.rotation = Math.sin(cutter.warningElapsed * 42) * 0.18;

      if (cutter.timer <= 0) {
        cutter.phase = 'sweep';
        cutter.sweepProgress = 0;
        cutter.x = startX;
        cutter.y = restingY;
        cutter.rotation = 0;
      }
    } else if (cutter.phase === 'sweep') {
      cutter.sweepProgress = clamp(cutter.sweepProgress + dt / SKY_CUTTER_SWEEP_DURATION, 0, 1);
      cutter.rotation += 13 * dt;
      const point = this._skyCutterCurvePoint(cutter.curve, cutter.sweepProgress);
      // The curve is in world space; the cutter itself is kept in screen space.
      cutter.x = point.x - this.camX;
      cutter.y = point.y;

      if (cutter.sweepProgress >= 1) {
        cutter.phase = 'wait';
        cutter.timer = SKY_CUTTER_WAIT_DURATION;
        cutter.direction *= -1;
        cutter.curve = null;
      }
    }
  }

  _skyCutterCurvePoint({ start, control, end }, t) {
    const inverse = 1 - t;
    return {
      x: inverse * inverse * start.x + 2 * inverse * t * control.x + t * t * end.x,
      y: inverse * inverse * start.y + 2 * inverse * t * control.y + t * t * end.y,
    };
  }

  _getSkyCutterRect(cutter = this.skyCutter) {
    if (!cutter) return null;
    const inset = cutter.w * 0.12;
    return {
      x: this.camX + cutter.x - cutter.w / 2 + inset,
      y: cutter.y - cutter.h / 2 + inset,
      w: cutter.w - inset * 2,
      h: cutter.h - inset * 2,
    };
  }

  _toastHitsSkyCutter(toastAABB = this._getToastAABB()) {
    const cutter = this.skyCutter;
    if (!this.level?.skyCutterEnabled || !cutter?.visible) return false;
    return this._rectRectCollision(toastAABB, this._getSkyCutterRect(cutter)) !== null;
  }

  _spawnSawWave(room) {
    const laneCount = this._getSawWaveLaneCount(room);
    const safeLane = room.safeLaneIndex;
    this.audioManager.stopSawWaveSfx(room.sawWaveAudio);
    room.sawWaveAudio = null;
    room.saws = [];

    // Match the room's 60px gameplay grid and the fixed 56px breadcutters.
    // Keep both edge lanes open beside the permanent entrance/exit saws, and
    // omit three adjacent grid lanes for a wider escape corridor.
    for (let lane = 1; lane < laneCount - 1; lane += 1) {
      if (lane >= safeLane && lane < safeLane + SAW_WAVE_GAP_LANES) continue;
      room.saws.push({
        x: room.x + SAW_WAVE_GRID_SIZE * (lane + 0.5),
        y: SAW_WAVE_SIZE / 2,
        w: SAW_WAVE_SIZE,
        h: SAW_WAVE_SIZE,
        vy: SAW_WAVE_APPROACH_SPEED + (lane % 3) * 18,
        dropVy: (SAW_WAVE_SPEED + (lane % 3) * 90) * (room.dropSpeedScale || 1),
        rotation: 0,
        spinSpeed: lane % 2 ? 11 : -11,
      });
    }
    if (room.saws.length) {
      room.sawWaveAudio = this.audioManager.startSawWaveSfx();
      this.audioManager.playSound('saw-wave-warning');
    }
  }

  // Distance from the toast to the nearest spinning saw (breadcutters and the
  // sky cutter), for the saw hum. Infinity when none is running.
  _nearestSawDistance() {
    const t = this.toast;
    if (!t || t.hidden || this.won) return Infinity;
    let best = Infinity;
    const consider = (rect) => {
      if (!rect) return;
      const dx = Math.max(rect.x - t.x, 0, t.x - (rect.x + rect.w));
      const dy = Math.max(rect.y - t.y, 0, t.y - (rect.y + rect.h));
      best = Math.min(best, Math.hypot(dx, dy));
    };
    if (this._areBreadcuttersActive()) {
      for (const cutter of this.level?.breadcutters || []) consider(this._getBreadcutterRect(cutter));
    }
    if (this.level?.skyCutterEnabled && this.skyCutter?.visible) consider(this._getSkyCutterRect());
    return best;
  }

  _getRoomSawRect(saw) {
    const inset = saw.w * 0.1;
    return {
      x: saw.x - saw.w / 2 + inset,
      y: saw.y - saw.h / 2 + inset,
      w: saw.w - inset * 2,
      h: saw.h - inset * 2,
    };
  }

  _updateRoomSaws(room, dt) {
    if (!room.saws?.length) return;
    const bottom = room.y + room.h + SAW_WAVE_SIZE;
    const toastAABB = this.toast && !this.toast.burning ? this._getToastAABB() : null;

    const isWarning = room.wavePhase === 'warning';
    // Hold at a much higher grid-centered staging row so the open corridor is
    // fully visible well above the room before the drop begins.
    const holdY = room.y - SAW_WAVE_GRID_SIZE * 5 + SAW_WAVE_GRID_SIZE / 2;
    for (let i = room.saws.length - 1; i >= 0; i -= 1) {
      const saw = room.saws[i];
      const previousY = saw.y;
      saw.y = isWarning
        ? Math.min(holdY, saw.y + saw.vy * dt)
        : saw.y + saw.vy * dt;
      saw.rotation += saw.spinSpeed * dt;
      if (saw.y - saw.h / 2 > bottom) {
        room.saws.splice(i, 1);
        continue;
      }

      // Check the full downward sweep so fast frames cannot skip a collision.
      const sweptSawRect = {
        x: saw.x - saw.w / 2 + saw.w * 0.1,
        y: Math.min(previousY, saw.y) - saw.h / 2 + saw.h * 0.1,
        w: saw.w * 0.8,
        h: saw.h * 0.8 + Math.abs(saw.y - previousY),
      };
      if (toastAABB && this._rectRectCollision(toastAABB, sweptSawRect)) {
        this._startHazardDeathAnimation('saw');
        return;
      }
    }
  }

  _getBreadcutterRect(cutter) {
    const insetX = cutter.w * 0.08;
    const insetY = cutter.h * 0.08;
    return {
      x: cutter.x + insetX,
      y: cutter.y + insetY,
      w: cutter.w - insetX * 2,
      h: cutter.h - insetY * 2,
    };
  }

  _toastHitsBreadcutter(toastAABB = this._getToastAABB()) {
    const room = this.level?.breadcutterRoom;
    if (!this._areBreadcuttersActive()) return false;
    for (const cutter of this.level?.breadcutters || []) {
      if (this._rectRectCollision(toastAABB, this._getBreadcutterRect(cutter))) return true;
    }
    for (const saw of room?.saws || []) {
      if (this._rectRectCollision(toastAABB, this._getRoomSawRect(saw))) return true;
    }
    return false;
  }

  _getForkRect(fork) {
    const sideInset = fork.w * 0.22;
    const localW = fork.w - sideInset * 2;
    const localH = fork.h * 0.92;
    const angle = Number.isFinite(fork.rotation) ? fork.rotation : 0;
    const cos = Math.abs(Math.cos(angle));
    const sin = Math.abs(Math.sin(angle));
    const w = localW * cos + localH * sin;
    const h = localW * sin + localH * cos;
    return {
      x: fork.x - w / 2,
      y: fork.y - h / 2,
      w,
      h,
    };
  }

  _rectRectCollision(rectA, rectB) {
    // Basic AABB collision with penetration info
    const dx = (rectA.x + rectA.w / 2) - (rectB.x + rectB.w / 2);
    const dy = (rectA.y + rectA.h / 2) - (rectB.y + rectB.h / 2);
    const combinedHalfW = (rectA.w + rectB.w) / 2;
    const combinedHalfH = (rectA.h + rectB.h) / 2;

    if (Math.abs(dx) < combinedHalfW && Math.abs(dy) < combinedHalfH) {
      const overlapX = combinedHalfW - Math.abs(dx);
      const overlapY = combinedHalfH - Math.abs(dy);

      if (overlapX < overlapY) {
        return { nx: dx > 0 ? 1 : -1, ny: 0, pen: overlapX };
      } else {
        return { nx: 0, ny: dy > 0 ? 1 : -1, pen: overlapY };
      }
    }
    return null;
  }

  _update(dt) {
    const t = this.toast;

    // Update toaster animation values for syncing
    const time = performance.now();
    const cycleAngle = (time / 800) * Math.PI * 2;
    const cycleSin = Math.sin(cycleAngle);
    const jumpAmount = Math.max(0, cycleSin);
    this.toasterJumpOffset = Math.pow(jumpAmount, 2.5) * 24;
    
    // Squash/stretch for toaster
    const stretchAmount = cycleSin > 0 ? 0.12 : 0.08;
    this.toasterStretch = 1 + cycleSin * stretchAmount;

    // Advance one shared timeline. Drawer positions use one full cycle;
    // forks use a half-length cycle and therefore complete exactly twice as
    // many endpoint-to-endpoint passes in the same interval.
    // Drawers/forks hold their start position until the toast leaves the
    // toaster, so every level begins its mover rhythm at a known phase.
    if (!this.launchIntroActive) this.moverClock += Math.max(0, dt);
    this._updateDrawers();
    this._updateForks();
    for (const gello of this.level?.gellos || []) {
      gello.bouncePulse = Math.max(0, (gello.bouncePulse || 0) - dt * 4.8);
    }
    this._updateBreadcutters(dt);
    this.audioManager.setSawHumDistance(this._nearestSawDistance());
    if (this.boss && !this.won && !this.ghostWatch) this.boss.update(dt, this);
    this._updateStoveAudio();
    this._updateLauncherRecoil(dt);

    // Endless mode: build the course ahead, count the distance. After the
    // run the level keeps moving behind the result screen.
    if (this.gameMode === 'ENDLESS') {
      if (this.endless?.over) return;
      this._updateEndless();
    }

    // Watching a leaderboard ghost: the level runs, the player's toast sits
    // hidden and the camera follows the ghost until its run ends.
    if (this.ghostWatch) {
      this._updateGhostWatch();
      return;
    }

    if (this.launchIntroActive) {
      this._updateLauncherPose(dt);
      this._updateToasterWait(dt);
      const maxCamX = Math.max(0, (this.level.goal.x + this.level.goal.w / 2) - this.logicalW / 2);
      const targetCam = clamp(this.launcherCenter.x - this.logicalW * 0.5, 0, maxCamX);
      this.camX = lerp(this.camX, targetCam, CAM_LERP_STEP);
      return;
    }

    this._updateSkyCutter(dt);
    this._updateMoldWait();

    // State machine for plates
    if (this.level && this.level.plates) {
      for (const p of this.level.plates) {
        if (p.state !== 'IDLE') {
          p.timer += dt;
        }

        if (p.state === 'CRACKING') {
          if (p.timer >= 1.0) {
            p.state = 'FADING_OUT';
            p.timer = 0;
            p.broken = true;
          }
        } else if (p.state === 'FADING_OUT') {
          if (p.timer >= 0.3) {
            p.state = 'HIDDEN';
            p.timer = 0;
          }
        } else if (p.state === 'HIDDEN') {
          if (p.timer >= FRAGILE_PLATE_RESPAWN_DURATION) {
            p.state = 'FADING_IN';
            p.timer = 0;
            p.broken = false;
          }
        } else if (p.state === 'FADING_IN') {
          if (p.timer >= 0.5) {
            p.state = 'IDLE';
            p.timer = 0;
            // A toast may land while the plate is fading back in. If it is
            // still supported by the plate when it becomes active, start its
            // crack cycle now instead of requiring another landing.
            if (!this.won && !t.burning && t.settleGroundSolid === p
              && (t.resting || t.settling)) {
              p.state = 'CRACKING';
            }
          }
        }
      }
    }

    if (this.won) {
      const progress = clamp(this.winProgress + dt / GOAL_SUCTION_DURATION, 0, 1);
      const eased = easeInOutCubic(progress);
      this.winProgress = progress;
      t.x = lerp(this.winStart.x, this.winTarget.x, eased);
      t.y = lerp(this.winStart.y, this.winTarget.y, eased);
      t.winScale = 1 - eased;
      const fadeProgress = clamp(progress / GOAL_SUCTION_FADE_END, 0, 1);
      t.winOpacity = 1 - easeInOutCubic(fadeProgress);

      if (progress >= 1 && !this.winResultShown) {
        this.winResultShown = true;
        t.hidden = true;
        if (this.gameMode === 'RACE') this.race.onSuctionDone();
        else this._showWinBanner();
      }

      const maxCamX = Math.max(0, (this.level.goal.x + this.level.goal.w / 2) - this.logicalW / 2);
      const targetCam = this._bossCamTarget(clamp(t.x - this.logicalW * 0.5, 0, maxCamX));
      this.camX = lerp(this.camX, targetCam, CAM_LERP_STEP);
      return;
    }

    if (t.burning) {
      this.burnTimer -= dt;
      if (t.deathType !== 'squish') {
        // A squished toast stays pinned where it was flattened.
        t.vy += GRAVITY * dt;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        t.angle += t.angVel * dt;
      }
      this._updateDeathKnife();
      
      if (this.burnTimer <= 0) {
        this._respawn();
      }
      
      const maxCamX = Math.max(0, (this.level.goal.x + this.level.goal.w / 2) - this.logicalW / 2);
      const targetCam = this._bossCamTarget(clamp(t.x - this.logicalW * 0.5, 0, maxCamX));
      this.camX = lerp(this.camX, targetCam, CAM_LERP_STEP);
      
      return;
    }

    this._pressButtons();

    // Honey slide: after a short grip, a toast stuck to a honey wall's side
    // oozes downward, speeding up. It stays "resting", so the player can still
    // pull back and launch at any moment. Off the bottom, it falls free.
    const honeyWall = t.resting && t.settleGroundSolid?.isHoney ? t.settleGroundSolid : null;
    if (honeyWall && (t.x <= honeyWall.x || t.x >= honeyWall.x + honeyWall.w)) {
      t.honeyStickTime = (t.honeyStickTime || 0) + dt;
      if (t.honeyStickTime > HONEY_GRIP_TIME) {
        t.honeySlideV = Math.min(HONEY_SLIDE_MAX, (t.honeySlideV || 0) + HONEY_SLIDE_ACCEL * dt);
        t.y += t.honeySlideV * dt;
        if (t.y + TOAST_HITBOX_W / 2 >= honeyWall.y + honeyWall.h) {
          t.y = honeyWall.y + honeyWall.h - TOAST_HITBOX_W / 2;
          // Don't re-stick to this wall while still touching its edge.
          t.honeyIgnore = honeyWall;
          t.resting = false;
          t.onGround = false;
          t.settleGroundSolid = null;
          t.vx = 0;
          t.vy = t.honeySlideV;
          t.landingSoundPlayed = false;
          t.honeyStickTime = 0;
          t.honeySlideV = 0;
        }
      }
    }

    if (t.settling) {
      if (t.settleDelay > 0) {
        t.settleDelay -= dt;
        return;
      }
      // Smoothly rotate in place to the nearest flat side using a lerp.
      let diff = t.settleTarget - t.angle;
      if (Math.abs(diff) <= SETTLE_EPS) {
        t.angle = t.settleTarget;
        t.settling = false;
        t.resting = true;
        t.vx = 0; t.vy = 0; t.angVel = 0;
        t.y = t.settleGroundY - TOAST_HITBOX_H / 2;
        this._emitFloorToppingSpot({ ny: -1 }, t.settleGroundSolid);
      } else {
        // Lerp angle smoothly
        t.angle += diff * 12 * dt;
        const cos = Math.abs(Math.cos(t.angle));
        const sin = Math.abs(Math.sin(t.angle));
        const halfH = (cos * TOAST_HITBOX_H + sin * TOAST_HITBOX_W) / 2;
        t.y = t.settleGroundY - halfH;
      }
    } else if (!this.toast.resting && !this.won) {
      t.vy += GRAVITY * dt;
      t.vx *= AIR_DRAG_STEP;
      const previousToastAABB = this._getToastAABB();
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.angle += t.angVel * dt;
      t.angVel *= ANG_DAMP_STEP;

      // Activate the room trap on the same frame the toast enters it, before
      // checking hazards so the newly revealed cutters are immediately live.
      this._checkBreadcutterRoomEntry();
      let grounded = false;
      const toastAABB = this._getToastAABB();
      if (this._toastHitsBreadcutter(toastAABB)) {
        this._startBreadcutterDeath();
        return;
      }
      if (this._toastHitsSkyCutter(toastAABB)) {
        this._startHazardDeathAnimation('saw');
        return;
      }
      for (const fork of this.level.forks || []) {
        if (this._rectRectCollision(toastAABB, this._getForkRect(fork))) {
          this._startHazardDeathAnimation('fork', fork.rotation);
          return;
        }
      }
      const livingPlates = (this.level.plates || []).filter(p => !p.broken);
      const solids = [
        ...this.level.platforms,
        ...(this.level.stoves || []),
        ...livingPlates,
        ...(this.level.butters || []),
        ...(this.level.wardrobes || []),
        ...this._closedBarriers(),
        ...(this.level.gellos || []),
        ...(this.level.drawers || []),
        ...this._bossSolids(),
      ];

      for (const solid of solids) {
        if (t.settling) break; // a landing already resolved this frame

        // Butter contact is supported by the toast center, not by the wider
        // rotated AABB. Once that center passes an edge, ignore the remaining
        // overlap so the toast keeps its slide momentum and drops under gravity.
        if (solid.isButter && (t.x < solid.x || t.x > solid.x + solid.w)) {
          if (t.butterSliding && (!t.settleGroundSolid || t.settleGroundSolid === solid)) {
            t.butterSliding = false;
            t.onGround = false;
            // Give the toast a directional tip as it leaves the butter, but
            // preserve its vertical velocity so gravityÃ¢â‚¬â€not a popÃ¢â‚¬â€starts the fall.
            t.angVel = t.vx < 0 ? -6 : 6;
            if (t.settleGroundSolid === solid) t.settleGroundSolid = null;
          }
          continue;
        }

        let hit = this._rectRectCollision(toastAABB, solid);
        // A small flip off butter rotates the toast while it is still close to
        // the surface, which grows its AABB into the butter. While the center
        // is above the top and rising, ignore that overlap instead of letting
        // the generic resolver shove the toast sideways.
        if (hit && solid.isButter && t.vy < 0 && t.y < solid.y) continue;
        if (hit && solid.isButter && hit.ny >= 0 && t.vy >= 0) {
          const previousBottom = previousToastAABB.y + previousToastAABB.h;
          const currentBottom = toastAABB.y + toastAABB.h;
          const crossedButterTop = previousBottom <= solid.y + 6 && currentBottom >= solid.y;
          const alreadySlidingOnTop = t.butterSliding && t.settleGroundSolid === solid;
          // A rotated toast has a tall AABB, so the generic resolver often
          // reports a side hit. Any contact from above (center above the
          // butter top) counts as a landing, regardless of the toast's frame.
          const centerAboveTop = (t.y - t.vy * dt) < solid.y + 4;
          if (crossedButterTop || alreadySlidingOnTop || centerAboveTop) {
            hit = {
              nx: 0,
              ny: -1,
              pen: Math.max(0, currentBottom - solid.y),
            };
          }
        }
        if (hit) {
          t.x += hit.nx * hit.pen;
          t.y += hit.ny * hit.pen;

          // Honey walls: any contact glues the toast in place. It counts as
          // resting, so the player can pull back and wall-jump off it.
          if (solid.isGello) {
            const incomingSpeed = Math.hypot(t.vx, t.vy);
            const normalSpeed = t.vx * hit.nx + t.vy * hit.ny;
            if (normalSpeed < 0) {
              this.audioManager.playSound('jelly', {
                rate: lerp(0.9, 1.1, clamp(-normalSpeed / MAX_POWER, 0, 1)),
              });
              // Perfectly elastic trampoline bounce: reflect only the normal
              // component, preserving tangent, angle of incidence and speed.
              t.vx -= 2 * normalSpeed * hit.nx;
              t.vy -= 2 * normalSpeed * hit.ny;
              const outgoingSpeed = Math.hypot(t.vx, t.vy);
              if (outgoingSpeed > 0 && incomingSpeed > 0) {
                const exactPower = incomingSpeed / outgoingSpeed;
                t.vx *= exactPower;
                t.vy *= exactPower;
              }
              t.resting = false;
              t.settling = false;
              t.butterSliding = false;
              t.onGround = false;
              t.settleGroundSolid = null;
              t.honeyIgnore = null;
              solid.wobble = 1;
              solid.bouncePulse = 1;
              solid.bounceNx = hit.nx;
              solid.bounceNy = hit.ny;
              const toastImpactBounds = this._getToastAABB();
              solid.bounceX = t.x - hit.nx * toastImpactBounds.w / 2;
              solid.bounceY = t.y - hit.ny * toastImpactBounds.h / 2;
              break;
            }
            // Already moving away from this face; don't snag on overlap.
            t.x -= hit.nx * hit.pen;
            t.y -= hit.ny * hit.pen;
            continue;
          }
          if (solid.isHoney && t.honeyIgnore === solid) {
            // Just oozed off this wall: undo the push-out and pass by.
            t.x -= hit.nx * hit.pen;
            t.y -= hit.ny * hit.pen;
            continue;
          }
          if (solid.isHoney) {
            // Snap flat against the touched face, flush with the honey.
            const halfT = TOAST_HITBOX_H / 2;
            // Remember the pre-snap pose so rendering can ease into it.
            t.honeyBlend = { x: t.x, y: t.y, angle: t.angle, start: performance.now() };
            if (t.settleGroundSolid !== solid) this.audioManager.playSound('honey');
            t.honeyStickTime = 0;
            t.honeySlideV = 0;
            const insideX = t.x > solid.x && t.x < solid.x + solid.w;
            if (!insideX) {
              t.angle = Math.round((t.angle - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;
              t.x = t.x < solid.x + solid.w / 2 ? solid.x - halfT : solid.x + solid.w + halfT;
              t.y = Math.max(solid.y + TOAST_HITBOX_W / 2, Math.min(solid.y + solid.h - TOAST_HITBOX_W / 2, t.y));
            } else {
              t.angle = Math.round(t.angle / Math.PI) * Math.PI;
              t.y = t.y < solid.y + solid.h / 2 ? solid.y - halfT : solid.y + solid.h + halfT;
            }
            t.vx = 0;
            t.vy = 0;
            t.angVel = 0;
            t.resting = true;
            t.settling = false;
            t.butterSliding = false;
            t.onGround = true;
            t.settleGroundSolid = solid;
            t.hitWardrobeInAir = false;
            grounded = true;
            if (!t.landingSoundPlayed) {
              this.audioManager.playLandingSfx('generic');
              t.landingSoundPlayed = true;
            }
            solid.wobble = 1;
            break;
          }

          this._emitImpactCrumbs(hit, solid);

          if (solid.type !== undefined) {
             if (hit.ny < 0 && t.vy >= 0 && !t.landingSoundPlayed) {
               this.audioManager.playLandingSfx('stove');
               t.landingSoundPlayed = true;
             }
             const state = this._getStoveState(solid.type);
             if (state === 'ON') {
                this._startBurnAnimation();
                return;
             }
          }

          if (solid.isPlate && solid.state === 'IDLE' && hit.ny < 0 && t.vy >= 0) {
            solid.state = 'CRACKING';
            solid.timer = 0;
          }

          if (hit.ny < 0 && t.vy >= 0) {
            if (!t.landingSoundPlayed) {
              const surfaceType = solid.isPlate
                ? 'plate'
                : this.level?.platforms?.includes(solid)
                  ? 'wood'
                  : 'generic';
              this.audioManager.playLandingSfx(surfaceType);
              t.landingSoundPlayed = true;
            }
            if (this.levelIndex === 0 && this.level.platforms.includes(solid)) {
              if (this.tutorialStep === 1) {
                this.tutorialStep = 2;
              } else if (this.tutorialStep === 4 && this._isGoalShelf(solid)) {
                // Level 1 opens on one long shelf: "And repeat!" stays up
                // until the toast reaches the shelf the toaster stands on.
                this.tutorialStep = 5;
              }
            }
            // Support is determined by the toast center of mass, not by an
            // arbitrary inset from the edge. A toast may overhang a shelf and
            // remain supported until its center crosses the shelf boundary.
            const leftOfSurface = t.x < solid.x;
            const rightOfSurface = t.x > solid.x + solid.w;

            // Butter is solid but extremely low-friction: preserve horizontal
            // momentum instead of snapping the toast into a resting state. The
            // center-edge guard above starts a directional spin when the toast
            // leaves, without adding an upward bounce.
            if (solid.isButter && t.hitWardrobeInAir) {
              // After bouncing off a wardrobe, butter should not preserve the
              // awkward rebound. Drop the toast flat and let it lie still.
              t.hitWardrobeInAir = false;
              t.vx = 0;
              t.vy = 0;
              t.angVel = 0;
              t.butterSliding = false;
              t.settleDelay = 0;
              t.settleTarget = Math.round(t.angle / Math.PI) * Math.PI;
              t.settling = true;
              t.resting = false;
              t.settleGroundY = solid.y;
              t.settleGroundSolid = solid;
              grounded = true;
              t.onGround = true;
              break;
            }
            if (solid.isButter) {
              const firstContact = !t.butterSliding || t.settleGroundSolid !== solid;
              if (firstContact) {
                this.audioManager.playSound('butter');
                // Slide speed depends only on the approach angle: shallow
                // arcs skim far, steep drops slide a shorter (but real) way.
                // The toast's rotation frame at touchdown is irrelevant.
                // Never exceed the incoming horizontal speed, so landing
                // can only slow the toast down Ã¢â‚¬â€ never accelerate it.
                const speed = Math.hypot(t.vx, t.vy);
                const shallowness = speed > 0 ? Math.abs(t.vx) / speed : 0; // 1 = flat approach
                const dir = Math.sign(t.vx) || (t.angVel < 0 ? -1 : 1);
                const slide = Math.abs(t.vx) * BUTTER_SPEED_KEEP * (0.4 + 0.6 * shallowness);
                t.vx = dir * Math.min(slide, BUTTER_MAX_SLIDE_SPEED);
              }
              // Smoothly transition angle to flat for a natural thud-and-slide
              const targetAngle = Math.round(t.angle / Math.PI) * Math.PI;
              const diff = targetAngle - t.angle;
              t.angVel = 0;
              if (Math.abs(diff) < 0.01) t.angle = targetAngle;
              else t.angle += diff * Math.min(1, 18 * dt);

              const butterHalfH = (Math.abs(Math.cos(t.angle)) * TOAST_HITBOX_H
                + Math.abs(Math.sin(t.angle)) * TOAST_HITBOX_W) / 2;
              t.y = solid.y - butterHalfH;
              t.vy = 0;
              // Proportional friction plus a constant drag, so the slide
              // keeps getting slower and eventually comes to a full stop.
              t.vx *= Math.pow(BUTTER_FRICTION, dt * 60);
              const slideSpeed = Math.max(0, Math.abs(t.vx) - BUTTER_DRAG_DECEL * dt);
              t.vx = Math.sign(t.vx) * slideSpeed;
              t.butterSliding = true;
              t.settleGroundSolid = solid;
              grounded = true;
              t.onGround = true;
              if (slideSpeed < BUTTER_STOP_SPEED) {
                // A slow landing (e.g. a tiny hop) can stop the slide before
                // the toast has flattened. Hand over to the normal settle so it
                // rotates flat onto the butter instead of freezing tilted and
                // hovering above it.
                t.vx = 0;
                t.butterSliding = false;
                t.settleDelay = 0;
                t.settleTarget = targetAngle;
                t.settleGroundY = solid.y;
                t.settling = true;
                t.resting = false;
              } else {
                t.resting = false;
              }
              break;
            }

            // Overhang is fine while the center remains supported. Once the
            // center crosses the edge, let the toast tip and fall naturally.
            if (leftOfSurface || rightOfSurface) {
               const isLeft = leftOfSurface;
               t.vx = isLeft ? -80 : 80;
               t.angVel = isLeft ? -6 : 6;
               // Tiny bounce so it does not grind against the edge.
               t.vy = -40;
               grounded = false;

               const updated = this._getToastAABB();
               Object.assign(toastAABB, updated);
               continue;
            }

            // Landed securely on top of a platform: freeze position right where it
            // touched down (no bounce, no snap-back into the air) and let
            // it gently rotate in place to a flat side.
            grounded = true;
            t.onGround = true;
            t.butterSliding = false;

            // Figure out which flat side to settle onto BEFORE we zero out
            // velocity. If the toast came down standing on its edge
            // ("vertical"), picking the numerically-nearest flat side can
            // look wrong (it may tip backwards against its own momentum).
            // Instead, whenever the landing is edge-on/ambiguous, always
            // tip it over in the direction it was actually traveling.
            const normAngle = ((t.angle % Math.PI) + Math.PI) % Math.PI; // 0..PI
            const distToFlat = Math.min(normAngle, Math.PI - normAngle);
            const EDGE_ZONE = Math.PI / 2.2; // ~81 degrees: very narrow zone near 90deg, highly unlikely to trigger!
            
            if (distToFlat > EDGE_ZONE) {
              // LANDED ON SIDE (Edge/Vertical)
              // Start tipping over immediately
              t.settleDelay = 0; 
              // Snap to exactly vertical to begin the tip smoothly
              t.angle = Math.floor(t.angle / Math.PI) * Math.PI + Math.PI / 2;
              // Force tip to the right (positive angle) as requested
              t.settleTarget = t.angle + Math.PI / 2;
            } else {
              t.settleDelay = 0;
              t.settleTarget = Math.round(t.angle / Math.PI) * Math.PI;
            }

            t.vx = 0;
            t.vy = 0;
            t.settling = true;
            t.settleGroundY = solid.y;
            t.settleGroundSolid = solid;
            t.hitWardrobeInAir = false;
            break;
          }

          if (hit.nx !== 0) {
            t.vx = -t.vx * RESTITUTION;
            if (solid.isWardrobe || solid.isBarrier) t.hitWardrobeInAir = true;
          }
          if (hit.ny > 0) {
            t.vy = -t.vy * RESTITUTION;
          }

          // Update AABB after repositioning
          const updated = this._getToastAABB();
          Object.assign(toastAABB, updated);
        }
      }
      t.onGround = grounded || t.onGround;

      // fell off world -> respawn
      if (t.y > 1000) {
        this._respawn();
        return;
      }

      // Breadcutter rooms are survival gates: reaching the toaster early is not
      // enough while the knife rain is still active.
      const g = this.level.goal;
      const room = this.level.breadcutterRoom;
      const survivalStillRunning = room?.sawWaves && room.active && room.remaining > 0;
      const goalCenterX = g.x + g.w / 2;
      const goalCenterY = g.y + g.h * 0.4;
      const insideSuctionRadius = Math.hypot(t.x - goalCenterX, t.y - goalCenterY) <= GOAL_SUCTION_RADIUS;
      const bossStillAlive = this.boss && !this.boss.defeated;
      if (!survivalStillRunning && !bossStillAlive && insideSuctionRadius) {
        this._startWinSuction();
        return;
      }
    } else if ((this.toast.resting || this.toast.settling || this.toast.butterSliding) && !this.won && !this.toast.burning) {
      const toastAABB = this._getToastAABB();
      if (this._toastHitsBreadcutter(toastAABB)) {
        this._startBreadcutterDeath();
        return;
      }
      if (this._toastHitsSkyCutter(toastAABB)) {
        this._startHazardDeathAnimation('saw');
        return;
      }
      for (const fork of this.level.forks || []) {
        if (this._rectRectCollision(toastAABB, this._getForkRect(fork))) {
          this._startHazardDeathAnimation('fork', fork.rotation);
          return;
        }
      }
      if (this.toast.settleGroundSolid && this.toast.settleGroundSolid.type !== undefined) {
         if (this._getStoveState(this.toast.settleGroundSolid.type) === 'ON') {
            this._startBurnAnimation();
            return;
         }
      }
      // The plate holding the toast up finally shattered, the barrier
      // under it opened or the boss pillar under it crumbled - drop through it
      const ground = this.toast.settleGroundSolid;
      if (ground && ((ground.isPlate && ground.broken) || (ground.isBarrier && ground.open)
        || (ground.isBossPillar && ground.gone))) {
        t.resting = false;
        t.settling = false;
        t.onGround = false;
        t.settleGroundSolid = null;
      }
    }

    // camera follow
    const maxCamX = Math.max(0, (this.level.goal.x + this.level.goal.w / 2) - this.logicalW / 2);
    const targetCam = this._bossCamTarget(clamp(t.x - this.logicalW * 0.5, 0, maxCamX));
    this.camX = lerp(this.camX, targetCam, CAM_LERP_STEP);
  }

  _respawn() {
    // The endless mode has one life: losing the toast ends the run.
    if (this.gameMode === 'ENDLESS' && this.endless && !this.endless.over) {
      this._endEndlessRun();
      return;
    }
    const lvl = this.level;
    this.audioManager.playSound('respawn');
    // A death starts a fresh, deterministic hazard and mover cycle for retry.
    this.stoveCycleStartTime = this.simTime;
    this._resetStoveAudioStates();
    this.moverClock = 0;
    this.toast.x = lvl.start.x;
    this.toast.y = lvl.start.y;
    this.toast.vx = 0;
    this.toast.vy = 0;
    this.toast.angVel = 0;
    this.toast.angle = 0;
    this.toast.faceUp = true;
    this.toast.faceTrackingAngle = 0;
    this.toast.resting = true;
    this.toast.onGround = true;
    this.toast.settling = false;
    this.toast.settleGroundSolid = null;
    this.toast.butterSliding = false;
    this.toast.hitWardrobeInAir = false;
    this.toast.burning = false;
    this.toast.deathType = null;
    this.toast.deathAngle = 0;
    this.toast.deathDuration = 0;
    this.toast.deathKnife = null;
    this.toast.deathCutX = null;
    this.burnTimer = 0;
    this.floorToppingSpots = [];
    this.toast.trail = [];
    this.toast.crumbEmitAccumulator = 0;
    this.toast.impactCrumbBurstEmitted = false;
    this.toast.floorToppingSpotEmitted = false;
    this.toast.landingSoundPlayed = false;
    this.pull = null;
    this._resetDrawers();
    this._resetForks();
    this._resetButtons();
    this._resetBreadcutters();
    this._resetSkyCutter();
    this._updateBreadcutterHUD();
    this.flips = 0;
    this.launchIntroActive = true;
    this.toasterWaitTime = 0;
    this.moldRestStart = null;
    this.launchAimProgress = 0;
    this.launchAimDirection = 1;
    this.launchAimAngle = -Math.PI / 2;
    this.launchLandingPoint = null;
    this.launcherRecoil = null;
    this._placeStartLauncher(lvl);
    this._updateLauncherPose(0);
    this.gameUI.setHint(this._fireHint());
    this.timerRunning = false;
    this.levelStartTime = null;
    this.gameUI.setTimer(formatTime(0));
    this._updateBreadcutterHUD();
    this.race?.onAttemptReset();
    // Respawning (death/reset) also restores any cracked/broken plates
    if (lvl.plates) {
      for (const p of lvl.plates) {
        p.state = 'IDLE';
        p.timer = 0;
        p.broken = false;
      }
    }
  }

  _cloudLocalState() {
    return {
      username: this.username,
      crumbs: this.crumbs,
      selectedSkin: [TOASTMODS_CUSTOM_TOAST_ID, TOASTMODS_PORTRAIT_ID].includes(this.selectedSkin) ? 'classicToast' : this.selectedSkin,
      selectedTrail: this.selectedTrail,
      maxUnlockedLevel: this.maxUnlockedLevel,
      completedLevels: this.completedLevels,
      shopOwned: Object.fromEntries(Object.entries(this.shopOwned).filter(([id]) => id !== TOASTMODS_CUSTOM_TOAST_ID && id !== TOASTMODS_PORTRAIT_ID)),
      bestTimes: this.bestTimes,
    };
  }

  _applyCloudProfile(profile) {
    if (!profile) return;
    this.cloudProfile = profile;
    this.crumbs = Math.max(0, Math.floor(Number(profile.crumbs) || 0));
    const cloudOwnedSkins = Array.isArray(profile.owned_skins)
      ? profile.owned_skins.filter((skinId) => skinId !== 'tankToast')
      : [];
    this._grantAllCosmetics(cloudOwnedSkins, this.cloudStore.userId || profile.id);
    const localSkin = localStorage.getItem('toast_toss_selected_skin');
    const localTrail = localStorage.getItem('toast_toss_selected_trail');
    const cloudSelectedSkin = profile.selected_skin;
    const cloudSelectedTrail = profile.selected_trail;
    const localSkinIsValid = SHOP_ITEMS.some((item) => item.id === localSkin
      && item.imageKey
      && (localSkin === 'classicToast' || localSkin === TOASTMODS_PORTRAIT_ID || (localSkin === TOASTMODS_CUSTOM_TOAST_ID && Boolean(localStorage.getItem(TOASTMODS_CUSTOM_TOAST_KEY))) || this.shopOwned[localSkin]));
    const cloudSkinIsValid = SHOP_ITEMS.some((item) => item.id === cloudSelectedSkin
      && item.imageKey
      && (cloudSelectedSkin === 'classicToast' || this.shopOwned[cloudSelectedSkin]));
    this.selectedSkin = localSkinIsValid ? localSkin : cloudSkinIsValid ? cloudSelectedSkin : 'classicToast';
    const localTrailIsValid = SHOP_ITEMS.some((item) => item.id === localTrail
      && item.category === 'trail'
      && (item.defaultTrail || this.shopOwned[localTrail]));
    const cloudTrailIsValid = SHOP_ITEMS.some((item) => item.id === cloudSelectedTrail
      && item.category === 'trail'
      && (item.defaultTrail || this.shopOwned[cloudSelectedTrail]));
    this.selectedTrail = localTrailIsValid ? localTrail : cloudTrailIsValid ? cloudSelectedTrail : 'defaultTrail';
    this.maxUnlockedLevel = clamp(Number(profile.unlocked_level) || 0, 0, LEVELS.length - 1);
    this.bestTimes = profile.best_times && typeof profile.best_times === 'object'
      ? Object.fromEntries(Object.entries(profile.best_times)
        .map(([key, value]) => [`level_${String(key).replace(/^level_/, '')}`, value]))
      : {};
    this.completedLevels = new Set(profile.completed_levels && typeof profile.completed_levels === 'object'
      ? Object.keys(profile.completed_levels)
        .filter((key) => profile.completed_levels[key])
        .map((key) => `level_${String(key).replace(/^level_/, '')}`)
      : []);
    localStorage.setItem('toast_toss_crumbs', String(this.crumbs));
    localStorage.setItem('toast_toss_selected_skin', this.selectedSkin);
    localStorage.setItem('toast_toss_selected_trail', this.selectedTrail);
    localStorage.setItem('toast_toss_unlocked', String(this.maxUnlockedLevel));
    localStorage.setItem('toast_toss_best_times', JSON.stringify(this.bestTimes));
    localStorage.setItem('toast_toss_completed_levels', JSON.stringify([...this.completedLevels]));
    localStorage.setItem('toast_toss_shop_owned', JSON.stringify(this.shopOwned));
    this.gameUI?.setCurrency(this.crumbs);
    if (this.gameUI && this.state === 'MENU') this.gameUI.showMainMenu();
  }

  async _initializeCloudProfile() {
    if (!this.cloudStore.enabled) return;
    try {
      const profile = await this.cloudStore.start(this._cloudLocalState());
      if (profile) this._applyCloudProfile(profile);
    } catch (error) {
      // Keep local play available if the optional cloud project is unavailable.
      this.cloudError = error;
    }
  }

  async _initializePlayFab() {
    if (!this.playFabStore.enabled) return;
    try {
      await this.playFabStore.start();
      await this.playFabStore.setDisplayName(this.username);
    } catch (error) {
      // PlayFab is the protected leaderboard path, but it should not prevent
      // offline play while the title or CloudScript revision is being set up.
      this.playFabError = error;
    }
  }

  _addCrumbs(amount) {
    const reward = Math.max(0, Math.floor(Number(amount) || 0));
    if (!reward) return;
    this.crumbs += reward;
    localStorage.setItem('toast_toss_crumbs', String(this.crumbs));
    this.gameUI.setCurrency(this.crumbs);
  }

  // Takes a race bet. Returns false (and spends nothing) if it is unaffordable.
  _spendCrumbs(amount) {
    const cost = Math.max(0, Math.floor(Number(amount) || 0));
    if (cost > this.crumbs) return false;
    this.crumbs -= cost;
    localStorage.setItem('toast_toss_crumbs', String(this.crumbs));
    this.gameUI.setCurrency(this.crumbs);
    return true;
  }

  _saveCompletedLevels() {
    localStorage.setItem('toast_toss_completed_levels', JSON.stringify([...this.completedLevels]));
  }

  _grantAllCosmetics(cloudOwnedSkins = null, accountId = null) {
    const cloudAccount = Boolean(this.cloudStore?.enabled);
    if (cloudAccount && !accountId) return;

    if (UNLOCK_ALL || TOASTMODS_ALL_SKINS) {
      for (const item of SHOP_ITEMS) {
        if ((item.imageKey || item.category === 'trail') && item.id !== TOASTMODS_CUSTOM_TOAST_ID) this.shopOwned[item.id] = true;
      }
    } else {
      // Local saves were keyed by the old player-chosen username, which stays
      // in older saves; keep using it so the one-time cleanup never reruns.
      const legacyUsername = (localStorage.getItem('toast_toss_username') || '').trim().replace(/\s+/g, ' ').slice(0, 18).toLowerCase();
      const migrationIdentity = accountId
        ? `cloud:${accountId}`
        : `local:${legacyUsername || 'guest'}`;
      const migrationKey = `${COSMETIC_GRANT_MIGRATION_PREFIX}${migrationIdentity}`;
      if (localStorage.getItem(migrationKey) !== 'true') {
        const trustedOwned = new Set(Array.isArray(cloudOwnedSkins) ? cloudOwnedSkins : []);
        for (const item of SHOP_ITEMS) {
          if (!(item.imageKey || item.category === 'trail')
            || ['classicToast', 'defaultTrail', 'rainbowTrail'].includes(item.id)) continue;
          if (trustedOwned.has(item.id)) this.shopOwned[item.id] = true;
          else delete this.shopOwned[item.id];
        }
        localStorage.setItem(migrationKey, 'true');
      }
      for (const skinId of Array.isArray(cloudOwnedSkins) ? cloudOwnedSkins : []) {
        if (SHOP_ITEMS.some((item) => item.id === skinId)) this.shopOwned[skinId] = true;
      }
    }

    if (localStorage.getItem(TOASTMODS_CUSTOM_TOAST_KEY)) this.shopOwned[TOASTMODS_CUSTOM_TOAST_ID] = true;
    else delete this.shopOwned[TOASTMODS_CUSTOM_TOAST_ID];
    this.shopOwned[TOASTMODS_PORTRAIT_ID] = true;
    delete this.shopOwned.tankToast;
    this._saveShopOwned();
  }

  _loadShopOwned() {
    try {
      const parsed = JSON.parse(localStorage.getItem('toast_toss_shop_owned') || '{}');
      if (!parsed || typeof parsed !== 'object') return {};
      // Rainbow Trail used to be named as a temporary trial. Migrate any
      // legacy local state to the permanent trail id and discard the trial id.
      if (parsed.rainbowTrial) parsed.rainbowTrail = true;
      delete parsed.rainbowTrial;
      // Tank Toast was retired; discard any ownership carried over from older saves.
      if (parsed.tankToast) {
        delete parsed.tankToast;
        localStorage.setItem('toast_toss_shop_owned', JSON.stringify(parsed));
      }
      return parsed;
    } catch {
      return {};
    }
  }

  _saveShopOwned() {
    localStorage.setItem('toast_toss_shop_owned', JSON.stringify(this.shopOwned));
  }

  async _buyShopItem(itemId) {
    const item = SHOP_ITEMS.find((entry) => entry.id === itemId);
    if (!item) return false;

    // Trails are persistent cosmetics and are selected independently from the
    // equipped toast skin. Rainbow Trail is free to unlock and equip.
    if (item.category === 'trail') {
      if (this.cloudStore.enabled && this.cloudStore.hasProfile) {
        try {
          const profile = await this.cloudStore.selectTrail(item.id);
          this._applyCloudProfile(profile);
          this.gameUI.showShop(
            this.shopOwned,
            this.crumbs,
            `${item.name} equipped!`,
            this.selectedSkin,
            this.selectedTrail,
          );
          return true;
        } catch (error) {
          this.gameUI.showShop(
            this.shopOwned,
            this.crumbs,
            error.message || 'Trail selection failed.',
            this.selectedSkin,
            this.selectedTrail,
          );
          return false;
        }
      }

      if (item.id === 'rainbowTrail') {
        this.shopOwned.rainbowTrail = true;
        this._saveShopOwned();
      }
      this.selectedTrail = item.id;
      localStorage.setItem('toast_toss_selected_trail', this.selectedTrail);
      this.gameUI.showShop(
        this.shopOwned,
        this.crumbs,
        `${item.name} equipped!`,
        this.selectedSkin,
        this.selectedTrail,
      );
      return true;
    }

    // Standard Toast is free and does not need an owned_skins row on the server.
    // All other equipped skins must already be owned.
    if (this.cloudStore.enabled && this.cloudStore.hasProfile) {
      try {
        if (item.id === 'classicToast' || this.shopOwned[item.id]) {
          if (!item.imageKey) return false;
          const profile = await this.cloudStore.selectSkin(item.id);
          this._applyCloudProfile(profile);
          this.gameUI.showShop(this.shopOwned, this.crumbs, `${item.name} equipped!`, this.selectedSkin, this.selectedTrail);
          return true;
        }
        const profile = await this.cloudStore.purchaseSkin(item.id);
        this._applyCloudProfile(profile);
        this.gameUI.showShop(this.shopOwned, this.crumbs, `${item.name} unlocked!`, this.selectedSkin, this.selectedTrail);
        return true;
      } catch (error) {
        this.gameUI.showShop(this.shopOwned, this.crumbs, error.message || 'Shop action failed.', this.selectedSkin, this.selectedTrail);
        return false;
      }
    }

    // Local fallback remains available when no Supabase configuration is supplied.
    if (item.id === 'classicToast' || this.shopOwned[item.id]) {
      if (!item.imageKey) return false;
      this.selectedSkin = item.id;
      localStorage.setItem('toast_toss_selected_skin', this.selectedSkin);
      this.gameUI.showShop(this.shopOwned, this.crumbs, `${item.name} equipped!`, this.selectedSkin, this.selectedTrail);
      return true;
    }

    if (this.crumbs < item.cost) {
      this.gameUI.showShop(this.shopOwned, this.crumbs, `${item.name} needs ${item.cost} crumbs.`, this.selectedSkin, this.selectedTrail);
      return false;
    }
    this.crumbs -= item.cost;
    this.shopOwned[item.id] = true;
    if (item.imageKey) {
      this.selectedSkin = item.id;
      localStorage.setItem('toast_toss_selected_skin', this.selectedSkin);
    }
    localStorage.setItem('toast_toss_crumbs', String(this.crumbs));
    this._saveShopOwned();
    this.gameUI.setCurrency(this.crumbs);
    this.gameUI.showShop(this.shopOwned, this.crumbs, `${item.name} unlocked!`, this.selectedSkin, this.selectedTrail);
    return true;
  }

  _loadLeaderboards() {
    try {
      const parsed = JSON.parse(localStorage.getItem('toast_toss_leaderboards') || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  _saveLeaderboards() {
    localStorage.setItem('toast_toss_leaderboards', JSON.stringify(this.leaderboards));
  }

  _normalizeUsername(value) {
    return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 18);
  }

  _usernameKey(value) {
    return this._normalizeUsername(value).toLowerCase();
  }

  _normalizeLeaderboardEntries(entries) {
    const bestByUsername = new Map();
    for (const entry of Array.isArray(entries) ? entries : []) {
      const username = this._normalizeUsername(entry?.username || 'Guest');
      const time = Number(entry?.time);
      const key = this._usernameKey(username);
      if (!key || !Number.isFinite(time) || time <= 0) continue;
      const existing = bestByUsername.get(key);
      if (!existing || time < existing.time) bestByUsername.set(key, { username, time });
    }
    return [...bestByUsername.values()]
      .sort((a, b) => a.time - b.time || a.username.localeCompare(b.username));
  }

  _recordLeaderboardTime(levelIndex, time) {
    const key = String(levelIndex);
    const existing = Array.isArray(this.leaderboards[key]) ? this.leaderboards[key] : [];
    const entries = this._normalizeLeaderboardEntries(existing);
    const current = entries.find((entry) => this._usernameKey(entry.username) === this._usernameKey(this.username));
    if (current) {
      if (time < current.time) current.time = time;
    } else {
      entries.push({ username: this.username, time });
    }
    entries.sort((a, b) => a.time - b.time || a.username.localeCompare(b.username));
    this.leaderboards[key] = entries.slice(0, 100);
    this._saveLeaderboards();
    return this.leaderboards[key];
  }

  async _showLeaderboard() {
    if (!this.lastWinData) return;
    this.leaderboardOpen = true;
    this.leaderboardFromLevelSelect = null;
    if (this.gameMode === 'ENDLESS') {
      await this._showEndlessLeaderboard();
      return;
    }
    if (this.gameMode === 'CUSTOM') {
      await this._showCustomLeaderboard();
      return;
    }
    let entries;
    let remoteLoaded = false;
    let onlineLoaded = false;

    if (this.onlineLeaderboard.enabled && this.gameMode === 'STORY') {
      try {
        await this.onlineSubmission;
        entries = await this.onlineLeaderboard.getLeaderboard(this.levelIndex);
        remoteLoaded = true;
        onlineLoaded = true;
      } catch (error) {
        this.onlineLeaderboardError = error;
      }
    }

    // Prefer PlayFab's remote leaderboard. It is read using a session ticket,
    // while writes are accepted only by the server-side CloudScript handler.
    if (!remoteLoaded && this.playFabStore.enabled) {
      try {
        entries = await this.playFabStore.getLeaderboard(this.levelIndex);
        remoteLoaded = true;
      } catch (error) {
        this.playFabError = error;
      }
    }

    if (!remoteLoaded && this.cloudStore.enabled && this.cloudStore.hasProfile) {
      try {
        entries = await this.cloudStore.getLeaderboard(this.levelIndex);
        remoteLoaded = true;
      } catch {
        entries = null;
      }
    }

    // Do not silently write a local score when PlayFab is configured: that
    // would make the protected leaderboard bypassable during an outage.
    if (!remoteLoaded) {
      entries = this.playFabStore.enabled
        ? []
        : this._recordLeaderboardTime(this.levelIndex, this.finalTime);
    }
    if (!this.leaderboardOpen) return;
    const sourceLabel = onlineLoaded
      ? 'Global'
      : remoteLoaded
      ? (this.playFabStore.enabled ? 'Global Ã‚Â· PlayFab' : 'Cloud leaderboard')
      : this.playFabStore.enabled
        ? 'Secure leaderboard unavailable'
        : 'Local Ã‚Â· This device';
    this.gameUI.showLeaderboard({
      levelName: this.level.name,
      entries,
      playerTime: this.finalTime,
      sourceLabel,
      onGhost: onlineLoaded ? (entry, mode) => this._raceLeaderGhost(entry, mode) : null,
    });
  }

  // A community level's board; the level's submit is awaited inside
  // getLeaderboard so the player's new time is already on it.
  async _showCustomLeaderboard() {
    let entries = [];
    let sourceLabel = 'Global';
    try {
      entries = await this.customContext.getLeaderboard();
    } catch {
      sourceLabel = 'Leaderboard unavailable';
    }
    if (!this.leaderboardOpen) return;
    this.gameUI.showLeaderboard({
      levelName: this.level.name,
      entries,
      playerTime: this.finalTime,
      sourceLabel,
      onGhost: (entry, mode) => this._raceLeaderGhost(entry, mode),
    });
  }

  // A cleared story level's board, opened from its Ã°Å¸Ââ€  on the level select, so
  // players can look at the times and ghosts without beating it again. Back
  // returns to the level select; a ghost button loads the level with it.
  async _showLevelBoard(levelIndex) {
    const level = LEVELS[levelIndex];
    if (!level) return;
    this.leaderboardOpen = true;
    this.leaderboardFromLevelSelect = levelIndex;
    this.levelSelectOpen = false;
    const playerTime = Number(this.bestTimes[`level_${levelIndex}`]) || 0;
    let entries = null;
    let sourceLabel = 'Local Ã‚Â· This device';
    if (this.onlineLeaderboard.enabled) {
      try {
        entries = await this.onlineLeaderboard.getLeaderboard(levelIndex);
        sourceLabel = 'Global';
      } catch (error) {
        this.onlineLeaderboardError = error;
      }
    }
    if (!entries) {
      const local = this.leaderboards[String(levelIndex)];
      entries = this._normalizeLeaderboardEntries(Array.isArray(local) ? local : []);
    }
    if (!this.leaderboardOpen || this.leaderboardFromLevelSelect !== levelIndex) return;
    this.gameUI.showLeaderboard({
      levelName: level.name,
      entries,
      playerTime,
      sourceLabel,
      backLabel: 'Back',
      onGhost: sourceLabel === 'Global'
        ? (entry, mode) => this._raceLeaderGhost(entry, mode, levelIndex)
        : null,
    });
  }

  // A board entry's ghost buttons: mode 'race' retries the level against that
  // run's ghost, 'watch' replays the run on a loop until the player clicks to
  // race it. storyIndex: set when the board was opened from the level select,
  // which loads that story level instead of retrying the current one.
  async _raceLeaderGhost(entry, mode = 'race', storyIndex = null) {
    const board = storyIndex !== null ? `s${storyIndex}` : this._currentBoard();
    if (!board || !entry?.ghost) return;
    let frames, skin;
    try {
      ({ frames, skin } = await this.onlineLeaderboard.getGhost(board, entry.ghost));
    } catch (error) {
      this.gameUI.leaderboardSubtitle.textContent = error.message;
      return;
    }
    if (!this.leaderboardOpen || !frames?.length) return;
    const name = `${entry.username} ${formatTime(entry.time)}s`;
    this.leaderGhost = { board, frames, name, skin };
    this.leaderboardOpen = false;
    this.leaderboardFromLevelSelect = null;
    this.gameUI.hideLeaderboard();
    if (storyIndex !== null) this._loadLevel(storyIndex, 'STORY');
    else this.gameUI.onRetry();
    if (mode === 'watch') this._startGhostWatch(entry.username);
  }

  // The replay runs on the normal attempt timer: the start toaster fires (so
  // movers start their cycle as in the recorded run), the player's toast is
  // hidden and the ghost is drawn by _drawLeaderGhost as usual.
  _startGhostWatch(username) {
    if (!this.leaderGhost || !this.toast) return;
    this._fireStartToaster();
    this.toast.hidden = true;
    this.pull = null;
    this.ghostWatch = { username };
    this.gameUI.setHint(`Watching ${username}'s run Ã‚Â· click to race it`, true);
  }

  _updateGhostWatch() {
    const frames = this.leaderGhost?.frames;
    if (!frames?.length || this.leaderGhost.board !== this._currentBoard()) {
      this._endGhostWatch();
      return;
    }
    const elapsed = this.levelStartTime != null ? this.runElapsedMs : 0;
    const lastAt = frames[frames.length - 1][0];
    const pose = ghostPose(frames, Math.min(elapsed, lastAt));
    if (pose) {
      const maxCamX = Math.max(0, (this.level.goal.x + this.level.goal.w / 2) - this.logicalW / 2);
      this.camX = lerp(this.camX, clamp(pose.x - this.logicalW * 0.5, 0, maxCamX), CAM_LERP_STEP);
    }
    // Hold on the finish for a moment, then play the run again; it loops
    // until the player clicks to race it (_beginAim Ã¢â€ â€™ _endGhostWatch).
    if (elapsed > lastAt) {
      this.timerRunning = false;
      this.gameUI.setTimer(formatTime(lastAt / 1000));
      if (elapsed > lastAt + 1500) {
        const { username } = this.ghostWatch;
        this.gameUI.onRetry();
        this._startGhostWatch(username);
      }
    }
  }

  // Ends the replay (or skips it): the level restarts with the ghost to race.
  _endGhostWatch() {
    if (!this.ghostWatch) return;
    this.ghostWatch = null;
    this.gameUI.onRetry();
  }

  _hideLeaderboard() {
    this.leaderboardOpen = false;
    if (this.leaderboardFromLevelSelect != null) {
      this.leaderboardFromLevelSelect = null;
      this.gameUI.hideLeaderboard();
      this._showLevelSelect();
      return;
    }
    this.gameUI.showWinAgain();
  }

  _startWinSuction() {
    // If the first successful release reaches the goal directly, still show
    // the goal tutorial before the result and currency notes.
    if (this.levelIndex === 0 && this.tutorialStep === 4) {
      this.tutorialStep = 5;
    }
    this.won = true;
    this.audioManager.playSound('goal');
    this.winProgress = 0;
    this.winResultShown = false;
    this.winStart = { x: this.toast.x, y: this.toast.y };
    this.winTarget = {
      x: this.level.goal.x + this.level.goal.w / 2,
      y: this.level.goal.y + this.level.goal.h * 0.4,
    };
    this.toast.winScale = 1;
    this.toast.winOpacity = 1;
    this.toast.hidden = false;
    this.toast.settling = false;
    this.toast.vx = 0;
    this.toast.vy = 0;
    this.toast.angVel = 0;
    this.toast.resting = true;
    this.pull = null;
    this.timerRunning = false;
    // Whole milliseconds, truncated (time-format.js): this exact value is what
    // the HUD, result screen, best times and every leaderboard show.
    this.finalTime = Math.floor(this.runElapsedMs) / 1000;
    this.gameUI.setTimer(formatTime(this.finalTime));
    if (this.gameMode === 'RACE') {
      this.race.onFinish(this.finalTime);
      this._submitRaceClear(this.levelIndex, this.finalTime);
    }
  }

  // Race levels are story levels, so a race clear counts like a story one:
  // personal best, local board and the global board (with its ghost and rank
  // rewards, each still paid once). Only times that beat the saved best are
  // sent, so a race doesn't post every attempt. Races on community levels
  // (levelIndex -1) post nothing.
  _submitRaceClear(levelIndex, time) {
    if (!Number.isInteger(levelIndex) || levelIndex < 0) return;
    const levelKey = `level_${levelIndex}`;
    const previousBest = Number(this.bestTimes[levelKey]);
    if (Number.isFinite(previousBest) && previousBest > 0 && time >= previousBest) return;
    this.bestTimes[levelKey] = time;
    localStorage.setItem('toast_toss_best_times', JSON.stringify(this.bestTimes));
    this._recordLeaderboardTime(levelIndex, time);
    if (!this.onlineLeaderboard.enabled) return;
    this.onlineLeaderboard.submit({
      levelIndex,
      time,
      ghostFrames: this.ghostRecorder.frames.slice(),
    }).then((result) => {
      void refreshPodium();
      if (this.cloudStore.enabled) return;
      const { amount, message } = claimRankReward(`s${levelIndex}`, result?.rank, result?.players);
      if (!amount) return;
      this._addCrumbs(amount);
      this.race?._flash?.(message);
    }).catch(() => {
      // Offline or a run that failed the ghost check: the local best still counts.
    });
  }

  // Races retry straight from the toaster after every clear.
  _resetRaceAttempt() {
    this.won = false;
    this.toast.hidden = false;
    this.toast.winScale = 1;
    this.toast.winOpacity = 1;
    this._respawn();
  }

  _startBurnAnimation() {
    this._startDeathAnimation('burn');
  }

  // While the Baron fight is on, lock the camera onto the arena.
  _bossCamTarget(fallback) {
    const boss = this.boss;
    if (!boss?.active || boss.defeated || !boss.arena) return fallback;
    const { x, w } = boss.arena;
    if (this.logicalW >= w) return x + w / 2 - this.logicalW / 2;
    return clamp(fallback, x, x + w - this.logicalW);
  }

  _startBreadcutterDeath() {
    this._startDeathAnimation('saw');
  }

  _startHazardDeathAnimation(deathType, deathAngle = 0) {
    this._startDeathAnimation(deathType, deathAngle);
  }

  _updateDeathKnife() {
    const toast = this.toast;
    const knife = toast?.deathKnife;
    if (!knife || toast.deathType !== 'knife' || !toast.burning) return;

    const progress = clamp(1 - this.burnTimer / Math.max(0.001, toast.deathDuration || 1), 0, 1);
    if (progress >= 0.48) {
      const knives = this.level?.breadcutterRoom?.knives;
      const index = knives?.indexOf(knife) ?? -1;
      if (index >= 0) knives.splice(index, 1);
      toast.deathKnife = null;
      return;
    }

    // Keep the actual rain-knife object moving through the toast during the cut.
    const cutProgress = clamp(progress / 0.43, 0, 1);
    // Keep the blade on the exact vertical axis where it first struck. The
    // toast can drift during the death animation, but the cut itself must not
    // slide toward the slice's center.
    knife.x = Number.isFinite(toast.deathCutX) ? toast.deathCutX : knife.x;
    knife.y = toast.y + lerp(-TOAST_DISPLAY_SIZE * 0.78, TOAST_DISPLAY_SIZE * 0.52, cutProgress);
  }

  _startDeathAnimation(deathType, deathAngle = 0) {
    const toast = this.toast;
    if (!toast || toast.burning || this.ghostWatch) return;

    toast.burning = true;
    toast.deathType = deathType;
    toast.deathAngle = Number.isFinite(deathAngle) ? deathAngle : 0;
    toast.deathDuration = deathType === 'burn' ? 1 : 0.9;
    this.burnTimer = toast.deathDuration;
    if (deathType === 'burn') this.audioManager.playBurnSfx();
    else if (deathType === 'saw') this.audioManager.playSawCutSfx();
    else this.audioManager.playDeathSfx(deathType);

    const spinDirection = Math.random() < 0.5 ? -1 : 1;
    if (deathType === 'burn') {
      toast.vx = (Math.random() - 0.5) * 200;
      toast.vy = -600;
      toast.angVel = spinDirection * 15;
    } else if (deathType === 'saw') {
      // A spinning cutter shears the slice apart and kicks the two halves away.
      toast.vx = spinDirection * (150 + Math.random() * 100);
      toast.vy = -300;
      toast.angVel = spinDirection * 7;
    } else if (deathType === 'squish') {
      // Flattened in place; stars circle the pancake.
      toast.vx = 0;
      toast.vy = 0;
      toast.angVel = 0;
      toast.deathDuration = 1.1;
      this.burnTimer = toast.deathDuration;
    } else if (deathType === 'stone') {
      // Turned to stone by the Graubrot Golem's glare: drops like a rock.
      toast.vx = 0;
      toast.vy = 0;
      toast.angVel = 0;
      toast.deathDuration = 1.1;
      this.burnTimer = toast.deathDuration;
    } else if (deathType === 'knock') {
      // Flipped up and away in a clean arc, tumbling end over end.
      const dir = deathAngle >= 0 ? 1 : -1;
      toast.vx = dir * 260;
      toast.vy = -620;
      toast.angVel = dir * 14;
      toast.deathDuration = 1.1;
      this.burnTimer = toast.deathDuration;
    } else if (deathType === 'fork') {
      // The fork catches the toast, jolting it before it tumbles away.
      toast.vx = Math.sin(toast.deathAngle) * 170 + (Math.random() - 0.5) * 50;
      toast.vy = -420;
      toast.angVel = spinDirection * 9;
    } else {
      // Hold the slice steady long enough to read the knife's downward stroke;
      // the separated pieces still tumble as gravity takes over.
      toast.vx = (Math.random() - 0.5) * 36;
      toast.vy = -100;
      toast.angVel = spinDirection * 1.2;
    }

    toast.resting = false;
    toast.settling = false;
    toast.onGround = false;
    this.pull = null;
  }

  async _showWinBanner() {
    // Editor playtests are deliberately isolated from progression, rewards,
    // leaderboards, and cloud saves.
    if (this.gameMode === 'EDITOR') {
      this.lastWinData = {
        finalTime: this.finalTime,
        bestTime: this.finalTime,
        targetTime: this.level.targetTime,
        rewardText: 'Playtest complete Ã‚Â· no progress recorded',
      };
      this.gameUI.showWin(this.lastWinData);
      return;
    }
    if (this.gameMode === 'CUSTOM') {
      const winData = {
        finalTime: this.finalTime,
        bestTime: this.finalTime,
        targetTime: this.level.targetTime,
        rewards: [],
        get rewardText() { return this.rewards.join(' Ã‚Â· '); },
      };
      this.lastWinData = winData;
      const addLateReward = (amount, message) => this._addLateWinReward(winData, amount, message);
      const addNote = (message) => this._addWinNote(winData, message);
      const ghostFrames = this.ghostRecorder.frames.slice();
      winData.rewards.unshift(this.customContext?.onWin?.(this.finalTime, addLateReward, ghostFrames, addNote) || 'Level cleared!');
      this.gameUI.showWin(winData);
      // Published community levels open their board (with the Like button)
      // on top of the result after the first clear of a play.
      if (this.customContext?.showBoardAfterWin?.()) this._showLeaderboard();
      return;
    }

    this._awardAchievementsForClear();
    if (this.gameMode === 'STORY' && this._isSuperHardStory()) this._recordSuperHardClear(this.levelIndex);
    if (this.gameMode === 'STORY' && this.levelIndex === LEVELS.length - 1) this._unlockSuperHard();

    // Use the time recorded exactly when the toast hit the goal.
    const finalTime = this.finalTime;
    const levelKey = `level_${this.levelIndex}`;
    // rewardText follows rewards, so a rank reward that arrives later (below)
    // shows up on this result screen too.
    const winData = {
      finalTime,
      bestTime: finalTime,
      targetTime: this.level.targetTime,
      rewards: [],
      get rewardText() { return this.rewards.join(' Ã‚Â· '); },
    };

    // Sent in the background; the leaderboard screen waits for it before
    // reading, so the player's own new time is already on the board.
    // The answer carries the player's rank, which can earn a rank-tier reward
    // (rewards.js) once it arrives. Crumbs are server-owned with Supabase on.
    const levelIndex = this.levelIndex;
    this.onlineSubmission = this.onlineLeaderboard.enabled && this.gameMode === 'STORY'
      ? this.onlineLeaderboard.submit({
        levelIndex,
        time: finalTime,
        ghostFrames: this.ghostRecorder.frames.slice(),
      }).then((result) => {
        void refreshPodium();
        if (this.cloudStore.enabled) return;
        const { amount, message } = claimRankReward(`s${levelIndex}`, result?.rank, result?.players);
        this._addLateWinReward(winData, amount, message);
      }).catch((error) => {
        this.onlineLeaderboardError = error;
        // A top time whose run failed its check: say why it isn't on the board.
        if (error?.status === 422) this._addWinNote(winData, error.message);
      })
      : null;

    // PlayFab accepts completions only through the server-side CloudScript
    // handler. The browser never sends, receives, or needs the PlayFab secret.
    this.playFabSubmission = null;
    if (this.playFabStore.enabled) {
      try {
        this.playFabSubmission = await this.playFabStore.submitLevelCompletion({
          levelIndex: this.levelIndex,
          time: finalTime,
          flips: this.flips,
          username: this.username,
          runId: this.levelStartTime,
        });
      } catch (error) {
        this.playFabError = error;
      }
    }

    // The cloud function calculates rewards, best-time updates, and level
    // unlocks atomically. No client-supplied crumb amount is accepted.
    if (this.cloudStore.enabled && this.cloudStore.hasProfile) {
      try {
        const result = await this.cloudStore.completeLevel(this.levelIndex, finalTime);
        this._applyCloudProfile(result);
        if (result.first_clear) winData.rewards.unshift(`First clear +${STORY_REWARDS.firstClear} crumbs`);
        winData.bestTime = Number(this.bestTimes[levelKey]);
        this.lastWinData = winData;
        this.gameUI.showWin(this.lastWinData);
        this._showFirstLevelTutorialAfterWin();
        return;
      } catch (error) {
        this.cloudError = error;
        // A temporary outage should not trap the player on the result screen;
        // continue with the existing local save path below.
      }
    }

    // Local fallback when no configured backend is available.
    const previousBest = Number(this.bestTimes[levelKey]);
    const hasPreviousBest = Number.isFinite(previousBest) && previousBest > 0;
    const isFirstCompletion = !this.completedLevels.has(levelKey);
    const isNewPersonalBest = hasPreviousBest && finalTime < previousBest;
    // Each pays once per level (rewards.js); a new personal best alone pays
    // nothing, so it can't be farmed a hundredth of a second at a time.
    const rewardMessages = [];
    let rewardTotal = 0;
    if (isFirstCompletion) {
      this.completedLevels.add(levelKey);
      this._saveCompletedLevels();
      rewardTotal += STORY_REWARDS.firstClear;
      rewardMessages.push(`First clear +${STORY_REWARDS.firstClear} crumbs`);
    }
    if (finalTime <= this.level.targetTime && claimOnce(`target:${levelKey}`)) {
      rewardTotal += STORY_REWARDS.beatTarget;
      rewardMessages.push(`Beat the dev time +${STORY_REWARDS.beatTarget} crumbs`);
    }
    this._addCrumbs(rewardTotal);
    if (!hasPreviousBest || isNewPersonalBest) {
      this.bestTimes[levelKey] = finalTime;
      localStorage.setItem('toast_toss_best_times', JSON.stringify(this.bestTimes));
    }
    if (this.levelIndex + 1 > this.maxUnlockedLevel) {
      this.maxUnlockedLevel = this.levelIndex + 1;
      // Never lower the saved value: the demo-content builds (playtest) share
      // the full game's save, where more levels may already be unlocked.
      const saved = Number.parseInt(localStorage.getItem('toast_toss_unlocked'), 10) || 0;
      localStorage.setItem('toast_toss_unlocked', String(Math.max(saved, this.maxUnlockedLevel)));
    }
    winData.rewards.unshift(...rewardMessages);
    winData.bestTime = this.bestTimes[levelKey];
    this.lastWinData = winData;
    this._recordLeaderboardTime(this.levelIndex, finalTime);
    this.gameUI.showWin(this.lastWinData);
    this._showFirstLevelTutorialAfterWin();
  }

  // Rewards that need the server's answer (rank tiers) arrive after the result
  // screen is up. The crumbs always count; the text is added to the screen if
  // it still shows that run.
  _addWinNote(winData, message) {
    winData.rewards.push(message);
    if (this.lastWinData === winData) this.gameUI.setWinRewardText(winData.rewardText);
  }

  _addLateWinReward(winData, amount, message) {
    if (!amount) return;
    this._addCrumbs(amount);
    winData.rewards.push(message);
    if (this.lastWinData === winData) this.gameUI.setWinRewardText(winData.rewardText);
  }

  // True when the level was cleared with at most one flip of the player's own.
  // The start toaster's launch counts as flip 1 (_fireStartToaster), so one
  // real flip leaves this.flips at 2.
  _isOneFlipClear() {
    return this.flips <= 2;
  }

  _awardAchievementsForClear() {
    if (this._isOneFlipClear()) this._unlockAchievement('ONE_FLIP_CLEAR');
    if (this.gameMode !== 'STORY') return;
    for (const key of STORY_CLEAR_ACHIEVEMENTS.get(this.levelIndex) || []) this._unlockAchievement(key);
    if (this.levelIndex === SUPER_HARD_CLEAR_LEVEL && this.storyDifficulty === 'superHard') {
      this._unlockAchievement('HARD_MODE_CLEAR');
    }
  }

  // Pays the achievement's crumbs and shows it the first time; asks Steam
  // every time (it ignores ones it already has, and the main process may only
  // allow an achievement after the player earned it).
  _unlockAchievement(key) {
    const achievement = ACHIEVEMENTS[key];
    if (!achievement) return;
    this.steamAchievements.unlock(STEAM_ACHIEVEMENTS[key]);
    if (!claimAchievement(key)) return;
    this._addCrumbs(achievement.crumbs);
    this.gameUI.showAchievement(achievement);
  }

  // At boot: achievements the save already earned (progress from before they
  // paid crumbs, or from the demo) are paid and sent to Steam now.
  _syncAchievements() {
    for (const [levelIndex, keys] of STORY_CLEAR_ACHIEVEMENTS) {
      if (!this.completedLevels.has(`level_${levelIndex}`)) continue;
      for (const key of keys) this._unlockAchievement(key);
    }
    if (this.completedLevels.size) this._unlockAchievement('FIRST_FLIP');
    if (this.shopOwned.burntToast) this._unlockAchievement('BURNT_TOAST');
    this._checkCursorAchievement();
    // Everything this save earned before Steam accepted it (or on another
    // machine) is sent again; Steam ignores the ones it already has.
    for (const key of earnedAchievements()) this.steamAchievements.unlock(STEAM_ACHIEVEMENTS[key]);
  }

  _checkCursorAchievement() {
    const podium = getPodium();
    if (CURSORS.some((cursor) => cursor.id !== 'classic' && cursor.held(podium))) {
      this._unlockAchievement('FIRST_CURSOR');
    }
  }

  _isGoalShelf(solid) {
    const goalCenterX = this.level.goal.x + this.level.goal.w / 2;
    return goalCenterX >= solid.x && goalCenterX <= solid.x + solid.w;
  }

  _showFirstLevelTutorialAfterWin() {
    if (this.levelIndex === 0 && this.tutorialStep === 5) {
      this.tutorialStep = 6;
      this.gameUI.showResultTutorial?.('Great flip! Your time and toast quality are shown here.', () => {
        this.tutorialStep = 7;
        this.gameUI.showCurrencyTutorial?.('Crumbs are your currency. Spend them in the Shop Ã¢â‚¬â€ have fun flipping!', 0);
      });
    }
  }

  // A copy of a loaded image with a CSS filter baked in, made once per
  // image + filter. Canvas filters are slow per frame (often CPU-only), so
  // filtered skins draw this copy instead of setting ctx.filter.
  _filteredImage(img, filter) {
    if (!img?.complete || !img.naturalWidth) return null;
    this.filteredImages ??= new Map();
    const key = img.src + '|' + filter;
    let copy = this.filteredImages.get(key);
    if (!copy) {
      copy = document.createElement('canvas');
      copy.width = img.naturalWidth;
      copy.height = img.naturalHeight;
      const copyCtx = copy.getContext('2d');
      copyCtx.filter = filter;
      copyCtx.drawImage(img, 0, 0);
      this.filteredImages.set(key, copy);
    }
    return copy;
  }

  // The background scaled once to the size it is drawn at on screen, so the
  // per-frame tiles are near 1:1 copies instead of downscaling the full
  // source art every frame. Rebuilt by _resize (which clears bgCache).
  _backgroundImage(img, tileW, tileH) {
    const w = Math.max(1, Math.round(tileW * this.gameScale * this.dpr));
    const h = Math.max(1, Math.round(tileH * this.gameScale * this.dpr));
    if (w >= img.naturalWidth && h >= img.naturalHeight) return img;
    if (this.bgCache?.img !== img || this.bgCache.w !== w || this.bgCache.h !== h) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const cacheCtx = canvas.getContext('2d');
      cacheCtx.imageSmoothingEnabled = true;
      cacheCtx.imageSmoothingQuality = 'high';
      cacheCtx.drawImage(img, 0, 0, w, h);
      this.bgCache = { img, w, h, canvas };
    }
    return this.bgCache.canvas;
  }

  _drawBackground(ctx) {
    const img = this.images.bg;
    if (img && img.complete && img.naturalWidth) {
      // Fit the 16:9 source to the logical viewport with no extra zoom, then
      // repeat it horizontally for the scrolling world. The added left-edge
      // line makes the mirrored ping-pong repeat meet cleanly: a normal tile
      // joins a mirrored tile on the source's right edge, and vice versa.
      const scale = Math.max(
        this.logicalW / img.naturalWidth,
        this.logicalH / img.naturalHeight,
      );
      const tileW = img.naturalWidth * scale;
      const tileH = img.naturalHeight * scale;
      const drawY = (this.logicalH - tileH) / 2;
      const parallax = 0.35;
      const offsetX = -((this.camX * parallax) % tileW);
      const firstTile = Math.floor(-offsetX / tileW) - 1;
      const lastTile = Math.ceil((this.logicalW - offsetX) / tileW) + 1;
      const source = this._backgroundImage(img, tileW, tileH);

      for (let tileIndex = firstTile; tileIndex <= lastTile; tileIndex++) {
        const x = offsetX + tileIndex * tileW;
        // Extend each tile into the next one by 105 logical pixels so the
        // repeated background has a generous, seam-proof join.
        const overlap = 105;
        const left = Math.round(x);
        const right = Math.round(x + tileW);
        const drawW = right - left + overlap;
        const mirrored = Math.abs(tileIndex) % 2 === 1;
        ctx.save();
        if (mirrored) {
          ctx.translate(left + drawW, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(source, 0, drawY, drawW, tileH);
        } else {
          ctx.drawImage(source, left, drawY, drawW, tileH);
        }
        ctx.restore();
      }
    } else {
      ctx.fillStyle = '#cfe8f5';
      ctx.fillRect(0, 0, this.logicalW, this.logicalH);
    }
  }

  _resetStoveAudioStates() {
    const elapsed = Math.max(0, this.simTime - this.stoveCycleStartTime) / 1000;
    const cycleNumber = Math.floor(elapsed / STOVE_CYCLE_DURATION);
    const cycle = elapsed - cycleNumber * STOVE_CYCLE_DURATION;
    // All stove tops share this phase clock, so track one global transition
    // token instead of watching each individual stove for state changes.
    this.stoveAudioStableToken = cycleNumber * 2 + (cycle >= 2 ? 1 : 0);
    if (cycle >= 1.5 && cycle < 2) {
      this.stoveAudioBlinkToken = cycleNumber * 2;
      this.stoveAudioBlinkTapIndex = Math.floor((cycle - 1.5) / 0.27);
    } else if (cycle >= 3.5) {
      this.stoveAudioBlinkToken = cycleNumber * 2 + 1;
      this.stoveAudioBlinkTapIndex = Math.floor((cycle - 3.5) / 0.27);
    } else {
      this.stoveAudioBlinkToken = null;
      this.stoveAudioBlinkTapIndex = -1;
    }
  }

  _updateStoveAudio() {
    if (!this.level?.stoves?.length) return;

    // Hold the stove rhythm at its first beat while the toast is still in the
    // toaster; the cycle (visuals + ticks) starts once the toast launches out.
    if (this.launchIntroActive) {
      this.stoveCycleStartTime = this.simTime;
      this.stoveAudioStableToken = NaN;
      this.stoveAudioBlinkToken = null;
      this.stoveAudioBlinkTapIndex = -1;
      return;
    }

    const elapsed = Math.max(0, this.simTime - this.stoveCycleStartTime) / 1000;
    const cycleNumber = Math.floor(elapsed / STOVE_CYCLE_DURATION);
    const cycle = elapsed - cycleNumber * STOVE_CYCLE_DURATION;
    const stableToken = cycleNumber * 2 + (cycle >= 2 ? 1 : 0);

    if (!Number.isFinite(this.stoveAudioStableToken)) {
      this.stoveAudioStableToken = stableToken;
    } else if (stableToken !== this.stoveAudioStableToken) {
      // One shared switch click per synchronized cycle transition, regardless
      // of how many stove tops are present in the level.
      this.audioManager.playStoveSwitchSfx();
      this.stoveAudioStableToken = stableToken;
    }

    let blinkWindow = -1;
    let blinkStart = 0;
    if (cycle >= 1.5 && cycle < 2) {
      blinkWindow = 0;
      blinkStart = 1.5;
    } else if (cycle >= 3.5) {
      blinkWindow = 1;
      blinkStart = 3.5;
    }

    if (blinkWindow < 0) {
      this.stoveAudioBlinkToken = null;
      this.stoveAudioBlinkTapIndex = -1;
      return;
    }

    const blinkToken = cycleNumber * 2 + blinkWindow;
    if (blinkToken !== this.stoveAudioBlinkToken) {
      this.stoveAudioBlinkToken = blinkToken;
      this.stoveAudioBlinkTapIndex = -1;
    }
    // Soft taps follow the shared warning blink rather than each burner.
    const tapIndex = Math.floor((cycle - blinkStart) / 0.27);
    if (tapIndex > this.stoveAudioBlinkTapIndex) {
      this.audioManager.playStoveBlinkTap();
      this.stoveAudioBlinkTapIndex = tapIndex;
    }
  }

  _getStoveState(type) {
    const elapsed = Math.max(0, this.simTime - this.stoveCycleStartTime) / 1000;
    const cycle = elapsed % STOVE_CYCLE_DURATION;
    
    // Convert to number just in case it's a string
    const t = Number(type);

    if (t === 1) {
      if (cycle < 1.5) return 'ON';
      if (cycle >= 1.5 && cycle < 2.0) return 'BLINK';
      if (cycle >= 2.0 && cycle < 3.5) return 'OFF';
      return 'BLINK'; 
    } else {
      if (cycle < 1.5) return 'OFF';
      if (cycle >= 1.5 && cycle < 2.0) return 'BLINK';
      if (cycle >= 2.0 && cycle < 3.5) return 'ON';
      return 'BLINK'; 
    }
  }

  _drawStove(ctx, stove) {
    const x = stove.x - this.camX;
    // Adjusted the offset so the toast sits perfectly on the hotplate instead of sinking too low
    const visualY = stove.y - 8; 
    const state = this._getStoveState(stove.type);
    
    let img = state === 'ON' ? this.images.stoveOn : this.images.stoveOff;
    
    if (state === 'BLINK') {
      const ms = performance.now();
      img = (ms % 300 < 150) ? this.images.stoveOn : this.images.stoveOff;
    }
    
    if (img && img.complete && img.naturalWidth > 0) {
      // Set to exactly 120 to perfectly fit 2 grid cells (2 * 60) per stove
      const pieceW = 120; 
      const pieceH = 120; 
      
      let curX = x;
      const targetEndX = x + stove.w;
      while (curX < targetEndX) {
        const drawW = Math.min(pieceW, targetEndX - curX);
        ctx.drawImage(img, 0, 0, (drawW / pieceW) * 512, 512, curX - 0.5, visualY, drawW + 1, pieceH);
        curX += drawW;
      }
    } else {
      ctx.fillStyle = state === 'ON' ? '#ff4400' : (state === 'BLINK' ? '#ffaa00' : '#444');
      ctx.fillRect(x, visualY, stove.w, stove.h);
    }
  }

  _drawPlatform(ctx, plat) {
    const x = plat.x - this.camX;
    // Adjusted the offset so the toast sits perfectly on the top surface of the shelf
    const visualY = plat.y - 3; 
    const img = this.images.shelf;

    if (img && img.complete && img.naturalWidth > 0) {
      const scale = 56 / 256;
      const pieceW = 256 * scale;
      const pieceH = 512 * scale;

      // Draw left with slight sub-pixel overlap
      ctx.drawImage(img, 0, 0, 256, 512, x, visualY, pieceW + 0.5, pieceH);
      
      // Draw middle
      let curX = x + pieceW;
      const targetEndX = x + plat.w - pieceW;
      while (curX < targetEndX) {
        const drawW = Math.min(pieceW, targetEndX - curX);
        ctx.drawImage(img, 256, 0, (drawW / pieceW) * 256, 512, curX - 0.5, visualY, drawW + 1, pieceH);
        curX += drawW;
      }

      // Draw right with slight sub-pixel overlap
      ctx.drawImage(img, 512, 0, 256, 512, x + plat.w - pieceW - 0.5, visualY, pieceW + 0.5, pieceH);
    } else {
      ctx.fillStyle = '#c8955a';
      ctx.fillRect(x, visualY, plat.w, plat.h);
      ctx.strokeStyle = 'rgba(60,35,10,0.5)';
      ctx.lineWidth = 3;
      this._roundRect(ctx, x, visualY, plat.w, plat.h, 8);
      ctx.stroke();
    }
  }

  // Honey wall: same column/hitbox as a wardrobe, drawn as a glossy slab of
  // honey with a rounded top blob and slow drips running off the bottom.
  _drawHoneyWall(ctx, wall) {
    const x = wall.x - this.camX;
    const y = wall.y;
    const w = wall.w;
    const h = Math.max(WARDROBE_PANEL_HEIGHT, wall.h);
    const time = performance.now() / 1000;
    wall.wobble = Math.max(0, (wall.wobble || 0) - 0.04);
    const squish = 1 + Math.sin(time * 18) * 0.05 * wall.wobble;

    ctx.save();
    ctx.translate(x + w / 2, y + h);
    ctx.scale(squish, 2 - squish);
    ctx.translate(-(x + w / 2), -(y + h));

    const body = new Path2D();
    const r = w / 2;
    body.moveTo(x, y + r);
    body.arc(x + r, y + r * 0.9, r, Math.PI, 0);
    body.lineTo(x + w, y + h);
    // Wavy drip line along the bottom edge.
    const drips = [0.2, 0.55, 0.85];
    for (let i = drips.length - 1; i >= 0; i--) {
      const dx = x + w * drips[i];
      const len = 8 + 6 * Math.sin(time * 1.3 + i * 2.1 + wall.x * 0.01);
      body.quadraticCurveTo(dx + 7, y + h, dx + 4, y + h + len * 0.6);
      body.arc(dx, y + h + len * 0.6, 4, 0, Math.PI);
      body.quadraticCurveTo(dx - 7, y + h, dx - 12, y + h);
    }
    body.lineTo(x, y + h);
    body.closePath();

    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#c86f05');
    grad.addColorStop(0.35, '#f6a91c');
    grad.addColorStop(0.65, '#ffc93d');
    grad.addColorStop(1, '#d27a08');
    ctx.fillStyle = grad;
    ctx.fill(body);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#6b3505';
    ctx.stroke(body);

    // Glossy highlight streak and a few trapped bubbles.
    ctx.fillStyle = 'rgba(255, 244, 190, 0.7)';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.3, y + r + (h - r) * 0.4, 4, Math.max(8, (h - r) * 0.35), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 236, 160, 0.55)';
    for (let i = 0; i < Math.floor(h / 70) + 1; i++) {
      const by = y + r + ((i * 53 + time * 6) % Math.max(1, h - r));
      ctx.beginPath();
      ctx.arc(x + w * (0.6 + 0.15 * Math.sin(i * 1.7)), by, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawWardrobe(ctx, wardrobe) {
    const isColumnGello = wardrobe.isGello;
    let body = isColumnGello ? this.images.gelloWall : this.images.wardrobe;
    let top = isColumnGello ? this.images.gelloWallTop : this.images.wardrobeTop;
    let honeySquish = 1;
    if (wardrobe.isHoney) {
      body = this.images.honeyWall;
      top = this.images.honeyWallTop;
      if (!body || !body.complete || !body.naturalWidth) {
        this._drawHoneyWall(ctx, wardrobe);
        return;
      }
      // Keep the sticky wobble on contact.
      wardrobe.wobble = Math.max(0, (wardrobe.wobble || 0) - 0.04);
      honeySquish = 1 + Math.sin(performance.now() / 1000 * 18) * 0.05 * wardrobe.wobble;
    }
    const x = wardrobe.x - this.camX;
    const bouncePulse = isColumnGello ? clamp(wardrobe.bouncePulse || 0, 0, 1) : 0;
    const capHeight = WARDROBE_PANEL_HEIGHT * WARDROBE_PANEL_COUNT;
    const bodyHeight = Math.max(WARDROBE_PANEL_HEIGHT, wardrobe.h);
    const panelHeight = bodyHeight / Math.max(1, Math.round(bodyHeight / WARDROBE_PANEL_HEIGHT));
    const panelCount = Math.max(1, Math.round(bodyHeight / panelHeight));
    // The generated wardrobe files have transparent side padding. Crop to the
    // centered artwork so a one-cell world object still fills its one-cell
    // collision column instead of looking half-width.
    const bodyWidth = WARDROBE_WIDTH;
    const leftRatio = (wardrobe.isHoney || isColumnGello) ? HONEY_SOURCE_LEFT_RATIO : WARDROBE_SOURCE_LEFT_RATIO;
    const widthRatio = (wardrobe.isHoney || isColumnGello) ? HONEY_SOURCE_WIDTH_RATIO : WARDROBE_SOURCE_WIDTH_RATIO;
    const bodySourceLeft = body ? body.naturalWidth * leftRatio : 0;
    const bodySourceWidth = body ? body.naturalWidth * widthRatio : 0;
    const bodySourcePanelHeight = body ? body.naturalHeight / WARDROBE_PANEL_COUNT : 0;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = this.smoothingQuality;
    if (honeySquish !== 1) {
      const cx = x + WARDROBE_WIDTH / 2;
      const by = wardrobe.y + bodyHeight;
      ctx.translate(cx, by);
      ctx.scale(honeySquish, 2 - honeySquish);
      ctx.translate(-cx, -by);
    }
    if (bouncePulse > 0) {
      const horizontalImpact = Math.abs(wardrobe.bounceNx || 0) >= Math.abs(wardrobe.bounceNy || 0);
      const squash = 1 - bouncePulse * 0.22;
      const stretch = 1 + bouncePulse * 0.12;
      const cx = x + WARDROBE_WIDTH / 2;
      const cy = wardrobe.y + bodyHeight / 2;
      ctx.translate(cx, cy);
      ctx.scale(horizontalImpact ? squash : stretch, horizontalImpact ? stretch : squash);
      ctx.translate(-cx, -cy);
    }

    // The cap is a rear layer: draw it first so the wardrobe body covers its
    // lower edge and the two black outlines do not stack into a thick seam.
    if (top && top.complete && top.naturalWidth > 0) {
      const topSourceLeft = top.naturalWidth * leftRatio;
      const topSourceWidth = top.naturalWidth * widthRatio;
      ctx.drawImage(
        top,
        topSourceLeft, 0, topSourceWidth, top.naturalHeight,
        x, wardrobe.y - capHeight + WARDROBE_TOP_OFFSET, bodyWidth, capHeight,
      );
    } else {
      ctx.fillStyle = '#c78038';
      ctx.beginPath();
      ctx.moveTo(x + bodyWidth * 0.18, wardrobe.y + WARDROBE_TOP_OFFSET);
      ctx.lineTo(x + bodyWidth * 0.82, wardrobe.y + WARDROBE_TOP_OFFSET);
      ctx.lineTo(x + bodyWidth, wardrobe.y - WARDROBE_TOP_VISIBLE_HEIGHT + WARDROBE_TOP_OFFSET);
      ctx.lineTo(x, wardrobe.y - WARDROBE_TOP_VISIBLE_HEIGHT + WARDROBE_TOP_OFFSET);
      ctx.closePath();
      ctx.fill();
    }

    if (body && body.complete && body.naturalWidth > 0) {
      // Like the shelf sprite, use the end panels once and repeat only the
      // middle panel. This keeps the handle at the top and rounded foot at the
      // bottom while allowing the wardrobe to grow to the requested height.
      // Honey art has transparent rows above/below its outline; crop them so
      // the drawn slab ends exactly at the hitbox's top and bottom.
      const srcTop = (wardrobe.isHoney || isColumnGello) ? body.naturalHeight * HONEY_SOURCE_TOP_RATIO : 0;
      const srcBottom = (wardrobe.isHoney || isColumnGello) ? body.naturalHeight * HONEY_SOURCE_BOTTOM_RATIO : body.naturalHeight;
      const srcPanelH = (srcBottom - srcTop) / WARDROBE_PANEL_COUNT;
      // Panels land on fractional screen rows once the view is scaled, and
      // smoothing fades each slice's edge rows, which left a thin see-through
      // line at every join. Like the shelf, let each panel run a little past
      // its bottom (taking the matching source rows, so nothing stretches);
      // the next panel is drawn over that overlap.
      const overlap = 2;
      const srcOverlap = overlap * srcPanelH / panelHeight;
      for (let panel = 0; panel < panelCount; panel++) {
        const sourcePanel = panel === 0 ? 0 : panel === panelCount - 1 ? 2 : 1;
        const isLast = panel === panelCount - 1;
        const sy = srcTop + sourcePanel * srcPanelH;
        const extraSrc = isLast ? 0 : Math.min(srcOverlap, srcBottom - (sy + srcPanelH));
        const extraDst = extraSrc * panelHeight / srcPanelH;
        ctx.drawImage(
          body,
          bodySourceLeft, sy,
          bodySourceWidth, srcPanelH + extraSrc,
          x, wardrobe.y + panel * panelHeight,
          bodyWidth, panelHeight + extraDst,
        );
      }
    } else {
      ctx.fillStyle = '#b86d2e';
      ctx.fillRect(x, wardrobe.y, bodyWidth, bodyHeight);
      ctx.strokeStyle = '#4a2b19';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, wardrobe.y, bodyWidth, bodyHeight);
    }
    ctx.restore();
  }

  _drawGelloBlock(ctx, gello) {
    const img = this.images.gelloBlock;
    const x = gello.x - this.camX;
    const y = gello.y;
    const pulse = clamp(gello.bouncePulse || 0, 0, 1);
    ctx.save();
    if (pulse > 0) {
      const horizontalImpact = Math.abs(gello.bounceNx || 0) >= Math.abs(gello.bounceNy || 0);
      const squash = 1 - pulse * 0.22;
      const stretch = 1 + pulse * 0.12;
      const cx = x + gello.w / 2;
      const cy = y + gello.h / 2;
      ctx.translate(cx, cy);
      ctx.scale(horizontalImpact ? squash : stretch, horizontalImpact ? stretch : squash);
      ctx.translate(-cx, -cy);
    }
    if (img?.complete && img.naturalWidth) {
      // The block art is about 2:1. Stretching it over a long pit squashed
      // it, so the two ends keep the art's proportions and only the plain
      // middle is stretched.
      const sx = img.naturalWidth * GELLO_BLOCK_SOURCE_X;
      const sy = img.naturalHeight * GELLO_BLOCK_SOURCE_Y;
      const sw = img.naturalWidth * GELLO_BLOCK_SOURCE_W;
      const sh = img.naturalHeight * GELLO_BLOCK_SOURCE_H;
      const dy = y - 2;
      const dh = gello.h + 4;
      const capSource = sw * GELLO_BLOCK_CAP_RATIO;
      const cap = Math.min(capSource * (dh / sh), gello.w / 2);
      const middle = gello.w - cap * 2;
      ctx.drawImage(img, sx, sy, capSource, sh, x, dy, cap, dh);
      if (middle > 0) {
        ctx.drawImage(img, sx + capSource, sy, sw - capSource * 2, sh, x + cap - 0.5, dy, middle + 1, dh);
      }
      ctx.drawImage(img, sx + sw - capSource, sy, capSource, sh, x + gello.w - cap, dy, cap, dh);
    } else {
      ctx.fillStyle = '#f0002d';
      ctx.fillRect(x, y, gello.w, gello.h);
      ctx.strokeStyle = '#21000a';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, gello.w, gello.h);
    }
    ctx.restore();
  }

  _drawGelloImpact(ctx, gello) {
    const pulse = clamp(gello.bouncePulse || 0, 0, 1);
    if (pulse <= 0) return;
    const progress = 1 - pulse;
    const x = (gello.bounceX ?? (gello.x + gello.w / 2)) - this.camX;
    const y = gello.bounceY ?? (gello.y + gello.h / 2);
    const radius = 5 + progress * Math.min(24, Math.max(gello.w, gello.h) * 0.22);
    ctx.save();
    ctx.globalAlpha = pulse * 0.8;
    ctx.strokeStyle = '#e9fff3';
    ctx.lineWidth = 2 + pulse;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#8fffd2';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawDrawerSlider(ctx, drawer) {
    const horizontal = drawer.axis === 'H';
    const img = horizontal ? this.images.drawerSlideHorizontal : this.images.drawerSlideVertical;
    const scale = 56 / 256;
    const sourceW = img?.naturalWidth || (horizontal ? 768 : 512);
    const sourceH = img?.naturalHeight || (horizontal ? 512 : 768);
    const railSpan = drawer.travel ?? drawer.sliderLength;
    const railThickness = horizontal ? sourceH * scale : sourceW * scale;
    const reverse = drawer.travelDirection === -1;
    const railStartX = horizontal ? drawer.trackX + (reverse ? -railSpan : 0) : drawer.trackX;
    const railStartY = horizontal ? drawer.trackY : drawer.trackY + (reverse ? -railSpan : 0);
    const startX = horizontal ? railStartX - this.camX : drawer.trackX - railThickness / 2 - this.camX;
    const startY = horizontal ? drawer.trackY + railThickness / 2 - sourceH * scale / 2 : railStartY;

    if (!img || !img.complete || !img.naturalWidth) {
      ctx.save();
      ctx.strokeStyle = 'rgba(80, 80, 80, 0.9)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'square';
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(startX, startY);
        ctx.lineTo(startX + railSpan, startY);
      } else {
        ctx.moveTo(startX + railThickness / 2, startY);
        ctx.lineTo(startX + railThickness / 2, startY + railSpan);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = this.smoothingQuality;
    if (horizontal) {
      const cap = 152 * scale;
      const middleSource = 464;
      // The run length is travel between cap centers, so the complete rail
      // extends half a cap beyond each endpoint.
      const middleTarget = Math.max(0, railSpan - cap);
      const drawY = drawer.trackY - railThickness / 2;
      const drawStartX = startX - cap / 2;
      ctx.drawImage(img, 0, 0, 152, sourceH, drawStartX, drawY, cap, railThickness);
      if (middleTarget > 0) {
        ctx.drawImage(img, 152, 0, middleSource, sourceH, drawStartX + cap, drawY, middleTarget, railThickness);
      }
      ctx.drawImage(img, 616, 0, 152, sourceH, drawStartX + cap + middleTarget, drawY, cap, railThickness);
    } else {
      const cap = 150 * scale;
      const middleSource = 468;
      const middleTarget = Math.max(0, railSpan - cap);
      const drawX = startX;
      const drawStartY = startY - cap / 2;
      ctx.drawImage(img, 0, 0, sourceW, 150, drawX, drawStartY, railThickness, cap);
      if (middleTarget > 0) {
        ctx.drawImage(img, 0, 150, sourceW, middleSource, drawX, drawStartY + cap, railThickness, middleTarget);
      }
      ctx.drawImage(img, 0, 618, sourceW, 150, drawX, drawStartY + cap + middleTarget, railThickness, cap);
    }
    ctx.restore();
  }

  _drawDrawer(ctx, drawer) {
    const img = this.images.drawer;
    const scale = 56 / 256;
    const drawW = 768 * scale;
    const drawH = 512 * scale;
    // Center the actual drawer face on the collision body. This deliberately
    // leaves the upper rail outside the one-cell gameplay hitbox.
    const x = drawer.x + drawer.w / 2 - DRAWER_FACE_SOURCE_CENTER_X * scale - this.camX;
    const y = drawer.y + drawer.h / 2 - DRAWER_FACE_SOURCE_CENTER_Y * scale + DRAWER_ART_Y_OFFSET;
    const surfaceY = drawer.y + DRAWER_ART_Y_OFFSET;

    if (img && img.complete && img.naturalWidth > 0) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = this.smoothingQuality;
      ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, x, y, drawW, drawH);
      ctx.restore();
    } else {
      ctx.fillStyle = '#bdbdbd';
      ctx.fillRect(drawer.x - this.camX, surfaceY, drawer.w, drawer.h);
      ctx.strokeStyle = '#272727';
      ctx.lineWidth = 3;
      ctx.strokeRect(drawer.x - this.camX, surfaceY, drawer.w, drawer.h);
    }
  }

  _drawButter(ctx, butter) {
    const x = butter.x - this.camX;
    const img = this.images.butter;

    if (img && img.complete && img.naturalWidth > 0) {
      // Keep this illustrated, hand-inked art smoothly interpolated at game scale.
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = this.smoothingQuality;

      // The source is 768x512, but its lower 128px are transparent padding.
      // Use the exact same pixel density scale as normal platforms (56 / 256).
      const scale = 56 / 256;
      const drawW = 768 * scale;
      const drawH = BUTTER_SOURCE_CROP_H * scale;

      // BBB provides the full 180px gameplay run. The art is 168px at the
      // shared density, so keep it centered with a small edge margin.
      const drawX = x + (butter.w - drawW) / 2;
      const drawY = butter.y - 3;

      ctx.drawImage(
        img,
        0, 0, img.naturalWidth, BUTTER_SOURCE_CROP_H,
        drawX, drawY, drawW, drawH,
      );
      ctx.restore();
    } else {
      ctx.fillStyle = '#ffdf58';
      this._roundRect(ctx, x, butter.y, butter.w, butter.h, 8);
      ctx.fill();
      ctx.strokeStyle = '#194f9d';
      ctx.lineWidth = 2;
      this._roundRect(ctx, x, butter.y, butter.w, butter.h, 8);
      ctx.stroke();
    }
  }

  // Knives are forks with the knife sprite (levels 41+ run them sideways).
  _drawFork(ctx, fork) {
    const img = fork.isKnife ? this.images.knife : this.images.fork;
    const x = fork.x - this.camX;
    const y = fork.y;
    const rotation = Number.isFinite(fork.rotation) ? fork.rotation : 0;

    ctx.save();
    ctx.translate(x, y);
    // The source fork points down by default. Rotate that downward direction
    // to match the direction chosen by the editor drag.
    ctx.rotate(rotation);
    ctx.shadowColor = 'rgba(20, 24, 30, 0.45)';
    ctx.shadowBlur = this.lowQuality ? 0 : 5;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -fork.w / 2, -fork.h / 2, fork.w, fork.h);
    } else {
      ctx.fillStyle = '#9ca3af';
      ctx.fillRect(-fork.w / 2, -fork.h / 2, fork.w, fork.h);
      ctx.fillStyle = '#d9e0e8';
      ctx.fillRect(-fork.w / 2, -fork.h / 2, fork.w, fork.h * 0.2);
      for (let tine = -1; tine <= 1; tine++) {
        ctx.fillRect(tine * 6 - 2, fork.h * 0.22, 4, fork.h * 0.22);
      }
    }
    ctx.restore();
  }

  // button.png shows the slab on the right edge of its cell (the wall is to
  // the right); a button on a wall to its left is the same art mirrored. A
  // pressed button slides sideways into its wall until only a sliver shows.
  _drawButton(ctx, button) {
    if (button.gone) return;
    const img = this.images.button;
    button.slide = button.pressed ? Math.min(1, (button.slide || 0) + 0.2) : 0;
    ctx.save();
    ctx.translate(button.x + button.w / 2 - this.camX, button.y + button.h / 2);
    if (button.side === 'left') ctx.scale(-1, 1);
    // Clip to the cell so the slab disappears at the wall's face.
    ctx.beginPath();
    ctx.rect(-button.w / 2, -button.h / 2, button.w, button.h);
    ctx.clip();
    ctx.translate(button.slide * 5.5, 0);
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -button.w / 2, -button.h / 2, button.w, button.h);
    } else {
      ctx.fillStyle = '#e01b0c';
      ctx.fillRect(button.w / 2 - 8, -button.h / 2 + 2, 8, button.h - 4);
    }
    ctx.restore();
  }

  // An opened barrier shrinks and fades out over a few frames. Any length:
  // barrier.png's end caps keep their size and its plain middle stretches
  // between them; a horizontal barrier is the same art turned on its side.
  _drawBarrier(ctx, barrier) {
    let alpha = 1;
    if (barrier.open) {
      barrier.fade = Math.max(0, (barrier.fade || 0) - 0.07);
      if (barrier.fade <= 0) return;
      alpha = barrier.fade;
    }
    const img = this.images.barrier;
    const thick = barrier.horizontal ? barrier.h : barrier.w;
    const long = barrier.horizontal ? barrier.w : barrier.h;
    ctx.save();
    ctx.translate(barrier.x + barrier.w / 2 - this.camX, barrier.y + barrier.h / 2);
    if (barrier.horizontal) ctx.rotate(-Math.PI / 2);
    ctx.globalAlpha *= alpha;
    ctx.scale(0.6 + 0.4 * alpha, 1);
    if (img && img.complete && img.naturalWidth > 0) {
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const srcCap = iw / 4;
      const cap = Math.min(long / 2, thick / 4);
      const x = -thick / 2;
      const top = -long / 2;
      ctx.drawImage(img, 0, srcCap, iw, ih - srcCap * 2, x, top + cap - 0.5, thick, long - cap * 2 + 1);
      ctx.drawImage(img, 0, 0, iw, srcCap, x, top, thick, cap);
      ctx.drawImage(img, 0, ih - srcCap, iw, srcCap, x, top + long - cap, thick, cap);
    } else {
      ctx.fillStyle = '#ff1a00';
      ctx.fillRect(-thick / 2, -long / 2, thick, long);
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.strokeRect(-thick / 2, -long / 2, thick, long);
    }
    ctx.restore();
  }

  _drawBreadcutter(ctx, cutter) {
    if (!this._areBreadcuttersActive()) return;
    const img = this.images.breadcutter;
    const x = cutter.x + cutter.w / 2 - this.camX;
    const y = cutter.y + cutter.h / 2;
    const rotation = Number.isFinite(cutter.rotation) ? cutter.rotation : 0;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.shadowColor = 'rgba(20, 18, 16, 0.5)';
    ctx.shadowBlur = this.lowQuality ? 0 : 5;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -cutter.w / 2, -cutter.h / 2, cutter.w, cutter.h);
    } else {
      ctx.fillStyle = '#b9bec4';
      ctx.beginPath();
      for (let tooth = 0; tooth < 24; tooth++) {
        const angle = tooth / 24 * Math.PI * 2;
        const radius = tooth % 2 ? cutter.w * 0.38 : cutter.w * 0.5;
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (tooth === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#252525';
      ctx.beginPath();
      ctx.arc(0, 0, cutter.w * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawSkyCutter(ctx) {
    const cutter = this.skyCutter;
    if (!this.level?.skyCutterEnabled || !cutter?.visible) return;
    const img = this.images.breadcutter;

    ctx.save();
    ctx.translate(cutter.x, cutter.y);
    ctx.rotate(cutter.rotation);
    ctx.shadowColor = 'rgba(20, 18, 16, 0.65)';
    ctx.shadowBlur = this.lowQuality ? 0 : 8;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -cutter.w / 2, -cutter.h / 2, cutter.w, cutter.h);
    } else {
      ctx.fillStyle = '#b9bec4';
      ctx.beginPath();
      for (let tooth = 0; tooth < 24; tooth++) {
        const angle = tooth / 24 * Math.PI * 2;
        const radius = tooth % 2 ? cutter.w * 0.38 : cutter.w * 0.5;
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (tooth === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#252525';
      ctx.beginPath();
      ctx.arc(0, 0, cutter.w * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawRoomSaws(ctx) {
    const room = this.level?.breadcutterRoom;
    if (!room?.active || !room.saws?.length) return;
    const img = this.images.breadcutter;

    for (const saw of room.saws) {
      ctx.save();
      ctx.translate(saw.x - this.camX, saw.y);
      ctx.rotate(saw.rotation);
      ctx.shadowColor = 'rgba(20, 18, 16, 0.65)';
      ctx.shadowBlur = this.lowQuality ? 0 : 7;
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, -saw.w / 2, -saw.h / 2, saw.w, saw.h);
      } else {
        ctx.fillStyle = '#b9bec4';
        ctx.beginPath();
        for (let tooth = 0; tooth < 24; tooth += 1) {
          const angle = tooth / 24 * Math.PI * 2;
          const radius = tooth % 2 ? saw.w * 0.38 : saw.w * 0.5;
          const px = Math.cos(angle) * radius;
          const py = Math.sin(angle) * radius;
          if (tooth === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#252525';
        ctx.beginPath();
        ctx.arc(0, 0, saw.w * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawDeathKnife(ctx) {
    const toast = this.toast;
    if (!toast?.burning || toast.deathType !== 'knife' || !toast.deathKnife) return;
    const progress = clamp(1 - this.burnTimer / Math.max(0.001, toast.deathDuration || 1), 0, 1);
    if (progress >= 0.48) return;

    const knife = toast.deathKnife;
    const img = this.images.knife;
    ctx.save();
    ctx.translate(knife.x - this.camX, knife.y);
    ctx.shadowColor = 'rgba(18, 12, 12, 0.6)';
    ctx.shadowBlur = this.lowQuality ? 0 : 5;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -9, -36, 18, 72);
    } else {
      ctx.fillStyle = '#d9e0e8';
      ctx.fillRect(-3, -36, 6, 52);
      ctx.fillStyle = '#503020';
      ctx.fillRect(-5, 13, 10, 20);
    }
    ctx.restore();
  }

  _drawPlate(ctx, plate) {
    if (plate.state === 'HIDDEN') return; // fully invisible

    const x = plate.x - this.camX;
    const visualY = plate.y;
    const img = this.images.plate;

    // 5 crack-progression frames laid out horizontally in a 2560x512 sheet
    const frameSize = 512;
    const frameCount = 5;
    
    // Map state to frame index and opacity
    let progress = 0;
    let alpha = 1.0;
    
    if (plate.state === 'CRACKING') {
      progress = clamp(plate.timer / 1.0, 0, 1);
    } else if (plate.state === 'FADING_OUT') {
      progress = 1.0; // fully cracked
      alpha = 1.0 - clamp(plate.timer / 0.3, 0, 1);
    } else if (plate.state === 'FADING_IN') {
      progress = 0; // pristine
      alpha = clamp(plate.timer / 0.5, 0, 1);
    } else if (plate.state === 'IDLE') {
      progress = 0;
      alpha = 1.0;
    }

    const frameIdx = Math.min(frameCount - 1, Math.round(progress * (frameCount - 1)));

    const drawW = plate.w;
    const drawH = plate.w; // 120x120 to preserve aspect ratio
    
    // The plate oval is drawn near the top of its 512x512 frame, with empty space below.
    // We match the stove's visual offset so they align perfectly when placed on the same grid Y.
    const drawY = visualY - 8;
    
    // Tiny shake once cracking, to sell the instability before it shatters
    const shakeX = (plate.state === 'CRACKING' && progress < 1) ? (Math.random() - 0.5) * 2 * progress : 0;

    ctx.save();
    ctx.globalAlpha = alpha;

    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(
        img,
        frameIdx * frameSize, 0, frameSize, frameSize,
        x + shakeX, drawY, drawW, drawH
      );
    } else {
      ctx.fillStyle = plate.state !== 'IDLE' ? '#8a8a8a' : '#e8e8e8';
      ctx.fillRect(x, visualY, plate.w, plate.h);
      ctx.strokeStyle = 'rgba(60,60,60,0.6)';
      ctx.lineWidth = 2;
      this._roundRect(ctx, x, visualY, plate.w, plate.h, 6);
      ctx.stroke();
    }
    
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  _drawGoal(ctx) {
    const g = this.level.goal;
    const x = g.x - this.camX;
    const y = g.y - 12; // Base top-surface offset
    const img = this.images.goal;
    
    const time = performance.now();
    const glow = 0.15 + 0.05 * Math.sin(time / 600);
    
    // Use synced animation values from _update
    const jumpOffset = this.toasterJumpOffset || 0;
    const stretch = this.toasterStretch || 1;
    
    // Horizontal squash is the inverse of vertical stretch to preserve volume
    const squash = 1 / stretch;

    ctx.save();
    ctx.shadowColor = `rgba(160, 30, 30, ${glow})`;
    ctx.shadowBlur = this.lowQuality ? 0 : 12;
    
    if (img && img.complete && img.naturalWidth) {
      const aspect = img.naturalWidth / img.naturalHeight;
      const baseH = g.h + 45; 
      
      const currentH = baseH * stretch;
      const currentW = (baseH * aspect) * squash;
      
      ctx.drawImage(
        img, 
        x + g.w / 2 - currentW / 2, 
        y + g.h - currentH + 28 - jumpOffset, 
        currentW, 
        currentH
      );
    } else {
      ctx.fillStyle = '#e8944a';
      ctx.fillRect(x, y + g.h - 40 - jumpOffset, g.w, 40);
    }
    ctx.restore();
  }

  _updateLauncherRecoil(dt) {
    const r = this.launcherRecoil;
    if (!r) return;
    r.vy += GRAVITY * dt;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.rot += r.angVel * dt;
    // Despawn once it has fallen (or been kicked) fully off screen.
    const margin = (this.level?.goal?.h || 60) + 80;
    const screenX = r.x - this.camX;
    if (r.y > this.logicalH + margin || screenX < -margin || screenX > this.logicalW + margin) {
      this.launcherRecoil = null;
    }
  }

  _drawStartLauncher(ctx) {
    if (!this.launcherCenter) return;
    const recoil = this.launcherRecoil;
    if (!this.launchIntroActive && !recoil) return;
    const img = this.images.goal;
    const g = this.level.goal;
    const x = (recoil ? recoil.x : this.launcherCenter.x) - this.camX;
    const y = recoil ? recoil.y : this.launcherCenter.y;
    // Match the goal toaster's exact rendered dimensions.
    const baseH = g.h + 45;
    const aspect = img && img.naturalWidth ? img.naturalWidth / img.naturalHeight : 1;
    const drawW = baseH * aspect;
    const drawH = baseH;

    ctx.save();
    ctx.translate(x, y);
    // The source art points upward through its slot; rotate it so the slot
    // faces along the current launch vector (then tumbles while recoiling).
    ctx.rotate(recoil ? recoil.rot : this.launchAimAngle + Math.PI / 2);
    ctx.globalAlpha = 0.98;
    ctx.shadowColor = 'rgba(30, 12, 12, 0.45)';
    ctx.shadowBlur = this.lowQuality ? 0 : 10;
    if (img && img.complete && img.naturalWidth) {
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    } else {
      ctx.fillStyle = '#a30e34';
      this._roundRect(ctx, -drawW / 2, -drawH / 2, drawW, drawH * 0.72, 12);
      ctx.fill();
    }
    ctx.restore();
  }

  _predictTrajectory(start, velocity, angle, angVel) {
    const points = [];
    const solids = [
      ...(this.level.platforms || []),
      ...(this.level.stoves || []),
      ...(this.level.plates || []).filter(p => !p.broken),
      ...(this.level.butters || []),
      ...(this.level.wardrobes || []),
      ...this._closedBarriers(),
      ...(this.level.gellos || []),
      ...(this.level.drawers || []),
      ...this._bossSolids(),
    ];
    const step = 1 / 60;
    let x = start.x;
    let y = start.y;
    let vx = velocity.x;
    let vy = velocity.y;
    let currentAngle = angle;
    let currentAngVel = angVel;
    let landing = null;
    let landingIndex = -1;
    const startedAscending = vy < 0;
    let apexIndex = -1;
    let highestY = start.y;

    for (let i = 0; i < 180; i++) {
      // Same fixed steps as gameplay: gravity, drag, movement, then rotation.
      const s = { x, y, vx, vy, angle: currentAngle, angVel: currentAngVel };
      stepBallistic(s);
      ({ x, y, vx, vy } = s);
      currentAngle = s.angle;
      currentAngVel = s.angVel;

      let predictedAABB = this._getAABBAt(x, y, currentAngle);
      let collided = false;
      let struckHazard = this._toastHitsBreadcutter(predictedAABB);
      if (!struckHazard) {
        for (const fork of this.level.forks || []) {
          if (this._rectRectCollision(predictedAABB, this._getForkRect(fork))) {
            struckHazard = true;
            break;
          }
        }
      }
      if (struckHazard) {
        points.push({ x, y });
        break;
      }
      for (const solid of solids) {
        const hit = this._rectRectCollision(predictedAABB, solid);
        if (!hit) continue;

        collided = true;
        x += hit.nx * hit.pen;
        y += hit.ny * hit.pen;
        predictedAABB = this._getAABBAt(x, y, currentAngle);

        if (solid.isGello) {
          const normalSpeed = vx * hit.nx + vy * hit.ny;
          if (normalSpeed < 0) {
            vx -= 2 * normalSpeed * hit.nx;
            vy -= 2 * normalSpeed * hit.ny;
          }
          break;
        }

        if (hit.ny < 0 && vy >= 0) {
          if (solid.isButter) {
            let targetAngle = Math.round(currentAngle / Math.PI) * Math.PI;
            let diff = targetAngle - currentAngle;
            if (Math.abs(diff) < 0.01) {
              currentAngle = targetAngle;
              currentAngVel = 0;
            } else {
              currentAngle += diff * 15 * step;
              currentAngVel = 0;
            }
            const butterHalfH = (Math.abs(Math.cos(currentAngle)) * TOAST_HITBOX_H
              + Math.abs(Math.sin(currentAngle)) * TOAST_HITBOX_W) / 2;
            y = solid.y - butterHalfH;
            vy = 0;
            vx *= BUTTER_FRICTION;
            vx = Math.sign(vx) * Math.max(0, Math.abs(vx) - BUTTER_DRAG_DECEL * step);
            if (Math.abs(vx) < BUTTER_STOP_SPEED) vx = 0;
            continue;
          }

          // Match gameplay support: the toast can overhang, but only falls
          // away once its center of mass crosses the surface boundary.
          const leftOfSurface = x < solid.x;
          const rightOfSurface = x > solid.x + solid.w;
          if (!leftOfSurface && !rightOfSurface) {
            landing = { x, y };
            landingIndex = points.length;
            break;
          }
          const isLeft = leftOfSurface;
          vx = isLeft ? -80 : 80;
          currentAngVel = isLeft ? -6 : 6;
          vy = -40;
        } else {
          if (hit.nx !== 0) vx = -vx * RESTITUTION;
          if (hit.ny > 0) vy = -vy * RESTITUTION;
        }
        break;
      }

      points.push({ x, y });
      const pointIndex = points.length - 1;
      if (y < highestY) {
        highestY = y;
        apexIndex = pointIndex;
      }
      if (landing) break;
      if (!collided && y > 1000) break;
    }

    return {
      points,
      landing,
      landingIndex,
      startedAscending,
      apexIndex,
    };
  }

  _getLaunchTrajectory() {
    if (!this.launcherCenter) return { points: [], landing: null };
    const muzzle = this._getLauncherMuzzle();
    const angle = this.launchAimAngle;
    return this._predictTrajectory(
      muzzle,
      { x: Math.cos(angle) * START_LAUNCH_SPEED, y: Math.sin(angle) * START_LAUNCH_SPEED },
      angle,
      8,
    );
  }

  _getToastTrajectory() {
    if (!this.pull || !this.toast) return { points: [], landing: null };

    const dx = this.pull.anchor.x - this.pull.current.x;
    const dy = this.pull.anchor.y - this.pull.current.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 14) return { points: [], landing: null };

    const power = lerp(MIN_POWER, MAX_POWER, clamp(distance, 0, MAX_PULL) / MAX_PULL);
    const nx = dx / distance;
    const ny = dy / distance;
    const angVel = (power / MAX_POWER) * 6 * (nx >= 0 ? 1 : -1) + (nx >= 0 ? 3.5 : -3.5);
    return this._predictTrajectory(
      { x: this.toast.x, y: this.toast.y },
      { x: nx * power, y: ny * power },
      this.toast.angle,
      angVel,
    );
  }

  _drawLaunchPreview(ctx) {
    if (!this.aimAssistEnabled) return;
    const trajectory = this.launchIntroActive
      ? this._getLaunchTrajectory()
      : this._getToastTrajectory();
    if (!trajectory.points.length) return;

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';

    // Use an adaptive preview: upward shots end at their real highest point,
    // while downward shots show a short, useful forward estimate.
    const sampleStride = 3;
    const fallbackSampleCount = 7;
    const apexIndex = trajectory.apexIndex;
    const hasUsefulApex = trajectory.startedAscending && apexIndex >= sampleStride;
    const landingIndex = trajectory.landingIndex;
    const fallbackEnd = Math.min(trajectory.points.length - 1, (fallbackSampleCount - 1) * sampleStride);
    const previewEnd = hasUsefulApex
      // Use the first regular sample after the apex, never the exact apex itself.
      ? Math.min(trajectory.points.length - 1, (Math.floor(apexIndex / sampleStride) + 1) * sampleStride)
      : landingIndex >= 0
        ? landingIndex
        : fallbackEnd;
    const regularIndices = [];

    // Keep every visible dot on the same time-based spacing. Do not append a
    // special endpoint, which can make the final pair look unnaturally close.
    for (let pointIndex = 0; pointIndex <= previewEnd; pointIndex += sampleStride) {
      regularIndices.push(pointIndex);
    }

    for (let dot = 0; dot < regularIndices.length; dot++) {
      const point = trajectory.points[regularIndices[dot]];
      if (!point) continue;
      const fade = 1 - (dot / Math.max(1, regularIndices.length - 1)) * 0.65;
      ctx.globalAlpha = 0.72 * fade;
      ctx.beginPath();
      ctx.arc(point.x - this.camX, point.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawTutorials(ctx) {
    const tutorials = this.level?.tutorials;
    const tutorial = tutorials?.[this.tutorialStep];
    if (!tutorial) return;
    if (tutorial.anchor === 'launcher' && !this.launchIntroActive) return;

    let worldX = tutorial.x ?? 0;
    let topY = tutorial.y ?? 0;
    if (tutorial.anchor === 'launcher') {
      worldX = this.launcherCenter?.x ?? worldX;
      topY = (this.launcherCenter?.y ?? topY) + (tutorial.offsetY ?? -120);
    } else if (tutorial.anchor === 'toast') {
      worldX = this.toast?.x ?? worldX;
      topY = (this.toast?.y ?? topY) + (tutorial.offsetY ?? -100);
    } else if (tutorial.anchor === 'goal') {
      const goal = this.level.goal;
      worldX = goal.x + goal.w / 2;
      topY = goal.y + (tutorial.offsetY ?? -100);
    }

    const lines = (tutorial.lines || [tutorial.text || ''])
      .map((line) => translateText((this.controllerActive && CONTROLLER_TUTORIAL_LINES[line]) || line));
    const fontSize = tutorial.fontSize || 18;
    const lineHeight = fontSize + 5;
    const paddingX = 12;
    const paddingY = 9;
    ctx.save();
    ctx.font = `400 ${fontSize}px 'Lonos', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const maxLineWidth = Math.max(...lines.map((line) => ctx.measureText(line).width));
    const boxW = maxLineWidth + paddingX * 2;
    const boxH = lines.length * lineHeight + paddingY * 2 - 3;
    const left = worldX - boxW / 2 - this.camX;

    ctx.fillStyle = 'rgba(54, 29, 16, 0.88)';
    this._roundRect(ctx, left, topY, boxW, boxH, 9);
    ctx.fill();
    ctx.fillStyle = '#fff4d6';
    lines.forEach((line, index) => {
      ctx.fillText(line, worldX - this.camX, topY + paddingY + index * lineHeight);
    });
    ctx.restore();
  }

  _getTrailParticleColor(toast) {
    const rainbowTrail = SHOP_ITEMS.find((item) => item.id === this.selectedTrail);
    if (rainbowTrail?.trailColors?.length) {
      return rainbowTrail.trailColors[Math.floor(Math.random() * rainbowTrail.trailColors.length)];
    }
    return toast.deathType === 'burn' ? '#2a2a2a' : (Math.random() > 0.4 ? '#f5d69d' : '#c8843c');
  }

  _isConfettiTrail() {
    const item = SHOP_ITEMS.find((entry) => entry.id === this.selectedTrail);
    return item?.trailBehavior === 'confetti';
  }

  _makeConfettiParticle(toast, spread = 28) {
    return {
      x: toast.x + (Math.random() - 0.5) * spread,
      y: toast.y + (Math.random() - 0.5) * spread,
      vx: -toast.vx * 0.06 + (Math.random() - 0.5) * 90,
      vy: -toast.vy * 0.06 - 30 - Math.random() * 60,
      angle: Math.random() * Math.PI * 2,
      angVel: (Math.random() - 0.5) * 6,
      flip: Math.random() * Math.PI * 2,
      flipSpeed: 6 + Math.random() * 8,
      wobblePhase: Math.random() * Math.PI * 2,
      life: 1.0 + Math.random() * 0.3,
      size: 5 + Math.random() * 3,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      confetti: true,
    };
  }

  _updateConfettiParticle(p, dt) {
    // Air resistance stops the throw quickly, then the strip drifts down at a
    // slow fall speed, swaying side to side while it tumbles.
    p.vy += GRAVITY * 0.35 * dt;
    if (p.vy > CONFETTI_FALL_SPEED) p.vy += (CONFETTI_FALL_SPEED - p.vy) * Math.min(1, dt * 6);
    p.vx *= Math.pow(0.93, dt * 60);
    p.wobblePhase += dt * 4;
    p.x += (p.vx + Math.sin(p.wobblePhase) * 22) * dt;
    p.y += p.vy * dt;
    p.angle += p.angVel * dt;
    p.flip += p.flipSpeed * dt;
  }

  _isGasTrail() {
    const item = SHOP_ITEMS.find((entry) => entry.id === this.selectedTrail);
    return item?.trailBehavior === 'gas';
  }

  _makeGasParticle(toast, spread = 20, scatter = 16) {
    return {
      x: toast.x + (Math.random() - 0.5) * spread,
      y: toast.y + (Math.random() - 0.5) * spread,
      // Only a hint of the toast's motion carries over; the gas mostly hangs
      // where it was released and then floats upward on its own.
      vx: -toast.vx * 0.02 + (Math.random() - 0.5) * scatter,
      vy: -10 - Math.random() * scatter,
      angle: (Math.random() - 0.5) * 0.6,
      angVel: (Math.random() - 0.5) * 1.6,
      wobblePhase: Math.random() * Math.PI * 2,
      life: 1.0 + Math.random() * 0.25,
      size: 2.5 + Math.random() * 1.5,
      gas: true,
    };
  }

  _updateGasParticle(p, dt) {
    // Buoyancy: ease toward a gentle rising speed, with a lazy side-to-side
    // sway so the puffs drift like gas rather than fly in straight lines.
    p.vy += (GAS_RISE_SPEED - p.vy) * Math.min(1, dt * 1.8);
    p.vx *= Math.pow(0.96, dt * 60);
    p.wobblePhase += dt * 3.2;
    p.x += (p.vx + Math.sin(p.wobblePhase) * 14) * dt;
    p.y += p.vy * dt;
    p.angle += p.angVel * dt;
    // Puffs slowly expand as they rise and thin out.
    p.size += dt * 1.6;
  }

  _drawTrail(ctx) {
    if (this._getSelectedToastSkin()?.noTrail) return;
    const trail = this.toast.trail;
    if (!trail || trail.length === 0) return;

    const selectedTrail = SHOP_ITEMS.find((item) => item.id === this.selectedTrail);
    const sprite = selectedTrail?.trailSpriteKey
      ? this.images[selectedTrail.trailSpriteKey]
      : null;
    const hasSprite = Boolean(sprite?.complete && sprite.naturalWidth);

    for (const p of trail) {
      ctx.save();
      // Fade out based on life remaining
      ctx.globalAlpha = p.gas
        // Gas fades in over its first moment, then thins out as it rises.
        ? Math.max(0, Math.min(1, p.life, (p.age || 0) * 8)) * 0.9
        : Math.max(0, p.life);
      // Move to the particle's position and preserve the crumb's gentle spin.
      ctx.translate(p.x - this.camX, p.y);
      ctx.rotate(p.angle);

      if (p.confetti) {
        // A paper strip seen turning over: its height follows the tumble.
        const w = p.size * 1.7;
        const h = p.size * 0.9 * Math.max(0.15, Math.abs(Math.cos(p.flip)));
        ctx.fillStyle = p.color;
        ctx.fillRect(-w / 2, -h / 2, w, h);
      } else if (hasSprite) {
        // The custom trail art is authored at 8x8; keep its pixel edges crisp
        // while drawing it large enough to read during a fast flip.
        const size = Math.max(7, p.size * 2.2);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }
  }

  _getSelectedToastSkin() {
    const item = SHOP_ITEMS.find((entry) => entry.id === this.selectedSkin);
    const available = item?.id === 'classicToast' || (item?.id === TOASTMODS_CUSTOM_TOAST_ID && Boolean(localStorage.getItem(TOASTMODS_CUSTOM_TOAST_KEY))) || this.shopOwned?.[item?.id];
    return item?.imageKey && available ? item : null;
  }

  // The face-down sheet of a one-sided skin that has one (backImageKey), once loaded.
  _skinBackImage(skin) {
    const img = skin?.backImageKey ? this.images[skin.backImageKey] : null;
    return img?.complete && img.naturalWidth ? img : null;
  }

  _getSelectedToastImage() {
    const skin = this._getSelectedToastSkin();
    return skin ? this.images[skin.imageKey] : this.images.toast;
  }

  _drawToast(ctx) {
    const t = this.toast;
    if (!t || t.hidden) return;
    // Honey stick: shift the art flush against the honey (the visual slice is
    // thinner than its hitbox) and ease from the contact pose into the stick.
    let visX = t.x;
    let visY = t.y;
    let visAngle = t.angle;
    const honey = t.resting && t.settleGroundSolid?.isHoney ? t.settleGroundSolid : null;
    if (!honey) {
      t.honeyBlend = null;
    } else {
      const inset = TOAST_HITBOX_H / 2 - HONEY_VISUAL_HALF_THICKNESS;
      if (t.x <= honey.x) visX += inset;
      else if (t.x >= honey.x + honey.w) visX -= inset;
      else if (t.y <= honey.y) visY += inset;
      else visY -= inset;
      const b = t.honeyBlend;
      if (b) {
        const k = clamp((performance.now() - b.start) / 160, 0, 1);
        const e = 1 - Math.pow(1 - k, 3);
        visX = b.x + (visX - b.x) * e;
        visY = b.y + (visY - b.y) * e;
        visAngle = b.angle + (t.angle - b.angle) * e;
        if (k >= 1) t.honeyBlend = null;
      }
    }
    const screenX = visX - this.camX;
    const screenY = visY;
    const displaySize = TOAST_DISPLAY_SIZE * clamp(t.winScale ?? 1, 0, 1);
    const opacity = clamp(t.winOpacity ?? 1, 0, 1);
    const deathType = t.burning ? t.deathType : null;
    const deathDuration = Math.max(0.001, t.deathDuration || 1);
    const deathProgress = t.burning ? clamp(1 - this.burnTimer / deathDuration, 0, 1) : 0;
    const deathElapsed = deathProgress * deathDuration;
    this.toastScreenPos = { x: screenX, y: screenY + displaySize * 0.2 };

    // The sprite sheet only describes a 180-degree rotation, so preserve the
    // physical face separately instead of deriving it from angle % PI.
    syncToastFace(t);

    const selectedSkin = this._getSelectedToastSkin();
    const oneSidedSkin = selectedSkin && !skinHasTwoSides(selectedSkin);
    const img = this._getSelectedToastImage();
    const animationSkin = oneSidedSkin && !t.faceUp ? null : selectedSkin;
    // A one-sided skin may bring its own art for the face-down side.
    const backImg = oneSidedSkin && !t.faceUp ? this._skinBackImage(selectedSkin) : null;
    const animationImg = backImg || (animationSkin ? img : this.images.toast);
    const frameCount = animationSkin?.spriteFrameCount || FRAME_COUNT;
    const sourceFrameWidth = animationSkin?.spriteSheetFrameWidth || SHEET_FRAME_SIZE;
    const sourceFrameHeight = animationSkin?.spriteSheetFrameHeight || SHEET_FRAME_SIZE;
    const { frame, rotation: frameRotation } = toastSpriteFrame(
      visAngle, frameCount, oneSidedSkin && animationSkin && skinShowsTopping(animationSkin));

    const drawToastArt = () => {
      ctx.save();
      const filter = deathType === 'burn' ? STOVE_BURN_FILTER
        : deathType === 'stone' ? STONE_TOAST_FILTER
          : animationSkin?.skinFilter;
      if (animationImg && animationImg.complete && animationImg.naturalWidth) {
        if (frameRotation) ctx.rotate(frameRotation);
        ctx.drawImage(
          filter ? this._filteredImage(animationImg, filter) : animationImg,
          frame * sourceFrameWidth, 0, sourceFrameWidth, sourceFrameHeight,
          -displaySize / 2, -displaySize / 2, displaySize, displaySize,
        );
      } else {
        if (filter) ctx.filter = filter;
        ctx.rotate(t.angle);
        ctx.fillStyle = '#e0a95c';
        ctx.fillRect(-16 * (displaySize / TOAST_DISPLAY_SIZE), -16 * (displaySize / TOAST_DISPLAY_SIZE),
          32 * (displaySize / TOAST_DISPLAY_SIZE), 32 * (displaySize / TOAST_DISPLAY_SIZE));
      }
      ctx.restore();
      // Toast Simulator hint: the mold creeps over the slice in its last minute.
      const mold = deathType ? 0 : this._moldBlend();
      const moldImg = this.images.toastMold;
      if (mold > 0 && moldImg?.complete && moldImg.naturalWidth) {
        const moldFrame = toastSpriteFrame(visAngle, FRAME_COUNT, false);
        ctx.save();
        ctx.globalAlpha *= mold;
        if (moldFrame.rotation) ctx.rotate(moldFrame.rotation);
        ctx.drawImage(moldImg, moldFrame.frame * SHEET_FRAME_SIZE, 0, SHEET_FRAME_SIZE, SHEET_FRAME_SIZE,
          -displaySize / 2, -displaySize / 2, displaySize, displaySize);
        ctx.restore();
      }
    };

    ctx.save();
    ctx.translate(screenX, screenY);
    ctx.globalAlpha = opacity;

    if (deathType === 'saw' || deathType === 'knife') {
      // Saws split the slice immediately; a falling knife uses the blade that
      // actually hit it while the toast parts into two tumbling halves.
      const splitProgress = deathType === 'knife'
        ? easeInOutCubic(clamp((deathProgress - 0.07) / 0.55, 0, 1))
        : deathProgress;
      const splitDistance = deathType === 'knife' ? 0.52 : 0.38;
      const splitRotation = deathType === 'knife' ? 0.72 : 0.8;
      const cutOffsetX = deathType === 'knife' && Number.isFinite(t.deathCutX)
        ? clamp(t.deathCutX - t.x, -displaySize * 0.44, displaySize * 0.44)
        : 0;
      for (const side of [-1, 1]) {
        ctx.save();
        // Each half opens around the captured blade axis, not the toast center.
        ctx.translate(cutOffsetX + side * splitProgress * displaySize * splitDistance, -splitProgress * 10);
        ctx.rotate(side * splitProgress * splitRotation);
        ctx.translate(-cutOffsetX, 0);
        ctx.beginPath();
        if (side < 0) {
          ctx.rect(-displaySize / 2, -displaySize / 2, displaySize / 2 + cutOffsetX, displaySize);
        } else {
          ctx.rect(cutOffsetX, -displaySize / 2, displaySize / 2 - cutOffsetX, displaySize);
        }
        ctx.clip();
        drawToastArt();
        ctx.restore();
      }
      if (deathType === 'knife') {
        // Expose a bright, torn crumb edge on both halves so the cut reads
        // clearly even when the toast's sprite is rotating or lightly scaled.
        if (splitProgress > 0.02) {
          const cutAlpha = clamp((deathProgress - 0.03) / 0.12, 0, 1);
          ctx.save();
          ctx.globalAlpha *= cutAlpha;
          ctx.lineCap = 'round';
          ctx.lineWidth = Math.max(2, displaySize * 0.055);
          ctx.strokeStyle = '#f4c77f';
          for (const side of [-1, 1]) {
            const seamX = cutOffsetX + side * splitProgress * displaySize * splitDistance;
            ctx.beginPath();
            ctx.moveTo(seamX, -displaySize * 0.34);
            ctx.lineTo(seamX + side * displaySize * 0.025, -displaySize * 0.12);
            ctx.lineTo(seamX - side * displaySize * 0.02, displaySize * 0.1);
            ctx.lineTo(seamX + side * displaySize * 0.015, displaySize * 0.34);
            ctx.stroke();
          }
          ctx.restore();
        }

      }
    } else {
      ctx.save();
      if (deathType === 'fork') {
        const shudder = Math.sin(deathElapsed * 58) * (1 - deathProgress) * 0.12;
        ctx.rotate(shudder);
        ctx.scale(1 + Math.abs(shudder) * 0.45, 1 - Math.abs(shudder) * 0.3);
      } else if (deathType === 'squish') {
        // Pancake: flatten onto the bottom edge with a quick overshoot.
        const p = clamp(deathProgress / 0.18, 0, 1);
        const flat = p < 1 ? p * 1.08 : 1.08 - Math.min(0.08, (deathProgress - 0.18) * 0.4);
        const sy = Math.max(0.18, 1 - flat * 0.8);
        ctx.translate(0, displaySize / 2 * (1 - sy));
        ctx.scale(1 + flat * 0.55, sy);
      }
      drawToastArt();
      ctx.restore();
    }
    ctx.restore();
  }

  // The opponent in a multiplayer race: their skin, translucent, name above.
  // Leaderboard id of the board being played: 's<index>' or 'c<level id>'.
  _currentBoard() {
    if (this.gameMode === 'STORY') return `s${this.levelIndex}`;
    if (this.gameMode === 'CUSTOM') return this.customContext?.board || null;
    return null;
  }

  // A ghost picked on the leaderboard runs on the player's attempt timer, so
  // it waits at the start toaster until the player fires.
  _drawLeaderGhost(ctx) {
    const ghost = this.leaderGhost;
    if (!ghost || ghost.board !== this._currentBoard()) return;
    const elapsed = this.timerRunning && this.levelStartTime != null ? this.runElapsedMs : 0;
    const pose = ghostPose(ghost.frames, elapsed);
    if (pose) this._drawGhostToast(ctx, { ...pose, name: ghost.name, skin: ghost.skin });
  }

  _drawGhostToast(ctx, ghost) {
    const skin = SHOP_ITEMS.find((entry) => entry.id === ghost.skin && entry.imageKey);
    const skinImg = skin ? this.images[skin.imageKey] : null;
    const useSkin = Boolean(skin && skinImg?.complete && skinImg.naturalWidth
      && (ghost.faceUp || skinHasTwoSides(skin)));
    const backImg = skin && !useSkin && skinImg?.complete && skinImg.naturalWidth ? this._skinBackImage(skin) : null;
    const img = useSkin ? skinImg : backImg || this.images.toast;
    const frameCount = (useSkin && skin.spriteFrameCount) || FRAME_COUNT;
    const frameWidth = (useSkin && skin.spriteSheetFrameWidth) || SHEET_FRAME_SIZE;
    const frameHeight = (useSkin && skin.spriteSheetFrameHeight) || SHEET_FRAME_SIZE;
    const { frame, rotation } = toastSpriteFrame(ghost.angle, frameCount, useSkin && skinShowsTopping(skin));
    const size = TOAST_DISPLAY_SIZE;

    ctx.save();
    ctx.translate(ghost.x - this.camX, ghost.y);
    ctx.globalAlpha = 0.45;
    if (img?.complete && img.naturalWidth) {
      const ghostImg = useSkin && skin.skinFilter ? this._filteredImage(img, skin.skinFilter) : img;
      ctx.save();
      if (rotation) ctx.rotate(rotation);
      ctx.drawImage(ghostImg, frame * frameWidth, 0, frameWidth, frameHeight, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.globalAlpha = 0.85;
    ctx.font = "16px 'Lonos', system-ui, sans-serif";
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillStyle = '#fff';
    ctx.strokeText(ghost.name, 0, -size * 0.7);
    ctx.fillText(ghost.name, 0, -size * 0.7);
    ctx.restore();
  }

  _drawDeathStars(ctx, deathType, progress, elapsed, size) {
    const star = this.images.deathStar;
    const hasImg = star?.complete && star.naturalWidth > 0;
    const starSize = Math.round(size * 0.32 / 8) * 8 || 16; // integer multiple of the 8px art
    const drawStar = (x, y, scale, alpha) => {
      const s = starSize * scale;
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.imageSmoothingEnabled = false;
      if (hasImg) ctx.drawImage(star, Math.round(x - s / 2), Math.round(y - s / 2), s, s);
      else { ctx.fillStyle = '#ffe066'; ctx.fillRect(Math.round(x - s / 4), Math.round(y - s / 4), s / 2, s / 2); }
      ctx.restore();
    };
    const fadeOut = clamp((1 - progress) / 0.25, 0, 1);
    if (deathType === 'squish') {
      // Dizzy stars orbit just above the flattened slice.
      const appear = clamp((progress - 0.12) / 0.12, 0, 1);
      for (let i = 0; i < 3; i += 1) {
        const a = elapsed * 6 + (i / 3) * Math.PI * 2;
        drawStar(Math.cos(a) * size * 0.5, size * 0.22 + Math.sin(a) * size * 0.12, 0.8 + 0.2 * Math.sin(a), appear * fadeOut);
      }
    } else {
      // Impact burst: stars pop outward from where the toast was hit.
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const r = size * (0.35 + easeInOutCubic(clamp(progress / 0.5, 0, 1)) * 0.6);
        const burstFade = clamp(1 - progress / 0.6, 0, 1);
        drawStar(Math.cos(a) * r, Math.sin(a) * r, 1 - progress * 0.5, burstFade);
      }
    }
  }

  _drawAim(ctx) {
    if (!this.pull) return;
    const ax = this.pull.anchor.x;
    const ay = this.pull.anchor.y;
    const cx = this.pull.current.x;
    const cy = this.pull.current.y;
    const dx = cx - ax;
    const dy = cy - ay;
    const dist = clamp(Math.hypot(dx, dy), 0, MAX_PULL);
    const power = dist / MAX_PULL;
    const angle = Math.atan2(dy, dx);

    // One continuous tapered silhouette with true semicircular end caps.
    // The caps are part of this same path, so neither end can pinch or form
    // the angular edges caused by the previous BÃƒÂ©zier closures.
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);

    const toastRadius = 12;
    const thumbRadius = 24 + power * 34;
    const length = Math.max(dist, toastRadius + thumbRadius * 0.35);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.beginPath();
    ctx.moveTo(0, -toastRadius);
    ctx.bezierCurveTo(
      length * 0.32, -toastRadius,
      length * 0.72, -thumbRadius,
      length, -thumbRadius,
    );
    // Circular thumb cap: top to bottom around the outside edge.
    ctx.arc(length, 0, thumbRadius, -Math.PI / 2, Math.PI / 2, false);
    ctx.bezierCurveTo(
      length * 0.72, thumbRadius,
      length * 0.32, toastRadius,
      0, toastRadius,
    );
    // Circular toast cap: bottom to top around the outside edge.
    ctx.arc(0, 0, toastRadius, Math.PI / 2, Math.PI * 1.5, false);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // power meter
    const barW = 140, barH = 12;
    const bx = this.logicalW / 2 - barW / 2;
    const by = this.logicalH - 70;
    ctx.save();
    ctx.fillStyle = 'rgba(30,18,8,0.55)';
    this._roundRect(ctx, bx, by, barW, barH, 6);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 255, 255, ${0.3 + power * 0.5})`;
    this._roundRect(ctx, bx, by, barW * power, barH, 6);
    ctx.fill();
    ctx.restore();
  }

  _render() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.viewW * this.dpr, this.viewH * this.dpr);
    ctx.setTransform(this.dpr * this.gameScale, 0, 0, this.dpr * this.gameScale, 0, 0);
    this._drawBackground(ctx);
    // Draw crumbs behind the parkour geometry so platform and obstacle edges
    // cleanly occlude the trail instead of letting particles paint over them.
    this._drawTrail(ctx);
    for (const plat of this.level.platforms) this._drawPlatform(ctx, plat);
    for (const gello of this.level.gellos || []) {
      if (gello.orientation !== 'vertical') this._drawGelloBlock(ctx, gello);
    }
    if (this.level.stoves) {
      for (const stove of this.level.stoves) this._drawStove(ctx, stove);
    }
    if (this.level.plates) {
      for (const plate of this.level.plates) this._drawPlate(ctx, plate);
    }
    if (this.level.butters) {
      for (const butter of this.level.butters) this._drawButter(ctx, butter);
    }
    if (this.level.wardrobes) {
      for (const wardrobe of this.level.wardrobes) this._drawWardrobe(ctx, wardrobe);
    }
    for (const gello of this.level.gellos || []) {
      if (gello.orientation === 'vertical') this._drawWardrobe(ctx, gello);
    }
    for (const gello of this.level.gellos || []) this._drawGelloImpact(ctx, gello);
    if (this.level.drawers) {
      for (const drawer of this.level.drawers) this._drawDrawerSlider(ctx, drawer);
      for (const drawer of this.level.drawers) this._drawDrawer(ctx, drawer);
    }
    for (const barrier of this.level.barriers || []) this._drawBarrier(ctx, barrier);
    for (const button of this.level.buttons || []) this._drawButton(ctx, button);
    if (this.level.forks) {
      for (const fork of this.level.forks) this._drawFork(ctx, fork);
    }

    this._drawFloorToppingSpots(ctx);
    // Telegraph lanes and falling saws sit behind the toast but above the parkour art.
    if (this.level.breadcutters) {
      for (const cutter of this.level.breadcutters) this._drawBreadcutter(ctx, cutter);
    }
    this._drawSkyCutter(ctx);
    this._drawRoomSaws(ctx);
    if (this.boss instanceof PumpernickelPanzer) this.boss.draw(ctx, this.camX, this.images, this);
    else if (this.boss instanceof BaguetteBandit || this.boss instanceof GraubrotGolem || this.boss instanceof SauerteigSchamane) this.boss.draw(ctx, this.camX, this.images);
    else this.boss?.draw(ctx, this.camX, this.images.bossBrioche, this.images.bossBriocheBun, this.images.bossBriocheWave);
    this._drawTutorials(ctx);
    this._drawAim(ctx); // Draw aim indicator behind the toast and toaster
    this._drawLaunchPreview(ctx);

    this._drawGoal(ctx);
    this._drawStartLauncher(ctx);
    this.race?.drawGhost(ctx);
    this._drawLeaderGhost(ctx);
    if (!this.launchIntroActive) {
      this._drawToast(ctx);
      this._drawDeathKnife(ctx);
    }
  }

  // Draws a level the way _render shows it, in world space (no camera), for
  // the community builder. The art is drawn from copies so the draw calls'
  // animation fields never end up in the level data. `objects` limits the
  // pass to a list of { kind, object } (used for placement previews);
  // without it the whole level, background, goal and start toaster draw.
  drawLevelPreview(ctx, level, { objects = null, launcherY = this.logicalH / 2 } = {}) {
    const view = Object.create(this);
    view.camX = 0;
    view.level = level;
    view.toasterJumpOffset = 0;
    view.toasterStretch = 1;
    view._areBreadcuttersActive = () => true;
    view._getStoveState = (type) => (Number(type) === 2 ? 'OFF' : 'ON');
    const copy = (item) => ({ ...item });
    const drawOne = (kind, item) => {
      if (kind === 'platform') view._drawPlatform(ctx, copy(item));
      else if (kind === 'stove1' || kind === 'stove2') view._drawStove(ctx, copy(item));
      else if (kind === 'plate') view._drawPlate(ctx, { ...item, state: 'IDLE' });
      else if (kind === 'butter') view._drawButter(ctx, copy(item));
      else if (kind === 'wardrobe') view._drawWardrobe(ctx, copy(item));
      else if (kind === 'gello') {
        if (item.orientation === 'vertical') view._drawWardrobe(ctx, copy(item));
        else view._drawGelloBlock(ctx, copy(item));
      } else if (kind === 'drawer') {
        view._drawDrawerSlider(ctx, copy(item));
        view._drawDrawer(ctx, copy(item));
      } else if (kind === 'drawerBody') view._drawDrawer(ctx, copy(item));
      else if (kind === 'fork') view._drawFork(ctx, copy(item));
      else if (kind === 'barrier') view._drawBarrier(ctx, { ...item, open: false });
      else if (kind === 'button') view._drawButton(ctx, { ...item, pressed: false });
      else if (kind === 'breadcutter') view._drawBreadcutter(ctx, copy(item));
      else if (kind === 'goal') {
        view.level = { ...level, goal: copy(item) };
        view._drawGoal(ctx);
        view.level = level;
      } else if (kind === 'start') drawLauncher(item.x, item.y);
    };
    const drawLauncher = (x, y) => {
      view.launcherCenter = { x, y };
      view.launchIntroActive = true;
      view.launcherRecoil = null;
      view.launchAimAngle = -Math.PI / 2;
      view._drawStartLauncher(ctx);
    };
    if (objects) {
      for (const { kind, object } of objects) drawOne(kind, object);
      return;
    }

    // Background: the same art, tiled across the whole level (mirrored
    // every other tile like the game), at the game's fit to the 840px height.
    const img = this.images.bg;
    const width = level.width;
    if (img?.complete && img.naturalWidth) {
      const tileH = this.logicalH;
      const tileW = img.naturalWidth * (tileH / img.naturalHeight);
      for (let tile = 0; tile * tileW < width; tile++) {
        const left = Math.round(tile * tileW);
        const drawW = Math.round((tile + 1) * tileW) - left + 2;
        ctx.save();
        if (tile % 2 === 1) {
          ctx.translate(left + drawW, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(img, 0, 0, drawW, tileH);
        } else {
          ctx.drawImage(img, left, 0, drawW, tileH);
        }
        ctx.restore();
      }
    } else {
      ctx.fillStyle = '#cfe8f5';
      ctx.fillRect(0, 0, width, this.logicalH);
    }

    // Same order as _render.
    for (const plat of level.platforms) drawOne('platform', plat);
    for (const gello of level.gellos || []) if (gello.orientation !== 'vertical') drawOne('gello', gello);
    for (const stove of level.stoves || []) drawOne(stove.type === 2 ? 'stove2' : 'stove1', stove);
    for (const plate of level.plates || []) drawOne('plate', plate);
    for (const butter of level.butters || []) drawOne('butter', butter);
    for (const wardrobe of level.wardrobes || []) drawOne('wardrobe', wardrobe);
    for (const gello of level.gellos || []) if (gello.orientation === 'vertical') drawOne('gello', gello);
    for (const drawer of level.drawers || []) view._drawDrawerSlider(ctx, copy(drawer));
    for (const drawer of level.drawers || []) view._drawDrawer(ctx, copy(drawer));
    for (const barrier of level.barriers || []) drawOne('barrier', barrier);
    for (const button of level.buttons || []) drawOne('button', button);
    for (const fork of level.forks || []) drawOne('fork', fork);
    for (const cutter of level.breadcutters || []) drawOne('breadcutter', cutter);
    view._drawGoal(ctx);
    drawLauncher(level.start.x, launcherY);
  }

  _loop(now) {
    // FPS cap: skip display refreshes until the next frame is due. Physics
    // uses the real elapsed time, so a lower cap never slows the game down.
    const fpsLimit = this.settings.fpsLimit;
    if (fpsLimit > 0) {
      const interval = 1000 / fpsLimit;
      if (now - this.lastFrameAt < interval - 1) {
        requestAnimationFrame((t) => this._loop(t));
        return;
      }
      this.lastFrameAt = now - this.lastFrameAt > interval * 2 ? now : this.lastFrameAt + interval;
    }
    const frameElapsed = (now - this.lastTime) / 1000;
    // Cosmetic particles below use the frame time; gameplay uses fixed steps.
    const dt = Math.min(Math.max(0, frameElapsed), 1 / 30);
    if (!this.pull && document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.lastTime = now;
    // The race clock keeps running while menus (e.g. settings) are open.
    this.race?.tick(now);
    // Fixed-timestep simulation: run as many SIM_STEP updates as real time
    // has passed. The run timer counts these steps, so a low frame rate or a
    // lag spike changes how smooth the game looks, never a run's time. Only
    // past SIM_MAX_CATCHUP per frame does the game slow down (timer included).
    this.simAccumulator = Math.min(this.simAccumulator + Math.max(0, frameElapsed), SIM_MAX_CATCHUP);
    while (this.simAccumulator >= SIM_STEP) {
      this.simAccumulator -= SIM_STEP;
      this.simSteps++;
      if (this.state !== 'PLAY') continue;
      if (this.timerRunning && !this.won && this.levelStartTime != null && this.toast) {
        this.ghostRecorder.sample(this.runElapsedMs, this.toast);
      }
      // Open menus freeze the toast; the attempt timer keeps running.
      if (!this.settingsOpen && !this.levelSelectOpen && !this.leaderboardOpen) {
        this._update(SIM_STEP);
      }
    }
    if (this.state === 'PLAY') {
      if (this.timerRunning && this.levelStartTime != null
        && !this.settingsOpen && !this.levelSelectOpen && !this.leaderboardOpen) {
        this.gameUI.setTimer(formatTime(this.runElapsedMs / 1000));
      }

      const t = this.toast;
      if (!this.settingsOpen && !this.levelSelectOpen && !this.leaderboardOpen && t && t.trail) {
        // Update existing crumbs
        for (let i = t.trail.length - 1; i >= 0; i--) {
          const p = t.trail[i];
          if (p.confetti) {
            this._updateConfettiParticle(p, dt);
            p.life -= dt * CONFETTI_FADE_RATE;
            if (p.life <= 0) t.trail.splice(i, 1);
            continue;
          }
          if (p.gas) {
            this._updateGasParticle(p, dt);
            p.age = (p.age || 0) + dt;
            p.life -= dt * GAS_FADE_RATE;
            if (p.life <= 0) t.trail.splice(i, 1);
            continue;
          }
          if (p.physics) {
            this._updateImpactCrumb(p, dt);
          } else {
            // The regular trail is lighter than the impact burst, but it still
            // follows a small ballistic arc instead of moving in a straight line.
            p.vy += CRUMB_GRAVITY * dt;
            p.vx *= Math.pow(CRUMB_AIR_DRAG, dt * 60);
            p.vy *= Math.pow(CRUMB_AIR_DRAG, dt * 60);
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.angle += p.angVel * dt;
          }
          p.life -= dt * 2.5; // Fade out faster, over 0.4 seconds
          if (p.life <= 0) t.trail.splice(i, 1);
        }

        // Emit a steady trail of about 20 crumbs per second while the toast moves.
        // Accumulating fractional emissions keeps the rate consistent across frame rates.
        if (!this._getSelectedToastSkin()?.noTrail
          && !t.resting && !t.settling && !this.won) {
          t.crumbEmitAccumulator += dt * CRUMB_EMIT_RATE;
          const spawnCount = Math.floor(t.crumbEmitAccumulator);
          t.crumbEmitAccumulator -= spawnCount;
          const gasTrail = this._isGasTrail();
          const confettiTrail = this._isConfettiTrail();
          for (let i = 0; i < spawnCount; i++) {
            if (confettiTrail) {
              t.trail.push(this._makeConfettiParticle(t));
              continue;
            }
            if (gasTrail) {
              t.trail.push(this._makeGasParticle(t));
              continue;
            }
            t.trail.push({
              x: t.x + (Math.random() - 0.5) * 30,
              y: t.y + (Math.random() - 0.5) * 30,
              // Inherit a tiny bit of reverse velocity, plus random scatter
              vx: -t.vx * 0.04 + (Math.random() - 0.5) * 50,
              vy: -t.vy * 0.04 + (Math.random() - 0.5) * 50,
              angle: Math.random() * Math.PI * 2,
              angVel: (Math.random() - 0.5) * 12,
              life: 1.0 + Math.random() * 0.2,
              size: 2 + Math.random() * 3,
              physics: true,
              color: this._getTrailParticleColor(t)
            });
          }
        } else {
          t.crumbEmitAccumulator = 0;
        }
      }

      this._pruneFloorToppingSpots();
      this._render();
    }
    requestAnimationFrame((t) => this._loop(t));
  }
}





