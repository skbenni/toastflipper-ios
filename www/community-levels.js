import { formatTime as formatRunTime } from './time-format.js';
import { CommunityEditor, newCommunityLevel, toCommunityLevel } from './community-editor.js';
import { FREE_SLOTS, levelDifficulty } from './community-rules.js';
import { decodeLevelCode, encodeLevelCode, packLevel, unpackLevel } from './level-code.js';
import { COMMUNITY_LOGIN_MESSAGE, serverPost, serverRequest } from './online-leaderboard.js';
import { encodeGhost } from './ghost-code.js';
import { ONLINE_SERVER_URL } from './online-leaderboard-config.js';
import { getIdentity } from './identity.js';
import { refreshPodium } from './podium-cursors.js';
import { COMMUNITY_RANK_SCALE, COMMUNITY_REWARDS, claimOnce, claimRankReward, isClaimed } from './rewards.js';

// Multiplayer → Level Builder and Community Levels.
//
// Drafts live only on this device (toast_toss_* keys, so save-sync keeps them
// in save.json / Steam Cloud). Players can keep as many as they like and
// publish as many as they have slots, each only after clearing that exact
// layout. One slot is free, slots 2–10 are bought here with crumbs, then more
// come from likes (publishSlots in community-rules.js; the worker counts).
// Published levels live on the leaderboard worker (stored in the compact
// level-code.js format) and are shared by their 7-character level ID.
//
// Published levels have their own global leaderboard and a clear rate (the
// share of players who reached the toaster), shown as the level's difficulty.
// Other players earn crumbs there (rewards.js): first clear, beating the
// creator's time and rank tiers, each once per level, half of what story
// levels pay and scaled by the difficulty (community-rules.js), so quick easy
// levels pay little. Creators earn nothing for playing their own levels, but
// get LIKE_REWARD crumbs for every like their levels receive (_claimLikes).

const DRAFTS_KEY = 'toast_toss_community_drafts';
const CLEARED_KEY = 'toast_toss_community_cleared';
const MAX_CLEARED_IDS = 2000;

// Same layout = same fingerprint. The name and target time can change after a
// clear without having to beat the level again.
function layoutFingerprint(level) {
  const { n, t, ...layout } = packLevel(level);
  const serialized = JSON.stringify(layout);
  let hash = 2166136261;
  for (let index = 0; index < serialized.length; index++) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function readJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the draft lasts for this session only.
  }
}

// Published levels are shared by their 7-character server id.
function cleanLevelId(value) {
  const id = String(value || '').trim().toUpperCase();
  return /^[A-Z0-9]{7}$/.test(id) ? id : '';
}

function randomDraftId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function formatTime(seconds) {
  return `${formatRunTime(seconds)}s`;
}

// "Hard · 42% cleared", or "New · not enough players yet".
function difficultyText(stats) {
  const difficulty = levelDifficulty(stats?.attempts, stats?.clears);
  return difficulty.rate === null
    ? `${difficulty.label} · not enough players yet`
    : `${difficulty.label} · ${Math.round(difficulty.rate * 100)}% cleared`;
}

// A reward amount for a level of this difficulty.
function scaledReward(amount, difficulty) {
  return Math.max(1, Math.round(amount * difficulty.rewardScale));
}

export class CommunityLevels {
  constructor(game) {
    this.game = game;
    this.ui = game.gameUI;
    this.drafts = this._loadDrafts();
    this.cleared = new Set(readJson(CLEARED_KEY, []));
    this.published = null; // { slots, nextPrice, nextLikes, likes, levels: Map(id → stats) } once loaded
    this.publishedError = '';
    this.browse = { sort: 'new', page: 0 };
    this.editingDraftId = null;
    this.editor = new CommunityEditor(game.container, {
      drawLevel: (ctx, level, options) => game.drawLevelPreview(ctx, level, options),
      assetsReady: () => game._getAssetsReadyPromise?.(),
      onSave: (level) => this._saveEditedLevel(level),
      onTest: (level) => this._testEditedLevel(level),
      onClose: () => this._closeEditor(),
    });
    this._buildOverlay();
  }

  // ---------------------------------------------------------------- drafts

  _loadDrafts() {
    const saved = readJson(DRAFTS_KEY, []);
    if (!Array.isArray(saved)) return [];
    return saved.filter((draft) => draft && typeof draft.id === 'string' && draft.level);
  }

  _saveDrafts() {
    writeJson(DRAFTS_KEY, this.drafts);
  }

