function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function assetUrl(path) {
  return new URL(path, import.meta.url).href;
}

// Level music by Freshno. Each track is one file: its intro plays once, then
// playback loops from the end of the intro back around, so the intro never
// repeats. All tracks are 140 BPM in 4/4; intro lengths are in bars (where the
// bass / hi-hats come in).
const MUSIC_BAR_SECONDS = (60 / 140) * 4;
const LEVEL_MUSIC_TRACKS = {
  main: { path: 'assets/audio/music/main.wav', introBars: 8 },
  multiplayer: { path: 'assets/audio/music/multiplayer.wav', introBars: 16 },
  boss: { path: 'assets/audio/music/boss.wav', introBars: 4 },
  // Main menu and the other menu screens: a 16-bar loop with no intro, so the
  // whole file repeats.
  menu: { path: 'assets/audio/music/menu.wav', introBars: 0 },
};
const MUSIC_FADE_OUT_SECONDS = 0.4;
// The files end mid-note; blending their last moment into the audio just
// before the loop point makes the jump back click-free.
const MUSIC_SEAM_SECONDS = 0.03;
// Tracks without an intro: how long a repeat's head blends in (see
// _buildLoopFromStart).
const MUSIC_LOOP_HEAD_SECONDS = 0.06;

// Optional sound slots. Each one plays a hand-made file from
// assets/audio/sfx/ when it exists: `<name>.wav` (or .mp3), with extra
// variants as `<name>2.wav`, `<name>3.wav`, … picked at random. A slot with
// no file stays silent, or keeps the sound the game used before it existed.
// See assets/audio/sfx/README.md for what each slot is for.
const SFX_DIR = 'assets/audio/sfx/';
const SFX_EXTENSIONS = ['wav', 'ogg', 'mp3'];
const SFX_MAX_VARIANTS = 6;
const SOUND_SLOTS = {
  flip: { volume: 0.6, pitchJitter: 0.06 },
  jelly: { volume: 0.75, pitchJitter: 0.08 },
  honey: { volume: 0.7, pitchJitter: 0.05 },
  butter: { volume: 0.7, pitchJitter: 0.05 },
  button: { volume: 0.8, pitchJitter: 0.03 },
  barrier: { volume: 0.8, pitchJitter: 0.03 },
  goal: { volume: 0.85, pitchJitter: 0, echoGate: null }, // a jingle may ring out
  respawn: { volume: 0.6, pitchJitter: 0.04 },
  'saw-cut': { volume: 0.7, pitchJitter: 0.05 },
  'fork-hit': { volume: 0.75, pitchJitter: 0.05 },
  'knife-cut': { volume: 0.75, pitchJitter: 0.05 },
  squish: { volume: 0.75, pitchJitter: 0.05 },
  knock: { volume: 0.75, pitchJitter: 0.05 },
  'saw-wave-warning': { volume: 0.7, pitchJitter: 0 },
  'saw-wave-drop': { volume: 0.8, pitchJitter: 0.03 },
  // Loops: played continuously, volume driven by the game.
  'saw-wave-loop': { volume: 0.5, loop: true },
  'saw-loop': { volume: 0.55, loop: true },
};
// Recordings in the slots are cleaned up when they load (the files on disk
// stay untouched):
// - Same loudness: every file is scaled so its loudest 50 ms sit at
//   LOUDNESS_TARGET_DB (the slot's `volume` then sets the mix on top), never
//   past PEAK_CEILING and never boosted more than MAX_BOOST_DB.
// - Less room echo: a downward expander turns everything that is more than
//   `echoGate` dB (default ECHO_GATE_DB) under the loudest moment down
//   steeply, which removes the reverb tail after each hit and the room hum
//   between hits. `echoGate: null` keeps a slot's tail (e.g. a ringing jingle).
// - Silence before and after the sound is cut, so it plays right on time.
// Loops are only levelled (gating or trimming them would break the loop).
const LOUDNESS_TARGET_DB = -18;
const PEAK_CEILING = 0.89; // -1 dBFS
const MAX_BOOST_DB = 30;
const ECHO_GATE_DB = -24;
const LOOP_SEAM_SECONDS = 0.15;
const dbToGain = (db) => 10 ** (db / 20);
const gainToDb = (gain) => 20 * Math.log10(Math.max(gain, 1e-9));

