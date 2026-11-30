import { formatTime as formatRunTime } from './time-format.js';
import { LEVELS, BOSS_LEVEL_INDEXES } from './levels.js';
import { RaceConnection, RACE_SERVER_ENABLED, normalizeRaceCode } from './race-net.js';
import { decodeLevelCode, unpackLevel } from './level-code.js';
import { toCommunityLevel } from './community-editor.js';
import { serverPost, serverRequest } from './online-leaderboard.js';

// Multiplayer race: two players connected by a room code pick a level and get
// a fixed amount of time to set their best clear. Each sees the other as a
// ghost — live until the opponent's first clear, then a replay of their best
// run synced to the viewer's own attempt. Crumbs can optionally be wagered;
// both stakes are taken at the start and the winner gets both back.
//
// Messages over the data channel:
//   hello    { name, maxLevel, crumbs, skin }
//   crumbs   { crumbs }
//   settings { mode, level, communityId, rolled, duration, wager }   host → guest
//   ready    { ready }
//   start    { mode, level, communityId, rolled, duration, wager }   host → guest
//
// Levels: mode 'story' races story level `level`; 'community' races the
// published community level `communityId` (both players load it by its ID
// before they can be ready); 'random' is either, picked by the host from the
// story levels open to both and the community lists, and kept secret until
// the countdown. A race on a community level posts no leaderboard times.
//   pos      { x, y, a, f, v }                  live position, ~20 Hz
//   best     { time, frames }                   new personal best + its run
//   final    { best }                           sent when the race clock ends
//   lobby                                        back in the lobby (rematch)
//   leave

const DURATION_OPTIONS = [2, 3, 5, 10]; // minutes
const BOSS_LEVELS = BOSS_LEVEL_INDEXES;
const COUNTDOWN_MS = 3000;
const POS_SEND_MS = 50;
const SAMPLE_MS = 50;
const MAX_SAMPLES = 12000; // 10 minutes at 20 Hz
const MAX_FRAMES_SENT = 6000;
const FINAL_WAIT_MS = 4000;
const RACE_PHASES = new Set(['countdown', 'racing', 'finishing']);
const LEVEL_MODES = [
  ['story', 'Story level'],
  ['community', 'Community level'],
  ['random', 'Random level'],
];

function cleanCommunityId(value) {
  const id = String(value || '').trim().toUpperCase();
  return /^[A-Z0-9]{7}$/.test(id) ? id : '';
}

function formatTime(seconds) {
  return Number.isFinite(seconds) ? `${formatRunTime(seconds)}s` : '—';
}

function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function cleanName(value) {
  return String(value || 'Player').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 18) || 'Player';
}

function cleanFrames(frames) {
  if (!Array.isArray(frames)) return null;
  const clean = [];
  for (const frame of frames.slice(0, MAX_SAMPLES)) {
    if (!Array.isArray(frame) || frame.length < 4) continue;
    const [t, x, y, a, f] = frame.map(Number);
    if (![t, x, y, a].every(Number.isFinite)) continue;
    clean.push([t, x, y, a, f ? 1 : 0]);
  }
  return clean.length ? clean : null;
}

export class RaceMode {
  constructor(game) {
    this.game = game;
    this.ui = game.gameUI;
    this.conn = null;
    this.phase = 'idle'; // idle | home | connecting | lobby | countdown | racing | finishing | results
    // Community levels loaded for races, by ID:
    // { state: 'loading'|'ready'|'error', name, author, packed, creatorTime, error }.
    this.communityLevels = new Map();
    // The community levels the host can pick from (top + newest pages), loaded once.
    this.communityList = null;
    this.communityListPromise = null;
    this._resetSession();
    this._buildOverlay();
    this._buildHud();
  }

  get active() {
    return RACE_PHASES.has(this.phase);
  }

  // ---------------------------------------------------------------- menu flow

  open() {
    if (!RACE_SERVER_ENABLED) {
      this._showHome('Multiplayer needs the online server, which is not configured.');
      return;
    }
    this._showHome();
  }

  _resetSession() {
    this.isHost = false;
    this.code = '';
    this.opponent = null;
    this.opponentConnected = false;
    this.settings = { mode: 'story', level: 0, communityId: '', duration: 3, wager: 0 };
    this.idDraft = '';
    this.idError = '';
    this.meReady = false;
    this.oppReady = false;
    this.oppInLobby = true;
  }