  _draft(id) {
    return this.drafts.find((draft) => draft.id === id) || null;
  }

  _isCleared(draft) {
    return Boolean(draft.clear && draft.clear.fingerprint === layoutFingerprint(draft.level));
  }

  _clearText(draft) {
    return this._isCleared(draft) ? `Cleared in ${formatTime(draft.clear.time)}` : '';
  }

  _addDraft(level) {
    const draft = { id: randomDraftId(), level: toCommunityLevel(level), updatedAt: Date.now(), clear: null, publishedId: null };
    this.drafts.unshift(draft);
    this._saveDrafts();
    return draft;
  }

  _markCleared(id) {
    this.cleared.add(id);
    writeJson(CLEARED_KEY, [...this.cleared].slice(-MAX_CLEARED_IDS));
  }

  // ---------------------------------------------------------------- editor

  _openEditor(draft) {
    this.editingDraftId = draft.id;
    this.overlay.style.display = 'none';
    this.ui._hideScreensExcept(null);
    this.game.state = 'EDITOR';
    this.game.canvas.style.display = 'none';
    this.editor.open(draft.level, this._clearText(draft));
  }

  _saveEditedLevel(level) {
    const draft = this._draft(this.editingDraftId);
    if (!draft) return;
    draft.level = level;
    draft.updatedAt = Date.now();
    this._saveDrafts();
    this.editor.setClearInfo(this._clearText(draft));
  }

  _testEditedLevel(level) {
    const draftId = this.editingDraftId;
    this.game._playCustomLevel(level, {
      label: `Test · ${level.name}`,
      onWin: (time, _addLateReward, ghostFrames) => {
        const draft = this._draft(draftId);
        if (!draft) return 'Level cleared!';
        const fingerprint = layoutFingerprint(draft.level);
        const sameLayout = draft.clear?.fingerprint === fingerprint;
        const isBest = !sameLayout || time < draft.clear.time;
        if (isBest) {
          draft.clear = { fingerprint, time };
          this._saveDrafts();
          // The best clear's ghost goes on the level's board with its time
          // once published (the board needs a ghost for a top time).
          encodeGhost(ghostFrames || []).then((ghost) => {
            if (draft.clear?.fingerprint !== fingerprint || draft.clear.time !== time) return;
            draft.clear.ghost = ghost;
            this._saveDrafts();
            if (this._isPublishedUnchanged(draft)) this._submitCreatorClear(draft);
          }).catch(() => {});
        }
        if (this._isPublishedUnchanged(draft)) {
          return isBest ? 'Cleared! New best on your published level.' : 'Cleared!';
        }
        return draft.publishedId ? 'Cleared! You can update the published version.' : 'Cleared! You can publish this level now.';
      },
      onExit: () => {
        const draft = this._draft(draftId);
        if (!draft) {
          this.openBuilder();
          return;
        }
        this.editingDraftId = draftId;
        this.game.state = 'EDITOR';
        this.game.canvas.style.display = 'none';
        this.ui._hideScreensExcept(null);
        this.ui._setHudVisible(false);
        this.editor.setClearInfo(this._clearText(draft));
        this.editor.show();
      },
    });
  }

  _closeEditor() {
    this.editingDraftId = null;
    this.game.state = 'MENU';
    this.openBuilder();
  }

  // ---------------------------------------------------------------- server

  async _refreshPublished() {
    if (!ONLINE_SERVER_URL) {
      this.publishedError = 'Publishing needs the online server, which is not configured.';
      return;
    }
    try {
      const data = await serverPost('/levels/mine');
      this.published = {
        slots: Number(data.slots) || FREE_SLOTS,
        nextPrice: Number(data.nextPrice) || 0,
        nextLikes: Number(data.nextLikes) || 0,
        likes: Number(data.likes) || 0,
        levels: new Map((data.levels || []).map((level) => [level.id, level])),
      };
      if (this.published.levels.size) this.game._unlockAchievement('FIRST_PUBLISH');
      if (this.published.likes > 0) this.game._unlockAchievement('FIRST_LIKE');
      this.publishedError = '';
      // A level unpublished elsewhere (or removed by moderation) frees its draft.
      let changed = false;
      for (const draft of this.drafts) {
        if (draft.publishedId && !this.published.levels.has(draft.publishedId)) {
          draft.publishedId = null;
          draft.publishedFingerprint = null;
          changed = true;
        }
      }
      if (changed) this._saveDrafts();
    } catch (error) {
      this.publishedError = error.message;
    }
  }

