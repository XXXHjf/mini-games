(function () {
  'use strict';

  if (!window.DecompApp) {
    window.DecompApp = {};
  }

  var NODE_COUNT = 28;
  var TWO_PI = Math.PI * 2;

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function getShapeFactor(angle, shape) {
    var s = Math.sin(angle);
    var c = Math.cos(angle);
    if (shape === 'puff') {
      return 0.96 + 0.055 * Math.cos(angle * 6) + 0.03 * s;
    }
    if (shape === 'drop') {
      var topPinch = s < 0 ? Math.pow(-s, 2.2) * 0.1 : 0;
      var botWide = s > 0 ? Math.pow(s, 1.5) * 0.08 : 0;
      return 0.92 + botWide - topPinch + 0.06 * c * c;
    }
    if (shape === 'cloud') {
      return 0.92 + 0.075 * Math.cos(angle * 5 - Math.PI / 2) + 0.05 * c * c;
    }
    if (shape === 'cat') {
      var earL = Math.exp(-Math.pow((angle - (-2.28)), 2) / 0.065) * 0.23;
      var earR = Math.exp(-Math.pow((angle - (-0.86)), 2) / 0.065) * 0.23;
      var earLWrap = Math.exp(-Math.pow((angle - (TWO_PI - 2.28)), 2) / 0.065) * 0.23;
      var earRWrap = Math.exp(-Math.pow((angle - (TWO_PI - 0.86)), 2) / 0.065) * 0.23;
      return 0.9 + 0.065 * c * c + 0.04 * (s > 0 ? s : 0) + Math.max(earL, earLWrap) + Math.max(earR, earRWrap);
    }
    if (shape === 'bunny') {
      var bEarL = Math.exp(-Math.pow(angle - (-2.05), 2) / 0.048) * 0.34;
      var bEarR = Math.exp(-Math.pow(angle - (-1.09), 2) / 0.048) * 0.34;
      var bEarLWrap = Math.exp(-Math.pow(angle - (TWO_PI - 2.05), 2) / 0.048) * 0.34;
      var bEarRWrap = Math.exp(-Math.pow(angle - (TWO_PI - 1.09), 2) / 0.048) * 0.34;
      return 0.86 + 0.07 * c * c + 0.04 * (s > 0 ? s : 0) + Math.max(bEarL, bEarLWrap) + Math.max(bEarR, bEarRWrap);
    }
    if (shape === 'pudding') {
      var flatTop = s < -0.55 ? (s + 0.55) * 0.28 : 0;
      var baseFlare = s > 0.2 ? Math.pow(s - 0.2, 1.3) * 0.16 : 0;
      return 0.95 + flatTop + baseFlare + 0.055 * Math.cos(angle * 4);
    }
    if (shape === 'starcloud') {
      return 0.93 + 0.095 * Math.cos(angle * 5 - Math.PI / 2) + 0.03 * Math.cos(angle * 10);
    }
    // default 'bun' plump rounded mochi
    return 0.94 + 0.07 * c * c + 0.04 * (s > 0 ? Math.sin(angle) : -0.18 * Math.pow(-s, 2));
  }

  function createCrackLines(seedCount) {
    var lines = [];
    var count = seedCount || 5;
    for (var i = 0; i < count; i += 1) {
      var baseAngle = (i / count) * TWO_PI + (Math.random() - 0.5) * 0.5;
      var segs = [];
      var r = 0.08 + Math.random() * 0.1;
      var a = baseAngle;
      segs.push({ r: r, a: a });
      var steps = 4 + Math.floor(Math.random() * 2);
      for (var s = 0; s < steps; s += 1) {
        r += 0.16 + Math.random() * 0.1;
        a += (Math.random() - 0.5) * 0.42;
        segs.push({ r: Math.min(r, 0.96), a: a });
      }
      var branch = null;
      if (i % 2 === 0) {
        var pivot = segs[1];
        var bDir = (Math.random() > 0.5 ? 1 : -1) * (0.45 + Math.random() * 0.35);
        branch = [
          { r: pivot.r, a: pivot.a },
          { r: Math.min(pivot.r + 0.22, 0.88), a: pivot.a + bDir },
          { r: Math.min(pivot.r + 0.4, 0.95), a: pivot.a + bDir * 1.15 }
        ];
      }
      lines.push({ segs: segs, branch: branch });
    }
    return lines;
  }

  function createTextureDots(count) {
    var dots = [];
    for (var i = 0; i < count; i += 1) {
      var a = Math.random() * TWO_PI;
      var d = Math.sqrt(Math.random()) * 0.78;
      dots.push({
        x: Math.cos(a) * d,
        y: Math.sin(a) * d,
        r: 0.015 + Math.random() * 0.036,
        alpha: 0.35 + Math.random() * 0.55,
        phase: Math.random() * TWO_PI,
        kind: i % 4
      });
    }
    return dots;
  }

  function createState(item) {
    var disp = [];
    var vel = [];
    var angles = [];
    var rest = [];
    for (var i = 0; i < NODE_COUNT; i += 1) {
      var angle = (i / NODE_COUNT) * TWO_PI;
      angles.push(angle);
      rest.push(getShapeFactor(angle, item.shape));
      disp.push(0);
      vel.push(0);
    }
    return {
      item: item,
      time: 0,
      baseRadius: 112,
      centerX: 195,
      centerY: 320,
      angles: angles,
      rest: rest,
      disp: disp,
      vel: vel,
      offsetX: 0,
      offsetY: 0,
      offVx: 0,
      offVy: 0,
      squashX: 1,
      squashY: 1,
      squashVx: 0,
      squashVy: 0,
      pointerActive: false,
      pointerId: null,
      pointerX: 0,
      pointerY: 0,
      pointerStartX: 0,
      pointerStartY: 0,
      prevPointerX: 0,
      prevPointerY: 0,
      pointerInside: false,
      pointerHoldTime: 0,
      squeezeDepth: 0,
      peakSqueeze: 0,
      dentAngle: 0,
      dentStrength: 0,
      shellState: item.hasShell ? 'intact' : 'none',
      shellStress: 0,
      shellStage: 0,
      shellRegrowTimer: 0,
      shellRegrow: 1,
      crackLines: createCrackLines(5),
      textureDots: createTextureDots(24),
      shards: [],
      sparkles: [],
      ripples: [],
      popups: [],
      shake: 0,
      blinkTimer: 2.2 + Math.random() * 2.5,
      blinkAmount: 0,
      hitPulse: 0,
      unlockBurst: 0
    };
  }

  function applyItem(state, item) {
    state.item = item;
    for (var i = 0; i < NODE_COUNT; i += 1) {
      state.rest[i] = getShapeFactor(state.angles[i], item.shape);
      state.vel[i] += (Math.random() - 0.5) * 0.25;
    }
    state.squashX = 1.18;
    state.squashY = 0.84;
    state.squashVx = 0;
    state.squashVy = 0;
    state.shellState = item.hasShell ? 'intact' : 'none';
    state.shellStress = 0;
    state.shellStage = 0;
    state.shellRegrowTimer = 0;
    state.shellRegrow = 1;
    state.crackLines = createCrackLines(5);
    state.hitPulse = 0.85;
    spawnSparkles(state, state.centerX, state.centerY, 10, item.accent);
  }

  function setLayout(state, width, height) {
    state.centerX = width * 0.5;
    state.centerY = height * 0.5;
    var minDim = Math.min(width * 0.88, height * 0.74);
    state.baseRadius = clamp(minDim * 0.39, 92, 158);
  }

  function angleDiff(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= TWO_PI;
    while (d < -Math.PI) d += TWO_PI;
    return d;
  }

  function spawnRipple(state, x, y, color) {
    state.ripples.push({
      x: x,
      y: y,
      r: 8,
      maxR: state.baseRadius * 0.92,
      alpha: 0.7,
      color: color || state.item.rimColor
    });
    if (state.ripples.length > 8) {
      state.ripples.shift();
    }
  }

  function spawnPopup(state, x, y, text, color) {
    if (text === '脆裂!') {
      for (var i = state.popups.length - 1; i >= 0; i -= 1) {
        if (state.popups[i].text === '咔嚓!') {
          state.popups.splice(i, 1);
        }
      }
    }
    var safeY = Math.min(y, state.centerY - state.baseRadius * 0.72);
    for (var j = 0; j < state.popups.length; j += 1) {
      if (Math.abs(state.popups[j].y - safeY) < 30) {
        safeY = state.popups[j].y - 34;
      }
    }
    state.popups.push({
      x: clamp(x, 60, state.centerX * 2 - 60),
      y: clamp(safeY, 44, state.centerY * 2 - 50),
      vy: -56,
      text: text,
      color: color || state.item.ink,
      life: 0.88,
      maxLife: 0.88,
      scale: 0.72
    });
    if (state.popups.length > 5) {
      state.popups.shift();
    }
  }

  function spawnSparkles(state, x, y, count, color) {
    for (var i = 0; i < count; i += 1) {
      var a = Math.random() * TWO_PI;
      var spd = 70 + Math.random() * 190;
      state.sparkles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        size: 3 + Math.random() * 5,
        life: 0.55 + Math.random() * 0.38,
        maxLife: 0.85,
        color: color || '#FFFFFF',
        rot: Math.random() * TWO_PI,
        vrot: (Math.random() - 0.5) * 9
      });
    }
    if (state.sparkles.length > 64) {
      state.sparkles.splice(0, state.sparkles.length - 64);
    }
  }

  function shatterShell(state, originX, originY) {
    if (state.shellState === 'broken' || !state.item.hasShell) return false;
    state.shellState = 'broken';
    state.shellStress = 1;
    state.shellStage = 3;
    state.shellRegrowTimer = 2.7;
    state.shellRegrow = 0;
    state.shake = Math.max(state.shake, 9.5);
    state.hitPulse = 1;
    state.squashX = 1.16;
    state.squashY = 0.86;

    var colors = state.item.shardColors || ['#FFFFFF'];
    var cx = state.centerX + state.offsetX;
    var cy = state.centerY + state.offsetY;
    var shardCount = 16;
    for (var i = 0; i < shardCount; i += 1) {
      var a = (i / shardCount) * TWO_PI + (Math.random() - 0.5) * 0.35;
      var dist = state.baseRadius * (0.28 + Math.random() * 0.52);
      var sx = cx + Math.cos(a) * dist;
      var sy = cy + Math.sin(a) * dist;
      var speed = 150 + Math.random() * 240;
      var w = 10 + Math.random() * 14;
      var h = 7 + Math.random() * 11;
      state.shards.push({
        x: sx,
        y: sy,
        vx: Math.cos(a) * speed + (sx - originX) * 0.9,
        vy: Math.sin(a) * speed - (110 + Math.random() * 130),
        rot: Math.random() * TWO_PI,
        vrot: (Math.random() - 0.5) * 14,
        pts: [
          { x: -w * 0.5, y: -h * 0.3 },
          { x: w * 0.12, y: -h * 0.6 },
          { x: w * 0.55, y: h * 0.08 },
          { x: -w * 0.1, y: h * 0.55 }
        ],
        color: colors[i % colors.length],
        edge: state.item.shellEdge || 'rgba(255,255,255,0.9)',
        life: 0.95 + Math.random() * 0.45,
        maxLife: 1.35
      });
    }
    spawnSparkles(state, originX, originY, 14, '#FFFFFF');
    spawnRipple(state, originX, originY, state.item.shellEdge);
    spawnPopup(state, originX, originY - 28, '脆裂!', state.item.ink);
    return true;
  }

  function applyImpulse(state, clientX, clientY, strength) {
    var cx = state.centerX + state.offsetX;
    var cy = state.centerY + state.offsetY;
    var dx = clientX - cx;
    var dy = clientY - cy;
    var dist = Math.hypot(dx, dy);
    var hitAngle = dist > 4 ? Math.atan2(dy, dx) : Math.PI * 0.5;
    state.dentAngle = hitAngle;
    state.dentStrength = clamp(strength, 0.2, 1.0);

    for (var i = 0; i < NODE_COUNT; i += 1) {
      var d = angleDiff(state.angles[i], hitAngle);
      var dent = Math.exp(-(d * d) / 0.42);
      var bulge = Math.exp(-Math.pow(Math.abs(d) - 1.55, 2) / 0.55) * 0.42;
      state.vel[i] += (-dent * 2.55 + bulge * 1.45) * strength;
    }
    state.squashVx += strength * 1.1;
    state.squashVy -= strength * 1.5;
    state.hitPulse = Math.max(state.hitPulse, clamp(strength * 0.75, 0.2, 1));
  }

  function pointerDown(state, pointerId, x, y) {
    var cx = state.centerX + state.offsetX;
    var cy = state.centerY + state.offsetY;
    var dist = Math.hypot(x - cx, y - cy);
    var inside = dist <= state.baseRadius * 1.28;

    state.pointerActive = true;
    state.pointerId = pointerId;
    state.pointerX = x;
    state.pointerY = y;
    state.pointerStartX = x;
    state.pointerStartY = y;
    state.prevPointerX = x;
    state.prevPointerY = y;
    state.pointerInside = inside;
    state.pointerHoldTime = 0;
    state.peakSqueeze = 0;

    if (!inside) {
      return { inside: false, intensity: 0, crackedStage: 0, shattered: false };
    }

    var centerRatio = clamp(1 - dist / (state.baseRadius * 1.3), 0.25, 1);
    var intensity = clamp(0.42 + centerRatio * 0.58, 0.42, 1);
    applyImpulse(state, x, y, intensity);
    spawnRipple(state, x, y, state.item.rimColor);
    spawnSparkles(state, x, y, 4, '#FFFFFF');

    var result = {
      inside: true,
      intensity: intensity,
      crackedStage: 0,
      shattered: false
    };

    if (state.item.hasShell && state.shellState !== 'broken') {
      var stressAdd = (0.3 + intensity * 0.2) / (state.item.shellStrength || 0.7);
      var prevStage = state.shellStage;
      state.shellStress = clamp(state.shellStress + stressAdd, 0, 1);
      if (state.shellStress >= 1) {
        result.shattered = shatterShell(state, x, y);
      } else {
        if (state.shellStress >= 0.68) state.shellStage = 2;
        else if (state.shellStress >= 0.34) state.shellStage = 1;
        if (state.shellStage > prevStage) {
          state.shellState = 'cracked';
          result.crackedStage = state.shellStage;
          spawnPopup(state, x, y - 24, '咔嚓!', state.item.ink);
          spawnSparkles(state, x, y, 5, state.item.shellEdge);
        }
      }
    }

    return result;
  }

  function pointerMove(state, pointerId, x, y) {
    if (!state.pointerActive || state.pointerId !== pointerId) {
      return { moved: false, speed: 0, intensity: 0, crackedStage: 0, shattered: false };
    }
    var dx = x - state.prevPointerX;
    var dy = y - state.prevPointerY;
    var stepDist = Math.hypot(dx, dy);
    state.prevPointerX = state.pointerX;
    state.prevPointerY = state.pointerY;
    state.pointerX = x;
    state.pointerY = y;

    var cx = state.centerX;
    var cy = state.centerY;
    var dragX = x - state.pointerStartX;
    var dragY = y - state.pointerStartY;
    var pullDist = Math.hypot(x - cx, y - cy);

    if (!state.pointerInside && pullDist <= state.baseRadius * 1.15) {
      state.pointerInside = true;
      state.pointerStartX = x;
      state.pointerStartY = y;
    }

    if (!state.pointerInside) {
      return { moved: false, speed: 0, intensity: 0, crackedStage: 0, shattered: false };
    }

    var speed = clamp(stepDist / 28, 0, 1);
    var intensity = clamp(state.squeezeDepth * 0.65 + speed * 0.55, 0, 1);
    state.offVx += dx * 2.4;
    state.offVy += dy * 2.4;

    var maxDrag = state.baseRadius * 0.34;
    var targetOX = clamp(dragX * 0.34, -maxDrag, maxDrag);
    var targetOY = clamp(dragY * 0.34, -maxDrag, maxDrag);
    state.offsetX += (targetOX - state.offsetX) * 0.28;
    state.offsetY += (targetOY - state.offsetY) * 0.28;

    var result = {
      moved: stepDist > 1.5,
      speed: speed,
      intensity: intensity,
      crackedStage: 0,
      shattered: false
    };

    if (state.item.hasShell && state.shellState !== 'broken' && stepDist > 1.2) {
      var prevStage = state.shellStage;
      state.shellStress = clamp(state.shellStress + (stepDist * 0.0052) / (state.item.shellStrength || 0.7), 0, 1);
      if (state.shellStress >= 1) {
        result.shattered = shatterShell(state, x, y);
      } else {
        if (state.shellStress >= 0.68) state.shellStage = 2;
        else if (state.shellStress >= 0.34) state.shellStage = 1;
        if (state.shellStage > prevStage) {
          state.shellState = 'cracked';
          result.crackedStage = state.shellStage;
          spawnSparkles(state, x, y, 4, state.item.shellEdge);
        }
      }
    }

    return result;
  }

  function pointerUp(state, pointerId) {
    if (!state.pointerActive || (pointerId !== null && state.pointerId !== pointerId)) {
      return { released: false, peak: 0 };
    }
    var peak = state.peakSqueeze;
    var wasInside = state.pointerInside;
    state.pointerActive = false;
    state.pointerId = null;
    state.pointerInside = false;
    state.pointerHoldTime = 0;

    if (wasInside && peak > 0.25) {
      state.squashVx += peak * 1.4;
      state.squashVy -= peak * 0.9;
    }
    return { released: wasInside, peak: peak };
  }

  function step(state, dtRaw) {
    var dt = clamp(dtRaw, 0.001, 0.04);
    state.time += dt;

    // Blink animation
    state.blinkTimer -= dt;
    if (state.blinkTimer <= 0) {
      state.blinkTimer = 2.4 + Math.random() * 3.1;
      state.blinkAmount = 1;
    }
    if (state.blinkAmount > 0) {
      state.blinkAmount = Math.max(0, state.blinkAmount - dt * 5.6);
    }

    if (state.hitPulse > 0) state.hitPulse = Math.max(0, state.hitPulse - dt * 2.8);
    if (state.unlockBurst > 0) state.unlockBurst = Math.max(0, state.unlockBurst - dt * 1.4);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 28);

    // Continuous pressure while holding down
    var targetSquashX = 1 + Math.sin(state.time * 2.1) * 0.018;
    var targetSquashY = 1 - Math.sin(state.time * 2.1) * 0.02;
    var holdResult = { crackedStage: 0, shattered: false };

    if (state.pointerActive && state.pointerInside) {
      state.pointerHoldTime += dt;
      var cx = state.centerX + state.offsetX;
      var cy = state.centerY + state.offsetY;
      var dx = state.pointerX - cx;
      var dy = state.pointerY - cy;
      var dist = Math.hypot(dx, dy);
      var hitAngle = dist > 4 ? Math.atan2(dy, dx) : Math.PI * 0.5;
      var depth = clamp(0.42 + state.pointerHoldTime * 0.72 + (1 - clamp(dist / (state.baseRadius * 1.25), 0, 1)) * 0.3, 0.2, 1.0);

      state.squeezeDepth += (depth - state.squeezeDepth) * clamp(dt * 12, 0, 1);
      state.peakSqueeze = Math.max(state.peakSqueeze, state.squeezeDepth);
      state.dentAngle = hitAngle;
      state.dentStrength = state.squeezeDepth;

      targetSquashX = 1 + state.squeezeDepth * 0.16;
      targetSquashY = 1 - state.squeezeDepth * 0.15;

      for (var n = 0; n < NODE_COUNT; n += 1) {
        var diff = angleDiff(state.angles[n], hitAngle);
        var push = Math.exp(-(diff * diff) / 0.38) * (-0.28 * state.squeezeDepth);
        var bulge = Math.exp(-Math.pow(Math.abs(diff) - 1.56, 2) / 0.55) * (0.14 * state.squeezeDepth);
        state.vel[n] += (push + bulge - state.disp[n]) * 28 * dt;
      }

      if (state.item.hasShell && state.shellState !== 'broken') {
        var prevStage = state.shellStage;
        state.shellStress = clamp(state.shellStress + (dt * 0.42) / (state.item.shellStrength || 0.7), 0, 1);
        if (state.shellStress >= 1) {
          holdResult.shattered = shatterShell(state, state.pointerX, state.pointerY);
        } else {
          if (state.shellStress >= 0.68) state.shellStage = 2;
          else if (state.shellStress >= 0.34) state.shellStage = 1;
          if (state.shellStage > prevStage) {
            state.shellState = 'cracked';
            holdResult.crackedStage = state.shellStage;
            spawnSparkles(state, state.pointerX, state.pointerY, 4, state.item.shellEdge);
          }
        }
      }
    } else {
      state.squeezeDepth *= Math.pow(0.08, dt);
      state.dentStrength *= Math.pow(0.08, dt);
    }

    // Shell regrow timer
    if (state.item.hasShell && state.shellState === 'broken') {
      state.shellRegrowTimer -= dt;
      if (state.shellRegrowTimer <= 0) {
        state.shellState = 'intact';
        state.shellStress = 0;
        state.shellStage = 0;
        state.crackLines = createCrackLines(5);
        state.shellRegrow = 0.05;
        spawnSparkles(state, state.centerX, state.centerY - state.baseRadius * 0.25, 7, state.item.shellEdge);
      }
    } else if (state.shellRegrow < 1) {
      state.shellRegrow = Math.min(1, state.shellRegrow + dt * 2.2);
    }

    // Soft-body ring spring integration with neighbor coupling
    var k = 74 * (state.item.stiffness || 1);
    var dampingPow = Math.pow(clamp(state.item.damping || 0.88, 0.72, 0.96), dt * 60);
    var neighborK = 36;
    var nextVel = state.vel.slice();
    var i;

    for (i = 0; i < NODE_COUNT; i += 1) {
      var prev = (i + NODE_COUNT - 1) % NODE_COUNT;
      var next = (i + 1) % NODE_COUNT;
      var restForce = -k * state.disp[i];
      var neighForce = neighborK * ((state.disp[prev] + state.disp[next]) * 0.5 - state.disp[i]);
      nextVel[i] += (restForce + neighForce) * dt;
    }

    for (i = 0; i < NODE_COUNT; i += 1) {
      state.vel[i] = nextVel[i] * dampingPow;
      state.disp[i] = clamp(state.disp[i] + state.vel[i] * dt, -0.34, 0.24);
    }

    // Squash & stretch spring
    var sqK = 88;
    state.squashVx = (state.squashVx + (targetSquashX - state.squashX) * sqK * dt) * Math.pow(0.84, dt * 60);
    state.squashVy = (state.squashVy + (targetSquashY - state.squashY) * sqK * dt) * Math.pow(0.84, dt * 60);
    state.squashX = clamp(state.squashX + state.squashVx * dt, 0.76, 1.32);
    state.squashY = clamp(state.squashY + state.squashVy * dt, 0.72, 1.28);

    // Whole body drag spring back
    var pullBackK = state.pointerActive && state.pointerInside ? 24 : 58;
    state.offVx = (state.offVx - state.offsetX * pullBackK * dt) * Math.pow(0.82, dt * 60);
    state.offVy = (state.offVy - state.offsetY * pullBackK * dt) * Math.pow(0.82, dt * 60);
    state.offsetX = clamp(state.offsetX + state.offVx * dt, -state.baseRadius * 0.45, state.baseRadius * 0.45);
    state.offsetY = clamp(state.offsetY + state.offVy * dt, -state.baseRadius * 0.45, state.baseRadius * 0.45);

    // Shards
    for (i = state.shards.length - 1; i >= 0; i -= 1) {
      var sh = state.shards[i];
      sh.life -= dt;
      if (sh.life <= 0) {
        state.shards.splice(i, 1);
      } else {
        sh.vy += 680 * dt;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.rot += sh.vrot * dt;
      }
    }

    // Sparkles
    for (i = state.sparkles.length - 1; i >= 0; i -= 1) {
      var sp = state.sparkles[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        state.sparkles.splice(i, 1);
      } else {
        sp.vy += 120 * dt;
        sp.vx *= Math.pow(0.4, dt);
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.rot += sp.vrot * dt;
      }
    }

    // Ripples
    for (i = state.ripples.length - 1; i >= 0; i -= 1) {
      var rp = state.ripples[i];
      rp.r += (rp.maxR - rp.r) * clamp(dt * 8, 0, 1);
      rp.alpha -= dt * 1.9;
      if (rp.alpha <= 0) state.ripples.splice(i, 1);
    }

    // Popups
    for (i = state.popups.length - 1; i >= 0; i -= 1) {
      var pp = state.popups[i];
      pp.life -= dt;
      if (pp.life <= 0) {
        state.popups.splice(i, 1);
      } else {
        pp.y += pp.vy * dt;
        pp.vy *= Math.pow(0.35, dt);
        pp.scale += (1 - pp.scale) * clamp(dt * 14, 0, 1);
      }
    }

    return holdResult;
  }

  window.DecompApp.Physics = {
    NODE_COUNT: NODE_COUNT,
    getShapeFactor: getShapeFactor,
    createState: createState,
    createTextureDots: createTextureDots,
    applyItem: applyItem,
    setLayout: setLayout,
    pointerDown: pointerDown,
    pointerMove: pointerMove,
    pointerUp: pointerUp,
    shatterShell: shatterShell,
    spawnSparkles: spawnSparkles,
    spawnPopup: spawnPopup,
    step: step
  };
})();