  _showHome(error = '') {
    this._closeConnection();
    this._resetSession();
    this.phase = 'home';
    const body = this._openPanel('Multiplayer');

    const card = this._el('div', 'padding:14px 16px; margin-bottom:16px; border:2px solid rgba(200,132,60,0.55); border-radius:12px; background:rgba(255,248,232,0.88);');
    card.appendChild(this._el('div', 'font-size:24px; margin-bottom:4px;', 'Race'));
    card.appendChild(this._el('div', 'font-size:15px; color:#80532f; line-height:1.3; margin-bottom:14px;',
      'Invite a friend with a code, pick a level and race for the best time. Optionally bet crumbs.'));

    const hostBtn = this.ui._actionButton('Create room');
    hostBtn.style.cssText += ' display:block; width:100%; margin-bottom:12px;';
    hostBtn.onclick = () => this._host();
    card.appendChild(hostBtn);

    const joinRow = this._el('div', 'display:grid; grid-template-columns:1fr auto; gap:8px;');
    const codeInput = document.createElement('input');
    codeInput.type = 'text';
    codeInput.maxLength = 6;
    codeInput.placeholder = 'CODE';
    codeInput.autocomplete = 'off';
    codeInput.spellcheck = false;
    codeInput.style.cssText = this._inputStyle() + ' text-transform:uppercase; letter-spacing:4px; text-align:center;';
    codeInput.oninput = () => { codeInput.value = normalizeRaceCode(codeInput.value); };
    const joinBtn = this.ui._actionButton('Join');
    joinBtn.style.minWidth = '96px';
    const join = () => this._join(codeInput.value);
    joinBtn.onclick = join;
    codeInput.onkeydown = (event) => { if (event.key === 'Enter') join(); };
    joinRow.append(codeInput, joinBtn);
    card.appendChild(joinRow);
    body.appendChild(card);

    const levelsCard = this._el('div', 'padding:14px 16px; margin-bottom:16px; border:2px solid rgba(200,132,60,0.55); border-radius:12px; background:rgba(255,248,232,0.88);');
    levelsCard.appendChild(this._el('div', 'font-size:24px; margin-bottom:4px;', 'Player levels'));
    levelsCard.appendChild(this._el('div', 'font-size:15px; color:#80532f; line-height:1.3; margin-bottom:14px;',
      'Build your own levels and share them, or play levels made by other players.'));
    const levelButtons = this._el('div', 'display:grid; grid-template-columns:1fr 1fr; gap:8px;');
    const builderBtn = this.ui._actionButton('Level Builder');
    builderBtn.onclick = () => {
      this.phase = 'idle';
      this.game.community.openBuilder();
    };
    const browseBtn = this.ui._actionButton('Community Levels');
    browseBtn.onclick = () => {
      this.phase = 'idle';
      this.game.community.openBrowser();
    };
    levelButtons.append(builderBtn, browseBtn);
    levelsCard.appendChild(levelButtons);
    body.appendChild(levelsCard);

    if (error) body.appendChild(this._notice(error, true));
    body.appendChild(this._backButton('Back', () => this.close()));
    if (!RACE_SERVER_ENABLED) {
      hostBtn.disabled = true;
      joinBtn.disabled = true;
    }
  }

  close() {
    this._abandon();
    this._closeConnection();
    this.phase = 'idle';
    this.overlay.style.display = 'none';
    this.game._showMainMenu();
  }

  _showConnecting(status, code = '') {
    this.phase = 'connecting';
    const body = this._openPanel(this.isHost ? 'Race room' : 'Joining room');
    if (code) {
      body.appendChild(this._el('div', 'text-align:center; font-size:16px; color:#80532f;', 'Send this code to a friend:'));
      const codeRow = this._el('div', 'display:flex; justify-content:center; align-items:center; gap:10px; margin:8px 0 16px;');
      codeRow.appendChild(this._el('div', 'font-size:44px; letter-spacing:6px; color:#332014; text-shadow:2px 2px 0 #fff;', code));
      const copy = this.ui._actionButton('Copy');
      copy.onclick = () => {
        navigator.clipboard?.writeText(code).then(() => { copy.textContent = 'Copied!'; }, () => {});
      };
      codeRow.appendChild(copy);
      body.appendChild(codeRow);
    }
    this.connectingStatus = this._el('div', 'text-align:center; font-size:17px; margin-bottom:18px;', status);
    body.appendChild(this.connectingStatus);
    body.appendChild(this._backButton('Cancel', () => this._showHome()));
  }

  async _host() {
    this._resetSession();
    this.isHost = true;
    this.settings.level = this._firstRaceLevel(this.game._levelUnlockLimit());
    this.conn = this._makeConnection();
    this._showConnecting('Creating room…');
    try {
      const code = await this.conn.host();
      if (!code || this.phase !== 'connecting') return;
      this.code = code;
      this._showConnecting('Waiting for a friend to join…', code);
    } catch (error) {
      if (this.phase === 'connecting') this._showHome(error.message);
    }
  }

  async _join(rawCode) {
    const code = normalizeRaceCode(rawCode);
    if (code.length !== 6) {
      this._showHome('Codes have 6 letters and numbers.');
      return;
    }
    this._resetSession();
    this.code = code;
    this.conn = this._makeConnection();
    this._showConnecting('Looking for the room…');
    try {
      await this.conn.join(code);
    } catch (error) {
      if (this.phase === 'connecting') this._showHome(error.message);
    }
  }

  _makeConnection() {
    const conn = new RaceConnection({
      onStatus: (text) => {
        if (this.conn === conn && this.phase === 'connecting' && this.connectingStatus) {
          this.connectingStatus.textContent = text;
        }
      },
      onOpen: () => {
        if (this.conn !== conn) return;
        this.opponentConnected = true;
        this._send({
          type: 'hello',
          name: this.game.username,
          maxLevel: this.game._levelUnlockLimit(),
          crumbs: this.game.crumbs,
          skin: this.game.selectedSkin,
        });
      },
      onMessage: (message) => {
        if (this.conn === conn) this._onMessage(message);
      },
      onClose: (reason) => {
        if (this.conn === conn) this._onOpponentGone(reason);
      },
    });
    return conn;
  }

  _closeConnection() {
    this.conn?.close();
    this.conn = null;
    this.opponentConnected = false;
  }

  _send(message) {
    return this.conn?.send(message) || false;
  }

  // ------------------------------------------------------------------ lobby

  _enterLobby() {
    this.phase = 'lobby';
    this.meReady = false;
    this._hideHud();
    if (this.game.state !== 'MENU') this.game._showMainMenu();
    this._renderLobby();
  }

  _maxSharedLevel() {
    const opponentMax = Number.isInteger(this.opponent?.maxLevel) ? this.opponent.maxLevel : 0;
    return Math.max(0, Math.min(this.game._levelUnlockLimit(), opponentMax, LEVELS.length - 1));
  }

  _firstRaceLevel(max) {
    for (let i = 0; i <= max; i++) if (!BOSS_LEVELS.has(i)) return i;
    return 0;
  }

  _maxWager() {
    return Math.max(0, Math.min(this.game.crumbs, Number(this.opponent?.crumbs) || 0));
  }

