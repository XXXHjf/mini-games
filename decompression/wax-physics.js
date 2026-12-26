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

  function polyAreaAndCentroid(pts) {
    var n = pts.length;
    if (n < 3) return { area: 0, cx: 0, cy: 0 };
    var a2 = 0;
    var cx = 0;
    var cy = 0;
    for (var i = 0; i < n; i += 1) {
      var p = pts[i];
      var q = pts[(i + 1) % n];
      var cross = p[0] * q[1] - q[0] * p[1];
      a2 += cross;
      cx += (p[0] + q[0]) * cross;
      cy += (p[1] + q[1]) * cross;
    }
    var area = Math.abs(a2) * 0.5;
    if (area < 1e-10) {
      var sx = 0;
      var sy = 0;
      for (var k = 0; k < n; k += 1) {
        sx += pts[k][0];
        sy += pts[k][1];
      }
      return { area: 0, cx: sx / n, cy: sy / n };
    }
    var inv = 1 / (3 * a2);
    return { area: area, cx: cx * inv, cy: cy * inv };
  }

  function ensureCCW(pts) {
    var a2 = 0;
    for (var i = 0; i < pts.length; i += 1) {
      var p = pts[i];
      var q = pts[(i + 1) % pts.length];
      a2 += p[0] * q[1] - q[0] * p[1];
    }
    if (a2 < 0) pts.reverse();
    return pts;
  }

  function pointInPoly(pts, x, y) {
    var inside = false;
    var n = pts.length;
    for (var i = 0, j = n - 1; i < n; j = i, i += 1) {
      var xi = pts[i][0];
      var yi = pts[i][1];
      var xj = pts[j][0];
      var yj = pts[j][1];
      var hit = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi);
      if (hit) inside = !inside;
    }
    return inside;
  }

  function distToSegment(px, py, ax, ay, bx, by) {
    var dx = bx - ax;
    var dy = by - ay;
    var len2 = dx * dx + dy * dy;
    if (len2 < 1e-12) return Math.hypot(px - ax, py - ay);
    var t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
    var cx = ax + dx * t;
    var cy = ay + dy * t;
    return Math.hypot(px - cx, py - cy);
  }

  function distPointToPoly(pts, x, y) {
    if (pointInPoly(pts, x, y)) return 0;
    var best = Infinity;
    for (var i = 0; i < pts.length; i += 1) {
      var a = pts[i];
      var b = pts[(i + 1) % pts.length];
      var d = distToSegment(x, y, a[0], a[1], b[0], b[1]);
      if (d < best) best = d;
    }
    return best;
  }

  function polyMinWidthAndAxes(pts) {
    var n = pts.length;
    if (n < 3) return { minW: 0, maxW: 0, majorX: 1, majorY: 0 };
    var minW = Infinity;
    var maxW = 0;
    var majX = 1;
    var majY = 0;
    for (var i = 0; i < n; i += 1) {
      var p = pts[i];
      var q = pts[(i + 1) % n];
      var ex = q[0] - p[0];
      var ey = q[1] - p[1];
      var el = Math.hypot(ex, ey);
      if (el < 1e-7) continue;
      // Normal perpendicular to edge
      var nx = -ey / el;
      var ny = ex / el;
      var lo = Infinity;
      var hi = -Infinity;
      for (var j = 0; j < n; j += 1) {
        var proj = pts[j][0] * nx + pts[j][1] * ny;
        if (proj < lo) lo = proj;
        if (proj > hi) hi = proj;
      }
      var span = hi - lo;
      if (span < minW) minW = span;
      if (span > maxW) {
        maxW = span;
        majX = nx;
        majY = ny;
      }
    }
    if (!isFinite(minW)) minW = 0;
    return { minW: minW, maxW: maxW, majorX: majX, majorY: majY };
  }

  // Exact Sutherland-Hodgman clip against half-plane dot(p - origin, normal) <= 0
  // Tracks neighbor tag on each edge segment: { p: [x,y], nTag: int }
  function clipPolyHalfPlane(edgeVerts, ox, oy, nx, ny, clipTag) {
    var n = edgeVerts.length;
    if (n === 0) return [];
    var out = [];
    var eps = 1e-7;

    function signedDist(pt) {
      return (pt[0] - ox) * nx + (pt[1] - oy) * ny;
    }

    for (var i = 0; i < n; i += 1) {
      var a = edgeVerts[i];
      var b = edgeVerts[(i + 1) % n];
      var da = signedDist(a.p);
      var db = signedDist(b.p);
      var inA = da <= eps;
      var inB = db <= eps;

      if (inA && inB) {
        out.push({ p: a.p, nTag: a.nTag });
      } else if (inA && !inB) {
        out.push({ p: a.p, nTag: a.nTag });
        var t1 = da / (da - db);
        var ix1 = a.p[0] + (b.p[0] - a.p[0]) * t1;
        var iy1 = a.p[1] + (b.p[1] - a.p[1]) * t1;
        out.push({ p: [ix1, iy1], nTag: clipTag });
      } else if (!inA && inB) {
        var t2 = da / (da - db);
        var ix2 = a.p[0] + (b.p[0] - a.p[0]) * t2;
        var iy2 = a.p[1] + (b.p[1] - a.p[1]) * t2;
        out.push({ p: [ix2, iy2], nTag: a.nTag });
      }
    }

    // Deduplicate near-identical consecutive vertices
    var clean = [];
    for (var k = 0; k < out.length; k += 1) {
      var cur = out[k];
      var nxt = out[(k + 1) % out.length];
      if (Math.hypot(nxt.p[0] - cur.p[0], nxt.p[1] - cur.p[1]) > 1e-5) {
        clean.push(cur);
      }
    }
    return clean;
  }

  function clipLocalPoly(pts, ox, oy, nx, ny) {
    var tagged = [];
    for (var i = 0; i < pts.length; i += 1) {
      tagged.push({ p: [pts[i][0], pts[i][1]], nTag: 0 });
    }
    var clipped = clipPolyHalfPlane(tagged, ox, oy, nx, ny, 1);
    var res = [];
    for (var j = 0; j < clipped.length; j += 1) {
      res.push(clipped[j].p);
    }
    return res.length >= 3 ? ensureCCW(res) : [];
  }

  function generateSeeds(count, maxR, rng) {
    var seeds = [];
    // Place organic slightly non-uniform rings so pieces vary organically (not turtle-shell uniform!)
    var minDist = 0.145;
    // Seed 0 near center with tiny jitter
    seeds.push([(rng() - 0.5) * 0.06, (rng() - 0.5) * 0.06]);

    var attempts = 0;
    while (seeds.length < count && attempts < count * 80) {
      attempts += 1;
      var ang = rng() * Math.PI * 2;
      // Slightly denser near outer edge & mild organic clustering
      var u = rng();
      var r = Math.sqrt(u) * (maxR * 0.96);
      var x = Math.cos(ang) * r;
      var y = Math.sin(ang) * r;
      // Gently vary spacing so some plates are larger and some smaller
      var localMin = minDist * (0.78 + 0.35 * (0.5 + 0.5 * Math.sin(x * 3.1 + y * 2.4)));
      var ok = true;
      for (var i = 0; i < seeds.length; i += 1) {
        var d = Math.hypot(x - seeds[i][0], y - seeds[i][1]);
        if (d < localMin) {
          ok = false;
          break;
        }
      }
      if (ok) {
        seeds.push([x, y]);
      }
    }

    // One gentle Lloyd relaxation iteration (keep organic asymmetry, just avoid tiny slivers)
    var outerVerts = buildOuterPolygon(maxR, 40, 0);
    for (var pass = 0; pass < 1; pass += 1) {
      var nextSeeds = [];
      for (var si = 0; si < seeds.length; si += 1) {
        var cell = clipVoronoiCell(outerVerts, seeds, si);
        var info = polyAreaAndCentroid(cell.pts);
        if (info.area > 1e-4) {
          // Blend 0.55 toward centroid to preserve organic size variation
          nextSeeds.push([
            seeds[si][0] * 0.45 + info.cx * 0.55,
            seeds[si][1] * 0.45 + info.cy * 0.55
          ]);
        } else {
          nextSeeds.push(seeds[si]);
        }
      }
      seeds = nextSeeds;
    }
    return seeds;
  }

  function buildOuterPolygon(radius, sides, wobble) {
    var verts = [];
    for (var i = 0; i < sides; i += 1) {
      var ang = (i / sides) * Math.PI * 2;
      var r = radius * (1 + wobble * Math.sin(ang * 3 + 0.5));
      verts.push({ p: [Math.cos(ang) * r, Math.sin(ang) * r], nTag: -1 });
    }
    return verts;
  }

  function clipVoronoiCell(outerVerts, seeds, idx) {
    var s = seeds[idx];
    var poly = outerVerts.slice();
    for (var j = 0; j < seeds.length; j += 1) {
      if (j === idx) continue;
      var o = seeds[j];
      var mx = (s[0] + o[0]) * 0.5;
      var my = (s[1] + o[1]) * 0.5;
      var nx = o[0] - s[0];
      var ny = o[1] - s[1];
      poly = clipPolyHalfPlane(poly, mx, my, nx, ny, j);
      if (poly.length < 3) break;
    }
    var pts = [];
    var tags = [];
    for (var k = 0; k < poly.length; k += 1) {
      pts.push(poly[k].p);
      tags.push(poly[k].nTag);
    }
    return { pts: pts, tags: tags };
  }

  // Bind 3-4 well-spread anchors on a face to nearby clay particles (each anchor -> 3 particles)
  function bindFaceAnchors(face, worldPts, clay) {
    var ClayMod = window.DecompApp.Clay;
    var anchorPts = [[face.cx, face.cy]];
    // Add up to 3 vertices spread around the polygon
    var n = worldPts.length;
    var step = Math.max(1, Math.floor(n / 3));
    for (var i = 0; i < n && anchorPts.length < 4; i += step) {
      var vx = worldPts[i][0];
      var vy = worldPts[i][1];
      // Pull slightly inside so anchors sit well over clay
      var ax = face.cx + (vx - face.cx) * 0.72;
      var ay = face.cy + (vy - face.cy) * 0.72;
      anchorPts.push([ax, ay]);
    }

    var anchors = [];
    var nearIds = [];
    var ps = clay.particles;
    for (var a = 0; a < anchorPts.length; a += 1) {
      var ap = anchorPts[a];
      ClayMod.queryNearbyParticles(clay, ap[0], ap[1], clay.a * 2.4, nearIds);
      if (nearIds.length === 0) {
        // Fallback: global nearest 3 particles
        for (var fallback = 0; fallback < ps.length; fallback += 1) {
          nearIds.push(fallback);
        }
      }
      nearIds.sort(function (ia, ib) {
        var da = (ps[ia].x - ap[0]) * (ps[ia].x - ap[0]) + (ps[ia].y - ap[1]) * (ps[ia].y - ap[1]);
        var db = (ps[ib].x - ap[0]) * (ps[ib].x - ap[0]) + (ps[ib].y - ap[1]) * (ps[ib].y - ap[1]);
        return da - db;
      });
      var picks = nearIds.slice(0, 3);
      var weights = [];
      var wSum = 0;
      for (var k = 0; k < picks.length; k += 1) {
        var pk = ps[picks[k]];
        var dk = Math.hypot(pk.x - ap[0], pk.y - ap[1]);
        var wk = 1 / Math.max(0.015, dk + 0.02);
        weights.push(wk);
        wSum += wk;
      }
      for (var w = 0; w < weights.length; w += 1) {
        weights[w] /= wSum;
      }
      var initWx = 0;
      var initWy = 0;
      for (var iw = 0; iw < picks.length; iw += 1) {
        var pw = ps[picks[iw]];
        initWx += pw.x * weights[iw];
        initWy += pw.y * weights[iw];
      }
      var initH = ClayMod.queryHeightDirect(clay, initWx, initWy);
      anchors.push({
        // Store actual weighted-particle rest offset so zero-touch rest state has EXACTLY 0° twist & 0 separation!
        ox: initWx - face.cx,
        oy: initWy - face.cy,
        ids: picks,
        weights: weights,
        initH: initH,
        wx: initWx,
        wy: initWy,
        wh: initH
      });
    }
    return anchors;
  }

  function createWax(cfg, clay, rng) {
    // Wax shell leaves a delicate rim of peach clay visible (~0.945R vs clay 0.97R)
    var shellR = 0.945;
    var outerVerts = buildOuterPolygon(shellR, 40, 0.0);
    var seeds = generateSeeds(cfg.waxSeedCount, shellR, rng);

    var faces = [];
    var cellTags = [];
    var cellPolys = [];

    for (var i = 0; i < seeds.length; i += 1) {
      var cell = clipVoronoiCell(outerVerts, seeds, i);
      if (cell.pts.length < 3) continue;
      var info = polyAreaAndCentroid(cell.pts);
      if (info.area < 0.002) continue;

      var localPts = [];
      for (var v = 0; v < cell.pts.length; v += 1) {
        localPts.push([cell.pts[v][0] - info.cx, cell.pts[v][1] - info.cy]);
      }

      // Smooth spatial wax thickness variation (0.016 - 0.028R)
      var thickWave = 0.5 + 0.5 * Math.sin(info.cx * 2.1 + 0.6) * Math.cos(info.cy * 1.9 - 0.4);
      var thick = clamp(
        cfg.waxMinThick + (cfg.waxMaxThick - cfg.waxMinThick) * (0.25 + 0.60 * thickWave + 0.15 * rng()),
        cfg.waxMinThick,
        cfg.waxMaxThick
      );
      var mass = info.area * thick;
      var metrics = polyMinWidthAndAxes(localPts);
      var initH = window.DecompApp.Clay.queryHeightDirect(clay, info.cx, info.cy);

      var face = {
        id: faces.length,
        originPrimaryId: faces.length,
        parentId: -1,
        generation: 0,
        mode: 'attached', // 'attached' | 'adhered' | 'loose'
        retired: false,
        sleeping: false,
        onTable: false,
        // Geometry
        localPts: localPts,
        worldPts: cell.pts.map(function (pt) { return [pt[0], pt[1]]; }),
        edgeTags: cell.tags.slice(), // neighbor face index (raw seed idx during build) or -1
        edgeIds: new Array(cell.pts.length),
        edgeJitter: new Array(cell.pts.length), // shared subtle polyline offsets
        area: info.area,
        thickness: thick,
        mass: mass,
        initialMass: mass,
        minWidth: metrics.minW,
        maxWidth: metrics.maxW,
        majorX: metrics.majorX,
        majorY: metrics.majorY,
        // Pose
        cx: info.cx,
        cy: info.cy,
        tx: info.cx,
        ty: info.cy,
        angle: 0,
        tiltX: 0,
        tiltY: 0,
        loadTiltX: 0,
        loadTiltY: 0,
        clayH: initH,
        initClayH: initH,
        z: initH,
        vz: 0,
        vx: 0,
        vy: 0,
        vAngle: 0,
        deflect: 0,
        deflectVel: 0,
        // Intact/hinge/peel state
        anchors: null,
        intactEdgeCount: 0,
        freeEdgeCount: 0,
        hingeEdgeIdx: -1,
        hingeEdgeId: -1,
        lift: 0,
        minLift: 0,
        hingeAngle: 0,
        adhesion: 1.0, // 1 = stuck to clay, 0 = peeled free
        // Per-step loading
        directLoad: 0,
        totalLoad: 0,
        loadX: 0,
        loadY: 0,
        // Loose/adhered fracture fatigue
        damage: 0,
        cyclePeak: 0,
        cycleArmed: true,
        isFreshCut: false,
        cutEdgeFlags: new Array(cell.pts.length),
        // Stress highlight
        stressGlow: 0,
        seed: rng(),
        shadeSeed: (rng() - 0.5) * 0.04
      };
      for (var cf = 0; cf < face.cutEdgeFlags.length; cf += 1) {
        face.cutEdgeFlags[cf] = 0;
        face.edgeIds[cf] = -1;
        face.edgeJitter[cf] = null;
      }
      face.anchors = bindFaceAnchors(face, cell.pts, clay);
      cellTags.push({ seedIdx: i, faceId: face.id });
      cellPolys.push(cell);
      faces.push(face);
    }

    // Map seed index -> face ID
    var seedToFace = {};
    for (var m = 0; m < cellTags.length; m += 1) {
      seedToFace[cellTags[m].seedIdx] = cellTags[m].faceId;
    }

    // Build shared internal edges (deduplicated)
    var edges = [];
    var edgeMap = {};
    var initialInternalEdgeLen = 0;

    for (var fi = 0; fi < faces.length; fi += 1) {
      var fA = faces[fi];
      var nVerts = fA.localPts.length;
      for (var ei = 0; ei < nVerts; ei += 1) {
        var nSeed = fA.edgeTags[ei];
        if (nSeed < 0 || seedToFace[nSeed] === undefined) {
          fA.edgeIds[ei] = -1;
          fA.freeEdgeCount += 1;
          continue;
        }
        var fj = seedToFace[nSeed];
        if (fj === fi) {
          fA.edgeIds[ei] = -1;
          fA.freeEdgeCount += 1;
          continue;
        }
        var key = fi < fj ? (fi + ':' + fj) : (fj + ':' + fi);
        if (edgeMap[key] !== undefined) {
          var existingId = edgeMap[key];
          fA.edgeIds[ei] = existingId;
          fA.intactEdgeCount += 1;
          // Copy reversed shared jitter offsets onto face B edge
          var existing = edges[existingId];
          existing.fB = fi;
          existing.localEdgeB = ei;
          if (existing.jitter && existing.jitter.length > 0) {
            var revJ = [];
            for (var jr = existing.jitter.length - 1; jr >= 0; jr -= 1) {
              revJ.push([1 - existing.jitter[jr][0], -existing.jitter[jr][1]]);
            }
            fA.edgeJitter[ei] = revJ;
          }
          continue;
        }

        var p0 = fA.worldPts[ei];
        var p1 = fA.worldPts[(ei + 1) % nVerts];
        var len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        if (len < 0.008) {
          fA.edgeIds[ei] = -1;
          fA.freeEdgeCount += 1;
          continue;
        }

        // Subtle organic polyline jitter shared by both sides (invisible when intact!)
        var jitter = [];
        if (len > 0.07) {
          jitter.push([0.33 + (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.008]);
          jitter.push([0.67 + (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.008]);
        } else if (len > 0.03) {
          jitter.push([0.5 + (rng() - 0.5) * 0.1, (rng() - 0.5) * 0.006]);
        }

        var fB = faces[fj];
        var avgThick = 0.5 * (fA.thickness + fB.thickness);
        var thickNorm = avgThick / ((cfg.waxMinThick + cfg.waxMaxThick) * 0.5);
        // Toughness scales with thickness plus ±12% seed jitter
        var toughness = thickNorm * (0.88 + rng() * 0.24);
        var edgeId = edges.length;
        edgeMap[key] = edgeId;

        var mx = (p0[0] + p1[0]) * 0.5;
        var my = (p0[1] + p1[1]) * 0.5;
        var nx = -(p1[1] - p0[1]) / len;
        var ny = (p1[0] - p0[0]) / len;
        // Point normal from A -> B
        var toBx = fB.cx - fA.cx;
        var toBy = fB.cy - fA.cy;
        if (nx * toBx + ny * toBy < 0) {
          nx = -nx;
          ny = -ny;
        }

        edges.push({
          id: edgeId,
          fA: fi,
          fB: fj,
          localEdgeA: ei,
          localEdgeB: -1,
          len: len,
          midX: mx,
          midY: my,
          nx: nx,
          ny: ny,
          // Initial relative vector between face centroids for rigid-invariant check
          initDistAB: Math.hypot(toBx, toBy),
          toughness: toughness,
          damage: 0,
          cyclePeak: 0,
          cycleArmed: true,
          loadRatio: 0,
          broken: false,
          breakOrder: -1,
          tipBoosted: false,
          jitter: jitter
        });
        fA.edgeIds[ei] = edgeId;
        fA.edgeJitter[ei] = jitter;
        fA.intactEdgeCount += 1;
        initialInternalEdgeLen += len;
      }
    }

    // Remove any one-sided dangling edge references (shouldn't happen, safety)
    var validEdges = edges;
    for (var vi = 0; vi < validEdges.length; vi += 1) {
      if (validEdges[vi].fB === -1 || validEdges[vi].localEdgeB === -1) {
        validEdges[vi].broken = true;
      }
    }

    // Precompute neighbor adjacency list per face for fast load sharing
    var adjFaces = new Array(faces.length);
    for (var ai = 0; ai < faces.length; ai += 1) {
      adjFaces[ai] = [];
    }
    for (var ei2 = 0; ei2 < validEdges.length; ei2 += 1) {
      var ed = validEdges[ei2];
      if (!ed.broken) {
        adjFaces[ed.fA].push({ faceId: ed.fB, edgeId: ed.id });
        adjFaces[ed.fB].push({ faceId: ed.fA, edgeId: ed.id });
      }
    }

    var initialWaxMass = 0;
    for (var mi = 0; mi < faces.length; mi += 1) {
      initialWaxMass += faces[mi].mass;
    }

    // Build table dust grid
    var tdCell = cfg.tableDustCellSize;
    var tdMinX = -(cfg.tableBoundX + 0.2);
    var tdMinY = -(cfg.tableBoundY + 0.2);
    var tdMaxX = cfg.tableBoundX + 0.2;
    var tdMaxY = cfg.tableBoundY + 0.2;
    var tdW = Math.ceil((tdMaxX - tdMinX) / tdCell);
    var tdH = Math.ceil((tdMaxY - tdMinY) / tdCell);

    var wax = {
      faces: faces,
      edges: validEdges,
      adjFaces: adjFaces,
      primaryCount: faces.length,
      initialWaxMass: initialWaxMass,
      initialInternalEdgeLen: initialInternalEdgeLen,
      nextFaceId: faces.length,
      brokenEdgeCount: 0,
      brokenEdgeLen: 0,
      detachedCount: 0,
      subdivideCount: 0,
      crumbleCount: 0,
      // Table dust grid (strictly conserved)
      tdCell: tdCell,
      tdMinX: tdMinX,
      tdMinY: tdMinY,
      tdW: tdW,
      tdH: tdH,
      tdMass: new Float32Array(tdW * tdH),
      tableDustTotal: 0,
      // Caches
      intactEdgeLookup: {},
      hasAnyMotion: false
    };

    // Track initial primary face intact edge lengths for progress inspection
    for (var pf = 0; pf < faces.length; pf += 1) {
      var sumL = 0;
      for (var pe = 0; pe < faces[pf].edgeIds.length; pe += 1) {
        var eId = faces[pf].edgeIds[pe];
        if (eId >= 0) sumL += validEdges[eId].len;
      }
      faces[pf].initialPerimeterInternal = sumL;
    }

    return wax;
  }

  function addTableDust(wax, x, y, mass) {
    if (mass <= 0) return;
    var gx = clamp(Math.floor((x - wax.tdMinX) / wax.tdCell), 0, wax.tdW - 1);
    var gy = clamp(Math.floor((y - wax.tdMinY) / wax.tdCell), 0, wax.tdH - 1);
    wax.tdMass[gy * wax.tdW + gx] += mass;
    wax.tableDustTotal += mass;
  }

  function depositDustAt(wax, clay, x, y, mass, preferClay) {
    if (mass <= 0) return;
    var ClayMod = window.DecompApp.Clay;
    if (preferClay || ClayMod.isPointInClay(clay, x, y, 0.04)) {
      var nearIds = [];
      ClayMod.queryNearbyParticles(clay, x, y, clay.a * 2.5, nearIds);
      if (nearIds.length > 0) {
        var ps = clay.particles;
        var bestId = nearIds[0];
        var bestD = Infinity;
        for (var i = 0; i < nearIds.length; i += 1) {
          var p = ps[nearIds[i]];
          var d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
          if (d < bestD) {
            bestD = d;
            bestId = nearIds[i];
          }
        }
        ps[bestId].waxSurface += mass;
        clay.hfDirty = true;
        return;
      }
    }
    addTableDust(wax, x, y, mass);
  }

  // Update world vertices of a face from its pose (tx, ty, angle)
  function updateFaceWorldPts(face) {
    var cosA = Math.cos(face.angle);
    var sinA = Math.sin(face.angle);
    var lp = face.localPts;
    var wp = face.worldPts;
    for (var i = 0; i < lp.length; i += 1) {
      var lx = lp[i][0];
      var ly = lp[i][1];
      wp[i][0] = face.tx + lx * cosA - ly * sinA;
      wp[i][1] = face.ty + lx * sinA + ly * cosA;
    }
    face.cx = face.tx;
    face.cy = face.ty;
  }

  // Fit rigid 2D pose (translation + rotation) + plane tilt from clay anchors
  function fitFaceToAnchors(face, clay) {
    var anchors = face.anchors;
    if (!anchors || anchors.length === 0) return;
    var ClayMod = window.DecompApp.Clay;
    var ps = clay.particles;
    var n = anchors.length;

    var sumWx = 0;
    var sumWy = 0;
    var sumWh = 0;
    var sumOx = 0;
    var sumOy = 0;

    for (var i = 0; i < n; i += 1) {
      var an = anchors[i];
      var ax = 0;
      var ay = 0;
      for (var k = 0; k < an.ids.length; k += 1) {
        var p = ps[an.ids[k]];
        var w = an.weights[k];
        ax += p.x * w;
        ay += p.y * w;
      }
      var ah = ClayMod.queryHeightDirect(clay, ax, ay);
      an.wx = ax;
      an.wy = ay;
      an.wh = ah;
      sumWx += ax;
      sumWy += ay;
      sumWh += ah;
      sumOx += an.ox;
      sumOy += an.oy;
    }

    var meanWx = sumWx / n;
    var meanWy = sumWy / n;
    var meanWh = sumWh / n;
    var meanOx = sumOx / n;
    var meanOy = sumOy / n;

    // 2D Procrustes rotation angle (rigid best-fit)
    var num = 0;
    var den = 0;
    for (var j = 0; j < n; j += 1) {
      var aj = anchors[j];
      var ox = aj.ox - meanOx;
      var oy = aj.oy - meanOy;
      var rx = aj.wx - meanWx;
      var ry = aj.wy - meanWy;
      num += ox * ry - oy * rx;
      den += ox * rx + oy * ry;
    }
    var angle = (Math.abs(den) > 1e-6 || Math.abs(num) > 1e-6) ? Math.atan2(num, den) : face.angle;
    var cosA = Math.cos(angle);
    var sinA = Math.sin(angle);
    // Translate centroid consistently with anchor offsets
    var rotOx = meanOx * cosA - meanOy * sinA;
    var rotOy = meanOx * sinA + meanOy * cosA;
    face.tx = meanWx - rotOx;
    face.ty = meanWy - rotOy;
    face.angle = angle;

    // Regularized plane tilt fit from height delta relative to mean height
    var sxx = 0.002;
    var syy = 0.002;
    var sxy = 0;
    var sxh = 0;
    var syh = 0;
    for (var t = 0; t < n; t += 1) {
      var at = anchors[t];
      var dx = at.wx - meanWx;
      var dy = at.wy - meanWy;
      var dh = at.wh - meanWh;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
      sxh += dx * dh;
      syh += dy * dh;
    }
    var det = sxx * syy - sxy * sxy;
    if (det > 1e-8) {
      face.tiltX = clamp((syy * sxh - sxy * syh) / det, -0.85, 0.85);
      face.tiltY = clamp((sxx * syh - sxy * sxh) / det, -0.85, 0.85);
    }

    face.clayH = meanWh;
    face.z = meanWh + face.lift - face.deflect;
    updateFaceWorldPts(face);
  }

  // Returns how strongly a world point sits under intact/attached or flat adhered wax (0..1)
  function getWaxCoverageAt(wax, x, y) {
    var faces = wax.faces;
    for (var i = 0; i < faces.length; i += 1) {
      var f = faces[i];
      if (f.retired || f.mode === 'loose') continue;
      if (Math.abs(x - f.cx) > f.maxWidth || Math.abs(y - f.cy) > f.maxWidth) continue;
      if (pointInPoly(f.worldPts, x, y)) {
        if (f.mode === 'adhered') {
          return 0.34;
        }
        // Slightly reduced protection when surrounding edges are broken or lifted
        var intactRatio = f.edgeIds.length > 0 ? (f.intactEdgeCount / f.edgeIds.length) : 0;
        var liftLoss = clamp(1 - f.lift / 0.032, 0.2, 1);
        return clamp((0.35 + 0.65 * intactRatio) * liftLoss, 0, 1);
      }
    }
    return 0;
  }

  // Returns top-most hit wax face ID (preferring lifted/loose above attached)
  function hitTestWax(wax, x, y, expandPxR) {
    var faces = wax.faces;
    var bestLoose = -1;
    var bestLooseZ = -Infinity;
    var bestAttached = -1;
    var bestAttachedScore = Infinity;

    for (var i = 0; i < faces.length; i += 1) {
      var f = faces[i];
      if (f.retired) continue;
      var pad = (f.mode === 'loose' || f.mode === 'adhered' || f.lift > 0.008) ? expandPxR : 0;
      if (Math.abs(x - f.cx) > f.maxWidth + pad + 0.02 || Math.abs(y - f.cy) > f.maxWidth + pad + 0.02) {
        continue;
      }
      var d = distPointToPoly(f.worldPts, x, y);
      if (d > pad) continue;

      if (f.mode === 'loose' || f.mode === 'adhered' || f.lift > 0.008) {
        var zScore = f.z + (f.mode === 'loose' ? 0.2 : 0.1) + f.lift * 2;
        if (d === 0 && zScore > bestLooseZ) {
          bestLooseZ = zScore;
          bestLoose = f.id;
        } else if (bestLoose === -1 && zScore > bestLooseZ) {
          bestLooseZ = zScore;
          bestLoose = f.id;
        }
      } else {
        if (d < bestAttachedScore) {
          bestAttachedScore = d;
          bestAttached = f.id;
        }
      }
    }

    if (bestLoose !== -1) return bestLoose;
    return bestAttached;
  }

  // Check if point hits a liftable free edge / corner of an attached face
  function findLiftableCorner(wax, face, x, y, tolerance) {
    if (!face || face.retired || face.mode !== 'attached') return null;
    if (face.freeEdgeCount < 1 && face.intactEdgeCount > 1) return null;
    var wp = face.worldPts;
    var n = wp.length;
    var bestDist = Infinity;
    var bestEdge = -1;
    for (var i = 0; i < n; i += 1) {
      var eid = face.edgeIds[i];
      var isFree = eid < 0 || wax.edges[eid].broken;
      if (!isFree) continue;
      var a = wp[i];
      var b = wp[(i + 1) % n];
      var d = distToSegment(x, y, a[0], a[1], b[0], b[1]);
      if (d < bestDist) {
        bestDist = d;
        bestEdge = i;
      }
    }
    if (bestEdge === -1 || bestDist > tolerance) return null;

    // Pick hinge edge (intact edge furthest from the grabbed free edge)
    var hingeEdge = -1;
    var bestHingeDist = -1;
    var fmx = (wp[bestEdge][0] + wp[(bestEdge + 1) % n][0]) * 0.5;
    var fmy = (wp[bestEdge][1] + wp[(bestEdge + 1) % n][1]) * 0.5;
    for (var j = 0; j < n; j += 1) {
      var hid = face.edgeIds[j];
      if (hid >= 0 && !wax.edges[hid].broken) {
        var ha = wp[j];
        var hb = wp[(j + 1) % n];
        var hmx = (ha[0] + hb[0]) * 0.5;
        var hmy = (ha[1] + hb[1]) * 0.5;
        var hd = Math.hypot(hmx - fmx, hmy - fmy);
        if (hd > bestHingeDist) {
          bestHingeDist = hd;
          hingeEdge = j;
        }
      }
    }

    // Must have at least 2 broken edges or only 1 remaining hinge (or explicitly broken corner)
    if (face.freeEdgeCount < 2 && face.intactEdgeCount > 1) return null;

    // Outward peel direction away from hinge midpoint (or face centroid if no hinge)
    var refX = face.cx;
    var refY = face.cy;
    if (hingeEdge >= 0) {
      var pH0 = wp[hingeEdge];
      var pH1 = wp[(hingeEdge + 1) % n];
      refX = (pH0[0] + pH1[0]) * 0.5;
      refY = (pH0[1] + pH1[1]) * 0.5;
    }
    var outX = fmx - refX;
    var outY = fmy - refY;
    var outL = Math.hypot(outX, outY) || 1;
    return {
      faceId: face.id,
      freeEdgeIdx: bestEdge,
      hingeEdgeIdx: hingeEdge,
      hingeEdgeId: hingeEdge >= 0 ? face.edgeIds[hingeEdge] : -1,
      outX: outX / outL,
      outY: outY / outL
    };
  }

  function refreshFaceConnectivity(wax, faceId) {
    var f = wax.faces[faceId];
    if (!f || f.retired) return;
    var intact = 0;
    var free = 0;
    for (var i = 0; i < f.edgeIds.length; i += 1) {
      var eid = f.edgeIds[i];
      if (eid < 0 || wax.edges[eid].broken) {
        free += 1;
      } else {
        intact += 1;
      }
    }
    f.intactEdgeCount = intact;
    f.freeEdgeCount = free;
    if (f.mode === 'attached' && intact === 0) {
      // Surrounded by broken edges -> stays adhered flat on clay until pried or rubbed loose!
      f.mode = 'adhered';
      f.hingeEdgeIdx = -1;
      f.hingeEdgeId = -1;
    }
  }

  function breakEdge(wax, edgeId, emitEvent) {
    var e = wax.edges[edgeId];
    if (!e || e.broken) return false;
    e.broken = true;
    e.breakOrder = wax.brokenEdgeCount;
    wax.brokenEdgeCount += 1;
    wax.brokenEdgeLen += e.len;
    e.damage = 1.0;

    var fA = wax.faces[e.fA];
    var fB = wax.faces[e.fB];
    refreshFaceConnectivity(wax, e.fA);
    refreshFaceConnectivity(wax, e.fB);

    // Subtle crisp vertical step offset release when snapping apart
    if (fA && !fA.retired && fB && !fB.retired) {
      var diff = fA.deflect - fB.deflect;
      var kick = diff >= 0 ? 0.008 : -0.008;
      fA.deflect = clamp(fA.deflect + kick, 0, 0.09);
      fB.deflect = clamp(fB.deflect - kick * 0.5, 0, 0.09);
      fA.minLift = Math.max(fA.minLift, 0.002 + (fA.freeEdgeCount >= 2 ? 0.004 : 0));
      fB.minLift = Math.max(fB.minLift, 0.002 + (fB.freeEdgeCount >= 2 ? 0.004 : 0));
      fA.stressGlow = 0.85;
      fB.stressGlow = 0.85;
    }

    if (emitEvent) {
      var sizeClass = clamp((Math.max(fA.area, fB.area) - 0.015) / 0.04, 0, 1);
      emitEvent({
        type: 'crack',
        edgeId: e.id,
        x: e.midX,
        y: e.midY,
        len: e.len,
        energy: clamp(0.42 + e.len * 2.1, 0.35, 1.0),
        sizeClass: sizeClass
      });
    }
    return true;
  }

  function countActiveMovingLoose(wax) {
    var c = 0;
    for (var i = 0; i < wax.faces.length; i += 1) {
      var f = wax.faces[i];
      if (!f.retired && f.mode === 'loose' && !f.sleeping) c += 1;
    }
    return c;
  }

  function countLivePieces(wax) {
    var c = 0;
    for (var i = 0; i < wax.faces.length; i += 1) {
      if (!wax.faces[i].retired) c += 1;
    }
    return c;
  }

  function detachFace(wax, clay, faceId, vx, vy, emitEvent) {
    var f = wax.faces[faceId];
    if (!f || f.retired || f.mode === 'loose') return false;

    // Break any remaining hinge edges attached to this face
    for (var i = 0; i < f.edgeIds.length; i += 1) {
      var eid = f.edgeIds[i];
      if (eid >= 0 && !wax.edges[eid].broken) {
        breakEdge(wax, eid, emitEvent);
      }
    }

    f.mode = 'loose';
    f.adhesion = 0;
    f.sleeping = false;
    f.onTable = !window.DecompApp.Clay.isPointInClay(clay, f.tx, f.ty, 0.02);
    f.lift = Math.max(f.lift, 0.024);
    f.minLift = 0;
    f.hingeAngle = 0;
    f.hingeEdgeIdx = -1;
    f.hingeEdgeId = -1;
    f.vx = clamp(vx || 0, -1.6, 1.6);
    f.vy = clamp(vy || 0, -1.6, 1.6);
    f.vz = 0.35;
    f.vAngle = (f.seed - 0.5) * 1.6;
    f.cycleArmed = false;
    f.cyclePeak = 0;
    f.damage = 0;
    wax.detachedCount += 1;

    if (emitEvent) {
      emitEvent({
        type: 'detach',
        faceId: f.id,
        x: f.tx,
        y: f.ty
      });
    }
    return true;
  }

  // Peel / hinge interaction along free corner away from hinge
  function peelFaceStep(wax, clay, peelState, dx, dy, dt, emitEvent) {
    var f = wax.faces[peelState.faceId];
    if (!f || f.retired) return false;

    if (f.mode === 'loose') {
      f.sleeping = false;
      f.tx += dx;
      f.ty += dy;
      f.vx = dx / Math.max(dt, 0.008) * 0.35;
      f.vy = dy / Math.max(dt, 0.008) * 0.35;
      f.z = Math.max(f.z, f.clayH + 0.015);
      updateFaceWorldPts(f);
      return true;
    }

    if (f.mode === 'adhered') {
      // Adhered flat piece slides right off with drag!
      f.adhesion = Math.max(0, f.adhesion - Math.hypot(dx, dy) * 7.5 - dt * 1.8);
      f.lift = Math.min(0.055, f.lift + Math.hypot(dx, dy) * 0.45);
      f.tx += dx * 0.65;
      f.ty += dy * 0.65;
      updateFaceWorldPts(f);
      if (f.adhesion <= 0.12) {
        detachFace(wax, clay, f.id, dx * 4, dy * 4, emitEvent);
      }
      return true;
    }

    // Attached hinged face
    var proj = dx * peelState.outX + dy * peelState.outY;
    peelState.dragOut += Math.max(0, proj);
    f.hingeEdgeIdx = peelState.hingeEdgeIdx;
    f.hingeEdgeId = peelState.hingeEdgeId;

    var prevLift = f.lift;
    if (proj > 0) {
      f.lift = clamp(f.lift + proj * 0.72, 0, 0.062);
      f.hingeAngle = clamp(f.lift / Math.max(0.06, f.maxWidth * 0.65), 0, 0.92);
      // Debond from free end toward hinge root
      f.adhesion = Math.max(0, f.adhesion - proj * 10.5);
      f.minLift = Math.max(f.minLift, f.lift * 0.42);
    } else if (Math.hypot(dx, dy) > 0.002) {
      // Tangential rub wears adhesion lightly
      f.adhesion = Math.max(0, f.adhesion - Math.hypot(dx, dy) * 2.5);
    }

    if (prevLift < 0.015 && f.lift >= 0.015 && emitEvent) {
      emitEvent({ type: 'peel', faceId: f.id, x: f.tx, y: f.ty });
    }

    // Detach once pulled past peel threshold (~0.07R) & debonded
    if (peelState.dragOut >= 0.07 && f.adhesion <= 0.25) {
      detachFace(wax, clay, f.id, peelState.outX * 0.55, peelState.outY * 0.55, emitEvent);
      return true;
    }
    return false;
  }

  // Crumble part or all of a loose/adhered piece directly into conserved dust
  function crumblePiece(wax, clay, face, fraction, rng, emitEvent) {
    if (!face || face.retired) return false;
    var frac = clamp(fraction, 0, 1);
    var removeMass = face.mass * frac;
    if (face.mass - removeMass < 1e-6 || frac >= 0.92) {
      removeMass = face.mass;
      face.mass = 0;
      face.retired = true;
    } else {
      face.mass -= removeMass;
      var scale = Math.sqrt(Math.max(0.05, face.mass / Math.max(1e-9, face.mass + removeMass)));
      for (var i = 0; i < face.localPts.length; i += 1) {
        face.localPts[i][0] *= scale;
        face.localPts[i][1] *= scale;
      }
      face.area *= scale * scale;
      var metrics = polyMinWidthAndAxes(face.localPts);
      face.minWidth = metrics.minW;
      face.maxWidth = metrics.maxW;
      updateFaceWorldPts(face);
      face.damage = 0;
      face.cycleArmed = false;
      face.cyclePeak = 0;
    }

    // Scatter dust around the piece footprint (exact sum === removeMass!)
    var chunks = 4;
    var allocated = 0;
    for (var c = 0; c < chunks; c += 1) {
      var share = (c === chunks - 1) ? (removeMass - allocated) : (removeMass / chunks);
      allocated += share;
      var ang = rng() * Math.PI * 2;
      var rad = Math.min(0.08, face.maxWidth * 0.45) * rng();
      var dx = face.tx + Math.cos(ang) * rad;
      var dy = face.ty + Math.sin(ang) * rad;
      depositDustAt(wax, clay, dx, dy, share, !face.onTable);
    }

    wax.crumbleCount += 1;
    if (emitEvent) {
      emitEvent({ type: 'crumble', faceId: face.id, x: face.tx, y: face.ty, mass: removeMass });
    }
    return true;
  }

  // Bisect a loose or adhered convex polygon into 2 complementary sub-polygons (exact mass split!)
  function bisectPiece(wax, clay, cfg, face, cutPtX, cutPtY, dirX, dirY, rng, emitEvent) {
    if (!face || face.retired) return false;
    // Check generation, minimum width, and pool capacity
    if (face.generation >= cfg.maxSplitGen || face.minWidth < cfg.minShardWidthR || countLivePieces(wax) >= cfg.waxMaxPieces - 1) {
      return crumblePiece(wax, clay, face, face.generation >= cfg.maxSplitGen ? 0.58 : 0.45, rng, emitEvent);
    }

    // Cut line normal points along dir (if none, perpendicular to major axis)
    var nx = dirX;
    var ny = dirY;
    var dl = Math.hypot(nx, ny);
    if (dl < 0.05) {
      nx = face.majorX;
      ny = face.majorY;
    } else {
      nx /= dl;
      ny /= dl;
    }
    // Slight organic angle wobble
    var jitterAng = (rng() - 0.5) * 0.28;
    var jc = Math.cos(jitterAng);
    var js = Math.sin(jitterAng);
    var rnx = nx * jc - ny * js;
    var rny = nx * js + ny * jc;

    var ox = face.tx + clamp(cutPtX - face.tx, -face.maxWidth * 0.22, face.maxWidth * 0.22);
    var oy = face.ty + clamp(cutPtY - face.ty, -face.maxWidth * 0.22, face.maxWidth * 0.22);

    var polyA = clipLocalPoly(face.worldPts, ox, oy, rnx, rny);
    var polyB = clipLocalPoly(face.worldPts, ox, oy, -rnx, -rny);
    var infoA = polyAreaAndCentroid(polyA);
    var infoB = polyAreaAndCentroid(polyB);
    var totalA = infoA.area + infoB.area;
    var minRatio = totalA > 1e-8 ? Math.min(infoA.area, infoB.area) / totalA : 0;

    // If smaller side < 15%, shift cut line through centroid once
    if (minRatio < cfg.minChipAreaRatio) {
      polyA = clipLocalPoly(face.worldPts, face.tx, face.ty, rnx, rny);
      polyB = clipLocalPoly(face.worldPts, face.tx, face.ty, -rnx, -rny);
      infoA = polyAreaAndCentroid(polyA);
      infoB = polyAreaAndCentroid(polyB);
      totalA = infoA.area + infoB.area;
      minRatio = totalA > 1e-8 ? Math.min(infoA.area, infoB.area) / totalA : 0;
    }

    // Still < 15% -> chip off a corner directly into dust, keep remaining face
    if (minRatio < cfg.minChipAreaRatio || polyA.length < 3 || polyB.length < 3) {
      return crumblePiece(wax, clay, face, 0.22, rng, emitEvent);
    }

    // Exact mass split: last child receives exact remainder
    var massA = face.mass * (infoA.area / totalA);
    var massB = face.mass - massA;

    // Retire parent cleanly (never double-counted!)
    face.retired = true;
    face.mass = 0;

    function buildChild(poly, info, mass, sideSign) {
      var local = [];
      var cutFlags = [];
      var edgeIds = [];
      var edgeJitter = [];
      for (var i = 0; i < poly.length; i += 1) {
        var pa = poly[i];
        var pb = poly[(i + 1) % poly.length];
        local.push([pa[0] - info.cx, pa[1] - info.cy]);
        // Detect if edge lies on the cut plane
        var da = Math.abs((pa[0] - ox) * rnx + (pa[1] - oy) * rny);
        var db = Math.abs((pb[0] - ox) * rnx + (pb[1] - oy) * rny);
        var da2 = Math.abs((pa[0] - face.tx) * rnx + (pa[1] - face.ty) * rny);
        var db2 = Math.abs((pb[0] - face.tx) * rnx + (pb[1] - face.ty) * rny);
        cutFlags.push(((da < 0.004 && db < 0.004) || (da2 < 0.004 && db2 < 0.004)) ? 1 : 0);
        edgeIds.push(-1);
        edgeJitter.push(null);
      }
      var metrics = polyMinWidthAndAxes(local);
      var child = {
        id: wax.nextFaceId,
        originPrimaryId: face.originPrimaryId,
        parentId: face.id,
        generation: face.generation + 1,
        mode: face.mode === 'attached' ? 'loose' : face.mode,
        retired: false,
        sleeping: false,
        onTable: face.onTable,
        localPts: local,
        worldPts: poly.map(function (pt) { return [pt[0], pt[1]]; }),
        edgeTags: new Array(local.length),
        edgeIds: edgeIds,
        edgeJitter: edgeJitter,
        area: info.area,
        thickness: face.thickness,
        mass: mass,
        initialMass: mass,
        minWidth: metrics.minW,
        maxWidth: metrics.maxW,
        majorX: metrics.majorX,
        majorY: metrics.majorY,
        cx: info.cx + rnx * sideSign * 0.006,
        cy: info.cy + rny * sideSign * 0.006,
        tx: info.cx + rnx * sideSign * 0.006,
        ty: info.cy + rny * sideSign * 0.006,
        angle: 0,
        tiltX: face.tiltX,
        tiltY: face.tiltY,
        loadTiltX: 0,
        loadTiltY: 0,
        clayH: face.clayH,
        initClayH: face.clayH,
        z: face.z + 0.004,
        vz: 0.14,
        vx: rnx * sideSign * 0.14,
        vy: rny * sideSign * 0.14,
        vAngle: sideSign * (0.4 + rng() * 0.5),
        deflect: 0,
        deflectVel: 0,
        anchors: null,
        intactEdgeCount: 0,
        freeEdgeCount: local.length,
        hingeEdgeIdx: -1,
        hingeEdgeId: -1,
        lift: 0,
        minLift: 0,
        hingeAngle: 0,
        adhesion: face.mode === 'adhered' ? 0.55 : 0,
        directLoad: 0,
        totalLoad: 0,
        loadX: 0,
        loadY: 0,
        damage: 0,
        cyclePeak: 0,
        cycleArmed: false, // max 1 split per load cycle!
        isFreshCut: true,
        cutEdgeFlags: cutFlags,
        stressGlow: 0.65,
        seed: rng(),
        shadeSeed: face.shadeSeed + (rng() - 0.5) * 0.02
      };
      child.anchors = bindFaceAnchors(child, poly, clay);
      wax.nextFaceId += 1;
      return child;
    }

    var childA = buildChild(polyA, infoA, massA, -1);
    var childB = buildChild(polyB, infoB, massB, 1);
    wax.faces.push(childA);
    wax.faces.push(childB);
    wax.subdivideCount += 1;

    if (emitEvent) {
      emitEvent({
        type: 'subdivide',
        parentId: face.id,
        childIds: [childA.id, childB.id],
        x: ox,
        y: oy,
        sizeClass: clamp(face.area / 0.04, 0, 1)
      });
    }
    return true;
  }

  // Apply finger pressure/rubbing to wax faces & loose shards
  function applyFingerToWax(wax, clay, cfg, pressOpts, rng, emitEvent) {
    var fx = pressOpts.x;
    var fy = pressOpts.y;
    var fdx = pressOpts.dx || 0;
    var fdy = pressOpts.dy || 0;
    var moveDist = Math.hypot(fdx, fdy);
    var rf = pressOpts.fingerR;
    var load = pressOpts.load;
    var faces = wax.faces;
    var count = faces.length;

    // 1. Direct load accumulation on attached faces
    var directHits = [];
    for (var i = 0; i < count; i += 1) {
      var f = faces[i];
      if (f.retired) continue;
      var d = distPointToPoly(f.worldPts, fx, fy);
      if (d > rf * 1.15) continue;

      if (f.mode === 'attached') {
        var dc = Math.hypot(f.cx - fx, f.cy - fy);
        var q = Math.min(1, dc / (rf * 1.25));
        var w = (1 - q * q) * (1 - q * q);
        if (d === 0) w = Math.max(w, 0.72);
        var addL = load * w;
        if (addL > 0.02) {
          f.directLoad = Math.max(f.directLoad, addL);
          f.loadX = fx;
          f.loadY = fy;
          directHits.push(f.id);
        }
      } else {
        // Adhered or loose shard interaction: press/grind -> slide, bisect, or crumble!
        f.sleeping = false;
        var inPiece = d === 0;
        var shardLoad = load * (inPiece ? 1.0 : clamp(1 - d / (rf * 1.1), 0.1, 0.85));
        f.totalLoad = Math.max(f.totalLoad, shardLoad);
        f.directLoad = Math.max(f.directLoad, shardLoad);

        // Slide piece along drag (respecting tabletop high friction)
        if (moveDist > 0.001) {
          var slideFactor = f.mode === 'adhered' ? 0.42 : 0.72;
          f.tx += fdx * slideFactor;
          f.ty += fdy * slideFactor;
          f.vx = (fdx / Math.max(pressOpts.dt || 1 / 60, 0.008)) * 0.25;
          f.vy = (fdy / Math.max(pressOpts.dt || 1 / 60, 0.008)) * 0.25;
          f.onTable = !window.DecompApp.Clay.isPointInClay(clay, f.tx, f.ty, 0.02);
          updateFaceWorldPts(f);
        }

        // Compute bending stress ratio on piece (higher on uneven clay / pit rim / gen < 2)
        var uneven = Math.hypot(f.tiltX, f.tiltY) * 0.9 + (f.mode === 'adhered' ? 0.25 : 0.18);
        var rubBonus = moveDist > 0.002 ? Math.min(0.65, moveDist * 16) : 0;
        var effStress = shardLoad * (0.78 + uneven * 0.55) + rubBonus;

        if (effStress < 0.25) {
          f.cyclePeak = 0;
          f.cycleArmed = true;
        } else if (f.cycleArmed) {
          if (effStress > f.cyclePeak) {
            var delta = (effStress - Math.max(0.32, f.cyclePeak)) * 1.15;
            if (delta > 0) {
              f.damage += delta;
            }
            f.cyclePeak = effStress;
          }
          // Back-and-forth grinding on small/gen-2 shards steadily crumbles them
          if (moveDist > 0.004 && (f.generation >= cfg.maxSplitGen || f.minWidth < cfg.minShardWidthR)) {
            f.damage += moveDist * 7.5 * shardLoad;
          }
        }

        f.stressGlow = Math.max(f.stressGlow, clamp((effStress - 0.35) * 0.9, 0, 1));

        if (f.damage >= 1.0 && !f.retired) {
          bisectPiece(wax, clay, cfg, f, fx, fy, moveDist > 0.002 ? -fdy : 0, moveDist > 0.002 ? fdx : 0, rng, emitEvent);
        }
      }
    }

    // 2. Load sharing across intact 1-ring neighbors (~70% distributed weighted by edge len * stiffness)
    for (var h = 0; h < directHits.length; h += 1) {
      var fid = directHits[h];
      var src = faces[fid];
      if (!src || src.retired) continue;
      src.totalLoad = Math.max(src.totalLoad, src.directLoad);
      var adj = wax.adjFaces[fid];
      var shareSum = 0;
      for (var ai = 0; ai < adj.length; ai += 1) {
        var ae = wax.edges[adj[ai].edgeId];
        if (!ae || ae.broken) continue;
        shareSum += ae.len * Math.max(0.2, 1 - ae.damage * 0.65);
      }
      if (shareSum > 1e-6) {
        var shareBudget = src.directLoad * cfg.waxLoadShareRatio;
        for (var aj = 0; aj < adj.length; aj += 1) {
          var ae2 = wax.edges[adj[aj].edgeId];
          if (!ae2 || ae2.broken) continue;
          var nb = faces[adj[aj].faceId];
          if (!nb || nb.retired || nb.mode !== 'attached') continue;
          var weight = (ae2.len * Math.max(0.2, 1 - ae2.damage * 0.65)) / shareSum;
          nb.totalLoad = Math.max(nb.totalLoad, shareBudget * weight);
          nb.loadX = fx;
          nb.loadY = fy;
        }
      }
    }

    return directHits.length > 0;
  }

  function stepWax(wax, clay, cfg, dt, hasTouch, fingerX, fingerY, fingerR, emitEvent) {
    var faces = wax.faces;
    var edges = wax.edges;
    var movingLoose = 0;
    var anyMotion = false;
    var ClayMod = window.DecompApp.Clay;

    // 1. Update poses & elastic deflection before evaluating edge strains
    for (var i = 0; i < faces.length; i += 1) {
      var f = faces[i];
      if (f.retired) continue;

      if (f.mode === 'attached') {
        fitFaceToAnchors(f, clay);

        // Compliance rises sharply as intact neighbors break (left cracked side sinks much deeper!)
        var totalE = Math.max(1, f.edgeIds.length);
        var intactFrac = f.intactEdgeCount / totalE;
        var compliance = 0.015 + (1 - intactFrac) * 0.072;
        var targetDeflect = f.totalLoad * compliance;
        f.deflect += (targetDeflect - f.deflect) * Math.min(1, dt * 16);
        if (Math.abs(f.deflect) < 0.0002 && targetDeflect === 0) f.deflect = 0;

        // Finger-gradient bending tilt on loaded face
        if (f.directLoad > 0.02) {
          var dcx = f.loadX - f.cx;
          var dcy = f.loadY - f.cy;
          f.loadTiltX = clamp(dcx * f.directLoad * 1.1, -0.35, 0.35);
          f.loadTiltY = clamp(dcy * f.directLoad * 1.1, -0.35, 0.35);
        } else {
          f.loadTiltX *= Math.exp(-dt * 12);
          f.loadTiltY *= Math.exp(-dt * 12);
        }

        // Relax elastic lift toward permanent minLift when not actively peeled
        if (f.lift > f.minLift) {
          f.lift = Math.max(f.minLift, f.lift - dt * 0.075);
          f.hingeAngle = clamp(f.lift / Math.max(0.06, f.maxWidth * 0.65), 0, 0.92);
        }
        f.z = f.clayH + f.lift - f.deflect;
        if (f.deflect > 0.001 || f.lift > f.minLift + 0.001) anyMotion = true;
      } else if (f.mode === 'adhered') {
        if (!f.sleeping) {
          // Track nearest clay height gently, stay flat on clay surface
          var ch = ClayMod.queryHeightDirect(clay, f.tx, f.ty);
          f.clayH = ch;
          f.z = ch + f.lift;
          // Ride gently with clay if under clay
          if (f.anchors && f.anchors.length > 0 && f.directLoad < 0.05) {
            var oldTx = f.tx;
            var oldTy = f.ty;
            var savedAngle = f.angle;
            fitFaceToAnchors(f, clay);
            // Only carry partially so sliding friction works
            f.tx = oldTx + (f.tx - oldTx) * 0.35;
            f.ty = oldTy + (f.ty - oldTy) * 0.35;
            f.angle = savedAngle + (f.angle - savedAngle) * 0.25;
            updateFaceWorldPts(f);
          }
          if (ch < 0.025) {
            f.onTable = true;
            f.mode = 'loose';
            f.adhesion = 0;
            f.vz = -0.05;
          }
        }
      } else if (f.mode === 'loose') {
        if (!f.sleeping) {
          var clayBelow = ClayMod.queryHeightDirect(clay, f.tx, f.ty);
          f.clayH = clayBelow;
          var floorZ = clayBelow > 0.03 ? clayBelow : 0;

          // Gravity
          f.vz -= 4.2 * dt;
          f.z += f.vz * dt;
          f.tx += f.vx * dt;
          f.ty += f.vy * dt;
          f.angle += f.vAngle * dt;

          // Clamp to table bounds
          if (f.tx < -cfg.tableBoundX) { f.tx = -cfg.tableBoundX; f.vx *= -0.12; }
          else if (f.tx > cfg.tableBoundX) { f.tx = cfg.tableBoundX; f.vx *= -0.12; }
          if (f.ty < -cfg.tableBoundY) { f.ty = -cfg.tableBoundY; f.vy *= -0.12; }
          else if (f.ty > cfg.tableBoundY) { f.ty = cfg.tableBoundY; f.vy *= -0.12; }

          if (f.z <= floorZ) {
            f.z = floorZ;
            if (Math.abs(f.vz) > 0.12) {
              f.vz = -f.vz * 0.12; // low bounce
            } else {
              f.vz = 0;
            }
            // High friction -> short planar slide (<= 0.15R)
            f.vx *= 0.68;
            f.vy *= 0.68;
            f.vAngle *= 0.65;
            f.onTable = clayBelow <= 0.03;
          } else {
            f.vx *= 0.94;
            f.vy *= 0.94;
            f.vAngle *= 0.92;
          }

          f.lift = Math.max(0, f.z - floorZ);
          updateFaceWorldPts(f);

          var spd = Math.hypot(f.vx, f.vy) + Math.abs(f.vz) + Math.abs(f.vAngle) * 0.1;
          if (spd < 0.015 && f.z <= floorZ + 0.002) {
            f.vx = 0;
            f.vy = 0;
            f.vz = 0;
            f.vAngle = 0;
            f.sleeping = true;
          } else {
            movingLoose += 1;
            anyMotion = true;
          }
        } else if (f.onTable) {
          // Sweep-back check: if clay moves over a sleeping table piece, wake and re-adhere to clay!
          var sweptH = ClayMod.queryHeightDirect(clay, f.tx, f.ty);
          if (sweptH > 0.055) {
            f.onTable = false;
            f.mode = 'adhered';
            f.adhesion = 0.62;
            f.z = sweptH;
            f.clayH = sweptH;
            f.lift = 0;
            f.sleeping = false;
            f.anchors = bindFaceAnchors(f, f.worldPts, clay);
            anyMotion = true;
          }
        }
      }

      // Reset per-step load cycle arming for loose/adhered pieces when untouched
      if ((f.mode === 'loose' || f.mode === 'adhered') && f.directLoad < 0.01) {
        f.cyclePeak = 0;
        f.cycleArmed = true;
      }

      f.stressGlow = Math.max(0, f.stressGlow - dt * 1.6);
    }

    // Enforce max moving loose budget (put oldest slowest to sleep)
    if (movingLoose > cfg.waxMaxMovingLoose) {
      for (var sl = 0; sl < faces.length && movingLoose > cfg.waxMaxMovingLoose; sl += 1) {
        var sf = faces[sl];
        if (!sf.retired && sf.mode === 'loose' && !sf.sleeping) {
          sf.sleeping = true;
          sf.vx = 0;
          sf.vy = 0;
          sf.vz = 0;
          movingLoose -= 1;
        }
      }
    }

    // 2. Evaluate intact internal edges for fatigue & fracture (rigid motion already subtracted!)
    var newlyBrokenVertFaces = {};
    var superCritical = [];
    var openRefRatio = cfg.openRefRatio;
    var shearRefRatio = cfg.shearRefRatio;
    var bendRefRad = cfg.bendRefRad;

    for (var ei = 0; ei < edges.length; ei += 1) {
      var e = edges[ei];
      if (e.broken) continue;
      var fA = faces[e.fA];
      var fB = faces[e.fB];
      if (!fA || !fB || fA.retired || fB.retired || fA.mode !== 'attached' || fB.mode !== 'attached') continue;

      // Update midpoint in world coords from face A edge endpoints
      var ea0 = fA.worldPts[e.localEdgeA];
      var ea1 = fA.worldPts[(e.localEdgeA + 1) % fA.worldPts.length];
      var eb0 = fB.worldPts[(e.localEdgeB + 1) % fB.worldPts.length];
      var eb1 = fB.worldPts[e.localEdgeB];
      e.midX = (ea0[0] + ea1[0] + eb0[0] + eb1[0]) * 0.25;
      e.midY = (ea0[1] + ea1[1] + eb0[1] + eb1[1]) * 0.25;

      // Keep evaluation strictly local to active loaded zone so distant intact shell stays clean (no wide spiderwebbing!)
      var loadSum = fA.totalLoad + fB.totalLoad;
      var edgeDistF = hasTouch ? Math.hypot(e.midX - fingerX, e.midY - fingerY) : Infinity;
      var inActiveZone = hasTouch && edgeDistF <= fingerR * cfg.propagationRadiusFactor;
      if (!inActiveZone || loadSum < 0.06) {
        if (e.loadRatio > 0) {
          e.loadRatio = 0;
          e.cyclePeak = 0;
          e.cycleArmed = true;
        }
        continue;
      }

      // Opening & shear relative to shared edge endpoints (strictly zero under rigid translation/rotation!)
      var sep0x = eb0[0] - ea0[0];
      var sep0y = eb0[1] - ea0[1];
      var sep1x = eb1[0] - ea1[0];
      var sep1y = eb1[1] - ea1[1];
      var edx = ea1[0] - ea0[0];
      var edy = ea1[1] - ea0[1];
      var curLen = Math.hypot(edx, edy) || e.len;
      var tx = edx / curLen;
      var ty = edy / curLen;
      var nx = -ty;
      var ny = tx;
      if (nx * (fB.cx - fA.cx) + ny * (fB.cy - fA.cy) < 0) {
        nx = -nx;
        ny = -ny;
      }
      e.nx = nx;
      e.ny = ny;

      var avgSepX = (sep0x + sep1x) * 0.5;
      var avgSepY = (sep0y + sep1y) * 0.5;
      var opening = Math.max(0, avgSepX * nx + avgSepY * ny);
      var shear = Math.abs(avgSepX * tx + avgSepY * ty);

      // Bending: relative deflection step + relative tilt normal + localized finger bending differential
      // Tuned so first crack snaps cleanly at ~150-300ms while holding 150ms stays intact & firm
      var abDist = Math.max(0.06, Math.hypot(fB.cx - fA.cx, fB.cy - fA.cy));
      var dTiltX = (fA.tiltX + fA.loadTiltX) - (fB.tiltX + fB.loadTiltX);
      var dTiltY = (fA.tiltY + fA.loadTiltY) - (fB.tiltY + fB.loadTiltY);
      var slopeDiff = Math.abs((fA.deflect - fB.deflect) / (abDist * 0.65)) + Math.abs(dTiltX * nx + dTiltY * ny) * 0.22;
      if (edgeDistF < fingerR * 1.45) {
        var qf = edgeDistF / (fingerR * 1.45);
        var localBend = (1 - qf * qf) * Math.max(fA.directLoad, fB.directLoad) * 0.235;
        var loadDiff = Math.abs(fA.directLoad - fB.directLoad) * 0.30;
        var neighborWeak = (fA.freeEdgeCount + fB.freeEdgeCount) * 0.048;
        slopeDiff += (localBend + loadDiff) * (1 + neighborWeak);
      }

      // Floor effective edge length so tiny Voronoi corners don't blow up 1/len on step 1
      var effLen = Math.max(0.065, e.len);
      var openN = opening / (openRefRatio * effLen);
      var shearN = shear / (shearRefRatio * effLen);
      var bendN = slopeDiff / bendRefRad;

      var rawRatio = Math.sqrt(
        (0.35 * openN) * (0.35 * openN) +
        (0.15 * shearN) * (0.15 * shearN) +
        (0.50 * bendN) * (0.50 * bendN)
      ) / e.toughness;

      // Boost if touching an already-broken crack tip inside the loaded area
      var sharesCrack = (fA.freeEdgeCount > 0 || fB.freeEdgeCount > 0);
      // Only apply crack-tip boost if an internal edge is actually broken (not just the natural outer boundary!)
      var hasBrokenNeighbor = false;
      for (var nbA = 0; nbA < fA.edgeIds.length; nbA += 1) {
        var idA = fA.edgeIds[nbA];
        if (idA >= 0 && edges[idA].broken) { hasBrokenNeighbor = true; break; }
      }
      if (!hasBrokenNeighbor) {
        for (var nbB = 0; nbB < fB.edgeIds.length; nbB += 1) {
          var idB = fB.edgeIds[nbB];
          if (idB >= 0 && edges[idB].broken) { hasBrokenNeighbor = true; break; }
        }
      }
      var effRatio = (sharesCrack && hasBrokenNeighbor) ? (rawRatio / cfg.crackTipBoost) : rawRatio;
      e.loadRatio = effRatio;

      if (effRatio < 0.25) {
        e.cyclePeak = 0;
        e.cycleArmed = true;
      } else if (effRatio >= 0.45 && effRatio < 1.0) {
        if (effRatio > e.cyclePeak && e.cycleArmed) {
          // Matches Section 4.2: deltaDamage = 0.55 * (peak - 0.45) / 0.55 = peak - 0.45
          var deltaD = effRatio - Math.max(0.45, e.cyclePeak);
          if (deltaD > 0) {
            e.damage = Math.min(1.0, e.damage + deltaD);
          }
          e.cyclePeak = effRatio;
        }
      }

      if (effRatio >= 1.0 || e.damage >= 1.0) {
        superCritical.push({ edgeId: ei, ratio: effRatio, dist: edgeDistF });
      }
    }

    // 3. Controlled fracture: break weakest super-critical edge(s), propagate max 2 along crack tip within 1.8 * fingerR
    if (superCritical.length > 0 && hasTouch) {
      superCritical.sort(function (a, b) { return b.ratio - a.ratio; });
      var maxPropDist = fingerR * cfg.propagationRadiusFactor;
      var brokenThisStep = 0;

      for (var sc = 0; sc < superCritical.length && brokenThisStep < cfg.maxPropagationPerStep; sc += 1) {
        var cand = superCritical[sc];
        if (cand.dist > maxPropDist) continue;
        var ce = edges[cand.edgeId];
        if (ce.broken) continue;

        if (brokenThisStep === 0 || newlyBrokenVertFaces[ce.fA] || newlyBrokenVertFaces[ce.fB]) {
          breakEdge(wax, ce.id, emitEvent);
          newlyBrokenVertFaces[ce.fA] = true;
          newlyBrokenVertFaces[ce.fB] = true;
          brokenThisStep += 1;
          anyMotion = true;
        }
      }
    }

    // 4. Sweep table dust cells covered by moving clay onto clay particle waxSurface (conserved!)
    var ps = clay.particles;
    var tdMass = wax.tdMass;
    var tdW = wax.tdW;
    var tdH = wax.tdH;
    if (wax.tableDustTotal > 1e-8) {
      var minGx = clamp(Math.floor((clay.minX - wax.tdMinX) / wax.tdCell), 0, tdW - 1);
      var maxGx = clamp(Math.floor((clay.maxX - wax.tdMinX) / wax.tdCell), 0, tdW - 1);
      var minGy = clamp(Math.floor((clay.minY - wax.tdMinY) / wax.tdCell), 0, tdH - 1);
      var maxGy = clamp(Math.floor((clay.maxY - wax.tdMinY) / wax.tdCell), 0, tdH - 1);
      for (var gy = minGy; gy <= maxGy; gy += 1) {
        var rowOff = gy * tdW;
        var wy = wax.tdMinY + (gy + 0.5) * wax.tdCell;
        for (var gx = minGx; gx <= maxGx; gx += 1) {
          var dm = tdMass[rowOff + gx];
          if (dm <= 1e-9) continue;
          var wx = wax.tdMinX + (gx + 0.5) * wax.tdCell;
          if (ClayMod.isPointInClay(clay, wx, wy, 0.01)) {
            // Find nearest clay particle
            var near = [];
            ClayMod.queryNearbyParticles(clay, wx, wy, clay.a * 1.8, near);
            if (near.length > 0) {
              var bestP = near[0];
              var bestD2 = Infinity;
              for (var ni = 0; ni < near.length; ni += 1) {
                var pp = ps[near[ni]];
                var dd = (pp.x - wx) * (pp.x - wx) + (pp.y - wy) * (pp.y - wy);
                if (dd < bestD2) { bestD2 = dd; bestP = near[ni]; }
              }
              ps[bestP].waxSurface += dm;
              wax.tableDustTotal -= dm;
              tdMass[rowOff + gx] = 0;
              clay.hfDirty = true;
            }
          }
        }
      }
      if (wax.tableDustTotal < 0) wax.tableDustTotal = 0;
    }

    // 5. Clear per-step loads
    for (var cl = 0; cl < faces.length; cl += 1) {
      faces[cl].directLoad = 0;
      faces[cl].totalLoad = 0;
    }

    wax.hasAnyMotion = anyMotion;
  }

  // Exact wax mass conservation ledger + fracture metrics
  function getWaxLedger(wax, clay) {
    var faces = wax.faces;
    var attachedMass = 0;
    var adheredMass = 0;
    var looseMass = 0;
    var livePieces = 0;
    var movingLoose = 0;
    var sleepingLoose = 0;
    var maxShardMass = 0;
    var maxGen = 0;

    for (var i = 0; i < faces.length; i += 1) {
      var f = faces[i];
      if (f.retired) continue;
      livePieces += 1;
      if (f.generation > maxGen) maxGen = f.generation;
      if (f.mode === 'attached') {
        attachedMass += f.mass;
      } else if (f.mode === 'adhered') {
        adheredMass += f.mass;
        if (f.mass > maxShardMass) maxShardMass = f.mass;
      } else if (f.mode === 'loose') {
        looseMass += f.mass;
        if (f.sleeping) sleepingLoose += 1;
        else movingLoose += 1;
        if (f.mass > maxShardMass) maxShardMass = f.mass;
      }
    }

    var dust = window.DecompApp.Clay.getDustStats(clay);
    var tableDust = wax.tableDustTotal;
    var totalAccounted = attachedMass + adheredMass + looseMass + tableDust + dust.surface + dust.embedded;
    var relErr = Math.abs(totalAccounted - wax.initialWaxMass) / Math.max(1e-9, wax.initialWaxMass);

    // Intact primary edge length fraction
    var intactLen = 0;
    var damagedEdgeCount = 0;
    var brokenCount = 0;
    var brokenRightNear = 0;
    var brokenLeftNear = 0;
    for (var ei = 0; ei < wax.edges.length; ei += 1) {
      var e = wax.edges[ei];
      if (e.broken) {
        brokenCount += 1;
        if (Math.hypot(e.midX - 0.45, e.midY - 0.12) <= 0.25) brokenRightNear += 1;
        if (Math.hypot(e.midX + 0.45, e.midY - 0.12) <= 0.25) brokenLeftNear += 1;
      } else {
        intactLen += e.len;
        if (e.damage >= 0.25) damagedEdgeCount += 1;
      }
    }

    // Exposed clay fraction (approx by detached/lifted primary mass share)
    var exposedArea = 0;
    var totalArea = 0;
    for (var ai = 0; ai < faces.length; ai += 1) {
      var af = faces[ai];
      if (af.generation === 0) {
        totalArea += af.area;
        if (af.retired || af.mode !== 'attached' || af.lift > 0.015) {
          exposedArea += af.area;
        }
      }
    }

    return {
      initialMass: wax.initialWaxMass,
      attachedMass: attachedMass,
      adheredMass: adheredMass,
      looseMass: looseMass,
      tableDustMass: tableDust,
      claySurfaceMass: dust.surface,
      clayEmbeddedMass: dust.embedded,
      totalAccounted: totalAccounted,
      massRelErr: relErr,
      livePieces: livePieces,
      movingLoose: movingLoose,
      sleepingLoose: sleepingLoose,
      brokenEdgeCount: brokenCount,
      damagedEdgeCount: damagedEdgeCount,
      totalEdgeCount: wax.edges.length,
      intactEdgeLenRatio: wax.initialInternalEdgeLen > 0 ? (intactLen / wax.initialInternalEdgeLen) : 1,
      brokenRightNear: brokenRightNear,
      brokenLeftNear: brokenLeftNear,
      detachedCount: wax.detachedCount,
      subdivideCount: wax.subdivideCount,
      crumbleCount: wax.crumbleCount,
      maxGen: maxGen,
      maxShardRatio: wax.initialWaxMass > 0 ? (maxShardMass / wax.initialWaxMass) : 0,
      exposedAreaRatio: totalArea > 0 ? (exposedArea / totalArea) : 0
    };
  }

  window.DecompApp.Wax = {
    create: createWax,
    getWaxCoverageAt: getWaxCoverageAt,
    hitTestWax: hitTestWax,
    findLiftableCorner: findLiftableCorner,
    applyFingerToWax: applyFingerToWax,
    peelFaceStep: peelFaceStep,
    detachFace: detachFace,
    bisectPiece: bisectPiece,
    crumblePiece: crumblePiece,
    step: stepWax,
    getWaxLedger: getWaxLedger,
    updateFaceWorldPts: updateFaceWorldPts,
    addTableDust: addTableDust
  };
})();
