/* Birthday Drone Show — Final Cinematic Canvas 2D Renderer
 * - Uses cached deep midnight sky, starfield, and city skyline (SkylineCache).
 * - Draws pooled fireworks behind drones with controlled additive blending.
 * - Supports both crisp two-circle drone dots AND pre-rendered glow sprite mode
 *   (benchmarkable independently across 2,500 / 5,000 / 8,000 tiers).
 * - Resize NEVER triggers portrait segmentation or particle pool regeneration.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function CinematicRenderer(canvas, options) {
    var opts = options || {};
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
    this.maxDpr = typeof opts.maxDpr === 'number'
      ? opts.maxDpr
      : ((NS.Config && NS.Config.renderer && NS.Config.renderer.maxDpr) || 2);
    this.glowSpritesEnabled = typeof opts.glowSpritesEnabled === 'boolean'
      ? opts.glowSpritesEnabled
      : Boolean(NS.Config && NS.Config.renderer && NS.Config.renderer.glowSpritesEnabled);

    this.skyline = new NS.SkylineCache();
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.resizeCount = 0;
    this._glowSprite = null;

    if (this.canvas) {
      this.resize();
    }
  }

  CinematicRenderer.prototype._ensureGlowSprite = function () {
    if (this._glowSprite || typeof document === 'undefined') return this._glowSprite;
    var c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(0.28, 'rgba(255, 244, 224, 0.7)');
    g.addColorStop(0.65, 'rgba(255, 210, 160, 0.16)');
    g.addColorStop(1, 'rgba(255, 200, 140, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    this._glowSprite = c;
    return c;
  };

  CinematicRenderer.prototype.setGlowSprites = function (enabled) {
    this.glowSpritesEnabled = Boolean(enabled);
  };

  CinematicRenderer.prototype.resize = function () {
    if (!this.canvas || !this.ctx) return;
    var rect = this.canvas.getBoundingClientRect();
    var cssW = Math.max(1, Math.round(rect.width || global.innerWidth || 1280));
    var cssH = Math.max(1, Math.round(rect.height || global.innerHeight || 720));
    var dpr = Math.min(this.maxDpr, global.devicePixelRatio || 1);

    if (cssW === this.width && cssH === this.height && dpr === this.dpr && this.skyline.skyCanvas) {
      return;
    }

    this.width = cssW;
    this.height = cssH;
    this.dpr = dpr;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.skyline.build(cssW, cssH, dpr);
    this.resizeCount++;
  };

  CinematicRenderer.prototype.getHorizonY = function () {
    return this.skyline.horizonY || this.height * 0.94;
  };

  CinematicRenderer.prototype.renderToContext = function (ctx, W, H, pool, fireworks) {
    // 1) Cached midnight sky + starfield
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (this.skyline.skyCanvas) {
      ctx.drawImage(this.skyline.skyCanvas, 0, 0, W, H);
    } else {
      ctx.fillStyle = '#03040c';
      ctx.fillRect(0, 0, W, H);
    }

    // 2) Fireworks behind drones
    if (fireworks) {
      fireworks.draw(ctx);
    }

    // 3) Drone particles from typed-array ParticlePool
    if (pool) {
      var cap = pool.capacity;
      var skyH = this.skyline.horizonY || H * 0.94;
      var side = Math.min(W * 0.97, skyH * 0.96);
      var ox = (W - side) * 0.5;
      var oy = (skyH - side) * 0.48;
      var densityScale = cap >= 7000 ? 0.68 : cap >= 4000 ? 0.80 : 0.96;
      var baseRad = Math.max(0.95, Math.min(2.35, (side / 245) * densityScale));

      var xArr = pool.x;
      var yArr = pool.y;
      var rArr = pool.r;
      var gArr = pool.g;
      var bArr = pool.b;
      var aArr = pool.alpha;
      var sArr = pool.size;
      var pArr = pool.parked;

      if (this.glowSpritesEnabled) {
        var sprite = this._ensureGlowSprite();
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var i = 0; i < cap; i++) {
          var a = aArr[i];
          if (a <= 0.02 || pArr[i] === 1) continue;
          var px = ox + xArr[i] * side;
          var py = oy + yArr[i] * side;
          var gRad = baseRad * sArr[i] * 3.1;
          ctx.globalAlpha = a * 0.42;
          if (sprite) {
            ctx.drawImage(sprite, px - gRad, py - gRad, gRad * 2, gRad * 2);
          }
          ctx.globalAlpha = a;
          ctx.fillStyle = 'rgb(' + rArr[i] + ',' + gArr[i] + ',' + bArr[i] + ')';
          ctx.beginPath();
          ctx.arc(px, py, baseRad * sArr[i] * 0.88, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else {
        // Default crisp two-circle luminous drones (fast & sharp)
        for (var j = 0; j < cap; j++) {
          var a2 = aArr[j];
          if (a2 <= 0.02 || pArr[j] === 1) continue;
          var px2 = ox + xArr[j] * side;
          var py2 = oy + yArr[j] * side;
          var rad = baseRad * sArr[j];
          var r = rArr[j], g = gArr[j], b = bArr[j];

          ctx.globalAlpha = a2;
          ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
          ctx.beginPath();
          ctx.arc(px2, py2, rad, 0, Math.PI * 2);
          ctx.fill();

          // Bright incandescent inner core
          ctx.fillStyle = 'rgb(' +
            ((r + (255 - r) * 0.72) | 0) + ',' +
            ((g + (255 - g) * 0.72) | 0) + ',' +
            ((b + (255 - b) * 0.72) | 0) + ')';
          ctx.beginPath();
          ctx.arc(px2, py2, rad * 0.56, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    // 4) Cached city skyline foreground
    if (this.skyline.cityCanvas) {
      ctx.drawImage(this.skyline.cityCanvas, 0, 0, W, H);
    }
  };

  CinematicRenderer.prototype.render = function (pool, fireworks) {
    if (!this.ctx) return;
    this.renderToContext(this.ctx, this.width, this.height, pool, fireworks);
  };

  NS.CinematicRenderer = CinematicRenderer;
})(typeof globalThis !== 'undefined' ? globalThis : window);
