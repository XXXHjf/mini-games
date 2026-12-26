(function () {
  'use strict';

  if (!window.DecompApp) {
    window.DecompApp = {};
  }

  // Reusable offscreen heightfield canvas + ImageData buffer (zero per-frame allocations)
  var hfCanvas = null;
  var hfCtx = null;
  var hfImageData = null;
  var hfBufW = 0;
  var hfBufH = 0;

  function clamp(v, lo, hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
  }

  function ensureOffscreen(w, h) {
    if (!hfCanvas) {
      hfCanvas = document.createElement('canvas');
      hfCtx = hfCanvas.getContext('2d');
    }
    if (hfBufW !== w || hfBufH !== h) {
      hfCanvas.width = w;
      hfCanvas.height = h;
      hfImageData = hfCtx.createImageData(w, h);
      hfBufW = w;
      hfBufH = h;
    }
  }

  function tracePolyPath(ctx, pts, cx, cy, R, offsetX, offsetY) {
    var n = pts.length;
    if (n < 3) return;
    var ox = offsetX || 0;
    var oy = offsetY || 0;
    ctx.beginPath();
    ctx.moveTo(cx + pts[0][0] * R + ox, cy + pts[0][1] * R + oy);
    for (var i = 1; i < n; i += 1) {
      ctx.lineTo(cx + pts[i][0] * R + ox, cy + pts[i][1] * R + oy);
    }
    ctx.closePath();
  }

  // Trace face polygon honoring shared organic edge jitter polylines
  function traceFaceWithJitter(ctx, face, cx, cy, R, ox, oy, scaleXY) {
    var wp = face.worldPts;
    var n = wp.length;
    if (n < 3) return;
    var offX = ox || 0;
    var offY = oy || 0;
    var sx = scaleXY ? scaleXY[0] : 1;
    var sy = scaleXY ? scaleXY[1] : 1;
    var fcx = face.tx;
    var fcy = face.ty;

    function mapPt(wx, wy) {
      var lx = (wx - fcx) * sx + fcx;
      var ly = (wy - fcy) * sy + fcy;
      return [cx + lx * R + offX, cy + ly * R + offY];
    }

    ctx.beginPath();
    var pStart = mapPt(wp[0][0], wp[0][1]);
    ctx.moveTo(pStart[0], pStart[1]);

    for (var i = 0; i < n; i += 1) {
      var a = wp[i];
      var b = wp[(i + 1) % n];
      var jit = face.edgeJitter ? face.edgeJitter[i] : null;
      if (jit && jit.length > 0) {
        var dx = b[0] - a[0];
        var dy = b[1] - a[1];
        var len = Math.hypot(dx, dy) || 1;
        var nx = -dy / len;
        var ny = dx / len;
        for (var j = 0; j < jit.length; j += 1) {
          var t = jit[j][0];
          var amp = jit[j][1];
          var mp = mapPt(a[0] + dx * t + nx * amp, a[1] + dy * t + ny * amp);
          ctx.lineTo(mp[0], mp[1]);
        }
      }
      var pEnd = mapPt(b[0], b[1]);
      ctx.lineTo(pEnd[0], pEnd[1]);
    }
    ctx.closePath();
  }

  function traceEdgeSegment(ctx, a, b, jit, cx, cy, R, offX, offY) {
    ctx.moveTo(cx + a[0] * R + offX, cy + a[1] * R + offY);
    if (jit && jit.length > 0) {
      var dx = b[0] - a[0];
      var dy = b[1] - a[1];
      var len = Math.hypot(dx, dy) || 1;
      var nx = -dy / len;
      var ny = dx / len;
      for (var j = 0; j < jit.length; j += 1) {
        var t = jit[j][0];
        var amp = jit[j][1];
        ctx.lineTo(cx + (a[0] + dx * t + nx * amp) * R + offX, cy + (a[1] + dy * t + ny * amp) * R + offY);
      }
    }
    ctx.lineTo(cx + b[0] * R + offX, cy + b[1] * R + offY);
  }

  // Render calm pale sage-green work mat
  function drawWorkMat(ctx, viewW, viewH, pal) {
    var grad = ctx.createLinearGradient(0, 0, viewW * 0.4, viewH);
    grad.addColorStop(0, pal.matBgTop);
    grad.addColorStop(1, pal.matBgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);

    // Subtle cutting-mat hairline grid
    var step = 34;
    ctx.strokeStyle = pal.matLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var x = (viewW % step) * 0.5; x < viewW; x += step) {
      var gx = Math.floor(x) + 0.5;
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, viewH);
    }
    for (var y = (viewH % step) * 0.5; y < viewH; y += step) {
      var gy = Math.floor(y) + 0.5;
      ctx.moveTo(0, gy);
      ctx.lineTo(viewW, gy);
    }
    ctx.stroke();

    // Soft top-left key-light studio wash (barely perceptible)
    var wash = ctx.createRadialGradient(viewW * 0.22, viewH * 0.16, 10, viewW * 0.35, viewH * 0.35, Math.max(viewW, viewH) * 0.85);
    wash.addColorStop(0, 'rgba(255, 253, 246, 0.28)');
    wash.addColorStop(1, 'rgba(92, 108, 96, 0.06)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // Render table dust cells beneath the clay body
  function drawTableDust(ctx, wax, cx, cy, R, pal) {
    if (!wax || wax.tableDustTotal <= 1e-8) return;
    var tdW = wax.tdW;
    var tdH = wax.tdH;
    var tdMass = wax.tdMass;
    var cell = wax.tdCell;

    for (var gy = 0; gy < tdH; gy += 1) {
      var rowOff = gy * tdW;
      var wy = wax.tdMinY + (gy + 0.5) * cell;
      for (var gx = 0; gx < tdW; gx += 1) {
        var m = tdMass[rowOff + gx];
        if (m <= 1e-8) continue;
        var wx = wax.tdMinX + (gx + 0.5) * cell;
        var count = Math.min(7, Math.max(1, Math.ceil(m * 16000)));
        var sx = cx + wx * R;
        var sy = cy + wy * R;
        for (var k = 0; k < count; k += 1) {
          var h1 = Math.sin((gx * 37 + gy * 91 + k * 17) * 12.9898) * 43758.5453;
          var h2 = Math.sin((gx * 53 + gy * 19 + k * 41) * 78.233) * 43758.5453;
          var f1 = h1 - Math.floor(h1);
          var f2 = h2 - Math.floor(h2);
          var px = sx + (f1 - 0.5) * cell * R * 0.9;
          var py = sy + (f2 - 0.5) * cell * R * 0.9;
          var sz = 1.2 + (f1 * f2) * 2.4;
          ctx.fillStyle = pal.dustShadow;
          ctx.fillRect(px + 0.7, py + 0.8, sz, sz * 0.85);
          ctx.fillStyle = pal.dustSurface;
          ctx.fillRect(px, py, sz, sz * 0.85);
        }
      }
    }
  }

  // Render clay shadow projected from actual Marching Squares contour
  function drawClayShadow(ctx, clay, cx, cy, R) {
    var contour = clay.contour;
    if (!contour || contour.length < 3) return;
    // As clay spreads wider/flatter, shadow spreads and offset shrinks slightly
    var avgSpread = 1;
    var ps = clay.particles;
    if (ps.length > 0) {
      var sSum = 0;
      for (var i = 0; i < ps.length; i += 1) sSum += ps[i].spreadP;
      avgSpread = sSum / ps.length;
    }
    var flatness = clamp((avgSpread - 1) / 0.35, 0, 1);
    var shX = (0.068 - flatness * 0.024) * R;
    var shY = (0.088 - flatness * 0.030) * R;

    // Soft outer bottom-right drop shadow (layered translucent passes — faster than ctx.filter blur!)
    ctx.save();
    tracePolyPath(ctx, contour, cx, cy, R, shX * 1.15, shY * 1.15);
    ctx.fillStyle = 'rgba(66, 78, 68, 0.085)';
    ctx.fill();

    tracePolyPath(ctx, contour, cx, cy, R, shX * 0.78, shY * 0.82);
    ctx.fillStyle = 'rgba(58, 68, 58, 0.12)';
    ctx.fill();

    // Tight root contact ambient occlusion
    tracePolyPath(ctx, contour, cx, cy, R, 0.018 * R, 0.024 * R);
    ctx.fillStyle = 'rgba(52, 58, 50, 0.19)';
    ctx.fill();
    ctx.restore();
  }

  // Render matte peach clay offscreen using central differences on H(x,y)
  function drawClayBody(ctx, clay, cx, cy, R, pal, lightDir) {
    var contour = clay.contour;
    var w = clay.hfW;
    var h = clay.hfH;
    if (!contour || contour.length < 3 || w < 4 || h < 4) return;

    ensureOffscreen(w, h);
    var data = hfImageData.data;
    var f = clay.hfSmooth;
    var emb = clay.hfEmbedWax;
    var inv2Cell = 1 / (2 * clay.hfCell);

    var lx = lightDir[0];
    var ly = lightDir[1];
    var lz = lightDir[2];
    var lLen = Math.hypot(lx, ly, lz) || 1;
    lx /= lLen; ly /= lLen; lz /= lLen;

    // Base peach clay RGB: #E88E88 (232, 142, 136)
    // Bright rim / exposed face: #F7B3A1 (247, 179, 161)
    // Shadow slope: #C06663 (192, 102, 99)
    // Embedded wax pale tint: #F4DFCF (244, 223, 207)
    for (var y = 0; y < h; y += 1) {
      var r0 = y > 0 ? (y - 1) * w : 0;
      var r1 = y * w;
      var r2 = y < h - 1 ? (y + 1) * w : (h - 1) * w;
      for (var x = 0; x < w; x += 1) {
        var idx = r1 + x;
        var pIdx = idx * 4;
        var hv = f[idx];
        if (hv < 0.025) {
          data[pIdx + 3] = 0;
          continue;
        }

        var xm = x > 0 ? x - 1 : 0;
        var xp = x < w - 1 ? x + 1 : w - 1;
        var hL = f[r1 + xm];
        var hR = f[r1 + xp];
        var hU = f[r0 + x];
        var hD = f[r2 + x];

        var dhdx = (hR - hL) * inv2Cell;
        var dhdy = (hD - hU) * inv2Cell;
        // Surface normal (smooth velvety clay shading with crisp dent depth)
        var nx = -dhdx * 1.45;
        var ny = -dhdy * 1.45;
        var nz = 1.0;
        var nLen = Math.hypot(nx, ny, nz);
        nx /= nLen; ny /= nLen; nz /= nLen;

        // Wide matte Lambert shading (no glossy plastic specular!)
        var ndl = clamp(nx * lx + ny * ly + nz * lz, -0.25, 1.0);
        // Wide-stride concavity AO (radius 4 cells) detects real finger dents WITHOUT amplifying lattice ripple!
        var xm4 = x > 4 ? x - 4 : 0;
        var xp4 = x < w - 5 ? x + 4 : w - 1;
        var rU4 = (y > 4 ? y - 4 : 0) * w;
        var rD4 = (y < h - 5 ? y + 4 : h - 1) * w;
        var wideLap = (f[r1 + xm4] + f[r1 + xp4] + f[rU4 + x] + f[rD4 + x]) * 0.25 - hv;
        var cavityAO = clamp(wideLap * 3.8, -0.04, 0.26);
        var heightLift = clamp((hv - 0.15) / 0.30, 0, 1);

        var shade = clamp(0.46 + 0.56 * ndl + 0.08 * heightLift - cavityAO * 0.55, 0.12, 1.08);
        var rC;
        var gC;
        var bC;
        if (shade >= 0.72) {
          var tHi = clamp((shade - 0.72) / 0.34, 0, 1);
          rC = 232 + (248 - 232) * tHi;
          gC = 142 + (182 - 142) * tHi;
          bC = 136 + (164 - 136) * tHi;
        } else {
          var tLo = clamp((0.72 - shade) / 0.55, 0, 1);
          rC = 232 + (176 - 232) * tLo;
          gC = 142 + (90 - 142) * tLo;
          bC = 136 + (86 - 136) * tLo;
        }

        // Mix embedded milky wax granules subtly into peach clay
        var ew = emb[idx];
        if (ew > 0.0002) {
          var eBlend = clamp(ew * 95, 0, 0.42);
          rC = rC + (245 - rC) * eBlend;
          gC = gC + (226 - gC) * eBlend;
          bC = bC + (212 - bC) * eBlend;
        }

        // Smooth alpha edge right at contour threshold
        var alpha = clamp((hv - 0.025) / 0.04, 0, 1);
        data[pIdx] = Math.round(clamp(rC, 0, 255));
        data[pIdx + 1] = Math.round(clamp(gC, 0, 255));
        data[pIdx + 2] = Math.round(clamp(bC, 0, 255));
        data[pIdx + 3] = Math.round(alpha * 255);
      }
    }

    hfCtx.putImageData(hfImageData, 0, 0);

    ctx.save();
    tracePolyPath(ctx, contour, cx, cy, R);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    var destX = cx + clay.hfMinX * R;
    var destY = cy + clay.hfMinY * R;
    var destW = w * clay.hfCell * R;
    var destH = h * clay.hfCell * R;
    ctx.drawImage(hfCanvas, destX, destY, destW, destH);

    // Sparse particle-anchored micro-pores & short fibers (move visibly WITH pushed clay!)
    var ps = clay.particles;
    ctx.lineCap = 'round';
    for (var i = 0; i < ps.length; i += 1) {
      var p = ps[i];
      if (p.seed < 0.56) continue;
      var px = cx + p.x * R;
      var py = cy + p.y * R;
      if (p.seed > 0.80) {
        // Short matte fiber aligned with local stretch
        var fl = p.poreLen * R * p.sx;
        var ca = Math.cos(p.sa);
        var sa = Math.sin(p.sa);
        ctx.strokeStyle = pal.clayFiber;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(px - ca * fl * 0.5, py - sa * fl * 0.5);
        ctx.lineTo(px + ca * fl * 0.5, py + sa * fl * 0.5);
        ctx.stroke();
      } else {
        // Tiny matte pore dot
        var pr = 0.85 + (p.seed - 0.56) * 2.4;
        ctx.fillStyle = pal.clayPore;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Subtle soft contour edge line (top-left warm light rim, bottom-right warm dark rim)
    ctx.save();
    tracePolyPath(ctx, contour, cx, cy, R);
    ctx.strokeStyle = 'rgba(138, 66, 62, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  }

  // Draw surface wax dust & half-buried embedded granules on clay
  function drawClayDust(ctx, clay, cx, cy, R, pal) {
    var ps = clay.particles;
    for (var i = 0; i < ps.length; i += 1) {
      var p = ps[i];
      var sMass = p.waxSurface;
      var eMass = p.waxEmbedded;
      if (sMass <= 1e-7 && eMass <= 1e-7) continue;

      var total = sMass + eMass;
      var buryRatio = clamp(eMass / Math.max(1e-9, total), 0, 1);
      var px = cx + p.x * R;
      var py = cy + p.y * R;
      var count = Math.min(6, Math.max(1, Math.ceil(total * 18000)));

      for (var k = 0; k < count; k += 1) {
        var h1 = Math.sin((p.id * 43 + k * 29) * 12.9898) * 43758.5453;
        var h2 = Math.sin((p.id * 17 + k * 73) * 78.233) * 43758.5453;
        var f1 = h1 - Math.floor(h1);
        var f2 = h2 - Math.floor(h2);
        var dx = px + (f1 - 0.5) * clay.a * R * 0.95;
        var dy = py + (f2 - 0.5) * clay.a * R * 0.95;
        var sz = 1.3 + f1 * 2.5;

        // Shadow shrinks first as crumb buries into clay (Section 6.1)
        if (buryRatio < 0.72) {
          var shScale = 1 - buryRatio / 0.72;
          ctx.fillStyle = 'rgba(96, 52, 46, ' + (0.28 * shScale).toFixed(3) + ')';
          ctx.fillRect(dx + 0.8 * shScale, dy + 0.9 * shScale, sz, sz * 0.82);
        }

        // Core crumb color warms slightly as clay veils it
        ctx.fillStyle = buryRatio > 0.65 ? pal.dustEmbedded : pal.dustSurface;
        ctx.fillRect(dx, dy, sz, sz * 0.82);

        // Half-buried peach clay rim veil over lower/outer half (never just fading out!)
        if (buryRatio > 0.15) {
          var veilH = sz * clamp(buryRatio * 0.78, 0.12, 0.62);
          ctx.fillStyle = 'rgba(232, 142, 136, ' + clamp(0.45 + buryRatio * 0.35, 0.45, 0.8).toFixed(3) + ')';
          ctx.fillRect(dx - 0.2, dy + sz * 0.85 - veilH, sz + 0.4, veilH + 0.2);
        }
      }
    }
  }

  // Compute warm ivory wax fill color modulated by surface slope and face tilt
  function getWaxFaceFill(face, lightDir, isLifted) {
    var lx = lightDir[0];
    var ly = lightDir[1];
    var lz = lightDir[2];
    var lLen = Math.hypot(lx, ly, lz) || 1;
    lx /= lLen; ly /= lLen; lz /= lLen;

    // Combine clay tilt, finger load tilt, and hinge tilt
    var tx = face.tiltX + face.loadTiltX + (face.mode === 'loose' ? Math.sin(face.angle) * 0.18 : 0);
    var ty = face.tiltY + face.loadTiltY + (isLifted ? -face.hingeAngle * 0.25 : 0);
    var nx = -tx * 1.15;
    var ny = -ty * 1.15;
    var nz = 1.0;
    var nLen = Math.hypot(nx, ny, nz);
    nx /= nLen; ny /= nLen; nz /= nLen;

    var ndl = clamp(nx * lx + ny * ly + nz * lz, 0, 1);
    var defDark = clamp(face.deflect * 2.1, 0, 0.18);
    // Warm ivory #FFF6E1 (255,246,225) <-> #DFC9A4 (223,201,164)
    var liftBoost = isLifted ? 0.08 : 0;
    var t = clamp(0.28 + ndl * 0.72 + liftBoost - defDark + (face.stressGlow * 0.08), 0, 1);
    var r = Math.round(226 + (255 - 226) * t);
    var g = Math.round(205 + (246 - 205) * t);
    var b = Math.round(169 + (225 - 169) * t);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawWaxShellAndPieces(ctx, wax, clay, cx, cy, R, pal, lightDir) {
    var faces = wax.faces;
    var edges = wax.edges;

    // Partition faces cleanly: intact/flat attached vs hinged/lifted vs adhered/loose
    var attached = [];
    var hinged = [];
    var looseOrAdhered = [];

    for (var i = 0; i < faces.length; i += 1) {
      var f = faces[i];
      if (f.retired) continue;
      if (f.mode === 'attached') {
        if (f.lift > 0.008) hinged.push(f);
        else attached.push(f);
      } else {
        looseOrAdhered.push(f);
      }
    }

    // 1. Subtle dark rim shadow where solidified wax edge meets peach clay
    for (var s = 0; s < attached.length; s += 1) {
      var fs = attached[s];
      // Only draw outer boundary or edges bordering broken gaps
      if (fs.freeEdgeCount > 0) {
        traceFaceWithJitter(ctx, fs, cx, cy, R, 0.015 * R, 0.020 * R);
        ctx.fillStyle = 'rgba(116, 62, 54, 0.24)';
        ctx.fill();
      }
    }

    // 2. Extruded warm-amber cut side wall for attached faces bordering gaps (1-3px thickness)
    var wallBase = 0.018 * R;
    for (var w = 0; w < attached.length; w += 1) {
      var fw = attached[w];
      if (fw.freeEdgeCount === 0) continue;
      var wallDepth = clamp(wallBase + fw.thickness * R * 0.45, 1.4, 3.6);
      traceFaceWithJitter(ctx, fw, cx, cy, R, wallDepth * 0.55, wallDepth);
      ctx.fillStyle = pal.waxCutWall;
      ctx.fill();
    }

    // 3. Base continuous ivory wax faces (seamless when intact: stroke same fill color to hide hairlines!)
    for (var a = 0; a < attached.length; a += 1) {
      var fa = attached[a];
      var fill = getWaxFaceFill(fa, lightDir, false);
      traceFaceWithJitter(ctx, fa, cx, cy, R, 0, 0);
      ctx.fillStyle = fill;
      ctx.fill();
      // Match edge stroke tightly so intact Voronoi facets merge into one continuous dome!
      ctx.strokeStyle = fill;
      ctx.lineWidth = fa.freeEdgeCount === 0 ? 1.8 : 1.0;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // 3b. Explicitly seal intact internal edges with matching warm-ivory stroke (hides sub-pixel anchor drift while keeping broken edges razor-sharp!)
    ctx.lineCap = 'round';
    for (var se = 0; se < edges.length; se += 1) {
      var sEdge = edges[se];
      if (sEdge.broken || sEdge.damage >= 0.22) continue;
      var sfA = faces[sEdge.fA];
      var sfB = faces[sEdge.fB];
      if (!sfA || !sfB || sfA.retired || sfB.retired || sfA.mode !== 'attached' || sfB.mode !== 'attached') continue;
      var sp0 = sfA.worldPts[sEdge.localEdgeA];
      var sp1 = sfA.worldPts[(sEdge.localEdgeA + 1) % sfA.worldPts.length];
      var sj = sfA.edgeJitter[sEdge.localEdgeA];
      ctx.strokeStyle = getWaxFaceFill(sfA, lightDir, false);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      traceEdgeSegment(ctx, sp0, sp1, sj, cx, cy, R, 0, 0);
      ctx.stroke();
    }

    // 4. Broad soft top-left wax sheen band & faint pour rings (clipped to attached shell!)
    if (attached.length > 0) {
      ctx.save();
      ctx.beginPath();
      for (var cp = 0; cp < attached.length; cp += 1) {
        var fcp = attached[cp];
        var wp = fcp.worldPts;
        ctx.moveTo(cx + wp[0][0] * R, cy + wp[0][1] * R);
        for (var v = 1; v < wp.length; v += 1) {
          ctx.lineTo(cx + wp[v][0] * R, cy + wp[v][1] * R);
        }
        ctx.closePath();
      }
      ctx.clip();

      var sheenX = cx + (clay.cx - 0.34) * R;
      var sheenY = cy + (clay.cy - 0.38) * R;
      var sheen = ctx.createRadialGradient(sheenX, sheenY, R * 0.08, cx + clay.cx * R, cy + clay.cy * R, R * 1.15);
      sheen.addColorStop(0, 'rgba(255, 251, 240, 0.42)');
      sheen.addColorStop(0.42, 'rgba(255, 246, 224, 0.14)');
      sheen.addColorStop(0.84, 'rgba(184, 152, 110, 0.10)');
      sheen.addColorStop(1, 'rgba(156, 122, 82, 0.24)');
      ctx.fillStyle = sheen;
      ctx.fillRect(cx - R * 1.5, cy - R * 1.5, R * 3.0, R * 3.0);

      // Faint organic wax pour rings (subtle material cue, NOT polygon seams!)
      ctx.strokeStyle = pal.waxPourRing;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx + clay.cx * R - R * 0.05, cy + clay.cy * R - R * 0.04, R * 0.72, R * 0.67, -0.3, 0.2, 2.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx + clay.cx * R + R * 0.03, cy + clay.cy * R + R * 0.02, R * 0.85, R * 0.80, 0.2, 3.3, 5.8);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Intact outer solidified lip & stress-whitening creases (damage >= 0.22)
    ctx.lineCap = 'round';
    for (var ei = 0; ei < edges.length; ei += 1) {
      var e = edges[ei];
      if (!e.broken) {
        if (e.damage >= 0.22) {
          var fA = faces[e.fA];
          if (fA && !fA.retired && fA.mode === 'attached') {
            var p0 = fA.worldPts[e.localEdgeA];
            var p1 = fA.worldPts[(e.localEdgeA + 1) % fA.worldPts.length];
            var jit = fA.edgeJitter[e.localEdgeA];
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 253, 248, ' + clamp(0.28 + e.damage * 0.62, 0.28, 0.88).toFixed(3) + ')';
            ctx.lineWidth = 0.8 + e.damage * 1.25;
            ctx.beginPath();
            traceEdgeSegment(ctx, p0, p1, jit, cx, cy, R, 0, 0);
            ctx.stroke();
            ctx.restore();
          }
        }
        continue;
      }

      // True broken internal edge: draw wedge gap shadow + step offset + independent bright lips
      var bfA = faces[e.fA];
      var bfB = faces[e.fB];
      var hasA = bfA && !bfA.retired && bfA.mode === 'attached';
      var hasB = bfB && !bfB.retired && bfB.mode === 'attached';

      if (hasA) {
        var pa0 = bfA.worldPts[e.localEdgeA];
        var pa1 = bfA.worldPts[(e.localEdgeA + 1) % bfA.worldPts.length];
        var jA = bfA.edgeJitter[e.localEdgeA];
        // Dark slit occlusion showing real crack depth
        ctx.strokeStyle = pal.waxGapShadow;
        ctx.lineWidth = 2.0 + (hasB ? Math.abs(bfA.deflect - bfB.deflect) * 28 : 1.0);
        ctx.beginPath();
        traceEdgeSegment(ctx, pa0, pa1, jA, cx, cy, R, 0, 0);
        ctx.stroke();

        // Extruded warm amber cut lip along side A
        ctx.strokeStyle = pal.waxCutDark;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        traceEdgeSegment(ctx, pa0, pa1, jA, cx, cy, R, 0.7, 1.1);
        ctx.stroke();

        // Crisp bright chamfer lip
        ctx.strokeStyle = pal.waxStressWhite;
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        traceEdgeSegment(ctx, pa0, pa1, jA, cx, cy, R, -0.5, -0.5);
        ctx.stroke();
      }
      if (hasB) {
        var pb0 = bfB.worldPts[e.localEdgeB];
        var pb1 = bfB.worldPts[(e.localEdgeB + 1) % bfB.worldPts.length];
        var jB = bfB.edgeJitter[e.localEdgeB];
        ctx.strokeStyle = pal.waxGapShadow;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        traceEdgeSegment(ctx, pb0, pb1, jB, cx, cy, R, 0, 0);
        ctx.stroke();

        ctx.strokeStyle = pal.waxCutWall;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        traceEdgeSegment(ctx, pb0, pb1, jB, cx, cy, R, 0.5, 0.9);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 250, 240, 0.75)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        traceEdgeSegment(ctx, pb0, pb1, jB, cx, cy, R, -0.4, -0.4);
        ctx.stroke();
      }
    }

    // 6. Outer solidified rim edge highlight along clay skirt
    ctx.strokeStyle = 'rgba(255, 247, 224, 0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (var oe = 0; oe < attached.length; oe += 1) {
      var foe = attached[oe];
      for (var k = 0; k < foe.edgeIds.length; k += 1) {
        if (foe.edgeIds[k] < 0) {
          var op0 = foe.worldPts[k];
          var op1 = foe.worldPts[(k + 1) % foe.worldPts.length];
          traceEdgeSegment(ctx, op0, op1, foe.edgeJitter[k], cx, cy, R, -0.5, -0.6);
        }
      }
    }
    ctx.stroke();

    // 7. Sort hinged flaps & loose/adhered shards by height z and render with extruded walls + lifted shadows
    var elevated = hinged.concat(looseOrAdhered);
    elevated.sort(function (u, v) { return (u.z + u.lift * 1.2) - (v.z + v.lift * 1.2); });

    for (var li = 0; li < elevated.length; li += 1) {
      var lf = elevated[li];
      var liftPx = clamp(lf.lift * R, 0, 14);
      var wallPx = clamp(1.7 + lf.thickness * R * 0.58 + liftPx * 0.14, 1.8, 3.8);
      var shDx = 2.0 + liftPx * 0.92;
      var shDy = 2.6 + liftPx * 1.12;
      var scaleF = 1 + clamp(lf.lift * 0.9, 0, 0.08);
      var offX = -liftPx * 0.25;
      var offY = -liftPx * 0.35;

      // Cast shadow on clay or table (visibly separates as piece lifts!)
      traceFaceWithJitter(ctx, lf, cx, cy, R, shDx, shDy, [scaleF, scaleF]);
      ctx.fillStyle = liftPx > 1.5 ? 'rgba(62, 46, 36, 0.22)' : 'rgba(72, 48, 38, 0.26)';
      ctx.fill();

      // Solid extruded cut wall beneath shard
      traceFaceWithJitter(ctx, lf, cx, cy, R, offX + wallPx * 0.52, offY + wallPx * 0.88, [scaleF, scaleF]);
      ctx.fillStyle = lf.isFreshCut ? pal.waxCutWall : pal.waxCutDark;
      ctx.fill();

      // Top face
      var topFill = getWaxFaceFill(lf, lightDir, lf.lift > 0.008 || lf.mode === 'loose');
      traceFaceWithJitter(ctx, lf, cx, cy, R, offX, offY, [scaleF, scaleF]);
      ctx.fillStyle = topFill;
      ctx.fill();

      // Edge rim & stress whitening
      ctx.strokeStyle = lf.damage > 0.25 ? 'rgba(255, 253, 248, 0.92)' : 'rgba(182, 148, 102, 0.65)';
      ctx.lineWidth = lf.damage > 0.25 ? 1.35 : 0.95;
      ctx.stroke();

      // Highlight fresh bisection cut lips cleanly
      if (lf.isFreshCut && lf.cutEdgeFlags) {
        ctx.strokeStyle = 'rgba(255, 252, 242, 0.95)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        var lwp = lf.worldPts;
        for (var ce = 0; ce < lwp.length; ce += 1) {
          if (lf.cutEdgeFlags[ce] === 1) {
            traceEdgeSegment(ctx, lwp[ce], lwp[(ce + 1) % lwp.length], null, cx, cy, R, offX, offY);
          }
        }
        ctx.stroke();
      }
    }
  }

  // First-frame contact feedback ring (gives immediate visual press feedback even under thumb!)
  function drawContactMarks(ctx, state) {
    var marks = state.contactMarks;
    if (!marks || marks.length === 0) return;
    var cx = state.centerX;
    var cy = state.centerY;
    var R = state.R;

    for (var i = 0; i < marks.length; i += 1) {
      var m = marks[i];
      var sx = cx + m.x * R;
      var sy = cy + m.y * R;
      var sr = m.r * R;
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(72, 48, 42, ' + clamp(0.05 + m.load * 0.08, 0.05, 0.14).toFixed(3) + ')';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 250, 240, ' + clamp(0.32 + m.load * 0.28, 0.32, 0.62).toFixed(3) + ')';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Optional debug layer overlay (particles, bonds, broken edges, wax conservation readout)
  function drawDebugOverlay(ctx, state) {
    var dbg = state.debug;
    if (!dbg || !dbg.showOverlay) return;
    var cx = state.centerX;
    var cy = state.centerY;
    var R = state.R;
    var clay = state.clay;

    ctx.save();
    if (dbg.showBonds) {
      ctx.strokeStyle = 'rgba(42, 118, 178, 0.28)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      var bonds = clay.bonds;
      var ps = clay.particles;
      for (var bi = 0; bi < bonds.length; bi += 1) {
        var b = bonds[bi];
        if (!b.active) continue;
        var pa = ps[b.a];
        var pb = ps[b.b];
        ctx.moveTo(cx + pa.x * R, cy + pa.y * R);
        ctx.lineTo(cx + pb.x * R, cy + pb.y * R);
      }
      ctx.stroke();
    }

    if (dbg.showParticles) {
      var pts = clay.particles;
      for (var i = 0; i < pts.length; i += 1) {
        var p = pts[i];
        var dent = clamp((p.spreadP - 1) / 0.36, 0, 1);
        var r = Math.round(40 + dent * 210);
        var g = Math.round(135 - dent * 65);
        var bl = Math.round(180 - dent * 130);
        ctx.fillStyle = 'rgba(' + r + ',' + g + ',' + bl + ',0.78)';
        ctx.beginPath();
        ctx.arc(cx + p.x * R, cy + p.y * R, 2.0 + dent * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (dbg.showEdges && state.wax) {
      var edges = state.wax.edges;
      var faces = state.wax.faces;
      for (var ei = 0; ei < edges.length; ei += 1) {
        var e = edges[ei];
        var fA = faces[e.fA];
        if (!fA || fA.retired) continue;
        var a = fA.worldPts[e.localEdgeA];
        var b = fA.worldPts[(e.localEdgeA + 1) % fA.worldPts.length];
        if (e.broken) {
          ctx.strokeStyle = '#E03232';
          ctx.lineWidth = 2.0;
        } else if (e.damage >= 0.2) {
          ctx.strokeStyle = '#E89B22';
          ctx.lineWidth = 1.4;
        } else {
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(cx + a[0] * R, cy + a[1] * R);
        ctx.lineTo(cx + b[0] * R, cy + b[1] * R);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function render(ctx, viewW, viewH, state) {
    var pal = state.spec.palette;
    var lightDir = state.cfg.lightDir;
    var cx = state.centerX;
    var cy = state.centerY;
    var R = state.R;

    drawWorkMat(ctx, viewW, viewH, pal);

    var showWax = Boolean(state.wax && !state.bareMode && !state.debug.hideWax);
    if (showWax) {
      drawTableDust(ctx, state.wax, cx, cy, R, pal);
    }

    drawClayShadow(ctx, state.clay, cx, cy, R);
    drawClayBody(ctx, state.clay, cx, cy, R, pal, lightDir);
    drawClayDust(ctx, state.clay, cx, cy, R, pal);

    if (showWax) {
      drawWaxShellAndPieces(ctx, state.wax, state.clay, cx, cy, R, pal, lightDir);
    }

    drawContactMarks(ctx, state);
    drawDebugOverlay(ctx, state);
    state.needsRender = false;
  }

  window.DecompApp.Renderer = {
    render: render
  };
})();
