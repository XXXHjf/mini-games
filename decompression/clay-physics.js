(function () {
  'use strict';

  if (!window.DecompApp) {
    window.DecompApp = {};
  }

  function clamp(v, minV, maxV) {
    if (v < minV) return minV;
    if (v > maxV) return maxV;
    return v;
  }

  // Create the hexagonal-lattice clay particle system in normalized R=1 coordinates
  function createClay(cfg, rng) {
    var a = cfg.claySpacingA;
    var rowStep = a * Math.sqrt(3) * 0.5;
    var rMax = cfg.clayRadius;
    var hCenter = cfg.clayCenterHeight;
    var cellArea = (Math.sqrt(3) * 0.5) * a * a;

    var particles = [];
    var row = 0;
    var y = -rMax;
    var id = 0;
    while (y <= rMax + 0.0001) {
      var xOffset = (row % 2 === 1) ? (a * 0.5) : 0;
      var x = -rMax - a * 0.5 + xOffset;
      while (x <= rMax + 0.0001) {
        var r = Math.hypot(x, y);
        if (r <= rMax + 0.001) {
          var t = clamp(r / 1.03, 0, 1);
          // Smooth puck profile: thick dome center (0.42R), rounded thick rim (~0.22R)
          var h0 = hCenter * (0.30 + 0.70 * Math.pow(Math.max(0, 1 - t * t), 0.48));
          var vol = h0 * cellArea;
          particles.push({
            id: id,
            x: x,
            y: y,
            px: x,
            py: y,
            vx: 0,
            vy: 0,
            vol: vol,
            initH: h0,
            spreadP: 1.0,
            spreadE: 0.0,
            spread: 1.0,
            pressure: 0.0,
            yieldAccum: 0.0,
            clusterId: 0,
            seed: rng(),
            poreAngle: rng() * Math.PI * 2,
            poreLen: 0.014 + rng() * 0.018,
            waxSurface: 0.0,
            waxEmbedded: 0.0,
            grindWork: 0.0,
            // Surface stretch orientation for fibers
            sx: 1.0,
            sy: 1.0,
            sa: rng() * Math.PI
          });
          id += 1;
        }
        x += a;
      }
      y += rowStep;
      row += 1;
    }

    // Build initial neighbor bonds (up to maxBondsPerParticle, dist <= 1.30a)
    var maxDist = a * 1.30;
    var bonds = [];
    var deg = new Int16Array(particles.length);
    var maxDeg = cfg.maxBondsPerParticle;
    var cap = cfg.bondCapacity;

    for (var i = 0; i < particles.length; i += 1) {
      var pi = particles[i];
      for (var j = i + 1; j < particles.length; j += 1) {
        if (bonds.length >= cap) break;
        if (deg[i] >= maxDeg || deg[j] >= maxDeg) continue;
        var pj = particles[j];
        var d = Math.hypot(pj.x - pi.x, pj.y - pi.y);
        if (d > 0.001 && d <= maxDist) {
          bonds.push({
            a: i,
            b: j,
            restBase: d,
            initDist: d,
            strain: 0,
            active: true,
            tearBand: 0,
            rebond: 1.0
          });
          deg[i] += 1;
          deg[j] += 1;
        }
      }
    }

    var initialVolume = 0;
    for (var k = 0; k < particles.length; k += 1) {
      initialVolume += particles[k].vol;
    }

    var maxDim = cfg.maxHeightGridDim;
    var maxCells = maxDim * maxDim;

    var clay = {
      a: a,
      cellArea: cellArea,
      kernelR: cfg.kernelFactor * a,
      particles: particles,
      bonds: bonds,
      initialVolume: initialVolume,
      // Spatial hash grid (reused)
      bucketSize: a * 2.0,
      bucketHead: new Int32Array(256),
      bucketNext: new Int32Array(particles.length),
      bucketGridW: 16,
      bucketGridH: 16,
      bucketMinX: -2,
      bucketMinY: -2,
      // Bounds cache
      minX: -1.0,
      minY: -1.0,
      maxX: 1.0,
      maxY: 1.0,
      cx: 0,
      cy: 0,
      // Heightfield buffers (reused across frames, zero GC)
      hfW: 0,
      hfH: 0,
      hfMinX: -1.2,
      hfMinY: -1.2,
      hfCell: 1 / cfg.heightCellsPerR,
      hfRaw: new Float32Array(maxCells),
      hfSmooth: new Float32Array(maxCells),
      hfSurfWax: new Float32Array(maxCells),
      hfEmbedWax: new Float32Array(maxCells),
      hfKernelTmp: new Float32Array(32 * 32),
      hfDirty: true,
      heightIntegral: initialVolume,
      contour: [],
      contourDirty: true,
      // Global kinetic energy tracker for idle sleep
      maxSpeed: 0,
      dirtyBounds: true
    };

    rebuildSpatialHash(clay);
    rebuildHeightField(clay, cfg);
    return clay;
  }

  function updateBounds(clay) {
    var ps = clay.particles;
    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    var sumX = 0;
    var sumY = 0;
    var n = ps.length;
    for (var i = 0; i < n; i += 1) {
      var p = ps[i];
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
      sumX += p.x;
      sumY += p.y;
    }
    clay.minX = minX;
    clay.minY = minY;
    clay.maxX = maxX;
    clay.maxY = maxY;
    clay.cx = n > 0 ? sumX / n : 0;
    clay.cy = n > 0 ? sumY / n : 0;
    clay.dirtyBounds = false;
  }

  function rebuildSpatialHash(clay) {
    updateBounds(clay);
    var bs = clay.bucketSize;
    var pad = bs;
    var minX = clay.minX - pad;
    var minY = clay.minY - pad;
    var maxX = clay.maxX + pad;
    var maxY = clay.maxY + pad;
    var gw = Math.max(4, Math.min(48, Math.ceil((maxX - minX) / bs) + 1));
    var gh = Math.max(4, Math.min(48, Math.ceil((maxY - minY) / bs) + 1));
    var total = gw * gh;
    if (clay.bucketHead.length < total) {
      clay.bucketHead = new Int32Array(total);
    }
    for (var h = 0; h < total; h += 1) {
      clay.bucketHead[h] = -1;
    }
    clay.bucketMinX = minX;
    clay.bucketMinY = minY;
    clay.bucketGridW = gw;
    clay.bucketGridH = gh;

    var ps = clay.particles;
    var next = clay.bucketNext;
    for (var i = 0; i < ps.length; i += 1) {
      var p = ps[i];
      var gx = Math.floor((p.x - minX) / bs);
      var gy = Math.floor((p.y - minY) / bs);
      if (gx < 0) gx = 0;
      else if (gx >= gw) gx = gw - 1;
      if (gy < 0) gy = 0;
      else if (gy >= gh) gy = gh - 1;
      var idx = gy * gw + gx;
      next[i] = clay.bucketHead[idx];
      clay.bucketHead[idx] = i;
    }
  }

  function queryNearbyParticles(clay, x, y, radius, outIds) {
    outIds.length = 0;
    var bs = clay.bucketSize;
    var gw = clay.bucketGridW;
    var gh = clay.bucketGridH;
    var gx0 = Math.max(0, Math.floor((x - radius - clay.bucketMinX) / bs));
    var gx1 = Math.min(gw - 1, Math.floor((x + radius - clay.bucketMinX) / bs));
    var gy0 = Math.max(0, Math.floor((y - radius - clay.bucketMinY) / bs));
    var gy1 = Math.min(gh - 1, Math.floor((y + radius - clay.bucketMinY) / bs));
    var r2 = radius * radius;
    var ps = clay.particles;
    var head = clay.bucketHead;
    var next = clay.bucketNext;

    for (var gy = gy0; gy <= gy1; gy += 1) {
      var rowOff = gy * gw;
      for (var gx = gx0; gx <= gx1; gx += 1) {
        var pid = head[rowOff + gx];
        while (pid !== -1) {
          var p = ps[pid];
          var dx = p.x - x;
          var dy = p.y - y;
          if (dx * dx + dy * dy <= r2) {
            outIds.push(pid);
          }
          pid = next[pid];
        }
      }
    }
    return outIds;
  }

  // Exact kernel height query at any world point (independent of display resolution)
  function queryHeightDirect(clay, x, y) {
    var hr = clay.kernelR;
    var hr2 = hr * hr;
    var bs = clay.bucketSize;
    var gw = clay.bucketGridW;
    var gh = clay.bucketGridH;
    var gx0 = Math.max(0, Math.floor((x - hr - clay.bucketMinX) / bs));
    var gx1 = Math.min(gw - 1, Math.floor((x + hr - clay.bucketMinX) / bs));
    var gy0 = Math.max(0, Math.floor((y - hr - clay.bucketMinY) / bs));
    var gy1 = Math.min(gh - 1, Math.floor((y + hr - clay.bucketMinY) / bs));
    var ps = clay.particles;
    var head = clay.bucketHead;
    var next = clay.bucketNext;

    // Exact normalization constant of 2D kernel K(q)=(1-q^2)^2 over disk of radius hr:
    // Integral_0^{hr} 2*pi*r*(1 - r^2/hr^2)^2 dr = (pi / 3) * hr^2
    var normFactor = 3.0 / (Math.PI * hr2);
    var h = 0;

    for (var gy = gy0; gy <= gy1; gy += 1) {
      var rowOff = gy * gw;
      for (var gx = gx0; gx <= gx1; gx += 1) {
        var pid = head[rowOff + gx];
        while (pid !== -1) {
          var p = ps[pid];
          var dx = p.x - x;
          var dy = p.y - y;
          var d2 = dx * dx + dy * dy;
          if (d2 < hr2) {
            var q2 = d2 / hr2;
            var u = 1 - q2;
            h += p.vol * u * u * normFactor;
          }
          pid = next[pid];
        }
      }
    }
    return h;
  }

  // Average direct height over a local disk (e.g. for measuring dent depth reliably)
  function sampleMeanHeight(clay, cx, cy, r) {
    var sum = queryHeightDirect(clay, cx, cy);
    var count = 1;
    if (r > 0.001) {
      for (var i = 0; i < 6; i += 1) {
        var ang = (i * Math.PI) / 3;
        sum += queryHeightDirect(clay, cx + Math.cos(ang) * r * 0.55, cy + Math.sin(ang) * r * 0.55);
        count += 1;
      }
    }
    return sum / count;
  }

  function applyFingerPressAndPush(clay, cfg, pressOpts, dt) {
    // pressOpts: { x, y, dx, dy, fingerR, load, underWaxFactor, activeMaskMap, isDragging, inwardPush }
    var fx = pressOpts.x;
    var fy = pressOpts.y;
    var fdx = pressOpts.dx || 0;
    var fdy = pressOpts.dy || 0;
    var moveDist = Math.hypot(fdx, fdy);
    var rf = pressOpts.fingerR;
    var rf2 = rf * rf;
    var load = pressOpts.load;
    var underWaxFn = pressOpts.underWaxFn || null;
    var pushStrength = pressOpts.pushStrength !== undefined ? pressOpts.pushStrength : 1.0;

    var queryR = rf * 1.45;
    var ids = [];
    queryNearbyParticles(clay, fx, fy, queryR, ids);
    if (ids.length === 0) return { hitCount: 0, gritHit: 0, grindWork: 0, avgPressure: 0 };

    var ps = clay.particles;
    var hitCount = 0;
    var gritSum = 0;
    var grindSum = 0;
    var pressSum = 0;
    var hasMove = moveDist > 0.0005;
    var moveNx = hasMove ? fdx / moveDist : 0;
    var moveNy = hasMove ? fdy / moveDist : 0;

    // Direction from finger to clay centroid (used to detect inward rim thickening pushes)
    var toCx = clay.cx - fx;
    var toCy = clay.cy - fy;
    var toCLen = Math.hypot(toCx, toCy);
    var inwardDot = (hasMove && toCLen > 0.08) ? ((fdx * toCx + fdy * toCy) / (moveDist * toCLen)) : 0;
    var isInwardPush = hasMove && inwardDot > 0.25 && toCLen > 0.35;

    for (var k = 0; k < ids.length; k += 1) {
      var p = ps[ids[k]];
      var rx = p.x - fx;
      var ry = p.y - fy;
      var d2 = rx * rx + ry * ry;
      if (d2 >= rf2) continue;

      var d = Math.sqrt(d2);
      var q2 = d2 / rf2;
      var w = (1 - q2) * (1 - q2);
      var waxShare = underWaxFn ? underWaxFn(p.x, p.y, p.id) : 0;
      // Intact wax limits spread to ~22-25% of bare clay
      var compliance = 1 - waxShare * (1 - cfg.waxUnderSpreadRatio);
      var effLoad = load * w * compliance;

      p.pressure = Math.max(p.pressure, effLoad);
      pressSum += effLoad;
      hitCount += 1;

      if (isInwardPush) {
        // Kneading flattened edge inward: pull spreadP back toward 1.0 so clay piles up thicker!
        var shrink = effLoad * moveDist * 1.95 * (0.45 + 0.55 * inwardDot);
        p.spreadP = Math.max(0.86, p.spreadP - shrink);
        p.spreadE *= 0.85;
      } else {
        // Normal vertical press: drive spread multiplier up (plastic + elastic split)
        var targetDelta = cfg.spreadTargetBare * w * load * compliance;
        var targetSpread = Math.min(cfg.maxSpreadP, 1.0 + targetDelta);
        if (targetSpread > p.spreadP + p.spreadE) {
          p.yieldAccum = Math.min(1, p.yieldAccum + dt * 2.5);
        }
        var targetPlastic = 1.0 + cfg.plasticFraction * (targetSpread - 1.0);
        if (targetPlastic > p.spreadP) {
          var alphaP = 1 - Math.exp(-dt / cfg.plasticTauSec);
          p.spreadP += (targetPlastic - p.spreadP) * alphaP * (0.55 + 0.45 * w);
          if (p.spreadP > cfg.maxSpreadP) p.spreadP = cfg.maxSpreadP;
        }
        var targetElastic = Math.max(0, targetSpread - p.spreadP);
        if (targetElastic > p.spreadE) {
          p.spreadE += (targetElastic - p.spreadE) * Math.min(1, dt * 16);
        }
      }
      p.spread = p.spreadP + p.spreadE;

      // Radial outward push along negative pressure gradient to displace clay into a raised rim
      if (!isInwardPush && d > 0.008) {
        var nx = rx / d;
        var ny = ry / d;
        // Gradient of (1 - q^2)^2 peaks around d/rf = 0.58; intact wax strongly resists sideways flow
        var gradMag = 4 * (d / rf) * (1 - q2);
        var waxResist = compliance * compliance;
        var radialPush = gradMag * load * w * waxResist * dt * 0.46 * pushStrength;
        p.x += nx * radialPush;
        p.y += ny * radialPush;
        // Also gently record fiber stretch direction
        p.sa = Math.atan2(ny, nx);
        p.sx = Math.min(1.45, p.sx + radialPush * 1.4);
      }

      // Tangential rub / drag push
      if (hasMove) {
        var dragAmt = moveDist * w * (isInwardPush ? 0.88 : 0.62) * (0.45 + 0.55 * compliance);
        p.x += moveNx * dragAmt;
        p.y += moveNy * dragAmt;
        if (waxShare < 0.7) {
          // Grind work transfers surface wax dust -> embedded wax dust
          var work = effLoad * moveDist;
          p.grindWork += work;
          grindSum += work;
          if (p.waxSurface > 0) {
            var embedAmt = Math.min(p.waxSurface, p.waxSurface * Math.min(0.42, work * 4.6) + work * 0.00018);
            p.waxSurface -= embedAmt;
            p.waxEmbedded += embedAmt;
            if (p.waxSurface < 1e-8) {
              p.waxEmbedded += p.waxSurface;
              p.waxSurface = 0;
            }
          }
          gritSum += p.waxSurface;
        }
      } else if (load > 0.35 && p.waxSurface > 0 && waxShare < 0.6) {
        // Pure pressing gently embeds a tiny fraction of surface dust directly underneath
        var pEmbed = Math.min(p.waxSurface, p.waxSurface * dt * 0.55 * effLoad);
        p.waxSurface -= pEmbed;
        p.waxEmbedded += pEmbed;
        gritSum += p.waxSurface;
      }
    }

    // Subtle radial push on outer ring just outside finger (helps pile rim cleanly)
    if (!isInwardPush) {
      for (var m = 0; m < ids.length; m += 1) {
        var pm = ps[ids[m]];
        var ox = pm.x - fx;
        var oy = pm.y - fy;
        var od = Math.hypot(ox, oy);
        if (od >= rf && od < rf * 1.32) {
          var ow = 1 - (od - rf) / (rf * 0.32);
          var waxO = underWaxFn ? underWaxFn(pm.x, pm.y, pm.id) : 0;
          var compO = 1 - waxO * (1 - cfg.waxUnderSpreadRatio);
          var nudge = ow * load * dt * 0.08 * (compO * compO) * pushStrength;
          pm.x += (ox / od) * nudge;
          pm.y += (oy / od) * nudge;
        }
      }
    }

    clay.hfDirty = true;
    clay.contourDirty = true;
    clay.dirtyBounds = true;
    return {
      hitCount: hitCount,
      gritHit: hitCount > 0 ? gritSum / hitCount : 0,
      grindWork: grindSum,
      avgPressure: hitCount > 0 ? pressSum / hitCount : 0
    };
  }

  // Whole-clay gentle push (e.g. slight global tilt under firm press on intact wax)
  function applyGentleShift(clay, dx, dy) {
    var ps = clay.particles;
    for (var i = 0; i < ps.length; i += 1) {
      ps[i].x += dx;
      ps[i].y += dy;
    }
    clay.hfDirty = true;
    clay.contourDirty = true;
    clay.dirtyBounds = true;
  }

  // Exact rigid translation of all particles (zero relative strain)
  function translateAll(clay, dx, dy) {
    var ps = clay.particles;
    for (var i = 0; i < ps.length; i += 1) {
      ps[i].x += dx;
      ps[i].y += dy;
      ps[i].px += dx;
      ps[i].py += dy;
    }
    clay.hfDirty = true;
    clay.contourDirty = true;
    clay.dirtyBounds = true;
  }

  function stepClay(clay, cfg, dt, hasActiveTouch) {
    var ps = clay.particles;
    var bonds = clay.bonds;
    var n = ps.length;

    // 1. Decay elastic spread delta; keep plastic spreadP permanently!
    var elasticDecay = Math.exp(-dt / cfg.elasticDecayTauSec);
    for (var i = 0; i < n; i += 1) {
      var p = ps[i];
      p.px = p.x;
      p.py = p.y;
      // Only coast slightly from velocity with strong tabletop damping
      p.x += p.vx * dt * 0.55;
      p.y += p.vy * dt * 0.55;
      if (p.pressure < 0.02) {
        p.spreadE *= elasticDecay;
        if (p.spreadE < 0.0005) p.spreadE = 0;
        p.spread = p.spreadP + p.spreadE;
        p.yieldAccum = Math.max(0, p.yieldAccum - dt * 1.5);
      }
      // Subtle fiber relaxation when idle
      if (p.sx > 1.0) {
        p.sx = 1.0 + (p.sx - 1.0) * 0.992;
      }
    }

    // 2. Rebuild spatial hash for repulsion checks
    rebuildSpatialHash(clay);

    var minRepulse = clay.a * cfg.repulseRatio;
    var minRepulse2 = minRepulse * minRepulse;
    var bs = clay.bucketSize;
    var gw = clay.bucketGridW;
    var gh = clay.bucketGridH;
    var head = clay.bucketHead;
    var next = clay.bucketNext;
    var iters = cfg.constraintIters;
    var boundX = cfg.tableBoundX;
    var boundY = cfg.tableBoundY;

    // 3. Multi-pass PBD constraints (alternating direction)
    for (var iter = 0; iter < iters; iter += 1) {
      var rev = (iter % 2) === 1;

      // 3a. Local bond distance constraints toward restBase * avgSpread
      var bCount = bonds.length;
      for (var bi = 0; bi < bCount; bi += 1) {
        var b = bonds[rev ? (bCount - 1 - bi) : bi];
        if (!b.active) continue;
        var pa = ps[b.a];
        var pb = ps[b.b];
        var dx = pb.x - pa.x;
        var dy = pb.y - pa.y;
        var dist = Math.hypot(dx, dy);
        if (dist < 1e-6) continue;

        var avgSpread = 0.5 * (pa.spread + pb.spread);
        var natLen = b.restBase * avgSpread;
        var err = dist - natLen;
        var strain = err / Math.max(0.01, natLen);
        b.strain = strain;

        // Plastic relaxation of restBase ONLY while actively loaded or significantly sheared
        if (hasActiveTouch && (pa.pressure > 0.04 || pb.pressure > 0.04 || Math.abs(strain) > cfg.shearElasticRatio)) {
          if (Math.abs(strain) > cfg.shearElasticRatio) {
            var targetRestBase = dist / Math.max(0.5, avgSpread);
            var relaxAlpha = Math.min(0.45, cfg.shearRelaxRate * dt * 0.35);
            b.restBase = clamp(b.restBase + (targetRestBase - b.restBase) * relaxAlpha, b.initDist * 0.55, b.initDist * 1.95);
            natLen = b.restBase * avgSpread;
            err = dist - natLen;
          }
        }

        // Softer response so pushed rims and dents hold smoothly without rubbery wobble
        var stiffness = hasActiveTouch ? (err > 0 ? 0.22 : 0.13) : (err > 0 ? 0.08 : 0.06);
        var corr = (err * stiffness) / dist;
        var cx = dx * corr * 0.5;
        var cy = dy * corr * 0.5;
        pa.x += cx;
        pa.y += cy;
        pb.x -= cx;
        pb.y -= cy;
      }

      // 3b. Short-range repulsion ONLY below 0.65a (lets particles pack closer to build raised rims)
      for (var gy = 0; gy < gh; gy += 1) {
        var rowOff = gy * gw;
        for (var gx = 0; gx < gw; gx += 1) {
          var pid = head[rowOff + gx];
          while (pid !== -1) {
            var p1 = ps[pid];
            // Same cell remaining pairs
            var oid = next[pid];
            while (oid !== -1) {
              var p2 = ps[oid];
              var rdx = p2.x - p1.x;
              var rdy = p2.y - p1.y;
              var d2 = rdx * rdx + rdy * rdy;
              if (d2 > 1e-9 && d2 < minRepulse2) {
                var d = Math.sqrt(d2);
                var push = (minRepulse - d) * 0.44 / d;
                var rx = rdx * push * 0.5;
                var ry = rdy * push * 0.5;
                p1.x -= rx;
                p1.y -= ry;
                p2.x += rx;
                p2.y += ry;
              }
              oid = next[oid];
            }
            // Forward neighbor cells
            for (var nb = 0; nb < 4; nb += 1) {
              var ngx = gx + (nb === 0 ? 1 : nb === 1 ? -1 : nb === 2 ? 0 : 1);
              var ngy = gy + (nb === 0 ? 0 : 1);
              if (ngx < 0 || ngx >= gw || ngy >= gh) continue;
              var nid = head[ngy * gw + ngx];
              while (nid !== -1) {
                var pn = ps[nid];
                var ndx = pn.x - p1.x;
                var ndy = pn.y - p1.y;
                var nd2 = ndx * ndx + ndy * ndy;
                if (nd2 > 1e-9 && nd2 < minRepulse2) {
                  var nd = Math.sqrt(nd2);
                  var npush = (minRepulse - nd) * 0.44 / nd;
                  var nrx = ndx * npush * 0.5;
                  var nry = ndy * npush * 0.5;
                  p1.x -= nrx;
                  p1.y -= nry;
                  pn.x += nrx;
                  pn.y += nry;
                }
                nid = next[nid];
              }
            }
            pid = next[pid];
          }
        }
      }

      // 3c. Soft tabletop boundary clamp
      for (var t = 0; t < n; t += 1) {
        var pt = ps[t];
        if (pt.x < -boundX) pt.x = -boundX;
        else if (pt.x > boundX) pt.x = boundX;
        if (pt.y < -boundY) pt.y = -boundY;
        else if (pt.y > boundY) pt.y = boundY;
      }
    }

    // 4. Recompute velocities, strong tabletop damping, and track maxSpeed
    var maxSpd = 0;
    var invDt = 1 / dt;
    var damp = hasActiveTouch ? 0.56 : 0.42;
    for (var j = 0; j < n; j += 1) {
      var pj = ps[j];
      var nvx = (pj.x - pj.px) * invDt;
      var nvy = (pj.y - pj.py) * invDt;
      var spd = Math.hypot(nvx, nvy);
      if (spd > 3.5) {
        var sClamp = 3.5 / spd;
        nvx *= sClamp;
        nvy *= sClamp;
      }
      pj.vx = nvx * damp;
      pj.vy = nvy * damp;
      if (Math.hypot(pj.vx, pj.vy) < 0.004) {
        pj.vx = 0;
        pj.vy = 0;
      }
      if (spd > maxSpd) maxSpd = spd;
      pj.pressure *= 0.25;
      if (pj.pressure < 0.005) pj.pressure = 0;
    }

    clay.maxSpeed = maxSpd;
    clay.dirtyBounds = true;
    if (maxSpd > 0.008 || hasActiveTouch) {
      clay.hfDirty = true;
      clay.contourDirty = true;
    }
    rebuildSpatialHash(clay);
  }

  // Exact normalized kernel heightfield reconstruction + single light smoothing pass + contour
  function rebuildHeightField(clay, cfg) {
    updateBounds(clay);
    var hr = clay.kernelR;
    var hr2 = hr * hr;
    var pad = hr + 0.08;
    var minX = clay.minX - pad;
    var minY = clay.minY - pad;
    var maxX = clay.maxX + pad;
    var maxY = clay.maxY + pad;
    var spanX = maxX - minX;
    var spanY = maxY - minY;
    var maxSpan = Math.max(spanX, spanY, 0.5);

    var targetCell = 1 / cfg.heightCellsPerR;
    var maxDim = cfg.maxHeightGridDim;
    var cell = Math.max(targetCell, maxSpan / (maxDim - 2));
    var w = Math.max(16, Math.min(maxDim, Math.ceil(spanX / cell) + 2));
    var h = Math.max(16, Math.min(maxDim, Math.ceil(spanY / cell) + 2));
    var cellArea = cell * cell;

    var raw = clay.hfRaw;
    var smooth = clay.hfSmooth;
    var surf = clay.hfSurfWax;
    var emb = clay.hfEmbedWax;
    var tmp = clay.hfKernelTmp;
    var totalCells = w * h;

    for (var z = 0; z < totalCells; z += 1) {
      raw[z] = 0;
      surf[z] = 0;
      emb[z] = 0;
    }

    var ps = clay.particles;
    var invCellArea = 1 / cellArea;
    for (var i = 0; i < ps.length; i += 1) {
      var p = ps[i];
      var ix0 = Math.max(0, Math.floor((p.x - hr - minX) / cell));
      var ix1 = Math.min(w - 1, Math.floor((p.x + hr - minX) / cell));
      var iy0 = Math.max(0, Math.floor((p.y - hr - minY) / cell));
      var iy1 = Math.min(h - 1, Math.floor((p.y + hr - minY) / cell));
      var bw = ix1 - ix0 + 1;
      var bh = iy1 - iy0 + 1;
      if (bw <= 0 || bh <= 0 || bw * bh > tmp.length) continue;

      var sumW = 0;
      var ti = 0;
      for (var iy = iy0; iy <= iy1; iy += 1) {
        var cy = minY + (iy + 0.5) * cell;
        var dy = cy - p.y;
        var dy2 = dy * dy;
        for (var ix = ix0; ix <= ix1; ix += 1) {
          var cx = minX + (ix + 0.5) * cell;
          var dx = cx - p.x;
          var d2 = dx * dx + dy2;
          if (d2 < hr2) {
            var u = 1 - d2 / hr2;
            var kw = u * u;
            tmp[ti] = kw;
            sumW += kw;
          } else {
            tmp[ti] = 0;
          }
          ti += 1;
        }
      }

      if (sumW <= 1e-12) continue;
      var volScale = (p.vol * invCellArea) / sumW;
      var sScale = (p.waxSurface * invCellArea) / sumW;
      var eScale = (p.waxEmbedded * invCellArea) / sumW;

      ti = 0;
      for (var jy = iy0; jy <= iy1; jy += 1) {
        var rowOff = jy * w;
        for (var jx = ix0; jx <= ix1; jx += 1) {
          var kw2 = tmp[ti];
          if (kw2 > 0) {
            var idx = rowOff + jx;
            raw[idx] += kw2 * volScale;
            if (sScale > 0) surf[idx] += kw2 * sScale;
            if (eScale > 0) emb[idx] += kw2 * eScale;
          }
          ti += 1;
        }
      }
    }

    // Measure exact integral on raw field before smoothing
    var integral = 0;
    for (var s = 0; s < totalCells; s += 1) {
      integral += raw[s];
    }
    clay.heightIntegral = integral * cellArea;

    // Three light 3x3 Gaussian smoothing passes to eliminate hex ripple while keeping raw heightIntegral untouched
    for (var pass = 0; pass < 3; pass += 1) {
      var src = (pass % 2 === 0) ? raw : smooth;
      var dst = (pass % 2 === 0) ? smooth : raw;
      for (var sy = 0; sy < h; sy += 1) {
        var r0 = sy > 0 ? (sy - 1) * w : sy * w;
        var r1 = sy * w;
        var r2 = sy < h - 1 ? (sy + 1) * w : sy * w;
        for (var sx = 0; sx < w; sx += 1) {
          var c0 = sx > 0 ? sx - 1 : sx;
          var c1 = sx;
          var c2 = sx < w - 1 ? sx + 1 : sx;
          dst[r1 + sx] = (
            src[r0 + c0] + src[r0 + c1] * 2 + src[r0 + c2] +
            src[r1 + c0] * 2 + src[r1 + c1] * 4 + src[r1 + c2] * 2 +
            src[r2 + c0] + src[r2 + c1] * 2 + src[r2 + c2]
          ) * 0.0625;
        }
      }
    }
    // pass 2 (3rd pass, idx=2) wrote into smooth directly!

    clay.hfW = w;
    clay.hfH = h;
    clay.hfMinX = minX;
    clay.hfMinY = minY;
    clay.hfCell = cell;
    clay.hfDirty = false;

    if (clay.contourDirty) {
      clay.contour = extractOuterContour(clay, 0.055);
      clay.contourDirty = false;
    }
  }

  // Bilinear height sampling from smooth field (fast, for UI/debug)
  function sampleHeightField(clay, x, y) {
    var gx = (x - clay.hfMinX) / clay.hfCell - 0.5;
    var gy = (y - clay.hfMinY) / clay.hfCell - 0.5;
    var w = clay.hfW;
    var h = clay.hfH;
    if (gx < 0 || gy < 0 || gx >= w - 1 || gy >= h - 1) return 0;
    var x0 = Math.floor(gx);
    var y0 = Math.floor(gy);
    var tx = gx - x0;
    var ty = gy - y0;
    var row0 = y0 * w;
    var row1 = row0 + w;
    var f = clay.hfSmooth;
    var v00 = f[row0 + x0];
    var v10 = f[row0 + x0 + 1];
    var v01 = f[row1 + x0];
    var v11 = f[row1 + x0 + 1];
    var top = v00 + (v10 - v00) * tx;
    var bot = v01 + (v11 - v01) * tx;
    return top + (bot - top) * ty;
  }

  // Marching Squares closed outer contour tracing (with 1-pass constrained smoothing <= 0.5 cell)
  function extractOuterContour(clay, threshold) {
    var w = clay.hfW;
    var h = clay.hfH;
    var f = clay.hfSmooth;
    var minX = clay.hfMinX;
    var minY = clay.hfMinY;
    var cell = clay.hfCell;
    var segments = [];

    function interp(x1, y1, v1, x2, y2, v2) {
      var d = v2 - v1;
      var t = Math.abs(d) > 1e-9 ? clamp((threshold - v1) / d, 0, 1) : 0.5;
      return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
    }

    for (var y = 0; y < h - 1; y += 1) {
      var row0 = y * w;
      var row1 = row0 + w;
      var py0 = minY + (y + 0.5) * cell;
      var py1 = py0 + cell;
      for (var x = 0; x < w - 1; x += 1) {
        var vTL = f[row0 + x];
        var vTR = f[row0 + x + 1];
        var vBR = f[row1 + x + 1];
        var vBL = f[row1 + x];
        var mask = 0;
        if (vTL >= threshold) mask |= 8;
        if (vTR >= threshold) mask |= 4;
        if (vBR >= threshold) mask |= 2;
        if (vBL >= threshold) mask |= 1;
        if (mask === 0 || mask === 15) continue;

        var px0 = minX + (x + 0.5) * cell;
        var px1 = px0 + cell;

        var pT = interp(px0, py0, vTL, px1, py0, vTR);
        var pR = interp(px1, py0, vTR, px1, py1, vBR);
        var pB = interp(px0, py1, vBL, px1, py1, vBR);
        var pL = interp(px0, py0, vTL, px0, py1, vBL);

        switch (mask) {
          case 1: segments.push([pL, pB]); break;
          case 2: segments.push([pB, pR]); break;
          case 3: segments.push([pL, pR]); break;
          case 4: segments.push([pT, pR]); break;
          case 5: segments.push([pL, pT], [pB, pR]); break;
          case 6: segments.push([pT, pB]); break;
          case 7: segments.push([pL, pT]); break;
          case 8: segments.push([pT, pL]); break;
          case 9: segments.push([pT, pB]); break;
          case 10: segments.push([pT, pR], [pL, pB]); break;
          case 11: segments.push([pT, pR]); break;
          case 12: segments.push([pR, pL]); break;
          case 13: segments.push([pR, pB]); break;
          case 14: segments.push([pB, pL]); break;
        }
      }
    }

    if (segments.length === 0) return [];

    // Stitch segments into largest closed loop by snapping endpoint keys
    var scale = 1 / (cell * 0.02);
    function ptKey(pt) {
      return Math.round(pt[0] * scale) + ',' + Math.round(pt[1] * scale);
    }

    var adj = {};
    for (var s = 0; s < segments.length; s += 1) {
      var seg = segments[s];
      var ka = ptKey(seg[0]);
      var kb = ptKey(seg[1]);
      if (ka === kb) continue;
      if (!adj[ka]) adj[ka] = [];
      if (!adj[kb]) adj[kb] = [];
      adj[ka].push({ seg: s, end: 1, pt: seg[1], key: kb });
      adj[kb].push({ seg: s, end: 0, pt: seg[0], key: ka });
    }

    var used = new Uint8Array(segments.length);
    var bestLoop = [];

    for (var startS = 0; startS < segments.length; startS += 1) {
      if (used[startS]) continue;
      used[startS] = 1;
      var loop = [segments[startS][0], segments[startS][1]];
      var currKey = ptKey(segments[startS][1]);
      var guard = 0;
      while (guard < segments.length + 4) {
        guard += 1;
        var list = adj[currKey];
        if (!list) break;
        var picked = null;
        for (var li = 0; li < list.length; li += 1) {
          if (!used[list[li].seg]) {
            picked = list[li];
            break;
          }
        }
        if (!picked) break;
        used[picked.seg] = 1;
        loop.push(picked.pt);
        currKey = picked.key;
      }
      if (loop.length > bestLoop.length) {
        bestLoop = loop;
      }
    }

    if (bestLoop.length < 4) return bestLoop;

    // 4 passes constrained Laplacian smoothing (max displacement <= 0.5 cell per pass) for velvety rim
    var maxShift = cell * 0.5;
    var smoothed = bestLoop;
    for (var sp = 0; sp < 4; sp += 1) {
      var nextLoop = [];
      var len = smoothed.length;
      for (var k = 0; k < len; k += 1) {
        var prev = smoothed[(k - 1 + len) % len];
        var cur = smoothed[k];
        var nextPt = smoothed[(k + 1) % len];
        var tx = (prev[0] + cur[0] * 2 + nextPt[0]) * 0.25;
        var ty = (prev[1] + cur[1] * 2 + nextPt[1]) * 0.25;
        var dx = tx - cur[0];
        var dy = ty - cur[1];
        var d = Math.hypot(dx, dy);
        if (d > maxShift && d > 1e-9) {
          tx = cur[0] + (dx / d) * maxShift;
          ty = cur[1] + (dy / d) * maxShift;
        }
        nextLoop.push([tx, ty]);
      }
      smoothed = nextLoop;
    }
    return smoothed;
  }

  function isPointInClay(clay, x, y, margin) {
    var pad = margin || 0;
    if (x < clay.minX - pad - 0.1 || x > clay.maxX + pad + 0.1 || y < clay.minY - pad - 0.1 || y > clay.maxY + pad + 0.1) {
      return false;
    }
    var h = sampleHeightField(clay, x, y);
    if (h >= 0.045) return true;
    if (pad > 0) {
      var h2 = queryHeightDirect(clay, x, y);
      return h2 >= 0.02;
    }
    return false;
  }

  function getDustStats(clay) {
    var ps = clay.particles;
    var surf = 0;
    var emb = 0;
    for (var i = 0; i < ps.length; i += 1) {
      surf += ps[i].waxSurface;
      emb += ps[i].waxEmbedded;
    }
    return { surface: surf, embedded: emb };
  }

  function getClusterCount(clay) {
    // Stage 0-3 keeps clay as a single cohesive body (Stage 4 adds splitting)
    return clay.particles.length > 0 ? 1 : 0;
  }

  function getClayStats(clay) {
    var ps = clay.particles;
    var curVol = 0;
    var sumSpreadP = 0;
    var maxSpreadP = 1;
    var maxRadius = 0;
    for (var i = 0; i < ps.length; i += 1) {
      curVol += ps[i].vol;
      sumSpreadP += ps[i].spreadP;
      if (ps[i].spreadP > maxSpreadP) maxSpreadP = ps[i].spreadP;
      var r = Math.hypot(ps[i].x - clay.cx, ps[i].y - clay.cy);
      if (r > maxRadius) maxRadius = r;
    }
    var dust = getDustStats(clay);
    return {
      particleCount: ps.length,
      bondCount: clay.bonds.length,
      clusterCount: getClusterCount(clay),
      initialVolume: clay.initialVolume,
      currentVolume: curVol,
      volumeRelErr: Math.abs(curVol - clay.initialVolume) / Math.max(1e-9, clay.initialVolume),
      heightIntegral: clay.heightIntegral,
      heightIntegralRelErr: Math.abs(clay.heightIntegral - clay.initialVolume) / Math.max(1e-9, clay.initialVolume),
      avgSpreadP: ps.length > 0 ? sumSpreadP / ps.length : 1,
      maxSpreadP: maxSpreadP,
      maxRadius: maxRadius,
      surfaceWax: dust.surface,
      embeddedWax: dust.embedded
    };
  }

  window.DecompApp.Clay = {
    create: createClay,
    updateBounds: updateBounds,
    rebuildSpatialHash: rebuildSpatialHash,
    queryNearbyParticles: queryNearbyParticles,
    queryHeightDirect: queryHeightDirect,
    sampleMeanHeight: sampleMeanHeight,
    sampleHeightField: sampleHeightField,
    applyFingerPressAndPush: applyFingerPressAndPush,
    applyGentleShift: applyGentleShift,
    translateAll: translateAll,
    step: stepClay,
    rebuildHeightField: rebuildHeightField,
    isPointInClay: isPointInClay,
    getDustStats: getDustStats,
    getClayStats: getClayStats,
    getClusterCount: getClusterCount
  };
})();