export function prepareRecording(context, buffer, { loop = false, echoGate = ECHO_GATE_DB } = {}) {
  const rate = buffer.sampleRate;
  const length = buffer.length;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  const mag = new Float32Array(length);
  let peak = 0;
  for (let i = 0; i < length; i += 1) {
    let m = 0;
    for (const data of channels) m = Math.max(m, Math.abs(data[i]));
    mag[i] = m;
    if (m > peak) peak = m;
  }
  if (peak < 1e-5) return { buffer, gainDb: 0, cutMs: 0 };

  // Loudest 50 ms (RMS), the loudness every recording is matched on.
  const win = Math.max(1, Math.floor(rate * 0.05));
  const hop = Math.max(1, Math.floor(win / 4));
  let loudest = 0;
  for (let start = 0; start < length; start += hop) {
    const end = Math.min(length, start + win);
    let sum = 0;
    for (let i = start; i < end; i += 1) sum += mag[i] * mag[i];
    loudest = Math.max(loudest, Math.sqrt(sum / Math.max(1, end - start)));
  }
  const gain = Math.min(dbToGain(LOUDNESS_TARGET_DB) / loudest, dbToGain(MAX_BOOST_DB), PEAK_CEILING / peak);

  // Peak envelope: instant attack (hits stay crisp), 40 ms release.
  const gate = loop || echoGate == null ? null : new Float32Array(length);
  if (gate) {
    const release = Math.exp(-1 / (rate * 0.04));
    const env = new Float32Array(length);
    let level = 0;
    let maxEnv = 0;
    for (let i = 0; i < length; i += 1) {
      level = mag[i] > level ? mag[i] : level * release;
      env[i] = level;
      if (level > maxEnv) maxEnv = level;
    }
    const threshold = maxEnv * dbToGain(echoGate);
    for (let i = 0; i < length; i += 1) {
      // 1:3 expansion below the threshold: 10 dB under it ends 30 dB down.
      gate[i] = env[i] >= threshold ? 1 : (env[i] / threshold) ** 2;
    }
  }

  // Cut silence at both ends (judged after the gate), keeping 5 ms of air.
  let first = 0;
  let last = length - 1;
  if (!loop) {
    const pad = Math.floor(rate * 0.005);
    const quiet = peak * dbToGain(-50);
    const level = (i) => mag[i] * (gate ? gate[i] : 1);
    while (first < length - 1 && level(first) < quiet) first += 1;
    while (last > first && level(last) < quiet) last -= 1;
    first = Math.max(0, first - pad);
    last = Math.min(length - 1, last + pad);
  }

  // Loops: the last LOOP_SEAM_SECONDS are blended into the start (and cut off
  // the end), so a plain recording repeats without a click.
  const seam = loop ? Math.min(Math.floor(rate * LOOP_SEAM_SECONDS), Math.floor(length / 3)) : 0;
  const outLength = last - first + 1 - seam;
  const out = context.createBuffer(channels.length, outLength, rate);
  const fade = loop ? 0 : Math.min(Math.floor(rate * 0.01), outLength);
  channels.forEach((data, c) => {
    const target = out.getChannelData(c);
    for (let i = 0; i < outLength; i += 1) {
      const src = first + i;
      const tailFade = i >= outLength - fade ? (outLength - i) / fade : 1;
      target[i] = data[src] * gain * (gate ? gate[src] : 1) * tailFade;
    }
    for (let i = 0; i < seam; i += 1) {
      const t = (i + 1) / seam;
      target[i] = gain * (data[i] * Math.sin(t * Math.PI / 2) + data[length - seam + i] * Math.cos(t * Math.PI / 2));
    }
  });
  return { buffer: out, gainDb: gainToDb(gain), cutMs: ((length - outLength) / rate) * 1000 };
}

// Static saws are heard within this many px of the toast (full volume inside
// SAW_HUM_FULL_DISTANCE).
export const SAW_HUM_RANGE = 520;

// Voices of the Level 40–100 bosses, recorded by the developer and pitched /
// filtered per boss; grunts, laughs and made-up syllables only, no real words (raw takes in recordings/boss-voices/). Files live in
// assets/bosses/sounds/<boss>/: `<name>.mp3` for one take, `<name>1..N.mp3`
// for several. name: [takes, volume].
const BOSS_VOICES = {
  bandit: {
    jump: [3, 0.6], bigjump: [1, 0.8], landing: [1, 0.55], dash: [1, 0.8],
    whistle: [3, 0.75], stab: [2, 0.85], damage: [1, 0.85],
  },
  golem: {
    jump: [2, 0.65], charge: [3, 0.85], beam: [1, 0.85], rumble: [1, 0.8],
    crash: [3, 0.85], damage: [2, 0.85],
  },
  schamane: {
    intro: [1, 0.85], cast: [4, 0.7], split: [2, 0.8], shuffle: [1, 0.8],
    damage: [2, 0.85], mock: [1, 0.85],
    // The clone swap: the Brioche Baron's dash run through the Schamane's
    // voice chain (recordings/boss-voices/README.md).
    swap: [1, 0.8],
  },
  panzer: {
    fire: [4, 0.7], pop: [3, 0.75], duck: [1, 0.7], damage: [1, 0.9], wreck: [1, 0.95],
  },
};
export const SAW_HUM_FULL_DISTANCE = 90;

