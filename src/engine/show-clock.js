/* Birthday Drone Show — Single Authoritative Show Clock
 * Owns timeline state: play, pause, resume, restart, seek, visibilitychange handling.
 * Never spawns a second competing clock; accepts optional bounded reconciliation
 * from an AudioSync adapter when external/music audio is playing.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function ShowClock(options) {
    var opts = options || {};
    var cfg = (NS.Config && NS.Config.timeline) || {};

    this.durationSec = Math.max(0.1, typeof opts.durationSec === 'number' ? opts.durationSec : (cfg.durationSec || 60));
    this.loop = typeof opts.loop === 'boolean' ? opts.loop : Boolean(cfg.loop);
    this.maxFrameDeltaSec = typeof opts.maxFrameDeltaSec === 'number' ? opts.maxFrameDeltaSec : (cfg.maxFrameDeltaSec || 0.05);
    this.scenes = Array.isArray(opts.scenes) ? opts.scenes.slice() : (cfg.defaultScenes ? cfg.defaultScenes.slice() : []);

    this._now = typeof opts.nowFn === 'function'
      ? opts.nowFn
      : function () {
          return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
        };

    this._timeSec = 0;
    this._playing = false;
    this._ended = false;
    this._hidden = false;
    this._wasPlayingBeforeHide = false;
    this._lastTickMs = null;
    this._syncAdapter = opts.syncAdapter || null;
    this._listeners = new Set();
    this._visibilityHandler = null;
    this._doc = opts.documentRef || (typeof document !== 'undefined' ? document : null);
  }

  ShowClock.prototype.setSyncAdapter = function (adapter) {
    this._syncAdapter = adapter || null;
  };

  ShowClock.prototype.onChange = function (listener) {
    if (typeof listener !== 'function') return function () {};
    this._listeners.add(listener);
    var self = this;
    return function () {
      self._listeners.delete(listener);
    };
  };

  ShowClock.prototype._emit = function (reason, extra) {
    var snapshot = this.getState();
    snapshot.reason = reason;
    if (extra) {
      snapshot.detail = extra;
    }
    this._listeners.forEach(function (fn) {
      fn(snapshot);
    });
  };

  ShowClock.prototype.getTime = function () {
    return this._timeSec;
  };

  ShowClock.prototype.getDuration = function () {
    return this.durationSec;
  };

  ShowClock.prototype.isPlaying = function () {
    return this._playing;
  };

  ShowClock.prototype.isEnded = function () {
    return this._ended;
  };

  ShowClock.prototype.isHidden = function () {
    return this._hidden;
  };

  ShowClock.prototype.getProgress = function () {
    return this.durationSec > 0 ? Math.max(0, Math.min(1, this._timeSec / this.durationSec)) : 0;
  };

  ShowClock.prototype.getActiveScene = function (timeSec) {
    var t = typeof timeSec === 'number' ? timeSec : this._timeSec;
    for (var i = 0; i < this.scenes.length; i++) {
      var s = this.scenes[i];
      if (t >= s.startSec && t < s.startSec + s.durationSec) {
        return s;
      }
    }
    return this.scenes.length > 0 ? this.scenes[this.scenes.length - 1] : null;
  };

  ShowClock.prototype.getState = function () {
    var scene = this.getActiveScene(this._timeSec);
    return {
      timeSec: this._timeSec,
      durationSec: this.durationSec,
      progress: this.getProgress(),
      playing: this._playing,
      ended: this._ended,
      hidden: this._hidden,
      loop: this.loop,
      activeScene: scene
    };
  };

  ShowClock.prototype.play = function () {
    if (this._ended || this._timeSec >= this.durationSec) {
      this._timeSec = 0;
      this._ended = false;
    }
    if (this._playing) return this.getState();

    this._playing = true;
    this._lastTickMs = this._now();
    if (this._syncAdapter && typeof this._syncAdapter.onPlay === 'function') {
      this._syncAdapter.onPlay(this._timeSec);
    }
    this._emit('play');
    return this.getState();
  };

  ShowClock.prototype.pause = function () {
    if (!this._playing) return this.getState();
    this._playing = false;
    this._lastTickMs = null;
    if (this._syncAdapter && typeof this._syncAdapter.onPause === 'function') {
      this._syncAdapter.onPause(this._timeSec);
    }
    this._emit('pause');
    return this.getState();
  };

  ShowClock.prototype.resume = function () {
    if (this._playing) return this.getState();
    if (this._ended) return this.play();
    this._playing = true;
    this._lastTickMs = this._now();
    if (this._syncAdapter && typeof this._syncAdapter.onResume === 'function') {
      this._syncAdapter.onResume(this._timeSec);
    }
    this._emit('resume');
    return this.getState();
  };

  ShowClock.prototype.restart = function (autoPlay) {
    var shouldPlay = typeof autoPlay === 'boolean' ? autoPlay : true;
    this._timeSec = 0;
    this._ended = false;
    this._playing = shouldPlay;
    this._lastTickMs = shouldPlay ? this._now() : null;
    if (this._syncAdapter && typeof this._syncAdapter.onRestart === 'function') {
      this._syncAdapter.onRestart(0, shouldPlay);
    }
    this._emit('restart');
    return this.getState();
  };

  ShowClock.prototype.seek = function (targetSec) {
    var clamped = Math.max(0, Math.min(this.durationSec, Number.isFinite(targetSec) ? targetSec : 0));
    this._timeSec = clamped;
    this._ended = clamped >= this.durationSec && !this.loop;
    this._lastTickMs = this._playing ? this._now() : null;
    if (this._syncAdapter && typeof this._syncAdapter.onSeek === 'function') {
      this._syncAdapter.onSeek(this._timeSec, this._playing);
    }
    this._emit('seek');
    return this.getState();
  };

  /**
   * Advances the clock deterministically based on monotonic elapsed time,
   * strictly clamped to maxFrameDeltaSec to prevent runaway jumps.
   * Returns deltaSec actually applied.
   */
  ShowClock.prototype.tick = function (nowMs) {
    if (!this._playing || this._hidden) {
      this._lastTickMs = null;
      return 0;
    }

    var currentMs = typeof nowMs === 'number' ? nowMs : this._now();
    if (this._lastTickMs === null) {
      this._lastTickMs = currentMs;
      return 0;
    }

    var rawDeltaSec = Math.max(0, (currentMs - this._lastTickMs) / 1000);
    this._lastTickMs = currentMs;

    var dt = Math.min(this.maxFrameDeltaSec, rawDeltaSec);
    var nextTime = this._timeSec + dt;

    // Optional bounded drift reconciliation from audio sync adapter
    if (this._syncAdapter && typeof this._syncAdapter.reconcile === 'function') {
      nextTime = this._syncAdapter.reconcile(nextTime, dt);
    }

    if (nextTime >= this.durationSec) {
      if (this.loop) {
        this._timeSec = nextTime % this.durationSec;
        this._ended = false;
        if (this._syncAdapter && typeof this._syncAdapter.onLoop === 'function') {
          this._syncAdapter.onLoop(this._timeSec);
        }
        this._emit('loop');
      } else {
        this._timeSec = this.durationSec;
        this._playing = false;
        this._ended = true;
        this._lastTickMs = null;
        if (this._syncAdapter && typeof this._syncAdapter.onEnd === 'function') {
          this._syncAdapter.onEnd(this._timeSec);
        }
        this._emit('end');
      }
    } else {
      this._timeSec = Math.max(0, nextTime);
    }

    return dt;
  };

  /**
   * Handles browser visibilitychange safely: pauses timeline progression while
   * hidden and resets _lastTickMs on restore so elapsed wall time never causes
   * a jump.
   */
  ShowClock.prototype.setHidden = function (isHidden) {
    var hidden = Boolean(isHidden);
    if (hidden === this._hidden) return;
    this._hidden = hidden;

    if (hidden) {
      this._wasPlayingBeforeHide = this._playing;
      this._lastTickMs = null;
      if (this._syncAdapter && typeof this._syncAdapter.onVisibilityChange === 'function') {
        this._syncAdapter.onVisibilityChange(true, this._wasPlayingBeforeHide, this._timeSec);
      }
      this._emit('hidden');
    } else {
      this._lastTickMs = this._wasPlayingBeforeHide && this._playing ? this._now() : null;
      if (this._syncAdapter && typeof this._syncAdapter.onVisibilityChange === 'function') {
        this._syncAdapter.onVisibilityChange(false, this._wasPlayingBeforeHide, this._timeSec);
      }
      this._wasPlayingBeforeHide = false;
      this._emit('visible');
    }
  };

  ShowClock.prototype.attachVisibilityListener = function () {
    if (!this._doc || this._visibilityHandler) return;
    var self = this;
    this._visibilityHandler = function () {
      self.setHidden(Boolean(self._doc.hidden));
    };
    this._doc.addEventListener('visibilitychange', this._visibilityHandler);
  };

  ShowClock.prototype.detachVisibilityListener = function () {
    if (!this._doc || !this._visibilityHandler) return;
    this._doc.removeEventListener('visibilitychange', this._visibilityHandler);
    this._visibilityHandler = null;
  };

  ShowClock.prototype.destroy = function () {
    this.detachVisibilityListener();
    this._listeners.clear();
    this._syncAdapter = null;
  };

  NS.ShowClock = ShowClock;
})(typeof globalThis !== 'undefined' ? globalThis : window);
