/* Birthday Drone Show — Pooled & Bounded Procedural Fireworks Engine
 * - Uses fixed-size spark pool (zero per-frame splice/filter GC churn).
 * - Burst types: peony, ring, gold willow.
 * - Clamped dt <= 0.05 s, gravity, exponential drag, trails, pre-rendered flash sprite.
 * - Triggers SfxEngine safely when non-silent.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});
  var HUE_PALETTES = [
    [0, 28],
    [40, 56],
    [135, 170],
    [190, 215],
    [280, 320],
    [330, 355]
  ];

  function FireworksEngine(options) {
    var opts = options || {};
    this.maxSparks = typeof opts.maxSparks === 'number' ? opts.maxSparks : 900;
    this.maxRockets = typeof opts.maxRockets === 'number' ? opts.maxRockets : 10;
    this.maxFlashes = typeof opts.maxFlashes === 'number' ? opts.maxFlashes : 12;
    this.sfxEngine = opts.sfxEngine || null;
    this._rng = opts.rng || (NS.createRng ? NS.createRng(99173) : { next: Math.random });

    // Pre-allocated typed-array spark pool
    this.sx = new Float32Array(this.maxSparks);
    this.sy = new Float32Array(this.maxSparks);
    this.svx = new Float32Array(this.maxSparks);
    this.svy = new Float32Array(this.maxSparks);
    this.sLife = new Float32Array(this.maxSparks);
    this.sMaxLife = new Float32Array(this.maxSparks);
    this.sDrag = new Float32Array(this.maxSparks);
    this.sHue = new Float32Array(this.maxSparks);
    this.sWillow = new Uint8Array(this.maxSparks);
    this.sSize = new Float32Array(this.maxSparks);
    this.sActive = new Uint8Array(this.maxSparks);
    this._sparkCursor = 0;

    this.rockets = [];
    this.flashes = [];
    this.nextLaunchTimer = 0.7;
    this.activeSparkCount = 0;
    this._flashSprite = null;
  }

  FireworksEngine.prototype._ensureFlashSprite = function () {
    if (this._flashSprite || typeof document === 'undefined') return this._flashSprite;
    var c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 232, 195, 0.95)');
    g.addColorStop(0.35, 'rgba(255, 196, 130, 0.35)');
    g.addColorStop(1, 'rgba(255, 180, 110, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    this._flashSprite = c;
    return c;
  };

  FireworksEngine.prototype.clear = function () {
    this.sActive.fill(0);
    this.rockets.length = 0;
    this.flashes.length = 0;
    this.activeSparkCount = 0;
    this.nextLaunchTimer = 0.7;
  };

  FireworksEngine.prototype._allocSpark = function () {
    var i = this._sparkCursor;
    this._sparkCursor = (this._sparkCursor + 1) % this.maxSparks;
    return i;
  };

  FireworksEngine.prototype.spawnBurst = function (x, y, W, H, options) {
    var opts = options || {};
    var silent = Boolean(opts.silent);
    var shortSide = Math.max(200, Math.min(W, H));
    var count = opts.count || (95 + Math.floor(this._rng.next() * 55));
    var roll = this._rng.next();
    var burstType = opts.type || (roll < 0.28 ? 'ring' : roll < 0.5 ? 'willow' : 'peony');
    var isWillow = burstType === 'willow';
    var isRing = burstType === 'ring';
    var pal = HUE_PALETTES[Math.floor(this._rng.next() * HUE_PALETTES.length)];
    var hue = pal[0] + this._rng.next() * (pal[1] - pal[0]);
    var baseSpeed = shortSide * (0.2 + this._rng.next() * 0.11);

    for (var i = 0; i < count; i++) {
      var idx = this._allocSpark();
      var ang = isRing ? (i / count) * Math.PI * 2 : this._rng.next() * Math.PI * 2;
      var spd = isRing ? baseSpeed : baseSpeed * (0.28 + Math.sqrt(this._rng.next()) * 0.74);

      this.sx[idx] = x;
      this.sy[idx] = y;
      this.svx[idx] = Math.cos(ang) * spd;
      this.svy[idx] = Math.sin(ang) * spd;
      this.sLife[idx] = 0;
      this.sMaxLife[idx] = isWillow ? (2.2 + this._rng.next() * 0.8) : (1.15 + this._rng.next() * 0.75);
      this.sDrag[idx] = isWillow ? 1.65 : 1.15;
      this.sHue[idx] = hue + (this._rng.next() * 14 - 7);
      this.sWillow[idx] = isWillow ? 1 : 0;
      this.sSize[idx] = isWillow ? 1.6 : (1.3 + this._rng.next() * 0.9);
      this.sActive[idx] = 1;
    }

    if (this.flashes.length < this.maxFlashes) {
      this.flashes.push({
        x: x,
        y: y,
        life: 0,
        maxLife: 0.55,
        radius: shortSide * 0.24
      });
    }

    if (!silent && this.sfxEngine) {
      this.sfxEngine.playBurst(x / Math.max(1, W), y / Math.max(1, H), isWillow);
    }
    return burstType;
  };

  FireworksEngine.prototype.launchRocket = function (W, H, horizonY, silent) {
    if (this.rockets.length >= this.maxRockets) return false;
    // Favor left/right/upper sky framing around the central formation
    var side = this._rng.next();
    var tx;
    var ty;
    if (side < 0.42) {
      tx = W * (0.06 + this._rng.next() * 0.2);
      ty = horizonY * (0.14 + this._rng.next() * 0.42);
    } else if (side < 0.84) {
      tx = W * (0.74 + this._rng.next() * 0.2);
      ty = horizonY * (0.14 + this._rng.next() * 0.42);
    } else {
      tx = W * (0.28 + this._rng.next() * 0.44);
      ty = horizonY * (0.08 + this._rng.next() * 0.14);
    }
    var sx = Math.max(W * 0.04, Math.min(W * 0.96, tx + (this._rng.next() - 0.5) * W * 0.08));
    var dur = 0.85 + this._rng.next() * 0.5;

    this.rockets.push({
      sx: sx,
      sy: horizonY,
      tx: tx,
      ty: ty,
      x: sx,
      y: horizonY,
      px: sx,
      py: horizonY,
      t: 0,
      dur: dur,
      silent: Boolean(silent)
    });

    if (!silent && this.sfxEngine) {
      this.sfxEngine.playLaunch(sx / Math.max(1, W), dur);
    }
    return true;
  };

  FireworksEngine.prototype.step = function (rawDt, W, H, horizonY, intensity) {
    var dt = Math.max(0, Math.min(0.05, Number.isFinite(rawDt) ? rawDt : 0));
    if (dt === 0) return;

    var level = typeof intensity === 'number' ? intensity : 0.4;
    if (level > 0) {
      this.nextLaunchTimer -= dt;
      if (this.nextLaunchTimer <= 0) {
        this.launchRocket(W, H, horizonY, false);
        if (level >= 0.8 && this._rng.next() < 0.4) {
          this.launchRocket(W, H, horizonY, false);
        }
        var minGap = level >= 0.8 ? 0.55 : level >= 0.5 ? 1.1 : 2.1;
        var span = level >= 0.8 ? 0.65 : level >= 0.5 ? 1.0 : 1.5;
        this.nextLaunchTimer = minGap + this._rng.next() * span;
      }
    }

    for (var r = this.rockets.length - 1; r >= 0; r--) {
      var rk = this.rockets[r];
      rk.t += dt;
      var u = Math.max(0, Math.min(1, rk.t / rk.dur));
      var ease = 1 - Math.pow(1 - u, 2.2);
      rk.px = rk.x;
      rk.py = rk.y;
      rk.x = rk.sx + (rk.tx - rk.sx) * u;
      rk.y = rk.sy + (rk.ty - rk.sy) * ease;
      if (u >= 1) {
        this.spawnBurst(rk.tx, rk.ty, W, H, { silent: rk.silent });
        this.rockets.splice(r, 1);
      }
    }

    var grav = H * 0.09;
    var active = 0;
    for (var i = 0; i < this.maxSparks; i++) {
      if (this.sActive[i] === 0) continue;
      var life = this.sLife[i] + dt;
      if (life >= this.sMaxLife[i]) {
        this.sActive[i] = 0;
        continue;
      }
      var damp = Math.exp(-this.sDrag[i] * dt);
      var vx = this.svx[i] * damp;
      var vy = this.svy[i] * damp + grav * dt;
      this.sLife[i] = life;
      this.svx[i] = vx;
      this.svy[i] = vy;
      this.sx[i] += vx * dt;
      this.sy[i] += vy * dt;
      active++;
    }
    this.activeSparkCount = active;

    for (var f = this.flashes.length - 1; f >= 0; f--) {
      this.flashes[f].life += dt;
      if (this.flashes[f].life >= this.flashes[f].maxLife) {
        this.flashes.splice(f, 1);
      }
    }
  };

  FireworksEngine.prototype.draw = function (ctx) {
    if (this.rockets.length === 0 && this.activeSparkCount === 0 && this.flashes.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    var sprite = this._ensureFlashSprite();
    if (sprite) {
      for (var f = 0; f < this.flashes.length; f++) {
        var fl = this.flashes[f];
        var u = Math.max(0, Math.min(1, fl.life / fl.maxLife));
        ctx.globalAlpha = 0.28 * (1 - u);
        var rad = fl.radius * (0.7 + 0.45 * u);
        ctx.drawImage(sprite, fl.x - rad, fl.y - rad, rad * 2, rad * 2);
      }
    }

    ctx.lineCap = 'round';
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = 'rgba(255, 224, 184, 0.9)';
    for (var r = 0; r < this.rockets.length; r++) {
      var rk = this.rockets[r];
      ctx.beginPath();
      ctx.moveTo(rk.px, rk.py);
      ctx.lineTo(rk.x, rk.y);
      ctx.stroke();
    }

    for (var i = 0; i < this.maxSparks; i++) {
      if (this.sActive[i] === 0) continue;
      var frac = this.sLife[i] / this.sMaxLife[i];
      var a = Math.pow(Math.max(0, 1 - frac), 1.5);
      if (frac > 0.62) {
        a *= 0.62 + 0.38 * Math.sin(38 * this.sLife[i]);
      }
      if (a <= 0.02) continue;

      ctx.globalAlpha = a;
      ctx.lineWidth = this.sSize[i];
      ctx.strokeStyle = this.sWillow[i]
        ? 'rgb(255, 206, 130)'
        : 'hsl(' + (this.sHue[i] | 0) + ', 100%, 66%)';
      ctx.beginPath();
      ctx.moveTo(this.sx[i] - this.svx[i] * 0.065, this.sy[i] - this.svy[i] * 0.065);
      ctx.lineTo(this.sx[i], this.sy[i]);
      ctx.stroke();
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  };

  NS.FireworksEngine = FireworksEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
