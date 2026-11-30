import { PLAYFAB_CONFIG } from './playfab-config.js';

const PLAYER_ID_STORAGE_KEY = 'toast_toss_playfab_player_id';

function makePlayerId() {
  if (globalThis.crypto?.randomUUID) return `toast-${globalThis.crypto.randomUUID()}`;
  const random = Math.random().toString(36).slice(2);
  return `toast-${Date.now().toString(36)}-${random}`;
}

function getPersistentPlayerId() {
  try {
    const saved = localStorage.getItem(PLAYER_ID_STORAGE_KEY);
    if (saved && /^[a-z0-9-]{8,100}$/i.test(saved)) return saved;
    const created = makePlayerId();
    localStorage.setItem(PLAYER_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return makePlayerId();
  }
}

export class PlayFabStore {
  constructor() {
    this.titleId = PLAYFAB_CONFIG.titleId;
    this.enabled = PLAYFAB_CONFIG.enabled === true && Boolean(this.titleId);
    this.baseUrl = `https://${this.titleId}.playfabapi.com`;
    this.statisticPrefix = PLAYFAB_CONFIG.leaderboardStatisticPrefix;
    this.submitFunctionName = PLAYFAB_CONFIG.submitFunctionName;
    this.customId = getPersistentPlayerId();
    this.playFabId = null;
    this.sessionTicket = null;
    this.ready = false;
    this.startPromise = null;
  }

  async start() {
    if (!this.enabled) return null;
    if (this.ready) return this.playFabId;
    if (this.startPromise) return this.startPromise;

    this.startPromise = this._startSession();
    try {
      return await this.startPromise;
    } finally {
      this.startPromise = null;
    }
  }

  async _startSession() {
    const response = await this._request('/Client/LoginWithCustomID', {
      TitleId: this.titleId,
      CustomId: this.customId,
      CreateAccount: true,
      InfoRequestParameters: {
        GetPlayerProfile: true,
      },
    }, false);

    this.sessionTicket = response.data?.SessionTicket || null;
    this.playFabId = response.data?.PlayFabId || null;
    if (!this.sessionTicket || !this.playFabId) {
      throw new Error('PlayFab did not return a player session.');
    }
    this.ready = true;
    return this.playFabId;
  }

  async setDisplayName(displayName) {
    await this.start();
    const name = String(displayName || '').trim().replace(/\s+/g, ' ').slice(0, 18);
    if (!name) return null;
    const response = await this._request('/Client/UpdateUserTitleDisplayName', {
      DisplayName: name,
    });
    return response.data?.DisplayName || name;
  }

  async submitLevelCompletion({ levelIndex, time, flips, username, runId }) {
    await this.start();
    const response = await this._request('/Client/ExecuteCloudScript', {
      FunctionName: this.submitFunctionName,
      RevisionSelection: 'Live',
      GeneratePlayStreamEvent: true,
      FunctionParameter: {
        levelIndex,
        time,
        flips,
        username,
        runId,
      },
    });

    if (response.data?.Error) {
      throw new Error(response.data.Error.Message || 'PlayFab score validation failed.');
    }
    const result = response.data?.FunctionResult;
    if (!result || result.accepted !== true) {
      throw new Error(result?.message || 'PlayFab did not accept this completion.');
    }
    return result;
  }

  async getLeaderboard(levelIndex) {
    await this.start();
    const statisticName = `${this.statisticPrefix}${Number(levelIndex)}`;
    const response = await this._request('/Client/GetLeaderboard', {
      StatisticName: statisticName,
      StartPosition: 0,
      MaxResultsCount: 100,
      ProfileConstraints: {
        ShowDisplayName: true,
      },
    });

    const rows = response.data?.Leaderboard;
    if (!Array.isArray(rows)) return [];
    return rows.map((entry) => ({
      username: String(entry.DisplayName || entry.PlayFabId || 'Player').slice(0, 18),
      // CloudScript stores negative milliseconds because PlayFab sorts larger
      // statistic values first while this game treats lower times as better.
      time: Math.abs(Number(entry.StatValue)) / 1000,
    })).filter((entry) => Number.isFinite(entry.time) && entry.time > 0);
  }

  async _request(path, body, authenticated = true) {
    const headers = { 'Content-Type': 'application/json' };
    if (authenticated && this.sessionTicket) headers['X-Authorization'] = this.sessionTicket;

    let response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error('PlayFab is unreachable.');
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      throw new Error(`PlayFab returned an invalid response (${response.status}).`);
    }
    if (!response.ok || payload.code !== 200) {
      const error = new Error(payload.errorMessage || `PlayFab request failed (${response.status}).`);
      error.playFabCode = payload.errorCode;
      throw error;
    }
    return payload;
  }
}
