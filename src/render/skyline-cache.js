/* Birthday Drone Show — Deterministic Cached Night Sky, Stars & City Skyline
 * Adapted from Drone-show-potrait_agy buildSkyline() with seeded PRNG.
 * Rendered once per resize to offscreen canvases for fast blitting.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function SkylineCache() {
    this.skyCanvas = null;
    this.cityCanvas = null;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.horizonY = 0;
  }

  SkylineCache.prototype.build = function (cssW, cssH, dpr) {
    var W = Math.max(1, Math.round(cssW));
    var H = Math.max(1, Math.round(cssH));
    var scaleDpr = Math.max(1, Math.min(2, dpr || 1));

    if (this.skyCanvas && this.cityCanvas && this.width === W && this.height === H && this.dpr === scaleDpr) {
      return;
    }

    this.width = W;
    this.height = H;
    this.dpr = scaleDpr;
    this.horizonY = H * 0.94;

    var bw = Math.round(W * scaleDpr);
    var bh = Math.round(H * scaleDpr);
    var rng = NS.createRng ? NS.createRng(Math.round(W * 31 + H * 17) || 2026) : { next: Math.random };

    // 1) Cached deep midnight sky + subtle twinkling-ready starfield
    var sky = document.createElement('canvas');
    sky.width = bw;
    sky.height = bh;
    var sctx = sky.getContext('2d');
    sctx.scale(scaleDpr, scaleDpr);

    var grad = sctx.createLinearGradient(0, 0, 0, this.horizonY);
    grad.addColorStop(0, '#010207');
    grad.addColorStop(0.55, '#050817');
    grad.addColorStop(1, '#0d1026');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, W, H);

    // Subtle atmospheric nebula tint behind stage center
    var neb = sctx.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.42, Math.max(W, H) * 0.55);
    neb.addColorStop(0, 'rgba(38, 48, 96, 0.16)');
    neb.addColorStop(1, 'rgba(2, 3, 10, 0)');
    sctx.fillStyle = neb;
    sctx.fillRect(0, 0, W, this.horizonY);

    // Deterministic distant stars
    var starCount = Math.min(180, Math.round((W * H) / 7500));
    for (var s = 0; s < starCount; s++) {
      var sx = rng.next() * W;
      var sy = rng.next() * (this.horizonY * 0.88);
      var sr = 0.55 + rng.next() * 1.15;
      var sa = 0.16 + rng.next() * 0.52;
      sctx.fillStyle = s % 5 === 0
        ? 'rgba(255, 228, 196, ' + sa.toFixed(2) + ')'
        : 'rgba(210, 225, 255, ' + sa.toFixed(2) + ')';
      sctx.beginPath();
      sctx.arc(sx, sy, sr, 0, Math.PI * 2);
      sctx.fill();
    }
    this.skyCanvas = sky;

    // 2) Cached city skyline foreground
    var city = document.createElement('canvas');
    city.width = bw;
    city.height = bh;
    var cctx = city.getContext('2d');
    cctx.scale(scaleDpr, scaleDpr);

    // Horizon city glow
    var glow = cctx.createLinearGradient(0, H * 0.78, 0, this.horizonY);
    glow.addColorStop(0, 'rgba(72, 36, 92, 0)');
    glow.addColorStop(1, 'rgba(98, 52, 86, 0.42)');
    cctx.fillStyle = glow;
    cctx.fillRect(0, H * 0.78, W, this.horizonY - H * 0.78 + 1);

    var wScale = Math.max(0.45, Math.min(1, W / 1100));
    var maxHFrac = W > H ? 0.095 : 0.065;
    var x = 0;
    while (x < W) {
      var bWidth = (20 + rng.next() * 54) * wScale;
      var r = rng.next();
      var bHeight = H * (0.025 + r * r * maxHFrac);
      var top = this.horizonY - bHeight;

      cctx.fillStyle = '#030308';
      cctx.fillRect(x, top, bWidth + 0.6, bHeight + 1);

      if (rng.next() < 0.14) {
        var ax = Math.floor(x + bWidth * (0.25 + rng.next() * 0.5));
        var ah = H * 0.024;
        cctx.fillRect(ax, top - ah, 2, ah);
      }

      for (var wy = top + 5; wy < this.horizonY - 4; wy += 7) {
        for (var wx = x + 3; wx < x + bWidth - 3; wx += 6) {
          if (rng.next() < 0.055) {
            var gVal = Math.floor(190 + rng.next() * 50);
            var wAlpha = 0.22 + rng.next() * 0.34;
            cctx.fillStyle = 'rgba(255,' + gVal + ',130,' + wAlpha.toFixed(2) + ')';
            cctx.fillRect(wx, wy, 2, 2);
          }
        }
      }
      x += bWidth;
    }

    // Solid ground strip below horizon
    cctx.fillStyle = '#020206';
    cctx.fillRect(0, this.horizonY, W, H - this.horizonY + 2);

    this.cityCanvas = city;
  };

  NS.SkylineCache = SkylineCache;
})(typeof globalThis !== 'undefined' ? globalThis : window);
