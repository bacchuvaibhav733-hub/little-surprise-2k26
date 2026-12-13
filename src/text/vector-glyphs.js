/* Birthday Drone Show — Corrected Single-Stroke Latin Vector Glyphs (4x6 box)
 * Adapted from gemini/agy GLYPHS with verified symmetric D (4, 4.5) and Q tail (2.5, 4.5).
 * Explicitly avoids the Claude glyph defects (4, 3.5) and (2.5, 3.5).
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  var O_ = [[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]];
  var P_ = [[0, 6], [0, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]];

  var GLYPHS = Object.freeze({
    A: [[[0, 6], [2, 0], [4, 6]], [[0.7, 4], [3.3, 4]]],
    B: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]], [[3, 3], [4, 4], [4, 5], [3, 6], [0, 6]]],
    C: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5]]],
    D: [[[0, 0], [0, 6], [2.5, 6], [4, 4.5], [4, 1.5], [2.5, 0], [0, 0]]],
    E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]],
    F: [[[4, 0], [0, 0], [0, 6]], [[0, 3], [3, 3]]],
    G: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3.5], [2.5, 3.5]]],
    H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
    I: [[[1, 0], [3, 0]], [[2, 0], [2, 6]], [[1, 6], [3, 6]]],
    J: [[[4, 0], [4, 5], [3, 6], [1, 6], [0, 5]]],
    K: [[[0, 0], [0, 6]], [[4, 0], [0, 3.5]], [[1.3, 2.6], [4, 6]]],
    L: [[[0, 0], [0, 6], [4, 6]]],
    M: [[[0, 6], [0, 0], [2, 3], [4, 0], [4, 6]]],
    N: [[[0, 6], [0, 0], [4, 6], [4, 0]]],
    O: [O_],
    P: [P_],
    Q: [O_, [[2.5, 4.5], [4, 6]]],
    R: [P_, [[2, 3], [4, 6]]],
    S: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 2], [1, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]],
    T: [[[0, 0], [4, 0]], [[2, 0], [2, 6]]],
    U: [[[0, 0], [0, 5], [1, 6], [3, 6], [4, 5], [4, 0]]],
    V: [[[0, 0], [2, 6], [4, 0]]],
    W: [[[0, 0], [1, 6], [2, 3], [3, 6], [4, 0]]],
    X: [[[0, 0], [4, 6]], [[4, 0], [0, 6]]],
    Y: [[[0, 0], [2, 3], [4, 0]], [[2, 3], [2, 6]]],
    Z: [[[0, 0], [4, 0], [0, 6], [4, 6]]],
    '0': [O_],
    '1': [[[1, 1], [2, 0], [2, 6]], [[1, 6], [3, 6]]],
    '2': [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [0, 6], [4, 6]]],
    '3': [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [1.5, 3]], [[3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]],
    '4': [[[3, 6], [3, 0], [0, 4], [4, 4]]],
    '5': [[[4, 0], [0, 0], [0, 3], [3, 3], [4, 4], [4, 5], [3, 6], [0, 6]]],
    '6': [[[4, 0.5], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]]],
    '7': [[[0, 0], [4, 0], [1.5, 6]]],
    '8': [[[1, 3], [0, 2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3]]],
    '9': [[[4, 3], [1, 3], [0, 2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6]]],
    '-': [[[1, 3], [3, 3]]],
    '!': [[[2, 0], [2, 4.2]], [[2, 6], [2, 6]]],
    '.': [[[2, 6], [2, 6]]],
    '\u2665': [[[2, 6], [0, 3], [0, 1], [1, 0], [2, 1], [3, 0], [4, 1], [4, 3], [2, 6]]]
  });

  function isVectorSupported(text) {
    var upper = String(text || '').toUpperCase();
    for (var i = 0; i < upper.length; i++) {
      var ch = upper[i];
      if (ch === ' ') continue;
      if (!Object.prototype.hasOwnProperty.call(GLYPHS, ch)) return false;
    }
    return true;
  }

  function findUnsupportedChars(text) {
    var upper = String(text || '').toUpperCase();
    var missing = [];
    for (var i = 0; i < upper.length; i++) {
      var ch = upper[i];
      if (ch === ' ') continue;
      if (!Object.prototype.hasOwnProperty.call(GLYPHS, ch) && missing.indexOf(ch) === -1) {
        missing.push(ch);
      }
    }
    return missing;
  }

  /**
   * Samples Latin/digit/punct text into normalized points inside [0..1] x [0..1],
   * centered around (0.5, 0.5). Preserves spaces and reports unsupported characters.
   */
  function sampleVectorText(text, options) {
    var opts = options || {};
    var raw = String(text || '').toUpperCase();
    var stepUnits = typeof opts.stepUnits === 'number' ? opts.stepUnits : 0.45;
    var charW = 4;
    var charGap = 1.6;
    var boxH = 6;
    var maxW = typeof opts.maxWidthNorm === 'number' ? opts.maxWidthNorm : 0.86;
    var targetH = typeof opts.heightNorm === 'number' ? opts.heightNorm : 0.22;
    var color = opts.color || [255, 206, 152];
    var centerY = typeof opts.centerY === 'number' ? opts.centerY : 0.5;

    var trimmed = raw.trim();
    if (!trimmed) {
      return { points: [], warnings: ['Empty text provided.'], unsupported: [], mode: 'vector' };
    }

    var chars = Array.from(trimmed);
    var totalUnits = chars.length * charW + Math.max(0, chars.length - 1) * charGap;
    var unit = Math.min(targetH / boxH, maxW / Math.max(1, totalUnits));
    var totalW = totalUnits * unit;
    var startX = 0.5 - totalW * 0.5;
    var startY = centerY - (boxH * unit) * 0.5;

    var hash = NS.SpatialHash ? new NS.SpatialHash(Math.max(0.004, stepUnits * unit)) : null;
    var minDist = stepUnits * unit * 0.62;
    var points = [];
    var unsupported = [];

    function put(x, y) {
      if (hash && hash.hasNear(x, y, minDist)) return;
      if (hash) hash.add(x, y, points.length);
      points.push({
        x: x,
        y: y,
        r: color[0],
        g: color[1],
        b: color[2],
        alpha: 1,
        size: 1.0,
        role: 'text'
      });
    }

    for (var ci = 0; ci < chars.length; ci++) {
      var ch = chars[ci];
      if (ch === ' ') continue;
      var strokes = GLYPHS[ch];
      if (!strokes) {
        if (unsupported.indexOf(ch) === -1) unsupported.push(ch);
        continue;
      }
      var ox = startX + ci * (charW + charGap) * unit;
      for (var si = 0; si < strokes.length; si++) {
        var poly = strokes[si];
        if (poly.length === 1) {
          put(ox + poly[0][0] * unit, startY + poly[0][1] * unit);
          continue;
        }
        for (var p = 0; p < poly.length - 1; p++) {
          var x0 = poly[p][0], y0 = poly[p][1];
          var x1 = poly[p + 1][0], y1 = poly[p + 1][1];
          var len = Math.hypot(x1 - x0, y1 - y0);
          var steps = Math.max(1, Math.round(len / stepUnits));
          for (var k = 0; k <= steps; k++) {
            var t = k / steps;
            put(ox + (x0 + (x1 - x0) * t) * unit, startY + (y0 + (y1 - y0) * t) * unit);
          }
        }
      }
    }

    var warnings = [];
    if (unsupported.length > 0) {
      warnings.push('Unsupported vector characters skipped (spacing preserved): ' + unsupported.join(' '));
    }

    return {
      points: points,
      warnings: warnings,
      unsupported: unsupported,
      mode: 'vector'
    };
  }

  NS.VectorGlyphs = {
    GLYPHS: GLYPHS,
    isVectorSupported: isVectorSupported,
    findUnsupportedChars: findUnsupportedChars,
    sampleVectorText: sampleVectorText
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