  async _publish(draft) {
    const code = await encodeLevelCode(packLevel(draft.level));
    const result = await serverPost('/levels/publish', {
      code,
      clearTime: draft.clear.time,
      ...(draft.publishedId ? { replaceId: draft.publishedId } : {}),
    });
    draft.publishedId = result.id;
    draft.publishedFingerprint = JSON.stringify(packLevel(draft.level));
    this._saveDrafts();
    this.game._unlockAchievement('FIRST_PUBLISH');
    // The clear that unlocked publishing is a real run: put it on the board.
    await this._submitCreatorClear(draft);
    await this._refreshPublished();
    return result.updated ? 'Published version updated.' : 'Published! Everyone can play it now.';
  }

  // The draft is published and its layout hasn't changed since.
  _isPublishedUnchanged(draft) {
    return Boolean(draft.publishedId && this._isCleared(draft)
      && draft.publishedFingerprint === JSON.stringify(packLevel(draft.level)));
  }

  // Posts the draft's best test clear to its published level's board. A
  // failure (offline, ghost check) is not an error for publishing.
  async _submitCreatorClear(draft) {
    if (!draft.publishedId || !this._isCleared(draft)) return;
    try {
      await this.game.onlineLeaderboard.submitCommunity({
        id: draft.publishedId,
        time: draft.clear.time,
        ghostCode: draft.clear.ghost,
      });
    } catch {
      // The time stays as the creator time; the board just lacks it.
    }
  }

  // The server records the slot first; crumbs are only taken once it agreed.
  async _buySlot() {
    const { slots, nextPrice } = this.published;
    if (!nextPrice) return '';
    if (this.game.crumbs < nextPrice) throw new Error(`Slot ${slots + 1} costs ${nextPrice} crumbs.`);
    await serverPost('/levels/buy-slot', { slot: slots + 1 });
    this.game._spendCrumbs(nextPrice);
    await this._refreshPublished();
    return `Slot ${slots + 1} unlocked! You can publish ${slots + 1} levels now.`;
  }

  async _unpublish(draft) {
    await serverPost('/levels/unpublish', { id: draft.publishedId });
    draft.publishedId = null;
    draft.publishedFingerprint = null;
    this._saveDrafts();
    await this._refreshPublished();
  }

  // ---------------------------------------------------------------- builder screen

  async openBuilder(notice = '', isError = false) {
    this._renderBuilder(notice, isError);
    await this._refreshPublished();
    const likeNotice = await this._claimLikes();
    if (likeNotice && !notice) [notice, isError] = [likeNotice, false];
    if (this.screen === 'builder') this._renderBuilder(notice, isError);
  }

  // Creators earn crumbs for likes on their levels (LIKE_REWARD each). The
  // worker pays every like once, so this can run as often as the screen opens.
  async _claimLikes() {
    if (!this.published) return '';
    try {
      const { likes, crumbs } = await serverPost('/levels/claim-likes');
      if (!(crumbs > 0)) return '';
      this.game._addCrumbs(crumbs);
      return `Your levels got ${likes} new ${likes === 1 ? 'like' : 'likes'}: +${crumbs} crumbs!`;
    } catch {
      return ''; // Paid on the next visit instead.
    }
  }

  _renderBuilder(notice = '', isError = false) {
    this.screen = 'builder';
    const body = this._openPanel('Level Builder');
    // Free levels (the developer's hand-added originals) don't take a slot.
    const used = this.published ? [...this.published.levels.values()].filter((level) => !level.free).length : null;
    const slots = this.published?.slots || FREE_SLOTS;

    const info = this._el('div', 'text-align:center; font-size:15px; color:#80532f; margin:-8px 0 14px;');
    const identity = getIdentity();
    info.textContent = identity.credentials
      ? `Playing as ${identity.name} · Published ${used ?? '–'}/${slots}`
      : 'Not logged in to Steam';
    body.appendChild(info);
    if (notice) body.appendChild(this._notice(notice, isError));
    if (this.publishedError) body.appendChild(this._notice(this.publishedError, true));
    if (identity.credentials && this.published) body.appendChild(this._slotRow());

    const create = this.ui._actionButton('+ New level');
    create.style.cssText += ' display:block; width:100%; margin-bottom:14px;';
    create.onclick = () => this._openEditor(this._addDraft(newCommunityLevel(`My Level ${this.drafts.length + 1}`)));
    body.appendChild(create);

    if (!this.drafts.length) {
      body.appendChild(this._notice('No levels yet. Press "+ New level" to build your first one.'));
    }
    const list = this._el('div', 'display:flex; flex-direction:column; gap:10px; margin-bottom:16px;');
    for (const draft of [...this.drafts].sort((a, b) => b.updatedAt - a.updatedAt)) {
      list.appendChild(this._draftCard(draft, used, slots));
    }
    body.appendChild(list);
    body.appendChild(this._backButton('Back', () => this.close()));
  }