  _renderLobby() {
    if (this.phase !== 'lobby') return;
    const body = this._openPanel('Race lobby');
    const opponentName = this.opponent?.name || 'Opponent';

    const players = this._el('div', 'display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:16px;');
    players.appendChild(this._playerCard(`${this.game.username} (you)`, this.meReady));
    players.appendChild(this._playerCard(opponentName, this.oppReady, !this.oppInLobby));
    body.appendChild(players);

    const maxLevel = this._maxSharedLevel();
    const rows = this._el('div', 'display:flex; flex-direction:column; gap:12px; margin-bottom:16px;');

    if (this.isHost) {
      this._appendHostLevelRows(rows, maxLevel);

      const durationSelect = document.createElement('select');
      durationSelect.style.cssText = this._inputStyle();
      for (const minutes of DURATION_OPTIONS) {
        const option = document.createElement('option');
        option.value = String(minutes);
        option.textContent = `${minutes} minutes`;
        durationSelect.appendChild(option);
      }
      durationSelect.value = String(this.settings.duration);
      durationSelect.onchange = () => this._setSetting('duration', Number(durationSelect.value));
      rows.appendChild(this._settingRow('Time', durationSelect));

      const wagerInput = document.createElement('input');
      wagerInput.type = 'number';
      wagerInput.min = '0';
      wagerInput.step = '1';
      wagerInput.max = String(this._maxWager());
      wagerInput.value = String(this.settings.wager);
      wagerInput.style.cssText = this._inputStyle();
      wagerInput.onchange = () => {
        const wager = Math.max(0, Math.min(this._maxWager(), Math.floor(Number(wagerInput.value) || 0)));
        this._setSetting('wager', wager);
      };
      rows.appendChild(this._settingRow('Bet (crumbs)', wagerInput));
      rows.appendChild(this._el('div', 'font-size:13px; color:#80532f; margin-top:-6px;',
        `0 = no bet. Max ${this._maxWager()} (what you both can pay). Story levels up to ${maxLevel + 1} are open for both of you.`));
    } else {
      rows.appendChild(this._settingRow('Level', this._el('div', 'font-size:18px;', this._levelLabel(this.settings))));
      rows.appendChild(this._settingRow('Time', this._el('div', 'font-size:18px;', `${this.settings.duration} minutes`)));
      rows.appendChild(this._settingRow('Bet (crumbs)', this._el('div', 'font-size:18px;',
        this.settings.wager > 0 ? `${this.settings.wager}` : 'No bet')));
      rows.appendChild(this._el('div', 'font-size:13px; color:#80532f; margin-top:-6px;', `${opponentName} picks the level, time and bet.`));
    }
    body.appendChild(rows);
    const levelNote = this._levelStatus(this.settings);
    if (levelNote) body.appendChild(this._notice(levelNote.text, levelNote.isError));

    const canAfford = this.game.crumbs >= this.settings.wager;
    if (!canAfford) body.appendChild(this._notice(`You need ${this.settings.wager} crumbs for this bet.`, true));
    if (this.settings.wager > 0 && canAfford) {
      body.appendChild(this._notice(`Winner takes ${this.settings.wager * 2} crumbs. A draw refunds both bets. Leaving the race forfeits your bet.`));
    }

    const footer = this._el('div', 'display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:6px;');
    const leave = this.ui._actionButton('Leave');
    leave.style.background = '#5c3a21';
    leave.style.borderColor = '#8e5b34';
    leave.onclick = () => this._leaveRoom();
    const ready = this.ui._actionButton(this.meReady ? 'Not ready' : 'Ready!');
    ready.disabled = !canAfford || !this.opponentConnected || !this._levelReady(this.settings);
    if (ready.disabled) ready.style.opacity = '0.55';
    ready.onclick = () => this._setReady(!this.meReady);
    footer.append(leave, ready);
    body.appendChild(footer);
  }

