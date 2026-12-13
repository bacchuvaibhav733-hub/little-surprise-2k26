/* Birthday Drone Show — Stage 3 Engineering Debug Canvas 2D Renderer
 * - Renders the fixed-capacity typed-array ParticlePool in DPR<=2 Canvas 2D.
 * - Intentionally minimal so Stage 4 can upgrade glow, lighting, and fireworks
 *   without rewriting the particle or choreography engine.
 * - Viewport resize ONLY updates canvas dimensions and cached sky gradient;
 *   it NEVER triggers portrait segmentation or particle pool regeneration.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function DebugRenderer(canvas, options) {
    var opts = options || {};
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
    this.maxDpr = typeof opts.maxDpr === 'number'
      ? opts.maxDpr
      : ((NS.Config && NS.Config.renderer && NS.Config.renderer.maxDpr) || 2);

    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this._skyGradient = null;
    this.resizeCount = 0;

    if (this.canvas) {
      this.resize();
    }
  }

  DebugRenderer.prototype.resize = function () {
    if (!this.canvas || !this.ctx) return;
    var rect = this.canvas.getBoundingClientRect();
    var cssW = Math.max(1, Math.round(rect.width || this.canvas.clientWidth || 640));
    var cssH = Math.max(1, Math.round(rect.height || this.canvas.clientHeight || 360));
    var dpr = Math.min(this.maxDpr, global.devicePixelRatio || 1);

    if (cssW === this.width && cssH === this.height && dpr === this.dpr && this._skyGradient) {
      return;
    }

    this.width = cssW;
    this.height = cssH;
    this.dpr = dpr;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var grad = this.ctx.createLinearGradient(0, 0, 0, cssH);
    grad.addColorStop(0, '#02030a');
    grad.addColorStop(1, '#0c1126');
    this._skyGradient = grad;
    this.resizeCount++;
  };

  DebugRenderer.prototype.render = function (pool, meta) {
    if (!this.ctx || !pool) return;
    var ctx = this.ctx;
    var W = this.width;
    var H = this.height;
    var cap = pool.capacity;

    // 1) Cached sky backdrop
    ctx.globalAlpha = 1;
    ctx.fillStyle = this._skyGradient || '#050712';
    ctx.fillRect(0, 0, W, H);

    // 2) Maintain square aspect projection centered on stage
    var side = Math.min(W * 0.94, H * 0.94);
    var offsetX = (W - side) * 0.5;
    var offsetY = (H - side) * 0.5;
    var baseRadius = Math.max(1.1, Math.min(2.6, side / 210));

    // 3) Draw particles from typed arrays (zero object allocation)
    var xArr = pool.x;
    var yArr = pool.y;
    var rArr = pool.r;
    var gArr = pool.g;
    var bArr = pool.b;
    var aArr = pool.alpha;
    var sArr = pool.size;
    var pArr = pool.parked;

    for (var i = 0; i < cap; i++) {
      var a = aArr[i];
      if (a <= 0.02 || pArr[i] === 1) continue;
      var px = offsetX + xArr[i] * side;
      var py = offsetY + yArr[i] * side;
      var rad = baseRadius * sArr[i];

      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgb(' + rArr[i] + ',' + gArr[i] + ',' + bArr[i] + ')';
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4) Minimal engineering overlay (scene & active/parked count)
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#c8d0ec';
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    var label = (meta && meta.sceneLabel ? meta.sceneLabel + '  |  ' : '') +
      'active ' + pool.activeCount + ' / ' + cap + ' (parked ' + pool.parkedCount + ')';
    ctx.fillText(label, 12, 20);
    ctx.globalAlpha = 1;
  };

  NS.DebugRenderer = DebugRenderer;
})(typeof globalThis !== 'undefined' ? globalThis : window);
