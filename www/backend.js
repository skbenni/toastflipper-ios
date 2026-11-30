import { SUPABASE_CONFIG } from './backend-config.js';

export class CloudStore {
  constructor() {
    this.enabled = Boolean(SUPABASE_CONFIG.url && SUPABASE_CONFIG.anonKey);
    this.client = null;
    this.userId = null;
    this.hasProfile = false;
  }

  // The Supabase SDK is only fetched once cloud saves are configured, so the
  // offline desktop build never touches the network for it.
  async _getClient() {
    if (!this.client) {
      const { createClient } = await import('@supabase/supabase-js');
      this.client = createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      });
    }
    return this.client;
  }

  async start(localState) {
    if (!this.enabled) return null;
    const client = await this._getClient();
    const { data: sessionData } = await client.auth.getSession();
    let user = sessionData.session?.user || null;
    if (!user) {
      const { data: authData, error: authError } = await client.auth.signInAnonymously();
      if (authError) throw authError;
      user = authData.user || null;
    }
    this.userId = user?.id || null;
    if (!this.userId) throw new Error('Cloud sign-in did not return a player id.');

    const existing = await this.getMyProfile();
    this.hasProfile = Boolean(existing);
    if (existing || !localState?.username) return existing;
    const created = await this.ensureProfile(localState);
    this.hasProfile = Boolean(created);
    return created;
  }

  async _rpc(name, args = {}) {
    const client = await this._getClient();
    const { data, error } = await client.rpc(name, args);
    if (error) throw error;
    return data;
  }

  async getMyProfile() {
    return this._rpc('get_my_profile');
  }

  async ensureProfile(localState) {
    const completedLevels = Object.fromEntries(
      [...(localState.completedLevels || [])]
        .map((key) => [String(key).replace(/^level_/, ''), true]),
    );
    const bestTimes = Object.fromEntries(
      Object.entries(localState.bestTimes || {})
        .map(([key, value]) => [key.replace(/^level_/, ''), value]),
    );
    const profile = await this._rpc('ensure_profile', {
      p_username: localState.username,
      p_crumbs: localState.crumbs,
      p_selected_skin: localState.selectedSkin,
      p_unlocked_level: localState.maxUnlockedLevel,
      p_completed_levels: completedLevels,
      p_owned_skins: localState.shopOwned || {},
      p_best_times: bestTimes,
    });
    this.hasProfile = Boolean(profile);
    return profile;
  }

  async claimUsername(username, localState, hasExistingProfile) {
    const profile = hasExistingProfile
      ? await this._rpc('rename_profile', { p_username: username })
      : await this.ensureProfile({ ...localState, username });
    this.hasProfile = Boolean(profile);
    return profile;
  }

  async purchaseSkin(itemId) {
    return this._rpc('purchase_skin', { p_skin_id: itemId });
  }

  async selectSkin(itemId) {
    return this._rpc('select_skin', { p_skin_id: itemId });
  }

  async selectTrail(trailId) {
    return this._rpc('select_trail', { p_trail_id: trailId });
  }

  async completeLevel(levelIndex, time) {
    return this._rpc('complete_level', { p_level_index: levelIndex, p_time: time });
  }

  async getLeaderboard(levelIndex) {
    const data = await this._rpc('get_leaderboard', { p_level_index: levelIndex });
    return Array.isArray(data) ? data.map((entry) => ({
      username: String(entry.username || 'Player'),
      time: Number(entry.time),
    })).filter((entry) => Number.isFinite(entry.time) && entry.time > 0) : [];
  }
}
