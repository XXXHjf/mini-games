(function () {
  'use strict';

  if (!window.DecompApp) {
    window.DecompApp = {};
  }

  var TWO_PI = Math.PI * 2;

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

  function buildContourPoints(angles, rest, disp, baseR, squashX, squashY, cx, cy, scale) {
    var pts = [];
    var s = scale === undefined ? 1 : scale;
    for (var i = 0; i < angles.length; i += 1) {
      var a = angles[i];
      var factor = rest[i] + (disp ? disp[i] : 0);
      if (factor < 0.48) factor = 0.48;
      var r = baseR * factor * s;
      pts.push({
        x: cx + Math.cos(a) * r * squashX,
        y: cy + Math.sin(a) * r * squashY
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

  function drawTexture(ctx, item, dots, cx, cy, baseR, time) {
    ctx.save();
    for (var i = 0; i < dots.length; i += 1) {
      var dot = dots[i];
      var x = cx + dot.x * baseR;
      var y = cy + dot.y * baseR;
      var r = dot.r * baseR;
      ctx.fillStyle = item.textureColor || 'rgba(255,255,255,0.5)';

      if (item.texture === 'bubbles') {
        ctx.globalAlpha = dot.alpha * 0.72;
        ctx.beginPath();
        ctx.arc(x, y + Math.sin(time * 1.4 + dot.phase) * 2.5, r * 1.35, 0, TWO_PI);
        ctx.fill();
      } else if (item.texture === 'sugar') {
        ctx.globalAlpha = dot.alpha * 0.85;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(dot.phase);
        ctx.fillRect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.8);
        ctx.restore();
      } else if (item.texture === 'glitter') {
        var twinkle = 0.45 + 0.55 * Math.sin(time * 3.2 + dot.phase);
        ctx.globalAlpha = dot.alpha * twinkle;
        drawStar(ctx, x, y, r * 2.1, r * 0.65, dot.phase + time * 0.4);
      } else {
        // soft velvet powder
        ctx.globalAlpha = dot.alpha * 0.48;
        ctx.beginPath();
        ctx.arc(x, y, r * 0.95, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawFace(ctx, item, cx, cy, baseR, squeezeDepth, blinkAmount) {
    var ink = item.ink || '#5A3434';
    var eyeOffsetX = baseR * 0.255;
    var eyeY = cy + baseR * 0.01 + squeezeDepth * baseR * 0.05;
    var eyeR = baseR * 0.068;
    var isSquinting = squeezeDepth > 0.46;
    var isBlinking = blinkAmount > 0.55;
    var faceStyle = item.face || 'smile';

    ctx.save();
    // Blush cheeks
    var cheekX = baseR * 0.42;
    var cheekY = eyeY + baseR * 0.14;
    var cheekR = baseR * (0.14 + squeezeDepth * 0.05);
    ctx.fillStyle = item.cheeks || 'rgba(245, 110, 128, 0.45)';
    ctx.globalAlpha = 0.72 + squeezeDepth * 0.28;
    ctx.beginPath();
    ctx.ellipse(cx - cheekX, cheekY, cheekR, cheekR * 0.64, 0, 0, TWO_PI);
    ctx.ellipse(cx + cheekX, cheekY, cheekR, cheekR * 0.64, 0, 0, TWO_PI);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.4, baseR * 0.044);

    if (isSquinting) {
      // > < cute squished expression
      var s = eyeR * 1.15;
      ctx.beginPath();
      ctx.moveTo(cx - eyeOffsetX - s, eyeY - s * 0.72);
      ctx.lineTo(cx - eyeOffsetX + s * 0.7, eyeY);
      ctx.lineTo(cx - eyeOffsetX - s, eyeY + s * 0.72);
      ctx.moveTo(cx + eyeOffsetX + s, eyeY - s * 0.72);
      ctx.lineTo(cx + eyeOffsetX - s * 0.7, eyeY);
      ctx.lineTo(cx + eyeOffsetX + s, eyeY + s * 0.72);
      ctx.stroke();
    } else if (isBlinking || faceStyle === 'sleepy') {
      // Closed cozy arcs
      ctx.beginPath();
      ctx.arc(cx - eyeOffsetX, eyeY + eyeR * 0.12, eyeR * 1.05, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + eyeOffsetX, eyeY + eyeR * 0.12, eyeR * 1.05, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    } else if (faceStyle === 'wink') {
      ctx.beginPath();
      ctx.arc(cx - eyeOffsetX, eyeY, eyeR, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx - eyeOffsetX - eyeR * 0.3, eyeY - eyeR * 0.3, eyeR * 0.34, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(cx + eyeOffsetX - eyeR * 1.15, eyeY);
      ctx.quadraticCurveTo(cx + eyeOffsetX, eyeY - eyeR * 1.1, cx + eyeOffsetX + eyeR * 1.15, eyeY);
      ctx.stroke();
    } else if (faceStyle === 'crescent') {
      ctx.beginPath();
      ctx.arc(cx - eyeOffsetX, eyeY + eyeR * 0.35, eyeR * 1.08, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + eyeOffsetX, eyeY + eyeR * 0.35, eyeR * 1.08, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
      ctx.fillStyle = '#FFF7BF';
      drawStar(ctx, cx - eyeOffsetX - eyeR * 0.9, eyeY - eyeR * 0.9, eyeR * 0.72, eyeR * 0.25, 0.2);
      drawStar(ctx, cx + eyeOffsetX + eyeR * 0.95, eyeY - eyeR * 0.85, eyeR * 0.6, eyeR * 0.22, -0.3);
      ctx.fillStyle = ink;
    } else if (faceStyle === 'starry') {
      drawStar(ctx, cx - eyeOffsetX, eyeY, eyeR * 1.38, eyeR * 0.54, 0);
      drawStar(ctx, cx + eyeOffsetX, eyeY, eyeR * 1.38, eyeR * 0.54, 0);
      ctx.fillStyle = '#FFF8CC';
      ctx.beginPath();
      ctx.arc(cx - eyeOffsetX - eyeR * 0.22, eyeY - eyeR * 0.22, eyeR * 0.24, 0, TWO_PI);
      ctx.arc(cx + eyeOffsetX - eyeR * 0.22, eyeY - eyeR * 0.22, eyeR * 0.24, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = ink;
    } else if (faceStyle === 'surprised') {
      ctx.beginPath();
      ctx.arc(cx - eyeOffsetX, eyeY, eyeR * 1.15, 0, TWO_PI);
      ctx.arc(cx + eyeOffsetX, eyeY, eyeR * 1.15, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx - eyeOffsetX - eyeR * 0.34, eyeY - eyeR * 0.34, eyeR * 0.36, 0, TWO_PI);
      ctx.arc(cx + eyeOffsetX - eyeR * 0.34, eyeY - eyeR * 0.34, eyeR * 0.36, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = ink;
    } else {
      // round sparkly eyes
      ctx.beginPath();
      ctx.arc(cx - eyeOffsetX, eyeY, eyeR * 1.02, 0, TWO_PI);
      ctx.arc(cx + eyeOffsetX, eyeY, eyeR * 1.02, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx - eyeOffsetX - eyeR * 0.28, eyeY - eyeR * 0.3, eyeR * 0.35, 0, TWO_PI);
      ctx.arc(cx + eyeOffsetX - eyeR * 0.28, eyeY - eyeR * 0.3, eyeR * 0.35, 0, TWO_PI);
      ctx.fill();
      if (faceStyle === 'sparkle') {
        ctx.beginPath();
        ctx.arc(cx - eyeOffsetX + eyeR * 0.32, eyeY + eyeR * 0.28, eyeR * 0.16, 0, TWO_PI);
        ctx.arc(cx + eyeOffsetX + eyeR * 0.32, eyeY + eyeR * 0.28, eyeR * 0.16, 0, TWO_PI);
        ctx.fill();
      }
      ctx.fillStyle = ink;
    }

    // Mouth
    var mouthY = eyeY + baseR * 0.165;
    if (isSquinting || faceStyle === 'surprised') {
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + eyeR * 0.12, eyeR * (isSquinting ? 0.85 : 0.65), eyeR * (isSquinting ? 0.95 : 0.72), 0, 0, TWO_PI);
      ctx.fillStyle = 'rgba(232, 92, 114, 0.76)';
      ctx.fill();
      ctx.stroke();
    } else if (faceStyle === 'cat') {
      ctx.beginPath();
      ctx.arc(cx - eyeR * 0.56, mouthY, eyeR * 0.56, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.arc(cx + eyeR * 0.56, mouthY, eyeR * 0.56, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();
    } else if (faceStyle === 'sleepy') {
      ctx.beginPath();
      ctx.arc(cx, mouthY + eyeR * 0.1, eyeR * 0.48, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx, mouthY - eyeR * 0.08, eyeR * 0.92, 0.16 * Math.PI, 0.84 * Math.PI);
      ctx.stroke();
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

    // Translucent glossy glaze coat
    var grad = ctx.createRadialGradient(
      cx - state.baseRadius * 0.34,
      cy - state.baseRadius * 0.38,
      state.baseRadius * 0.12,
      cx,
      cy,
      state.baseRadius * 1.12
    );
    grad.addColorStop(0, 'rgba(255,255,255,0.42)');
    grad.addColorStop(0.55, item.shellColor || 'rgba(255,245,235,0.38)');
    grad.addColorStop(1, 'rgba(255,255,255,0.16)');
    ctx.globalAlpha = 0.52 * grow + state.shellStress * 0.16;
    ctx.fillStyle = grad;
    ctx.fillRect(cx - state.baseRadius * 1.6, cy - state.baseRadius * 1.6, state.baseRadius * 3.2, state.baseRadius * 3.2);

    // Crisp rim
    traceSmoothClosedPath(ctx, pts);
    ctx.globalAlpha = 0.78 * grow;
    ctx.strokeStyle = item.shellEdge || 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(2.6, state.baseRadius * 0.042);
    ctx.stroke();

    // Branching fracture fissures based on stress
    if (state.shellStress > 0.14) {
      var visibleRatio = Math.min(1, (state.shellStress - 0.14) / 0.72);
      var lineCount = state.crackLines.length;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var i = 0; i < lineCount; i += 1) {
        var lineWeight = i / lineCount;
        if (visibleRatio < lineWeight * 0.72) continue;
        var line = state.crackLines[i];
        var segs = line.segs;
        var maxSegs = Math.max(2, Math.ceil(segs.length * Math.min(1, (visibleRatio - lineWeight * 0.4) * 1.55)));

        // Dark hairline shadow
        ctx.beginPath();
        for (var s = 0; s < maxSegs && s < segs.length; s += 1) {
          var px = cx + Math.cos(segs[s].a) * segs[s].r * state.baseRadius;
          var py = cy + Math.sin(segs[s].a) * segs[s].r * state.baseRadius;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.globalAlpha = 0.52 * visibleRatio;
        ctx.strokeStyle = 'rgba(72, 42, 30, 0.55)';
        ctx.lineWidth = 3.6;
        ctx.stroke();

        // Bright glass crack edge
        ctx.globalAlpha = 0.92 * visibleRatio;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.9;
        ctx.stroke();

        if (line.branch && visibleRatio > 0.42) {
          ctx.beginPath();
          for (var b = 0; b < line.branch.length; b += 1) {
            var bx = cx + Math.cos(line.branch[b].a) * line.branch[b].r * state.baseRadius;
            var by = cy + Math.sin(line.branch[b].a) * line.branch[b].r * state.baseRadius;
            if (b === 0) ctx.moveTo(bx, by);
            else ctx.lineTo(bx, by);
          }
          ctx.globalAlpha = 0.8 * visibleRatio;
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  function drawSquishyBody(ctx, item, pts, cx, cy, baseR, dots, time, squeezeDepth, blinkAmount) {
    // Base body fill
    var grad = ctx.createRadialGradient(
      cx - baseR * 0.28,
      cy - baseR * 0.34,
      baseR * 0.14,
      cx,
      cy + baseR * 0.1,
      baseR * 1.18
    );
    grad.addColorStop(0, item.bodyTop);
    grad.addColorStop(0.55, item.bodyMid);
    grad.addColorStop(1, item.bodyBottom);

    traceSmoothClosedPath(ctx, pts);
    ctx.fillStyle = grad;
    ctx.fill();

    // Clipped internal lighting & texture
    ctx.save();
    traceSmoothClosedPath(ctx, pts);
    ctx.clip();

    // Soft bottom bounce light
    var bounceGrad = ctx.createLinearGradient(cx, cy + baseR * 0.2, cx, cy + baseR * 1.05);
    bounceGrad.addColorStop(0, 'rgba(255,255,255,0)');
    bounceGrad.addColorStop(1, 'rgba(255,255,255,0.28)');
    ctx.fillStyle = bounceGrad;
    ctx.fillRect(cx - baseR * 1.5, cy, baseR * 3, baseR * 1.4);

    if (dots && dots.length > 0) {
      drawTexture(ctx, item, dots, cx, cy, baseR, time);
    }

    // Specular jelly highlight crescent
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.beginPath();
    ctx.ellipse(cx - baseR * 0.32, cy - baseR * 0.44, baseR * 0.31, baseR * 0.13, -0.45, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.beginPath();
    ctx.arc(cx - baseR * 0.56, cy - baseR * 0.24, baseR * 0.068, 0, TWO_PI);
    ctx.fill();

    // Soft rim edge glow
    traceSmoothClosedPath(ctx, pts);
    ctx.strokeStyle = item.rimColor || 'rgba(255,255,255,0.65)';
    ctx.lineWidth = Math.max(3, baseR * 0.048);
    ctx.globalAlpha = 0.58;
    ctx.stroke();

    ctx.restore();

    // Subtle outer definition stroke
    traceSmoothClosedPath(ctx, pts);
    ctx.strokeStyle = 'rgba(92, 54, 48, 0.14)';
    ctx.lineWidth = Math.max(1.5, baseR * 0.02);
    ctx.stroke();

    // Cute reactive face
    drawFace(ctx, item, cx, cy, baseR, squeezeDepth, blinkAmount);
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

    // Soft studio coaster halo behind squishy
    var haloGrad = ctx.createRadialGradient(state.centerX, state.centerY, baseR * 0.35, state.centerX, state.centerY, baseR * 1.48);
    haloGrad.addColorStop(0, 'rgba(255,255,255,0.58)');
    haloGrad.addColorStop(0.65, 'rgba(255,255,255,0.12)');
    haloGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(state.centerX, state.centerY, baseR * 1.48, 0, TWO_PI);
    ctx.fill();

    // Grounded desk shadow
    var shadowScale = 1 + state.squeezeDepth * 0.16;
    var shadowGrad = ctx.createRadialGradient(
      cx,
      state.centerY + baseR * 0.96,
      baseR * 0.1,
      cx,
      state.centerY + baseR * 0.96,
      baseR * 0.96 * shadowScale
    );
    shadowGrad.addColorStop(0, 'rgba(130, 74, 58, 0.24)');
    shadowGrad.addColorStop(0.6, 'rgba(130, 74, 58, 0.08)');
    shadowGrad.addColorStop(1, 'rgba(130, 74, 58, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(cx, state.centerY + baseR * 0.96, baseR * 0.96 * shadowScale, baseR * 0.24 * shadowScale, 0, 0, TWO_PI);
    ctx.fill();

    // Build deformed contour
    var pts = buildContourPoints(
      state.angles,
      state.rest,
      state.disp,
      baseR,
      state.squashX,
      state.squashY,
      cx,
      cy,
      1
    );

    drawSquishyBody(ctx, item, pts, cx, cy, baseR, state.textureDots, state.time, state.squeezeDepth, state.blinkAmount);

    // Crisp glaze shell layer + crack lines
    drawShellOverlay(ctx, state, cx, cy, pts);

    // Touch pressure dent ring under finger
    if (state.pointerActive && state.pointerInside) {
      ctx.save();
      var fingerR = 18 + state.squeezeDepth * 16;
      var fingerGrad = ctx.createRadialGradient(state.pointerX, state.pointerY, 2, state.pointerX, state.pointerY, fingerR);
      fingerGrad.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
      fingerGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.16)');
      fingerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = fingerGrad;
      ctx.beginPath();
      ctx.arc(state.pointerX, state.pointerY, fingerR, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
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

    // Flying crispy shards
    for (i = 0; i < state.shards.length; i += 1) {
      var sh = state.shards[i];
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.globalAlpha = Math.max(0, Math.min(1, sh.life / (sh.maxLife * 0.6)));
      ctx.beginPath();
      ctx.moveTo(sh.pts[0].x, sh.pts[0].y);
      for (var p = 1; p < sh.pts.length; p += 1) {
        ctx.lineTo(sh.pts[p].x, sh.pts[p].y);
      }
      ctx.closePath();
      ctx.fillStyle = sh.color;
      ctx.fill();
      ctx.strokeStyle = sh.edge;
      ctx.lineWidth = 1.6;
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
      var pw = tw + 20;
      var ph = 28;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      roundRect(ctx, -pw * 0.5, -ph * 0.5, pw, ph, 14);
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

  function roundRect(ctx, x, y, w, h, r) {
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
    var cy = size * 0.54;
    var baseR = size * 0.34;
    var pts = buildContourPoints(angles, rest, null, baseR, 1, 1, cx, cy, 1);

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

    // Mini soft shadow
    ctx.fillStyle = 'rgba(120, 68, 56, 0.16)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + baseR * 0.94, baseR * 0.78, baseR * 0.18, 0, 0, TWO_PI);
    ctx.fill();

    var dots = opts.dots || [];
    drawSquishyBody(ctx, item, pts, cx, cy, baseR, dots, opts.time || 0, 0, 0);

    if (item.hasShell) {
      ctx.save();
      traceSmoothClosedPath(ctx, pts);
      ctx.strokeStyle = item.shellEdge || 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(1.8, baseR * 0.055);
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
