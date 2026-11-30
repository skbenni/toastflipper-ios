import { restoreSave, startSaveMirror } from './save-sync.js';
import { getIdentity } from './identity.js';
import { loginWithSteam } from './steam-login.js';
import { migrateStoryOrder } from './level-order-migration.js';

const FIRST_LOGIN_WAIT_MS = 4000;

// Load the save file (or demo progress) into localStorage before any game
// module reads it; the game modules are imported only afterwards. Saves from
// before the story reorder move their progress to the new level numbers.
await restoreSave();
migrateStoryOrder();
startSaveMirror();

// A player who already logged in carries on with their saved identity while it
// refreshes. The first login gets a moment, so the first run isn't as a guest;
// offline or without Steam the game just starts.
const steamLogin = loginWithSteam().catch((error) => console.warn('Steam login failed:', error.message));
if (getIdentity().platform !== 'steam') {
  await Promise.race([steamLogin, new Promise((resolve) => setTimeout(resolve, FIRST_LOGIN_WAIT_MS))]);
}

const { Game } = await import('./game.js');
const { playLogoIntro } = await import('./logo-intro.js');
const { refreshPodium } = await import('./podium-cursors.js');
const { initI18n, hasChosenLanguage, showLanguagePicker } = await import('./i18n.js');

// Start translating before the UI builds so every menu appears localized.
initI18n();
if (!hasChosenLanguage()) showLanguagePicker();

const container = document.getElementById('game-container');
const game = new Game(container);
steamLogin.then(() => {
  game.username = getIdentity().name;
  // Which podium cursors the player still holds (podium-cursors.js).
  void refreshPodium();
});

// The Android app (android/…/MainActivity.java) calls this on the system Back
// button: it takes the screen's own back button, like a controller's B.
if (window.toastAndroid) {
  const { pressScreenBackButton } = await import('./gamepad.js');
  window.toastAndroidBack = () => pressScreenBackButton();
}

// Keep the studio intro above the game until the menu's own art and click maps
// are ready. Gameplay and optional cosmetic assets continue loading in parallel.
void playLogoIntro(game.gameUI.mainMenuInteractivePromise);
