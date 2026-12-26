(function () {
  'use strict';

  if (!window.DecompApp) {
    window.DecompApp = {};
  }

  function clamp(v, lo, hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
  }

  function smoothstep01(t) {
    var x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  function createState(opts) {
    var options = opts || {};
    var spec = window.DecompApp.Catalog.SPEC;
    var cfg = spec.physics;
    var seed = (typeof options.seed === 'number' && isFinite(options.seed)) ? (options.seed >>> 0) : spec.defaultSeed;
    var bareMode = Boolean(options.bareMode);
    var rng = window.DecompApp.Catalog.createRng(seed);

    var clay = window.DecompApp.Clay.create(cfg, rng);
    var wax = bareMode ? null : window.DecompApp.Wax.create(cfg, clay, rng);

    return {
      spec: spec,
      cfg: cfg,
      seed: seed,
      rng: rng,
      bareMode: bareMode,
      clay: clay,
      wax: wax,
      // Layout mapping (world R=1 <-> screen CSS px)
      viewW: 390,
      viewH: 600,
      centerX: 195,
      centerY: 324,
      R: 125,
      fingerR: 0.21,
      smallSnapR: 6 / 125,
      // Fixed timestep state
      simTime: 0,
      accumulator: 0,
      totalSteps: 0,
      // Active pointers (max 2; 3rd ignored)
      pointers: {},
      pointerOrder: [],
      // Immediate first-frame contact visuals (read-only by renderer)
      contactMarks: [],
      // Events (unique monotonic IDs)
      nextEventId: 1,
      events: [],
      pendingAudioEvents: [],
      eventCounts: {
        press: 0,
        crack: 0,
        peel: 0,
        detach: 0,
        subdivide: 0,
        crumble: 0,
        rub: 0
      },
      // UI hint state tracking
      hasInteracted: false,
      firstContactTime: -1,
      leftPressStreak: 0,
      lastPressX: 0,
      lastPressY: 0,
      lastHintKey: bareMode ? 'bare' : 'fresh',
      // Render dirty / idle control
      needsRender: true,
      settledFrames: 0,
      // Debug overlay flags
      debug: {
        showOverlay: false,
        showParticles: true,
        showBonds: false,
        showEdges: true,
        hideWax: false
      },
      // Track last frame active metrics
      lastStepMs: 0,
      lastHitMaterial: 'none',
      lastHitFaceId: -1,
      // No old loop flags allowed!
      burstPhase: 'disabled',
      gachaDisabled: true
    };
  }

  function resetState(state, opts) {
    var options = opts || {};
    var nextSeed = (typeof options.seed === 'number' && isFinite(options.seed))
      ? (options.seed >>> 0)
      : ((state.seed + 7919) >>> 0);
    var nextBare = options.bareMode !== undefined ? Boolean(options.bareMode) : state.bareMode;
    var fresh = createState({ seed: nextSeed, bareMode: nextBare });
    // Preserve layout & debug preferences
    fresh.viewW = state.viewW;
    fresh.viewH = state.viewH;
    fresh.centerX = state.centerX;
    fresh.centerY = state.centerY;
    fresh.R = state.R;
    fresh.fingerR = state.fingerR;
    fresh.smallSnapR = state.smallSnapR;
    fresh.debug = {
      showOverlay: state.debug.showOverlay,
      showParticles: state.debug.showParticles,
      showBonds: state.debug.showBonds,
      showEdges: state.debug.showEdges,
      hideWax: state.debug.hideWax
    };
    return fresh;
  }

  function setLayout(state, viewW, viewH) {
    var w = Math.max(240, viewW);
    var h = Math.max(260, viewH);
    var cfg = state.cfg;
    // Wax clay ~64% of screen width (Section 6.1), capped for short screens
    var r = Math.min(w * 0.32, h * 0.34);
    state.viewW = w;
    state.viewH = h;
    state.R = Math.max(72, r);
    state.centerX = w * 0.5;
    state.centerY = h * 0.54;
    var fingerPx = clamp(state.R * cfg.defaultFingerR, cfg.minFingerPx, cfg.maxFingerPx);
    state.fingerR = fingerPx / state.R;
    state.smallSnapR = 6 / state.R;
    state.needsRender = true;
  }

  function toWorld(state, sx, sy) {
    return {
      x: (sx - state.centerX) / state.R,
      y: (sy - state.centerY) / state.R
    };
  }

  function emitEvent(state, payload) {
    var ev = {};
    for (var k in payload) {
      if (Object.prototype.hasOwnProperty.call(payload, k)) {
        ev[k] = payload[k];
      }
    }
    ev.id = state.nextEventId;
    ev.t = state.simTime;
    state.nextEventId += 1;
    if (ev.type && state.eventCounts[ev.type] !== undefined) {
      state.eventCounts[ev.type] += 1;
    }
    state.events.push(ev);
    if (state.events.length > 240) {
      state.events.splice(0, state.events.length - 240);
    }
    state.pendingAudioEvents.push(ev);
  }

  function drainAudioEvents(state) {
    if (state.pendingAudioEvents.length === 0) return [];
    var out = state.pendingAudioEvents.slice();
    state.pendingAudioEvents.length = 0;
    return out;
  }

  function hitTestSurface(state, wx, wy) {
    var ClayMod = window.DecompApp.Clay;
    var WaxMod = window.DecompApp.Wax;

    var waxVisible = Boolean(state.wax && !state.bareMode && !state.debug.hideWax);
    var inClay = ClayMod.isPointInClay(state.clay, wx, wy, 0.02);

    if (waxVisible) {
      var faceId = WaxMod.hitTestWax(state.wax, wx, wy, state.smallSnapR);
      if (faceId >= 0) {
        var face = state.wax.faces[faceId];
        if (face.mode === 'loose' || face.mode === 'adhered') {
          return { material: face.mode, faceId: faceId, peel: null };
        }
        // Attached face: check if hitting a liftable free edge/corner for peeling!
        var liftInfo = WaxMod.findLiftableCorner(state.wax, face, wx, wy, state.fingerR * 0.72);
        if (liftInfo) {
          return { material: 'wax-hinge', faceId: faceId, peel: liftInfo };
        }
        return { material: 'wax', faceId: faceId, peel: null };
      }
    }

    if (inClay) {
      return { material: 'clay', faceId: -1, peel: null };
    }
    return { material: 'table', faceId: -1, peel: null };
  }

  function pointerDown(state, pointerId, sx, sy, pressure, tsMs) {
    var idKey = String(pointerId);
    // Deduplicate existing pointer ID
    if (state.pointers[idKey]) {
      return { accepted: false, reason: 'duplicate' };
    }
    // Max 2 active touches; 3rd finger strictly ignored!
    if (state.pointerOrder.length >= 2) {
      return { accepted: false, reason: 'max-touches' };
    }

    var w = toWorld(state, sx, sy);
    var hit = hitTestSurface(state, w.x, w.y);
    var effPressure = (typeof pressure === 'number' && pressure > 0 && pressure <= 1) ? pressure : 0.5;
    // Device pressure tweaks at most ±10%
    var pressureGain = 1 + (effPressure - 0.5) * 0.2;

    var rec = {
      id: idKey,
      startX: w.x,
      startY: w.y,
      x: w.x,
      y: w.y,
      lastSubX: w.x,
      lastSubY: w.y,
      startTime: state.simTime,
      lastMoveTs: tsMs || 0,
      holdSec: 0,
      load: state.cfg.basePressForce * pressureGain,
      pressureGain: pressureGain,
      material: hit.material,
      faceId: hit.faceId,
      intent: hit.material === 'wax-hinge' ? 'peel' : 'press',
      peel: hit.peel ? {
        faceId: hit.peel.faceId,
        freeEdgeIdx: hit.peel.freeEdgeIdx,
        hingeEdgeIdx: hit.peel.hingeEdgeIdx,
        hingeEdgeId: hit.peel.hingeEdgeId,
        outX: hit.peel.outX,
        outY: hit.peel.outY,
        dragOut: 0
      } : null,
      totalDragDist: 0,
      movedPastDeadzone: false,
      queue: [], // buffered normalized path segments { x, y, dx, dy }
      isFirstContact: true
    };

    state.pointers[idKey] = rec;
    state.pointerOrder.push(idKey);
    state.lastHitMaterial = hit.material;
    state.lastHitFaceId = hit.faceId;
    state.needsRender = true;
    state.settledFrames = 0;

    if (hit.material !== 'table') {
      if (!state.hasInteracted) {
        state.hasInteracted = true;
        state.firstContactTime = state.simTime;
      }
      if (Math.hypot(w.x - state.lastPressX, w.y - state.lastPressY) < 0.25) {
        state.leftPressStreak += 1;
      } else {
        state.leftPressStreak = 1;
      }
      state.lastPressX = w.x;
      state.lastPressY = w.y;

      var onWax = (hit.material === 'wax' || hit.material === 'wax-hinge' || hit.material === 'adhered' || hit.material === 'loose');
      emitEvent(state, {
        type: 'press',
        x: w.x,
        y: w.y,
        intensity: rec.load,
        onWax: onWax,
        material: hit.material
      });
    }

    refreshContactMarks(state);
    return { accepted: true, hit: hit };
  }

  function pointerMove(state, pointerId, sx, sy, pressure, tsMs) {
    var idKey = String(pointerId);
    var p = state.pointers[idKey];
    if (!p) return { accepted: false };

    var w = toWorld(state, sx, sy);
    var rawDx = w.x - p.x;
    var rawDy = w.y - p.y;
    var rawDist = Math.hypot(rawDx, rawDy);
    if (rawDist < 0.001) return { accepted: true, moved: false };

    if (typeof pressure === 'number' && pressure > 0 && pressure <= 1) {
      p.pressureGain = 1 + (pressure - 0.5) * 0.2;
    }

    // Apply deadzone (0.04R) to suppress hand jitter before locking movement intent
    if (!p.movedPastDeadzone) {
      var fromStart = Math.hypot(w.x - p.startX, w.y - p.startY);
      if (fromStart < state.cfg.deadzoneR) {
        return { accepted: true, moved: false };
      }
      p.movedPastDeadzone = true;
    }

    // Resample path into segments <= 0.5 * fingerR so each distance is counted strictly once
    var maxSeg = Math.max(0.02, state.fingerR * state.cfg.maxSubStepDistFactor);
    var steps = Math.max(1, Math.ceil(rawDist / maxSeg));
    var prevX = p.x;
    var prevY = p.y;
    for (var s = 1; s <= steps; s += 1) {
      var t = s / steps;
      var nx = p.x + rawDx * t;
      var ny = p.y + rawDy * t;
      p.queue.push({
        x: nx,
        y: ny,
        dx: nx - prevX,
        dy: ny - prevY
      });
      prevX = nx;
      prevY = ny;
    }
    p.x = w.x;
    p.y = w.y;
    p.totalDragDist += rawDist;
    p.lastMoveTs = tsMs || 0;

    if (p.intent === 'press' && p.totalDragDist >= state.cfg.rubStartR) {
      p.intent = 'rub';
    }
    state.needsRender = true;
    state.settledFrames = 0;
    refreshContactMarks(state);
    return { accepted: true, moved: true };
  }

  function pointerUp(state, pointerId) {
    var idKey = String(pointerId);
    var p = state.pointers[idKey];
    if (!p) return { released: false };
    delete state.pointers[idKey];
    var idx = state.pointerOrder.indexOf(idKey);
    if (idx !== -1) state.pointerOrder.splice(idx, 1);
    state.needsRender = true;
    state.settledFrames = 0;
    refreshContactMarks(state);
    return { released: true };
  }

  // Cancel / lostpointercapture / visibilitychange / blur: drop all active grabs cleanly
  function cancelAllPointers(state) {
    var hadAny = state.pointerOrder.length > 0;
    state.pointers = {};
    state.pointerOrder.length = 0;
    state.contactMarks.length = 0;
    state.accumulator = 0;
    if (hadAny) {
      state.needsRender = true;
      state.settledFrames = 0;
    }
    return hadAny;
  }

  function refreshContactMarks(state) {
    state.contactMarks.length = 0;
    for (var i = 0; i < state.pointerOrder.length; i += 1) {
      var p = state.pointers[state.pointerOrder[i]];
      if (!p) continue;
      state.contactMarks.push({
        x: p.x,
        y: p.y,
        r: state.fingerR,
        load: p.load,
        intent: p.intent,
        material: p.material
      });
    }
  }

  function computeHintKey(state) {
    if (state.bareMode || state.debug.hideWax || !state.wax) return 'bare';
    var ledger = window.DecompApp.Wax.getWaxLedger(state.wax, state.clay);
    if (ledger.brokenEdgeCount === 0 && ledger.damagedEdgeCount === 0) return 'fresh';
    if (state.leftPressStreak >= 3 && ledger.brokenEdgeCount > 0 && ledger.brokenEdgeCount < 28 && ledger.detachedCount === 0) {
      return 'repressLeftTip';
    }
    // Check if any attached face is liftable / hinged
    var hasHinged = false;
    for (var i = 0; i < state.wax.faces.length; i += 1) {
      var f = state.wax.faces[i];
      if (!f.retired && f.mode === 'attached' && f.freeEdgeCount >= 2) {
        hasHinged = true;
        break;
      }
    }
    if (ledger.detachedCount > 0 || ledger.subdivideCount > 0) {
      if (ledger.livePieces > state.wax.primaryCount * 0.45) return 'pieces';
      return 'exposed';
    }
    if (hasHinged) return 'hinged';
    if (ledger.brokenEdgeCount > 0) return 'cracked';
    return 'fresh';
  }

  // Advance exactly ONE fixed physics step (1/60 s)
  function stepFixed(state) {
    var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
    var cfg = state.cfg;
    var dt = cfg.fixedDt;
    var ClayMod = window.DecompApp.Clay;
    var WaxMod = window.DecompApp.Wax;
    var waxActive = Boolean(state.wax && !state.bareMode && !state.debug.hideWax);
    var hasTouch = state.pointerOrder.length > 0;
    var emit = function (ev) { emitEvent(state, ev); };

    var primaryFingerX = 0;
    var primaryFingerY = 0;

    for (var pi = 0; pi < state.pointerOrder.length; pi += 1) {
      var p = state.pointers[state.pointerOrder[pi]];
      if (!p) continue;

      p.holdSec += dt;
      var rampT = smoothstep01(p.holdSec / cfg.forceRampSec);
      p.load = clamp((cfg.basePressForce + (1 - cfg.basePressForce) * rampT) * p.pressureGain, 0, 1.1);

      if (pi === 0) {
        primaryFingerX = p.x;
        primaryFingerY = p.y;
      }

      // Consume queued path segments proportionally (strictly once per segment)
      var segs = p.queue.length > 0 ? p.queue.splice(0, p.queue.length) : [{ x: p.x, y: p.y, dx: 0, dy: 0 }];
      var segDt = dt / segs.length;

      for (var si = 0; si < segs.length; si += 1) {
        var seg = segs[si];
        var segDist = Math.hypot(seg.dx, seg.dy);

        if (p.material === 'table') {
          // Sweeping empty table can still push a loose table wax piece!
          if (waxActive && segDist > 0.001) {
            WaxMod.applyFingerToWax(state.wax, state.clay, cfg, {
              x: seg.x, y: seg.y, dx: seg.dx, dy: seg.dy,
              fingerR: state.fingerR * 0.9, load: p.load * 0.45, dt: segDt
            }, state.rng, emit);
          }
          continue;
        }

        if (waxActive && p.peel && p.intent === 'peel') {
          var detachedNow = WaxMod.peelFaceStep(state.wax, state.clay, p.peel, seg.dx, seg.dy, segDt, emit);
          if (detachedNow && p.peel.faceId >= 0) {
            var pf = state.wax.faces[p.peel.faceId];
            if (pf && pf.mode === 'loose') {
              p.material = 'loose';
            }
          }
          // Light secondary impression on clay underneath free zone
          if (segDist > 0.002) {
            ClayMod.applyFingerPressAndPush(state.clay, cfg, {
              x: seg.x, y: seg.y, dx: seg.dx * 0.25, dy: seg.dy * 0.25,
              fingerR: state.fingerR, load: p.load * 0.35,
              underWaxFn: function (ux, uy) { return WaxMod.getWaxCoverageAt(state.wax, ux, uy); },
              pushStrength: 0.4
            }, segDt);
          }
          continue;
        }

        // Standard press / rub interaction on wax + underlying clay (distributed by coverage!)
        if (waxActive) {
          WaxMod.applyFingerToWax(state.wax, state.clay, cfg, {
            x: seg.x, y: seg.y, dx: seg.dx, dy: seg.dy,
            fingerR: state.fingerR, load: p.load, dt: segDt
          }, state.rng, emit);
        }

        var clayRes = ClayMod.applyFingerPressAndPush(state.clay, cfg, {
          x: seg.x, y: seg.y, dx: seg.dx, dy: seg.dy,
          fingerR: state.fingerR, load: p.load,
          underWaxFn: waxActive ? function (ux, uy) { return WaxMod.getWaxCoverageAt(state.wax, ux, uy); } : null,
          pushStrength: 1.0
        }, segDt);

        if (segDist > 0.004 && clayRes.hitCount > 0) {
          var speedNorm = clamp(segDist / Math.max(0.01, state.fingerR * 0.4), 0, 1);
          var gritRatio = clamp(clayRes.gritHit / 0.0005, 0, 1);
          emitEvent(state, {
            type: 'rub',
            x: seg.x,
            y: seg.y,
            intensity: p.load,
            speed: speedNorm,
            grit: gritRatio
          });
        }
      }
      p.isFirstContact = false;
    }

    // Step clay PBD physics
    ClayMod.step(state.clay, cfg, dt, hasTouch);

    // Step wax shell, fracture, hinges, loose shards & table dust sweep
    if (waxActive) {
      WaxMod.step(state.wax, state.clay, cfg, dt, hasTouch, primaryFingerX, primaryFingerY, state.fingerR, emit);
    }

    // Rebuild heightfield & contour if dirty
    if (state.clay.hfDirty || state.clay.contourDirty) {
      ClayMod.rebuildHeightField(state.clay, cfg);
      state.needsRender = true;
    }

    state.simTime += dt;
    state.totalSteps += 1;
    refreshContactMarks(state);

    var hintKey = computeHintKey(state);
    state.lastHintKey = hintKey;

    var moving = hasTouch || state.clay.maxSpeed > 0.008 || (waxActive && state.wax.hasAnyMotion);
    if (moving) {
      state.needsRender = true;
      state.settledFrames = 0;
    } else {
      state.settledFrames += 1;
    }

    if (t0 > 0 && typeof performance !== 'undefined' && performance.now) {
      state.lastStepMs = performance.now() - t0;
    }
    return moving;
  }

  // Advance by display frame deltaSeconds (strict fixed 1/60s, max 2 steps per frame!)
  function advance(state, deltaSeconds) {
    var cfg = state.cfg;
    var dt = (typeof deltaSeconds === 'number' && isFinite(deltaSeconds) && deltaSeconds > 0) ? deltaSeconds : 0;
    // Drop excess backlog after tab pause / stall (> 0.1s)
    if (dt > 0.1) dt = cfg.fixedDt;
    state.accumulator += dt;
    var steps = 0;
    var maxSteps = cfg.maxStepsPerFrame;
    while (state.accumulator >= cfg.fixedDt - 1e-6 && steps < maxSteps) {
      stepFixed(state);
      state.accumulator -= cfg.fixedDt;
      steps += 1;
    }
    if (steps >= maxSteps && state.accumulator > cfg.fixedDt) {
      state.accumulator = cfg.fixedDt * 0.5;
    }
    return steps;
  }

  // Rigid whole-toy translation (for Stage 2 invariance verification)
  function translateAll(state, dx, dy) {
    window.DecompApp.Clay.translateAll(state.clay, dx, dy);
    if (state.wax) {
      for (var i = 0; i < state.wax.faces.length; i += 1) {
        var f = state.wax.faces[i];
        if (f.retired) continue;
        f.tx += dx;
        f.ty += dy;
        f.cx += dx;
        f.cy += dy;
        window.DecompApp.Wax.updateFaceWorldPts(f);
      }
    }
    window.DecompApp.Clay.rebuildHeightField(state.clay, state.cfg);
    state.needsRender = true;
  }

  function getSnapshot(state) {
    var clayStats = window.DecompApp.Clay.getClayStats(state.clay);
    var waxLedger = state.wax ? window.DecompApp.Wax.getWaxLedger(state.wax, state.clay) : null;
    return {
      seed: state.seed,
      bareMode: state.bareMode,
      simTime: state.simTime,
      totalSteps: state.totalSteps,
      activePointers: state.pointerOrder.length,
      hintKey: state.lastHintKey,
      eventCounts: {
        press: state.eventCounts.press,
        crack: state.eventCounts.crack,
        peel: state.eventCounts.peel,
        detach: state.eventCounts.detach,
        subdivide: state.eventCounts.subdivide,
        crumble: state.eventCounts.crumble,
        rub: state.eventCounts.rub
      },
      clay: clayStats,
      wax: waxLedger,
      lastStepMs: state.lastStepMs
    };
  }

  // Normalized world-space input wrappers (for deterministic trajectory replay tests)
  function replayDown(state, id, wx, wy, pressure) {
    return pointerDown(state, id, state.centerX + wx * state.R, state.centerY + wy * state.R, pressure, state.simTime * 1000);
  }
  function replayMove(state, id, wx, wy, pressure) {
    return pointerMove(state, id, state.centerX + wx * state.R, state.centerY + wy * state.R, pressure, state.simTime * 1000);
  }
  function replayUp(state, id) {
    return pointerUp(state, id);
  }

  window.DecompApp.Physics = {
    createState: createState,
    resetState: resetState,
    setLayout: setLayout,
    toWorld: toWorld,
    pointerDown: pointerDown,
    pointerMove: pointerMove,
    pointerUp: pointerUp,
    cancelAllPointers: cancelAllPointers,
    stepFixed: stepFixed,
    advance: advance,
    drainAudioEvents: drainAudioEvents,
    translateAll: translateAll,
    getSnapshot: getSnapshot,
    replayDown: replayDown,
    replayMove: replayMove,
    replayUp: replayUp
  };
})();
