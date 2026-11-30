import { ONLINE_SERVER_URL } from './online-leaderboard-config.js';

// Peer-to-peer link for multiplayer races. The leaderboard worker only relays
// the WebRTC offer/answer behind a short room code; once connected, every race
// message travels directly between the two players over a data channel.

const REQUEST_TIMEOUT_MS = 8000;
const ANSWER_POLL_MS = 1500;
const ROOM_LIFETIME_MS = 10 * 60 * 1000;
const ICE_GATHER_TIMEOUT_MS = 4000;
const CONNECT_TIMEOUT_MS = 20000;
const ICE_SERVERS = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  // Reachable from mainland China, where Google's is blocked.
  { urls: 'stun:stun.miwifi.com:3478' },
];

export const RACE_SERVER_ENABLED = Boolean(ONLINE_SERVER_URL);

async function request(path, options = {}) {
  const baseUrl = ONLINE_SERVER_URL;
  if (!baseUrl) throw new Error('No multiplayer server is configured.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, { ...options, signal: controller.signal });
  } catch {
    throw new Error('Multiplayer server is unreachable.');
  } finally {
    clearTimeout(timer);
  }
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Multiplayer server returned an invalid response (${response.status}).`);
  }
  if (!response.ok) throw new Error(payload?.error || `Multiplayer request failed (${response.status}).`);
  return payload;
}

function waitForIceGathering(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, ICE_GATHER_TIMEOUT_MS);
    function done() {
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    }
    function check() {
      if (pc.iceGatheringState === 'complete') done();
    }
    pc.addEventListener('icegatheringstatechange', check);
  });
}

export function normalizeRaceCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export class RaceConnection {
  constructor({ onMessage, onOpen, onClose, onStatus } = {}) {
    this.onMessage = onMessage;
    this.onOpen = onOpen;
    this.onClose = onClose;
    this.onStatus = onStatus;
    this.pc = null;
    this.channel = null;
    this.code = '';
    this.isHost = false;
    this.closed = false;
    this.open = false;
  }

  async host() {
    this.isHost = true;
    this._createPeer();
    this._attachChannel(this.pc.createDataChannel('race', { ordered: true }));
    this._status('Creating room…');
    await this.pc.setLocalDescription(await this.pc.createOffer());
    await waitForIceGathering(this.pc);
    if (this.closed) return '';
    const { code } = await request('/race/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ offer: JSON.stringify(this.pc.localDescription) }),
    });
    this.code = code;
    this._pollForAnswer();
    return code;
  }

  async join(rawCode) {
    const code = normalizeRaceCode(rawCode);
    if (code.length !== 6) throw new Error('Codes have 6 letters and numbers.');
    this.code = code;
    this.isHost = false;
    this._status('Looking for the room…');
    const room = await request(`/race/room?code=${encodeURIComponent(code)}`);
    if (!room?.offer) throw new Error('That room does not exist anymore.');
    if (room.answer) throw new Error('That room is already full.');
    this._createPeer();
    this.pc.addEventListener('datachannel', (event) => this._attachChannel(event.channel));
    await this.pc.setRemoteDescription(JSON.parse(room.offer));
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    await waitForIceGathering(this.pc);
    if (this.closed) return;
    await request('/race/answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, answer: JSON.stringify(this.pc.localDescription) }),
    });
    this._status('Connecting to host…');
    this._startConnectTimeout();
  }

  send(message) {
    if (!this.open || this.channel?.readyState !== 'open') return false;
    try {
      this.channel.send(JSON.stringify(message));
      return true;
    } catch {
      return false;
    }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.open = false;
    clearTimeout(this.pollTimer);
    clearTimeout(this.connectTimer);
    try { this.channel?.close(); } catch { /* already closed */ }
    try { this.pc?.close(); } catch { /* already closed */ }
  }

  _createPeer() {
    this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc.addEventListener('connectionstatechange', () => {
      const state = this.pc?.connectionState;
      if (state === 'failed' || state === 'closed' || (state === 'disconnected' && this.open)) {
        this._handleClose(state === 'failed' && !this.open
          ? 'Could not connect. One of your networks may block direct connections.'
          : 'Connection lost.');
      }
    });
  }

  _attachChannel(channel) {
    this.channel = channel;
    channel.addEventListener('open', () => {
      if (this.closed) return;
      this.open = true;
      clearTimeout(this.connectTimer);
      clearTimeout(this.pollTimer);
      this.onOpen?.();
    });
    channel.addEventListener('close', () => this._handleClose('Connection lost.'));
    channel.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (message && typeof message.type === 'string') this.onMessage?.(message);
    });
  }

  async _pollForAnswer() {
    const started = Date.now();
    const poll = async () => {
      if (this.closed || this.open) return;
      if (Date.now() - started > ROOM_LIFETIME_MS) {
        this._handleClose('Nobody joined in time. Make a new room.');
        return;
      }
      try {
        const room = await request(`/race/room?code=${encodeURIComponent(this.code)}`);
        if (this.closed) return;
        if (room?.answer && !this.pc.remoteDescription) {
          this._status('Friend found, connecting…');
          await this.pc.setRemoteDescription(JSON.parse(room.answer));
          this._startConnectTimeout();
          return;
        }
      } catch {
        // A single failed poll is retried on the next tick.
      }
      this.pollTimer = setTimeout(poll, ANSWER_POLL_MS);
    };
    this.pollTimer = setTimeout(poll, ANSWER_POLL_MS);
  }

  _startConnectTimeout() {
    clearTimeout(this.connectTimer);
    this.connectTimer = setTimeout(() => {
      if (!this.open) this._handleClose('Could not connect. One of your networks may block direct connections.');
    }, CONNECT_TIMEOUT_MS);
  }

  _status(text) {
    this.onStatus?.(text);
  }

  _handleClose(reason) {
    if (this.closed) return;
    this.close();
    this.onClose?.(reason);
  }
}