  // The next publish slot: a buy button while slots are for sale, then how
  // many likes the next one needs.
  _slotRow() {
    const { slots, nextPrice, nextLikes, likes } = this.published;
    const row = this._el('div', 'display:flex; align-items:center; justify-content:center; gap:10px; flex-wrap:wrap; font-size:15px; color:#80532f; margin:-6px 0 14px;');
    if (nextPrice) {
      const afford = this.game.crumbs >= nextPrice;
      row.appendChild(this._el('span', '', `Slot ${slots + 1}: ${nextPrice} crumbs`));
      const buy = this._smallButton('Buy slot', !afford);
      buy.title = afford ? '' : `You have ${this.game.crumbs} crumbs.`;
      buy.onclick = () => this._runAction(buy, () => this._buySlot());
      row.appendChild(buy);
    } else if (nextLikes) {
      row.appendChild(this._el('span', '', `Slot ${slots + 1} unlocks at ${nextLikes} likes on your levels (you have ${likes} ♥)`));
    } else {
      row.appendChild(this._el('span', '', 'All publish slots unlocked!'));
    }
    return row;
  }

  _draftCard(draft, used, slots) {
    const card = this._card();
    const top = this._el('div', 'display:flex; justify-content:space-between; gap:10px; align-items:baseline;');
    const name = this._el('div', 'font-size:20px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;', draft.level.name);
    name.setAttribute('translate', 'no');
    top.appendChild(name);
    const stats = draft.publishedId ? this.published?.levels.get(draft.publishedId) : null;
    if (stats) top.appendChild(this._el('div', 'font-size:15px; color:#80532f; white-space:nowrap;', `♥ ${stats.likes} · ▶ ${stats.plays} · ${difficultyText(stats)}`));
    card.appendChild(top);

    const cleared = this._isCleared(draft);
    const outdated = draft.publishedId && draft.publishedFingerprint !== JSON.stringify(packLevel(draft.level));
    const status = !cleared ? 'Not cleared yet: test it and reach the toaster to publish.'
      : draft.publishedId
        ? `Level ID ${draft.publishedId} · ${stats?.hidden ? 'hidden after player reports.' : outdated ? 'you have changes that are not uploaded.' : 'published.'}`
        : `${this._clearText(draft)} · ready to publish.`;
    card.appendChild(this._el('div', `font-size:14px; margin:2px 0 10px; color:${cleared ? '#3c7a37' : '#a3561f'};`, status));

    const buttons = this._el('div', 'display:flex; flex-wrap:wrap; gap:6px;');
    const edit = this._smallButton('Edit');
    edit.onclick = () => this._openEditor(draft);
    buttons.appendChild(edit);

    if (draft.publishedId) {
      const share = this._smallButton('Copy ID');
      share.onclick = () => this._copy(draft.publishedId, share);
      buttons.appendChild(share);
      if (outdated) {
        const update = this._smallButton('Upload changes', !cleared);
        update.title = cleared ? '' : 'Clear the changed level first.';
        update.onclick = () => this._runAction(update, () => this._publish(draft));
        buttons.appendChild(update);
      }
      const unpublish = this._smallButton('Unpublish');
      this._confirming(unpublish, 'Unpublish? Likes are lost', () => this._runAction(unpublish, async () => {
        await this._unpublish(draft);
        return 'Level unpublished. Its slot is free again.';
      }));
      buttons.appendChild(unpublish);
    } else {
      const full = used !== null && used >= slots;
      const offline = this.published === null;
      const publish = this._smallButton('Publish', !cleared || full || offline);
      publish.title = !cleared ? 'Clear the level first.' : full ? `All ${slots} publish slots are used. Unlock another one above.` : offline ? 'The online server is unreachable.' : '';
      publish.onclick = () => this._runAction(publish, () => this._publish(draft));
      buttons.appendChild(publish);
    }

    const remove = this._smallButton('Delete');
    remove.style.marginLeft = 'auto';
    remove.style.background = '#8e3b26';
    this._confirming(remove, draft.publishedId ? 'Delete + unpublish?' : 'Delete for good?', () => this._runAction(remove, async () => {
      if (draft.publishedId) await this._unpublish(draft);
      this.drafts = this.drafts.filter((entry) => entry.id !== draft.id);
      this._saveDrafts();
      return 'Level deleted.';
    }));
    buttons.appendChild(remove);
    card.appendChild(buttons);
    return card;
  }

