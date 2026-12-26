(function () {
  'use strict';

  if (!window.DecompApp) {
    window.DecompApp = {};
  }

  var TWO_PI = Math.PI * 2;
  var grainPatternCanvas = null;

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function hexToRgba(hex, alpha) {
    if (!hex || typeof hex !== 'string') return 'rgba(255,255,255,' + alpha + ')';
    if (hex.indexOf('rgb') === 0) return hex;
    var clean = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (clean.length === 3) {
      clean = clean.charAt(0) + clean.charAt(0) + clean.charAt(1) + clean.charAt(1) + clean.charAt(2) + clean.charAt(2);
    }
    if (clean.length !== 6) return 'rgba(255,255,255,' + alpha + ')';
    var num = parseInt(clean, 16);
    var r = (num >> 16) & 255;
    var g = (num >> 8) & 255;
    var b = num & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function ensureGrainPatternCanvas() {
    if (grainPatternCanvas) return grainPatternCanvas;
    var size = 96;
    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    var g = c.getContext('2d');
    if (!g) return null;
    for (var i = 0; i < 620; i += 1) {
      var x = Math.random() * size;
      var y = Math.random() * size;
      var light = Math.random() > 0.48;
      var a = 0.03 + Math.random() * 0.065;
      g.fillStyle = light ? 'rgba(255,255,255,' + a + ')' : 'rgba(110,60,55,' + (a * 0.6) + ')';
      g.fillRect(x, y, 1.3, 1.3);
    }
    grainPatternCanvas = c;
    return c;
  }

  function traceSmoothClosedPath(ctx, pts) {
    var len = pts.length;
    if (len < 3) return;
    var firstMidX = (pts[len - 1].x + pts[0].x) * 0.5;
    var firstMidY = (pts[len - 1].y + pts[0].y) * 0.5;
    ctx.beginPath();
    ctx.moveTo(firstMidX, firstMidY);
    for (var i = 0; i < len; i += 1) {
      var p = pts[i];
      var next = pts[(i + 1) % len];
      var midX = (p.x + next.x) * 0.5;
      var midY = (p.y + next.y) * 0.5;
      ctx.quadraticCurveTo(p.x, p.y, midX, midY);
    }
    ctx.closePath();
  }

  function buildPointsFromMesh(state, cx, cy, scale) {
    var s = scale === undefined ? 1 : scale;
    var r = state.baseRadius * s;
    var sqX = state.squashX;
    var sqY = state.squashY;
    var pts = [];
    for (var i = 0; i < state.outer.length; i += 1) {
      var n = state.outer[i];
      pts.push({
        x: cx + n.x * r * sqX,
        y: cy + n.y * r * sqY,
        angle: n.angle
      });
    }
    return pts;
  }

  function buildStaticContour(angles, rest, baseR, cx, cy) {
    var pts = [];
    for (var i = 0; i < angles.length; i += 1) {
      var a = angles[i];
      var r = baseR * rest[i];
      pts.push({
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
        angle: a
      });
    }
    return pts;
  }

  function drawStar(ctx, x, y, outerR, innerR, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.beginPath();
    for (var i = 0; i < 8; i += 1) {
      var r = i % 2 === 0 ? outerR : innerR;
      var a = (i / 8) * TWO_PI;
      var px = Math.cos(a) * r;
      var py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawCurvedArcHighlight(ctx, pts, cx, cy, startRad, endRad, insetRatio, width, color, alpha) {
    var len = pts.length;
    if (len < 8) return;
    var arcPts = [];
    for (var i = 0; i < len; i += 1) {
      var a = pts[i].angle;
      var na = a % TWO_PI;
      if (na < 0) na += TWO_PI;
      if (na >= startRad && na <= endRad) {
        arcPts.push({ x: pts[i].x, y: pts[i].y, a: na });
      }
    }
    if (arcPts.length < 3) return;
    arcPts.sort(function (u, v) { return u.a - v.a; });

    var outer = [];
    var inner = [];
    var count = arcPts.length;
    for (var j = 0; j < count; j += 1) {
      var p = arcPts[j];
      var dx = p.x - cx;
      var dy = p.y - cy;
      var dist = Math.hypot(dx, dy) || 1;
      var ux = dx / dist;
      var uy = dy / dist;
      var u = j / (count - 1);
      // Smooth sine bell taper with soft rounded ends (0 at tips, 1 at center)
      var taper = Math.sin(u * Math.PI);
      var halfW = Math.max(0.4, width * 0.52 * Math.pow(taper, 0.85));
      var midX = cx + dx * insetRatio;
      var midY = cy + dy * insetRatio;
      outer.push({ x: midX + ux * halfW, y: midY + uy * halfW });
      inner.push({ x: midX - ux * halfW, y: midY - uy * halfW });
    }

    // Build ONE seamless closed tapered ribbon polygon (no overlapping round caps!)
    var pStart = arcPts[0];
    var pEnd = arcPts[count - 1];
    var grad = ctx.createLinearGradient(
      cx + (pStart.x - cx) * insetRatio,
      cy + (pStart.y - cy) * insetRatio,
      cx + (pEnd.x - cx) * insetRatio,
      cy + (pEnd.y - cy) * insetRatio
    );
    grad.addColorStop(0, hexToRgba(color, 0));
    grad.addColorStop(0.22, hexToRgba(color, alpha * 0.78));
    grad.addColorStop(0.5, hexToRgba(color, alpha));
    grad.addColorStop(0.78, hexToRgba(color, alpha * 0.78));
    grad.addColorStop(1, hexToRgba(color, 0));

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(outer[0].x, outer[0].y);
    var k;
    for (k = 1; k < outer.length - 1; k += 1) {
      ctx.quadraticCurveTo(outer[k].x, outer[k].y, (outer[k].x + outer[k + 1].x) * 0.5, (outer[k].y + outer[k + 1].y) * 0.5);
    }
    ctx.lineTo(outer[outer.length - 1].x, outer[outer.length - 1].y);
    for (k = inner.length - 1; k >= 1; k -= 1) {
      ctx.quadraticCurveTo(inner[k].x, inner[k].y, (inner[k].x + inner[k - 1].x) * 0.5, (inner[k].y + inner[k - 1].y) * 0.5);
    }
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  function drawSurfaceTexture(ctx, item, dots, state, cx, cy, baseR, time, scale) {
    if (!dots || dots.length === 0) return;
    var Physics = window.DecompApp.Physics;
    ctx.save();
    for (var i = 0; i < dots.length; i += 1) {
      var dot = dots[i];
      var depthFactor = dot.depth || 0.75;
      var nx = dot.x * depthFactor;
      var ny = dot.y * depthFactor;
      var pos;
      if (state && Physics && typeof Physics.sampleDeformation === 'function') {
        pos = Physics.sampleDeformation(state, nx, ny, cx, cy, scale);
      } else {
        pos = { x: cx + nx * baseR, y: cy + ny * baseR };
      }
      var r = dot.r * baseR * (0.72 + depthFactor * 0.38);

      if (item.texture === 'bubbles') {
        var bob = Math.sin(time * 1.45 + dot.phase) * 2.2;
        var bx = pos.x;
        var by = pos.y + bob;
        var br = r * 1.32;
        ctx.globalAlpha = dot.alpha * (depthFactor < 0.7 ? 0.52 : 0.78);
        // Subtle dark lower rim for 3D bubble depth
        ctx.fillStyle = hexToRgba(item.shadowColor || '#336666', 0.24);
        ctx.beginPath();
        ctx.arc(bx, by + br * 0.08, br, 0, TWO_PI);
        ctx.fill();
        // Translucent bubble fill
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.arc(bx, by, br * 0.92, 0, TWO_PI);
        ctx.fill();
        // Crisp rim
        ctx.strokeStyle = 'rgba(255,255,255,0.72)';
        ctx.lineWidth = Math.max(0.9, br * 0.16);
        ctx.beginPath();
        ctx.arc(bx, by, br * 0.88, 0, TWO_PI);
        ctx.stroke();
        // Top-left glint
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath();
        ctx.arc(bx - br * 0.32, by - br * 0.32, Math.max(1, br * 0.26), 0, TWO_PI);
        ctx.fill();
      } else if (item.texture === 'sugar') {
        ctx.globalAlpha = dot.alpha * 0.82;
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.rotate(dot.phase);
        var sr = r * 1.1;
        ctx.fillStyle = item.textureColor || 'rgba(255,244,210,0.78)';
        ctx.beginPath();
        ctx.moveTo(0, -sr);
        ctx.lineTo(sr * 0.78, 0);
        ctx.lineTo(0, sr);
        ctx.lineTo(-sr * 0.78, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.88)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
      } else if (item.texture === 'glitter') {
        var twinkle = 0.42 + 0.58 * Math.sin(time * 3.2 + dot.phase);
        ctx.globalAlpha = dot.alpha * twinkle;
        ctx.fillStyle = item.textureColor || 'rgba(255,246,204,0.94)';
        drawStar(ctx, pos.x, pos.y, r * 2.25, r * 0.62, dot.phase + time * 0.42);
      } else {
        // soft velvet dusting
        ctx.globalAlpha = dot.alpha * 0.42;
        ctx.fillStyle = item.textureColor || 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r * 0.92, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawFace(ctx, item, state, cx, cy, baseR, squeezeDepth, blinkAmount, burstStress, scale) {
    var Physics = window.DecompApp.Physics;
    var ink = item.ink || '#5A3434';
    var faceCenter = state && Physics && typeof Physics.sampleDeformation === 'function'
      ? Physics.sampleDeformation(state, 0, 0.03 + squeezeDepth * 0.04, cx, cy, scale)
      : { x: cx, y: cy + baseR * 0.03 };
    var leftEyePt = state && Physics && typeof Physics.sampleDeformation === 'function'
      ? Physics.sampleDeformation(state, -0.255, 0.01 + squeezeDepth * 0.04, cx, cy, scale)
      : { x: cx - baseR * 0.255, y: cy + baseR * 0.01 };
    var rightEyePt = state && Physics && typeof Physics.sampleDeformation === 'function'
      ? Physics.sampleDeformation(state, 0.255, 0.01 + squeezeDepth * 0.04, cx, cy, scale)
      : { x: cx + baseR * 0.255, y: cy + baseR * 0.01 };

    var tilt = Math.atan2(rightEyePt.y - leftEyePt.y, rightEyePt.x - leftEyePt.x);
    var tremor = burstStress > 0.55 ? (Math.sin((state ? state.time : 0) * 52) * (burstStress - 0.55) * 4.2) : 0;
    var fx = faceCenter.x + tremor;
    var fy = faceCenter.y;
    var eyeOffsetX = Math.max(baseR * 0.19, Math.hypot(rightEyePt.x - leftEyePt.x, rightEyePt.y - leftEyePt.y) * 0.5);
    var eyeR = baseR * 0.068;
    var isSquinting = squeezeDepth > 0.44 || burstStress > 0.62;
    var isBlinking = blinkAmount > 0.55;
    var faceStyle = item.face || 'smile';

    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(clamp(tilt, -0.24, 0.24));

    // Soft radial blush cheeks embedded under silicone surface
    var cheekX = eyeOffsetX + baseR * 0.16;
    var cheekY = baseR * 0.135;
    var cheekR = baseR * (0.155 + squeezeDepth * 0.045);
    var blushColor = item.cheeks || 'rgba(242, 102, 122, 0.5)';
    var cGradL = ctx.createRadialGradient(-cheekX, cheekY, cheekR * 0.1, -cheekX, cheekY, cheekR);
    cGradL.addColorStop(0, blushColor);
    cGradL.addColorStop(1, 'rgba(255,140,160,0)');
    ctx.fillStyle = cGradL;
    ctx.beginPath();
    ctx.ellipse(-cheekX, cheekY, cheekR, cheekR * 0.68, 0, 0, TWO_PI);
    ctx.fill();

    var cGradR = ctx.createRadialGradient(cheekX, cheekY, cheekR * 0.1, cheekX, cheekY, cheekR);
    cGradR.addColorStop(0, blushColor);
    cGradR.addColorStop(1, 'rgba(255,140,160,0)');
    ctx.fillStyle = cGradR;
    ctx.beginPath();
    ctx.ellipse(cheekX, cheekY, cheekR, cheekR * 0.68, 0, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.3, baseR * 0.043);
    ctx.globalAlpha = 0.9;

    if (isSquinting) {
      var s = eyeR * 1.16;
      ctx.beginPath();
      ctx.moveTo(-eyeOffsetX - s, -s * 0.72);
      ctx.lineTo(-eyeOffsetX + s * 0.68, 0);
      ctx.lineTo(-eyeOffsetX - s, s * 0.72);
      ctx.moveTo(eyeOffsetX + s, -s * 0.72);
      ctx.lineTo(eyeOffsetX - s * 0.68, 0);
      ctx.lineTo(eyeOffsetX + s, s * 0.72);
      ctx.stroke();
    } else if (isBlinking || faceStyle === 'sleepy') {
      ctx.beginPath();
      ctx.arc(-eyeOffsetX, eyeR * 0.12, eyeR * 1.05, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(eyeOffsetX, eyeR * 0.12, eyeR * 1.05, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    } else if (faceStyle === 'wink') {
      ctx.beginPath();
      ctx.arc(-eyeOffsetX, 0, eyeR * 1.04, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-eyeOffsetX - eyeR * 0.3, -eyeR * 0.32, eyeR * 0.36, 0, TWO_PI);
      ctx.arc(-eyeOffsetX + eyeR * 0.28, eyeR * 0.26, eyeR * 0.15, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(eyeOffsetX - eyeR * 1.15, 0);
      ctx.quadraticCurveTo(eyeOffsetX, -eyeR * 1.1, eyeOffsetX + eyeR * 1.15, 0);
      ctx.stroke();
    } else if (faceStyle === 'crescent') {
      ctx.beginPath();
      ctx.arc(-eyeOffsetX, eyeR * 0.35, eyeR * 1.08, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(eyeOffsetX, eyeR * 0.35, eyeR * 1.08, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
      ctx.fillStyle = '#FFF7BF';
      drawStar(ctx, -eyeOffsetX - eyeR * 0.9, -eyeR * 0.9, eyeR * 0.74, eyeR * 0.25, 0.2);
      drawStar(ctx, eyeOffsetX + eyeR * 0.95, -eyeR * 0.85, eyeR * 0.62, eyeR * 0.22, -0.3);
      ctx.fillStyle = ink;
    } else if (faceStyle === 'starry') {
      drawStar(ctx, -eyeOffsetX, 0, eyeR * 1.4, eyeR * 0.54, 0);
      drawStar(ctx, eyeOffsetX, 0, eyeR * 1.4, eyeR * 0.54, 0);
      ctx.fillStyle = '#FFF9CF';
      ctx.beginPath();
      ctx.arc(-eyeOffsetX - eyeR * 0.22, -eyeR * 0.22, eyeR * 0.26, 0, TWO_PI);
      ctx.arc(eyeOffsetX - eyeR * 0.22, -eyeR * 0.22, eyeR * 0.26, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = ink;
    } else if (faceStyle === 'surprised') {
      ctx.beginPath();
      ctx.arc(-eyeOffsetX, 0, eyeR * 1.16, 0, TWO_PI);
      ctx.arc(eyeOffsetX, 0, eyeR * 1.16, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-eyeOffsetX - eyeR * 0.34, -eyeR * 0.34, eyeR * 0.38, 0, TWO_PI);
      ctx.arc(eyeOffsetX - eyeR * 0.34, -eyeR * 0.34, eyeR * 0.38, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = ink;
    } else {
      ctx.beginPath();
      ctx.arc(-eyeOffsetX, 0, eyeR * 1.05, 0, TWO_PI);
      ctx.arc(eyeOffsetX, 0, eyeR * 1.05, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-eyeOffsetX - eyeR * 0.28, -eyeR * 0.32, eyeR * 0.37, 0, TWO_PI);
      ctx.arc(eyeOffsetX - eyeR * 0.28, -eyeR * 0.32, eyeR * 0.37, 0, TWO_PI);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-eyeOffsetX + eyeR * 0.32, eyeR * 0.28, eyeR * 0.16, 0, TWO_PI);
      ctx.arc(eyeOffsetX + eyeR * 0.32, eyeR * 0.28, eyeR * 0.16, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = ink;
    }

    // Mouth
    var mouthY = baseR * 0.155;
    if (isSquinting || faceStyle === 'surprised') {
      ctx.beginPath();
      ctx.ellipse(0, mouthY + eyeR * 0.12, eyeR * (isSquinting ? 0.88 : 0.65), eyeR * (isSquinting ? 0.96 : 0.72), 0, 0, TWO_PI);
      ctx.fillStyle = 'rgba(232, 86, 112, 0.8)';
      ctx.fill();
      ctx.stroke();
    } else if (faceStyle === 'cat') {
      ctx.beginPath();
      ctx.arc(-eyeR * 0.56, mouthY, eyeR * 0.56, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.arc(eyeR * 0.56, mouthY, eyeR * 0.56, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();
    } else if (faceStyle === 'sleepy') {
      ctx.beginPath();
      ctx.arc(0, mouthY + eyeR * 0.1, eyeR * 0.48, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, mouthY - eyeR * 0.08, eyeR * 0.92, 0.16 * Math.PI, 0.84 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawSingleDimple(ctx, item, x, y, radius, depth, active) {
    if (depth <= 0.03) return;
    var r = radius;
    ctx.save();

    // 1. Soft broad displaced silicone bulge ring around fingertip
    var rimGrad = ctx.createRadialGradient(x, y, r * 0.52, x, y, r * 1.48);
    rimGrad.addColorStop(0, 'rgba(255,255,255,0)');
    rimGrad.addColorStop(0.52, 'rgba(255,255,255,' + (0.24 * depth) + ')');
    rimGrad.addColorStop(0.78, 'rgba(255,255,255,' + (0.08 * depth) + ')');
    rimGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.48, 0, TWO_PI);
    ctx.fill();

    // 2. Inverted concave shading: top-left inner wall is shaded (opposite of convex bump!)
    var shadowX = x - r * 0.28;
    var shadowY = y - r * 0.28;
    var pitGrad = ctx.createRadialGradient(shadowX, shadowY, r * 0.05, x - r * 0.06, y - r * 0.06, r * 1.05);
    pitGrad.addColorStop(0, hexToRgba(item.shadowColor || '#703030', 0.44 * depth));
    pitGrad.addColorStop(0.48, hexToRgba(item.shadowColor || '#703030', 0.24 * depth));
    pitGrad.addColorStop(0.82, hexToRgba(item.shadowColor || '#703030', 0.06 * depth));
    pitGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pitGrad;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.05, 0, TWO_PI);
    ctx.fill();

    // 3. Soft feathered lower-right inner wall lit sheen (organic radial crescent, NO hard arc!)
    var litGrad = ctx.createRadialGradient(x + r * 0.34, y + r * 0.34, r * 0.04, x + r * 0.2, y + r * 0.2, r * 0.88);
    litGrad.addColorStop(0, 'rgba(255,255,255,' + (0.48 * depth) + ')');
    litGrad.addColorStop(0.45, hexToRgba(item.coreColor || '#FFFFFF', 0.2 * depth));
    litGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.96, 0, TWO_PI);
    ctx.clip();
    ctx.fillStyle = litGrad;
    ctx.fillRect(x - r * 1.1, y - r * 1.1, r * 2.2, r * 2.2);
    ctx.restore();

    // 4. Thin pressed floor SSS glowing translucently under fingertip
    var sssGrad = ctx.createRadialGradient(x + r * 0.06, y + r * 0.08, 1, x, y, r * 0.68);
    sssGrad.addColorStop(0, hexToRgba(item.coreColor || '#FFFFFF', 0.42 * depth));
    sssGrad.addColorStop(0.55, hexToRgba(item.sssColor || item.bodyTop, 0.2 * depth));
    sssGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sssGrad;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.68, 0, TWO_PI);
    ctx.fill();

    // 5. Soft diffused fingertip contact halo (no hard wireframe circle!)
    if (active) {
      var tipGrad = ctx.createRadialGradient(x, y, r * 0.06, x, y, r * 0.56);
      tipGrad.addColorStop(0, 'rgba(255,255,255,' + (0.34 * depth) + ')');
      tipGrad.addColorStop(0.65, 'rgba(255,255,255,' + (0.12 * depth) + ')');
      tipGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = tipGrad;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.56, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawShellOverlay(ctx, state, cx, cy, pts) {
    var item = state.item;
    if (!item.hasShell || state.shellState === 'broken') return;
    var grow = state.shellRegrow;
    if (grow <= 0.02) return;

    ctx.save();
    traceSmoothClosedPath(ctx, pts);
    ctx.clip();

    // Thin glossy glaze shell coat
    var grad = ctx.createRadialGradient(
      cx - state.baseRadius * 0.34,
      cy - state.baseRadius * 0.38,
      state.baseRadius * 0.14,
      cx,
      cy,
      state.baseRadius * 1.14
    );
    grad.addColorStop(0, 'rgba(255,255,255,0.44)');
    grad.addColorStop(0.58, item.shellColor || 'rgba(255,245,235,0.3)');
    grad.addColorStop(1, 'rgba(255,255,255,0.18)');
    ctx.globalAlpha = 0.38 * grow + state.shellStress * 0.2;
    ctx.fillStyle = grad;
    ctx.fillRect(cx - state.baseRadius * 1.6, cy - state.baseRadius * 1.6, state.baseRadius * 3.2, state.baseRadius * 3.2);

    // Crisp outer rim of glaze
    traceSmoothClosedPath(ctx, pts);
    ctx.globalAlpha = 0.78 * grow;
    ctx.strokeStyle = item.shellEdge || 'rgba(255,255,255,0.92)';
    ctx.lineWidth = Math.max(2.4, state.baseRadius * 0.036);
    ctx.stroke();

    // Branching radial glass cracks originating from actual press point
    if (state.shellStress > 0.14) {
      var Physics = window.DecompApp.Physics;
      var visibleRatio = clamp((state.shellStress - 0.14) / 0.72, 0, 1);
      var lineCount = state.crackLines.length;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Tiny faceted sheen near impact point
      if (state.crackSeeded) {
        var org = Physics.sampleDeformation(state, state.crackOriginX, state.crackOriginY, cx, cy, 1);
        var sheenGrad = ctx.createRadialGradient(org.x, org.y, 1, org.x, org.y, state.baseRadius * 0.22);
        sheenGrad.addColorStop(0, 'rgba(255,255,255,' + (0.62 * visibleRatio) + ')');
        sheenGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sheenGrad;
        ctx.beginPath();
        ctx.arc(org.x, org.y, state.baseRadius * 0.22, 0, TWO_PI);
        ctx.fill();
      }

      for (var i = 0; i < lineCount; i += 1) {
        var lineWeight = i / lineCount;
        if (visibleRatio < lineWeight * 0.68) continue;
        var line = state.crackLines[i];
        var segs = line.segs;
        var maxSegs = Math.max(2, Math.ceil(segs.length * clamp((visibleRatio - lineWeight * 0.35) * 1.58, 0, 1)));

        ctx.beginPath();
        for (var s = 0; s < maxSegs && s < segs.length; s += 1) {
          var pt = segs[s];
          var sp = Physics.sampleDeformation(state, pt.x, pt.y, cx, cy, 1);
          if (s === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        }
        ctx.globalAlpha = 0.54 * visibleRatio;
        ctx.strokeStyle = hexToRgba(item.shadowColor || '#583228', 0.72);
        ctx.lineWidth = 3.8;
        ctx.stroke();

        ctx.globalAlpha = 0.96 * visibleRatio;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.9;
        ctx.stroke();

        if (line.branch && visibleRatio > 0.38) {
          ctx.beginPath();
          for (var b = 0; b < line.branch.length; b += 1) {
            var bp = Physics.sampleDeformation(state, line.branch[b].x, line.branch[b].y, cx, cy, 1);
            if (b === 0) ctx.moveTo(bp.x, bp.y);
            else ctx.lineTo(bp.x, bp.y);
          }
          ctx.globalAlpha = 0.84 * visibleRatio;
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.45;
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  function drawSquishyBody(ctx, item, pts, state, cx, cy, baseR, dots, time, squeezeDepth, blinkAmount, scale) {
    var gloss = item.glossiness !== undefined ? item.glossiness : 0.78;
    var trans = item.translucency !== undefined ? item.translucency : 0.72;
    var s = scale === undefined ? 1 : scale;
    var rScaled = baseR * s;
    var isMatte = item.finish === 'matte-mochi' || item.finish === 'velvet-powder';
    var isHolo = item.finish === 'holo-gel';

    // 1. Base translucent volumetric gradient
    var lightX = cx - rScaled * 0.34;
    var lightY = cy - rScaled * 0.4;
    var grad = ctx.createRadialGradient(lightX, lightY, rScaled * 0.08, cx + rScaled * 0.08, cy + rScaled * 0.14, rScaled * 1.24);
    grad.addColorStop(0, item.bodyTop);
    grad.addColorStop(0.42, item.bodyMid);
    grad.addColorStop(0.84, item.bodyBottom);
    grad.addColorStop(1, item.shadowColor || item.bodyBottom);

    traceSmoothClosedPath(ctx, pts);
    ctx.fillStyle = grad;
    ctx.fill();

    // Clip all interior optical layers
    ctx.save();
    traceSmoothClosedPath(ctx, pts);
    ctx.clip();

    // 2. Parallax inner creamy/dense core (shifts behind surface during wobble -> 3D thick skin!)
    var coreOffX = state ? state.coreX * rScaled * 0.85 : 0;
    var coreOffY = state ? state.coreY * rScaled * 0.85 : 0;
    var coreX = cx + coreOffX - rScaled * 0.06;
    var coreY = cy + coreOffY - rScaled * 0.08;
    var coreGrad = ctx.createRadialGradient(coreX - rScaled * 0.08, coreY - rScaled * 0.1, rScaled * 0.06, coreX, coreY, rScaled * 0.72);
    coreGrad.addColorStop(0, hexToRgba(item.coreColor || '#FFFFFF', 0.48 + (1 - trans) * 0.24));
    coreGrad.addColorStop(0.55, hexToRgba(item.bodyTop, 0.28));
    coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(coreX, coreY, rScaled * 0.72, 0, TWO_PI);
    ctx.fill();

    // 3. Subsurface scattering (SSS) warm backlit edge glow
    ctx.save();
    traceSmoothClosedPath(ctx, pts);
    ctx.strokeStyle = hexToRgba(item.sssColor || item.bodyTop, 0.34 + trans * 0.24);
    ctx.lineWidth = Math.max(10, rScaled * 0.22);
    ctx.globalAlpha = 0.45 + trans * 0.2;
    ctx.stroke();

    ctx.strokeStyle = hexToRgba(item.rimColor || '#FFFFFF', 0.56);
    ctx.lineWidth = Math.max(4, rScaled * 0.078);
    ctx.globalAlpha = 0.42 + trans * 0.22;
    ctx.stroke();
    ctx.restore();

    // 4. Lower internal shadow crescent for fat belly weight (full bounds => zero clipped seam!)
    var bellyShadow = ctx.createRadialGradient(
      cx + rScaled * 0.18,
      cy + rScaled * 0.56,
      rScaled * 0.06,
      cx + rScaled * 0.06,
      cy + rScaled * 0.42,
      rScaled * 0.88
    );
    bellyShadow.addColorStop(0, hexToRgba(item.shadowColor || item.bodyBottom, 0.24));
    bellyShadow.addColorStop(0.62, hexToRgba(item.shadowColor || item.bodyBottom, 0.08));
    bellyShadow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bellyShadow;
    ctx.fillRect(cx - rScaled * 1.5, cy - rScaled * 1.5, rScaled * 3, rScaled * 3);

    // 5. Table bounce light (warm upward glow into translucent bottom rim)
    var bounceGrad = ctx.createRadialGradient(cx, cy + rScaled * 0.82, rScaled * 0.06, cx, cy + rScaled * 0.72, rScaled * 0.68);
    bounceGrad.addColorStop(0, hexToRgba(item.causticColor || '#FFFFFF', 0.36 + trans * 0.26));
    bounceGrad.addColorStop(0.55, hexToRgba(item.coreColor || '#FFFFFF', 0.14));
    bounceGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bounceGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy + rScaled * 0.74, rScaled * 0.76, rScaled * 0.34, 0, 0, TWO_PI);
    ctx.fill();

    // 6. Iridescent holo glaze shift for legend item
    if (isHolo) {
      var holoGrad = ctx.createLinearGradient(cx - rScaled, cy - rScaled, cx + rScaled, cy + rScaled);
      var shift = 0.5 + 0.5 * Math.sin(time * 1.6);
      holoGrad.addColorStop(0, 'rgba(130, 232, 255, 0.28)');
      holoGrad.addColorStop(0.3 + shift * 0.16, 'rgba(255, 212, 130, 0.22)');
      holoGrad.addColorStop(0.68, 'rgba(255, 136, 224, 0.28)');
      holoGrad.addColorStop(1, 'rgba(148, 178, 255, 0.26)');
      ctx.fillStyle = holoGrad;
      ctx.fillRect(cx - rScaled * 1.4, cy - rScaled * 1.4, rScaled * 2.8, rScaled * 2.8);
    }

    // 7. Matte micro-grain texture (cached offscreen canvas) for mochi/velvet
    if (isMatte) {
      var grainCanvas = ensureGrainPatternCanvas();
      if (grainCanvas) {
        var pat = ctx.createPattern(grainCanvas, 'repeat');
        if (pat) {
          ctx.save();
          ctx.globalAlpha = item.finish === 'velvet-powder' ? 0.65 : 0.42;
          ctx.fillStyle = pat;
          ctx.fillRect(cx - rScaled * 1.4, cy - rScaled * 1.4, rScaled * 2.8, rScaled * 2.8);
          ctx.restore();
        }
      }
    }

    // 8. Dual-depth suspended inclusions (3D bubbles, crystals, glitter, powder)
    drawSurfaceTexture(ctx, item, dots, state, cx, cy, rScaled, time, s);

    // 9. Subsurface face (slightly embedded beneath wet specular!)
    drawFace(ctx, item, state, cx, cy, rScaled, squeezeDepth, blinkAmount, state ? state.burstStress : 0, s);

    // 10. 3D local concave dimples (memory dents + active finger dent)
    if (state) {
      var Physics = window.DecompApp.Physics;
      for (var m = 0; m < state.memoryDents.length; m += 1) {
        var md = state.memoryDents[m];
        var mp = Physics.sampleDeformation(state, md.x, md.y, cx, cy, s);
        drawSingleDimple(ctx, item, mp.x, mp.y, rScaled * md.radius, md.depth, false);
      }
      if (state.dentDepth > 0.04) {
        var dp = Physics.sampleDeformation(state, state.dentX, state.dentY, cx, cy, s);
        drawSingleDimple(ctx, item, dp.x, dp.y, rScaled * state.dentRadius, state.dentDepth, state.pointerActive && state.pointerInside);
      }
    }

    // 11. Subtle burst-pressure internal shimmer when close to popping
    if (state && state.burstStress > 0.35 && state.burstPhase === 'whole') {
      var pulse = 0.5 + 0.5 * Math.sin(time * 22);
      var st = (state.burstStress - 0.35) / 0.65;
      var warnGrad = ctx.createRadialGradient(cx, cy, rScaled * 0.2, cx, cy, rScaled);
      warnGrad.addColorStop(0, hexToRgba(item.coreColor || '#FFFFFF', 0.16 * st * pulse));
      warnGrad.addColorStop(0.85, hexToRgba(item.sssColor || '#FFFFFF', 0.28 * st));
      warnGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = warnGrad;
      ctx.fillRect(cx - rScaled * 1.4, cy - rScaled * 1.4, rScaled * 2.8, rScaled * 2.8);
    }

    // 12. Contour-hugging curved specular highlight ribbons (seamless tapered polygon!)
    var ribbonW = rScaled * (isMatte ? 0.165 : 0.115);
    var ribbonAlpha = isMatte ? 0.46 : (0.62 + gloss * 0.28);
    // Primary upper-left curved softbox strip (angles 194°..268° -> 3.38..4.68 rad)
    drawCurvedArcHighlight(ctx, pts, cx, cy, 3.38, 4.68, isMatte ? 0.79 : 0.84, ribbonW, '#FFFFFF', ribbonAlpha);
    // Crisp secondary pinpoint streak inside the curve for wet jelly
    if (!isMatte) {
      drawCurvedArcHighlight(ctx, pts, cx, cy, 3.66, 4.4, 0.845, ribbonW * 0.38, '#FFFFFF', Math.min(0.95, 0.74 + gloss * 0.22));
    }
    // Opposing subtle Fresnel lower-right rim reflection (angles 22°..84° -> 0.38..1.47 rad)
    drawCurvedArcHighlight(ctx, pts, cx, cy, 0.38, 1.47, 0.9, rScaled * 0.058, item.coreColor || '#FFFFFF', 0.42 + trans * 0.22);

    // Extra crisp top-left droplet glint dot for glassy finishes
    if (gloss > 0.72) {
      var glintX = cx - rScaled * 0.47;
      var glintY = cy - rScaled * 0.24;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.68 + gloss * 0.22) + ')';
      ctx.beginPath();
      ctx.ellipse(glintX, glintY, rScaled * 0.058, rScaled * 0.038, -0.58, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();

    // 13. Subtle rich tinted outer definition contour (never flat black/grey)
    traceSmoothClosedPath(ctx, pts);
    ctx.strokeStyle = hexToRgba(item.shadowColor || item.bodyBottom, 0.26);
    ctx.lineWidth = Math.max(1.4, rScaled * 0.018);
    ctx.stroke();
  }

  function drawBurstAndCoalesce(ctx, state, cx, cy) {
    var item = state.item;
    var baseR = state.baseRadius;
    var blobs = state.burstBlobs;
    var i;
    var blob;

    // Draw coalescing core regrowth first
    if (state.burstPhase === 'coalescing' || state.coreScale > 0.26) {
      var cs = state.coreScale;
      if (cs > 0.08) {
        // Viscous neck tendrils bridging approaching blobs to the core
        if (state.burstPhase === 'coalescing') {
          ctx.save();
          for (i = 0; i < blobs.length; i += 1) {
            blob = blobs[i];
            if (blob.merged) continue;
            var dx = blob.x - cx;
            var dy = blob.y - cy;
            var d = Math.hypot(dx, dy);
            var reach = baseR * (0.72 + cs * 0.65);
            if (d > baseR * 0.14 && d < reach) {
              var ux = dx / d;
              var uy = dy / d;
              var px = -uy;
              var py = ux;
              var tRatio = 1 - d / reach;
              var neckW = Math.max(4, blob.r * (0.48 + tRatio * 0.55));
              var coreEdgeX = cx + ux * baseR * cs * 0.56;
              var coreEdgeY = cy + uy * baseR * cs * 0.56;
              var midX = (coreEdgeX + blob.x) * 0.5;
              var midY = (coreEdgeY + blob.y) * 0.5;

              ctx.beginPath();
              ctx.moveTo(coreEdgeX + px * neckW, coreEdgeY + py * neckW);
              ctx.quadraticCurveTo(midX + px * neckW * 0.22, midY + py * neckW * 0.22, blob.x + px * blob.r * 0.62, blob.y + py * blob.r * 0.62);
              ctx.lineTo(blob.x - px * blob.r * 0.62, blob.y - py * blob.r * 0.62);
              ctx.quadraticCurveTo(midX - px * neckW * 0.22, midY - py * neckW * 0.22, coreEdgeX - px * neckW, coreEdgeY - py * neckW);
              ctx.closePath();

              var tg = ctx.createLinearGradient(coreEdgeX, coreEdgeY, blob.x, blob.y);
              tg.addColorStop(0, hexToRgba(item.bodyMid, 0.72 * tRatio + 0.18));
              tg.addColorStop(0.5, hexToRgba(item.sssColor || item.bodyTop, 0.65 * tRatio + 0.18));
              tg.addColorStop(1, hexToRgba(item.bodyTop, 0.8 * tRatio + 0.12));
              ctx.fillStyle = tg;
              ctx.fill();

              // Tiny wet thread highlight
              ctx.strokeStyle = 'rgba(255,255,255,' + (0.42 * tRatio) + ')';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(coreEdgeX + px * neckW * 0.35, coreEdgeY + py * neckW * 0.35);
              ctx.quadraticCurveTo(midX, midY, blob.x + px * blob.r * 0.2, blob.y + py * blob.r * 0.2);
              ctx.stroke();
            }
          }
          ctx.restore();
        }

        // Core body
        var pts = buildPointsFromMesh(state, cx, cy, cs);
        drawSquishyBody(ctx, item, pts, state, cx, cy, baseR, state.textureDots, state.time, 0, state.blinkAmount, cs);
      }
    }

    // Draw flying/regrouping 3D jelly blobs
    for (i = 0; i < blobs.length; i += 1) {
      blob = blobs[i];
      if (blob.merged) continue;
      var spd = Math.hypot(blob.vx, blob.vy);
      var stretch = clamp(1 + spd * 0.00072, 1, 1.3);
      var moveAng = spd > 18 ? Math.atan2(blob.vy, blob.vx) : blob.rot;

      // Mini grounded shadow
      ctx.fillStyle = hexToRgba(item.shadowColor || item.bodyBottom, 0.12);
      ctx.beginPath();
      ctx.ellipse(blob.x + 2, blob.y + blob.r * 0.92, blob.r * 0.85, blob.r * 0.28, 0, 0, TWO_PI);
      ctx.fill();

      ctx.save();
      ctx.translate(blob.x, blob.y);
      ctx.rotate(moveAng);
      ctx.scale(stretch, 1 / Math.sqrt(stretch));
      ctx.globalAlpha = blob.opacity;

      var br = blob.r;
      var bGrad = ctx.createRadialGradient(-br * 0.32, -br * 0.34, br * 0.08, 0, 0, br * 1.15);
      bGrad.addColorStop(0, item.coreColor || item.bodyTop);
      bGrad.addColorStop(0.45, blob.tint > 0.5 ? item.bodyTop : item.bodyMid);
      bGrad.addColorStop(0.88, item.bodyBottom);
      bGrad.addColorStop(1, item.shadowColor || item.bodyBottom);
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.arc(0, 0, br, 0, TWO_PI);
      ctx.fill();

      // Inner SSS rim
      ctx.strokeStyle = hexToRgba(item.sssColor || item.rimColor, 0.58);
      ctx.lineWidth = Math.max(1.4, br * 0.12);
      ctx.stroke();

      // Sharp wet specular dot
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath();
      ctx.ellipse(-br * 0.34, -br * 0.36, br * 0.28, br * 0.15, -0.6, 0, TWO_PI);
      ctx.fill();

      ctx.restore();
    }

    // Tiny droplets
    for (i = 0; i < state.burstDroplets.length; i += 1) {
      var dr = state.burstDroplets[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, dr.life / (dr.maxLife * 0.6)));
      ctx.fillStyle = item.bodyTop;
      ctx.beginPath();
      ctx.arc(dr.x, dr.y, dr.r, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(dr.x - dr.r * 0.3, dr.y - dr.r * 0.3, dr.r * 0.36, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawStudioBaseAndShadow(ctx, item, state, cx, cy, baseR, bodyScale) {
    var trans = item.translucency !== undefined ? item.translucency : 0.72;
    var squeeze = state ? state.squeezeDepth : 0;
    var padY = (state ? state.centerY : cy) + baseR * 0.9;

    // 1. Frosted acrylic coaster pad behind/underneath squishy for grounded depth
    var padRx = baseR * 1.18;
    var padRy = baseR * 0.32;
    var padGrad = ctx.createRadialGradient(state ? state.centerX : cx, padY - 6, baseR * 0.12, state ? state.centerX : cx, padY, padRx * 1.15);
    padGrad.addColorStop(0, 'rgba(255,255,255,0.74)');
    padGrad.addColorStop(0.68, 'rgba(255,246,240,0.42)');
    padGrad.addColorStop(1, 'rgba(255,246,240,0)');
    ctx.fillStyle = padGrad;
    ctx.beginPath();
    ctx.ellipse(state ? state.centerX : cx, padY, padRx * 1.15, padRy * 1.25, 0, 0, TWO_PI);
    ctx.fill();

    // Crisp faint coaster rim highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.62)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(state ? state.centerX : cx, padY, padRx * 0.98, padRy * 0.86, 0, 0, TWO_PI);
    ctx.stroke();

    // 2. Soft offset cast shadow (away from top-left light)
    var sScale = (0.94 + squeeze * 0.16) * (bodyScale || 1);
    var castX = cx + baseR * 0.12;
    var castY = padY + baseR * 0.04;
    var castGrad = ctx.createRadialGradient(castX, castY, baseR * 0.08, castX, castY, baseR * 0.98 * sScale);
    castGrad.addColorStop(0, hexToRgba(item.shadowColor || '#7C4234', 0.28));
    castGrad.addColorStop(0.56, hexToRgba(item.shadowColor || '#7C4234', 0.12));
    castGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = castGrad;
    ctx.beginPath();
    ctx.ellipse(castX, castY, baseR * 0.98 * sScale, baseR * 0.24 * sScale, 0, 0, TWO_PI);
    ctx.fill();

    // 3. Colored caustic transmitted light pool (instant translucent jelly cue!)
    var causticX = cx + baseR * 0.16;
    var causticY = padY + baseR * 0.025;
    var cGrad = ctx.createRadialGradient(causticX, causticY, baseR * 0.04, causticX, causticY, baseR * 0.62 * sScale);
    cGrad.addColorStop(0, hexToRgba(item.causticColor || item.sssColor || item.bodyTop, 0.36 + trans * 0.28));
    cGrad.addColorStop(0.55, hexToRgba(item.sssColor || item.bodyMid, 0.14 + trans * 0.12));
    cGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.ellipse(causticX, causticY, baseR * 0.62 * sScale, baseR * 0.145 * sScale, 0, 0, TWO_PI);
    ctx.fill();

    // 4. Tight ambient occlusion contact shadow
    var aoGrad = ctx.createRadialGradient(cx, padY - baseR * 0.015, baseR * 0.04, cx, padY - baseR * 0.015, baseR * 0.72 * sScale);
    aoGrad.addColorStop(0, hexToRgba(item.shadowColor || '#683024', 0.34 + squeeze * 0.14));
    aoGrad.addColorStop(0.65, hexToRgba(item.shadowColor || '#683024', 0.1));
    aoGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aoGrad;
    ctx.beginPath();
    ctx.ellipse(cx, padY - baseR * 0.015, baseR * 0.72 * sScale, baseR * 0.12 * sScale, 0, 0, TWO_PI);
    ctx.fill();
  }

  function render(ctx, width, height, state) {
    ctx.save();
    ctx.clearRect(0, 0, width, height);

    var shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    var shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    var cx = state.centerX + state.offsetX + shakeX;
    var cy = state.centerY + state.offsetY + shakeY;
    var baseR = state.baseRadius;
    var item = state.item;

    // Soft studio backlight halo behind squishy
    var haloGrad = ctx.createRadialGradient(state.centerX, state.centerY - baseR * 0.15, baseR * 0.25, state.centerX, state.centerY, baseR * 1.62);
    haloGrad.addColorStop(0, 'rgba(255,255,255,0.62)');
    haloGrad.addColorStop(0.6, 'rgba(255,255,255,0.16)');
    haloGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(state.centerX, state.centerY, baseR * 1.62, 0, TWO_PI);
    ctx.fill();

    var shadowScale = state.burstPhase === 'whole' ? 1 : (0.35 + state.coreScale * 0.65);
    drawStudioBaseAndShadow(ctx, item, state, cx, cy, baseR, shadowScale);

    if (state.burstPhase === 'whole') {
      var pts = buildPointsFromMesh(state, cx, cy, 1);
      drawSquishyBody(ctx, item, pts, state, cx, cy, baseR, state.textureDots, state.time, state.squeezeDepth, state.blinkAmount, 1);
      drawShellOverlay(ctx, state, cx, cy, pts);
    } else {
      drawBurstAndCoalesce(ctx, state, cx, cy);
    }

    // Expanding touch ripples
    var i;
    for (i = 0; i < state.ripples.length; i += 1) {
      var rp = state.ripples[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, rp.alpha);
      ctx.strokeStyle = rp.color || '#FFFFFF';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    // Flying crispy shards (with glossy thickness bevel)
    for (i = 0; i < state.shards.length; i += 1) {
      var sh = state.shards[i];
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.globalAlpha = Math.max(0, Math.min(1, sh.life / (sh.maxLife * 0.58)));
      ctx.beginPath();
      ctx.moveTo(sh.pts[0].x, sh.pts[0].y);
      for (var p = 1; p < sh.pts.length; p += 1) {
        ctx.lineTo(sh.pts[p].x, sh.pts[p].y);
      }
      ctx.closePath();
      ctx.fillStyle = sh.color;
      ctx.fill();
      ctx.strokeStyle = sh.edge;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      // Facet glint line
      ctx.strokeStyle = 'rgba(255,255,255,0.82)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sh.pts[0].x * 0.5, sh.pts[0].y * 0.5);
      ctx.lineTo(sh.pts[1].x * 0.6, sh.pts[1].y * 0.6);
      ctx.stroke();
      ctx.restore();
    }

    // Sparkles
    for (i = 0; i < state.sparkles.length; i += 1) {
      var sp = state.sparkles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, sp.life / sp.maxLife));
      ctx.fillStyle = sp.color;
      drawStar(ctx, sp.x, sp.y, sp.size, sp.size * 0.36, sp.rot);
      ctx.restore();
    }

    // Floating micro feedback pills
    for (i = 0; i < state.popups.length; i += 1) {
      var pp = state.popups[i];
      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.scale(pp.scale, pp.scale);
      ctx.globalAlpha = Math.max(0, Math.min(1, (pp.life / pp.maxLife) * 1.4));
      ctx.font = '700 16px system-ui, -apple-system, BlinkMacSystemFont, "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var tw = ctx.measureText(pp.text).width;
      var pw = tw + 22;
      var ph = 29;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      drawRoundRect(ctx, -pw * 0.5, -ph * 0.5, pw, ph, 14.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 82, 68, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, 0, 1);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawThumbnail(canvas, item, options) {
    if (!canvas || !canvas.getContext) return;
    var opts = options || {};
    var size = opts.size || 96;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    var ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    var physics = window.DecompApp.Physics;
    var count = physics.NODE_COUNT;
    var angles = [];
    var rest = [];
    for (var i = 0; i < count; i += 1) {
      var a = (i / count) * TWO_PI;
      angles.push(a);
      rest.push(physics.getShapeFactor(a, item.shape));
    }

    var cx = size * 0.5;
    var cy = size * 0.53;
    var baseR = size * 0.34;
    var pts = buildStaticContour(angles, rest, baseR, cx, cy);

    if (opts.silhouette) {
      traceSmoothClosedPath(ctx, pts);
      ctx.fillStyle = '#E5D5CA';
      ctx.fill();
      ctx.strokeStyle = '#C9B3A5';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#9D8376';
      ctx.font = '800 ' + Math.round(size * 0.32) + 'px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', cx, cy + 2);
      ctx.restore();
      return;
    }

    // Mini caustic shadow
    var sY = cy + baseR * 0.94;
    var cGrad = ctx.createRadialGradient(cx + baseR * 0.08, sY, baseR * 0.05, cx + baseR * 0.08, sY, baseR * 0.8);
    cGrad.addColorStop(0, hexToRgba(item.causticColor || item.shadowColor || '#784438', 0.34));
    cGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.ellipse(cx + baseR * 0.08, sY, baseR * 0.8, baseR * 0.2, 0, 0, TWO_PI);
    ctx.fill();

    var dots = opts.dots || [];
    drawSquishyBody(ctx, item, pts, null, cx, cy, baseR, dots, opts.time || 0, 0, 0, 1);

    if (item.hasShell) {
      ctx.save();
      traceSmoothClosedPath(ctx, pts);
      ctx.strokeStyle = item.shellEdge || 'rgba(255,255,255,0.88)';
      ctx.lineWidth = Math.max(1.8, baseR * 0.05);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  window.DecompApp.Renderer = {
    render: render,
    drawThumbnail: drawThumbnail
  };
})();