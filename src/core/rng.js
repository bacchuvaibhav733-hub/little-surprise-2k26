/* Birthday Drone Show — Seeded Deterministic PRNG (Mulberry32) */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function createRng(seed) {
    var state = (seed >>> 0) || 1;
    return {
      next: function () {
        state = (state + 0x6d2b79f5) >>> 0;
        var t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      range: function (min, max) {
        return min + this.next() * (max - min);
      },
      int: function (min, max) {
        return Math.floor(this.range(min, max + 1));
      }
    };
  }

  NS.createRng = createRng;
})(typeof globalThis !== 'undefined' ? globalThis : window);