export class AudioManager {
  constructor() {
    const savedVolumeRaw = localStorage.getItem('toast_toss_music_volume');
    const savedVolume = savedVolumeRaw === null ? NaN : Number(savedVolumeRaw);
    this.musicVolume = Number.isFinite(savedVolume) ? clamp(savedVolume, 0, 1) : 0.35;
    const savedSfxRaw = localStorage.getItem('toast_toss_sfx_volume');
    const savedSfx = savedSfxRaw === null ? NaN : Number(savedSfxRaw);
    this.sfxVolume = Number.isFinite(savedSfx) ? clamp(savedSfx, 0, 1) : 1;
    this.muted = false;
    this.unlocked = false;
    this.sfxBus = null;
    this.levelMusic = null;
    this.levelMusicBuffers = new Map();
    this.musicBus = null;

    // Keep a small set of reusable voices for each effect, but create and
    // prime that set lazily when the effect is first needed so startup stays light.
    this.sfxPools = new WeakMap();
    this.audioContext = this._createAudioContext();
    this.sfxBuffers = new WeakMap();
    this.sfxBufferPromises = new WeakMap();
    this.stoveTapBuffer = this._createStoveTapBuffer();
    this.sawWaveNoiseBuffer = this._createSawWaveNoiseBuffer();
    this.sawWaveBus = null;
    this.sawWaveVoices = new Set();
    // Reuse an available bread-on-surface clip for generic landings; wood and
    // plate surfaces use their dedicated randomized variants below.
    this.sfxLand = this._createSfx('assets/audio/woodtoastsounds/wood1.wav', 0.78);
    this.sfxWoodLand = [
      'assets/audio/woodtoastsounds/wood1.wav',
      'assets/audio/woodtoastsounds/wood2.wav',
      'assets/audio/woodtoastsounds/wood3.wav',
    ].map((source) => this._createSfx(source, 0.78));
    this.sfxPlateLand = [
      'assets/audio/platetoastsounds/plate1.wav',
      'assets/audio/platetoastsounds/plate2.wav',
      'assets/audio/platetoastsounds/plate3doubletap.wav',
      'assets/audio/platetoastsounds/plate4high.wav',
    ].map((source) => this._createSfx(source, 0.78));
    this.sfxStoveClick = [
      'assets/audio/stove/clicka.mp4',
      'assets/audio/stove/clickb.mp4',
    ].map((source) => this._createSfx(source, 0.78));
    this.lastLandingVariant = { wood: -1, plate: -1, stove: -1 };
    this.lastStoveSwitchSfxAt = -Infinity;
    this.sfxToasterIn = this._createSfx('assets/audio/toaster/toasterin.wav', 0.82);
    this.sfxToasterOut = this._createSfx('assets/audio/toaster/toasterout.wav', 0.86);
    this.sfxToastPackTap = this._createSfx('assets/audio/toast-pack-crinkle-pop.mp3', 0.66);
    this.sfxToastPackReward = this._createSfx('assets/audio/toast-pack-reward-chime.mp3', 0.82);
    this.sfxSawCut = this._createSfx('assets/audio/toast-saw-soft-katana-cut.mp3', 0.56);
    this.sfxBurn = this._createSfx('assets/audio/toast-burn-sizzle.mp3', 0.56);
    // Brioche Baron (Level 20 boss).
    const bossSfx = (file, vol) => this._createSfx(`assets/bosses/sounds/${file}`, vol);
    this.sfxBoss = {
      jump: [bossSfx('jump1.mp3', 0.7), bossSfx('jump2.mp3', 0.7), bossSfx('jump3.mp3', 0.7)],
      bigjump: [bossSfx('bigjump.mp3', 0.8)],
      landing: [bossSfx('landing.mp3', 0.8)],
      dash: [bossSfx('dash.mp3', 0.8)],
      damage: [bossSfx('damage1.mp3', 0.85), bossSfx('damage2.mp3', 0.85)],
    };
    this._bossSfxLast = {};
    // The other bosses' voices, built the first time their fight runs.
    this.bossVoices = {};

    // name -> AudioBuffer[] once probed; filled by _loadSoundSlots().
    this.slotBuffers = new Map();
    this.slotLast = new Map();
    this.slotsLoading = null;
    this.sawHum = null;
  }

  // Looks for every slot's files once (after the first user gesture, when
  // audio can play). Variants are probed in order until one is missing, so a
  // slot with no file costs one failed request per extension.
  _loadSoundSlots() {
    if (this.slotsLoading || !this.audioContext) return this.slotsLoading;
    const loadFile = (path) => fetch(assetUrl(path))
      .then((response) => (response.ok ? response.arrayBuffer() : null))
      .then((data) => (data ? this.audioContext.decodeAudioData(data) : null))
      .catch(() => null);
    const report = [];
    const loadVariant = async (name, index) => {
      const base = `${SFX_DIR}${name}${index === 1 ? '' : index}`;
      for (const ext of SFX_EXTENSIONS) {
        const buffer = await loadFile(`${base}.${ext}`);
        if (!buffer) continue;
        try {
          const slot = SOUND_SLOTS[name] || {};
          const prepared = prepareRecording(this.audioContext, buffer, {
            loop: Boolean(slot.loop),
            echoGate: slot.echoGate === undefined ? ECHO_GATE_DB : slot.echoGate,
          });
          report.push({
            file: `${base}.${ext}`,
            gain: `${prepared.gainDb >= 0 ? '+' : ''}${prepared.gainDb.toFixed(1)} dB`,
            trimmed: `${Math.round(prepared.cutMs)} ms`,
          });
          return prepared.buffer;
        } catch {
          return buffer;
        }
      }
      return null;
    };
    this.slotsLoading = Promise.all(Object.keys(SOUND_SLOTS).map(async (name) => {
      const buffers = [];
      for (let i = 1; i <= SFX_MAX_VARIANTS; i += 1) {
        const buffer = await loadVariant(name, i);
        if (!buffer) break;
        buffers.push(buffer);
      }
      if (buffers.length) this.slotBuffers.set(name, buffers);
    })).then(() => {
      // DevTools (F12): how much each recording was levelled and trimmed.
      if (report.length) {
        console.info('[audio] recorded sounds levelled (gain) and cut (silence + echo tail):');
        console.table(report);
      }
    });
    return this.slotsLoading;
  }

  hasSound(name) {
    return Boolean(this.slotBuffers.get(name)?.length);
  }

