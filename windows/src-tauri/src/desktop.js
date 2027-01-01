// Dead End Depot for Windows: added to the game page before it loads. It gives the desktop app a Quit
// button on the main menu, F11 / Alt+Enter for full screen, pauses the match when you switch away,
// and keeps browser shortcuts (reload, zoom, print, find) from interrupting a game.
(() => {
  if (window.top !== window) return;
  const call = (cmd, args) => {
    try { const t = window.__TAURI_INTERNALS__; return t ? t.invoke(cmd, args || {}) : Promise.resolve(); }
    catch (e) { return Promise.resolve(); }
  };
  const log = line => call('log', { line: String(line).slice(0, 600) }).catch(() => {});
  window.DesktopApp = { quit: () => call('quit'), toggleFullscreen: () => call('toggle_fullscreen') };

  // keys: full screen, and no browser behaviour underneath the game
  addEventListener('keydown', e => {
    const k = e.code, ctrl = e.ctrlKey || e.metaKey;
    if (k === 'F11' || (e.altKey && (k === 'Enter' || k === 'NumpadEnter'))) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) DesktopApp.toggleFullscreen();
      return;
    }
    if (k === 'F5' || k === 'F3' || k === 'F7' || (ctrl && /^(KeyR|KeyP|KeyF|KeyG|KeyU|KeyS|KeyJ|KeyH|Equal|Minus|Digit0|NumpadAdd|NumpadSubtract|Numpad0)$/.test(k))) e.preventDefault();
  }, true);
  addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false, capture: true });   // no page zoom

  // switching to another window pauses the match and the sound, as leaving the app does on phones
  addEventListener('blur', () => { if (window.onAppPause) window.onAppPause(); });
  addEventListener('focus', () => { if (window.onAppResume) window.onAppResume(); });

  // a Quit item at the bottom of the main menu
  addEventListener('DOMContentLoaded', () => {
    const nav = document.querySelector('#scrMain nav');
    if (!nav || document.getElementById('btnQuit')) return;
    const b = document.createElement('button');
    b.className = 'mi'; b.id = 'btnQuit';
    b.innerHTML = 'Quit Game <small>Close Dead End Depot</small>';
    nav.appendChild(b);
    b.addEventListener('mouseenter', () => { if (document.activeElement !== b) { b.focus({ preventScroll: true }); try { uiTick(); } catch (e) {} } });
    b.addEventListener('click', () => {
      try { uiPick(); confirmThen('Quit Dead End Depot?', () => DesktopApp.quit()); } catch (e) { DesktopApp.quit(); }
    });
    const hints = document.querySelector('#scrMain .hints'), add = ' &nbsp; <b>F11</b>Full screen';
    if (hints) { hints.insertAdjacentHTML('beforeend', add); if (hints.dataset.kb !== undefined) hints.dataset.kb += add; }   // kb: the keyboard copy the controller hints swap back to
  });

  // problems in the page reach the log file when the app is started with DED_LOG set
  addEventListener('error', e => log(`error: ${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`));
  addEventListener('unhandledrejection', e => log(`rejection: ${e.reason && e.reason.message || e.reason}`));
  addEventListener('load', () => setTimeout(() => {
    try {
      const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
      log(`ready menu=${Menu.cur} three=${typeof THREE} webgl2=${renderer.capabilities.isWebGL2} gpu=${dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '?'} ` +
        `secure=${isSecureContext} gamepads=${typeof navigator.getGamepads} size=${innerWidth}x${innerHeight} fonts=${document.fonts.check('20px Teko')}`);
    } catch (e) { log(`ready check failed: ${e.message}`); }
  }, 1500));

  // the build's test run: leave the title, start a Route 9 match and play it for ten seconds
  if (window.__DED_SMOKE) addEventListener('load', () => {
    let frames = 0; const tick = () => { frames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    const step = (ms, f) => new Promise(r => setTimeout(() => { try { f(); } catch (e) { log(`smoke step failed: ${e.message}`); } r(); }, ms));
    (async () => {
      await step(3000, () => log(`smoke title menu=${Menu.cur}`));
      await step(500, () => { leaveTitle(); CFG.mode = 'route'; launchMatch(CFG); log(`smoke loading menu=${Menu.cur}`); });
      await step(4500, () => { G.loadReady = true; beginPlay(); log(`smoke playing state=${G.state}`); });
      const f0 = frames;
      await step(10000, () => log(`smoke done state=${G.state} round=${G.round} zombies=${zombies.length} hp=${Math.round(P.hp)} fps=${((frames - f0) / 10).toFixed(1)}`));
    })();
  });
})();
