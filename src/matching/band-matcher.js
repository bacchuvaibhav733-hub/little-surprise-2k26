/* Birthday Drone Show — Deterministic Band/Sector Particle Matcher
 * NOTE: Band/sector sorting is a fast, deterministic heuristic.
 * It is NOT a globally optimal assignment algorithm (e.g., Hungarian algorithm).
 * SpatialHash is used strictly for local proximity / crossing inspection.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  /**
   * Generates a deterministic parking slot for surplus particles when a target
   * formation has fewer points than the fixed particle pool capacity.
   */
  function parkedSlot(index, capacity, seed) {
    var rng = NS.createRng ? NS.createRng((seed >>> 0) + index * 2654435761) : null;
    var u = capacity > 1 ? index / (capacity - 1) : 0.5;
    var jitter = rng ? (rng.next() - 0.5) * 0.02 : 0;
    return {
      x: 0.05 + u * 0.9,
      y: 0.94 + jitter,
      r: 120,
      g: 135,
      b: 185,
      alpha: 0,
      size: 0.65,
      parked: true,
      role: 'parked'
    };
  }

  /**
   * Pads or trims a formation target list deterministically to exact pool capacity.
   */
  function normalizeToCapacity(rawPoints, capacity, options) {
    var opts = options || {};
    var seed = typeof opts.seed === 'number' ? opts.seed : 42;
    var cap = Math.max(1, Math.floor(capacity));
    var src = Array.isArray(rawPoints) ? rawPoints : [];
    var activeCount = Math.min(src.length, cap);
    var surplusCount = Math.max(0, cap - src.length);
    var trimmedCount = Math.max(0, src.length - cap);

    var out = new Array(cap);
    if (trimmedCount > 0) {
      // Even deterministic stride downsampling keeps full silhouette coverage
      var step = src.length / cap;
      for (var i = 0; i < cap; i++) {
        var pt = src[Math.floor(i * step)];
        out[i] = {
          x: pt.x, y: pt.y,
          gx: pt.gx, gy: pt.gy, gz: pt.gz,
          r: pt.r, g: pt.g, b: pt.b,
          alpha: pt.alpha != null ? pt.alpha : 1,
          size: pt.size != null ? pt.size : 1,
          parked: false,
          role: pt.role || 'active'
        };
      }
    } else {
      for (var j = 0; j < src.length; j++) {
        var p = src[j];
        out[j] = {
          x: p.x, y: p.y,
          gx: p.gx, gy: p.gy, gz: p.gz,
          r: p.r, g: p.g, b: p.b,
          alpha: p.alpha != null ? p.alpha : 1,
          size: p.size != null ? p.size : 1,
          parked: false,
          role: p.role || 'active'
        };
      }
      for (var k = src.length; k < cap; k++) {
        out[k] = parkedSlot(k - src.length, Math.max(1, surplusCount), seed);
      }
    }

    return {
      slots: out,
      sourceCount: src.length,
      activeCount: activeCount,
      parkedCount: surplusCount,
      trimmedCount: trimmedCount
    };
  }

  /**
   * Deterministically matches source positions (indices 0..N-1) to target slots
   * (length N) by sorting both into horizontal y-bands and then sorting by x.
   * Returns targetOrder array where targetOrder[sourceIndex] = targetSlot.
   */
  function matchByBands(sourcePositions, targetSlots) {
    var n = Math.min(sourcePositions.length, targetSlots.length);
    var srcIdx = new Int32Array(n);
    var tgtIdx = new Int32Array(n);
    for (var i = 0; i < n; i++) {
      srcIdx[i] = i;
      tgtIdx[i] = i;
    }

    // Stable tie-breaker by index ensures repeatability across JS engines
    var srcArr = Array.from(srcIdx).sort(function (a, b) {
      var dy = sourcePositions[a].y - sourcePositions[b].y;
      if (Math.abs(dy) > 1e-6) return dy;
      var dx = sourcePositions[a].x - sourcePositions[b].x;
      if (Math.abs(dx) > 1e-6) return dx;
      return a - b;
    });
    var tgtArr = Array.from(tgtIdx).sort(function (a, b) {
      var dy = targetSlots[a].y - targetSlots[b].y;
      if (Math.abs(dy) > 1e-6) return dy;
      var dx = targetSlots[a].x - targetSlots[b].x;
      if (Math.abs(dx) > 1e-6) return dx;
      return a - b;
    });

    var bands = Math.max(1, Math.round(Math.sqrt(n) / 1.4));
    var assigned = new Array(n);

    for (var b = 0; b < bands; b++) {
      var s0 = Math.floor((b * n) / bands);
      var s1 = Math.floor(((b + 1) * n) / bands);
      var sBand = srcArr.slice(s0, s1).sort(function (a, c) {
        var dx = sourcePositions[a].x - sourcePositions[c].x;
        return Math.abs(dx) > 1e-6 ? dx : a - c;
      });
      var tBand = tgtArr.slice(s0, s1).sort(function (a, c) {
        var dx = targetSlots[a].x - targetSlots[c].x;
        return Math.abs(dx) > 1e-6 ? dx : a - c;
      });
      for (var k = 0; k < sBand.length; k++) {
        assigned[sBand[k]] = targetSlots[tBand[k]];
      }
    }

    return assigned;
  }

  function segmentsCross(ax, ay, bx, by, cx, cy, dx, dy) {
    function orient(px, py, qx, qy, rx, ry) {
      return (qx - px) * (ry - py) - (qy - py) * (rx - px);
    }
    var o1 = orient(ax, ay, bx, by, cx, cy);
    var o2 = orient(ax, ay, bx, by, dx, dy);
    var o3 = orient(cx, cy, dx, dy, ax, ay);
    var o4 = orient(cx, cy, dx, dy, bx, by);
    return (o1 * o2 < 0) && (o3 * o4 < 0);
  }

  /**
   * Local spatial-hash crossing & travel-distance diagnostic check.
   * Samples local midpoint buckets via SpatialHash (not global optimality).
   */
  function analyzeTransition(sourcePositions, assignedTargets) {
    var n = Math.min(sourcePositions.length, assignedTargets.length);
    var totalDist = 0;
    var maxDist = 0;
    var crossings = 0;
    var hash = NS.SpatialHash ? new NS.SpatialHash(0.08) : null;
    var queryBuf = [];

    for (var i = 0; i < n; i++) {
      var s = sourcePositions[i];
      var t = assignedTargets[i];
      var d = Math.hypot(t.x - s.x, t.y - s.y);
      totalDist += d;
      if (d > maxDist) maxDist = d;

      if (hash && !t.parked) {
        var mx = (s.x + t.x) * 0.5;
        var my = (s.y + t.y) * 0.5;
        queryBuf.length = 0;
        hash.queryRadius(mx, my, 0.06, queryBuf);
        var limit = Math.min(queryBuf.length, 6);
        for (var q = 0; q < limit; q++) {
          var j = queryBuf[q];
          if (j < 0 || j >= i) continue;
          var s2 = sourcePositions[j];
          var t2 = assignedTargets[j];
          if (segmentsCross(s.x, s.y, t.x, t.y, s2.x, s2.y, t2.x, t2.y)) {
            crossings++;
          }
        }
        hash.add(mx, my, i);
      }
    }

    return {
      count: n,
      meanDistance: n > 0 ? totalDist / n : 0,
      maxDistance: maxDist,
      localCrossingsSampled: crossings
    };
  }

  NS.BandMatcher = {
    parkedSlot: parkedSlot,
    normalizeToCapacity: normalizeToCapacity,
    matchByBands: matchByBands,
    analyzeTransition: analyzeTransition
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
