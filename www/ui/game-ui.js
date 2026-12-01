import { formatTime, timeToMs } from '../time-format.js';
import { LEVELS } from '../levels.js';
import { showLanguagePicker } from '../i18n.js';
import { DEMO_CONTENT_ONLY, openStorePage } from '../edition.js';
import { LEGAL_LINKS } from '../legal-links.js';
import { IS_DEV } from '../dev-flags.js';
import { canUseOnline } from '../identity.js';
import {
  CURSORS, DIAMOND_GOLDS, getActiveCursor, getPodium, isCursorUnlocked, refreshPodium, selectCursor,
} from '../podium-cursors.js';
import {
  FPS_LIMITS, RESOLUTIONS, QUALITIES, resolutionId, resolutionLabel, fpsLabel, qualityLabel, bindingLabel, mouseBinding, keyBinding,
} from '../settings.js';

const MENU_HITMAP_WIDTH = 320;
const MENU_HITMAP_HEIGHT = 180;
const MENU_ART_SCALE = 4;

export class GameUI {
  constructor(container, {
    musicVolume,
    sfxVolume = 1,
    settings,
    currency = 0,
    onSettingsToggle,
    onSettingsBackToMenu,
    onFullscreenToggle,
    onMusicVolumeChange,
    onSfxVolumeChange,
    onSettingsChange,
    onMute,
    onRestart,
    onLevelSelect,
    onLevelSelectBack,
    onRetry,
    onContinue,
    onMenu,
    onLeaderboard,
    onLeaderboardBack,
    onStoryMode,
    onEndlessMode,
    onMultiplayer,
    shopItems = [],
    selectedSkin = 'classicToast',
    selectedTrail = 'defaultTrail',
    onShop,
    onShopBuy,
    onShopBack,
    onToastPackPurchase,
    onToastPackProgress,
    onToastPackSound,
    onToastPackReveal,
    onToastPackBack,
    onCollectionOpen,
    onCollectionEquip,
    onCollectionBack,
    onRedeemCode,
    onCollectionSync,
    onLevelEditor,
    onMenuUnavailable,
    onExit,
    onExitBack,
  }) {
    this.container = container;
    this.onSettingsToggle = onSettingsToggle;
    this.onSettingsBackToMenu = onSettingsBackToMenu;
    this.onFullscreenToggle = onFullscreenToggle;
    this.onMusicVolumeChange = onMusicVolumeChange;
    this.onSfxVolumeChange = onSfxVolumeChange;
    this.onSettingsChange = onSettingsChange;
    this.onMute = onMute;
    this.onRestart = onRestart;
    this.onLevelSelect = onLevelSelect;
    this.onLevelSelectBack = onLevelSelectBack;
    this.onRetry = onRetry;
    this.onContinue = onContinue;
    this.onMenu = onMenu;
    this.onLeaderboard = onLeaderboard;
    this.onLeaderboardBack = onLeaderboardBack;
    this.onStoryMode = onStoryMode;
    this.onEndlessMode = onEndlessMode;
    this.onMultiplayer = onMultiplayer;
    this.shopCatalog = shopItems;
    this.selectedSkin = selectedSkin;
    this.selectedTrail = selectedTrail;
    this.onShop = onShop;
    this.onShopBuy = onShopBuy;
    this.onShopBack = onShopBack;
    this.onToastPackPurchase = onToastPackPurchase;
    this.onToastPackProgress = onToastPackProgress;
    this.onToastPackSound = onToastPackSound;
    this.onToastPackReveal = onToastPackReveal;
    this.onToastPackBack = onToastPackBack;
    this.onCollectionOpen = onCollectionOpen;
    this.onCollectionEquip = onCollectionEquip;
    this.onCollectionBack = onCollectionBack;
    this.onRedeemCode = onRedeemCode;
    this.onCollectionSync = onCollectionSync;
    this.hasPendingPack = false;
    this.collectionTab = 'toast';
    this.collectionNotice = '';
    this.onLevelEditor = onLevelEditor;
    this.onMenuUnavailable = onMenuUnavailable;
    this.onExit = onExit;
    this.onExitBack = onExitBack;
    this.settingsOpen = false;
    this.currency = currency;

    this.container.style.position = 'relative';
    this.uiWrap = document.createElement('div');
    this.uiWrap.style.cssText = `
      position:absolute; inset:0; pointer-events:none; font-family:'Lonos',system-ui,sans-serif;
    `;
    this.container.appendChild(this.uiWrap);
    this._buildHud();
    this._buildMainMenu();
    this._buildSupporters();
    this._buildToastModsButton();
    this._buildExitOverlay();
    this._buildDifficultyPicker();
    this._buildWinBanner();
    this._buildLeaderboard();
    this._buildShop();
    this._buildToastPackOpening();
    this._buildCollection();
    this._buildLevelMenu();
    this._buildSettings(musicVolume, sfxVolume, settings);

    this.refs = {
      uiWrap: this.uiWrap,
      levelLabel: this.levelLabel,
      timerLabel: this.timerLabel,
      challengeLabel: this.challengeLabel,
      survivalTimerLabel: this.survivalTimerLabel,
      currencyBadge: this.currencyBadge,
      currencyLabel: this.currencyLabel,
      hint: this.hint,
      mainMenu: this.mainMenu,
      exitOverlay: this.exitOverlay,
      winBanner: this.winBanner,
      winTimeLabel: this.winTimeLabel,
      winToastBar: this.winToastBar,
      winToastBarLabel: this.winToastBarLabel,
      winLeaderboardBtn: this.winLeaderboardBtn,
      leaderboardOverlay: this.leaderboardOverlay,
      shopOverlay: this.shopOverlay,
      supportersOverlay: this.supportersOverlay,
      levelMenuWrap: this.levelMenuWrap,
      gridWrap: this.gridWrap,
      settingsOverlay: this.settingsOverlay,
      settingsPanel: this.settingsPanel,
      musicVolumeLabel: this.musicVolumeLabel,
      musicSlider: this.musicSlider,
      settingsMuteBtn: this.settingsMuteBtn,
    };
  }