  // Plays a sound slot. Returns false when the slot has no file, so callers
  // can fall back to an older sound.
  playSound(name, { rate = 1, volume = 1 } = {}) {
    const buffers = this.slotBuffers.get(name);
    if (!buffers?.length) return false;
    if (this.muted || this.sfxVolume <= 0 || !this.audioContext) return true;
    const slot = SOUND_SLOTS[name] || {};
    let index = Math.floor(Math.random() * buffers.length);
    if (buffers.length > 1 && index === this.slotLast.get(name)) index = (index + 1) % buffers.length;
    this.slotLast.set(name, index);
    try {
      const context = this.audioContext;
      const source = context.createBufferSource();
      const gain = context.createGain();
      const jitter = slot.pitchJitter || 0;
      source.buffer = buffers[index];
      source.playbackRate.value = clamp(rate * (1 + (Math.random() * 2 - 1) * jitter), 0.5, 2);
      gain.gain.value = clamp((slot.volume ?? 0.8) * volume, 0, 1);
      source.connect(gain);
      gain.connect(this._getSfxBus());
      source.start();
    } catch {
      // Sound effects are non-essential.
    }
    return true;
  }

  // Starts a looping slot at volume 0; returns a voice for setLoopVolume /
  // stopLoop, or null when the slot has no file.
  _startLoop(name, targetGain = 0, destination = this._getSfxBus()) {
    const buffer = this.slotBuffers.get(name)?.[0];
    const context = this.audioContext;
    if (!buffer || !context || !destination) return null;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(targetGain, context.currentTime, 0.05);
    source.connect(gain);
    gain.connect(destination);
    source.start();
    return { source, gain, name };
  }

  _stopLoop(voice, fade = 0.25) {
    const context = this.audioContext;
    if (!voice || voice.stopping || !context) return;
    voice.stopping = true;
    const now = context.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
    voice.gain.gain.linearRampToValueAtTime(0, now + fade);
    voice.source.stop(now + fade + 0.02);
    voice.source.onended = () => {
      voice.source.disconnect();
      voice.gain.disconnect();
    };
  }

  // Static saws (breadcutters, sky cutter): one shared hum whose volume
  // follows the nearest saw. `distance` is px from the toast; Infinity = none.
  setSawHumDistance(distance) {
    const context = this.audioContext;
    if (!context || !this.hasSound('saw-loop')) return;
    const closeness = Number.isFinite(distance)
      ? clamp(1 - (distance - SAW_HUM_FULL_DISTANCE) / (SAW_HUM_RANGE - SAW_HUM_FULL_DISTANCE), 0, 1)
      : 0;
    const target = this.muted ? 0 : (SOUND_SLOTS['saw-loop'].volume * closeness * closeness);
    if (!this.sawHum) {
      if (target <= 0.001 || !this.unlocked) return;
      this.sawHum = this._startLoop('saw-loop', target);
      return;
    }
    this.sawHum.gain.gain.setTargetAtTime(target, context.currentTime, 0.08);
  }

  stopSawHum() {
    this._stopLoop(this.sawHum);
    this.sawHum = null;
  }

