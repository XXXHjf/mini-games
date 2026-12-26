(function () {
  'use strict';

  var OLD_STORAGE_KEY = 'decomp_squish_save_v1';
  var NEW_STORAGE_KEY = 'decomp_peach_wax_v2';
  var app = window.DecompApp;
  var shared = window.MiniGameShared || {};
  var Catalog = app.Catalog;
  var AudioSynth = app.AudioSynth;
  var Physics = app.Physics;
  var Renderer = app.Renderer;
  var Platform = shared.PlatformAdapter;
  var ViewportGuard = shared.ViewportGuard;

  function byId(id) {
    return document.getElementById(id);
  }

  var els = {
    canvasZone: byId('canvas-zone'),
    canvas: byId('squish-canvas'),
    debugBtn: byId('debug-btn'),
    resetBtn: byId('reset-btn'),
    muteBtn: byId('mute-btn'),
    touchHint: byId('touch-hint'),
    debugPanel: byId('debug-panel'),
    dbgParticles: byId('dbg-particles'),
    dbgBonds: byId('dbg-bonds'),
    dbgEdges: byId('dbg-edges'),
    dbgHideWax: byId('dbg-hide-wax'),
    debugReadout: byId('debug-readout')
  };

  function readQueryFlag(name) {
    try {
      var params = new URLSearchParams(window.location.search);
      return params.get(name);
    } catch (err) {
      return null;
    }
  }

  // Read-only migration of mute preference from old save; never mutates decomp_squish_save_v1
  function loadPrefs() {
    var prefs = { muted: false };
    if (!Platform || typeof Platform.getStorageItem !== 'function') return prefs;
    try {
      var rawNew = Platform.getStorageItem(NEW_STORAGE_KEY, '');
      if (rawNew && typeof rawNew === 'string') {
        var parsedNew = JSON.parse(rawNew);
        if (parsedNew && typeof parsedNew === 'object') {
          prefs.muted = Boolean(parsedNew.muted);
          return prefs;
        }
      }
      var rawOld = Platform.getStorageItem(OLD_STORAGE_KEY, '');
      if (rawOld && typeof rawOld === 'string') {
        var parsedOld = JSON.parse(rawOld);
        if (parsedOld && typeof parsedOld === 'object') {
          prefs.muted = Boolean(parsedOld.muted);
        }
      }
    } catch (err) {
      // ignore storage errors
    }
    return prefs;
  }

  function persistPrefs(prefs) {
    if (!Platform || typeof Platform.setStorageItem !== 'function') return;
    try {
      Platform.setStorageItem(NEW_STORAGE_KEY, JSON.stringify({ muted: Boolean(prefs.muted) }));
    } catch (err) {
      // ignore storage errors
    }
  }

  var prefs = loadPrefs();
  var startBare = readQueryFlag('mode') === 'bare';
  var startDebug = readQueryFlag('debug') === '1';
  var seedParam = readQueryFlag('seed');
  var initSeed = seedParam ? parseInt(seedParam, 10) : Catalog.SPEC.defaultSeed;
  if (!isFinite(initSeed)) initSeed = Catalog.SPEC.defaultSeed;

  var state = Physics.createState({ seed: initSeed, bareMode: startBare });
  state.debug.showOverlay = startDebug;
  state.debug.hideWax = startBare;

  var ctx = els.canvas.getContext('2d');
  var viewW = 390;
  var viewH = 600;
  var lastTime = 0;
  var lastHintText = '';
  var lastDebugUpdateTs = 0;
  var rafId = 0;

  function updateMuteUI() {
    var muted = AudioSynth.isMuted();
    els.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    els.muteBtn.setAttribute('aria-label', muted ? '取消静音' : '静音');
    els.muteBtn.setAttribute('title', muted ? '取消静音' : '静音');
  }

  function updateHint() {
    var hints = Catalog.SPEC.hints;
    var text = hints[state.lastHintKey] || hints.fresh;
    if (text !== lastHintText) {
      lastHintText = text;
      els.touchHint.textContent = text;
    }
  }

  function updateDebugUI(force) {
    els.debugBtn.setAttribute('aria-pressed', state.debug.showOverlay ? 'true' : 'false');
    els.debugPanel.hidden = !state.debug.showOverlay;
    if (!state.debug.showOverlay) return;

    var now = Date.now();
    if (!force && now - lastDebugUpdateTs < 120) return;
    lastDebugUpdateTs = now;

    els.dbgParticles.checked = state.debug.showParticles;
    els.dbgBonds.checked = state.debug.showBonds;
    els.dbgEdges.checked = state.debug.showEdges;
    els.dbgHideWax.checked = state.debug.hideWax;

    var snap = Physics.getSnapshot(state);
    var lines = [
      'seed=' + snap.seed + ' t=' + snap.simTime.toFixed(2) + 's steps=' + snap.totalSteps + ' ptrs=' + snap.activePointers + ' hit=' + state.lastHitMaterial,
      '泥: 粒=' + snap.clay.particleCount + ' 团=' + snap.clay.clusterCount + ' 泥err=' + (snap.clay.volumeRelErr * 100).toFixed(3) + '% H_err=' + (snap.clay.heightIntegralRelErr * 100).toFixed(2) + '%'
    ];
    if (snap.wax) {
      lines.push(
        '蜡: 活片=' + snap.wax.livePieces + '(移' + snap.wax.movingLoose + '/眠' + snap.wax.sleepingLoose + ') 断边=' + snap.wax.brokenEdgeCount + '/' + snap.wax.totalEdgeCount + ' 连比=' + (snap.wax.intactEdgeLenRatio * 100).toFixed(1) + '%',
        '守恒err=' + (snap.wax.massRelErr * 100).toFixed(4) + '% 脱=' + snap.wax.detachedCount + ' 分=' + snap.wax.subdivideCount + ' 屑=' + snap.wax.crumbleCount + ' 埋=' + ((snap.wax.clayEmbeddedMass / snap.wax.initialMass) * 100).toFixed(2) + '%'
      );
    } else {
      lines.push('蜡: 裸泥模式');
    }
    lines.push('ev: crack=' + snap.eventCounts.crack + ' peel=' + snap.eventCounts.peel + ' det=' + snap.eventCounts.detach + ' sub=' + snap.eventCounts.subdivide + ' step=' + snap.lastStepMs.toFixed(2) + 'ms');
    els.debugReadout.textContent = lines.join('\n');
  }

  function resizeCanvas() {
    var rect = els.canvasZone.getBoundingClientRect();
    viewW = Math.max(240, Math.round(rect.width));
    viewH = Math.max(260, Math.round(rect.height));
    // Cap DPR at 1.75 per Section 7 budget
    var dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    els.canvas.width = Math.round(viewW * dpr);
    els.canvas.height = Math.round(viewH * dpr);
    els.canvas.style.width = viewW + 'px';
    els.canvas.style.height = viewH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Physics.setLayout(state, viewW, viewH);
    renderNow();
  }

  function renderNow() {
    Renderer.render(ctx, viewW, viewH, state);
    updateHint();
    updateDebugUI(false);
  }

  function getCanvasCoords(ev) {
    var rect = els.canvas.getBoundingClientRect();
    return {
      x: ev.clientX - rect.left,
      y: ev.clientY - rect.top
    };
  }

  function onPointerDown(ev) {
    if (ev.button !== undefined && ev.button !== 0) return;
    AudioSynth.unlock();
    var pt = getCanvasCoords(ev);
    var pressure = (ev.pointerType === 'touch' || ev.pointerType === 'pen') ? ev.pressure : 0.5;
    if (typeof els.canvas.setPointerCapture === 'function') {
      try {
        els.canvas.setPointerCapture(ev.pointerId);
      } catch (err) {
        // ignore capture errors
      }
    }
    var res = Physics.pointerDown(state, ev.pointerId, pt.x, pt.y, pressure, ev.timeStamp);
    if (res.accepted) {
      // Immediate first-frame visual contact ring + audio drain
      AudioSynth.consumeEvents(Physics.drainAudioEvents(state));
      renderNow();
    }
  }

  function onPointerMove(ev) {
    // Support coalesced high-frequency events when available
    var list = (typeof ev.getCoalescedEvents === 'function') ? ev.getCoalescedEvents() : null;
    if (list && list.length > 0) {
      for (var i = 0; i < list.length; i += 1) {
        var ce = list[i];
        var cp = getCanvasCoords(ce);
        var pr = (ce.pointerType === 'touch' || ce.pointerType === 'pen') ? ce.pressure : 0.5;
        Physics.pointerMove(state, ev.pointerId, cp.x, cp.y, pr, ce.timeStamp);
      }
    } else {
      var pt = getCanvasCoords(ev);
      var pressure = (ev.pointerType === 'touch' || ev.pointerType === 'pen') ? ev.pressure : 0.5;
      Physics.pointerMove(state, ev.pointerId, pt.x, pt.y, pressure, ev.timeStamp);
    }
  }

  function onPointerUp(ev) {
    if (typeof els.canvas.releasePointerCapture === 'function') {
      try {
        els.canvas.releasePointerCapture(ev.pointerId);
      } catch (err) {
        // ignore
      }
    }
    Physics.pointerUp(state, ev.pointerId);
    if (state.pointerOrder.length === 0) {
      AudioSynth.stopContinuous();
    }
  }

  function onPointerCancelOrLost() {
    Physics.cancelAllPointers(state);
    AudioSynth.stopContinuous();
    renderNow();
  }

  function onVisibilityOrBlur() {
    Physics.cancelAllPointers(state);
    AudioSynth.stopContinuous();
    lastTime = 0;
    state.accumulator = 0;
    renderNow();
  }

  function bindEvents() {
    els.canvas.addEventListener('pointerdown', onPointerDown);
    els.canvas.addEventListener('pointermove', onPointerMove);
    els.canvas.addEventListener('pointerup', onPointerUp);
    els.canvas.addEventListener('pointercancel', onPointerCancelOrLost);
    els.canvas.addEventListener('lostpointercapture', onPointerCancelOrLost);

    els.muteBtn.addEventListener('click', function () {
      var muted = AudioSynth.toggleMute();
      prefs.muted = muted;
      if (!muted) {
        AudioSynth.unlock();
        AudioSynth.playSwitch();
      } else {
        AudioSynth.stopContinuous();
      }
      persistPrefs(prefs);
      updateMuteUI();
    });

    els.resetBtn.addEventListener('click', function () {
      AudioSynth.unlock();
      AudioSynth.stopContinuous();
      AudioSynth.playSwitch();
      state = Physics.resetState(state, { bareMode: state.debug.hideWax });
      lastTime = 0;
      renderNow();
      updateDebugUI(true);
    });

    els.debugBtn.addEventListener('click', function () {
      state.debug.showOverlay = !state.debug.showOverlay;
      state.needsRender = true;
      renderNow();
      updateDebugUI(true);
    });

    els.dbgParticles.addEventListener('change', function () {
      state.debug.showParticles = els.dbgParticles.checked;
      state.needsRender = true;
      renderNow();
    });
    els.dbgBonds.addEventListener('change', function () {
      state.debug.showBonds = els.dbgBonds.checked;
      state.needsRender = true;
      renderNow();
    });
    els.dbgEdges.addEventListener('change', function () {
      state.debug.showEdges = els.dbgEdges.checked;
      state.needsRender = true;
      renderNow();
    });
    els.dbgHideWax.addEventListener('change', function () {
      state.debug.hideWax = els.dbgHideWax.checked;
      state.needsRender = true;
      renderNow();
      updateDebugUI(true);
    });

    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', function () {
      onVisibilityOrBlur();
      setTimeout(resizeCanvas, 80);
    });
    window.addEventListener('blur', onVisibilityOrBlur);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        onVisibilityOrBlur();
      } else {
        lastTime = 0;
        state.accumulator = 0;
      }
    });
  }

  function frame(ts) {
    rafId = requestAnimationFrame(frame);
    if (document.hidden) return;
    if (!lastTime) {
      lastTime = ts;
      return;
    }
    var dt = (ts - lastTime) / 1000;
    lastTime = ts;
    if (dt < 0) dt = 0;

    // Skip stepping/redrawing when fully idle and settled
    var active = state.pointerOrder.length > 0 || state.settledFrames < 5 || state.needsRender;
    if (active) {
      Physics.advance(state, dt);
      AudioSynth.consumeEvents(Physics.drainAudioEvents(state));
      if (state.needsRender || state.pointerOrder.length > 0) {
        renderNow();
      }
    }
  }

  // Expose read-only & deterministic test helpers for verification script (no effect on normal play)
  function exposeDebugAPI() {
    window.DecompApp.Debug = {
      getState: function () { return state; },
      getSnapshot: function () { return Physics.getSnapshot(state); },
      reset: function (opts) {
        state = Physics.resetState(state, opts || {});
        if (opts && opts.bareMode !== undefined) {
          state.debug.hideWax = Boolean(opts.bareMode);
        }
        renderNow();
        updateDebugUI(true);
        return Physics.getSnapshot(state);
      },
      stepFixed: function (n) {
        var count = n || 1;
        for (var i = 0; i < count; i += 1) {
          Physics.stepFixed(state);
        }
        Physics.drainAudioEvents(state);
        renderNow();
        return Physics.getSnapshot(state);
      },
      replayDown: function (id, wx, wy, pressure) {
        var res = Physics.replayDown(state, id, wx, wy, pressure);
        renderNow();
        return res;
      },
      replayMove: function (id, wx, wy, pressure) {
        return Physics.replayMove(state, id, wx, wy, pressure);
      },
      replayUp: function (id) {
        var res = Physics.replayUp(state, id);
        renderNow();
        return res;
      },
      cancelAll: function () {
        var res = Physics.cancelAllPointers(state);
        renderNow();
        return res;
      },
      translateAll: function (dx, dy) {
        Physics.translateAll(state, dx, dy);
        renderNow();
      },
      sampleMeanHeight: function (x, y, r) {
        return window.DecompApp.Clay.sampleMeanHeight(state.clay, x, y, r || 0.08);
      },
      setDebug: function (opts) {
        if (!opts) return;
        for (var k in opts) {
          if (Object.prototype.hasOwnProperty.call(state.debug, k)) {
            state.debug[k] = Boolean(opts[k]);
          }
        }
        state.needsRender = true;
        renderNow();
        updateDebugUI(true);
      },
      renderNow: renderNow
    };
  }

  function init() {
    if (ViewportGuard && typeof ViewportGuard.install === 'function') {
      ViewportGuard.install();
    }
    if (prefs.muted) {
      AudioSynth.setMuted(true);
    }
    bindEvents();
    exposeDebugAPI();
    resizeCanvas();
    updateMuteUI();
    updateHint();
    updateDebugUI(true);
    rafId = requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
