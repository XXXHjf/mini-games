(function () {
  'use strict';

  if (!window.DecompApp) {
    window.DecompApp = {};
  }

  var OUTER_COUNT = 40;
  var INNER_COUNT = 16;
  var SUBSTEPS = 3;
  var TWO_PI = Math.PI * 2;
  var SHATTER_DURATION = 0.72;
  var COALESCE_DURATION = 1.12;

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function wrapAngle(a) {
    var r = a % TWO_PI;
    if (r < 0) r += TWO_PI;
    return r;
  }

  function angleDiff(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= TWO_PI;
    while (d < -Math.PI) d += TWO_PI;
    return d;
  }

  function getShapeFactor(angle, shape) {
    var a = angle;
    var s = Math.sin(a);
    var c = Math.cos(a);
    if (shape === 'puff') {
      return 0.96 + 0.062 * Math.cos(a * 6) + 0.032 * s;
    }
    if (shape === 'drop') {
      var topPinch = s < 0 ? Math.pow(-s, 2.0) * 0.14 : 0;
      var botWide = s > 0 ? Math.pow(s, 1.35) * 0.1 : 0;
      return 0.91 + botWide - topPinch + 0.065 * c * c;
    }
    if (shape === 'cloud') {
      return 0.91 + 0.088 * Math.cos(a * 5 - Math.PI / 2) + 0.055 * c * c;
    }
    if (shape === 'cat') {
      var earL = Math.exp(-Math.pow(angleDiff(a, -2.26), 2) / 0.058) * 0.27;
      var earR = Math.exp(-Math.pow(angleDiff(a, -0.88), 2) / 0.058) * 0.27;
      var cheekW = 0.075 * c * c;
      return 0.89 + cheekW + 0.045 * (s > 0 ? s : 0) + earL + earR;
    }
    if (shape === 'bunny') {
      var bEarL = Math.exp(-Math.pow(angleDiff(a, -2.04), 2) / 0.044) * 0.39;
      var bEarR = Math.exp(-Math.pow(angleDiff(a, -1.1), 2) / 0.044) * 0.39;
      return 0.84 + 0.075 * c * c + 0.045 * (s > 0 ? s : 0) + bEarL + bEarR;
    }
    if (shape === 'pudding') {
      // Cute plump flat-topped wide-skirted pudding cup silhouette
      var flatTop = s < -0.45 ? (s + 0.45) * 0.36 : 0;
      var skirtFlare = s > 0 ? Math.pow(s, 0.9) * 0.14 * (0.45 + 0.55 * c * c) : 0;
      return 0.94 + flatTop + skirtFlare + 0.065 * c * c;
    }
    if (shape === 'starcloud') {
      // Upright star cloud (peak at top -PI/2, two soft lower lobes)
      return 0.91 + 0.115 * Math.cos(a * 5 + Math.PI / 2) + 0.028 * Math.cos(a * 10);
    }
    // default 'bun': plump white peach mochi with subtle peach peak & soft rounded cheeks
    var peak = Math.exp(-Math.pow(angleDiff(a, -Math.PI * 0.5), 2) / 0.16) * 0.085;
    var flatBottom = s > 0.65 ? -Math.pow(s - 0.65, 1.6) * 0.16 : 0;
    return 0.93 + 0.085 * c * c + 0.035 * (s > 0 ? s : 0) + peak + flatBottom;
  }

  function computeSignedArea(nodes) {
    var len = nodes.length;
    var sum = 0;
    for (var i = 0; i < len; i += 1) {
      var a = nodes[i];
      var b = nodes[(i + 1) % len];
      sum += a.x * b.y - b.x * a.y;
    }
    return sum * 0.5;
  }

  function buildMeshNodes(shape) {
    var outer = [];
    var inner = [];
    var i;
    var angle;
    var rf;
    var rx;
    var ry;
    for (i = 0; i < OUTER_COUNT; i += 1) {
      angle = (i / OUTER_COUNT) * TWO_PI;
      rf = getShapeFactor(angle, shape);
      rx = Math.cos(angle) * rf;
      ry = Math.sin(angle) * rf;
      outer.push({
        angle: angle,
        restR: rf,
        restX: rx,
        restY: ry,
        x: rx,
        y: ry,
        vx: 0,
        vy: 0
      });
    }
    for (i = 0; i < INNER_COUNT; i += 1) {
      angle = (i / INNER_COUNT) * TWO_PI;
      rf = getShapeFactor(angle, shape) * 0.54;
      rx = Math.cos(angle) * rf;
      ry = Math.sin(angle) * rf;
      inner.push({
        angle: angle,
        restR: rf,
        restX: rx,
        restY: ry,
        x: rx,
        y: ry,
        vx: 0,
        vy: 0
      });
    }

    var outerEdgeRest = [];
    var outerBendRest = [];
    for (i = 0; i < OUTER_COUNT; i += 1) {
      var n1 = outer[(i + 1) % OUTER_COUNT];
      var n2 = outer[(i + 2) % OUTER_COUNT];
      outerEdgeRest.push(Math.hypot(n1.restX - outer[i].restX, n1.restY - outer[i].restY));
      outerBendRest.push(Math.hypot(n2.restX - outer[i].restX, n2.restY - outer[i].restY));
    }

    var innerEdgeRest = [];
    for (i = 0; i < INNER_COUNT; i += 1) {
      var in1 = inner[(i + 1) % INNER_COUNT];
      innerEdgeRest.push(Math.hypot(in1.restX - inner[i].restX, in1.restY - inner[i].restY));
    }

    var radialLinks = [];
    for (i = 0; i < OUTER_COUNT; i += 1) {
      var innerIdx = Math.floor((i / OUTER_COUNT) * INNER_COUNT) % INNER_COUNT;
      var innerNextIdx = (innerIdx + 1) % INNER_COUNT;
      var oa = outer[i];
      var ia = inner[innerIdx];
      var ib = inner[innerNextIdx];
      radialLinks.push({
        outerIdx: i,
        innerA: innerIdx,
        restA: Math.hypot(oa.restX - ia.restX, oa.restY - ia.restY),
        innerB: innerNextIdx,
        restB: Math.hypot(oa.restX - ib.restX, oa.restY - ib.restY)
      });
    }

    return {
      outer: outer,
      inner: inner,
      outerEdgeRest: outerEdgeRest,
      outerBendRest: outerBendRest,
      innerEdgeRest: innerEdgeRest,
      radialLinks: radialLinks,
      restArea: Math.abs(computeSignedArea(outer))
    };
  }

  function createCrackLines(seedCount, originX, originY) {
    var lines = [];
    var count = seedCount || 6;
    var ox = clamp(originX || 0, -0.58, 0.58);
    var oy = clamp(originY || 0, -0.58, 0.58);
    for (var i = 0; i < count; i += 1) {
      var baseAngle = (i / count) * TWO_PI + (Math.random() - 0.5) * 0.44;
      var segs = [{ x: ox, y: oy }];
      var dist = 0.08;
      var a = baseAngle;
      var steps = 4 + Math.floor(Math.random() * 2);
      for (var s = 0; s < steps; s += 1) {
        dist += 0.16 + Math.random() * 0.14;
        a += (Math.random() - 0.5) * 0.46;
        var px = ox + Math.cos(a) * dist;
        var py = oy + Math.sin(a) * dist;
        var rad = Math.hypot(px, py);
        if (rad > 0.98) {
          px = (px / rad) * 0.98;
          py = (py / rad) * 0.98;
        }
        segs.push({ x: px, y: py });
        if (rad > 0.96) break;
      }
      var branch = null;
      if (segs.length >= 3 && i % 2 === 0) {
        var pivot = segs[1];
        var bDir = (Math.random() > 0.5 ? 1 : -1) * (0.48 + Math.random() * 0.42);
        var ba = baseAngle + bDir;
        var p1x = pivot.x + Math.cos(ba) * 0.22;
        var p1y = pivot.y + Math.sin(ba) * 0.22;
        var p2x = p1x + Math.cos(ba + bDir * 0.35) * 0.22;
        var p2y = p1y + Math.sin(ba + bDir * 0.35) * 0.22;
        branch = [
          { x: pivot.x, y: pivot.y },
          { x: p1x, y: p1y },
          { x: p2x, y: p2y }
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
        r: 0.016 + Math.random() * 0.04,
        alpha: 0.38 + Math.random() * 0.54,
        phase: Math.random() * TWO_PI,
        depth: i % 3 === 0 ? 0.55 : 0.9,
        kind: i % 4
      });
    }
    return dots;
  }

  function syncLegacyArrays(state) {
    var i;
    for (i = 0; i < OUTER_COUNT; i += 1) {
      var n = state.outer[i];
      var r = Math.hypot(n.x, n.y);
      state.angles[i] = n.angle;
      state.rest[i] = n.restR;
      state.disp[i] = r - n.restR;
      state.vel[i] = (n.x * n.vx + n.y * n.vy) / Math.max(0.25, r);
    }
  }

  function createState(item) {
    var mesh = buildMeshNodes(item.shape);
    var angles = [];
    var rest = [];
    var disp = [];
    var vel = [];
    for (var i = 0; i < OUTER_COUNT; i += 1) {
      angles.push(mesh.outer[i].angle);
      rest.push(mesh.outer[i].restR);
      disp.push(0);
      vel.push(0);
    }
    return {
      item: item,
      time: 0,
      baseRadius: 112,
      centerX: 195,
      centerY: 320,
      viewW: 390,
      viewH: 640,
      outer: mesh.outer,
      inner: mesh.inner,
      outerEdgeRest: mesh.outerEdgeRest,
      outerBendRest: mesh.outerBendRest,
      innerEdgeRest: mesh.innerEdgeRest,
      radialLinks: mesh.radialLinks,
      restArea: mesh.restArea,
      coreX: 0,
      coreY: 0,
      coreVx: 0,
      coreVy: 0,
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
      dentAngle: Math.PI * 0.5,
      dentStrength: 0,
      dentX: 0,
      dentY: 0,
      dentDepth: 0,
      dentRadius: 0.34,
      memoryDents: [],
      shellState: item.hasShell ? 'intact' : 'none',
      shellStress: 0,
      shellStage: 0,
      shellRegrowTimer: 0,
      shellRegrow: 1,
      crackOriginX: 0,
      crackOriginY: 0,
      crackSeeded: false,
      crackLines: createCrackLines(6, 0, 0),
      burstPhase: 'whole',
      burstStress: 0,
      burstTimer: 0,
      coalesceProgress: 0,
      coreScale: 1,
      coreScaleVel: 0,
      burstBlobs: [],
      burstDroplets: [],
      burstGrace: 0,
      textureDots: createTextureDots(26),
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
    var mesh = buildMeshNodes(item.shape);
    state.outer = mesh.outer;
    state.inner = mesh.inner;
    state.outerEdgeRest = mesh.outerEdgeRest;
    state.outerBendRest = mesh.outerBendRest;
    state.innerEdgeRest = mesh.innerEdgeRest;
    state.radialLinks = mesh.radialLinks;
    state.restArea = mesh.restArea;
    state.coreX = 0;
    state.coreY = 0;
    state.coreVx = 0;
    state.coreVy = 0;
    for (var i = 0; i < OUTER_COUNT; i += 1) {
      var n = state.outer[i];
      n.vx = Math.cos(n.angle) * 0.72;
      n.vy = Math.sin(n.angle) * -0.52;
    }
    state.memoryDents = [];
    state.dentDepth = 0;
    state.dentStrength = 0;
    state.squeezeDepth = 0;
    state.squashX = 1.16;
    state.squashY = 0.85;
    state.squashVx = 0;
    state.squashVy = 0;
    state.shellState = item.hasShell ? 'intact' : 'none';
    state.shellStress = 0;
    state.shellStage = 0;
    state.shellRegrowTimer = 0;
    state.shellRegrow = 1;
    state.crackSeeded = false;
    state.crackOriginX = 0;
    state.crackOriginY = 0;
    state.crackLines = createCrackLines(6, 0, 0);
    state.burstPhase = 'whole';
    state.burstStress = 0;
    state.burstTimer = 0;
    state.coalesceProgress = 0;
    state.coreScale = 0.86;
    state.coreScaleVel = 2.6;
    state.burstBlobs = [];
    state.burstDroplets = [];
    state.hitPulse = 0.85;
    syncLegacyArrays(state);
    spawnSparkles(state, state.centerX, state.centerY, 12, item.accent);
  }

  function setLayout(state, width, height) {
    state.viewW = width;
    state.viewH = height;
    state.centerX = width * 0.5;
    state.centerY = height * 0.5;
    var minDim = Math.min(width * 0.88, height * 0.74);
    state.baseRadius = clamp(minDim * 0.4, 96, 162);
  }

  function spawnRipple(state, x, y, color, maxScale) {
    state.ripples.push({
      x: x,
      y: y,
      r: 8,
      maxR: state.baseRadius * (maxScale || 0.94),
      alpha: 0.72,
      color: color || state.item.rimColor
    });
    if (state.ripples.length > 9) {
      state.ripples.shift();
    }
  }

  function spawnPopup(state, x, y, text, color) {
    if (text === '脆裂!' || text === '爆浆啦!') {
      for (var i = state.popups.length - 1; i >= 0; i -= 1) {
        if (state.popups[i].text === '咔嚓!') {
          state.popups.splice(i, 1);
        }
      }
    }
    var safeY = Math.min(y, state.centerY - state.baseRadius * 0.74);
    for (var j = 0; j < state.popups.length; j += 1) {
      if (Math.abs(state.popups[j].y - safeY) < 30) {
        safeY = state.popups[j].y - 34;
      }
    }
    state.popups.push({
      x: clamp(x, 62, Math.max(66, state.viewW - 62)),
      y: clamp(safeY, 44, Math.max(50, state.viewH - 52)),
      vy: -56,
      text: text,
      color: color || state.item.ink,
      life: 0.9,
      maxLife: 0.9,
      scale: 0.7
    });
    if (state.popups.length > 5) {
      state.popups.shift();
    }
  }

  function spawnSparkles(state, x, y, count, color) {
    for (var i = 0; i < count; i += 1) {
      var a = Math.random() * TWO_PI;
      var spd = 70 + Math.random() * 200;
      state.sparkles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        size: 3 + Math.random() * 5.2,
        life: 0.55 + Math.random() * 0.38,
        maxLife: 0.85,
        color: color || '#FFFFFF',
        rot: Math.random() * TWO_PI,
        vrot: (Math.random() - 0.5) * 9
      });
    }
    if (state.sparkles.length > 72) {
      state.sparkles.splice(0, state.sparkles.length - 72);
    }
  }

  function toLocal(state, x, y) {
    var cx = state.centerX + state.offsetX;
    var cy = state.centerY + state.offsetY;
    var invR = 1 / Math.max(40, state.baseRadius);
    return {
      lx: (x - cx) * invR,
      ly: (y - cy) * invR
    };
  }

  function pushMemoryDent(state, lx, ly, depth, radius) {
    if (depth < 0.16) return;
    var visc = state.item.viscosity || 0.5;
    var life = 0.45 + visc * 0.58;
    state.memoryDents.push({
      x: clamp(lx, -0.78, 0.78),
      y: clamp(ly, -0.78, 0.78),
      depth: clamp(depth, 0.15, 0.95),
      peak: clamp(depth, 0.15, 0.95),
      radius: radius || 0.34,
      life: life,
      maxLife: life
    });
    if (state.memoryDents.length > 2) {
      state.memoryDents.shift();
    }
  }

  function seedCrackAt(state, lx, ly) {
    if (state.crackSeeded) return;
    state.crackSeeded = true;
    state.crackOriginX = clamp(lx, -0.55, 0.55);
    state.crackOriginY = clamp(ly, -0.55, 0.55);
    state.crackLines = createCrackLines(6, state.crackOriginX, state.crackOriginY);
  }

  function shatterShell(state, originX, originY) {
    if (state.shellState === 'broken' || !state.item.hasShell) return false;
    state.shellState = 'broken';
    state.shellStress = 1;
    state.shellStage = 3;
    state.shellRegrowTimer = 3.1;
    state.shellRegrow = 0;
    state.shake = Math.max(state.shake, 9.5);
    state.hitPulse = 1;
    state.squashX = 1.13;
    state.squashY = 0.89;
    state.burstGrace = 0.38;

    // Gentle jelly shockwave ripple across the outer ring
    for (var n = 0; n < OUTER_COUNT; n += 1) {
      var node = state.outer[n];
      var wave = 1.15 * (0.6 + 0.4 * Math.sin(node.angle * 3));
      node.vx += Math.cos(node.angle) * wave;
      node.vy += Math.sin(node.angle) * wave;
    }

    var colors = state.item.shardColors || ['#FFFFFF'];
    var cx = state.centerX + state.offsetX;
    var cy = state.centerY + state.offsetY;
    var shardCount = 18;
    for (var i = 0; i < shardCount; i += 1) {
      var a = (i / shardCount) * TWO_PI + (Math.random() - 0.5) * 0.35;
      var dist = state.baseRadius * (0.28 + Math.random() * 0.56);
      var sx = cx + Math.cos(a) * dist;
      var sy = cy + Math.sin(a) * dist;
      var speed = 155 + Math.random() * 255;
      var w = 10 + Math.random() * 15;
      var h = 7 + Math.random() * 12;
      state.shards.push({
        x: sx,
        y: sy,
        vx: Math.cos(a) * speed + (sx - originX) * 0.9,
        vy: Math.sin(a) * speed - (115 + Math.random() * 140),
        rot: Math.random() * TWO_PI,
        vrot: (Math.random() - 0.5) * 14,
        pts: [
          { x: -w * 0.52, y: -h * 0.28 },
          { x: w * 0.14, y: -h * 0.62 },
          { x: w * 0.56, y: h * 0.12 },
          { x: -w * 0.08, y: h * 0.58 }
        ],
        color: colors[i % colors.length],
        edge: state.item.shellEdge || 'rgba(255,255,255,0.92)',
        life: 0.95 + Math.random() * 0.48,
        maxLife: 1.4
      });
    }
    spawnSparkles(state, originX, originY, 16, '#FFFFFF');
    spawnRipple(state, originX, originY, state.item.shellEdge, 1.05);
    spawnPopup(state, originX, originY - 28, '脆裂!', state.item.ink);
    return true;
  }

  function triggerBurst(state, originX, originY) {
    if (state.burstPhase !== 'whole') return false;
    state.burstPhase = 'shattered';
    state.burstTimer = SHATTER_DURATION;
    state.coalesceProgress = 0;
    state.burstStress = 0;
    state.coreScale = 0.22;
    state.coreScaleVel = 0;
    state.dentDepth = 0;
    state.memoryDents = [];
    state.shake = Math.max(state.shake, 13.5);
    state.hitPulse = 1;
    state.pointerInside = false;

    var cx = state.centerX + state.offsetX;
    var cy = state.centerY + state.offsetY;
    var baseR = state.baseRadius;
    state.burstBlobs = [];
    state.burstDroplets = [];

    var blobCount = 22;
    var i;
    for (i = 0; i < blobCount; i += 1) {
      var a = (i / blobCount) * TWO_PI + (Math.random() - 0.5) * 0.28;
      var ringDist = baseR * (0.14 + Math.random() * 0.52);
      var bx = cx + Math.cos(a) * ringDist;
      var by = cy + Math.sin(a) * ringDist;
      var speed = 170 + Math.random() * 270;
      var r = baseR * (i % 5 === 0 ? 0.24 + Math.random() * 0.08 : 0.1 + Math.random() * 0.11);
      var pushX = bx - originX;
      var pushY = by - originY;
      var pushLen = Math.hypot(pushX, pushY) || 1;
      state.burstBlobs.push({
        x: bx,
        y: by,
        vx: Math.cos(a) * speed + (pushX / pushLen) * 85,
        vy: Math.sin(a) * speed - (65 + Math.random() * 110) + (pushY / pushLen) * 55,
        r: r,
        rot: Math.random() * TWO_PI,
        vrot: (Math.random() - 0.5) * 9,
        wobblePhase: Math.random() * TWO_PI,
        tint: Math.random(),
        opacity: 0.92 + Math.random() * 0.08,
        merged: false
      });
    }

    var dropCount = 16;
    for (i = 0; i < dropCount; i += 1) {
      var da = Math.random() * TWO_PI;
      var ds = 220 + Math.random() * 320;
      state.burstDroplets.push({
        x: cx + Math.cos(da) * baseR * 0.2,
        y: cy + Math.sin(da) * baseR * 0.2,
        vx: Math.cos(da) * ds,
        vy: Math.sin(da) * ds - 110,
        r: 2.8 + Math.random() * 5.2,
        life: 0.8 + Math.random() * 0.55,
        maxLife: 1.35
      });
    }

    spawnRipple(state, originX, originY, state.item.sssColor || state.item.rimColor, 1.48);
    spawnSparkles(state, originX, originY, 20, '#FFFFFF');
    spawnPopup(state, originX, originY - 34, '爆浆啦!', state.item.ink);
    return true;
  }

  function applyImpulse(state, clientX, clientY, strength) {
    var local = toLocal(state, clientX, clientY);
    var dist = Math.hypot(local.lx, local.ly);
    var hitAngle = dist > 0.05 ? Math.atan2(local.ly, local.lx) : Math.PI * 0.5;
    state.dentAngle = hitAngle;
    state.dentStrength = clamp(strength, 0.22, 1.0);
    state.dentX = clamp(local.lx, -0.78, 0.78);
    state.dentY = clamp(local.ly, -0.78, 0.78);
    state.dentDepth = clamp(strength * 0.78, 0.24, 0.92);
    state.dentRadius = 0.34;

    var jiggle = state.item.jiggle || 1.0;
    var i;
    for (i = 0; i < OUTER_COUNT; i += 1) {
      var n = state.outer[i];
      var nd = Math.hypot(n.x - local.lx, n.y - local.ly);
      var localDent = Math.exp(-(nd * nd) / 0.32);
      var angDiff = angleDiff(n.angle, hitAngle);
      var angDent = Math.exp(-(angDiff * angDiff) / 0.44);
      var sideBulge = Math.exp(-Math.pow(Math.abs(angDiff) - 1.56, 2) / 0.58) * 0.52;
      var radLen = Math.hypot(n.x, n.y) || 1;
      var nx = n.x / radLen;
      var ny = n.y / radLen;
      var push = (-(localDent * 2.85 + angDent * 1.1) + sideBulge * 1.85) * strength * jiggle;
      n.vx += nx * push;
      n.vy += ny * push;
    }

    for (i = 0; i < INNER_COUNT; i += 1) {
      var inn = state.inner[i];
      var id = Math.hypot(inn.x - local.lx * 0.65, inn.y - local.ly * 0.65);
      var iforce = Math.exp(-(id * id) / 0.35) * strength * 1.35 * jiggle;
      var dirLen = Math.hypot(inn.x - local.lx * 0.65, inn.y - local.ly * 0.65) || 1;
      inn.vx += ((inn.x - local.lx * 0.65) / dirLen) * iforce;
      inn.vy += ((inn.y - local.ly * 0.65) / dirLen) * iforce;
    }

    state.coreVx += -Math.cos(hitAngle) * strength * 1.45 * jiggle;
    state.coreVy += -Math.sin(hitAngle) * strength * 1.45 * jiggle;
    state.squashVx += strength * 1.05;
    state.squashVy -= strength * 1.35;
    state.hitPulse = Math.max(state.hitPulse, clamp(strength * 0.78, 0.2, 1));
  }

  function pointerDown(state, pointerId, x, y) {
    var cx = state.centerX + state.offsetX;
    var cy = state.centerY + state.offsetY;
    var dist = Math.hypot(x - cx, y - cy);
    var inside = dist <= state.baseRadius * 1.32;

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
      return { inside: false, intensity: 0, crackedStage: 0, shattered: false, bursted: false };
    }

    // Interactive poke during burst shatter/coalesce accelerates regrouping & kicks blobs
    if (state.burstPhase !== 'whole') {
      var b;
      for (b = 0; b < state.burstBlobs.length; b += 1) {
        var blob = state.burstBlobs[b];
        var bdx = blob.x - x;
        var bdy = blob.y - y;
        var bd = Math.hypot(bdx, bdy) || 1;
        if (bd < state.baseRadius * 1.25) {
          var kick = (1 - bd / (state.baseRadius * 1.25)) * 220;
          blob.vx += (bdx / bd) * kick;
          blob.vy += (bdy / bd) * kick - 40;
        }
      }
      if (state.burstPhase === 'shattered') {
        state.burstTimer = Math.max(0.08, state.burstTimer - 0.16);
      } else {
        state.coalesceProgress = Math.min(0.96, state.coalesceProgress + 0.12);
      }
      spawnRipple(state, x, y, state.item.sssColor || state.item.rimColor, 0.85);
      spawnSparkles(state, x, y, 5, '#FFFFFF');
      return { inside: true, intensity: 0.65, crackedStage: 0, shattered: false, bursted: false };
    }

    var local = toLocal(state, x, y);
    var centerRatio = clamp(1 - dist / (state.baseRadius * 1.3), 0.28, 1);
    var intensity = clamp(0.45 + centerRatio * 0.55, 0.45, 1);
    applyImpulse(state, x, y, intensity);
    spawnRipple(state, x, y, state.item.rimColor);
    spawnSparkles(state, x, y, 5, '#FFFFFF');

    var result = {
      inside: true,
      intensity: intensity,
      crackedStage: 0,
      shattered: false,
      bursted: false
    };

    if (state.item.hasShell && state.shellState !== 'broken') {
      seedCrackAt(state, local.lx, local.ly);
      var stressAdd = (0.3 + intensity * 0.22) / (state.item.shellStrength || 0.7);
      var prevStage = state.shellStage;
      state.shellStress = clamp(state.shellStress + stressAdd, 0, 1);
      if (state.shellStress >= 1) {
        result.shattered = shatterShell(state, x, y);
      } else {
        if (state.shellStress >= 0.66) state.shellStage = 2;
        else if (state.shellStress >= 0.3) state.shellStage = 1;
        if (state.shellStage > prevStage) {
          state.shellState = 'cracked';
          result.crackedStage = state.shellStage;
          spawnPopup(state, x, y - 24, '咔嚓!', state.item.ink);
          spawnSparkles(state, x, y, 5, state.item.shellEdge);
        }
      }
    } else if (state.burstGrace <= 0) {
      state.burstStress = clamp(state.burstStress + (0.14 + intensity * 0.1) / (state.item.burstStrength || 1), 0, 1);
      if (state.burstStress >= 1) {
        result.bursted = triggerBurst(state, x, y);
      }
    }

    return result;
  }

  function pointerMove(state, pointerId, x, y) {
    if (!state.pointerActive || state.pointerId !== pointerId) {
      return { moved: false, speed: 0, intensity: 0, crackedStage: 0, shattered: false, bursted: false };
    }
    var dx = x - state.prevPointerX;
    var dy = y - state.prevPointerY;
    var stepDist = Math.hypot(dx, dy);
    state.prevPointerX = state.pointerX;
    state.prevPointerY = state.pointerY;
    state.pointerX = x;
    state.pointerY = y;

    var dragX = x - state.pointerStartX;
    var dragY = y - state.pointerStartY;
    var pullDist = Math.hypot(x - state.centerX, y - state.centerY);

    if (!state.pointerInside && pullDist <= state.baseRadius * 1.2) {
      state.pointerInside = true;
      state.pointerStartX = x;
      state.pointerStartY = y;
    }

    if (!state.pointerInside || state.burstPhase !== 'whole') {
      return { moved: false, speed: 0, intensity: 0, crackedStage: 0, shattered: false, bursted: false };
    }

    var speed = clamp(stepDist / 28, 0, 1);
    var intensity = clamp(state.squeezeDepth * 0.65 + speed * 0.55, 0, 1);
    var local = toLocal(state, x, y);
    var invR = 1 / Math.max(40, state.baseRadius);
    var dvx = dx * invR * 7.8;
    var dvy = dy * invR * 7.8;

    // Tangential kneading shear applied directly to mesh nodes near finger
    for (var i = 0; i < OUTER_COUNT; i += 1) {
      var n = state.outer[i];
      var d2 = (n.x - local.lx) * (n.x - local.lx) + (n.y - local.ly) * (n.y - local.ly);
      var w = Math.exp(-d2 / 0.36);
      n.vx += dvx * w * 0.85;
      n.vy += dvy * w * 0.85;
    }
    for (var j = 0; j < INNER_COUNT; j += 1) {
      var inn = state.inner[j];
      var id2 = (inn.x - local.lx * 0.7) * (inn.x - local.lx * 0.7) + (inn.y - local.ly * 0.7) * (inn.y - local.ly * 0.7);
      var iw = Math.exp(-id2 / 0.5);
      inn.vx += dvx * iw * 0.52;
      inn.vy += dvy * iw * 0.52;
    }
    state.coreVx += dvx * 0.28;
    state.coreVy += dvy * 0.28;

    state.offVx += dx * 2.2;
    state.offVy += dy * 2.2;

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
      shattered: false,
      bursted: false
    };

    if (stepDist > 1.2) {
      if (state.item.hasShell && state.shellState !== 'broken') {
        seedCrackAt(state, local.lx, local.ly);
        var prevStage = state.shellStage;
        state.shellStress = clamp(state.shellStress + (stepDist * 0.0054) / (state.item.shellStrength || 0.7), 0, 1);
        if (state.shellStress >= 1) {
          result.shattered = shatterShell(state, x, y);
        } else {
          if (state.shellStress >= 0.66) state.shellStage = 2;
          else if (state.shellStress >= 0.3) state.shellStage = 1;
          if (state.shellStage > prevStage) {
            state.shellState = 'cracked';
            result.crackedStage = state.shellStage;
            spawnSparkles(state, x, y, 4, state.item.shellEdge);
          }
        }
      } else if (state.burstGrace <= 0) {
        state.burstStress = clamp(state.burstStress + (stepDist * 0.0032) / (state.item.burstStrength || 1), 0, 1);
        if (state.burstStress >= 1) {
          result.bursted = triggerBurst(state, x, y);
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

    if (wasInside && state.burstPhase === 'whole' && peak > 0.2) {
      pushMemoryDent(state, state.dentX, state.dentY, state.dentDepth * 0.92, state.dentRadius);
      var jiggle = state.item.jiggle || 1.0;
      state.squashVx += peak * 1.45 * jiggle;
      state.squashVy -= peak * 1.05 * jiggle;
      // Elastic snap-back impulse toward rest with slight overshoot
      for (var i = 0; i < OUTER_COUNT; i += 1) {
        var n = state.outer[i];
        n.vx += (n.restX - n.x) * peak * 5.2 * jiggle;
        n.vy += (n.restY - n.y) * peak * 5.2 * jiggle;
      }
      state.coreVx += -state.coreX * peak * 4.5 * jiggle;
      state.coreVy += -state.coreY * peak * 4.5 * jiggle;
    }
    return { released: wasInside, peak: peak };
  }

  function stepSoftBody(state, dt) {
    var subDt = dt / SUBSTEPS;
    var stiffScale = state.item.stiffness || 1;
    var jiggle = state.item.jiggle || 1;
    // Lower dampingPow = faster decay; higher = longer jiggly wobble
    var baseDamp = clamp(state.item.damping || 0.89, 0.78, 0.955);
    var dampSub = Math.pow(baseDamp, subDt * 60 * (0.98 / Math.sqrt(jiggle)));

    var kRestOuter = 62 * stiffScale;
    var kRestInner = 54 * stiffScale;
    var kRestCore = 48 * stiffScale;
    var kStretch = 165 * stiffScale;
    var kBend = 72 * stiffScale;
    var kRadial = 92 * stiffScale;
    var kInnerStretch = 110 * stiffScale;
    var kCoreLink = 85 * stiffScale;
    var kPressure = 215;

    var outer = state.outer;
    var inner = state.inner;
    var holding = state.pointerActive && state.pointerInside && state.burstPhase === 'whole';
    var local = holding ? toLocal(state, state.pointerX, state.pointerY) : null;
    var depth = state.squeezeDepth;
    var dentAngle = state.dentAngle;
    var i;

    for (var s = 0; s < SUBSTEPS; s += 1) {
      // 1. Rest restoration forces
      for (i = 0; i < OUTER_COUNT; i += 1) {
        var o = outer[i];
        o.vx += (o.restX - o.x) * kRestOuter * subDt;
        o.vy += (o.restY - o.y) * kRestOuter * subDt;
      }
      for (i = 0; i < INNER_COUNT; i += 1) {
        var inn = inner[i];
        inn.vx += (inn.restX - inn.x) * kRestInner * subDt;
        inn.vy += (inn.restY - inn.y) * kRestInner * subDt;
      }
      state.coreVx += (0 - state.coreX) * kRestCore * subDt;
      state.coreVy += (0 - state.coreY) * kRestCore * subDt;

      // 2. Outer circumferential stretch & bend springs
      for (i = 0; i < OUTER_COUNT; i += 1) {
        var a = outer[i];
        var b = outer[(i + 1) % OUTER_COUNT];
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var dist = Math.hypot(dx, dy) || 0.0001;
        var diff = (dist - state.outerEdgeRest[i]) / dist;
        var fx = dx * diff * kStretch * subDt;
        var fy = dy * diff * kStretch * subDt;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;

        var c = outer[(i + 2) % OUTER_COUNT];
        var bdx = c.x - a.x;
        var bdy = c.y - a.y;
        var bdist = Math.hypot(bdx, bdy) || 0.0001;
        var bdiff = (bdist - state.outerBendRest[i]) / bdist;
        var bfx = bdx * bdiff * kBend * subDt;
        var bfy = bdy * bdiff * kBend * subDt;
        a.vx += bfx;
        a.vy += bfy;
        c.vx -= bfx;
        c.vy -= bfy;
      }

      // 3. Inner ring stretch & core links
      for (i = 0; i < INNER_COUNT; i += 1) {
        var ia = inner[i];
        var ib = inner[(i + 1) % INNER_COUNT];
        var idx = ib.x - ia.x;
        var idy = ib.y - ia.y;
        var idist = Math.hypot(idx, idy) || 0.0001;
        var idiff = (idist - state.innerEdgeRest[i]) / idist;
        var ifx = idx * idiff * kInnerStretch * subDt;
        var ify = idy * idiff * kInnerStretch * subDt;
        ia.vx += ifx;
        ia.vy += ify;
        ib.vx -= ifx;
        ib.vy -= ify;

        var cdx = ia.x - state.coreX;
        var cdy = ia.y - state.coreY;
        var cdist = Math.hypot(cdx, cdy) || 0.0001;
        var cdiff = (cdist - ia.restR) / cdist;
        var cfx = cdx * cdiff * kCoreLink * subDt;
        var cfy = cdy * cdiff * kCoreLink * subDt;
        ia.vx -= cfx;
        ia.vy -= cfy;
        state.coreVx += cfx * (1 / INNER_COUNT) * 3.0;
        state.coreVy += cfy * (1 / INNER_COUNT) * 3.0;
      }

      // 4. Radial support springs (outer <-> inner)
      for (i = 0; i < state.radialLinks.length; i += 1) {
        var link = state.radialLinks[i];
        var lo = outer[link.outerIdx];
        var liA = inner[link.innerA];
        var rdx = lo.x - liA.x;
        var rdy = lo.y - liA.y;
        var rdist = Math.hypot(rdx, rdy) || 0.0001;
        var rdiff = (rdist - link.restA) / rdist;
        var rfx = rdx * rdiff * kRadial * subDt;
        var rfy = rdy * rdiff * kRadial * subDt;
        lo.vx -= rfx;
        lo.vy -= rfy;
        liA.vx += rfx * 0.6;
        liA.vy += rfy * 0.6;
      }

      // 5. Area/volume conservation pressure along outward edge normals
      var curArea = Math.abs(computeSignedArea(outer));
      var areaDeficit = clamp((state.restArea - curArea) / Math.max(0.2, state.restArea), -0.35, 0.55);
      if (Math.abs(areaDeficit) > 0.002) {
        var pAmt = areaDeficit * kPressure * subDt * 0.085;
        for (i = 0; i < OUTER_COUNT; i += 1) {
          var p0 = outer[i];
          var p1 = outer[(i + 1) % OUTER_COUNT];
          var edx = p1.x - p0.x;
          var edy = p1.y - p0.y;
          var elen = Math.hypot(edx, edy) || 0.0001;
          // Screen coords y-down, CW winding => outward normal is (edy, -edx)
          var nx = edy / elen;
          var ny = -edx / elen;
          p0.vx += nx * pAmt;
          p0.vy += ny * pAmt;
          p1.vx += nx * pAmt;
          p1.vy += ny * pAmt;
        }
      }

      // 6. Active finger depression force
      if (holding && local) {
        var fxPt = clamp(local.lx, -1.05, 1.05);
        var fyPt = clamp(local.ly, -1.05, 1.05);
        var fDist = Math.hypot(fxPt, fyPt);
        for (i = 0; i < OUTER_COUNT; i += 1) {
          var no = outer[i];
          var odx = no.x - fxPt;
          var ody = no.y - fyPt;
          var od2 = odx * odx + ody * ody;
          var angD = angleDiff(no.angle, dentAngle);
          var pullIn = Math.exp(-od2 / 0.28) * 1.15 + Math.exp(-(angD * angD) / 0.42) * 0.65;
          var radL = Math.hypot(no.x, no.y) || 1;
          var pushIn = pullIn * depth * (fDist < 0.25 ? 2.2 : 3.6);
          no.vx -= (no.x / radL) * pushIn * subDt * 5.2;
          no.vy -= (no.y / radL) * pushIn * subDt * 5.2;

          // Subtle side bulge directly perpendicular to press direction
          var sideB = Math.exp(-Math.pow(Math.abs(angD) - 1.54, 2) / 0.52) * depth * 1.75;
          no.vx += (no.x / radL) * sideB * subDt * 4.5;
          no.vy += (no.y / radL) * sideB * subDt * 4.5;
        }

        // Core yields slightly opposite to off-center finger
        if (fDist > 0.08) {
          state.coreVx += (-fxPt * 0.55 - state.coreX) * depth * 18 * subDt;
          state.coreVy += (-fyPt * 0.55 - state.coreY) * depth * 18 * subDt;
        }
      }

      // 7. Gentle ambient breathing motion
      var breathe = Math.sin(state.time * 2.05) * 0.012;
      for (i = 0; i < OUTER_COUNT; i += 1) {
        var om = outer[i];
        om.vx *= dampSub;
        om.vy *= dampSub;
        om.vx = clamp(om.vx, -6.5, 6.5);
        om.vy = clamp(om.vy, -6.5, 6.5);
        om.x += om.vx * subDt;
        om.y += om.vy * subDt;

        // Stability bounds relative to rest and core
        var offX = om.x - om.restX;
        var offY = om.y - om.restY;
        var offLen = Math.hypot(offX, offY);
        if (offLen > 0.48) {
          om.x = om.restX + (offX / offLen) * 0.48;
          om.y = om.restY + (offY / offLen) * 0.48;
          om.vx *= 0.6;
          om.vy *= 0.6;
        }
        var curR = Math.hypot(om.x - state.coreX, om.y - state.coreY);
        var minR = 0.36;
        if (curR < minR && curR > 0.0001) {
          om.x = state.coreX + ((om.x - state.coreX) / curR) * minR;
          om.y = state.coreY + ((om.y - state.coreY) / curR) * minR;
        }
      }

      for (i = 0; i < INNER_COUNT; i += 1) {
        var im = inner[i];
        im.vx *= dampSub;
        im.vy *= dampSub;
        im.vx = clamp(im.vx, -5.5, 5.5);
        im.vy = clamp(im.vy, -5.5, 5.5);
        im.x += im.vx * subDt;
        im.y += im.vy * subDt;
      }

      state.coreVx *= dampSub;
      state.coreVy *= dampSub;
      state.coreX = clamp(state.coreX + state.coreVx * subDt, -0.32, 0.32);
      state.coreY = clamp(state.coreY + state.coreVy * subDt, -0.32, 0.32);
      state.squashX = state.squashX + breathe * subDt * 0.5;
    }

    syncLegacyArrays(state);
  }

  function stepBurst(state, dt) {
    var result = { coalesced: false };
    if (state.burstPhase === 'whole') {
      return result;
    }

    var cx = state.centerX + state.offsetX;
    var cy = state.centerY + state.offsetY;
    var minX = 16;
    var maxX = Math.max(80, state.viewW - 16);
    var minY = 16;
    var maxY = Math.max(80, state.viewH - 16);
    var i;
    var blob;

    if (state.burstPhase === 'shattered') {
      state.burstTimer -= dt;
      for (i = 0; i < state.burstBlobs.length; i += 1) {
        blob = state.burstBlobs[i];
        blob.vy += 460 * dt;
        blob.vx *= Math.pow(0.32, dt);
        blob.vy *= Math.pow(0.62, dt);
        blob.x += blob.vx * dt;
        blob.y += blob.vy * dt;
        blob.rot += blob.vrot * dt;

        // Soft bounce inside canvas frame
        if (blob.x < minX + blob.r) {
          blob.x = minX + blob.r;
          blob.vx = Math.abs(blob.vx) * 0.58;
        } else if (blob.x > maxX - blob.r) {
          blob.x = maxX - blob.r;
          blob.vx = -Math.abs(blob.vx) * 0.58;
        }
        if (blob.y < minY + blob.r) {
          blob.y = minY + blob.r;
          blob.vy = Math.abs(blob.vy) * 0.52;
        } else if (blob.y > maxY - blob.r) {
          blob.y = maxY - blob.r;
          blob.vy = -Math.abs(blob.vy) * 0.52;
          blob.vx *= 0.88;
        }
      }
      if (state.burstTimer <= 0) {
        state.burstPhase = 'coalescing';
        state.coalesceProgress = 0;
        spawnRipple(state, cx, cy, state.item.sssColor || state.item.rimColor, 1.2);
      }
    } else if (state.burstPhase === 'coalescing') {
      var visc = state.item.viscosity || 0.5;
      var rate = 1 / (COALESCE_DURATION * (0.9 + visc * 0.25));
      state.coalesceProgress = Math.min(1, state.coalesceProgress + dt * rate);
      var p = state.coalesceProgress;
      // Smooth elastic overshoot curve for core regrowth
      var targetScale;
      if (p < 0.78) {
        targetScale = 0.22 + (p / 0.78) * 0.88;
      } else {
        var tail = (p - 0.78) / 0.22;
        targetScale = 1.1 - Math.sin(tail * Math.PI * 0.65) * 0.12;
      }
      state.coreScale += (targetScale - state.coreScale) * clamp(dt * 12, 0, 1);

      var pullStrength = 10 + p * p * 34;
      for (i = 0; i < state.burstBlobs.length; i += 1) {
        blob = state.burstBlobs[i];
        if (blob.merged) continue;
        var dx = cx - blob.x;
        var dy = cy - blob.y;
        var d = Math.hypot(dx, dy) || 1;
        blob.vx += (dx / d) * pullStrength * 45 * dt;
        blob.vy += (dy / d) * pullStrength * 45 * dt;
        blob.vx *= Math.pow(0.06, dt);
        blob.vy *= Math.pow(0.06, dt);
        blob.x += blob.vx * dt + dx * dt * (1.8 + p * 5.2);
        blob.y += blob.vy * dt + dy * dt * (1.8 + p * 5.2);
        blob.rot += blob.vrot * dt * (1 - p * 0.7);
        if (d < state.baseRadius * (0.28 + state.coreScale * 0.26) && p > 0.25) {
          blob.merged = true;
          // Kick the nearest outer node outward to look like absorbing jelly mass
          var ang = Math.atan2(blob.y - cy, blob.x - cx);
          var idx = Math.round(wrapAngle(ang) / TWO_PI * OUTER_COUNT) % OUTER_COUNT;
          var n = state.outer[idx];
          n.vx += Math.cos(ang) * 1.45;
          n.vy += Math.sin(ang) * 1.45;
          spawnSparkles(state, blob.x, blob.y, 1, '#FFFFFF');
        }
      }

      if (state.coalesceProgress >= 1) {
        state.burstPhase = 'whole';
        state.coreScale = 1;
        state.burstBlobs = [];
        state.burstStress = 0;
        state.squashX = 1.18;
        state.squashY = 0.84;
        state.squashVx = 0;
        state.squashVy = 0;
        for (i = 0; i < OUTER_COUNT; i += 1) {
          var node = state.outer[i];
          node.vx += Math.cos(node.angle) * 1.25 * (state.item.jiggle || 1);
          node.vy += Math.sin(node.angle) * 1.25 * (state.item.jiggle || 1);
        }
        spawnRipple(state, cx, cy, state.item.rimColor, 1.08);
        spawnSparkles(state, cx, cy, 12, state.item.sssColor || '#FFFFFF');
        spawnPopup(state, cx, cy - state.baseRadius * 0.72, '回凝Q弹!', state.item.ink);
        result.coalesced = true;
      }
    }

    // Update burst droplets
    for (i = state.burstDroplets.length - 1; i >= 0; i -= 1) {
      var dr = state.burstDroplets[i];
      dr.life -= dt;
      if (dr.life <= 0) {
        state.burstDroplets.splice(i, 1);
      } else {
        dr.vy += 600 * dt;
        dr.x += dr.vx * dt;
        dr.y += dr.vy * dt;
      }
    }

    return result;
  }

  function step(state, dtRaw) {
    var dt = clamp(dtRaw, 0.001, 0.04);
    state.time += dt;

    // Blink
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
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    if (state.burstGrace > 0) state.burstGrace = Math.max(0, state.burstGrace - dt);

    // Continuous pressure while holding down
    var targetSquashX = 1 + Math.sin(state.time * 2.1) * 0.016;
    var targetSquashY = 1 - Math.sin(state.time * 2.1) * 0.018;
    var holdResult = { crackedStage: 0, shattered: false, bursted: false, coalesced: false };

    if (state.pointerActive && state.pointerInside && state.burstPhase === 'whole') {
      state.pointerHoldTime += dt;
      var cx = state.centerX + state.offsetX;
      var cy = state.centerY + state.offsetY;
      var dx = state.pointerX - cx;
      var dy = state.pointerY - cy;
      var dist = Math.hypot(dx, dy);
      var hitAngle = dist > 4 ? Math.atan2(dy, dx) : Math.PI * 0.5;
      var depth = clamp(
        0.46 + state.pointerHoldTime * 0.78 + (1 - clamp(dist / (state.baseRadius * 1.25), 0, 1)) * 0.28,
        0.24,
        1.0
      );

      state.squeezeDepth += (depth - state.squeezeDepth) * clamp(dt * 12, 0, 1);
      state.peakSqueeze = Math.max(state.peakSqueeze, state.squeezeDepth);
      state.dentAngle = hitAngle;
      state.dentStrength = state.squeezeDepth;
      var local = toLocal(state, state.pointerX, state.pointerY);
      state.dentX += (clamp(local.lx, -0.78, 0.78) - state.dentX) * clamp(dt * 18, 0, 1);
      state.dentY += (clamp(local.ly, -0.78, 0.78) - state.dentY) * clamp(dt * 18, 0, 1);
      state.dentDepth += (state.squeezeDepth - state.dentDepth) * clamp(dt * 16, 0, 1);
      state.dentRadius = 0.3 + state.squeezeDepth * 0.1;

      targetSquashX = 1 + state.squeezeDepth * 0.12;
      targetSquashY = 1 - state.squeezeDepth * 0.11;

      if (state.item.hasShell && state.shellState !== 'broken') {
        seedCrackAt(state, local.lx, local.ly);
        var prevStage = state.shellStage;
        state.shellStress = clamp(state.shellStress + (dt * 0.44) / (state.item.shellStrength || 0.7), 0, 1);
        if (state.shellStress >= 1) {
          holdResult.shattered = shatterShell(state, state.pointerX, state.pointerY);
        } else {
          if (state.shellStress >= 0.66) state.shellStage = 2;
          else if (state.shellStress >= 0.3) state.shellStage = 1;
          if (state.shellStage > prevStage) {
            state.shellState = 'cracked';
            holdResult.crackedStage = state.shellStage;
            spawnSparkles(state, state.pointerX, state.pointerY, 4, state.item.shellEdge);
          }
        }
      } else if (state.burstGrace <= 0) {
        state.burstStress = clamp(state.burstStress + (dt * 0.72 * state.squeezeDepth) / (state.item.burstStrength || 1), 0, 1);
        if (state.burstStress >= 1) {
          holdResult.bursted = triggerBurst(state, state.pointerX, state.pointerY);
        }
      }
    } else {
      state.squeezeDepth *= Math.pow(0.06, dt);
      state.dentStrength *= Math.pow(0.06, dt);
      state.dentDepth *= Math.pow(0.04, dt);
      if (state.burstPhase === 'whole' && state.burstStress > 0) {
        state.burstStress = Math.max(0, state.burstStress - dt * 0.34);
      }
    }

    // Memory dents fade smoothly based on viscosity
    for (var m = state.memoryDents.length - 1; m >= 0; m -= 1) {
      var md = state.memoryDents[m];
      md.life -= dt;
      if (md.life <= 0) {
        state.memoryDents.splice(m, 1);
      } else {
        var ratio = md.life / md.maxLife;
        md.depth = md.peak * ratio * ratio;
      }
    }

    // Shell regrow timer
    if (state.item.hasShell && state.shellState === 'broken' && state.burstPhase === 'whole') {
      state.shellRegrowTimer -= dt;
      if (state.shellRegrowTimer <= 0) {
        state.shellState = 'intact';
        state.shellStress = 0;
        state.shellStage = 0;
        state.crackSeeded = false;
        state.crackLines = createCrackLines(6, 0, 0);
        state.shellRegrow = 0.05;
        spawnSparkles(state, state.centerX, state.centerY - state.baseRadius * 0.25, 8, state.item.shellEdge);
      }
    } else if (state.shellRegrow < 1) {
      state.shellRegrow = Math.min(1, state.shellRegrow + dt * 2.2);
    }

    // Step 2D soft-body mesh
    stepSoftBody(state, dt);

    // Step burst/coalesce
    var burstRes = stepBurst(state, dt);
    if (burstRes.coalesced) {
      holdResult.coalesced = true;
    }

    // Squash & stretch secondary spring
    var sqK = 84;
    var sqDamp = Math.pow(0.84, dt * 60);
    state.squashVx = (state.squashVx + (targetSquashX - state.squashX) * sqK * dt) * sqDamp;
    state.squashVy = (state.squashVy + (targetSquashY - state.squashY) * sqK * dt) * sqDamp;
    state.squashX = clamp(state.squashX + state.squashVx * dt, 0.78, 1.28);
    state.squashY = clamp(state.squashY + state.squashVy * dt, 0.76, 1.24);

    // Whole body drag spring back
    var pullBackK = state.pointerActive && state.pointerInside ? 22 : 56;
    state.offVx = (state.offVx - state.offsetX * pullBackK * dt) * Math.pow(0.82, dt * 60);
    state.offVy = (state.offVy - state.offsetY * pullBackK * dt) * Math.pow(0.82, dt * 60);
    state.offsetX = clamp(state.offsetX + state.offVx * dt, -state.baseRadius * 0.44, state.baseRadius * 0.44);
    state.offsetY = clamp(state.offsetY + state.offVy * dt, -state.baseRadius * 0.44, state.baseRadius * 0.44);

    // Shards
    var i;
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
      rp.alpha -= dt * 1.85;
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

  function sampleDeformation(state, nx, ny, cx, cy, scaleOverride) {
    var baseR = state.baseRadius * (scaleOverride === undefined ? 1 : scaleOverride);
    var dist = Math.hypot(nx, ny);
    var rx = nx;
    var ry = ny;

    if (dist > 0.0001) {
      var ang = wrapAngle(Math.atan2(ny, nx));
      var fIdx = (ang / TWO_PI) * OUTER_COUNT;
      var i0 = Math.floor(fIdx) % OUTER_COUNT;
      var i1 = (i0 + 1) % OUTER_COUNT;
      var t = fIdx - Math.floor(fIdx);
      var o0 = state.outer[i0];
      var o1 = state.outer[i1];
      var oxDisp = (o0.x - o0.restX) * (1 - t) + (o1.x - o1.restX) * t;
      var oyDisp = (o0.y - o0.restY) * (1 - t) + (o1.y - o1.restY) * t;
      var wOuter = clamp(dist, 0, 1);
      var wCore = 1 - wOuter;
      rx += state.coreX * wCore * 0.85 + oxDisp * wOuter * 0.72;
      ry += state.coreY * wCore * 0.85 + oyDisp * wOuter * 0.72;
    } else {
      rx += state.coreX * 0.85;
      ry += state.coreY * 0.85;
    }

    // Active finger push-out so facial features and bubbles dodge the dent realistically
    if (state.dentDepth > 0.04) {
      var ddx = nx - state.dentX;
      var ddy = ny - state.dentY;
      var dd = Math.hypot(ddx, ddy);
      var influence = Math.exp(-(dd * dd) / 0.24) * state.dentDepth * 0.14;
      if (dd > 0.01) {
        rx += (ddx / dd) * influence;
        ry += (ddy / dd) * influence;
      }
    }

    var sx = rx * state.squashX;
    var sy = ry * state.squashY;
    var outX = (cx !== undefined ? cx : state.centerX + state.offsetX) + sx * baseR;
    var outY = (cy !== undefined ? cy : state.centerY + state.offsetY) + sy * baseR;
    return { x: outX, y: outY, lx: sx, ly: sy };
  }

  window.DecompApp.Physics = {
    NODE_COUNT: OUTER_COUNT,
    OUTER_COUNT: OUTER_COUNT,
    INNER_COUNT: INNER_COUNT,
    getShapeFactor: getShapeFactor,
    createState: createState,
    createTextureDots: createTextureDots,
    applyItem: applyItem,
    setLayout: setLayout,
    pointerDown: pointerDown,
    pointerMove: pointerMove,
    pointerUp: pointerUp,
    shatterShell: shatterShell,
    triggerBurst: triggerBurst,
    spawnSparkles: spawnSparkles,
    spawnPopup: spawnPopup,
    sampleDeformation: sampleDeformation,
    step: step
  };
})();