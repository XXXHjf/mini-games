(() => {
  'use strict';

  if (window.MiniGameShared === undefined || window.MiniGameShared === null) {
    window.MiniGameShared = {};
  }
  const shared = window.MiniGameShared;
  let installed = false;

  function install() {
    if (installed) return;
    installed = true;
    const viewport = window.visualViewport;
    const updateHeight = () => {
      const height = Math.round(viewport ? viewport.height : window.innerHeight);
      document.documentElement.style.setProperty('--app-height', height + 'px');
    };
    const prevent = event => event.preventDefault();
    const canScroll = target => target instanceof Element && target.closest('[data-allow-scroll]');
    const isInteractive = target => target instanceof Element &&
      target.closest('button, a, input, textarea, select, [data-allow-select]');
    let lastTap;

    document.addEventListener('touchend', event => {
      if (isInteractive(event.target) || event.touches.length || event.changedTouches.length !== 1) {
        lastTap = undefined;
        return;
      }
      const { clientX: x, clientY: y } = event.changedTouches[0];
      const tap = { x, y, time: event.timeStamp };
      if (lastTap && tap.time - lastTap.time < 315 && Math.hypot(x - lastTap.x, y - lastTap.y) < 25) {
        event.preventDefault();
        lastTap = undefined;
        return;
      }
      lastTap = tap;
    }, { passive: false });

    document.addEventListener('touchmove', event => {
      if (event.touches.length > 1 || !canScroll(event.target)) event.preventDefault();
    }, { passive: false });
    for (const name of ['gesturestart', 'gesturechange', 'gestureend']) {
      document.addEventListener(name, prevent, { passive: false });
    }
    document.addEventListener('contextmenu', event => {
      const target = event.target;
      if (!(target instanceof Element && target.closest('[data-allow-select]'))) prevent(event);
    });
    if (viewport) viewport.addEventListener('resize', updateHeight);
    window.addEventListener('resize', updateHeight);
    window.addEventListener('orientationchange', updateHeight);
    updateHeight();
  }

  shared.ViewportGuard = { install };
})();
