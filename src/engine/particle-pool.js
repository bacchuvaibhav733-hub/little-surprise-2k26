/* Birthday Drone Show — Fixed-Capacity Reusable Particle Pool
 * Uses Structure-of-Arrays typed arrays for zero per-frame object allocation.
 * Supports configurable benchmark tiers: 2,500 / 5,000 / 8,000 particles.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function ParticlePool(capacity, seed) {
    this.capacity = Math.max(1, Math.floor(capacity || 2500));
    this.seed = typeof seed === 'number' ? seed : 20261213;

    // Reusable typed arrays (no per-frame allocation)
    this.x = new Float32Array(this.capacity);
    this.y = new Float32Array(this.capacity);
    this.r = new Uint8Array(this.capacity);
    this.g = new Uint8Array(this.capacity);
    this.b = new Uint8Array(this.capacity);
    this.alpha = new Float32Array(this.capacity);
    this.size = new Float32Array(this.capacity);
    this.stagger = new Float32Array(this.capacity);
    this.parked = new Uint8Array(this.capacity);

    this.activeCount = 0;
    this.parkedCount = 0;

    this._initStaggers();
  }

  ParticlePool.prototype._initStaggers = function () {
    var rng = NS.createRng ? NS.createRng(this.seed) : { next: Math.random };
    for (var i = 0; i < this.capacity; i++) {
      this.stagger[i] = rng.next() * 0.22;
      this.x[i] = 0.5;
      this.y[i] = 0.94;
      this.r[i] = 200;
      this.g[i] = 215;
      this.b[i] = 255;
      this.alpha[i] = 0;
      this.size[i] = 1;
      this.parked[i] = 1;
    }
  };

  /**
   * Re-sizes the pool only when the user explicitly switches benchmark tier
   * (never during scene transitions or viewport resize).
   */
  ParticlePool.prototype.resetCapacity = function (newCapacity, newSeed) {
    this.capacity = Math.max(1, Math.floor(newCapacity));
    if (typeof newSeed === 'number') this.seed = newSeed;
    this.x = new Float32Array(this.capacity);
    this.y = new Float32Array(this.capacity);
    this.r = new Uint8Array(this.capacity);
    this.g = new Uint8Array(this.capacity);
    this.b = new Uint8Array(this.capacity);
    this.alpha = new Float32Array(this.capacity);
    this.size = new Float32Array(this.capacity);
    this.stagger = new Float32Array(this.capacity);
    this.parked = new Uint8Array(this.capacity);
    this.activeCount = 0;
    this.parkedCount = 0;
    this._initStaggers();
  };

  ParticlePool.prototype.getCapacity = function () {
    return this.capacity;
  };

  ParticlePool.prototype.getCounts = function () {
    return {
      capacity: this.capacity,
      active: this.activeCount,
      parked: this.parkedCount
    };
  };

  NS.ParticlePool = ParticlePool;
})(typeof globalThis !== 'undefined' ? globalThis : window);