  // Disables the button while the action runs, then re-renders with its result.
  async _runAction(button, action) {
    button.disabled = true;
    button.textContent = '…';
    try {
      const message = await action();
      this._renderBuilder(message || '');
    } catch (error) {
      this._renderBuilder(error.message, true);
    }
  }

  // ---------------------------------------------------------------- browse screen

  async openBrowser(notice = '', isError = false) {
    this.screen = 'browse';
    const body = this._openPanel('Community Levels');
    // Community levels are for verified Steam owners only (the worker refuses
    // to send a level to anyone else), so without a login there is nothing here.
    if (!getIdentity().credentials) {
      body.appendChild(this._notice(COMMUNITY_LOGIN_MESSAGE, true));
      body.appendChild(this._backButton('Back', () => this.close()));
      return;
    }
    if (notice) body.appendChild(this._notice(notice, isError));

    const idRow = this._el('div', 'display:grid; grid-template-columns:1fr auto; gap:8px; margin-bottom:14px;');
    const idInput = this._idInput('Enter a level ID from a friend');
    const openId = this.ui._actionButton('Open');
    const open = () => {
      const id = cleanLevelId(idInput.value);
      if (id) this._showLevel({ id });
      else this.openBrowser('Level IDs have 7 letters and numbers.', true);
    };
    openId.onclick = open;
    idInput.onkeydown = (event) => { if (event.key === 'Enter') open(); };
    idRow.append(idInput, openId);
    body.appendChild(idRow);

    const tabs = this._el('div', 'display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:12px;');
    for (const [sort, label] of [['new', 'Newest'], ['top', 'Most liked']]) {
      const tab = this._smallButton(label);
      tab.style.minHeight = '40px';
      if (this.browse.sort !== sort) tab.style.background = '#a7744a';
      tab.onclick = () => {
        this.browse = { sort, page: 0 };
        this.openBrowser();
      };
      tabs.appendChild(tab);
    }
    body.appendChild(tabs);

    const list = this._el('div', 'display:flex; flex-direction:column; gap:8px; min-height:120px; margin-bottom:12px;');
    list.appendChild(this._notice('Loading levels…'));
    body.appendChild(list);
    const pager = this._el('div', 'display:grid; grid-template-columns:1fr auto 1fr; gap:8px; align-items:center; margin-bottom:14px;');
    body.appendChild(pager);
    body.appendChild(this._backButton('Back', () => this.close()));

    const { sort, page } = this.browse;
    let data;
    try {
      data = await serverRequest(`/levels?sort=${sort}&page=${page}`);
    } catch (error) {
      if (this.screen !== 'browse' || this.browse.sort !== sort || this.browse.page !== page) return;
      list.replaceChildren(this._notice(`${error.message} You can still play levels from a code.`, true));
      return;
    }
    if (this.screen !== 'browse' || this.browse.sort !== sort || this.browse.page !== page) return;

    list.replaceChildren();
    if (!data.levels?.length) {
      list.appendChild(this._notice(page ? 'No more levels.' : 'No levels published yet. Build one in the Level Builder!'));
    }
    for (const level of data.levels || []) list.appendChild(this._levelRow(level));

    const previous = this._smallButton('◀ Previous', page === 0);
    previous.onclick = () => {
      this.browse.page = Math.max(0, page - 1);
      this.openBrowser();
    };
    const next = this._smallButton('Next ▶', !data.hasMore);
    next.onclick = () => {
      this.browse.page = page + 1;
      this.openBrowser();
    };
    pager.append(previous, this._el('div', 'font-size:16px; text-align:center;', `Page ${page + 1}`), next);
  }

