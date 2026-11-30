const INTRO_TOTAL_MS = 3000;
const INTRO_FADE_MS = 700;
const INTRO_FADE_OUT_MS = 500;
const INTRO_FADE_OUT_START_MS = INTRO_TOTAL_MS - INTRO_FADE_OUT_MS;

function createIntroElement() {
  const overlay = document.createElement('div');
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-label', 'Lonos Games intro');
  overlay.style.cssText = `
    position:fixed; inset:0; z-index:10000; display:flex; align-items:center;
    justify-content:center; overflow:hidden; background:#000; color:#fff;
    opacity:1; pointer-events:auto; user-select:none;
    font-family:Arial Black, Impact, Haettenschweiler, 'Franklin Gothic Heavy', sans-serif;
  `;

  const content = document.createElement('div');
  content.style.cssText = `
    display:flex; flex-direction:column; align-items:center; justify-content:center;
    width:min(78vw, 640px); text-align:center; opacity:0;
    transform:scale(0.97); will-change:opacity, transform;
  `;

  const logo = document.createElement('img');
  logo.src = 'assets/lonoslogo.png';
  logo.alt = '';
  logo.decoding = 'sync';
  logo.loading = 'eager';
  logo.draggable = false;
  logo.style.cssText = `
    display:block; width:min(32vw, 260px); height:min(32vw, 260px);
    object-fit:contain; filter:drop-shadow(0 0 18px rgba(255,255,255,0.08));
  `;
  content.appendChild(logo);

  const title = document.createElement('div');
  title.textContent = 'LONOS GAMES';
  title.style.cssText = `
    margin-top:clamp(16px, 3vw, 26px); color:#fff; font-size:clamp(22px, 4vw, 42px);
    line-height:1; font-weight:900; letter-spacing:0.12em; white-space:nowrap;
    text-indent:0.12em; text-shadow:0 2px 0 rgba(255,255,255,0.08);
  `;
  content.appendChild(title);

  overlay.appendChild(content);
  return { overlay, content };
}

export function playLogoIntro(assetsReadyPromise) {
  const { overlay, content } = createIntroElement();
  document.body.appendChild(overlay);

  return new Promise((resolve) => {
    const startedAt = performance.now();
    let assetsReady = false;
    let settled = false;
    let fadeOutStartedAt = null;
    let animationFrame = 0;

    const removeListeners = () => {
      window.removeEventListener('keydown', onInput, true);
      window.removeEventListener('pointerdown', onInput, true);
      window.removeEventListener('touchstart', onInput, true);
    };

    const finish = () => {
      if (settled) return;
      settled = true;
      cancelAnimationFrame(animationFrame);
      removeListeners();
      overlay.remove();
      resolve();
    };

    const requestSkip = () => {
      if (!assetsReady || settled || fadeOutStartedAt !== null) return;
      fadeOutStartedAt = performance.now();
    };

    const onInput = () => requestSkip();
    window.addEventListener('keydown', onInput, true);
    window.addEventListener('pointerdown', onInput, true);
    window.addEventListener('touchstart', onInput, { capture: true, passive: true });

    Promise.resolve(assetsReadyPromise).then(() => {
      assetsReady = true;
    }).catch(() => {
      // Game asset failures are already treated as non-blocking by the loader.
      // Keep the intro dismissible if a future loader implementation rejects.
      assetsReady = true;
    });

    const animate = (now) => {
      if (settled) return;
      const elapsed = now - startedAt;

      if (fadeOutStartedAt === null && assetsReady && elapsed >= INTRO_FADE_OUT_START_MS) {
        fadeOutStartedAt = now;
      }

      let opacity = 1;
      let scale = 1;
      if (elapsed < INTRO_FADE_MS) {
        const progress = elapsed / INTRO_FADE_MS;
        const eased = progress * progress * (3 - 2 * progress);
        opacity = eased;
        scale = 0.97 + eased * 0.03;
      } else if (fadeOutStartedAt !== null) {
        const progress = Math.min(1, (now - fadeOutStartedAt) / INTRO_FADE_OUT_MS);
        const eased = progress * progress * (3 - 2 * progress);
        opacity = 1 - eased;
        scale = 1 - eased * 0.025;
        if (progress >= 1) {
          finish();
          return;
        }
      }

      content.style.opacity = opacity.toFixed(3);
      content.style.transform = `scale(${scale.toFixed(4)})`;
      animationFrame = requestAnimationFrame(animate);
    };

    animationFrame = requestAnimationFrame(animate);
  });
}