  _buildMainMenu() {
    this.mainMenu = document.createElement('div');
    this.mainMenu.setAttribute('aria-label', 'Main menu');
    this.mainMenu.tabIndex = 0;
    this.mainMenu.style.cssText = `
      position:absolute; inset:0; display:none; align-items:center; justify-content:center;
      pointer-events:auto; z-index:60; background:#090909; overflow:hidden;
      font-family:'Lonos',system-ui,sans-serif;
    `;
    this.uiWrap.appendChild(this.mainMenu);

    this.mainMenuStage = document.createElement('div');
    this.mainMenuStage.style.cssText = `
      position:relative; width:100%; height:100%;
      flex:0 0 auto; overflow:hidden; user-select:none; touch-action:none;
      background:#090909;
    `;
    this.mainMenu.appendChild(this.mainMenuStage);

    const artwork = document.createElement('img');
    artwork.src = 'assets/ui/menu/menumain.png';
    artwork.alt = '';
    artwork.draggable = false;
    artwork.style.cssText = 'position:absolute; inset:0; width:100%; height:100%; object-fit:fill; pointer-events:none;';
    this.mainMenuStage.appendChild(artwork);
    this.mainMenuReadyPromise = new Promise((resolve) => {
      if (artwork.complete && artwork.naturalWidth > 0) {
        resolve();
        return;
      }
      artwork.addEventListener('load', resolve, { once: true });
      artwork.addEventListener('error', resolve, { once: true });
    });

    this.mainMenuButtons = [
      { label: 'Story Mode', action: () => this.onStoryMode() },
      DEMO_CONTENT_ONLY
        ? { label: 'Wishlist', action: () => openStorePage() }
        : { label: 'Endless Mode', action: () => this._runScreenTransition(() => this.onEndlessMode()) },
      { label: 'Multiplayer', action: () => this.onMultiplayer() },
      { label: 'Shop', action: () => this.onShop() },
      { label: 'Settings', action: () => this.onSettingsToggle(true) },
      { label: 'Exit', action: () => this.onExit() },
    ];
    this.mainMenuMasks = [];
    this.mainMenuLabels = [];
    this.mainMenuHitMaps = [];
    this.mainMenuHovered = -1;
    this.mainMenuPressed = -1;
    const hitMapPromises = [];

    this.mainMenuButtons.forEach((button, index) => {
      const maskPath = `assets/ui/menu/menumask${index + 1}.png`;
      const dimLayer = document.createElement('div');
      dimLayer.setAttribute('aria-hidden', 'true');
      dimLayer.style.cssText = `
        position:absolute; inset:0; pointer-events:none; opacity:0; transition:opacity 90ms ease;
        background:rgba(0,0,0,0.42); -webkit-mask:url('${maskPath}') center / 100% 100% no-repeat;
        mask:url('${maskPath}') center / 100% 100% no-repeat;
      `;
      this.mainMenuStage.appendChild(dimLayer);
      this.mainMenuMasks.push(dimLayer);

      const label = document.createElement('div');
      label.textContent = button.label;
      label.setAttribute('aria-hidden', 'true');
      label.style.cssText = `
        position:absolute; display:flex; align-items:center; justify-content:center;
        box-sizing:border-box; padding:0 3%; color:#fff; text-align:center;
        font:400 42px 'Lonos',system-ui,sans-serif; line-height:1.05;
        text-shadow:2px 2px 0 rgba(0,0,0,0.58); pointer-events:none; white-space:nowrap;
      `;
      this.mainMenuStage.appendChild(label);
      this.mainMenuLabels.push(label);

      const hitMapReady = new Promise((resolve) => {
        const maskImage = new Image();
        maskImage.onload = () => {
          this._prepareMainMenuHitMap(index, maskImage);
          resolve();
        };
        maskImage.onerror = resolve;
        maskImage.src = maskPath;
      });
      hitMapPromises.push(hitMapReady);
    });
    this.mainMenuHitMapsReadyPromise = Promise.all(hitMapPromises);
    this.mainMenuInteractivePromise = Promise.all([
      this.mainMenuReadyPromise,
      this.mainMenuHitMapsReadyPromise,
    ]).then(() => undefined);

    this.mainMenuPointer = document.createElement('img');
    this.mainMenuPointer.src = 'assets/ui/menu/pointermenu.png';
    this.mainMenuPointer.alt = '';
    this.mainMenuPointer.draggable = false;
    this.mainMenuPointer.style.cssText = `
      position:absolute; inset:0; width:100%; height:100%; object-fit:fill;
      pointer-events:none; opacity:0; transition:opacity 90ms ease;
    `;
    this.mainMenuStage.appendChild(this.mainMenuPointer);
    const pointerImage = new Image();
    pointerImage.src = 'assets/ui/menu/pointermenu.png';
    pointerImage.onload = () => this._prepareMainMenuPointer(pointerImage);

    this.mainMenuStage.addEventListener('pointermove', (event) => {
      const index = this._getMainMenuButtonAt(event);
      this._setMainMenuHover(index);
    });
    this.mainMenuStage.addEventListener('pointerleave', () => this._setMainMenuHover(-1));
    this.mainMenuStage.addEventListener('pointerdown', (event) => {
      const index = this._getMainMenuButtonAt(event);
      if (index < 0) return;
      this.mainMenuPressed = index;
      this._setMainMenuHover(index);
      this.mainMenuStage.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    });
    this.mainMenuStage.addEventListener('pointerup', (event) => {
      const index = this._getMainMenuButtonAt(event);
      const pressed = this.mainMenuPressed;
      this.mainMenuPressed = -1;
      this._setMainMenuHover(index);
      if (pressed >= 0 && pressed === index) this.mainMenuButtons[pressed].action();
      event.preventDefault();
    });
    this.mainMenuStage.addEventListener('pointercancel', () => {
      this.mainMenuPressed = -1;
      this._setMainMenuHover(-1);
    });
    this.mainMenu.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this._setMainMenuHover(-1);
    });
    window.addEventListener('resize', () => {
      this._positionMainMenuLabels();
      this._updateMainMenuPointer();
    });

    this.mainMenuStatus = document.createElement('div');
    this.mainMenuStatus.style.cssText = `
      position:absolute; left:50%; bottom:3%; transform:translateX(-50%);
      color:#fff; font:400 20px 'Lonos',system-ui,sans-serif; text-shadow:2px 2px 0 rgba(0,0,0,0.7);
      opacity:0; transition:opacity 150ms ease; pointer-events:none; white-space:nowrap;
    `;
    this.mainMenuStage.appendChild(this.mainMenuStatus);

    // Toast scene wipe: the destination is revealed on the left while the
    // scene being left remains on the right. Nothing opaque sits behind it.
    this.screenTransition = document.createElement('div');
    this.screenTransition.setAttribute('aria-hidden', 'true');
    this.screenTransition.style.cssText = `
      position:absolute; inset:0; display:none; overflow:hidden; pointer-events:auto;
      z-index:500; background:transparent;
    `;
    this.uiWrap.appendChild(this.screenTransition);

    this.screenTransitionDestination = document.createElement('div');
    this.screenTransitionDestination.style.cssText = 'position:absolute; inset:0; overflow:hidden; pointer-events:none; z-index:1;';
    this.screenTransition.appendChild(this.screenTransitionDestination);

    this.screenTransitionOrigin = document.createElement('div');
    this.screenTransitionOrigin.style.cssText = 'position:absolute; inset:0; overflow:hidden; pointer-events:none; z-index:2; clip-path:inset(0 0 0 -110%);';
    this.screenTransition.appendChild(this.screenTransitionOrigin);

    this.screenTransitionToast = document.createElement('img');
    this.screenTransitionToast.src = 'assets/player/img_2056.png';
    this.screenTransitionToast.alt = '';
    this.screenTransitionToast.draggable = false;
    this.screenTransitionToast.style.cssText = `
      position:absolute; left:50%; top:50%; width:auto; height:132%;
      aspect-ratio:1 / 1; object-fit:contain;
      transform:translate(-110%, -50%) rotate(-18deg) scale(1.08);
      transform-origin:center center; will-change:transform;
      user-select:none; pointer-events:none; z-index:3;
    `;
    this.screenTransition.appendChild(this.screenTransitionToast);
    this.screenTransitionActive = false;
  }

  _buildToastModsButton() {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'ToastMods';
    button.setAttribute('aria-label', 'ToastMods mod menu öffnen');
    button.style.cssText = `
      position:absolute; top:max(14px, 2vh); left:max(14px, 2vw); z-index:6;
      min-height:46px; padding:7px 16px; border:2px solid #ffcf7a; border-radius:12px;
      color:#fff6e5; background:rgba(65,39,21,0.94);
      font:700 clamp(13px, 1.6vw, 18px) 'Lonos',system-ui,sans-serif;
      text-shadow:1px 1px 0 #000; cursor:pointer; box-shadow:0 3px 0 rgba(0,0,0,0.38);
      touch-action:manipulation; -webkit-tap-highlight-color:transparent;
    `;
    button.addEventListener('pointerdown', (event) => event.stopPropagation());
    button.addEventListener('pointerup', (event) => event.stopPropagation());
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      window.dispatchEvent(new Event('toastmods:open'));
    });
    this.mainMenuStage.appendChild(button);
    this.toastModsButton = button;
  }

  _buildSupporters() {
    this.supportersButton = document.createElement('button');
    this.supportersButton.type = 'button';
    this.supportersButton.title = 'Supporters / Special Thanks';
    this.supportersButton.setAttribute('aria-label', 'Open Supporters / Special Thanks');
    this.supportersButton.style.cssText = `
      position:absolute; top:max(14px, 2vh); right:max(14px, 2vw); z-index:6;
      display:flex; align-items:center; gap:9px; padding:7px 13px 7px 8px;
      border:2px solid #ffcf7a; border-radius:14px; color:#fff6e5;
      background:rgba(65,39,21,0.94); font:700 clamp(12px, 1.5vw, 17px) 'Lonos',system-ui,sans-serif;
      text-shadow:1px 1px 0 #000; cursor:pointer; box-shadow:0 3px 0 rgba(0,0,0,0.38);
      touch-action:manipulation; -webkit-tap-highlight-color:transparent;
    `;
    const pageIcon = document.createElement('img');
    pageIcon.src = 'assets/ui/smallpage.png';
    pageIcon.alt = '';
    pageIcon.draggable = false;
    pageIcon.style.cssText = 'width:clamp(30px, 4vw, 42px); height:clamp(30px, 4vw, 42px); object-fit:contain; image-rendering:pixelated; pointer-events:none;';
    this.supportersButton.appendChild(pageIcon);
    const supportersButtonLabel = document.createElement('span');
    supportersButtonLabel.textContent = 'Special Thanks';
    this.supportersButton.appendChild(supportersButtonLabel);
    this.mainMenuStage.appendChild(this.supportersButton);
    this.supportersButton.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.supportersButton.addEventListener('pointerup', (event) => event.stopPropagation());
    this.supportersButton.addEventListener('click', (event) => {
      event.stopPropagation();
      this.showSupporters();
    });

    this.supportersOverlay = document.createElement('div');
    this.supportersOverlay.setAttribute('role', 'dialog');
    this.supportersOverlay.setAttribute('aria-modal', 'true');
    this.supportersOverlay.setAttribute('aria-label', 'Supporters and special thanks');
    this.supportersOverlay.style.cssText = `
      position:absolute; inset:0; z-index:130; display:none; align-items:center; justify-content:center;
      box-sizing:border-box; padding:12px; pointer-events:auto; background:rgba(0,0,0,0.68);
    `;
    this.uiWrap.appendChild(this.supportersOverlay);

    const panel = document.createElement('div');
    panel.style.cssText = `
      position:relative; box-sizing:border-box; display:flex; flex-direction:column;
      width:min(620px, calc(100vw - 24px)); max-height:min(680px, calc(100vh - 24px));
      padding:clamp(20px, 4vw, 38px) clamp(18px, 4vw, 40px) 22px;
      color:#332014; filter:drop-shadow(0 16px 32px rgba(0,0,0,0.55));
    `;
    this.supportersOverlay.appendChild(panel);
    this._addNineSliceFrame(panel, 42);

    const title = document.createElement('h2');
    title.textContent = 'Supporters & Special Thanks';
    title.style.cssText = 'margin:0 0 5px; text-align:center; color:#332014; font-size:clamp(23px, 4vw, 34px); line-height:1.12; font-weight:900; text-shadow:2px 2px 0 #fff;';
    panel.appendChild(title);
    const intro = document.createElement('div');
    intro.textContent = 'A big thank-you to everyone who helps Toast Toss!';
    intro.style.cssText = 'margin:0 0 18px; text-align:center; color:#80532f; font-size:clamp(13px, 2vw, 16px);';
    panel.appendChild(intro);

    const sections = document.createElement('div');
    sections.style.cssText = 'min-height:0; overflow:auto; display:flex; flex-direction:column; gap:12px; padding:2px 4px 6px;';
    panel.appendChild(sections);

    const supporters = [
      { title: '1. Contributors to the game', subtitle: 'Music', names: ['Freshno'] },
      { title: '2. Other Helpers', subtitle: 'Twitch Mods', names: ['Majus_nuss', 'Elundef'] },
      {
        title: '3. Donators / Subs',
        names: [
          'Majus_Nuss', 'ELundef', 'Ganon321', 'sliqzz069', 'Vystra_Launcher', 'Jan',
          'valii_exe', 'pioneernebula8', 'tidred_', 'kebapmaster3000', 'rantupantu', 'onip___', 'shadowslayer94',
          'Sarft_ente', 'Felix', 'Elias', 'eddy_hd_play', 'sirrippr', 'nobublle_69',
        ],
      },
    ];
    for (const entry of supporters) {
      const section = document.createElement('section');
      section.style.cssText = 'padding:12px 14px; border:2px solid rgba(200,132,60,0.55); border-radius:12px; background:rgba(255,248,232,0.88);';
      const heading = document.createElement('h3');
      heading.textContent = entry.title;
      heading.style.cssText = 'margin:0 0 8px; color:#603b20; font-size:clamp(16px, 2.5vw, 20px); line-height:1.2;';
      section.appendChild(heading);
      if (entry.empty) {
        const empty = document.createElement('div');
        empty.textContent = entry.empty;
        empty.style.cssText = 'color:#8e5b34; font-size:15px;';
        section.appendChild(empty);
      } else {
        if (entry.subtitle) {
          const subtitle = document.createElement('div');
          subtitle.textContent = entry.subtitle;
          subtitle.style.cssText = 'margin-bottom:8px; color:#8e5b34; font-size:14px; font-weight:700;';
          section.appendChild(subtitle);
        }
        const nameList = document.createElement('div');
        nameList.style.cssText = 'display:flex; flex-wrap:wrap; gap:7px;';
        for (const name of entry.names) {
          const badge = document.createElement('span');
          badge.textContent = name;
          badge.style.cssText = 'display:inline-block; padding:5px 9px; border-radius:999px; background:#f2d6ad; color:#603b20; font-size:14px; font-weight:700;';
          nameList.appendChild(badge);
        }
        section.appendChild(nameList);
      }
      sections.appendChild(section);
    }

    this.supportersCloseBtn = this._actionButton('Close');
    this.supportersCloseBtn.style.cssText += ' flex:0 0 auto; display:block; width:min(200px, 100%); margin:14px auto 0;';
    panel.appendChild(this.supportersCloseBtn);
    this.supportersCloseBtn.onclick = () => this.hideSupporters();
    this.supportersOverlay.addEventListener('click', (event) => {
      if (event.target === this.supportersOverlay) this.hideSupporters();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.supportersOverlay.style.display !== 'none') this.hideSupporters();
    });
  }

  _captureScene() {
    const scene = document.createElement('div');
    scene.style.cssText = 'position:absolute; inset:0; overflow:hidden; pointer-events:none; background:#cfe8f5;';

    if (this.mainMenu.style.display !== 'none') {
      const menu = this.mainMenu.cloneNode(true);
      menu.style.display = 'flex';
      menu.style.zIndex = '0';
      menu.style.pointerEvents = 'none';
      scene.appendChild(menu);
      return scene;
    }

    const canvas = this.container.querySelector('canvas');
    if (canvas) {
      try {
        const canvasImage = document.createElement('img');
        canvasImage.src = canvas.toDataURL('image/png');
        canvasImage.alt = '';
        canvasImage.draggable = false;
        canvasImage.style.cssText = 'position:absolute; inset:0; width:100%; height:100%; object-fit:fill;';
        scene.appendChild(canvasImage);
      } catch {
        // The scene still has a useful non-black fallback if a canvas cannot
        // be serialized by the browser.
      }
    }

    // Keep the gameplay HUD in the captured scene, but not transient panels.
    for (const element of [this.hud, this.currencyBadge, this.settingsBtn, this.hint]) {
      if (!element) continue;
      const copy = element.cloneNode(true);
      copy.style.pointerEvents = 'none';
      scene.appendChild(copy);
    }
    return scene;
  }

  _setTransitionScene(target, scene) {
    target.replaceChildren(scene);
  }

  _finishScreenTransition() {
    this.screenTransition.style.display = 'none';
    this.screenTransitionOrigin.style.clipPath = 'inset(0 0 0 -110%)';
    this.screenTransitionToast.style.transform = 'translate(-150%, -50%) rotate(-18deg) scale(1.08)';
    this.screenTransitionDestination.replaceChildren();
    this.screenTransitionOrigin.replaceChildren();
    this.screenTransitionActive = false;
  }

  runScreenTransition(onSwap) {
    this._runScreenTransition(onSwap);
  }

  _runScreenTransition(onSwap) {
    if (this.screenTransitionActive) return;
    this.screenTransitionActive = true;
    this.mainMenuPressed = -1;
    this._setMainMenuHover(-1);

    const originScene = this._captureScene();
    this._setTransitionScene(this.screenTransitionOrigin, originScene);
    // Keep the current scene underneath while the destination is loading, so
    // a slow load never exposes a black frame.
    this._setTransitionScene(this.screenTransitionDestination, originScene.cloneNode(true));
    this.screenTransition.style.display = 'block';
    this.screenTransitionOrigin.style.clipPath = 'inset(0 0 0 -110%)';
    this.screenTransitionToast.style.transform = 'translate(-150%, -50%) rotate(-18deg) scale(1.08)';

    let swapResult;
    const loadStartedAt = performance.now();
    try {
      swapResult = onSwap();
    } catch {
      this._finishScreenTransition();
      return;
    }
    if (swapResult === false) {
      this._finishScreenTransition();
      return;
    }

    Promise.resolve(swapResult)
      .then(() => new Promise((resolve) => requestAnimationFrame(resolve)))
      .then(() => {
        const destinationScene = this._captureScene();
        this._setTransitionScene(this.screenTransitionDestination, destinationScene);

        // A longer asset wait produces a longer, slower wipe; quick cached
        // loads still feel snappy. Clamp both extremes for a consistent feel.
        const loadTime = performance.now() - loadStartedAt;
        const duration = Math.max(760, Math.min(2600, 760 + loadTime * 0.65));
        const easing = 'cubic-bezier(0.22, 0.75, 0.25, 1)';
        const originAnimation = this.screenTransitionOrigin.animate([
          { clipPath: 'inset(0 0 0 -110%)' },
          { clipPath: 'inset(0 0 0 110%)' },
        ], { duration, easing, fill: 'forwards' });
        const toastAnimation = this.screenTransitionToast.animate([
          { transform: 'translate(-110%, -50%) rotate(-18deg) scale(1.08)' },
          // At the handoff the toast is centered and taller than the viewport,
          // so its opaque slice becomes a full-height curtain between scenes.
          { transform: 'translate(-50%, -50%) rotate(0deg) scale(1.08)', offset: 0.46 },
          { transform: 'translate(110%, -50%) rotate(18deg) scale(1.08)' },
        ], { duration, easing, fill: 'forwards' });

        Promise.allSettled([originAnimation.finished, toastAnimation.finished]).then(() => {
          this._finishScreenTransition();
        });
      })
      .catch(() => this._finishScreenTransition());
  }

  _buildExitOverlay() {
    this.exitOverlay = document.createElement('div');
    this.exitOverlay.style.cssText = `
      position:absolute; inset:0; display:none; align-items:center; justify-content:center;
      pointer-events:auto; z-index:110; background:rgba(0,0,0,0.68);
    `;
    this.uiWrap.appendChild(this.exitOverlay);

    const panel = document.createElement('div');
    panel.style.cssText = `
      position:relative; box-sizing:border-box; width:min(430px, calc(100vw - 28px));
      padding:48px 42px 38px; color:#332014; text-align:center;
      filter:drop-shadow(0 14px 28px rgba(0,0,0,0.5));
    `;
    this.exitOverlay.appendChild(panel);
    this._addNineSliceFrame(panel, 42);

    const title = document.createElement('div');
    title.textContent = 'Thanks for playing!';
    title.style.cssText = 'font-size:31px; font-weight:900; color:#332014; text-shadow:2px 2px 0 #fff; margin-bottom:12px;';
    panel.appendChild(title);
    const message = document.createElement('div');
    message.textContent = 'You can close this game window now.';
    message.style.cssText = 'font-size:18px; line-height:1.3; color:#6f4527; margin-bottom:24px;';
    panel.appendChild(message);
    const back = this._actionButton('Back to main menu');
    back.onclick = () => this.onExitBack();
    panel.appendChild(back);
  }

  // Asked every time Story Mode opens: Hard shows the aim preview, Super Hard
  // doesn't and unlocks once the story has been beaten (game.js).
  _buildDifficultyPicker() {
    this.difficultyOverlay = document.createElement('div');
    this.difficultyOverlay.style.cssText = `
      position:absolute; inset:0; display:none; align-items:center; justify-content:center;
      pointer-events:auto; z-index:110; background:rgba(0,0,0,0.68);
    `;
    this.uiWrap.appendChild(this.difficultyOverlay);

    const panel = document.createElement('div');
    panel.style.cssText = `
      position:relative; box-sizing:border-box; width:min(460px, calc(100vw - 28px));
      max-height:calc(100% - 20px); overflow-y:auto;
      padding:44px 40px 34px; color:#332014; text-align:center;
      filter:drop-shadow(0 14px 28px rgba(0,0,0,0.5));
    `;
    this.difficultyOverlay.appendChild(panel);
    this._addNineSliceFrame(panel, 42);

    const title = document.createElement('div');
    title.textContent = 'Choose difficulty';
    title.style.cssText = 'font-size:31px; font-weight:900; color:#332014; text-shadow:2px 2px 0 #fff; margin-bottom:20px;';
    panel.appendChild(title);

    const option = (name, info) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.style.cssText = `
        display:block; width:100%; box-sizing:border-box; margin-bottom:14px; padding:12px 14px;
        background:#c8843c; color:#fff; border:2px solid #ffcf7a; border-radius:12px;
        font-family:'Lonos',system-ui,sans-serif; cursor:pointer; text-shadow:1px 1px 0 #000;
      `;
      const nameEl = document.createElement('div');
      nameEl.textContent = name;
      nameEl.style.cssText = 'font-size:24px;';
      const infoEl = document.createElement('div');
      infoEl.textContent = info;
      infoEl.style.cssText = 'font-size:14px; color:#fff4d6; margin-top:4px;';
      button.append(nameEl, infoEl);
      panel.appendChild(button);
      return { button, nameEl, infoEl };
    };
    this.difficultyHard = option('Hard', 'With aim preview');
    this.difficultySuperHard = option('Super Hard', 'No aim preview');

    const back = this._actionButton('Back');
    back.style.marginTop = '6px';
    back.onclick = () => this.hideDifficultyPicker();
    panel.appendChild(back);
  }

  showDifficultyPicker({ superHardUnlocked, onPick }) {
    this.hideTutorialNotes();
    const { button: hard } = this.difficultyHard;
    const { button: superHard, nameEl, infoEl } = this.difficultySuperHard;
    hard.onclick = () => { this.hideDifficultyPicker(); onPick('hard'); };
    superHard.disabled = !superHardUnlocked;
    superHard.style.background = superHardUnlocked ? '#8e2f1c' : '#6b5a4c';
    superHard.style.borderColor = superHardUnlocked ? '#ff9a6a' : '#9a8a7a';
    superHard.style.cursor = superHardUnlocked ? 'pointer' : 'not-allowed';
    nameEl.textContent = 'Super Hard';
    infoEl.textContent = superHardUnlocked ? 'No aim preview' : '🔒 Beat the story on Hard to unlock';
    superHard.onclick = superHardUnlocked ? () => { this.hideDifficultyPicker(); onPick('superHard'); } : null;
    this.difficultyOverlay.style.display = 'flex';
  }

  hideDifficultyPicker() {
    this.difficultyOverlay.style.display = 'none';
  }

  _prepareMainMenuHitMap(index, image) {
    const canvas = document.createElement('canvas');
    canvas.width = MENU_HITMAP_WIDTH;
    canvas.height = MENU_HITMAP_HEIGHT;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let minX = canvas.width;
    let minY = canvas.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (pixels[(y * canvas.width + x) * 4 + 3] > 10) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    }
    if (maxX < minX || maxY < minY) return;
    this.mainMenuHitMaps[index] = { canvas, minX, minY, maxX, maxY, pixels };
    this._positionMainMenuLabels();
  }

  _prepareMainMenuPointer(image) {
    const canvas = document.createElement('canvas');
    canvas.width = MENU_HITMAP_WIDTH;
    canvas.height = MENU_HITMAP_HEIGHT;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let minX = canvas.width;
    let maxX = -1;
    let minY = canvas.height;
    let maxY = -1;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (pixels[(y * canvas.width + x) * 4 + 3] > 10) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
    }
    if (maxX < minX || maxY < minY) return;
    let tipYTotal = 0;
    let tipCount = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= Math.min(maxX, minX + 6); x++) {
        if (pixels[(y * canvas.width + x) * 4 + 3] > 10) {
          tipYTotal += y;
          tipCount++;
        }
      }
    }
    this.mainMenuPointerTip = {
      x: minX * MENU_ART_SCALE,
      y: (tipCount ? tipYTotal / tipCount : (minY + maxY) / 2) * MENU_ART_SCALE,
    };
    this._updateMainMenuPointer();
  }

  _positionMainMenuLabels() {
    this.mainMenuLabels.forEach((label, index) => {
      const hitMap = this.mainMenuHitMaps[index];
      if (!hitMap) return;
      label.style.left = `${(hitMap.minX / MENU_HITMAP_WIDTH) * 100}%`;
      label.style.width = `${((hitMap.maxX - hitMap.minX + 1) / MENU_HITMAP_WIDTH) * 100}%`;

      if (index === 0) {
        // Mask 1 includes the slice's top-facing surface, so its bounding-box
        // center sits visibly above the orange front where the label belongs.
        label.style.top = '35%';
        label.style.height = '18%';
      } else {
        label.style.top = `${(hitMap.minY / MENU_HITMAP_HEIGHT) * 100}%`;
        label.style.height = `${((hitMap.maxY - hitMap.minY + 1) / MENU_HITMAP_HEIGHT) * 100}%`;
      }
    });
    const scale = this.mainMenuStage.clientHeight / 720;
    this.mainMenuLabels.forEach((label) => { label.style.fontSize = `${Math.max(15, 42 * scale)}px`; });
  }

  _getMainMenuButtonAt(event) {
    const rect = this.mainMenuStage.getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * MENU_HITMAP_WIDTH);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * MENU_HITMAP_HEIGHT);
    if (x < 0 || y < 0 || x >= MENU_HITMAP_WIDTH || y >= MENU_HITMAP_HEIGHT) return -1;
    for (let index = 0; index < this.mainMenuHitMaps.length; index++) {
      const hitMap = this.mainMenuHitMaps[index];
      if (!hitMap) continue;
      if (hitMap.pixels[(y * MENU_HITMAP_WIDTH + x) * 4 + 3] > 10) return index;
    }
    return -1;
  }

  _setMainMenuHover(index) {
    this.mainMenuHovered = index;
    this.mainMenuMasks.forEach((mask, maskIndex) => {
      mask.style.opacity = maskIndex === index ? (this.mainMenuPressed === index ? '0.58' : '0.34') : '0';
    });
    if (index >= 0) {
      this.mainMenuStatus.style.opacity = '0';
    }
    this._updateMainMenuPointer();
  }

  showMenuNotice(text) {
    this.mainMenuStatus.textContent = `${text} is coming soon.`;
    this.mainMenuStatus.style.opacity = '1';
    window.clearTimeout(this.mainMenuNoticeTimer);
    this.mainMenuNoticeTimer = window.setTimeout(() => {
      this.mainMenuStatus.style.opacity = '0';
    }, 1800);
  }

  _updateMainMenuPointer() {
    const index = this.mainMenuHovered;
    const hitMap = this.mainMenuHitMaps[index];
    const tip = this.mainMenuPointerTip;
    if (!hitMap || !tip) {
      this.mainMenuPointer.style.opacity = '0';
      return;
    }
    // The pointer's alpha bounds begin at its fingertip. Put that tip just
    // beyond the slice's right edge so the hand stays in the open background.
    const targetX = (hitMap.maxX + 1) * MENU_ART_SCALE + 12;
    const targetY = (hitMap.minY + (hitMap.maxY - hitMap.minY) * 0.5) * MENU_ART_SCALE;
    const scale = this.mainMenuStage.clientWidth / 1280;
    const shiftX = (targetX - tip.x) * scale;
    const shiftY = (targetY - tip.y) * scale;
    this.mainMenuPointer.style.transform = `translate(${shiftX}px, ${shiftY}px)`;
    this.mainMenuPointer.style.opacity = '1';
  }

  _buildHud() {
    const hud = document.createElement('div');
    hud.style.cssText = `
      position:absolute; top:max(5%, 12px); left:3%; right:3%;
      display:flex; justify-content:space-between; align-items:center;
      pointer-events:none;
    `;
    this.uiWrap.appendChild(hud);
    this.hud = hud;

    this.levelLabel = document.createElement('div');
    this.levelLabel.style.cssText = `
      color:#ffe9c2; font-size:22px; letter-spacing:0.5px;
      text-shadow:2px 2px 0 rgba(0,0,0,0.8);
    `;
    hud.appendChild(this.levelLabel);

    this.timerStack = document.createElement('div');
    this.timerStack.style.cssText = `
      position:absolute; left:50%; top:-4px; transform:translateX(-50%);
      display:flex; flex-direction:column; align-items:center;
      pointer-events:none; white-space:nowrap;
    `;
    hud.appendChild(this.timerStack);

    this.timerLabel = document.createElement('div');
    this.timerLabel.style.cssText = `
      color:#fff; font-size:32px; line-height:1; letter-spacing:1px;
      text-shadow:2px 2px 0 rgba(0,0,0,0.8); pointer-events:none;
    `;
    this.timerStack.appendChild(this.timerLabel);

    this.challengeLabel = document.createElement('div');
    this.challengeLabel.style.cssText = `
      display:none; margin-top:5px; color:#ffe9c2; font-size:15px;
      line-height:1; letter-spacing:1.2px; font-weight:bold;
      text-shadow:2px 2px 0 rgba(0,0,0,0.85); pointer-events:none;
    `;
    this.timerStack.appendChild(this.challengeLabel);

    this.survivalTimerLabel = document.createElement('div');
    this.survivalTimerLabel.style.cssText = `
      display:none; margin-top:3px; color:#ff554f; font-size:24px;
      line-height:1; letter-spacing:1px; font-weight:bold;
      text-shadow:2px 2px 0 rgba(70,0,0,0.9); pointer-events:none;
    `;
    this.timerStack.appendChild(this.survivalTimerLabel);

    // Boss health bar: empty frame underneath, full bar clipped from the right.
    this.bossBar = document.createElement('div');
    this.bossBar.style.cssText = `
      display:none; position:relative; margin:6px auto 0; width:min(460px, 80vw);
      aspect-ratio:8 / 1; pointer-events:none;
    `;
    const bossBarEmpty = document.createElement('img');
    bossBarEmpty.src = 'assets/bosses/briochebaron/bossbarempty.png';
    this.bossBarFull = document.createElement('img');
    this.bossBarFull.src = 'assets/bosses/briochebaron/bossbarfull.png';
    for (const im of [bossBarEmpty, this.bossBarFull]) {
      im.alt = '';
      im.draggable = false;
      im.style.cssText = 'position:absolute; inset:0; width:100%; height:100%; transition:clip-path 0.3s ease-out;';
    }
    this.bossBar.append(bossBarEmpty, this.bossBarFull);
    this.timerStack.appendChild(this.bossBar);
    this._bossHealth = null;

    this.currencyBadge = document.createElement('div');
    this.currencyBadge.setAttribute('aria-label', 'Crumb currency');
    this.currencyBadge.style.cssText = `
      position:fixed; top:max(5%, 12px); right:calc(3% + 58px);
      width:96px; height:48px; z-index:20; pointer-events:none;
      background:url('assets/ui/crumbcount.png') center / 100% 100% no-repeat;
      image-rendering:auto;
    `;
    this.currencyLabel = document.createElement('span');
    this.currencyLabel.style.cssText = `
      position:absolute; left:45.7%; right:4%; top:0; bottom:0;
      display:flex; align-items:center; justify-content:center;
      transform:translateY(2px);
      color:#332014; font-family:'Lonos'; font-size:30px;
      line-height:1; font-weight:400; letter-spacing:0.25px;
      white-space:nowrap; text-shadow:1px 1px 0 rgba(255,255,255,0.75);
    `;
    this.currencyBadge.appendChild(this.currencyLabel);
    this.uiWrap.appendChild(this.currencyBadge);
    this.setCurrency(this.currency);

    this.settingsBtn = document.createElement('button');
    this.settingsBtn.type = 'button';
    this.settingsBtn.title = 'Settings';
    this.settingsBtn.setAttribute('aria-label', 'Settings');
    this.settingsBtn.style.cssText = `
      position:fixed; top:max(5%, 12px); right:3%; z-index:20;
      width:48px; height:48px; padding:0; border:0; border-radius:0;
      background:transparent; cursor:pointer; display:flex;
      align-items:center; justify-content:center; box-sizing:border-box;
      pointer-events:auto;
    `;
    const settingsIcon = document.createElement('img');
    settingsIcon.src = 'assets/ui/settings.png';
    settingsIcon.alt = '';
    settingsIcon.draggable = false;
    settingsIcon.style.cssText = 'width:100%; height:100%; object-fit:contain; image-rendering:auto;';
    this.settingsBtn.appendChild(settingsIcon);
    this.settingsBtn.onclick = () => this.onSettingsToggle();
    this.uiWrap.appendChild(this.settingsBtn);

    this.hint = document.createElement('div');
    this.hint.style.cssText = `
      position:absolute; left:50%; transform:translateX(-50%); bottom:max(6%, 18px);
      color:#ffe9c2; font-size:20px; text-align:center;
      text-shadow:2px 2px 0 rgba(0,0,0,0.8); max-width:80%;
    `;
    this.uiWrap.appendChild(this.hint);
  }

  _buildWinBanner() {
    this.winBanner = document.createElement('div');
    this.winBanner.style.cssText = `
      position:absolute; top:50%; left:50%; transform:translate(-50%,-50%);
      box-sizing:border-box; width:min(520px, calc(100vw - 16px));
      height:min(560px, calc(100vh - 16px)); color:#332014;
      padding:clamp(14px, 6vh, 44px) clamp(18px, 9vw, 50px) clamp(12px, 5.8vh, 42px);
      text-align:center; display:none; pointer-events:auto; overflow:hidden; background:transparent;
      filter:drop-shadow(0 12px 24px rgba(0,0,0,0.4)); z-index:50;
    `;
    this.uiWrap.appendChild(this.winBanner);
    this._addNineSliceFrame(this.winBanner, 47);

    this.winTimeLabel = document.createElement('div');
    this.winTimeLabel.style.cssText = 'font-size:clamp(24px, 6vh, 42px); line-height:1.05; margin-bottom:clamp(4px, 2.1vh, 15px); color:#332014; text-shadow:1px 1px 0 #fff;';
    this.winBanner.appendChild(this.winTimeLabel);

    this.winToastBar = document.createElement('div');
    this.winToastBar.style.cssText = `
      position:relative; width:min(300px, 100%, 42vh); aspect-ratio:768 / 512;
      margin:0 auto clamp(2px, 1.1vh, 8px); overflow:hidden;
    `;
    const barArtStyle = 'position:absolute; left:0; top:0; width:100%; height:100%; object-fit:fill; max-width:none; image-rendering:auto;';
    const emptyBar = document.createElement('img');
    emptyBar.src = 'assets/ui/toastbarempty.png';
    emptyBar.alt = '';
    emptyBar.draggable = false;
    emptyBar.style.cssText = barArtStyle;
    this.winToastBar.appendChild(emptyBar);
    this.winToastBarFill = document.createElement('div');
    this.winToastBarFill.style.cssText = 'position:absolute; inset:0; width:100%; overflow:hidden;';
    const fullBar = document.createElement('img');
    fullBar.src = 'assets/ui/toastbarfull.png';
    fullBar.alt = '';
    fullBar.draggable = false;
    fullBar.style.cssText = barArtStyle;
    this.winToastBarFill.appendChild(fullBar);
    this.winToastBar.appendChild(this.winToastBarFill);
    this.winBanner.appendChild(this.winToastBar);

    const fitToastBar = () => this._fitToastBarToArtwork(emptyBar, fullBar);
    emptyBar.addEventListener('load', fitToastBar, { once: true });
    if (emptyBar.complete && emptyBar.naturalWidth) fitToastBar();

    this.winToastBarLabel = document.createElement('div');
    this.winToastBarLabel.style.cssText = 'font-size:clamp(12px, 2.5vh, 18px); line-height:1.2; color:#8e5b34; margin-bottom:clamp(4px, 2.4vh, 25px); min-height:clamp(16px, 3vh, 22px); font-weight:bold;';
    this.winBanner.appendChild(this.winToastBarLabel);

    const buttons = document.createElement('div');
    buttons.style.cssText = 'display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:clamp(5px, 1.4vh, 10px);';
    this.winBanner.appendChild(buttons);
    this.winRetryBtn = this._button('Retry', true);
    this.winRetryBtn.onclick = () => this.onRetry();
    buttons.appendChild(this.winRetryBtn);
    this.winContinueBtn = this._button('Next', true);
    this.winContinueBtn.onclick = () => this.onContinue();
    buttons.appendChild(this.winContinueBtn);
    this.winLeaderboardBtn = this._button('Leaderboard', true);
    this.winLeaderboardBtn.onclick = () => this.onLeaderboard();
    buttons.appendChild(this.winLeaderboardBtn);
    this.winMenuBtn = this._button('Level Select', false);
    this.winMenuBtn.onclick = () => this.onMenu();
    buttons.appendChild(this.winMenuBtn);
    // Community levels only (setWinLike); sits beside Leaderboard, where the
    // hidden Level Select button would be.
    this.winLikeBtn = this._button('♡ Like', true);
    this.winLikeBtn.style.display = 'none';
    this.winLikeBtn.onclick = () => this._toggleWinLike();
    buttons.appendChild(this.winLikeBtn);

    this.winBackMenuBtn = this._button('Back to Main Menu', false);
    this.winBackMenuBtn.style.gridColumn = '1 / -1';
    this.winBackMenuBtn.style.width = 'min(260px, 100%)';
    this.winBackMenuBtn.style.justifySelf = 'center';
    this.winBackMenuBtn.onclick = () => this.onSettingsBackToMenu();
    buttons.appendChild(this.winBackMenuBtn);

    const tutorialStyle = document.createElement('style');
    tutorialStyle.textContent = `
      .toast-result-tutorial, .toast-currency-tutorial {
        position:absolute; box-sizing:border-box; z-index:55; pointer-events:none;
        padding:13px 16px; border:0;
        border-radius:10px; background:rgba(54,29,16,0.92); color:#fff4d6;
        font:400 18px/1.25 'Lonos',system-ui,sans-serif;
        text-align:center; text-shadow:1px 1px 0 rgba(0,0,0,0.7);
      }
      .toast-result-tutorial {
        left:calc(50% + min(285px, 31vw)); top:50%; width:min(250px, 27vw);
        transform:translateY(-50%);
      }
      .toast-currency-tutorial {
        top:max(5%, 92px); right:3%; width:min(270px, 28vw);
        text-align:left;
      }
      @media (max-width:700px) {
        .toast-result-tutorial {
          left:50%; top:auto; bottom:3%; width:min(330px, 88vw);
          transform:translateX(-50%);
        }
        .toast-currency-tutorial {
          top:max(5%, 92px); right:3%; width:min(235px, 62vw);
          font-size:15px;
        }
      }
    `;
    this.uiWrap.appendChild(tutorialStyle);

    this.resultTutorialNote = document.createElement('div');
    this.resultTutorialNote.className = 'toast-result-tutorial';
    this.resultTutorialNote.style.display = 'none';
    this.uiWrap.appendChild(this.resultTutorialNote);

    this.currencyTutorialNote = document.createElement('div');
    this.currencyTutorialNote.className = 'toast-currency-tutorial';
    this.currencyTutorialNote.style.display = 'none';
    this.uiWrap.appendChild(this.currencyTutorialNote);
    this.tutorialNoteTimer = 0;
  }

  _fitToastBarToArtwork(emptyBar, fullBar) {
    if (!emptyBar.naturalWidth || !emptyBar.naturalHeight) return;

    const scanCanvas = document.createElement('canvas');
    scanCanvas.width = emptyBar.naturalWidth;
    scanCanvas.height = emptyBar.naturalHeight;
    const scanContext = scanCanvas.getContext('2d', { willReadFrequently: true });
    if (!scanContext) return;

    scanContext.drawImage(emptyBar, 0, 0);
    const pixels = scanContext.getImageData(0, 0, scanCanvas.width, scanCanvas.height).data;
    let minX = scanCanvas.width;
    let minY = scanCanvas.height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < scanCanvas.height; y++) {
      for (let x = 0; x < scanCanvas.width; x++) {
        if (pixels[(y * scanCanvas.width + x) * 4 + 3] > 8) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    }

    if (maxX < minX || maxY < minY) return;

    const artworkWidth = maxX - minX + 1;
    const artworkHeight = maxY - minY + 1;
    this.winToastBar.style.aspectRatio = `${artworkWidth} / ${artworkHeight}`;

    const imageStyle = `
      position:absolute; left:${(-minX / artworkWidth) * 100}%;
      top:${(-minY / artworkHeight) * 100}%;
      width:${(emptyBar.naturalWidth / artworkWidth) * 100}%;
      height:auto; max-width:none; image-rendering:auto;
    `;
    emptyBar.style.cssText = imageStyle;
    fullBar.style.cssText = imageStyle;
  }

  _buildLeaderboard() {
    this.leaderboardOverlay = document.createElement('div');
    this.leaderboardOverlay.style.cssText = `
      position:absolute; inset:0; display:none; align-items:center; justify-content:center;
      pointer-events:auto; z-index:70; background:rgba(0,0,0,0.58);
    `;
    this.uiWrap.appendChild(this.leaderboardOverlay);

    this.leaderboardPanel = document.createElement('div');
    this.leaderboardPanel.style.cssText = `
      position:relative; box-sizing:border-box; width:min(540px, calc(100vw - 20px));
      height:min(650px, calc(100vh - 20px)); padding:38px 38px 30px; color:#332014;
      display:flex; flex-direction:column; filter:drop-shadow(0 14px 28px rgba(0,0,0,0.48));
    `;
    this.leaderboardOverlay.appendChild(this.leaderboardPanel);
    this._addNineSliceFrame(this.leaderboardPanel, 38);

    this.leaderboardTitle = document.createElement('div');
    this.leaderboardTitle.style.cssText = 'font-size:34px; font-weight:900; text-align:center; color:#332014; text-shadow:2px 2px 0 #fff; margin-bottom:4px;';
    this.leaderboardPanel.appendChild(this.leaderboardTitle);

    this.leaderboardSubtitle = document.createElement('div');
    this.leaderboardSubtitle.style.cssText = 'font-size:17px; text-align:center; color:#8e5b34; margin-bottom:12px;';
    this.leaderboardPanel.appendChild(this.leaderboardSubtitle);

    this.leaderboardPlayerTime = document.createElement('div');
    this.leaderboardPlayerTime.style.cssText = 'text-align:center; font-size:20px; font-weight:bold; color:#b56a1d; margin-bottom:14px;';
    this.leaderboardPanel.appendChild(this.leaderboardPlayerTime);

    // Community levels only: the same like as the result screen's button
    // (setWinLike), asked right where players see the board after a clear.
    this.leaderboardLikeRow = document.createElement('div');
    this.leaderboardLikeRow.style.cssText = 'display:none; align-items:center; justify-content:center; gap:12px; flex-wrap:wrap; margin:-4px 0 14px; flex-shrink:0;';
    this.leaderboardLikeText = document.createElement('span');
    this.leaderboardLikeText.style.cssText = 'font-size:18px; color:#4b2d1a;';
    this.leaderboardLikeBtn = this._actionButton('♡ Like');
    this.leaderboardLikeBtn.style.cssText += ' min-width:140px;';
    this.leaderboardLikeBtn.onclick = () => this._toggleWinLike();
    this.leaderboardLikeRow.append(this.leaderboardLikeText, this.leaderboardLikeBtn);
    this.leaderboardPanel.appendChild(this.leaderboardLikeRow);

    this.leaderboardList = document.createElement('div');
    this.leaderboardList.className = 'custom-scroll';
    this.leaderboardList.style.cssText = `
      flex:1; min-height:0; overflow-y:auto; padding:0 6px 8px 0;
      border-top:2px solid rgba(142,91,52,0.28);
    `;
    this.leaderboardPanel.appendChild(this.leaderboardList);

    this.leaderboardBackBtn = this._actionButton('Back to result');
    this.leaderboardBackBtn.style.cssText += ' display:block; width:190px; margin:14px auto 0; flex-shrink:0;';
    this.leaderboardBackBtn.onclick = () => this.onLeaderboardBack();
    this.leaderboardPanel.appendChild(this.leaderboardBackBtn);
  }

  _buildShop() {
    this.shopOverlay = document.createElement('div');
    this.shopOverlay.style.cssText = `
      position:absolute; inset:0; display:none; align-items:center; justify-content:center;
      pointer-events:auto; z-index:95; background:rgba(0,0,0,0.58);
    `;
    this.uiWrap.appendChild(this.shopOverlay);

    this.shopPanel = document.createElement('div');
    this.shopPanel.style.cssText = `
      position:relative; box-sizing:border-box; width:min(620px, calc(100vw - 24px));
      max-height:min(620px, calc(100vh - 24px)); overflow:auto; padding:38px 40px 30px;
      color:#332014; filter:drop-shadow(0 16px 32px rgba(0,0,0,0.5));
    `;
    this.shopOverlay.appendChild(this.shopPanel);
    this._addNineSliceFrame(this.shopPanel, 42);

    this.shopTitle = document.createElement('div');
    this.shopTitle.textContent = 'Toast Shop';
    this.shopTitle.style.cssText = 'font-size:38px; font-weight:900; text-align:center; color:#332014; text-shadow:2px 2px 0 #fff; margin-bottom:4px;';
    this.shopPanel.appendChild(this.shopTitle);

    this.shopBalance = document.createElement('div');
    this.shopBalance.style.cssText = 'text-align:center; color:#8e5b34; font-size:18px; margin-bottom:18px;';
    this.shopPanel.appendChild(this.shopBalance);

    this.shopNotice = document.createElement('div');
    this.shopNotice.style.cssText = 'min-height:22px; text-align:center; color:#b56a1d; font-weight:bold; margin-bottom:10px;';
    this.shopPanel.appendChild(this.shopNotice);

    this.shopCollectionBtn = this._actionButton('Collection');
    this.shopCollectionBtn.style.cssText += ' display:block; width:min(240px, 100%); margin:0 auto 16px;';
    this.shopCollectionBtn.onclick = () => this.onCollectionOpen?.();
    this.shopPanel.appendChild(this.shopCollectionBtn);

    this.shopPackCard = document.createElement('section');
    this.shopPackCard.style.cssText = 'box-sizing:border-box; display:flex; align-items:center; gap:18px; padding:12px 16px; border:2px solid rgba(200,132,60,0.55); border-radius:14px; background:rgba(255,248,232,0.86);';
    const packIcon = document.createElement('img');
    packIcon.src = 'assets/ui/toastpack.png';
    packIcon.alt = 'Toast pack';
    packIcon.draggable = false;
    packIcon.style.cssText = 'flex:0 0 auto; width:92px; height:92px; object-fit:contain;';
    this.shopPackCard.appendChild(packIcon);
    const packInfo = document.createElement('div');
    packInfo.style.cssText = 'min-width:0; flex:1; text-align:left;';
    const packHeading = document.createElement('div');
    packHeading.textContent = 'Mystery Toast Pack';
    packHeading.style.cssText = 'color:#4b2d1a; font-size:22px; font-weight:bold; margin-bottom:4px;';
    packInfo.appendChild(packHeading);
    const packOdds = document.createElement('div');
    packOdds.textContent = 'Every pack includes a reward';
    packOdds.style.cssText = 'color:#8e5b34; font-size:13px; margin-bottom:6px;';
    packInfo.appendChild(packOdds);
    this.shopPackBuyBtn = this._actionButton('Buy · 100 crumbs');
    this.shopPackBuyBtn.style.cssText += ' width:100%;';
    this.shopPackBuyBtn.onclick = () => this.onToastPackPurchase?.();
    packInfo.appendChild(this.shopPackBuyBtn);
    this.shopPackCard.appendChild(packInfo);

    this.shopItems = document.createElement('div');
    this.shopItems.style.cssText = 'display:flex; flex-direction:column; gap:22px;';
    this.shopPanel.appendChild(this.shopItems);

    this.shopBackBtn = this._actionButton('Back to menu');
    this.shopBackBtn.style.cssText += ' display:block; width:180px; margin:20px auto 0;';
    this.shopBackBtn.onclick = () => this.onShopBack();
    this.shopPanel.appendChild(this.shopBackBtn);

    this.shopOverlay.addEventListener('click', (event) => {
      if (event.target === this.shopOverlay) this.onShopBack();
    });
  }

  _buildToastPackOpening() {
    this.packOpeningOverlay = document.createElement('div');
    this.packOpeningOverlay.style.cssText = `
      position:absolute; inset:0; z-index:125; display:none; flex-direction:column;
      align-items:center; justify-content:center; box-sizing:border-box; overflow:hidden;
      pointer-events:auto; text-align:center; color:#fff6e5; background-color:#292722;
      touch-action:manipulation; user-select:none; transition:background-color 560ms ease;
    `;
    this.uiWrap.appendChild(this.packOpeningOverlay);

    this.packRarityVideos = new Map();
    this.packRarityVideo = null;
    this.packRarityTime = 0;
    this.packRaritySwitchId = 0;
    const rarityVideoSources = {
      common: 'assets/animations/toastpacksrarities/pixeltoastanimcommon.mp4',
      uncommon: 'assets/animations/toastpacksrarities/pixeltoastanimuncommon.mp4',
      rare: 'assets/animations/toastpacksrarities/pixeltoastanimrare.mp4',
      epic: 'assets/animations/toastpacksrarities/pixeltoastanimepic.mp4',
      legendary: 'assets/animations/toastpacksrarities/pixeltoastanimlegendary.mp4',
    };
    for (const [rarity, source] of Object.entries(rarityVideoSources)) {
      const video = document.createElement('video');
      video.className = 'toast-pack-rarity-video';
      video.dataset.rarity = rarity;
      video.setAttribute('aria-hidden', 'true');
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'none';
      video.src = source;
      video.style.cssText = `
        position:absolute; inset:0; z-index:0; width:100%; height:100%;
        object-fit:cover; opacity:0; pointer-events:none;
        filter:brightness(0.72) saturate(1.08);
      `;
      this.packOpeningOverlay.appendChild(video);
      this.packRarityVideos.set(rarity, video);
    }

    this.packRarityVideoShade = document.createElement('div');
    this.packRarityVideoShade.setAttribute('aria-hidden', 'true');
    this.packRarityVideoShade.style.cssText = `
      position:absolute; inset:0; z-index:0; pointer-events:none;
      background:linear-gradient(180deg,rgba(12,10,14,0.42),rgba(12,10,14,0.58));
    `;
    this.packOpeningOverlay.appendChild(this.packRarityVideoShade);

    this.packRarityAtmosphere = document.createElement('div');
    this.packRarityAtmosphere.setAttribute('aria-hidden', 'true');
    this.packRarityAtmosphere.style.cssText = `
      position:absolute; z-index:1; left:50%; top:50%; width:min(92vw,92vh,720px);
      aspect-ratio:1; transform:translate(-50%,-50%); border-radius:50%;
      pointer-events:none; opacity:0.48; filter:blur(8px);
      transition:opacity 420ms ease, filter 420ms ease;
    `;
    this.packOpeningOverlay.appendChild(this.packRarityAtmosphere);

    this.packOpeningStar = document.createElement('div');
    this.packOpeningStar.setAttribute('aria-hidden', 'true');
    this.packOpeningStar.style.cssText = `
      position:absolute; z-index:1; left:50%; top:50%;
      width:0; height:0;
      transform:translate(-50%,-50%); pointer-events:none;
      background:#ffe28a; opacity:0.015;
      -webkit-mask-image:url('assets/animations/toastpacksrarities/packopeningstar.png');
      -webkit-mask-size:contain; -webkit-mask-position:center; -webkit-mask-repeat:no-repeat;
      mask-image:url('assets/animations/toastpacksrarities/packopeningstar.png');
      mask-mode:luminance; mask-size:contain; mask-position:center; mask-repeat:no-repeat;
      animation:toastPackStarSpin 28s linear infinite;
      transition:opacity 420ms ease;
    `;
    this.packOpeningOverlay.appendChild(this.packOpeningStar);

    const packMotionStyle = document.createElement('style');
    packMotionStyle.textContent = `
      @keyframes toastPackStarSpin {
        from { transform:translate(-50%,-50%) rotate(0deg); }
        to { transform:translate(-50%,-50%) rotate(360deg); }
      }
      @keyframes toastPackFloat {
        0%, 100% { transform:translateY(0) rotate(-1.5deg); }
        50% { transform:translateY(-11px) rotate(1.5deg); }
      }
      @keyframes toastPackPop {
        0% { transform:scale(0.94); }
        34% { transform:scale(0.78); }
        72% { transform:scale(1.14); }
        100% { transform:scale(1); }
      }
      .toast-pack-open-button {
        display:block; position:relative; z-index:2; flex:0 0 auto;
        width:min(48vh,310px); height:min(48vh,310px);
        padding:0; border:0; background:transparent; cursor:pointer;
        transition:transform 160ms cubic-bezier(.2,.75,.25,1), filter 420ms ease;
        -webkit-tap-highlight-color:transparent;
      }
      .toast-pack-open-button:hover { transform:scale(.94); }
      .toast-pack-open-button:active { transform:scale(.84); transition-duration:70ms; }
      .toast-pack-open-button.is-popping { animation:toastPackPop 440ms cubic-bezier(.2,.75,.25,1) both; }
      .toast-pack-open-art {
        display:block; width:100%; height:100%; object-fit:contain;
        animation:toastPackFloat 2.8s ease-in-out infinite;
        transform-origin:center center; user-select:none; pointer-events:none;
      }
      @media (prefers-reduced-motion:reduce) {
        .toast-pack-open-button, .toast-pack-open-button.is-popping { animation:none !important; transition:none !important; }
        .toast-pack-open-art { animation:none !important; }
      }
    `;
    this.packOpeningOverlay.appendChild(packMotionStyle);

    this.packOpenButton = document.createElement('button');
    this.packOpenButton.type = 'button';
    this.packOpenButton.className = 'toast-pack-open-button';
    this.packOpenButton.setAttribute('aria-label', 'Toast pack. Tap anywhere to open.');
    this.packOpenButton.style.filter = 'drop-shadow(0 12px 22px rgba(0,0,0,0.42))';
    const art = document.createElement('img');
    art.className = 'toast-pack-open-art';
    art.src = 'assets/ui/toastpack.png';
    art.alt = 'Sealed toast pack';
    art.draggable = false;
    this.packOpenButton.appendChild(art);
    this.packOpeningOverlay.appendChild(this.packOpenButton);
    this.packOpeningOverlay.addEventListener('click', (event) => {
      if (this.packRewardPanel?.style.display !== 'none' || this.packOpenButton.disabled) return;
      const clickedButton = event.target.closest?.('button');
      if (clickedButton && clickedButton !== this.packOpenButton) return;
      this.packOpenButton.classList.remove('is-popping');
      void this.packOpenButton.offsetWidth;
      this.packOpenButton.classList.add('is-popping');
      window.clearTimeout(this.packPopResetTimer);
      this.packPopResetTimer = window.setTimeout(() => {
        this.packOpenButton.classList.remove('is-popping');
      }, 460);
      this._advanceToastPackOpening();
    });

    this.packRewardPanel = document.createElement('div');
    this.packRewardPanel.style.cssText = 'display:none; position:relative; z-index:2; width:min(420px,92vw); box-sizing:border-box; margin:5px 0 10px; padding:18px 20px; border:2px solid rgba(255,225,165,0.28); border-radius:18px; background:rgba(25,20,19,0.78); box-shadow:0 12px 34px rgba(0,0,0,0.35);';
    this.packRewardPanel.setAttribute('aria-live', 'polite');
    this.packOpeningOverlay.appendChild(this.packRewardPanel);

    this.packRewardButtons = document.createElement('div');
    this.packRewardButtons.style.cssText = 'display:none; position:relative; z-index:2; width:min(420px,92vw); grid-template-columns:1fr 1fr; gap:10px; margin-top:8px;';
    this.packOpeningOverlay.appendChild(this.packRewardButtons);
    const viewCollection = this._actionButton('View Collection');
    viewCollection.onclick = () => this.onCollectionOpen?.();
    this.packRewardButtons.appendChild(viewCollection);
    const backToShop = this._actionButton('Back to Shop');
    backToShop.style.background = '#5c3a21';
    backToShop.onclick = () => this.onToastPackBack?.();
    this.packRewardButtons.appendChild(backToShop);
  }

  _setPackRarityAnimation(rarity) {
    const nextVideo = this.packRarityVideos?.get(rarity?.id);
    if (!nextVideo) return;

    nextVideo.preload = 'auto';
    if (nextVideo.networkState === 0) nextVideo.load();

    if (this.packRarityVideo === nextVideo) {
      const playback = nextVideo.play();
      if (playback?.catch) playback.catch(() => {});
      return;
    }

    const previousVideo = this.packRarityVideo;
    const playhead = previousVideo && Number.isFinite(previousVideo.currentTime)
      ? previousVideo.currentTime
      : this.packRarityTime;
    if (previousVideo) previousVideo.pause();
    this.packRarityTime = playhead;
    this.packRarityVideo = nextVideo;
    const switchId = ++this.packRaritySwitchId;

    const seekAndPlay = () => {
      if (switchId !== this.packRaritySwitchId || this.packRarityVideo !== nextVideo) return;
      const duration = nextVideo.duration;
      const targetTime = Number.isFinite(duration) && duration > 0
        ? Math.min(playhead, Math.max(0, duration - 0.001))
        : playhead;
      nextVideo.currentTime = targetTime;

      const revealAndPlay = () => {
        if (switchId !== this.packRaritySwitchId || this.packRarityVideo !== nextVideo) return;
        nextVideo.style.opacity = '0.72';
        if (previousVideo && previousVideo !== nextVideo) previousVideo.style.opacity = '0';
        this.packRarityTime = nextVideo.currentTime;
        const playback = nextVideo.play();
        if (playback?.catch) playback.catch(() => {});
      };

      if (!nextVideo.seeking && Math.abs(nextVideo.currentTime - targetTime) < 0.01) {
        if (nextVideo.readyState >= 2) {
          revealAndPlay();
        } else {
          nextVideo.addEventListener('loadeddata', revealAndPlay, { once: true });
        }
      } else {
        nextVideo.addEventListener('seeked', revealAndPlay, { once: true });
      }
    };

    if (nextVideo.readyState >= 1) {
      seekAndPlay();
    } else {
      nextVideo.addEventListener('loadedmetadata', seekAndPlay, { once: true });
    }
  }

  _pausePackRarityAnimation() {
    for (const video of this.packRarityVideos?.values() || []) video.pause();
    if (this.packRarityVideo && Number.isFinite(this.packRarityVideo.currentTime)) {
      this.packRarityTime = this.packRarityVideo.currentTime;
    }
  }

  showPackOpening(progress = {}) {
    this._hideScreensExcept('pack');
    this._setHudVisible(false);
    this.hideTutorialNotes();
    window.clearTimeout(this.packRevealTimer);
    window.clearTimeout(this.packPopResetTimer);
    this.packRarityData = [
      { id: 'common', color: '#b7b7b7', background: '#292722' },
      { id: 'uncommon', color: '#48d06b', background: '#163526' },
      { id: 'rare', color: '#4da9ff', background: '#152d49' },
      { id: 'epic', color: '#c16bff', background: '#301a43' },
      { id: 'legendary', color: '#ffd34f', background: '#453317' },
    ];
    const target = this.packRarityData.findIndex((rarity) => rarity.id === progress.targetRarity);
    const current = this.packRarityData.findIndex((rarity) => rarity.id === progress.currentRarity);
    this.packTargetIndex = Math.max(0, target);
    this.packCurrentIndex = Math.max(0, Math.min(this.packTargetIndex, current));
    this.packSameCount = Math.max(0, Math.min(2, Number(progress.sameCount) || 0));
    // Every rarity upgrade represents the full three-tap growth beat, even if
    // the upgrade lands on an earlier tap; same-rarity taps add one beat each.
    this.packGrowthUnits = this.packCurrentIndex * 3 + this.packSameCount;
    this.packRewardPanel.style.display = 'none';
    this.packRewardButtons.style.display = 'none';
    this.packOpenButton.style.display = 'block';
    this.packOpenButton.disabled = false;
    this.packOpenButton.classList.remove('is-popping');
    this.packOpeningOverlay.style.display = 'flex';
    this._renderPackOpeningProgress();
  }

  _renderPackOpeningProgress() {
    const rarity = this.packRarityData[this.packCurrentIndex];
    this._setPackRarityAnimation(rarity);
    const color = rarity.color;
    const viewportWidth = this.packOpeningOverlay.clientWidth || window.innerWidth;
    const viewportHeight = this.packOpeningOverlay.clientHeight || window.innerHeight;
    const baseSize = Math.min(viewportHeight * 0.48, viewportWidth * 0.66, 310);
    const maxSize = Math.min(viewportHeight * 0.78, viewportWidth * 0.94, 520);
    const growthScale = 1 + Math.min(15, this.packGrowthUnits || 0) * 0.035;
    const packSize = Math.min(baseSize * growthScale, maxSize);
    this.packOpenButton.style.width = `${packSize}px`;
    this.packOpenButton.style.height = `${packSize}px`;
    const starSize = Math.round(packSize * 9);
    this.packOpeningStar.style.width = `${starSize}px`;
    this.packOpeningStar.style.height = `${starSize}px`;
    this.packOpeningOverlay.style.backgroundColor = rarity.background;
    this.packRarityAtmosphere.style.background = `radial-gradient(circle, ${color}70 0%, ${color}35 34%, ${color}00 72%)`;
    this.packRarityAtmosphere.style.opacity = String(0.38 + this.packCurrentIndex * 0.075);
    this.packRarityAtmosphere.style.filter = `blur(${8 + this.packCurrentIndex * 2}px)`;
    this.packOpeningStar.style.opacity = String(0.015 + this.packCurrentIndex * 0.09);
    this.packOpenButton.style.filter = `drop-shadow(0 0 ${12 + this.packCurrentIndex * 3}px ${color}bb) drop-shadow(0 0 ${28 + this.packCurrentIndex * 6}px ${color}77) drop-shadow(0 12px 18px rgba(0,0,0,0.3))`;
  }

  _advanceToastPackOpening() {
    if (!this.packRarityData || this.packRewardPanel.style.display !== 'none' || this.packOpenButton.disabled) return;
    // Give every pack one anticipation tap before its first rarity jump. The
    // tap still grows the pack, and saving it as same-rarity progress keeps
    // the warm-up intact when an opening is resumed later.
    const isFirstAnticipationTap = this.packCurrentIndex === 0 && this.packSameCount === 0;
    if (this.packCurrentIndex < this.packTargetIndex && !isFirstAnticipationTap) {
      const tapInUpgradeBeat = this.packSameCount + 1;
      // The result is already decided (game.js _buyToastPack); this only
      // paces the climb to it. An early upgrade can still surprise the
      // player, but most land on the beat's third tap for more suspense
      // (20% / 30% / 50% on taps 1 / 2 / 3; tap 2's 0.375 is 30% of the 80%
      // of beats still going after tap 1).
      const earlyUpgradeChance = tapInUpgradeBeat === 1 ? 0.2 : 0.375;
      const shouldUpgrade = tapInUpgradeBeat >= 3 || Math.random() < earlyUpgradeChance;
      if (shouldUpgrade) {
        this.packCurrentIndex++;
        this.packSameCount = 0;
      } else {
        this.packSameCount = tapInUpgradeBeat;
      }
    } else {
      this.packSameCount++;
    }
    this.packGrowthUnits = this.packCurrentIndex * 3 + this.packSameCount;
    this.onToastPackSound?.(this.packGrowthUnits);
    const progress = {
      targetRarity: this.packRarityData[this.packTargetIndex].id,
      currentRarity: this.packRarityData[this.packCurrentIndex].id,
      sameCount: this.packSameCount,
    };
    this.onToastPackProgress?.(progress);
    this._renderPackOpeningProgress();
    if (this.packSameCount >= 3) {
      this.packOpenButton.disabled = true;
      window.clearTimeout(this.packRevealTimer);
      this.packRevealTimer = window.setTimeout(() => {
        this.packOpenButton.disabled = false;
        this.onToastPackReveal?.(progress.currentRarity);
      }, 460);
    }
  }

  showPackReward(reward) {
    window.clearTimeout(this.packRevealTimer);
    this.packOpenButton.disabled = false;
    this.packOpenButton.style.display = 'none';
    this.packRewardPanel.replaceChildren();
    const rarityData = this.packRarityData?.find((entry) => entry.id === reward.rarity);
    if (reward.kind === 'skin' && reward.item) {
      const item = reward.item;
      const visual = item.category === 'trail' ? this._trailPreview(item, 1.6) : this._toastPreview(item, 150);
      visual.style.margin = '0 auto 8px';
      visual.style.filter = item.category === 'trail'
        ? `drop-shadow(0 0 16px ${rarityData?.color || '#fff'}aa)`
        : `drop-shadow(0 0 14px ${rarityData?.color || '#fff'}aa) drop-shadow(0 6px 8px rgba(0,0,0,0.35))`;
      this.packRewardPanel.appendChild(visual);
      const name = document.createElement('div');
      name.textContent = item.name;
      name.style.cssText = 'font-size:22px; color:#fff6e5; font-weight:bold;';
      this.packRewardPanel.appendChild(name);
      const detail = document.createElement('div');
      detail.textContent = 'New cosmetic added to your collection';
      detail.style.cssText = 'font-size:15px; color:#e8d1b3; margin-top:4px;';
      this.packRewardPanel.appendChild(detail);
    } else {
      const icon = document.createElement('img');
      icon.src = 'assets/ui/crumbcount.png';
      icon.alt = '';
      icon.style.cssText = `display:block; width:104px; height:58px; object-fit:contain; margin:0 auto 5px; filter:drop-shadow(0 0 14px ${rarityData?.color || '#fff'}aa);`;
      this.packRewardPanel.appendChild(icon);
      const amount = document.createElement('div');
      amount.textContent = `+${this._formatCurrency(reward.amount)} Crumbs`;
      amount.style.cssText = 'font-size:26px; font-weight:bold; color:#fff6e5;';
      this.packRewardPanel.appendChild(amount);
      const duplicate = document.createElement('div');
      duplicate.textContent = 'You own every skin of this rarity, so it was turned into crumbs.';
      duplicate.style.cssText = 'font-size:14px; color:#e8d1b3; margin-top:4px;';
      this.packRewardPanel.appendChild(duplicate);
    }
    this.packRewardPanel.style.display = 'block';
    this.packRewardButtons.style.display = 'grid';
  }

  _buildCollection() {
    this.collectionOverlay = document.createElement('div');
    this.collectionOverlay.style.cssText = 'position:absolute; inset:0; z-index:140; display:none; align-items:center; justify-content:center; padding:12px; box-sizing:border-box; background:rgba(20,12,8,0.82); pointer-events:auto;';
    this.uiWrap.appendChild(this.collectionOverlay);

    this.collectionPanel = document.createElement('div');
    this.collectionPanel.style.cssText = 'box-sizing:border-box; width:min(980px, calc(100vw - 20px)); height:min(720px, calc(100vh - 20px)); padding:24px; display:flex; flex-direction:column; gap:12px; overflow:hidden; color:#332014; border:3px solid #d69b57; border-radius:22px; background:linear-gradient(145deg,#fff5df,#f1d5a8); box-shadow:0 18px 50px rgba(0,0,0,0.48);';
    this.collectionOverlay.appendChild(this.collectionPanel);

    const header = document.createElement('div');
    header.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:12px;';
    this.collectionPanel.appendChild(header);
    const title = document.createElement('div');
    title.textContent = 'Your Collection';
    title.style.cssText = 'font-size:clamp(26px,4vw,38px); font-weight:bold; color:#4b2d1a; text-shadow:1px 1px 0 #fff;';
    header.appendChild(title);
    this.collectionBackBtn = this._actionButton('← Back to Shop');
    this.collectionBackBtn.style.cssText += ' flex:0 0 auto;';
    this.collectionBackBtn.onclick = () => this.onCollectionBack?.();
    header.appendChild(this.collectionBackBtn);

    this.collectionNoticeLabel = document.createElement('div');
    this.collectionNoticeLabel.style.cssText = 'min-height:20px; color:#a36020; font-weight:bold; text-align:center;';
    this.collectionPanel.appendChild(this.collectionNoticeLabel);

    const tabs = document.createElement('div');
    tabs.style.cssText = 'display:flex; justify-content:center; gap:10px; flex-wrap:wrap;';
    this.collectionPanel.appendChild(tabs);
    this.collectionToastTab = this._actionButton('Toast Skins');
    this.collectionToastTab.onclick = () => { this.collectionTab = 'toast'; this.collectionNotice = ''; this._renderCollectionItems(); this.collectionGrid.scrollTop = 0; };
    tabs.appendChild(this.collectionToastTab);
    this.collectionTrailTab = this._actionButton('Trail Skins');
    this.collectionTrailTab.onclick = () => { this.collectionTab = 'trail'; this.collectionNotice = ''; this._renderCollectionItems(); this.collectionGrid.scrollTop = 0; };
    tabs.appendChild(this.collectionTrailTab);
    this.collectionCursorTab = this._actionButton('Cursors');
    this.collectionCursorTab.onclick = () => { this.collectionTab = 'cursor'; this.collectionNotice = ''; this._renderCollectionItems(); this.collectionGrid.scrollTop = 0; };
    tabs.appendChild(this.collectionCursorTab);

    // Code field: creator skins, holiday skins and other giveaways (redeem-codes.js).
    const redeemRow = document.createElement('form');
    redeemRow.style.cssText = 'display:flex; justify-content:center; align-items:center; gap:10px; flex-wrap:wrap;';
    this.collectionCodeInput = document.createElement('input');
    this.collectionCodeInput.type = 'text';
    this.collectionCodeInput.maxLength = 40;
    this.collectionCodeInput.placeholder = 'Enter code';
    this.collectionCodeInput.autocomplete = 'off';
    this.collectionCodeInput.spellcheck = false;
    this.collectionCodeInput.style.cssText = 'box-sizing:border-box; width:min(280px, 60vw); min-height:44px; padding:8px 10px; border:2px solid #c8843c; border-radius:10px; background:#fff8e8; color:#332014; font-family:\'Lonos\',system-ui,sans-serif; font-size:18px; text-transform:uppercase; letter-spacing:2px; text-align:center;';
    this.collectionRedeemBtn = this._actionButton('Redeem');
    this.collectionRedeemBtn.type = 'submit';
    redeemRow.append(this.collectionCodeInput, this.collectionRedeemBtn);
    redeemRow.onsubmit = async (event) => {
      event.preventDefault();
      const code = this.collectionCodeInput.value.trim();
      if (!code || !this.onRedeemCode || this.collectionRedeemBtn.disabled) return;
      this.collectionRedeemBtn.disabled = true;
      let message;
      try {
        message = await this.onRedeemCode(code);
        this.collectionCodeInput.value = '';
      } catch (error) {
        message = error?.message || 'Could not redeem the code.';
      }
      this.collectionRedeemBtn.disabled = false;
      this.collectionNotice = message;
      this._renderCollectionItems();
    };
    this.collectionPanel.appendChild(redeemRow);

    this.collectionGrid = document.createElement('div');
    this.collectionGrid.style.cssText = 'flex:1; min-height:0; overflow:auto; display:grid; align-content:start; grid-template-columns:repeat(auto-fill,minmax(min(170px, 42vw),1fr)); gap:12px; padding:4px 4px 12px;';
    this.collectionPanel.appendChild(this.collectionGrid);
  }

  showCollection(owned = {}, selectedSkin = this.selectedSkin, selectedTrail = this.selectedTrail, tab = this.collectionTab, notice = '') {
    this._hideScreensExcept('collection');
    this._setHudVisible(false);
    this.hideTutorialNotes();
    this.collectionOwned = owned;
    this.selectedSkin = selectedSkin;
    this.selectedTrail = selectedTrail;
    this.collectionTab = tab === 'trail' || tab === 'cursor' ? tab : 'toast';
    this.collectionNotice = notice;
    // A cursor lost while the collection was closed: show it on the Cursors tab.
    if (!notice && this.pendingCursorNotice) {
      this.collectionTab = 'cursor';
      this.collectionNotice = this.pendingCursorNotice;
    }
    this.pendingCursorNotice = '';
    this.collectionOverlay.style.display = 'flex';
    this._renderCollectionItems();
    // The podium can change any time someone posts a faster run: check again,
    // then redraw if the collection is still open.
    void refreshPodium().then(() => {
      if (this.collectionOverlay.style.display !== 'none') this._renderCollectionItems();
    });
    this.onCollectionSync?.();
  }

  // Redraws the collection if it is open (skins granted while it was showing).
  refreshCollectionView() {
    if (this.collectionOverlay?.style.display !== 'none') this._renderCollectionItems();
  }

  // Someone beat the player's time and the equipped cursor dropped a tier.
  noteCursorDowngrade(lost, now) {
    const text = `Someone beat your time: ${lost.name} lost, now using ${now.name}.`;
    if (this.collectionOverlay && this.collectionOverlay.style.display !== 'none') {
      this.collectionNotice = text;
      this._renderCollectionItems();
    } else {
      this.pendingCursorNotice = text;
    }
  }

  _renderCollectionItems() {
    const tab = this.collectionTab;
    const isTrailTab = tab === 'trail';
    this.collectionGrid.replaceChildren();
    this.collectionToastTab.style.filter = tab === 'toast' ? 'none' : 'saturate(0.62)';
    this.collectionTrailTab.style.filter = tab === 'trail' ? 'none' : 'saturate(0.62)';
    this.collectionCursorTab.style.filter = tab === 'cursor' ? 'none' : 'saturate(0.62)';
    this.collectionNoticeLabel.textContent = this.collectionNotice;
    if (tab === 'cursor') {
      this._renderCursorCards();
      return;
    }
    const items = this.shopCatalog.filter((item) => isTrailTab
      ? item.category === 'trail'
      : Boolean(item.imageKey));

    const rarities = [
      { id: 'common', name: 'Common', color: '#a7a7a7' },
      { id: 'uncommon', name: 'Uncommon', color: '#48bd68' },
      { id: 'rare', name: 'Rare', color: '#4da9ff' },
      { id: 'epic', name: 'Epic', color: '#b15cff' },
      { id: 'legendary', name: 'Legendary', color: '#ffc533' },
    ];
    for (const rarity of rarities) {
      const group = items.filter((item) => (item.rarity || 'common') === rarity.id);
      if (!group.length) continue;
      const ownedCount = group.filter((item) => item.id === 'classicToast' || item.defaultTrail || this.collectionOwned?.[item.id]).length;
      const heading = document.createElement('div');
      heading.style.cssText = `grid-column:1 / -1; display:flex; align-items:center; gap:10px; margin-top:${this.collectionGrid.childElementCount ? 10 : 0}px;`;
      const badge = document.createElement('span');
      badge.textContent = rarity.name;
      badge.style.cssText = `padding:4px 14px; border-radius:999px; background:${rarity.color}; color:#2b1a0f; font-size:17px; font-weight:bold; box-shadow:0 2px 0 rgba(60,35,20,0.25);`;
      heading.appendChild(badge);
      const line = document.createElement('span');
      line.style.cssText = `flex:1; height:3px; border-radius:2px; background:${rarity.color}; opacity:0.55;`;
      heading.appendChild(line);
      const count = document.createElement('span');
      count.textContent = `${ownedCount} / ${group.length}`;
      count.style.cssText = 'font-size:14px; font-weight:bold; color:#8e5b34;';
      heading.appendChild(count);
      this.collectionGrid.appendChild(heading);
      for (const item of group) this._renderCollectionCard(item, rarity.color);
    }
  }

  // First frame of a toast skin sprite sheet (16 square frames in a row),
  // cropped to the toast itself: the slice sits in the bottom ~45% of each
  // frame (taller toppings like the strawberry flower reach 0.46), the rest
  // is headroom for the flip animation.
  _toastPreview(item, width) {
    const el = document.createElement('div');
    const height = Math.round(width * 0.55);
    const offsetY = width - height;
    el.style.cssText = `width:${width}px; height:${height}px; background-image:url('${item.preview || `assets/player/${item.imageKey}.png`}'); background-size:${width * 16}px ${width}px; background-position:0 -${offsetY}px; background-repeat:no-repeat;`;
    if (item.skinFilter) el.style.filter = item.skinFilter;
    return el;
  }

  // Trail preview as it looks in a level: the custom sprite on its own, or
  // three crumb squares in the trail's main colors.
  _trailPreview(item, scale = 1) {
    const el = document.createElement('div');
    el.style.cssText = `width:${Math.round(96 * scale)}px; height:${Math.round(48 * scale)}px; display:flex; align-items:center; justify-content:center; gap:${Math.round(9 * scale)}px;`;
    if (item.preview) {
      const size = Math.round(44 * scale);
      el.style.backgroundImage = `url('${item.preview}')`;
      el.style.backgroundRepeat = 'no-repeat';
      el.style.backgroundPosition = 'center';
      el.style.backgroundSize = `${size}px ${size}px`;
      el.style.imageRendering = 'pixelated';
      return el;
    }
    const colors = item.trailColors?.length ? item.trailColors : ['#f5d69d', '#c8843c'];
    const sizes = [12, 16, 20];
    const angles = [-14, 8, -6];
    for (let i = 0; i < 3; i++) {
      const color = colors.length >= 3 ? colors[Math.floor((i * colors.length) / 3)] : colors[i % colors.length];
      const square = document.createElement('span');
      const size = Math.round(sizes[i] * scale);
      square.style.cssText = `display:block; width:${size}px; height:${size}px; background:${color}; transform:rotate(${angles[i]}deg); box-shadow:0 2px 0 rgba(60,35,20,0.28);`;
      el.appendChild(square);
    }
    return el;
  }

  _renderCollectionCard(item, rarityColor) {
    const isTrail = item.category === 'trail';
    const owned = item.id === 'classicToast' || item.defaultTrail || Boolean(this.collectionOwned?.[item.id]);
    const equipped = isTrail ? this.selectedTrail === item.id : this.selectedSkin === item.id;
    const card = document.createElement('article');
    card.style.cssText = `box-sizing:border-box; display:flex; flex-direction:column; align-items:center; padding:12px 12px 14px; text-align:center; border:2px solid rgba(142,91,52,0.3); border-top:5px solid ${rarityColor}; border-radius:14px; background:${owned ? 'rgba(255,255,255,0.72)' : 'rgba(84,65,49,0.12)'}; opacity:${owned ? '1' : '0.62'};`;

    const preview = isTrail ? this._trailPreview(item, 1) : this._toastPreview(item, 96);
    preview.style.flex = '0 0 auto';
    preview.style.marginBottom = '8px';
    if (!owned) preview.style.filter = item.secret ? 'brightness(0)' : 'grayscale(1)';
    card.appendChild(preview);

    const name = document.createElement('div');
    name.textContent = item.secret && !owned ? '???' : item.name;
    name.style.cssText = 'flex:0 0 auto; min-height:2.2em; display:flex; align-items:center; justify-content:center; font-size:17px; line-height:1.1; font-weight:bold; color:#4b2d1a;';
    card.appendChild(name);
    const status = document.createElement('div');
    status.textContent = owned ? 'Owned' : item.secret ? 'Secret' : 'Not yet unlocked';
    status.style.cssText = 'margin:5px 0 9px; font-size:13px; color:#8e5b34; font-weight:bold;';
    card.appendChild(status);

    const button = this._actionButton(equipped ? 'Equipped' : owned ? 'Equip' : 'Locked');
    button.style.cssText += ' width:100%; margin-top:auto;';
    button.disabled = !owned || equipped;
    if (!button.disabled) button.onclick = () => this.onCollectionEquip?.(item.id);
    else button.style.opacity = equipped ? '0.72' : '0.55';
    card.appendChild(button);
    this.collectionGrid.appendChild(card);
  }

  // Podium cursors (podium-cursors.js): held while the player has a 1st /
  // 2nd / 3rd best time on a story level (diamond: #1 on DIAMOND_GOLDS of
  // them; community: #1 on a community level), lost when someone beats it.
  _renderCursorCards() {
    const podium = getPodium();
    const active = getActiveCursor(podium);
    const summary = document.createElement('div');
    summary.style.cssText = 'grid-column:1 / -1; text-align:center; font-size:15px; font-weight:bold; color:#8e5b34; line-height:1.35;';
    summary.textContent = canUseOnline()
      ? `Podium places held: ${podium.gold} gold · ${podium.silver} silver · ${podium.bronze} bronze · ${podium.community} community`
      : 'Start the game through Steam to earn podium cursors.';
    const rule = document.createElement('div');
    rule.style.cssText = 'font-weight:normal; font-size:13px;';
    rule.textContent = 'Hold a top-3 time on any story level. Lose the place and the cursor goes with it.';
    summary.appendChild(rule);
    this.collectionGrid.appendChild(summary);

    const lockedText = {
      bronze: 'Hold a #3 time or better',
      silver: 'Hold a #2 time or better',
      gold: 'Hold a #1 time on any level',
      diamond: `Hold the #1 time on ${DIAMOND_GOLDS} story levels`,
      community: 'Hold the #1 time on a community level',
    };
    for (const cursor of CURSORS) {
      const unlocked = isCursorUnlocked(cursor, podium);
      const equipped = active.id === cursor.id;
      const card = document.createElement('article');
      card.style.cssText = `box-sizing:border-box; display:flex; flex-direction:column; align-items:center; padding:12px 12px 14px; text-align:center; border:2px solid rgba(142,91,52,0.3); border-top:5px solid ${cursor.color}; border-radius:14px; background:${unlocked ? 'rgba(255,255,255,0.72)' : 'rgba(84,65,49,0.12)'}; opacity:${unlocked ? '1' : '0.62'};`;

      const preview = document.createElement('img');
      preview.src = cursor.src;
      preview.alt = '';
      preview.draggable = false;
      preview.style.cssText = `width:64px; height:64px; margin:0 0 8px; image-rendering:pixelated; ${unlocked ? '' : 'filter:grayscale(1);'}`;
      card.appendChild(preview);

      const name = document.createElement('div');
      name.textContent = cursor.name;
      name.style.cssText = 'min-height:2.2em; display:flex; align-items:center; justify-content:center; font-size:17px; line-height:1.1; font-weight:bold; color:#4b2d1a;';
      card.appendChild(name);
      const status = document.createElement('div');
      status.textContent = cursor.id === 'classic' ? 'Always yours' : unlocked ? 'Held' : lockedText[cursor.id];
      status.style.cssText = 'margin:5px 0 9px; font-size:13px; color:#8e5b34; font-weight:bold;';
      card.appendChild(status);

      const button = this._actionButton(equipped ? 'Equipped' : unlocked ? 'Equip' : 'Locked');
      button.style.cssText += ' width:100%; margin-top:auto;';
      button.disabled = !unlocked || equipped;
      if (!button.disabled) {
        button.onclick = () => {
          if (!selectCursor(cursor.id)) return;
          this.collectionNotice = `${cursor.name} equipped!`;
          this._renderCollectionItems();
        };
      } else button.style.opacity = equipped ? '0.72' : '0.55';
      card.appendChild(button);
      this.collectionGrid.appendChild(card);
    }
  }

  hideCollection() {
    if (this.collectionOverlay) this.collectionOverlay.style.display = 'none';
  }

  _buildLevelMenu() {
    this.levelMenuWrap = document.createElement('div');
    this.levelMenuWrap.style.cssText = `
      position:absolute; inset:0; display:none; justify-content:center;
      align-items:center; pointer-events:auto; z-index:90; background:rgba(0,0,0,0.52);
    `;
    this.uiWrap.appendChild(this.levelMenuWrap);

    const style = document.createElement('style');
    // Every scrollbar in the game uses the level screen's look. The thumb's
    // border is transparent (clipped) so it sits on any panel color.
    style.textContent = `
      ::-webkit-scrollbar { width:12px; height:12px; }
      ::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background:transparent; }
      ::-webkit-scrollbar-thumb { background-color:#c8843c; background-clip:padding-box; border-radius:10px; border:3px solid transparent; }
      ::-webkit-scrollbar-thumb:hover { background-color:#b06f2c; }
      ::-webkit-scrollbar-button { display:none; }
      .custom-scroll::-webkit-scrollbar { width:12px; }
      .custom-scroll::-webkit-scrollbar-track { background:transparent; }
      .custom-scroll::-webkit-scrollbar-thumb { background-color:#c8843c; border-radius:10px; border:3px solid #fdf9f0; }
    `;
    document.head.appendChild(style);

    this.levelMenu = document.createElement('div');
    this.levelMenu.style.cssText = `
      position:relative; width:min(760px, calc(100vw - 24px));
      height:min(560px, calc(100vh - 24px)); box-sizing:border-box;
      padding:38px 40px 30px; overflow:hidden; background:transparent;
      display:flex; flex-direction:column; filter:drop-shadow(0 16px 32px rgba(0,0,0,0.5));
    `;
    this.levelMenuWrap.appendChild(this.levelMenu);
    this._addNineSliceFrame(this.levelMenu, 47);

    this.levelMenuScroll = document.createElement('div');
    this.levelMenuScroll.className = 'custom-scroll';
    this.levelMenuScroll.style.cssText = `
      flex:1; width:100%; overflow-y:auto; overflow-x:hidden;
      display:flex; flex-direction:column; align-items:center; padding:10px 0 20px;
    `;
    this.levelMenu.appendChild(this.levelMenuScroll);
    const title = document.createElement('div');
    title.textContent = 'Select Level';
    title.style.cssText = 'font-size:42px; font-weight:900; color:#332014; text-shadow:2px 2px 0 #fff; margin-bottom:30px; letter-spacing:1px; flex-shrink:0;';
    this.levelMenuScroll.appendChild(title);
    this.gridWrap = document.createElement('div');
    this.gridWrap.style.cssText = 'display:grid; grid-template-columns:repeat(5, minmax(64px, 116px)); gap:max(1vw, 10px); width:100%; justify-content:center; margin:0 auto; flex-shrink:0; padding-bottom:20px;';
    this.levelMenuScroll.appendChild(this.gridWrap);

    this.levelMenuClose = this._actionButton('Back');
    this.levelMenuClose.style.cssText += ' display:block; width:150px; margin:8px auto 0; flex-shrink:0;';
    this.levelMenuClose.onclick = () => this.onLevelSelectBack();
    this.levelMenu.appendChild(this.levelMenuClose);
    this.levelMenuWrap.addEventListener('click', (event) => {
      if (event.target === this.levelMenuWrap) this.onLevelSelectBack();
    });
  }

  _buildSettings(musicVolume, sfxVolume, settings) {
    this.settingsOverlay = document.createElement('div');
    this.settingsOverlay.style.cssText = `
      position:absolute; inset:0; display:none; align-items:center; justify-content:center;
      pointer-events:auto; z-index:80; background:rgba(0,0,0,0.52);
    `;
    this.uiWrap.appendChild(this.settingsOverlay);
    this.settingsPanel = document.createElement('div');
    this.settingsPanel.style.cssText = `
      position:relative; box-sizing:border-box; width:min(460px, calc(100vw - 28px));
      min-height:520px; max-height:calc(100vh - 28px); overflow:auto;
      padding:42px 42px 34px; color:#332014; display:flex; flex-direction:column;
      filter:drop-shadow(0 14px 28px rgba(0,0,0,0.45));
    `;
    this.settingsOverlay.appendChild(this.settingsPanel);
    this._addNineSliceFrame(this.settingsPanel, 42);

    const title = document.createElement('div');
    title.textContent = 'Settings';
    title.style.cssText = 'font-size:36px; font-weight:900; text-align:center; margin-bottom:18px; color:#332014; text-shadow:2px 2px 0 #fff;';
    this.settingsPanel.appendChild(title);

    // Section tabs. Each section is a page; only the chosen one is shown.
    const tabRow = document.createElement('div');
    tabRow.style.cssText = 'display:grid; grid-template-columns:repeat(4, 1fr); gap:6px; margin-bottom:20px;';
    this.settingsPanel.appendChild(tabRow);
    const pageHost = document.createElement('div');
    pageHost.style.cssText = 'flex:1; margin-bottom:18px;';
    this.settingsPanel.appendChild(pageHost);
    this.settingsTabs = {};
    this.settingsPages = {};
    for (const [id, label] of [['general', 'General'], ['graphics', 'Graphics'], ['audio', 'Audio'], ['gameplay', 'Gameplay']]) {
      const tab = this._actionButton(label);
      tab.style.cssText += ' min-height:38px; padding:6px 2px; font-size:14px;';
      tab.onclick = () => this.showSettingsTab(id);
      tabRow.appendChild(tab);
      const page = document.createElement('div');
      page.style.cssText = 'display:none; flex-direction:column; gap:14px;';
      pageHost.appendChild(page);
      this.settingsTabs[id] = tab;
      this.settingsPages[id] = page;
    }
    const { general, graphics, audio, gameplay } = this.settingsPages;
    const fullRow = (button) => { button.style.width = '100%'; return button; };

    // General
    const restart = fullRow(this._actionButton('Restart'));
    restart.onclick = () => this.onRestart();
    general.appendChild(restart);
    const menu = fullRow(this._actionButton('Level select'));
    menu.onclick = () => this.onLevelSelect();
    general.appendChild(menu);
    const language = fullRow(this._actionButton('🌐 Language'));
    language.onclick = () => showLanguagePicker();
    general.appendChild(language);
    // The developer level editor never ships: only `npm run dev` / localhost.
    if (IS_DEV) {
      const levelEditor = fullRow(this._actionButton('Level Editor (Dev)'));
      levelEditor.style.background = '#537b68';
      levelEditor.onclick = () => this.onLevelEditor();
      general.appendChild(levelEditor);
    }

    // Graphics
    this.fullscreenBtn = fullRow(this._actionButton('⛶ Fullscreen'));
    this.fullscreenBtn.onclick = () => this.onFullscreenToggle?.();
    graphics.appendChild(this.fullscreenBtn);
    const cycle = (list, index, step) => list[(index + step + list.length) % list.length];
    this.qualityCycler = this._settingsCycler(graphics, 'Graphics quality', (step) => {
      const index = QUALITIES.indexOf(this.graphicsSettings.quality);
      this.onSettingsChange?.({ quality: cycle(QUALITIES, index, step) });
    });
    this.qualityHint = this._settingsHint(graphics, '');
    this.fpsCycler = this._settingsCycler(graphics, 'FPS limit', (step) => {
      const index = FPS_LIMITS.indexOf(this.graphicsSettings.fpsLimit);
      this.onSettingsChange?.({ fpsLimit: cycle(FPS_LIMITS, index, step) });
    });
    this.resolutionCycler = this._settingsCycler(graphics, 'Resolution', (step) => {
      const current = resolutionId(this.graphicsSettings.resolution);
      const index = RESOLUTIONS.findIndex((entry) => resolutionId(entry) === current);
      this.onSettingsChange?.({ resolution: cycle(RESOLUTIONS, index, step) });
    });
    this.stretchToggle = this._settingsCheckbox(graphics, 'Stretch to screen', (checked) => {
      this.onSettingsChange?.({ stretch: checked });
    });
    this.stretchHint = this._settingsHint(graphics, '');

    // Audio
    [this.musicSlider, this.musicVolumeLabel] = this._settingsSlider(audio, 'Music volume', musicVolume,
      (value) => this.onMusicVolumeChange(value));
    [this.sfxSlider, this.sfxVolumeLabel] = this._settingsSlider(audio, 'Sound effects', sfxVolume,
      (value) => this.onSfxVolumeChange?.(value));
    this.settingsMuteBtn = fullRow(this._actionButton('🔊 Sound on'));
    this.settingsMuteBtn.onclick = () => this.onMute();
    audio.appendChild(this.settingsMuteBtn);

    // Gameplay
    this.bindingButtons = {
      aimBinding: this._settingsBinding(gameplay, 'Aim', 'aimBinding'),
      cancelBinding: this._settingsBinding(gameplay, 'Cancel aim', 'cancelBinding'),
    };
    this._settingsHint(gameplay, 'Click a binding, then press any key or mouse button. Esc stops. Hold Aim to aim, let go to flip. Touch and controllers always work.');
    this.recenterToggle = this._settingsCheckbox(gameplay, 'Recenter mouse after flip', (checked) => {
      this.onSettingsChange?.({ recenterMouse: checked });
    });
    this._settingsHint(gameplay, 'The cursor stays where you started aiming, so the next flip is ready without moving the mouse back.');

    const footer = document.createElement('div');
    footer.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:10px;';
    const close = this._actionButton('Close');
    close.style.background = '#5c3a21';
    close.style.borderColor = '#8e5b34';
    close.onclick = () => this.onSettingsToggle(false);
    footer.appendChild(close);
    const backToMenu = this._actionButton('Back to Menu');
    backToMenu.onclick = () => this.onSettingsBackToMenu();
    footer.appendChild(backToMenu);
    this.settingsPanel.appendChild(footer);

    const legal = document.createElement('div');
    legal.style.cssText = 'display:flex; flex-wrap:wrap; justify-content:center; gap:4px 16px; margin-top:16px; font-size:15px;';
    for (const { label, url } of LEGAL_LINKS) {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = label;
      link.style.cssText = 'color:#8e5b34; text-decoration:underline; cursor:pointer;';
      legal.appendChild(link);
    }
    this.settingsPanel.appendChild(legal);
    this.settingsOverlay.addEventListener('click', (event) => {
      if (event.target === this.settingsOverlay) this.onSettingsToggle(false);
    });
    this._fullscreenChangeHandler = () => {
      this.setFullscreen(Boolean(document.fullscreenElement || document.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', this._fullscreenChangeHandler);
    document.addEventListener('webkitfullscreenchange', this._fullscreenChangeHandler);
    this.setFullscreen(Boolean(document.fullscreenElement || document.webkitFullscreenElement));
    this.setGraphicsSettings(settings);
    this.showSettingsTab('general');
  }

  showSettingsTab(id) {
    this.settingsTab = id;
    this._stopBindingCapture();
    for (const [name, page] of Object.entries(this.settingsPages)) {
      const active = name === id;
      page.style.display = active ? 'flex' : 'none';
      const tab = this.settingsTabs[name];
      tab.style.background = active ? '#c8843c' : '#5c3a21';
      tab.style.borderColor = active ? '#ffcf7a' : '#8e5b34';
    }
  }

  // Reflects the Graphics + Gameplay preferences (settings.js) in the panel.
  setGraphicsSettings(settings) {
    this.graphicsSettings = { ...settings };
    this.qualityCycler.textContent = qualityLabel(settings.quality);
    this.qualityHint.textContent = settings.quality === 'low'
      ? 'Faster on older PCs: a slightly softer picture and no soft shadows.'
      : 'Full detail.';
    this.fpsCycler.textContent = fpsLabel(settings.fpsLimit);
    this.resolutionCycler.textContent = resolutionLabel(settings.resolution);
    this.stretchToggle.checked = settings.stretch;
    this.stretchToggle.disabled = !settings.resolution;
    this.stretchToggle.parentElement.style.opacity = settings.resolution ? '1' : '0.5';
    let hint = 'Native renders at your window size and always fills it.';
    if (settings.resolution) {
      hint = settings.stretch ? 'The picture fills the whole screen.' : 'The picture keeps its shape, with black bars if needed.';
    }
    this.stretchHint.textContent = hint;
    for (const [key, button] of Object.entries(this.bindingButtons)) {
      if (this.listeningBinding?.key !== key) button.textContent = bindingLabel(settings[key]);
    }
    this.recenterToggle.checked = settings.recenterMouse;
  }

  // A key binding row: click it, then the next key or mouse button press
  // becomes the binding. Esc (or clicking it again) stops listening.
  _settingsBinding(page, labelText, key) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:12px;';
    row.appendChild(this._settingsRowLabel(labelText));
    const button = this._actionButton('');
    button.style.cssText += ' min-height:36px; min-width:180px; padding:4px 8px; font-size:15px; background:#5c3a21; border-color:#8e5b34;';
    button.onclick = () => {
      if (this.listeningBinding?.key === key) this._stopBindingCapture();
      else this._startBindingCapture(key, button);
    };
    row.appendChild(button);
    page.appendChild(row);
    return button;
  }

  _startBindingCapture(key, button) {
    this._stopBindingCapture();
    button.textContent = 'Press any key…';
    button.style.background = '#c8843c';
    button.style.borderColor = '#ffcf7a';
    const swallow = (event) => { event.preventDefault(); event.stopPropagation(); };
    const assign = (binding) => {
      this._stopBindingCapture();
      // Taking the other action's binding swaps the two.
      const other = key === 'aimBinding' ? 'cancelBinding' : 'aimBinding';
      const changes = { [key]: binding };
      if (this.graphicsSettings[other] === binding) changes[other] = this.graphicsSettings[key];
      this.onSettingsChange?.(changes);
    };
    // Synthetic events (the controller cursor) are left alone, so a
    // controller can still click the button again or press Back.
    const onKey = (event) => {
      if (!event.isTrusted) return;
      swallow(event);
      if (event.code === 'Escape') this._stopBindingCapture();
      else assign(keyBinding(event.code));
    };
    // Read from pointerdown: cancelling it means no mousedown follows.
    const onPointer = (event) => {
      if (!event.isTrusted || event.pointerType !== 'mouse') return;
      swallow(event);
      assign(mouseBinding(event.button));
      // Also eat the release, click and menu that follow this press.
      const eat = (next) => { if (next.isTrusted) swallow(next); };
      for (const type of ['mouseup', 'pointerup', 'click', 'auxclick', 'contextmenu']) {
        window.addEventListener(type, eat, { capture: true, once: true });
      }
      setTimeout(() => {
        for (const type of ['mouseup', 'pointerup', 'click', 'auxclick', 'contextmenu']) {
          window.removeEventListener(type, eat, { capture: true });
        }
      }, 600);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    this.listeningBinding = {
      key,
      button,
      stop: () => {
        window.removeEventListener('keydown', onKey, true);
        window.removeEventListener('pointerdown', onPointer, true);
      },
    };
  }

  _stopBindingCapture() {
    const listening = this.listeningBinding;
    if (!listening) return;
    this.listeningBinding = null;
    listening.stop();
    listening.button.style.background = '#5c3a21';
    listening.button.style.borderColor = '#8e5b34';
    listening.button.textContent = bindingLabel(this.graphicsSettings[listening.key]);
  }

  _settingsRowLabel(text) {
    const label = document.createElement('span');
    label.textContent = text;
    label.style.cssText = 'font-size:20px;';
    return label;
  }

  // "Label   ◀ value ▶": steps through a fixed list. Buttons rather than a
  // <select>, so the controller cursor can use it like any other button.
  _settingsCycler(page, labelText, onStep) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:12px;';
    row.appendChild(this._settingsRowLabel(labelText));
    const control = document.createElement('div');
    control.style.cssText = 'display:flex; align-items:center; gap:4px;';
    const arrow = (text, step) => {
      const button = this._actionButton(text);
      button.style.cssText += ' min-height:36px; width:36px; padding:0; font-size:14px;';
      button.onclick = () => onStep(step);
      return button;
    };
    const value = this._actionButton('');
    value.style.cssText += ' min-height:36px; min-width:130px; padding:4px 8px; font-size:15px; background:#5c3a21; border-color:#8e5b34;';
    value.onclick = () => onStep(1);
    control.append(arrow('◀', -1), value, arrow('▶', 1));
    row.appendChild(control);
    page.appendChild(row);
    return value;
  }

  _settingsCheckbox(page, labelText, onChange) {
    const row = document.createElement('label');
    row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:18px; cursor:pointer;';
    row.appendChild(this._settingsRowLabel(labelText));
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.style.cssText = 'width:24px; height:24px; accent-color:#c8843c; cursor:pointer;';
    input.onchange = () => onChange(input.checked);
    row.appendChild(input);
    page.appendChild(row);
    return input;
  }

  _settingsSlider(page, labelText, value, onInput) {
    const row = document.createElement('div');
    const header = document.createElement('div');
    header.style.cssText = 'display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;';
    header.appendChild(this._settingsRowLabel(labelText));
    const percent = document.createElement('span');
    percent.style.cssText = 'font-size:18px; color:#8e5b34; font-weight:bold;';
    percent.textContent = `${Math.round(value * 100)}%`;
    header.appendChild(percent);
    row.appendChild(header);
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0'; slider.max = '1'; slider.step = '0.01';
    slider.value = value.toString();
    slider.style.cssText = 'width:100%; accent-color:#c8843c; cursor:pointer;';
    slider.oninput = () => onInput(slider.value);
    row.appendChild(slider);
    page.appendChild(row);
    return [slider, percent];
  }

  _settingsHint(page, text) {
    const hint = document.createElement('div');
    hint.textContent = text;
    hint.style.cssText = 'font-size:14px; color:#8e5b34; line-height:1.3;';
    page.appendChild(hint);
    return hint;
  }

  _button(text, primary) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = text;
    button.style.cssText = `flex:1; min-height:clamp(26px, 6vh, 44px); box-sizing:border-box; background:${primary ? '#c8843c' : '#5c3a21'}; color:#fff; border:2px solid ${primary ? '#ffcf7a' : '#8e5b34'}; border-radius:12px; padding:clamp(4px, 1.2vh, 12px) 0; font-family:'Lonos',system-ui,sans-serif; font-size:clamp(12px, 3vh, 20px); line-height:1.1; cursor:pointer; text-shadow:1px 1px 0 #000;`;
    return button;
  }

  _actionButton(text) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = text;
    button.style.cssText = 'min-height:44px; padding:8px 10px; background:#c8843c; color:#fff; border:2px solid #ffcf7a; border-radius:10px; font-family:\'Lonos\',system-ui,sans-serif; font-size:16px; cursor:pointer; text-shadow:1px 1px 0 #000;';
    return button;
  }

  _addNineSliceFrame(panel, slice) {
    const frame = document.createElement('div');
    frame.setAttribute('aria-hidden', 'true');
    panel.style.isolation = 'isolate';
    frame.style.cssText = 'position:absolute; inset:0; z-index:-1; pointer-events:none; overflow:hidden;';
    const overlap = 1;
    const positions = [0, slice - overlap, `calc(100% - ${slice + overlap}px)`];
    const sizes = [slice + overlap, `calc(100% - ${slice * 2}px + ${overlap * 2}px)`, slice + overlap];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const tile = document.createElement('div');
        tile.style.cssText = `position:absolute; left:${typeof positions[col] === 'number' ? `${positions[col]}px` : positions[col]}; top:${typeof positions[row] === 'number' ? `${positions[row]}px` : positions[row]}; width:${typeof sizes[col] === 'number' ? `${sizes[col]}px` : sizes[col]}; height:${typeof sizes[row] === 'number' ? `${sizes[row]}px` : sizes[row]}; background-image:url('assets/ui/uifaces.png'); background-repeat:no-repeat; background-size:300% 300%; background-position:${col * 50}% ${row * 50}%; image-rendering:auto;`;
        frame.appendChild(tile);
      }
    }
    panel.insertBefore(frame, panel.firstChild);
  }

  _hideScreensExcept(activeScreen = null) {
    const screens = [
      ['mainMenu', this.mainMenu],
      ['supporters', this.supportersOverlay],
      ['exit', this.exitOverlay],
      ['difficulty', this.difficultyOverlay],
      ['win', this.winBanner],
      ['leaderboard', this.leaderboardOverlay],
      ['shop', this.shopOverlay],
      ['pack', this.packOpeningOverlay],
      ['collection', this.collectionOverlay],
      ['levelSelect', this.levelMenuWrap],
      ['settings', this.settingsOverlay],
      ['multiplayer', this.multiplayerOverlay],
      ['community', this.communityOverlay],
    ];
    for (const [name, element] of screens) {
      if (name !== activeScreen && element) element.style.display = 'none';
    }
    if (activeScreen !== 'pack') this._pausePackRarityAnimation();
    if (activeScreen !== 'mainMenu') {
      this.mainMenuPressed = -1;
      this._setMainMenuHover(-1);
    }
    this.settingsOpen = activeScreen === 'settings';
    if (!this.settingsOpen) this._stopBindingCapture();
  }

  _setHudVisible(visible) {
    const visibility = visible ? '' : 'hidden';
    for (const element of [this.hud, this.currencyBadge, this.settingsBtn, this.hint]) {
      if (element) element.style.visibility = visibility;
    }
  }

  showMainMenu() {
    this._hideScreensExcept('mainMenu');
    this._setHudVisible(false);
    this.hideTutorialNotes();
    this.mainMenu.style.display = 'flex';
    this.uiWrap.style.display = 'block';
    requestAnimationFrame(() => {
      this._positionMainMenuLabels();
      this._updateMainMenuPointer();
      this.mainMenu.focus();
    });
    return this.mainMenuReadyPromise; 
  }

  hideMainMenu() {
    this.mainMenu.style.display = 'none';
    this.mainMenuPressed = -1;
    this._setMainMenuHover(-1);
  }

  showSupporters() {
    this._hideScreensExcept('supporters');
    this._setHudVisible(false);
    this.hideTutorialNotes();
    this.supportersOverlay.style.display = 'flex';
    this.supportersCloseBtn.focus();
  }

  hideSupporters() {
    if (this.supportersOverlay) this.supportersOverlay.style.display = 'none';
    this.showMainMenu();
  }

  showExitScreen() {
    this._hideScreensExcept('exit');
    this._setHudVisible(false);
    this.hideTutorialNotes();
    this.exitOverlay.style.display = 'flex';
  }

  showShop(owned = {}, crumbs = 0, notice = '', selectedSkin = this.selectedSkin, selectedTrail = this.selectedTrail) {
    this._hideScreensExcept('shop');
    this._setHudVisible(false);
    this.hideTutorialNotes();
    this.shopOverlay.style.display = 'flex';
    this.selectedSkin = selectedSkin;
    this.selectedTrail = selectedTrail;
    this.shopBalance.textContent = `Crumbs: ${this._formatCurrency(crumbs)}`;
    this.shopNotice.textContent = notice;
    this.shopPackBuyBtn.textContent = this.hasPendingPack ? 'Continue Opening Pack' : 'Buy · 100 crumbs';
    this.shopItems.replaceChildren();
    this.shopItems.appendChild(this.shopPackCard);

    // Cosmetics are browsed and equipped from Collection, not the shop landing screen.
  }

  hideShop() { if (this.shopOverlay) this.shopOverlay.style.display = 'none'; }

  // cleared(i): whether level i has been beaten; those tiles get a 🏆 corner
  // button that calls onBoard(i) to open the level's leaderboard.
  showLevelSelect(maxUnlockedLevel, { cleared = null, onBoard = null } = {}) {
    this._hideScreensExcept('levelSelect');
    this._setHudVisible(false);
    this.hideTutorialNotes();
    this.levelMenuWrap.style.display = 'flex';
    this.gridWrap.innerHTML = '';
    for (let i = 0; i < LEVELS.length; i++) {
      const locked = i > maxUnlockedLevel;
      const button = document.createElement('div');
      button.style.cssText = `width:100%; aspect-ratio:1; background-image:url('${locked ? 'assets/ui/toastbuttonlock.png' : 'assets/ui/toastbutton.png'}'); background-size:contain; background-position:center; background-repeat:no-repeat; display:flex; justify-content:center; align-items:center; cursor:${locked ? 'default' : 'pointer'}; transition:transform 0.1s; image-rendering:auto;`;
      if (!locked) {
        const number = document.createElement('div');
        number.style.cssText = 'display:flex; justify-content:center; align-items:center; pointer-events:none; margin-top:12%; margin-right:5%; font-family:\'Lonos\',system-ui,sans-serif; font-size:min(3vw, 32px); color:#683a15; font-weight:normal;';
        number.textContent = (i + 1).toString();
        button.appendChild(number);
        button.onmousedown = () => { button.style.transform = 'scale(0.9)'; };
        button.onmouseup = () => { button.style.transform = 'scale(1)'; };
        button.onmouseleave = () => { button.style.transform = 'scale(1)'; };
        button.onclick = () => this.onLevelSelect(i);
        if (onBoard && cleared?.(i)) {
          button.style.position = 'relative';
          const board = document.createElement('button');
          board.type = 'button';
          board.textContent = '🏆';
          board.title = `Level ${i + 1} leaderboard`;
          board.setAttribute('aria-label', board.title);
          board.style.cssText = 'position:absolute; top:2%; right:2%; width:34%; height:34%; min-width:22px; min-height:22px; padding:0; border:2px solid #8e5b34; border-radius:50%; background:#fff3dc; color:#4b2d1a; cursor:pointer; font-size:max(13px, min(2.4vw, 22px)); line-height:1; display:flex; align-items:center; justify-content:center;';
          board.onmousedown = (event) => event.stopPropagation();
          board.onclick = (event) => {
            event.stopPropagation();
            onBoard(i);
          };
          button.appendChild(board);
        }
      }
      this.gridWrap.appendChild(button);
    }
  }

  hideLevelSelect() { this.levelMenuWrap.style.display = 'none'; }

  showPlay() {
    this._hideScreensExcept(null);
    this._setHudVisible(true);
    this.hideTutorialNotes();
    this.uiWrap.style.display = 'block';
  }

  // The endless mode (setWinMode) swaps the two: the distance goes in the big
  // centre label, the run time top left.
  setLevel(text) { (this.hudSwapped ? this.timerLabel : this.levelLabel).textContent = text; }
  setTimer(text) {
    if (this.hudSwapped) this.levelLabel.textContent = `Endless · ${text}`;
    else this.timerLabel.textContent = text;
  }
  setChallenge(text = '', timerText = '') {
    const visible = Boolean(text);
    this.challengeLabel.textContent = text;
    this.challengeLabel.style.display = visible ? 'block' : 'none';
    this.survivalTimerLabel.textContent = timerText;
    this.survivalTimerLabel.style.display = visible && timerText !== '' ? 'block' : 'none';
  }
  setBossHealth(fraction) {
    if (!this.bossBar || fraction === this._bossHealth) return;
    this._bossHealth = fraction;
    if (fraction === null) {
      this.bossBar.style.display = 'none';
      return;
    }
    this.bossBar.style.display = 'block';
    // The fill spans ~2.5%–97.5% of the art; cut away the lost share.
    const f = Math.max(0, Math.min(1, fraction));
    const cut = f >= 1 ? 0 : 100 - (2.5 + f * 95);
    this.bossBarFull.style.clipPath = `inset(0 ${cut}% 0 0)`;
  }
  setSurvivalTimer(text) {
    this.survivalTimerLabel.textContent = text;
    this.survivalTimerLabel.style.display = this.challengeLabel.textContent ? 'block' : 'none';
  }
  setCurrency(value) {
    this.currency = Math.max(0, Math.floor(Number(value) || 0));
    const text = this._formatCurrency(this.currency);
    this.currencyLabel.textContent = text;
    this._fitCurrencyLabel();
  }
  // The label sits in the pill's white part right of the crumb (x 117-245 of
  // the 256 px crumbcount.png, ~48 px at the badge's 96 px width). The text is
  // measured in the real font and shrunk until it fits with a small margin.
  _fitCurrencyLabel() {
    const text = this.currencyLabel.textContent;
    const maxSize = 30;
    const maxWidth = 96 * (1 - 0.457 - 0.04) - 8;
    this._currencyMeasure ??= document.createElement('canvas').getContext('2d');
    const ctx = this._currencyMeasure;
    ctx.font = `400 ${maxSize}px Lonos`;
    const width = ctx.measureText(text).width + 0.25 * text.length + 1; // letter-spacing + shadow
    const size = width > maxWidth ? Math.max(12, Math.floor(maxSize * maxWidth / width)) : maxSize;
    this.currencyLabel.style.fontSize = `${size}px`;
    // Lonos may still be loading on the first call; measure again once it is.
    if (!this._currencyFontWait && document.fonts && !document.fonts.check(`${maxSize}px Lonos`)) {
      this._currencyFontWait = document.fonts.load(`${maxSize}px Lonos`).then(() => this._fitCurrencyLabel(), () => {});
    }
  }
  showResultTutorial(text, onDone) {
    this.hideTutorialNotes();
    this.resultTutorialNote.textContent = text;
    this.resultTutorialNote.style.display = 'block';
    this.tutorialNoteTimer = window.setTimeout(() => {
      this.resultTutorialNote.style.display = 'none';
      onDone?.();
    }, 3000);
  }
  showCurrencyTutorial(text, duration = 0) {
    window.clearTimeout(this.tutorialNoteTimer);
    this.resultTutorialNote.style.display = 'none';
    this.currencyTutorialNote.textContent = text;
    this.currencyTutorialNote.style.display = 'block';
    if (duration > 0) {
      this.tutorialNoteTimer = window.setTimeout(() => {
        this.currencyTutorialNote.style.display = 'none';
      }, duration);
    }
  }
  // Achievement popup, top center. Several in a row (a boss that also
  // completes the story) show one after another.
  showAchievement({ name, description, crumbs, title }) {
    this.achievementQueue ||= [];
    this.achievementQueue.push({ name, description, crumbs, title });
    if (!this.achievementShowing) this._nextAchievement();
  }
  _nextAchievement() {
    const next = this.achievementQueue.shift();
    if (!next) {
      this.achievementShowing = false;
      return;
    }
    this.achievementShowing = true;
    if (!this.achievementPopup) {
      const popup = document.createElement('div');
      popup.style.cssText = `
        position:absolute; left:50%; top:max(3%, 18px); z-index:60; pointer-events:none;
        box-sizing:border-box; width:min(360px, calc(100% - 32px)); padding:12px 16px;
        border-radius:10px; background:rgba(54,29,16,0.94); color:#fff4d6;
        border:2px solid #ffc533; text-align:center; text-shadow:1px 1px 0 rgba(0,0,0,0.7);
        transform:translate(-50%, -20px); opacity:0; transition:opacity 0.25s, transform 0.25s;
      `;
      this.achievementTitle = document.createElement('div');
      this.achievementTitle.style.cssText = 'font-size:14px; color:#ffc533;';
      this.achievementName = document.createElement('div');
      this.achievementName.style.cssText = 'font-size:21px; margin-top:2px;';
      this.achievementInfo = document.createElement('div');
      this.achievementInfo.style.cssText = 'font-size:14px; color:#e8d1b3; margin-top:3px;';
      popup.append(this.achievementTitle, this.achievementName, this.achievementInfo);
      this.uiWrap.appendChild(popup);
      this.achievementPopup = popup;
    }
    this.achievementTitle.textContent = next.title || 'Achievement unlocked!';
    this.achievementName.textContent = next.crumbs > 0 ? `${next.name} +${next.crumbs} crumbs` : next.name;
    this.achievementInfo.textContent = next.description || '';
    const popup = this.achievementPopup;
    requestAnimationFrame(() => {
      popup.style.opacity = '1';
      popup.style.transform = 'translate(-50%, 0)';
    });
    window.setTimeout(() => {
      popup.style.opacity = '0';
      popup.style.transform = 'translate(-50%, -20px)';
      window.setTimeout(() => this._nextAchievement(), 300);
    }, 3200);
  }
  hideTutorialNotes() {
    window.clearTimeout(this.tutorialNoteTimer);
    this.tutorialNoteTimer = 0;
    if (this.resultTutorialNote) this.resultTutorialNote.style.display = 'none';
    if (this.currencyTutorialNote) this.currencyTutorialNote.style.display = 'none';
  }
  _formatCurrency(value) {
    if (value < 1000) return String(value);
    const units = ['k', 'm', 'b', 't'];
    let scaled = value;
    let unitIndex = -1;
    while (scaled >= 1000 && unitIndex < units.length - 1) {
      scaled /= 1000;
      unitIndex++;
    }
    const decimals = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
    return `${scaled.toFixed(decimals).replace(/\.?0+$/, '')}${units[unitIndex]}`;
  }
  setHint(text, visible = true) { this.hint.textContent = text; this.hint.style.display = visible ? 'block' : 'none'; }
  hideWin() { this.winBanner.style.display = 'none'; }
  showWinAgain() {
    this._hideScreensExcept('win');
    this._setHudVisible(true);
    this.winBanner.style.display = 'block';
  }
  hideLeaderboard() { this.leaderboardOverlay.style.display = 'none'; }

  // Player-made levels have no next level: the win screen offers Retry and
  // Back (to the builder or the level page) instead, plus the Leaderboard for
  // published community levels.
  // The endless mode's result (showEndlessResult) has no next level either:
  // Retry starts a new run.
  setWinMode(mode, hasLeaderboard = false) {
    const custom = mode === 'CUSTOM';
    const endless = mode === 'ENDLESS';
    this.hudSwapped = endless;
    this.winContinueBtn.textContent = custom ? 'Back' : 'Next';
    this.winContinueBtn.style.display = endless ? 'none' : '';
    this.winLeaderboardBtn.style.display = custom && !hasLeaderboard ? 'none' : '';
    this.winMenuBtn.style.display = custom || endless ? 'none' : '';
    this.setWinLike(null);
  }

  // Like toggle on the result screen of a published community level.
  // like: { liked, toggle() → Promise<liked> } or null to hide the button.
  // Also shown on the leaderboard (leaderboardLikeRow).
  setWinLike(like) {
    this.winLike = like;
    this._renderWinLike();
  }

  _renderWinLike(busy = false, error = '') {
    const like = this.winLike;
    if (!this.winLikeBtn || !this.leaderboardLikeRow) return;
    this.winLikeBtn.style.display = like ? '' : 'none';
    this.leaderboardLikeRow.style.display = like ? 'flex' : 'none';
    if (!like) return;
    const label = like.liked ? '♥ Liked' : '♡ Like';
    for (const button of [this.winLikeBtn, this.leaderboardLikeBtn]) {
      button.disabled = busy;
      button.textContent = busy ? '…' : label;
    }
    this.leaderboardLikeText.textContent = error
      || (like.liked ? 'Thanks! The creator got your like.' : 'Enjoyed this level?');
  }

  async _toggleWinLike() {
    const like = this.winLike;
    if (!like || this.winLikeBtn.disabled) return;
    this._renderWinLike(true);
    let error = '';
    try {
      like.liked = await like.toggle();
    } catch (failure) {
      error = failure.message;
      const text = this.winRewardText || '';
      this.setWinRewardText(`${text}${text ? ' · ' : ''}${error}`);
    }
    if (this.winLike === like) this._renderWinLike(false, error);
  }

  // onGhost(entry, 'watch' | 'race'): entries with a ghost get ▶ (watch the
  // run) and 👻 (race it) buttons.
  // playerDistance: set for the endless board, whose entries carry a
  // `distance` in metres (furthest first) instead of a time.
  showLeaderboard({ levelName, entries, playerTime, playerDistance = null, sourceLabel = '', onGhost = null, backLabel = 'Back to result' }) {
    const byDistance = playerDistance !== null;
    this.leaderboardBackBtn.textContent = backLabel;
    this._hideScreensExcept('leaderboard');
    this._setHudVisible(false);
    this.hideTutorialNotes();
    this.leaderboardOverlay.style.display = 'flex';
    this.leaderboardTitle.textContent = 'Leaderboard';
    this.leaderboardSubtitle.textContent = `${levelName} · ${byDistance ? 'Top 100 distances' : 'Top 100 times'}${sourceLabel ? ` · ${sourceLabel}` : ''}`;
    this.leaderboardPlayerTime.textContent = byDistance
      ? `Your distance: ${playerDistance} m`
      : playerTime > 0 ? `Your time: ${formatTime(playerTime)} sec` : '';
    this.leaderboardList.innerHTML = '';

    if (!entries.length) {
      const empty = document.createElement('div');
      empty.textContent = sourceLabel === 'Secure leaderboard unavailable'
        ? 'The secure leaderboard is temporarily unavailable.'
        : byDistance ? 'No distances recorded yet.' : 'No times recorded yet.';
      empty.style.cssText = 'padding:24px 8px; text-align:center; color:#8e5b34;';
      this.leaderboardList.appendChild(empty);
      return;
    }

    entries.forEach((entry, index) => {
      const row = document.createElement('div');
      const isCurrent = byDistance
        ? playerDistance > 0 && entry.distance === playerDistance
        : timeToMs(entry.time) === timeToMs(playerTime);
      row.style.cssText = `
        display:grid; grid-template-columns:42px 32px 1fr auto 72px; gap:8px; align-items:center;
        padding:8px 9px; border-bottom:1px solid rgba(142,91,52,0.16);
        font-size:16px; color:#4b2d1a; background:${isCurrent ? 'rgba(255,207,122,0.42)' : 'transparent'};
      `;
      const rank = document.createElement('span');
      rank.textContent = `${index + 1}.`;
      rank.style.fontWeight = 'bold';
      const name = document.createElement('span');
      name.textContent = entry.username;
      name.setAttribute('translate', 'no');
      name.style.overflow = 'hidden';
      name.style.textOverflow = 'ellipsis';
      name.style.whiteSpace = 'nowrap';
      const time = document.createElement('span');
      time.textContent = byDistance ? `${entry.distance} m` : `${formatTime(entry.time)} sec`;
      time.style.fontWeight = 'bold';
      const ghost = document.createElement('span');
      ghost.style.cssText = 'display:flex; gap:4px; justify-content:flex-end;';
      if (entry.ghost && onGhost) {
        const ghostButton = (icon, title, mode) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = icon;
          button.title = title;
          button.setAttribute('aria-label', title);
          button.style.cssText = 'width:34px; height:30px; padding:0; border:2px solid #8e5b34; border-radius:8px; background:#fff3dc; color:#4b2d1a; cursor:pointer; font-size:16px; line-height:1;';
          button.onclick = () => {
            for (const other of ghost.children) other.disabled = true;
            button.textContent = '…';
            onGhost(entry, mode);
          };
          return button;
        };
        ghost.append(
          ghostButton('▶', `Watch ${entry.username}'s run`, 'watch'),
          ghostButton('👻', `Race ${entry.username}'s ghost`, 'race'),
        );
      }
      row.append(rank, this.playerAvatar(entry.avatar), name, time, ghost);
      this.leaderboardList.appendChild(row);
    });
  }

  // A player's Steam profile picture; an empty slot for guests keeps rows aligned.
  playerAvatar(url, size = 32) {
    const avatar = document.createElement(url ? 'img' : 'span');
    avatar.style.cssText = `display:block; width:${size}px; height:${size}px; border-radius:6px; object-fit:cover;`;
    if (url) {
      avatar.src = url;
      avatar.alt = '';
      avatar.loading = 'lazy';
      avatar.referrerPolicy = 'no-referrer';
      avatar.onerror = () => { avatar.style.visibility = 'hidden'; };
    }
    return avatar;
  }

  // True while a menu screen (anything but Settings) is showing.
  hasVisibleScreen() {
    if (!this.uiWrap || getComputedStyle(this.uiWrap).display === 'none') return false;
    const screens = [
      this.mainMenu, this.supportersOverlay, this.exitOverlay, this.difficultyOverlay, this.winBanner,
      this.leaderboardOverlay, this.shopOverlay, this.packOpeningOverlay, this.collectionOverlay,
      this.levelMenuWrap, this.multiplayerOverlay, this.communityOverlay,
    ];
    return screens.some((element) => element && element.isConnected && getComputedStyle(element).display !== 'none');
  }

  setSettingsOpen(open) {
    this.settingsOpen = open;
    if (!open) this._stopBindingCapture();
    this.settingsOverlay.style.display = open ? 'flex' : 'none';
  }

  setMusicVolume(volume) { this.musicSlider.value = volume.toString(); this.musicVolumeLabel.textContent = `${Math.round(volume * 100)}%`; }
  setSfxVolume(volume) { this.sfxSlider.value = volume.toString(); this.sfxVolumeLabel.textContent = `${Math.round(volume * 100)}%`; }
  setMuted(muted) { this.settingsMuteBtn.textContent = muted ? '🔇 Sound off' : '🔊 Sound on'; }
  setFullscreen(active) {
    if (!this.fullscreenBtn) return;
    this.fullscreenBtn.textContent = active ? '⛶ Exit fullscreen' : '⛶ Fullscreen';
  }

  showWin({ finalTime, bestTime, targetTime, rewardText = '' }) {
    this._hideScreensExcept('win');
    this._setHudVisible(true);
    this.hideTutorialNotes();
    const fillPercent = Math.max(0, Math.min(100, (targetTime / Math.max(finalTime, 0.001)) * 100));
    this.winTimeLabel.innerHTML = `${formatTime(finalTime)} Sec<br><span style="font-size:clamp(14px, 3vh, 20px); color:#c8843c;">Best: ${formatTime(bestTime)} Sec</span>`;
    this.winToastBarFill.style.clipPath = `inset(0 ${100 - fillPercent}% 0 0)`;
    this.winQualityText = `${fillPercent.toFixed(2)}% toast quality · Target: ${formatTime(targetTime)}s`;
    this.setWinRewardText(rewardText);
    this.winBanner.style.display = 'block';
  }

  // The end of an endless run: the distance instead of a time, and the toast
  // bar fills up to the player's best distance.
  showEndlessResult({ distance, bestDistance, finalTime, isNewBest = false, rewardText = '' }) {
    this._hideScreensExcept('win');
    this._setHudVisible(true);
    this.hideTutorialNotes();
    const fillPercent = Math.max(0, Math.min(100, (distance / Math.max(bestDistance, 1)) * 100));
    this.winTimeLabel.innerHTML = `${distance} m<br><span style="font-size:clamp(14px, 3vh, 20px); color:#c8843c;">Best: ${bestDistance} m</span>`;
    this.winToastBarFill.style.clipPath = `inset(0 ${100 - fillPercent}% 0 0)`;
    this.winQualityText = `${isNewBest ? 'New best! · ' : ''}Time: ${formatTime(finalTime)}s`;
    this.setWinRewardText(rewardText);
    this.winBanner.style.display = 'block';
  }

  // Also used for rewards that arrive after the result screen is shown.
  setWinRewardText(rewardText = '') {
    this.winRewardText = rewardText;
    this.winToastBarLabel.innerHTML = `${this.winQualityText || ''}${rewardText ? `<br><span style="color:#b56a1d;">${rewardText}</span>` : ''}`;
  }
}
