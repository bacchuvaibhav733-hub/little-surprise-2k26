/* Birthday Drone Show — Spatial Hash (numeric keys, flat buckets)
 * Reused and adapted from Drone-show-potrait_agy SpatialHash.
 * Used STRICTLY for local proximity, spacing, and local crossing checks.
 * NOT a globally optimal particle assignment solver.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function SpatialHash(cellSize) {
    this.cs = Math.max(1e-4, Number.isFinite(cellSize) ? cellSize : 1);
    this.map = new Map();
  }

  SpatialHash.prototype.clear = function () {
    this.map.clear();
  };

  SpatialHash.prototype._key = function (cx, cy) {
    return (cx + 16384) * 65536 + (cy + 16384);
  };

  SpatialHash.prototype.add = function (x, y, id) {
    var cx = Math.floor(x / this.cs);
    var cy = Math.floor(y / this.cs);
    var key = this._key(cx, cy);
    var bucket = this.map.get(key);
    if (!bucket) {
      bucket = [];
      this.map.set(key, bucket);
    }
    bucket.push(x, y, id === undefined ? -1 : id);
  };

  SpatialHash.prototype.hasNear = function (x, y, dist) {
    var d2 = dist * dist;
    var r = Math.ceil(dist / this.cs);
    var cx = Math.floor(x / this.cs);
    var cy = Math.floor(y / this.cs);
    for (var dy = -r; dy <= r; dy++) {
      for (var dx = -r; dx <= r; dx++) {
        var bucket = this.map.get(this._key(cx + dx, cy + dy));
        if (!bucket) continue;
        for (var i = 0; i < bucket.length; i += 3) {
          var ddx = bucket[i] - x;
          var ddy = bucket[i + 1] - y;
          if (ddx * ddx + ddy * ddy < d2) return true;
        }
      }
    }
    return false;
  };

  SpatialHash.prototype.queryRadius = function (x, y, dist, outIds) {
    var results = outIds || [];
    var d2 = dist * dist;
    var r = Math.ceil(dist / this.cs);
    var cx = Math.floor(x / this.cs);
    var cy = Math.floor(y / this.cs);
    for (var dy = -r; dy <= r; dy++) {
      for (var dx = -r; dx <= r; dx++) {
        var bucket = this.map.get(this._key(cx + dx, cy + dy));
        if (!bucket) continue;
        for (var i = 0; i < bucket.length; i += 3) {
          var ddx = bucket[i] - x;
          var ddy = bucket[i + 1] - y;
          if (ddx * ddx + ddy * ddy <= d2) {
            results.push(bucket[i + 2]);
          }
        }
      }
    }
    return results;
  };

  NS.SpatialHash = SpatialHash;
})(typeof globalThis !== 'undefined' ? globalThis : window);
