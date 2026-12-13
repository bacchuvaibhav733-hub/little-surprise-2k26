/* Birthday Drone Show — Hybrid Unicode / Telugu Offscreen Canvas Text Sampler
 * - Uses corrected Latin vector glyphs for pure Latin/digit/punct text (including MY LOVE).
 * - Uses offscreen Canvas 2D raster-to-point sampling for Telugu and other Unicode scripts.
 * - Zero remote fonts; detects missing canvas/font fallback and emits explicit warnings.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  var DEFAULT_FONT_STACK =
    '"Nirmala UI", "Gautami", "Noto Sans Telugu", "Kohinoor Telugu", system-ui, -apple-system, "Segoe UI", sans-serif';

  function hasNonAsciiOrUnicode(text) {
    var s = String(text || '');
    for (var i = 0; i < s.length; i++) {
      if (s.charCodeAt(i) > 127 && s[i] !== '\u2665') return true;
    }
    return false;
  }

  /**
   * Samples Unicode/Telugu text using an offscreen Canvas 2D context.
   * Accepts an optional canvasFactory for headless Node testing.
   */
  function sampleUnicodeText(text, options) {
    var opts = options || {};
    var raw = String(text || '').trim();
    if (!raw) {
      return { points: [], warnings: ['Empty text provided.'], unsupported: [], mode: 'unicode', fontWarning: false };
    }

    // Prefer vector glyphs for pure supported Latin text
    if (!opts.forceRaster && NS.VectorGlyphs && NS.VectorGlyphs.isVectorSupported(raw)) {
      return NS.VectorGlyphs.sampleVectorText(raw, opts);
    }

    var makeCanvas = opts.canvasFactory || (typeof document !== 'undefined'
      ? function () { return document.createElement('canvas'); }
      : null);

    if (!makeCanvas) {
      var fallbackVec = NS.VectorGlyphs
        ? NS.VectorGlyphs.sampleVectorText(raw, opts)
        : { points: [], warnings: [], unsupported: [] };
      fallbackVec.warnings.push('Canvas 2D unavailable for Unicode rasterization; used vector fallback.');
      fallbackVec.fontWarning = true;
      return fallbackVec;
    }

    var W = opts.rasterWidth || 720;
    var H = opts.rasterHeight || 220;
    var canvas = makeCanvas();
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return {
        points: [],
        warnings: ['Could not acquire 2D canvas context for Unicode text sampling.'],
        unsupported: [],
        mode: 'unicode',
        fontWarning: true
      };
    }

    var fontStack = opts.fontFamily || DEFAULT_FONT_STACK;
    var fontSize = Math.round(H * 0.56);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + fontSize + 'px ' + fontStack;

    // Auto-shrink font size to keep text comfortably within raster width
    var metrics = ctx.measureText ? ctx.measureText(raw) : { width: W * 0.5 };
    if (metrics && metrics.width > W * 0.88 && metrics.width > 0) {
      fontSize = Math.max(22, Math.floor(fontSize * ((W * 0.88) / metrics.width)));
      ctx.font = '700 ' + fontSize + 'px ' + fontStack;
    }

    ctx.fillText(raw, W * 0.5, H * 0.5);

    var imgData = ctx.getImageData(0, 0, W, H);
    var px = imgData.data;
    var targetMax = opts.maxPoints || 1600;
    var color = opts.color || [255, 206, 152];
    var centerY = typeof opts.centerY === 'number' ? opts.centerY : 0.5;
    var heightNorm = typeof opts.heightNorm === 'number' ? opts.heightNorm : 0.28;
    var widthNorm = typeof opts.widthNorm === 'number' ? opts.widthNorm : 0.88;

    // Collect filled pixels on an adaptive grid step
    var step = opts.step || 4;
    var hits = [];
    var minX = W, maxX = 0, minY = H, maxY = 0;

    for (var y = 0; y < H; y += step) {
      for (var x = 0; x < W; x += step) {
        var alpha = px[(y * W + x) * 4 + 3];
        if (alpha >= 110) {
          hits.push([x, y, alpha / 255]);
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    var warnings = [];
    var fontWarning = false;

    if (hits.length === 0) {
      fontWarning = true;
      warnings.push('No glyphs rendered for "' + raw + '". A required local font may be missing on this device.');
      return {
        points: [],
        warnings: warnings,
        unsupported: [],
        mode: 'unicode',
        fontWarning: fontWarning
      };
    }

    // Thin deterministically if point count exceeds targetMax
    var stride = hits.length > targetMax ? hits.length / targetMax : 1;
    var bw = Math.max(1, maxX - minX);
    var bh = Math.max(1, maxY - minY);
    var scale = Math.min(widthNorm / bw, heightNorm / bh);
    var cx = (minX + maxX) * 0.5;
    var cy = (minY + maxY) * 0.5;

    var points = [];
    for (var i = 0; i < hits.length; i += stride) {
      var h = hits[Math.floor(i)];
      points.push({
        x: 0.5 + (h[0] - cx) * scale,
        y: centerY + (h[1] - cy) * scale,
        r: color[0],
        g: color[1],
        b: color[2],
        alpha: Math.min(1, 0.72 + 0.28 * h[2]),
        size: 0.95,
        role: 'text'
      });
    }

    if (hasNonAsciiOrUnicode(raw)) {
      warnings.push('Unicode/Telugu text sampled using local system fonts; appearance depends on fonts installed on this device.');
    }

    return {
      points: points,
      warnings: warnings,
      unsupported: [],
      mode: 'unicode',
      fontWarning: fontWarning
    };
  }

  NS.UnicodeSampler = {
    hasNonAsciiOrUnicode: hasNonAsciiOrUnicode,
    sampleUnicodeText: sampleUnicodeText
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
