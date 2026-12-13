/* Birthday Drone Show — Pure Normalized Formation Generators
 * All formations output normalized coordinates in [0..1] x [0..1] (centered around 0.5, 0.5).
 * No DOM dependency except optional offscreen canvas when rasterizing Unicode/Telugu text.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});
  var GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

  function generateGlobe(count, options) {
    var opts = options || {};
    var n = Math.max(1, Math.floor(count || 1000));
    var radius = typeof opts.radius === 'number' ? opts.radius : 0.3;
    var points = new Array(n);

    for (var i = 0; i < n; i++) {
      var y = n > 1 ? 1 - (i / (n - 1)) * 2 : 0; // +1 top to -1 bottom
      var rSlice = Math.sqrt(Math.max(0, 1 - y * y));
      var theta = GOLDEN_ANGLE * i;
      var sx = Math.cos(theta) * rSlice;
      var sy = -y; // screen y down
      var sz = Math.sin(theta) * rSlice;

      // Color gradient from cool cyan poles to warm gold equator
      var eq = 1 - Math.abs(y);
      var r = Math.round(110 + 145 * eq);
      var g = Math.round(170 + 50 * eq);
      var b = Math.round(255 - 85 * eq);

      points[i] = {
        x: 0.5 + sx * radius,
        y: 0.5 + sy * radius,
        gx: sx,
        gy: sy,
        gz: sz,
        r: r,
        g: g,
        b: b,
        alpha: 0.35 + 0.65 * ((sz + 1) * 0.5),
        size: 1.0,
        role: 'globe'
      };
    }

    return {
      type: 'globe',
      points: points,
      warnings: []
    };
  }

  function generateHeart(count, options) {
    var opts = options || {};
    var n = Math.max(1, Math.floor(count || 800));
    var scale = typeof opts.scale === 'number' ? opts.scale : 0.0175;
    var cx = typeof opts.cx === 'number' ? opts.cx : 0.5;
    var cy = typeof opts.cy === 'number' ? opts.cy : 0.48;
    var points = new Array(n);

    for (var i = 0; i < n; i++) {
      // Layer 72% on outline, 28% softly inside for depth
      var isInner = i % 10 >= 7;
      var layer = isInner ? 0.55 + 0.32 * ((i % 7) / 6) : 1.0;
      var t = (i / n) * Math.PI * 2;
      var hx = 16 * Math.pow(Math.sin(t), 3);
      var hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));

      points[i] = {
        x: cx + hx * scale * layer,
        y: cy + hy * scale * layer,
        r: isInner ? 255 : 255,
        g: isInner ? 120 : 88,
        b: isInner ? 170 : 138,
        alpha: isInner ? 0.72 : 1.0,
        size: isInner ? 0.9 : 1.08,
        role: 'heart'
      };
    }

    return {
      type: 'heart',
      points: points,
      warnings: []
    };
  }

  function generateInfinity(count, options) {
    var opts = options || {};
    var n = Math.max(1, Math.floor(count || 800));
    var rx = typeof opts.rx === 'number' ? opts.rx : 0.32;
    var ry = typeof opts.ry === 'number' ? opts.ry : 0.16;
    var cx = typeof opts.cx === 'number' ? opts.cx : 0.5;
    var cy = typeof opts.cy === 'number' ? opts.cy : 0.5;
    var points = new Array(n);

    for (var i = 0; i < n; i++) {
      // Lemniscate of Bernoulli with subtle ribbon thickness
      var t = (i / n) * Math.PI * 2;
      var denom = 1 + Math.sin(t) * Math.sin(t);
      var lx = Math.cos(t) / denom;
      var ly = (Math.sin(t) * Math.cos(t)) / denom;
      var strand = ((i % 3) - 1) * 0.012;
      var hueMix = 0.5 + 0.5 * Math.sin(t);

      points[i] = {
        x: cx + lx * rx,
        y: cy + ly * ry * 2.0 + strand,
        r: Math.round(130 + 125 * hueMix),
        g: Math.round(195 - 25 * hueMix),
        b: Math.round(255 - 45 * hueMix),
        alpha: i % 3 === 1 ? 1.0 : 0.78,
        size: i % 3 === 1 ? 1.08 : 0.88,
        role: 'infinity'
      };
    }

    return {
      type: 'infinity',
      points: points,
      warnings: []
    };
  }

  function generateStar(count, options) {
    var opts = options || {};
    var n = Math.max(1, Math.floor(count || 600));
    var spikes = opts.spikes || 5;
    var outerR = typeof opts.outerR === 'number' ? opts.outerR : 0.32;
    var innerR = typeof opts.innerR === 'number' ? opts.innerR : 0.13;
    var cx = typeof opts.cx === 'number' ? opts.cx : 0.5;
    var cy = typeof opts.cy === 'number' ? opts.cy : 0.5;
    var vertices = [];

    for (var v = 0; v < spikes * 2; v++) {
      var ang = -Math.PI * 0.5 + (v / (spikes * 2)) * Math.PI * 2;
      var rad = v % 2 === 0 ? outerR : innerR;
      vertices.push([cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad]);
    }

    var points = new Array(n);
    var segs = vertices.length;
    for (var i = 0; i < n; i++) {
      var u = (i / n) * segs;
      var idx = Math.floor(u) % segs;
      var frac = u - Math.floor(u);
      var a = vertices[idx];
      var b = vertices[(idx + 1) % segs];
      points[i] = {
        x: a[0] + (b[0] - a[0]) * frac,
        y: a[1] + (b[1] - a[1]) * frac,
        r: 255,
        g: 224,
        b: 140,
        alpha: 1.0,
        size: 1.05,
        role: 'star'
      };
    }

    return {
      type: 'star',
      points: points,
      warnings: []
    };
  }

  function generateCircle(count, options) {
    var opts = options || {};
    var n = Math.max(1, Math.floor(count || 500));
    var radius = typeof opts.radius === 'number' ? opts.radius : 0.28;
    var cx = typeof opts.cx === 'number' ? opts.cx : 0.5;
    var cy = typeof opts.cy === 'number' ? opts.cy : 0.5;
    var points = new Array(n);

    for (var i = 0; i < n; i++) {
      var ang = (i / n) * Math.PI * 2;
      var ring = i % 2 === 0 ? 1.0 : 0.84;
      points[i] = {
        x: cx + Math.cos(ang) * radius * ring,
        y: cy + Math.sin(ang) * radius * ring,
        r: 170,
        g: 215,
        b: 255,
        alpha: ring === 1.0 ? 1.0 : 0.72,
        size: ring === 1.0 ? 1.0 : 0.85,
        role: 'circle'
      };
    }

    return {
      type: 'circle',
      points: points,
      warnings: []
    };
  }

  function generateLaunchGrid(count) {
    var n = Math.max(1, Math.floor(count || 1000));
    var rows = 10;
    var cols = Math.max(1, Math.ceil(n / rows));
    var points = new Array(n);

    for (var i = 0; i < n; i++) {
      var row = i % rows;
      var col = Math.floor(i / rows);
      var x = 0.06 + (cols > 1 ? col / (cols - 1) : 0.5) * 0.88;
      var y = 0.91 + row * 0.006;
      points[i] = {
        x: x,
        y: y,
        r: 195,
        g: 215,
        b: 255,
        alpha: 0.48,
        size: 0.75,
        role: 'launch'
      };
    }

    return {
      type: 'launch',
      points: points,
      warnings: []
    };
  }

  function generateText(text, options) {
    var opts = options || {};
    var str = text != null ? String(text) : '';
    var result = NS.UnicodeSampler
      ? NS.UnicodeSampler.sampleUnicodeText(str, opts)
      : (NS.VectorGlyphs ? NS.VectorGlyphs.sampleVectorText(str, opts) : { points: [], warnings: ['No text sampler loaded.'] });
    return {
      type: 'text',
      text: str,
      points: result.points || [],
      warnings: result.warnings || [],
      unsupported: result.unsupported || [],
      mode: result.mode || 'vector',
      fontWarning: Boolean(result.fontWarning)
    };
  }

  /**
   * Builds a traditional concentric blue Turkish/Indian Nazar evil-eye pendant
   * using pure geometric drone coordinates (no HTML emoji substitution).
   */
  function addEvilEyePendant(points, cx, cy, outerR) {
    function ring(r, count, rgb, alpha, size) {
      for (var i = 0; i < count; i++) {
        var a = (i / count) * Math.PI * 2;
        points.push({
          x: cx + Math.cos(a) * r,
          y: cy + Math.sin(a) * r,
          r: rgb[0], g: rgb[1], b: rgb[2],
          alpha: alpha, size: size, role: 'evil-eye'
        });
      }
    }
    // Deep navy outer border
    ring(outerR, 44, [10, 32, 130], 1.0, 1.15);
    // Rich royal blue outer-mid concentric ring (double pass for unmistakable weight)
    ring(outerR * 0.84, 38, [18, 108, 255], 1.0, 1.18);
    ring(outerR * 0.70, 34, [24, 128, 255], 0.98, 1.12);
    // Crisp pure white inner ring (double pass so it pops cleanly)
    ring(outerR * 0.55, 30, [255, 255, 255], 1.0, 1.10);
    ring(outerR * 0.44, 24, [242, 248, 255], 0.96, 1.00);
    // Bright sky-blue iris ring
    ring(outerR * 0.30, 18, [46, 162, 255], 1.0, 1.08);
    // Dark navy central pupil (tight cluster)
    ring(outerR * 0.14, 10, [4, 14, 62], 1.0, 1.15);
    points.push({ x: cx, y: cy, r: 4, g: 14, b: 62, alpha: 1.0, size: 1.25, role: 'evil-eye' });
    // Subtle silver/white pendant hanging loop centered above top edge
    var loopCy = cy - outerR * 1.18;
    var loopR = outerR * 0.22;
    for (var l = 0; l < 14; l++) {
      var la = (l / 14) * Math.PI * 2;
      points.push({
        x: cx + Math.cos(la) * loopR,
        y: loopCy + Math.sin(la) * loopR,
        r: 225, g: 240, b: 255,
        alpha: 0.92, size: 0.82, role: 'evil-eye'
      });
    }
  }

  /**
   * Builds a warm pink sparkling heart symbol (💖) from geometric drone coordinates.
   */
  function addSparklingHeart(points, cx, cy, scale) {
    var outlineCount = 72;
    for (var i = 0; i < outlineCount; i++) {
      var t = (i / outlineCount) * Math.PI * 2;
      var hx = 16 * Math.pow(Math.sin(t), 3);
      var hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      points.push({
        x: cx + hx * scale,
        y: cy + hy * scale,
        r: 255, g: 92, b: 158,
        alpha: 1.0, size: 1.12, role: 'heart'
      });
    }
    var innerCount = 40;
    for (var j = 0; j < innerCount; j++) {
      var tj = (j / innerCount) * Math.PI * 2;
      var ihx = 16 * Math.pow(Math.sin(tj), 3);
      var ihy = -(13 * Math.cos(tj) - 5 * Math.cos(2 * tj) - 2 * Math.cos(3 * tj) - Math.cos(4 * tj));
      points.push({
        x: cx + ihx * scale * 0.66,
        y: cy + ihy * scale * 0.66,
        r: 255, g: 148, b: 196,
        alpha: 0.84, size: 0.96, role: 'heart'
      });
    }
    // Delicate sparkle glint above upper-right lobe
    var sx = cx + scale * 14.5;
    var sy = cy - scale * 13.0;
    var cross = [[0, 0], [0.008, 0], [-0.008, 0], [0, 0.008], [0, -0.008]];
    for (var c = 0; c < cross.length; c++) {
      points.push({
        x: sx + cross[c][0], y: sy + cross[c][1],
        r: 255, g: 245, b: 225,
        alpha: c === 0 ? 1.0 : 0.78, size: c === 0 ? 1.15 : 0.72, role: 'sparkle'
      });
    }
  }

  /**
   * Builds a crisp white & soft sky-blue infinity ribbon symbol (♾️).
   */
  function addInfinitySymbol(points, cx, cy, rx, ry) {
    var count = 78;
    for (var i = 0; i < count; i++) {
      var t = (i / count) * Math.PI * 2;
      var denom = 1 + Math.sin(t) * Math.sin(t);
      var lx = Math.cos(t) / denom;
      var ly = (Math.sin(t) * Math.cos(t)) / denom;
      var mix = 0.5 + 0.5 * Math.sin(t);
      points.push({
        x: cx + lx * rx,
        y: cy + ly * ry * 2.0,
        r: Math.round(165 + 90 * mix),
        g: Math.round(218 + 37 * mix),
        b: 255,
        alpha: 1.0, size: 1.08, role: 'infinity'
      });
      if (i % 2 === 0) {
        points.push({
          x: cx + lx * rx * 0.92,
          y: cy + ly * ry * 1.82,
          r: 240, g: 248, b: 255,
          alpha: 0.76, size: 0.86, role: 'infinity'
        });
      }
    }
  }

  /**
   * Unified symmetrical final drone formation:
   *   💖  ♾️  🧿  MY LOVE  🧿  ♾️  💖
   * Every symbol is built from pure geometric drone coordinates so it remains
   * unmistakable at both 5,000 and 8,000 drones on desktop & mobile viewports.
   */
  function generateFinale(options) {
    var cy = (options && typeof options.centerY === 'number') ? options.centerY : 0.49;
    var points = [];

    // 1) Center bold uppercase "MY LOVE" strictly between the two nazar pendants
    var textOpts = {
      heightNorm: 0.125,
      maxWidthNorm: 0.31,
      stepUnits: 0.24,
      color: [255, 248, 236],
      centerY: cy
    };
    var textRes = NS.VectorGlyphs
      ? NS.VectorGlyphs.sampleVectorText('MY LOVE', textOpts)
      : generateText('MY LOVE', textOpts);
    var baseTextPts = textRes.points || [];
    for (var i = 0; i < baseTextPts.length; i++) {
      var tp = baseTextPts[i];
      points.push({
        x: tp.x, y: tp.y,
        r: 255, g: 248, b: 236,
        alpha: 1.0, size: 1.12, role: 'text'
      });
      // Subtle bold horizontal twin stroke for unmistakable legibility
      points.push({
        x: tp.x + 0.0022, y: tp.y,
        r: 255, g: 238, b: 212,
        alpha: 0.78, size: 0.90, role: 'text'
      });
    }

    // 2) Symmetrical flanking geometric symbols (exact order: 💖 ♾️ 🧿 MY LOVE 🧿 ♾️ 💖)
    addEvilEyePendant(points, 0.270, cy, 0.044);
    addEvilEyePendant(points, 0.730, cy, 0.044);

    addInfinitySymbol(points, 0.162, cy, 0.043, 0.030);
    addInfinitySymbol(points, 0.838, cy, 0.043, 0.030);

    addSparklingHeart(points, 0.062, cy, 0.00285);
    addSparklingHeart(points, 0.938, cy, 0.00285);

    // 3) Subtle symmetrical twinkling starlight arc framing above & below (never overlaps text)
    var arcCount = 48;
    for (var s = 0; s < arcCount; s++) {
      var u = s / (arcCount - 1);
      var ax = 0.05 + u * 0.90;
      var lift = Math.sin(u * Math.PI) * 0.045;
      var warm = s % 2 === 0;
      points.push({
        x: ax, y: cy - 0.115 - lift,
        r: warm ? 255 : 210, g: warm ? 228 : 234, b: warm ? 172 : 255,
        alpha: 0.42 + 0.34 * Math.sin(u * Math.PI), size: 0.78, role: 'sparkle'
      });
      points.push({
        x: ax, y: cy + 0.115 + lift,
        r: warm ? 255 : 210, g: warm ? 228 : 234, b: warm ? 172 : 255,
        alpha: 0.38 + 0.32 * Math.sin(u * Math.PI), size: 0.74, role: 'sparkle'
      });
    }

    return {
      type: 'finale',
      text: 'MY LOVE',
      displayText: '\uD83D\uDC96\u267E\uFE0F\uD83E\uDDFFMY LOVE\uD83E\uDDFF\u267E\uFE0F\uD83D\uDC96',
      points: points,
      warnings: textRes.warnings || []
    };
  }

  NS.Formations = {
    generateGlobe: generateGlobe,
    generateHeart: generateHeart,
    generateInfinity: generateInfinity,
    generateStar: generateStar,
    generateCircle: generateCircle,
    generateLaunchGrid: generateLaunchGrid,
    generateText: generateText,
    generateFinale: generateFinale
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