  _levelRow(level) {
    const row = this._card();
    row.style.display = 'grid';
    row.style.gridTemplateColumns = '1fr auto';
    row.style.alignItems = 'center';
    row.style.gap = '10px';
    row.style.cursor = 'pointer';
    const text = this._el('div', 'min-width:0;');
    const name = this._el('div', 'font-size:19px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;', level.name);
    name.setAttribute('translate', 'no');
    text.appendChild(name);
    const cleared = this.cleared.has(level.id) ? ' · ✓ cleared' : '';
    text.appendChild(this._el('div', 'font-size:14px; color:#80532f;', `by ${level.author} · ♥ ${level.likes} · ▶ ${level.plays}${cleared}`));
    text.appendChild(this._el('div', 'font-size:14px; color:#80532f;', difficultyText(level)));
    const open = this._smallButton('Open');
    row.append(text, open);
    row.onclick = () => this._showLevel({ id: level.id });
    return row;
  }

  // ---------------------------------------------------------------- level screen

  // level: { id }, or the details already loaded (after a like).
  async _showLevel(level, notice = '', isError = false) {
    this.screen = 'level';
    const body = this._openPanel('Community Level');
    let details = level;
    if (!level.code) {
      body.appendChild(this._notice('Loading…'));
      try {
        details = await serverPost('/levels/get', { id: level.id });
      } catch (error) {
        if (this.screen === 'level') this.openBrowser(error.message, true);
        return;
      }
      if (this.screen !== 'level') return;
      body.replaceChildren();
    }
    let decoded;
    try {
      decoded = await decodeLevelCode(details.code);
    } catch (error) {
      this.openBrowser(error.message, true);
      return;
    }

    const name = this._el('div', 'font-size:28px; text-align:center; margin-top:-8px;', decoded.packed.n);
    name.setAttribute('translate', 'no');
    body.appendChild(name);
    const meta = this._el('div', 'font-size:16px; text-align:center; color:#80532f; margin:4px 0 4px;',
      `by ${details.author} · ♥ ${details.likes} · ▶ ${details.plays} · ID ${details.id}`);
    meta.setAttribute('translate', 'no');
    body.appendChild(meta);
    const timeText = details.creatorTime > 0 ? `Creator time: ${formatTime(details.creatorTime)} · ` : '';
    body.appendChild(this._el('div', 'font-size:16px; text-align:center; color:#80532f; margin:0 0 16px;',
      `${timeText}${difficultyText(details)}`));
    if (notice) body.appendChild(this._notice(notice, isError));
    const openRewards = details.mine ? [] : this._openRewards(details);
    if (openRewards.length) body.appendChild(this._notice(openRewards.join(' · ')));

    const play = this.ui._actionButton('▶ Play');
    play.style.cssText += ' display:block; width:100%; margin-bottom:10px; font-size:20px;';
    play.onclick = () => this._play(details, decoded.packed);
    body.appendChild(play);

    const buttons = this._el('div', 'display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:8px; margin-bottom:16px;');
    if (!details.mine) {
      const canLike = this.cleared.has(details.id);
      const like = this._smallButton(details.liked ? '♥ Liked' : '♡ Like', !canLike);
      like.title = canLike ? '' : 'Clear the level to like it.';
      like.onclick = async () => {
        like.disabled = true;
        try {
          const result = await serverPost('/levels/like', { id: details.id, liked: !details.liked });
          this._showLevel({ ...details, liked: result.liked, likes: result.likes });
        } catch (error) {
          this._showLevel(details, error.message, true);
        }
      };
      buttons.appendChild(like);
    }
    const copy = this._smallButton('Copy ID');
    copy.onclick = () => this._copy(details.id, copy);
    buttons.appendChild(copy);
    if (!details.mine) {
      const report = this._smallButton('Report');
      report.style.background = '#8e3b26';
      this._confirming(report, 'Report as offensive?', async () => {
        try {
          await serverPost('/levels/report', { id: details.id });
          this._showLevel(details, 'Thanks, the level was reported.');
        } catch (error) {
          this._showLevel(details, error.message, true);
        }
      });
      buttons.appendChild(report);
    }
    body.appendChild(buttons);
    if (!details.mine && !this.cleared.has(details.id)) {
      body.appendChild(this._notice('Reach the toaster once to like this level.'));
    }
    const board = this._el('div', 'margin-bottom:14px;');
    body.appendChild(board);
    body.appendChild(this._backButton('Back', () => this.openBrowser()));
    this._fillTopTimes(board, details.id);
  }

  // Unclaimed crumb rewards on this level at its current difficulty.
  _openRewards(details) {
    const difficulty = levelDifficulty(details.attempts, details.clears);
    const open = [];
    if (!isClaimed(`cclear:${details.id}`)) {
      open.push(`First clear +${scaledReward(COMMUNITY_REWARDS.firstClear, difficulty)} crumbs`);
    }
    if (details.creatorTime > 0 && !isClaimed(`ccreator:${details.id}`)) {
      open.push(`Beat the creator time +${scaledReward(COMMUNITY_REWARDS.beatTarget, difficulty)} crumbs`);
    }
    return open;
  }