  // The host's level rows: where the level comes from, then the pick itself.
  _appendHostLevelRows(rows, maxLevel) {
    const modeSelect = document.createElement('select');
    modeSelect.style.cssText = this._inputStyle();
    for (const [mode, label] of LEVEL_MODES) {
      const option = document.createElement('option');
      option.value = mode;
      option.textContent = label;
      modeSelect.appendChild(option);
    }
    modeSelect.value = this.settings.mode;
    modeSelect.onchange = () => this._setLevelMode(modeSelect.value);
    rows.appendChild(this._settingRow('Levels', modeSelect));

    if (this.settings.mode === 'story') {
      const levelSelect = document.createElement('select');
      levelSelect.style.cssText = this._inputStyle();
      for (let i = 0; i <= maxLevel; i++) {
        if (BOSS_LEVELS.has(i)) continue;
        const option = document.createElement('option');
        option.value = String(i);
        option.textContent = `${i + 1} · ${LEVELS[i].name}`;
        levelSelect.appendChild(option);
      }
      if (this.settings.level > maxLevel || BOSS_LEVELS.has(this.settings.level)) {
        this.settings.level = this._firstRaceLevel(maxLevel);
      }
      levelSelect.value = String(this.settings.level);
      levelSelect.onchange = () => this._setSetting('level', Number(levelSelect.value));
      rows.appendChild(this._settingRow('Level', levelSelect));
    } else if (this.settings.mode === 'community') {
      const levelSelect = document.createElement('select');
      levelSelect.style.cssText = this._inputStyle();
      const choices = [...(this.communityList || [])];
      const current = this.settings.communityId;
      if (current && !choices.some((level) => level.id === current)) {
        const entry = this.communityLevels.get(current);
        choices.unshift({ id: current, name: entry?.name || current, author: entry?.author || '' });
      }
      if (!current) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = this.communityList ? '— Pick a level —' : 'Loading levels…';
        levelSelect.appendChild(option);
      }
      for (const level of choices) {
        const option = document.createElement('option');
        option.value = level.id;
        option.textContent = level.author ? `${level.name} · by ${level.author}` : level.name;
        option.setAttribute('translate', 'no');
        levelSelect.appendChild(option);
      }
      levelSelect.value = current;
      levelSelect.onchange = () => this._pickCommunityLevel(levelSelect.value);
      rows.appendChild(this._settingRow('Level', levelSelect));

      const idRow = this._el('div', 'display:grid; grid-template-columns:1fr auto; gap:8px;');
      const idInput = document.createElement('input');
      idInput.type = 'text';
      idInput.maxLength = 7;
      idInput.placeholder = 'Level ID';
      idInput.value = this.idDraft;
      idInput.style.cssText = this._inputStyle() + ' text-transform:uppercase; letter-spacing:3px;';
      idInput.oninput = () => { this.idDraft = idInput.value; };
      const load = this.ui._actionButton('Load');
      const submit = () => {
        const id = cleanCommunityId(idInput.value);
        if (!id) {
          this.idError = 'Level IDs have 7 letters and numbers.';
          this._renderLobby();
          return;
        }
        this.idDraft = '';
        this._pickCommunityLevel(id, true);
      };
      load.onclick = submit;
      idInput.onkeydown = (event) => { if (event.key === 'Enter') submit(); };
      idRow.append(idInput, load);
      rows.appendChild(this._settingRow('Or by ID', idRow));
      if (this.idError) {
        rows.appendChild(this._el('div', 'font-size:13px; color:#a3331f; margin-top:-6px;', this.idError));
        this.idError = '';
      }
    } else {
      const surprise = this._el('div', 'display:grid; grid-template-columns:1fr auto; gap:8px; align-items:center;');
      surprise.appendChild(this._el('div', 'font-size:18px;', this._levelLabel(this.settings)));
      const reroll = this.ui._actionButton('🎲 Reroll');
      reroll.onclick = () => this._setLevelMode('random');
      surprise.appendChild(reroll);
      rows.appendChild(this._settingRow('Level', surprise));
    }
  }

  _setLevelMode(mode) {
    if (!this.isHost || this.phase !== 'lobby') return;
    this._setSettings({ mode, communityId: '' });
    if (mode === 'community') {
      this._loadCommunityList();
    } else if (mode === 'random') {
      // The pick waits for the community lists, so it can be one of them.
      this._loadCommunityList().finally(() => {
        if (this.phase !== 'lobby' || this.settings.mode !== 'random' || this.settings.rolled) return;
        this._rollRandomLevel();
        this._setSettings({});
      });
    }
  }

  // Picks a random story level open to both players or a random listed
  // community level (every level equally likely). Changes this.settings only.
  _rollRandomLevel() {
    const max = this._maxSharedLevel();
    const pool = [];
    for (let i = 0; i <= max; i++) if (!BOSS_LEVELS.has(i)) pool.push({ level: i, communityId: '' });
    for (const level of this.communityList || []) pool.push({ level: this.settings.level, communityId: level.id });
    const pick = pool[Math.floor(Math.random() * pool.length)] || { level: this._firstRaceLevel(max), communityId: '' };
    this.settings = { ...this.settings, mode: 'random', level: pick.level, communityId: pick.communityId, rolled: true };
    if (pick.communityId) this._communityLevel(pick.communityId);
  }

  _pickCommunityLevel(id, fromInput = false) {
    const clean = cleanCommunityId(id);
    // Typing an ID again retries one that failed to load.
    if (fromInput && clean && this.communityLevels.get(clean)?.state === 'error') this.communityLevels.delete(clean);
    if (clean) this._communityLevel(clean);
    this._setSettings({ mode: 'community', communityId: clean });
  }

  // Loads (once) a community level for racing; re-renders the lobby when done.
  _communityLevel(id) {
    let entry = this.communityLevels.get(id);
    if (entry) return entry;
    entry = { state: 'loading' };
    this.communityLevels.set(id, entry);
    (async () => {
      try {
        // The worker sends community levels to logged-in Steam owners only.
        const details = await serverPost('/levels/get', { id });
        const { packed } = await decodeLevelCode(details.code);
        Object.assign(entry, {
          state: 'ready',
          name: packed.n || details.name || id,
          author: details.author || '',
          packed,
          creatorTime: Number(details.creatorTime) || 0,
        });
      } catch (error) {
        Object.assign(entry, { state: 'error', error: error?.message || 'Could not load this level.' });
      }
      if (this.phase === 'lobby') this._renderLobby();
    })();
    return entry;
  }

  _loadCommunityList() {
    if (!this.communityListPromise) {
      this.communityListPromise = Promise.allSettled([
        serverRequest('/levels?sort=top&page=0'),
        serverRequest('/levels?sort=new&page=0'),
      ]).then((results) => {
        const seen = new Set();
        const list = [];
        for (const result of results) {
          for (const level of result.status === 'fulfilled' ? result.value?.levels || [] : []) {
            const id = cleanCommunityId(level?.id);
            if (!id || seen.has(id)) continue;
            seen.add(id);
            list.push({ id, name: String(level.name || id), author: String(level.author || '') });
          }
        }
        // A list that failed to load is tried again next time.
        if (results.every((result) => result.status === 'rejected')) this.communityListPromise = null;
        this.communityList = list;
        if (this.phase === 'lobby') this._renderLobby();
      });
    }
    return this.communityListPromise;
  }

  _levelReady(settings) {
    if (settings.mode === 'random' && !settings.rolled) return false;
    if (settings.mode === 'community' && !settings.communityId) return false;
    return !settings.communityId || this.communityLevels.get(settings.communityId)?.state === 'ready';
  }

  // What the lobby shows as the level. A random pick stays secret for both.
  _levelLabel(settings) {
    if (settings.mode === 'random') return settings.rolled ? '🎲 Surprise! Revealed at the start' : '🎲 Picking a level…';
    if (settings.communityId) {
      const entry = this.communityLevels.get(settings.communityId);
      if (entry?.state === 'ready') return `${entry.name}${entry.author ? ` · by ${entry.author}` : ''} (${settings.communityId})`;
      return `Community level ${settings.communityId}`;
    }
    if (settings.mode === 'community') return 'Not picked yet';
    const level = LEVELS[settings.level];
    return level ? `${settings.level + 1} · ${level.name}` : '—';
  }

  _levelStatus(settings) {
    const entry = settings.communityId ? this.communityLevels.get(settings.communityId) : null;
    const which = settings.mode === 'random' ? 'The random level' : 'This level';
    if (entry?.state === 'error') return { text: `${which} could not be loaded: ${entry.error}`, isError: true };
    if (entry?.state === 'loading') return { text: 'Loading the level…' };
    return null;
  }

  _cleanSettings(message) {
    const mode = LEVEL_MODES.some(([value]) => value === message.mode) ? message.mode : 'story';
    const settings = {
      mode,
      level: Math.max(0, Math.min(LEVELS.length - 1, Math.floor(Number(message.level) || 0))),
      communityId: mode === 'story' ? '' : cleanCommunityId(message.communityId),
      duration: DURATION_OPTIONS.includes(Number(message.duration)) ? Number(message.duration) : 3,
      wager: Math.max(0, Math.floor(Number(message.wager) || 0)),
    };
    if (mode === 'random') settings.rolled = Boolean(message.rolled);
    return settings;
  }

  // Host only: applies setting changes, unreadies both players and syncs.
  // Switching to random clears the old pick until a new one is rolled.
  _setSettings(changes) {
    if (!this.isHost || this.phase !== 'lobby') return;
    this.settings = { ...this.settings, ...changes };
    if (this.settings.mode !== 'random') delete this.settings.rolled;
    else if ('mode' in changes) this.settings.rolled = false;
    this.meReady = false;
    this.oppReady = false;
    this._send({ type: 'settings', ...this.settings });
    this._renderLobby();
  }

  _setSetting(key, value) {
    if (!this.isHost || this.phase !== 'lobby') return;
    this.settings = { ...this.settings, [key]: value };
    this.meReady = false;
    this.oppReady = false;
    this._send({ type: 'settings', ...this.settings });
    this._renderLobby();
  }

  _setReady(ready) {
    if (this.phase !== 'lobby') return;
    if (ready && this.game.crumbs < this.settings.wager) return;
    this.meReady = ready;
    this._send({ type: 'ready', ready });
    this._renderLobby();
    this._maybeStart();
  }

  _maybeStart() {
    if (!this.isHost || this.phase !== 'lobby' || !this.meReady || !this.oppReady || !this.oppInLobby) return;
    if (!this._levelReady(this.settings)) return;
    const start = { ...this.settings };
    this._send({ type: 'start', ...start });
    this._beginRace(start);
  }

  _leaveRoom() {
    this._send({ type: 'leave' });
    this._showHome();
  }

  // ------------------------------------------------------------------ messages

  _onMessage(message) {
    switch (message.type) {
      case 'hello': {
        this.opponent = {
          name: cleanName(message.name),
          maxLevel: Math.max(0, Math.floor(Number(message.maxLevel) || 0)),
          crumbs: Math.max(0, Math.floor(Number(message.crumbs) || 0)),
          skin: typeof message.skin === 'string' ? message.skin : 'classicToast',
        };
        if (this.phase === 'connecting') {
          this.oppInLobby = true;
          this._enterLobby();
          if (this.isHost) {
            const max = this._maxSharedLevel();
            if (this.settings.mode === 'random') {
              if (this.settings.rolled) this._rollRandomLevel();
            } else if (this.settings.level > max || BOSS_LEVELS.has(this.settings.level)) {
              this.settings.level = this._firstRaceLevel(max);
            }
            this.settings.wager = Math.min(this.settings.wager, this._maxWager());
            this._send({ type: 'settings', ...this.settings });
            this._renderLobby();
          }
        }
        break;
      }
      case 'crumbs':
        if (this.opponent) this.opponent.crumbs = Math.max(0, Math.floor(Number(message.crumbs) || 0));
        if (this.phase === 'lobby') this._renderLobby();
        break;
      case 'settings':
        if (this.isHost) break;
        this.settings = this._cleanSettings(message);
        if (this.settings.communityId) this._communityLevel(this.settings.communityId);
        this.meReady = false;
        this.oppReady = false;
        if (this.phase === 'lobby') this._renderLobby();
        break;
      case 'ready':
        this.oppReady = Boolean(message.ready);
        this.oppInLobby = true;
        if (this.phase === 'lobby') {
          this._renderLobby();
          this._maybeStart();
        }
        break;
      case 'lobby':
        this.oppInLobby = true;
        this.oppReady = false;
        if (this.phase === 'lobby') this._renderLobby();
        else if (this.phase === 'results') this._renderResults();
        break;
      case 'start': {
        if (this.isHost || this.phase !== 'lobby') break;
        const start = this._cleanSettings(message);
        if (this.game.crumbs < start.wager || !this._levelReady(start)) {
          this._send({ type: 'ready', ready: false });
          break;
        }
        this._beginRace(start);
        break;
      }
      case 'pos':
        if (!this.active) break;
        this._onOpponentPosition(message);
        break;
      case 'best': {
        if (!this.active) break;
        const time = Number(message.time);
        if (!Number.isFinite(time) || time <= 0) break;
        if (!Number.isFinite(this.oppBest) || time < this.oppBest) {
          this.oppBest = time;
          const frames = cleanFrames(message.frames);
          if (frames) this.oppFrames = frames;
          this._flash(`${this.opponent?.name || 'Opponent'} set ${formatTime(time)}`);
        }
        break;
      }
      case 'final': {
        const best = Number(message.best);
        if (Number.isFinite(best) && best > 0 && (!Number.isFinite(this.oppBest) || best < this.oppBest)) {
          this.oppBest = best;
        }
        this.oppFinal = true;
        if (this.phase === 'finishing') this._showResults();
        break;
      }
      case 'leave':
        this._onOpponentGone(`${this.opponent?.name || 'Your opponent'} left.`);
        break;
      default:
        break;
    }
  }

  _onOpponentGone(reason) {
    this.opponentConnected = false;
    this.conn?.close();
    if (this.active) {
      // A player who leaves mid-race forfeits; the one still here wins.
      this.forfeitWin = true;
      this.oppFinal = true;
      this._showResults(reason);
    } else if (this.phase === 'results') {
      this.oppInLobby = false;
      this.resultsNote = reason;
      this._renderResults();
    } else if (this.phase === 'lobby' || this.phase === 'connecting') {
      this._showHome(reason);
    }
  }

  // ------------------------------------------------------------------- race

  _beginRace(settings) {
    this.raceSettings = settings;
    this.stake = settings.wager;
    if (this.stake > 0) this.game._spendCrumbs(this.stake);
    this._send({ type: 'crumbs', crumbs: this.game.crumbs });
    this.myBest = Infinity;
    this.oppBest = Infinity;
    this.oppFrames = null;
    this.oppLive = null;
    this.oppFinal = false;
    this.forfeitWin = false;
    this.resultsNote = '';
    this.recording = [];
    this.lastSampleAt = 0;
    this.lastPosSentAt = 0;
    this.oppInLobby = false;
    this.oppReady = false;
    this.meReady = false;
    this.overlay.style.display = 'none';
    this.phase = 'countdown';
    this.countdownEndsAt = performance.now() + COUNTDOWN_MS;
    if (settings.communityId) {
      const entry = this.communityLevels.get(settings.communityId);
      const level = toCommunityLevel(unpackLevel(entry.packed));
      if (entry.creatorTime > 0) level.targetTime = entry.creatorTime;
      this.game.raceLevel = level;
      this.game._loadLevel(-1, 'RACE');
    } else {
      this.game.raceLevel = null;
      this.game._loadLevel(settings.level, 'RACE');
    }
    this.game.inMenu = true;
    this._showHud();
  }

  // Called every animation frame by the game loop.
  tick(now) {
    if (!this.active) return;
    if (this.phase === 'countdown') {
      const left = this.countdownEndsAt - now;
      if (left <= 0) {
        this.phase = 'racing';
        this.raceEndsAt = now + this.raceSettings.duration * 60 * 1000;
        this.game.inMenu = false;
        this.countdownLabel.textContent = 'GO!';
        this.countdownHideAt = now + 700;
      } else {
        this.countdownLabel.textContent = String(Math.ceil(left / 1000));
      }
      this.countdownLabel.style.display = 'block';
      this._updateHud(now);
      return;
    }
    if (this.countdownHideAt && now >= this.countdownHideAt) {
      this.countdownHideAt = 0;
      this.countdownLabel.style.display = 'none';
    }
    if (this.phase !== 'racing') return;

    this._record(now);
    this._sendPosition(now);
    this._updateHud(now);
    if (now >= this.raceEndsAt) this._endRace();
  }

  _record(now) {
    const game = this.game;
    const toast = game.toast;
    if (!toast || !game.timerRunning || game.won || game.levelStartTime == null) return;
    if (now - this.lastSampleAt < SAMPLE_MS || this.recording.length >= MAX_SAMPLES) return;
    this.lastSampleAt = now;
    this.recording.push([
      Math.round(game.runElapsedMs),
      Math.round(toast.x),
      Math.round(toast.y),
      Math.round(toast.angle * 100) / 100,
      toast.faceUp === false ? 0 : 1,
    ]);
  }

  _sendPosition(now) {
    if (now - this.lastPosSentAt < POS_SEND_MS) return;
    this.lastPosSentAt = now;
    const game = this.game;
    const toast = game.toast;
    const visible = Boolean(toast && !toast.hidden && !game.launchIntroActive && !game.won);
    this._send({
      type: 'pos',
      v: visible ? 1 : 0,
      x: visible ? Math.round(toast.x) : 0,
      y: visible ? Math.round(toast.y) : 0,
      a: visible ? Math.round(toast.angle * 100) / 100 : 0,
      f: toast?.faceUp === false ? 0 : 1,
    });
  }

  _onOpponentPosition(message) {
    const x = Number(message.x);
    const y = Number(message.y);
    const a = Number(message.a);
    if (![x, y, a].every(Number.isFinite)) return;
    const live = this.oppLive;
    const visible = Boolean(message.v);
    if (!live || !live.visible || !visible || Math.hypot(x - live.x, y - live.y) > 400) {
      this.oppLive = { x, y, angle: a, tx: x, ty: y, ta: a, faceUp: message.f !== 0, visible };
      return;
    }
    live.tx = x;
    live.ty = y;
    live.ta = a;
    live.faceUp = message.f !== 0;
  }

  // The game restarts an attempt (death, restart, fresh load).
  onAttemptReset() {
    this.recording = [];
    this.lastSampleAt = 0;
  }

  // The toast reached the goal; finalTime is the attempt's clear time.
  onFinish(finalTime) {
    if (this.phase !== 'racing' || !Number.isFinite(finalTime)) return;
    if (finalTime < this.myBest) {
      this.myBest = finalTime;
      let frames = this.recording.slice();
      if (frames.length > MAX_FRAMES_SENT) frames = frames.filter((_, i) => i % 2 === 0);
      this._send({ type: 'best', time: finalTime, frames });
      this._flash(`New best ${formatTime(finalTime)}!`);
    } else {
      this._flash(`${formatTime(finalTime)} (best ${formatTime(this.myBest)})`);
    }
  }

  // The goal suction finished: go straight into the next attempt.
  onSuctionDone() {
    if (this.phase === 'racing') this.game._resetRaceAttempt();
  }

  _endRace() {
    if (this.phase !== 'racing') return;
    this.phase = 'finishing';
    this.game.inMenu = true;
    this.game.pull = null;
    this.countdownLabel.textContent = 'TIME!';
    this.countdownLabel.style.display = 'block';
    this._send({ type: 'final', best: Number.isFinite(this.myBest) ? this.myBest : null });
    if (this.oppFinal) {
      this._showResults();
      return;
    }
    clearTimeout(this.finalTimer);
    this.finalTimer = setTimeout(() => {
      if (this.phase === 'finishing') this._showResults();
    }, FINAL_WAIT_MS);
  }

  _showResults(note = '') {
    clearTimeout(this.finalTimer);
    const mine = this.myBest;
    const theirs = this.oppBest;
    let outcome;
    if (this.forfeitWin) outcome = 'win';
    else if (!Number.isFinite(mine) && !Number.isFinite(theirs)) outcome = 'draw';
    else if (Math.round((mine - theirs) * 1000) === 0) outcome = 'draw';
    else outcome = mine < theirs ? 'win' : 'lose';

    const stake = this.stake || 0;
    if (stake > 0) {
      if (outcome === 'win') this.game._addCrumbs(stake * 2);
      else if (outcome === 'draw') this.game._addCrumbs(stake);
    }
    this.stake = 0;
    // A race the opponent left before it got going doesn't count.
    if (!this.forfeitWin || Number.isFinite(mine)) {
      this.game._unlockAchievement('FIRST_RACE');
      if (outcome === 'win') this.game._unlockAchievement('FIRST_RACE_WIN');
    }
    this.result = { outcome, mine, theirs, stake };
    this.resultsNote = note;
    this.phase = 'results';
    this.game.inMenu = true;
    this.countdownLabel.style.display = 'none';
    this._hideHud();
    this._renderResults();
  }

  _renderResults() {
    if (this.phase !== 'results' || !this.result) return;
    const { outcome, mine, theirs, stake } = this.result;
    const title = outcome === 'win' ? 'You win!' : outcome === 'lose' ? 'You lose' : 'Draw';
    const body = this._openPanel(title);
    const opponentName = this.opponent?.name || 'Opponent';

    const table = this._el('div', 'display:grid; grid-template-columns:1fr auto; gap:6px 16px; font-size:20px; margin-bottom:14px; padding:12px 16px; border-radius:12px; background:rgba(255,248,232,0.88); border:2px solid rgba(200,132,60,0.55);');
    table.append(
      this._el('div', '', this.game.username || 'You'), this._el('div', 'text-align:right;', formatTime(mine)),
      this._el('div', '', opponentName), this._el('div', 'text-align:right;', formatTime(theirs)),
    );
    body.appendChild(table);

    if (stake > 0) {
      const crumbText = outcome === 'win' ? `+${stake} crumbs` : outcome === 'lose' ? `-${stake} crumbs` : 'Bet refunded';
      body.appendChild(this._el('div', `text-align:center; font-size:22px; margin-bottom:12px; color:${outcome === 'lose' ? '#a3331f' : '#3c7a37'};`, crumbText));
    }
    if (this.resultsNote) body.appendChild(this._notice(this.resultsNote));
    if (this.opponentConnected && this.oppInLobby) body.appendChild(this._notice(`${opponentName} is back in the lobby.`));

    const footer = this._el('div', 'display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:6px;');
    const leave = this.ui._actionButton('Leave');
    leave.style.background = '#5c3a21';
    leave.style.borderColor = '#8e5b34';
    leave.onclick = () => {
      this._send({ type: 'leave' });
      this.close();
    };
    const rematch = this.ui._actionButton('Rematch');
    rematch.disabled = !this.opponentConnected;
    if (rematch.disabled) rematch.style.opacity = '0.55';
    rematch.onclick = () => {
      this._send({ type: 'lobby' });
      this._send({ type: 'crumbs', crumbs: this.game.crumbs });
      this._enterLobby();
      // A rematch on random levels gets a new surprise.
      if (this.isHost && this.settings.mode === 'random') this._setLevelMode('random');
    };
    footer.append(leave, rematch);
    body.appendChild(footer);
  }

  // Leaving mid-race (Back to Menu, level select) forfeits the bet.
  _abandon() {
    if (!this.active) return;
    clearTimeout(this.finalTimer);
    this._send({ type: 'leave' });
    this._closeConnection();
    this.stake = 0;
    this.phase = 'idle';
    this.game.inMenu = false;
    this.countdownLabel.style.display = 'none';
    this._hideHud();
  }

  // The game is about to leave the race level for a menu. The results screen
  // keeps input blocked, so always hand it back here.
  onLeaveLevel() {
    if (this.active) this._abandon();
    this.game.inMenu = false;
  }

  // ------------------------------------------------------------------ ghosts

  drawGhost(ctx) {
    if (!this.active) return;
    const ghost = this._ghostPose();
    if (!ghost) return;
    this.game._drawGhostToast(ctx, {
      ...ghost,
      skin: this.opponent?.skin,
      name: this.opponent?.name || 'Opponent',
    });
  }

  _ghostPose() {
    if (this.oppFrames) {
      const game = this.game;
      const elapsed = game.timerRunning && game.levelStartTime != null
        ? game.runElapsedMs
        : 0;
      const frames = this.oppFrames;
      if (elapsed > frames[frames.length - 1][0]) return null;
      let lo = 0;
      let hi = frames.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (frames[mid][0] <= elapsed) lo = mid;
        else hi = mid - 1;
      }
      const a = frames[lo];
      const b = frames[Math.min(lo + 1, frames.length - 1)];
      const span = b[0] - a[0];
      const k = span > 0 ? Math.max(0, Math.min(1, (elapsed - a[0]) / span)) : 0;
      return {
        x: a[1] + (b[1] - a[1]) * k,
        y: a[2] + (b[2] - a[2]) * k,
        angle: a[3] + (b[3] - a[3]) * k,
        faceUp: (k < 0.5 ? a[4] : b[4]) !== 0,
      };
    }
    const live = this.oppLive;
    if (!live || !live.visible) return null;
    live.x += (live.tx - live.x) * 0.35;
    live.y += (live.ty - live.y) * 0.35;
    live.angle += (live.ta - live.angle) * 0.35;
    return { x: live.x, y: live.y, angle: live.angle, faceUp: live.faceUp };
  }

  // --------------------------------------------------------------------- HUD

  _buildHud() {
    this.hud = this._el('div', `
      position:absolute; left:50%; top:calc(max(5%, 12px) + 44px); transform:translateX(-50%);
      display:none; flex-direction:column; align-items:center; gap:3px; z-index:15;
      pointer-events:none; white-space:nowrap; text-shadow:2px 2px 0 rgba(0,0,0,0.85);
    `);
    this.hudClock = this._el('div', 'color:#ffcf7a; font-size:26px; line-height:1;');
    this.hudTimes = this._el('div', 'color:#fff; font-size:16px; line-height:1.1;');
    this.hudFlash = this._el('div', 'color:#ffe9c2; font-size:18px; line-height:1.1; opacity:0; transition:opacity 200ms ease;');
    this.hud.append(this.hudClock, this.hudTimes, this.hudFlash);
    this.ui.uiWrap.appendChild(this.hud);

    this.countdownLabel = this._el('div', `
      position:absolute; left:50%; top:42%; transform:translate(-50%, -50%);
      display:none; z-index:16; pointer-events:none; color:#fff; font-size:min(18vh, 140px);
      line-height:1; text-shadow:5px 5px 0 rgba(0,0,0,0.75);
    `);
    this.ui.uiWrap.appendChild(this.countdownLabel);
  }

  _showHud() {
    this.hud.style.display = 'flex';
    this.hudFlash.style.opacity = '0';
    this._updateHud(performance.now());
  }

  _hideHud() {
    this.hud.style.display = 'none';
    this.countdownLabel.style.display = 'none';
  }

  _updateHud(now) {
    const left = this.phase === 'countdown'
      ? this.raceSettings.duration * 60 * 1000
      : this.raceEndsAt - now;
    this.hudClock.textContent = `Race ${formatClock(left)}`;
    this.hudTimes.textContent = `You ${formatTime(this.myBest)}  ·  ${this.opponent?.name || 'Opponent'} ${formatTime(this.oppBest)}`;
  }

  _flash(text) {
    this.hudFlash.textContent = text;
    this.hudFlash.style.opacity = '1';
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => { this.hudFlash.style.opacity = '0'; }, 2600);
  }

  // ----------------------------------------------------------------- overlay

  _buildOverlay() {
    this.overlay = this._el('div', `
      position:absolute; inset:0; display:none; align-items:center; justify-content:center;
      pointer-events:auto; z-index:85; background:rgba(0,0,0,0.52);
    `);
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');
    this.overlay.setAttribute('aria-label', 'Multiplayer');
    this.ui.uiWrap.appendChild(this.overlay);
    this.ui.multiplayerOverlay = this.overlay;

    this.panel = this._el('div', `
      position:relative; box-sizing:border-box; width:min(480px, calc(100vw - 28px));
      max-height:calc(100vh - 28px); overflow:auto; padding:42px 42px 34px; color:#332014;
      font-family:'Lonos',system-ui,sans-serif; filter:drop-shadow(0 14px 28px rgba(0,0,0,0.45));
    `);
    this.overlay.appendChild(this.panel);
    this.ui._addNineSliceFrame(this.panel, 42);
    this.panelTitle = this._el('div', 'font-size:36px; font-weight:900; text-align:center; margin-bottom:22px; color:#332014; text-shadow:2px 2px 0 #fff;');
    this.panelBody = this._el('div');
    this.panel.append(this.panelTitle, this.panelBody);
  }

  _openPanel(title) {
    this.ui._hideScreensExcept('multiplayer');
    this.ui._setHudVisible(false);
    this.ui.hideTutorialNotes?.();
    this.overlay.style.display = 'flex';
    this.panelTitle.textContent = title;
    this.panelBody.replaceChildren();
    return this.panelBody;
  }

  _el(tag, css = '', text = '') {
    const element = document.createElement(tag);
    if (css) element.style.cssText = css;
    if (text) element.textContent = text;
    return element;
  }

  _inputStyle() {
    return 'box-sizing:border-box; width:100%; min-height:44px; padding:8px 10px; border:2px solid #c8843c; border-radius:10px; background:#fff8e8; color:#332014; font-family:\'Lonos\',system-ui,sans-serif; font-size:18px;';
  }

  _settingRow(label, control) {
    const row = this._el('div', 'display:grid; grid-template-columns:120px 1fr; align-items:center; gap:10px;');
    row.append(this._el('div', 'font-size:18px;', label), control);
    return row;
  }

  _playerCard(name, ready, away = false) {
    const card = this._el('div', `padding:10px 12px; border-radius:12px; text-align:center; border:2px solid ${ready ? '#6aa84f' : 'rgba(200,132,60,0.55)'}; background:${ready ? 'rgba(220,245,210,0.92)' : 'rgba(255,248,232,0.88)'};`);
    card.appendChild(this._el('div', 'font-size:18px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;', name));
    card.appendChild(this._el('div', `font-size:14px; color:${ready ? '#3c7a37' : '#80532f'};`, away ? 'Viewing results…' : ready ? 'Ready' : 'Not ready'));
    return card;
  }

  _notice(text, isError = false) {
    return this._el('div', `font-size:15px; line-height:1.3; margin:0 0 12px; text-align:center; color:${isError ? '#a3331f' : '#80532f'};`, text);
  }

  _backButton(text, onClick) {
    const button = this.ui._actionButton(text);
    button.style.cssText += ' display:block; width:min(200px, 100%); margin:4px auto 0; background:#5c3a21; border-color:#8e5b34;';
    button.onclick = onClick;
    return button;
  }
}
