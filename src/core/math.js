/* Birthday Drone Show — Core Math & Easing Helpers */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(x) {
    var t = clamp(x, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function smootherstep(x) {
    var t = clamp(x, 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function formatTime(seconds) {
    var safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    var mins = Math.floor(safe / 60);
    var secs = Math.floor(safe % 60);
    var tenths = Math.floor((safe - Math.floor(safe)) * 10);
    return (
      String(mins).padStart(2, '0') +
      ':' +
      String(secs).padStart(2, '0') +
      '.' +
      String(tenths)
    );
  }

  NS.Math = {
    clamp: clamp,
    lerp: lerp,
    smoothstep: smoothstep,
    smootherstep: smootherstep,
    formatTime: formatTime
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