  // Called with the server's answer to a clear: its clear rate sets the
  // difficulty the rewards are scaled by. Each pays once per level; rank tiers
  // are counted by claimRankReward. → [{ amount, message }]
  _claimClearRewards(details, time, result) {
    const difficulty = levelDifficulty(result?.attempts, result?.clears);
    const creatorTime = Number(result?.creatorTime) || details.creatorTime;
    const rewards = [];
    if (claimOnce(`cclear:${details.id}`)) {
      const amount = scaledReward(COMMUNITY_REWARDS.firstClear, difficulty);
      rewards.push({ amount, message: `First clear +${amount} crumbs` });
    }
    if (creatorTime > 0 && time <= creatorTime && claimOnce(`ccreator:${details.id}`)) {
      const amount = scaledReward(COMMUNITY_REWARDS.beatTarget, difficulty);
      rewards.push({ amount, message: `Beat the creator time +${amount} crumbs` });
    }
    rewards.push(claimRankReward(`c${details.id}`, result?.rank, result?.players,
      COMMUNITY_RANK_SCALE * difficulty.rewardScale));
    return rewards.filter((reward) => reward.amount > 0);
  }

  async _fillTopTimes(board, id) {
    let entries;
    try {
      entries = await this.game.onlineLeaderboard.getCommunityLeaderboard(id);
    } catch {
      return;
    }
    if (this.screen !== 'level' || !board.isConnected) return;
    board.appendChild(this._el('div', 'font-size:18px; text-align:center; margin-bottom:6px;', 'Top times'));
    if (!entries.length) {
      board.appendChild(this._notice('No times yet. Be the first!'));
      return;
    }
    const me = getIdentity().name;
    const card = this._card();
    card.style.padding = '6px 10px';
    entries.slice(0, 5).forEach((entry, index) => {
      const row = this._el('div', `display:grid; grid-template-columns:34px 28px 1fr auto; gap:8px; align-items:center; padding:4px 0; font-size:16px;${entry.username === me ? ' font-weight:bold; color:#b56a1d;' : ''}`);
      const name = this._el('span', 'overflow:hidden; text-overflow:ellipsis; white-space:nowrap;', entry.username);
      name.setAttribute('translate', 'no');
      row.append(this._el('span', '', `${index + 1}.`), this.ui.playerAvatar(entry.avatar, 28), name, this._el('span', '', formatTime(entry.time)));
      card.appendChild(row);
    });
    board.appendChild(card);
  }

  _play(details, packed) {
    this.overlay.style.display = 'none';
    const level = toCommunityLevel(unpackLevel(packed));
    // The result screen's target and toast quality are measured against the creator.
    if (details.creatorTime > 0) level.targetTime = details.creatorTime;
    const online = this.game.onlineLeaderboard;
    let submission = null;
    // The result screen's Like button; kept across retries of this play.
    const like = {
      liked: Boolean(details.liked),
      toggle: async () => {
        const result = await serverPost('/levels/like', { id: details.id, liked: !like.liked });
        return Boolean(result.liked);
      },
    };
    // The board pops up with the Like button after the first clear of this
    // play; retries after that just show the result.
    let boardShown = false;
    // Counts this player toward the clear rate (once per level, server-side).
    serverPost('/levels/start', { id: details.id }).catch(() => {});
    this.game._playCustomLevel(level, {
      label: `Community · ${packed.n}`,
      board: `c${details.id}`,
      onWin: (time, addLateReward, ghostFrames, addNote) => {
        this._markCleared(details.id);
        if (!details.mine) {
          this.game._unlockAchievement('COMMUNITY_CLEAR');
          // Community levels are where a one-flip clear is realistic. Not on
          // your own levels, which could be built just for it.
          if (this.game._isOneFlipClear()) this.game._unlockAchievement('ONE_FLIP_CLEAR');
        }
        // Rewards depend on the clear rate, so they are added when the server
        // answers (and stay unclaimed if it can't be reached).
        submission = online.submitCommunity({ id: details.id, time, ghostFrames });
        // A top time whose run failed its check (ghost-code.js) isn't saved.
        submission.catch((error) => { if (error?.status === 422) addNote?.(error.message); });
        submission.then((result) => {
          // A #1 time here can unlock the community cursor (podium-cursors.js).
          void refreshPodium();
          if (details.mine) return;
          for (const { amount, message } of this._claimClearRewards(details, time, result)) {
            addLateReward(amount, message);
          }
        }).catch(() => {});
        if (!details.mine) this.ui.setWinLike(like);
        return 'Level cleared!';
      },
      showBoardAfterWin: () => {
        if (boardShown || details.mine) return false;
        boardShown = true;
        return true;
      },
      getLeaderboard: async () => {
        await submission?.catch(() => {});
        return online.getCommunityLeaderboard(details.id);
      },
      onExit: () => this._showLevel({ id: details.id }),
    });
  }