  _createAudioContext() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      return new AudioContextClass({ latencyHint: 'interactive' });
    } catch {
      return null;
    }
  }

  _createStoveTapBuffer() {
    if (!this.audioContext) return null;
    const sampleRate = this.audioContext.sampleRate;
    const frameCount = Math.max(1, Math.floor(sampleRate * 0.045));
    const buffer = this.audioContext.createBuffer(1, frameCount, sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i += 1) {
      const fade = 1 - i / frameCount;
      samples[i] = (Math.random() * 2 - 1) * fade;
    }
    return buffer;
  }

  _createSawWaveNoiseBuffer() {
    if (!this.audioContext) return null;
    const sampleRate = this.audioContext.sampleRate;
    const frameCount = Math.max(1, Math.floor(sampleRate * 2));
    const buffer = this.audioContext.createBuffer(1, frameCount, sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i += 1) {
      samples[i] = (Math.random() * 2 - 1) * 0.65;
    }
    return buffer;
  }

  _getSawWaveBus() {
    if (!this.audioContext) return null;
    if (!this.sawWaveBus) {
      this.sawWaveBus = this.audioContext.createGain();
      this.sawWaveBus.gain.value = 1;
      this.sawWaveBus.connect(this._getSfxBus());
    }
    return this.sawWaveBus;
  }

  _updateSawWaveMix(now = this.audioContext?.currentTime || 0, immediate = false) {
    const bus = this.sawWaveBus;
    if (!bus || !this.audioContext) return;
    const voiceCount = this.sawWaveVoices.size;
    const safeGain = voiceCount > 0 ? Math.min(1, 1 / voiceCount) : 1;
    bus.gain.cancelScheduledValues(now);
    if (immediate) {
      bus.gain.setValueAtTime(safeGain, now);
    } else {
      bus.gain.setTargetAtTime(safeGain, now, 0.025);
    }
  }

  _createSfx(source, volume) {
    const audio = new Audio(assetUrl(source));
    audio.preload = 'none';
    audio.volume = clamp(volume, 0, 1);
    return audio;
  }

  _primeSfx(source, voiceCount = 2) {
    if (this.sfxPools.has(source)) return;

    const voices = [source];
    source.preload = 'auto';
    source.load();
    for (let i = 1; i < voiceCount; i += 1) {
      const voice = source.cloneNode();
      voice.preload = 'auto';
      voice.volume = clamp(source.volume, 0, 1);
      voice.load();
      voices.push(voice);
    }
    this.sfxPools.set(source, { voices, nextVoice: 0 });
  }

  _preloadSfxBuffer(audio) {
    if (!this.audioContext || this.sfxBufferPromises.has(audio)) return;
    const promise = fetch(audio.src)
      .then((response) => {
        if (!response.ok) throw new Error(`Unable to load SFX: ${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => this.audioContext.decodeAudioData(data))
      .then((buffer) => {
        // MP3 encoders pad clips with silence; skip it for snappy timing.
        if (audio.trimSilence) {
          const data = buffer.getChannelData(0);
          let i = 0;
          while (i < data.length && Math.abs(data[i]) < 0.01) i++;
          audio.startOffset = Math.min(i, data.length - 1) / buffer.sampleRate;
        }
        this.sfxBuffers.set(audio, buffer);
        return buffer;
      });
    // Keep missing optional legacy clips from becoming unhandled rejections;
    // playSfx() still falls back to the native audio voice if needed.
    promise.catch(() => {});
    this.sfxBufferPromises.set(audio, promise);
  }

  _playBufferedSfx(audio, buffer, playbackRate = 1) {
    if (!this.audioContext || this.muted) return;
    const source = this.audioContext.createBufferSource();
    const gain = this.audioContext.createGain();
    source.buffer = buffer;
    source.playbackRate.value = clamp(Number(playbackRate) || 1, 0.5, 2);
    gain.gain.value = clamp(audio.volume, 0, 1);
    source.connect(gain);
    gain.connect(this._getSfxBus());
    source.start(0, audio.startOffset || 0);
  }

  playLandingSfx(surfaceType) {
    // Stove switch audio is driven once by the shared level-cycle clock, not by
    // each toast contact with a stove surface.
    if (surfaceType === 'stove') return;

    const variants = surfaceType === 'plate'
      ? this.sfxPlateLand
      : surfaceType === 'wood'
        ? this.sfxWoodLand
        : null;
    if (!variants?.length) {
      this.playSfx(this.sfxLand);
      return;
    }

    const lastIndex = this.lastLandingVariant[surfaceType];
    let nextIndex = Math.floor(Math.random() * variants.length);
    if (variants.length > 1 && nextIndex === lastIndex) {
      nextIndex = (nextIndex + 1 + Math.floor(Math.random() * (variants.length - 1))) % variants.length;
    }
    this.lastLandingVariant[surfaceType] = nextIndex;
    this.playSfx(variants[nextIndex]);
  }

  playStoveSwitchSfx() {
    const now = performance.now();
    if (now - this.lastStoveSwitchSfxAt < 250) return;
    this.lastStoveSwitchSfxAt = now;

    const variants = this.sfxStoveClick;
    if (!variants?.length) return;

    let nextIndex = Math.floor(Math.random() * variants.length);
    const lastIndex = this.lastLandingVariant.stove;
    if (variants.length > 1 && nextIndex === lastIndex) {
      nextIndex = (nextIndex + 1 + Math.floor(Math.random() * (variants.length - 1))) % variants.length;
    }
    this.lastLandingVariant.stove = nextIndex;
    this.playSfx(variants[nextIndex]);
  }

  playSawCutSfx() {
    if (!this.playSound('saw-cut')) this.playSfx(this.sfxSawCut);
  }

  // Death sounds for the other hazards (silent until their files exist).
  playDeathSfx(deathType) {
    const slot = { fork: 'fork-hit', knife: 'knife-cut', squish: 'squish', knock: 'knock', stone: 'knock' }[deathType];
    if (slot) this.playSound(slot);
  }

  startSawWaveSfx() {
    const context = this.audioContext;
    const bus = this._getSawWaveBus();
    if (this.muted || !this.unlocked || !context || !bus) return null;

    // A recorded loop replaces the synthesized placeholder hum.
    if (this.hasSound('saw-wave-loop')) {
      const loop = this._startLoop('saw-wave-loop', SOUND_SLOTS['saw-wave-loop'].volume, bus);
      if (!loop) return null;
      const voice = { loop, stopping: false };
      this.sawWaveVoices.add(voice);
      this._updateSawWaveMix(context.currentTime, true);
      loop.source.addEventListener('ended', () => {
        this.sawWaveVoices.delete(voice);
        this._updateSawWaveMix(context.currentTime);
      });
      return voice;
    }
    if (!this.sawWaveNoiseBuffer) return null;

    const now = context.currentTime;
    const pitch = 0.92 + Math.random() * 0.16;
    const noise = context.createBufferSource();
    const bandpass = context.createBiquadFilter();
    const lowpass = context.createBiquadFilter();
    const noiseLevel = context.createGain();
    const hum = context.createOscillator();
    const humLevel = context.createGain();
    const envelope = context.createGain();

    noise.buffer = this.sawWaveNoiseBuffer;
    noise.loop = true;
    noise.playbackRate.setValueAtTime(pitch, now);
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(1050 * pitch, now);
    bandpass.Q.setValueAtTime(0.65, now);
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(2700, now);
    lowpass.Q.setValueAtTime(0.55, now);
    noiseLevel.gain.setValueAtTime(0.9, now);
    hum.type = 'sine';
    hum.frequency.setValueAtTime(148 * pitch, now);
    humLevel.gain.setValueAtTime(0.18, now);
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(0.42, now + 0.15);

    noise.connect(bandpass);
    bandpass.connect(lowpass);
    lowpass.connect(noiseLevel);
    noiseLevel.connect(envelope);
    hum.connect(humLevel);
    humLevel.connect(envelope);
    envelope.connect(bus);

    const voice = { noise, hum, envelope, startedAt: now, stopping: false };
    this.sawWaveVoices.add(voice);
    this._updateSawWaveMix(now, true);
    noise.start(now);
    hum.start(now);
    return voice;
  }

  stopSawWaveSfx(voice) {
    const context = this.audioContext;
    if (!voice || voice.stopping || !context) return;
    if (voice.loop) {
      voice.stopping = true;
      this._stopLoop(voice.loop);
      return;
    }
    const now = context.currentTime;
    const fadeInProgress = clamp((now - voice.startedAt) / 0.15, 0, 1);
    voice.stopping = true;
    voice.envelope.gain.cancelScheduledValues(now);
    voice.envelope.gain.setValueAtTime(0.42 * fadeInProgress, now);
    voice.envelope.gain.linearRampToValueAtTime(0, now + 0.25);
    voice.noise.stop(now + 0.26);
    voice.hum.stop(now + 0.26);
    voice.noise.onended = () => {
      this.sawWaveVoices.delete(voice);
      this._updateSawWaveMix(context.currentTime);
      voice.noise.disconnect();
      voice.hum.disconnect();
      voice.envelope.disconnect();
    };
  }

  stopAllSawWaveSfx() {
    for (const voice of this.sawWaveVoices) this.stopSawWaveSfx(voice);
  }

  // Decode every Baron clip up front so the first play isn't late.
  preloadBossSfx() {
    if (this._bossSfxPreloaded || !this.sfxBoss) return;
    this._bossSfxPreloaded = true;
    for (const list of Object.values(this.sfxBoss)) {
      for (const audio of list) {
        audio.trimSilence = true;
        if (this.audioContext) this._preloadSfxBuffer(audio);
        else this._primeSfx(audio);
      }
    }
  }

  // Plays a Brioche Baron sound; variants avoid repeating the previous one.
  playBossSfx(name) {
    const variants = this.sfxBoss?.[name];
    if (!variants?.length) return;
    let index = Math.floor(Math.random() * variants.length);
    if (variants.length > 1 && index === this._bossSfxLast[name]) index = (index + 1) % variants.length;
    this._bossSfxLast[name] = index;
    this.playSfx(variants[index]);
  }

  // Builds (once) and decodes a boss's voice set from BOSS_VOICES.
  preloadBossVoices(boss) {
    if (this.bossVoices[boss] || !BOSS_VOICES[boss]) return this.bossVoices[boss];
    const set = {};
    for (const [name, [count, volume]] of Object.entries(BOSS_VOICES[boss])) {
      const files = count === 1 ? [`${name}.mp3`] : Array.from({ length: count }, (_, i) => `${name}${i + 1}.mp3`);
      set[name] = files.map((file) => {
        const audio = this._createSfx(`assets/bosses/sounds/${boss}/${file}`, volume);
        audio.trimSilence = true;
        if (this.audioContext) this._preloadSfxBuffer(audio);
        else this._primeSfx(audio);
        return audio;
      });
    }
    this.bossVoices[boss] = set;
    this._bossSfxLast[boss] = {};
    return set;
  }

  // Plays one of a boss's voice lines; false when the boss has no such line.
  playBossVoice(boss, name) {
    const variants = this.preloadBossVoices(boss)?.[name];
    if (!variants?.length) return false;
    const last = this._bossSfxLast[boss];
    let index = Math.floor(Math.random() * variants.length);
    if (variants.length > 1 && index === last[name]) index = (index + 1) % variants.length;
    last[name] = index;
    this.playSfx(variants[index]);
    return true;
  }

  playBanditSfx(name) {
    this.playBossVoice('bandit', name);
  }

  playGolemSfx(name) {
    this.playBossVoice('golem', name);
  }

  playBurnSfx() {
    this.playSfx(this.sfxBurn);
  }

  playStoveBlinkTap() {
    const context = this.audioContext;
    if (this.muted || !this.unlocked || context?.state !== 'running' || !this.stoveTapBuffer) return;

    try {
      const now = context.currentTime;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      source.buffer = this.stoveTapBuffer;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1900, now);
      filter.Q.setValueAtTime(0.7, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this._getSfxBus());
      source.start(now);
      source.stop(now + 0.05);
    } catch {
      // A brief warning tick is non-essential and should never interrupt play.
    }
  }

  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    if (this.audioContext?.state === 'suspended') this.audioContext.resume().catch(() => {});
    this._loadSoundSlots();
  }

  toggleMute() {
    this.muted = !this.muted;
    this._applyMusicVolume();
    return this.muted;
  }

  setMusicVolume(value) {
    this.musicVolume = clamp(Number(value), 0, 1);
    localStorage.setItem('toast_toss_music_volume', this.musicVolume.toString());
    if (this.musicVolume > 0 && this.muted) this.muted = false;
    this._applyMusicVolume();
    return this.musicVolume;
  }

  setSfxVolume(value) {
    this.sfxVolume = clamp(Number(value), 0, 1);
    localStorage.setItem('toast_toss_sfx_volume', this.sfxVolume.toString());
    if (this.sfxVolume > 0 && this.muted) {
      this.muted = false;
      this._applyMusicVolume();
    }
    if (this.sfxBus) this.sfxBus.gain.value = this.sfxVolume;
    return this.sfxVolume;
  }

  // Every effect goes through this bus, so the SFX slider scales them all.
  _getSfxBus() {
    if (!this.sfxBus) {
      this.sfxBus = this.audioContext.createGain();
      this.sfxBus.gain.value = this.sfxVolume;
      this.sfxBus.connect(this.audioContext.destination);
    }
    return this.sfxBus;
  }

  playSfx(audio, playbackRate = 1) {
    if (this.muted || !audio || this.sfxVolume <= 0) return;
    try {
      if (this.audioContext) {
        const buffer = this.sfxBuffers.get(audio);
        if (buffer) {
          this._playBufferedSfx(audio, buffer, playbackRate);
          return;
        }
        // Prepare only effects that are actually used. Playback still starts
        // immediately through HTML audio while this optional decode runs.
        this._preloadSfxBuffer(audio);
      }
      this._playHtmlSfx(audio, playbackRate);
    } catch (error) {
      // Audio is non-essential; browsers may reject playback until a gesture.
    }
  }

  _schedulePackTone(frequency, startAt, duration, amplitude, waveform = 'sine') {
    const context = this.audioContext;
    if (!context) return;

    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(frequency, startAt);
    envelope.gain.setValueAtTime(0.0001, startAt);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, amplitude), startAt + 0.025);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(envelope);
    envelope.connect(this._getSfxBus());
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.02);
  }

  playToastPackUpgrade(growthUnits = 1) {
    if (this.muted) return;
    const context = this.audioContext;
    if (!context) {
      this.playSfx(this.sfxToastPackTap);
      return;
    }

    // Each tap steps to the next note in a wide, bright major-scale climb.
    // Growth units also persist across resumed pack openings, so the pitch
    // continues from the player's saved progress rather than starting over.
    const scaleSemitones = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
    const step = Math.max(0, Math.min(scaleSemitones.length - 1, Math.floor(Number(growthUnits) || 1) - 1));
    const midi = 48 + scaleSemitones[step];
    const root = 440 * (2 ** ((midi - 69) / 12));
    const now = context.currentTime + 0.012;
    const volume = clamp(this.sfxToastPackTap?.volume ?? 0.66, 0, 1);

    // A rounded fundamental, a soft fifth, and a high octave give every rising
    // step a fuller, more triumphant upgrade sting than a dry click.
    this._schedulePackTone(root, now, 0.38, volume * 0.22, 'triangle');
    this._schedulePackTone(root * 1.5, now + 0.025, 0.34, volume * 0.11, 'sine');
    this._schedulePackTone(root * 2, now + 0.035, 0.42, volume * 0.14, 'sine');
  }

  playToastPackReward(rarityIndex = 0) {
    if (this.muted) return;
    const context = this.audioContext;
    if (!context) {
      this.playSfx(this.sfxToastPackReward, 1 + Math.max(0, rarityIndex) * 0.04);
      return;
    }

    // The reveal resolves the rising taps into an ascending, layered fanfare.
    const rarityRoots = [60, 62, 64, 67, 69];
    const rootMidi = rarityRoots[Math.max(0, Math.min(rarityRoots.length - 1, Math.floor(Number(rarityIndex) || 0)))];
    const root = 440 * (2 ** ((rootMidi - 69) / 12));
    const now = context.currentTime + 0.015;
    const volume = clamp(this.sfxToastPackReward?.volume ?? 0.82, 0, 1);
    const notes = [0, 7, 12, 16, 19];

    notes.forEach((semitones, index) => {
      const frequency = root * (2 ** (semitones / 12));
      const startAt = now + index * 0.085;
      this._schedulePackTone(frequency, startAt, 1.05, volume * (index === 0 ? 0.18 : 0.13), 'triangle');
      this._schedulePackTone(frequency * 2, startAt + 0.015, 0.82, volume * 0.055, 'sine');
    });
    // Low, short swell under the bright notes adds weight to the reveal.
    this._schedulePackTone(root / 2, now, 0.42, volume * 0.12, 'sine');
  }

  _playHtmlSfx(audio, playbackRate = 1) {
    if (!this.sfxPools.has(audio)) this._primeSfx(audio);
    const pool = this.sfxPools.get(audio);
    const voice = pool.voices[pool.nextVoice];
    pool.nextVoice = (pool.nextVoice + 1) % pool.voices.length;
    voice.pause();
    voice.currentTime = 0;
    voice.volume = clamp(audio.volume * this.sfxVolume, 0, 1);
    voice.playbackRate = clamp(Number(playbackRate) || 1, 0.5, 2);
    voice.play().catch(() => {});
  }

  // Resolves to { buffer, loopStart } for a LEVEL_MUSIC_TRACKS key.
  _loadLevelMusic(trackName) {
    let promise = this.levelMusicBuffers.get(trackName);
    if (!promise) {
      const track = LEVEL_MUSIC_TRACKS[trackName];
      promise = fetch(assetUrl(track.path))
        .then((response) => {
          if (!response.ok) throw new Error(`Unable to load music: ${response.status}`);
          return response.arrayBuffer();
        })
        .then((data) => this.audioContext.decodeAudioData(data))
        .then((buffer) => {
          if (!track.introBars) return this._buildLoopFromStart(buffer);
          const loopStart = Math.min(track.introBars * MUSIC_BAR_SECONDS, buffer.duration / 2);
          this._smoothMusicLoopSeam(buffer, loopStart);
          return { buffer, loopStart };
        });
      this.levelMusicBuffers.set(trackName, promise);
      // Allow a later level start to try again after a failed load.
      promise.catch(() => { this.levelMusicBuffers.delete(trackName); });
    }
    return promise;
  }

  // Equal-power crossfade of the buffer's tail into the audio that leads up to
  // loopStart, so the end flows into the loop point like it does mid-song.
  _smoothMusicLoopSeam(buffer, loopStart) {
    const end = buffer.length;
    const loopFrame = Math.round(loopStart * buffer.sampleRate);
    const fadeFrames = Math.min(Math.round(MUSIC_SEAM_SECONDS * buffer.sampleRate), loopFrame, end - loopFrame);
    for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < fadeFrames; i += 1) {
        const t = (i + 1) / fadeFrames;
        const tail = end - fadeFrames + i;
        const lead = loopFrame - fadeFrames + i;
        data[tail] = data[tail] * Math.cos(t * Math.PI / 2) + data[lead] * Math.sin(t * Math.PI / 2);
      }
    }
  }

  // A track with no intro loops back to its very start, so there is no audio
  // "before the loop point" to blend the end into, and the file's first bar
  // starts dry (without the ringing the previous bar leaves mid-song). So the
  // loop gets its own copy whose head starts as the bar after an earlier
  // phrase end that sounds like the file's end (the same spot in the phrase,
  // e.g. bar 13 of 16), then crossfades into the real bar 1. Buffer = the
  // original once (the first play) + that copy (looped forever), so the beat
  // never shifts.
  _buildLoopFromStart(buffer) {
    const rate = buffer.sampleRate;
    const frames = buffer.length;
    const barFrames = MUSIC_BAR_SECONDS * rate;
    const bars = Math.round(frames / barFrames);
    const fadeFrames = Math.round(MUSIC_LOOP_HEAD_SECONDS * rate);
    const window = Math.round(0.25 * rate);
    const mono = (i) => {
      let sum = 0;
      for (let c = 0; c < buffer.numberOfChannels; c += 1) sum += buffer.getChannelData(c)[i];
      return sum;
    };
    // The bar boundary whose lead-in best matches the file's end.
    let best = null;
    for (let bar = 2; bar < bars; bar += 1) {
      const at = Math.round(bar * barFrames);
      if (at - window < 0 || at + fadeFrames > frames) continue;
      let dot = 0;
      let a = 0;
      let b = 0;
      for (let i = 0; i < window; i += 4) {
        const u = mono(frames - window + i);
        const v = mono(at - window + i);
        dot += u * v;
        a += u * u;
        b += v * v;
      }
      const match = dot / Math.sqrt(a * b || 1);
      if (!best || match > best.match) best = { at, match };
    }

    const out = this.audioContext.createBuffer(buffer.numberOfChannels, frames * 2, rate);
    for (let c = 0; c < buffer.numberOfChannels; c += 1) {
      const data = buffer.getChannelData(c);
      const target = out.getChannelData(c);
      target.set(data, 0);
      target.set(data, frames);
      if (!best || best.match < 0.5) {
        // No matching spot: at least remove the click with a tiny dip.
        const dip = Math.min(Math.round(0.004 * rate), frames);
        for (let i = 0; i < dip; i += 1) {
          const g = i / dip;
          target[frames + i] *= g;
          target[frames * 2 - 1 - i] *= g;
        }
        continue;
      }
      for (let i = 0; i < fadeFrames; i += 1) {
        const t = (i + 1) / fadeFrames;
        target[frames + i] = data[best.at + i] * Math.cos(t * Math.PI / 2) + data[i] * Math.sin(t * Math.PI / 2);
      }
    }
    return { buffer: out, loopStart: frames / rate };
  }

  // Safe to call on every level load: the same track carries on through
  // retries and next levels, so its intro only plays after a stop or a
  // switch to another track. trackName: 'main' | 'multiplayer' | 'boss' | 'menu'.
  startLevelMusic(trackName = 'main') {
    const context = this.audioContext;
    if (!context || !LEVEL_MUSIC_TRACKS[trackName]) return;
    if (this.levelMusic?.track === trackName) return;
    this.stopLevelMusic();

    const session = { track: trackName, sources: [], fade: null };
    this.levelMusic = session;
    // Scheduling below also works while suspended; playback begins on resume.
    if (context.state === 'suspended') context.resume().catch(() => {});

    this._loadLevelMusic(trackName).then(({ buffer, loopStart }) => {
      if (this.levelMusic !== session) return;

      session.fade = context.createGain();
      session.fade.connect(this._getMusicBus());
      const source = context.createBufferSource();
      source.buffer = buffer;
      // Plays from 0 once, then loops between the intro's end and the file's end.
      source.loop = true;
      source.loopStart = loopStart;
      source.loopEnd = buffer.duration;
      source.connect(session.fade);
      session.sources = [source];
      source.start(context.currentTime + 0.05);
    }).catch(() => {
      // Music is non-essential; the level plays on without it.
      if (this.levelMusic === session) this.levelMusic = null;
    });
  }

  stopLevelMusic() {
    this.stopSawHum();
    const session = this.levelMusic;
    if (!session) return;
    this.levelMusic = null;
    if (!session.fade) return;

    const { fade, sources } = session;
    const now = this.audioContext.currentTime;
    const stopAt = now + MUSIC_FADE_OUT_SECONDS;
    fade.gain.setValueAtTime(1, now);
    fade.gain.linearRampToValueAtTime(0, stopAt);
    sources.at(-1).onended = () => fade.disconnect();
    sources.forEach((source) => source.stop(stopAt));
  }

  _getMusicBus() {
    if (!this.musicBus) {
      this.musicBus = this.audioContext.createGain();
      this.musicBus.gain.value = this.muted ? 0 : clamp(this.musicVolume, 0, 1);
      this.musicBus.connect(this.audioContext.destination);
    }
    return this.musicBus;
  }

  _applyMusicVolume() {
    if (!this.musicBus) return;
    this.musicBus.gain.value = this.muted ? 0 : clamp(this.musicVolume, 0, 1);
  }
}