  // ---------------------------------------------------------------- panel

  close() {
    this.screen = null;
    this.overlay.style.display = 'none';
    this.game.race.open();
  }

  _buildOverlay() {
    this.overlay = this._el('div', `
      position:absolute; inset:0; display:none; align-items:center; justify-content:center;
      pointer-events:auto; z-index:85; background:rgba(0,0,0,0.52);
    `);
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');
    this.ui.uiWrap.appendChild(this.overlay);
    this.ui.communityOverlay = this.overlay;

    this.panel = this._el('div', `
      position:relative; box-sizing:border-box; width:min(700px, calc(100vw - 28px));
      max-height:calc(100vh - 28px); overflow:auto; padding:42px 42px 34px; color:#332014;
      font-family:'Lonos',system-ui,sans-serif; filter:drop-shadow(0 14px 28px rgba(0,0,0,0.45));
    `);
    this.overlay.appendChild(this.panel);
    this.ui._addNineSliceFrame(this.panel, 42);
    this.panelTitle = this._el('div', 'font-size:36px; font-weight:900; text-align:center; margin-bottom:18px; color:#332014; text-shadow:2px 2px 0 #fff;');
    this.panelBody = this._el('div');
    this.panel.append(this.panelTitle, this.panelBody);
  }

  _openPanel(title) {
    this.ui._hideScreensExcept('community');
    this.ui._setHudVisible(false);
    this.ui.hideTutorialNotes?.();
    this.game.audioManager.startLevelMusic('menu');
    this.game.state = 'MENU';
    this.game.canvas.style.display = 'none';
    this.overlay.style.display = 'flex';
    this.overlay.setAttribute('aria-label', title);
    this.panelTitle.textContent = title;
    this.panelBody.replaceChildren();
    this.panel.scrollTop = 0;
    return this.panelBody;
  }

  _el(tag, css = '', text = '') {
    const element = document.createElement(tag);
    if (css) element.style.cssText = css;
    if (text) element.textContent = text;
    return element;
  }

  _card() {
    return this._el('div', 'padding:12px 14px; border:2px solid rgba(200,132,60,0.55); border-radius:12px; background:rgba(255,248,232,0.9);');
  }

  _idInput(placeholder) {
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = placeholder;
    input.maxLength = 7;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.style.cssText = 'box-sizing:border-box; width:100%; min-width:0; min-height:44px; padding:8px 10px; border:2px solid #c8843c; border-radius:10px; background:#fff8e8; color:#332014; font-family:\'Lonos\',system-ui,sans-serif; font-size:18px; letter-spacing:3px; text-transform:uppercase; text-align:center;';
    input.oninput = () => { input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
    return input;
  }

  _smallButton(text, disabled = false) {
    const button = this.ui._actionButton(text);
    button.style.minHeight = '36px';
    button.style.padding = '4px 12px';
    button.style.fontSize = '15px';
    button.disabled = disabled;
    if (disabled) {
      button.style.opacity = '0.5';
      button.style.cursor = 'default';
    }
    return button;
  }

  // First click asks, second click within a few seconds runs the action.
  _confirming(button, question, action) {
    const label = button.textContent;
    let timer = null;
    button.onclick = (event) => {
      event.stopPropagation();
      if (timer) {
        clearTimeout(timer);
        timer = null;
        action();
        return;
      }
      button.textContent = question;
      timer = setTimeout(() => {
        timer = null;
        button.textContent = label;
      }, 3500);
    };
  }

  _copy(text, button) {
    const label = button.textContent;
    const show = (message) => {
      button.textContent = message;
      setTimeout(() => { button.textContent = label; }, 1800);
    };
    if (!navigator.clipboard) {
      show('Copy failed');
      return;
    }
    navigator.clipboard.writeText(text).then(() => show('Copied!'), () => show('Copy failed'));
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
