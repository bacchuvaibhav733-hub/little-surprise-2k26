/* Birthday Drone Show — Shared Audio Graph Manager
 * Graph:
 *   Music source ──► musicGainBus ──┐
 *                                   ├──► masterCompressor ──► destination
 *   SFX sources  ──► sfxGainBus   ──┘
 *
 * Rules:
 * - Independent mute/volume changes act ONLY on the target gain bus.
 * - Never suspend the shared AudioContext when muting only music or SFX.
 * - Reserve suspend() strictly for hidden-tab lifecycle or full global pause.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function AudioGraph(options) {
    var opts = options || {};
    var cfg = (NS.Config && NS.Config.audio) || {};

    this._AudioContextCtor =
      opts.AudioContextCtor ||
      global.AudioContext ||
      global.webkitAudioContext ||
      null;

    this._cfg = cfg;
    this.ctx = null;
    this.musicGainBus = null;
    this.sfxGainBus = null;
    this.masterCompressor = null;

    this._musicVolume = typeof opts.musicVolume === 'number' ? opts.musicVolume : (cfg.musicDefaultVolume != null ? cfg.musicDefaultVolume : 0.7);
    this._sfxVolume = typeof opts.sfxVolume === 'number' ? opts.sfxVolume : (cfg.sfxDefaultVolume != null ? cfg.sfxDefaultVolume : 0.75);
    this._musicMuted = Boolean(cfg.musicMutedByDefault);
    this._sfxMuted = Boolean(cfg.sfxMutedByDefault);
    this._statusListeners = new Set();
  }

  AudioGraph.prototype.onStatusChange = function (fn) {
    if (typeof fn !== 'function') return function () {};
    this._statusListeners.add(fn);
    var self = this;
    return function () {
      self._statusListeners.delete(fn);
    };
  };

  AudioGraph.prototype._emitStatus = function (event, detail) {
    var state = this.getState();
    state.event = event;
    if (detail) state.detail = detail;
    this._statusListeners.forEach(function (fn) {
      fn(state);
    });
  };

  AudioGraph.prototype.isSupported = function () {
    return typeof this._AudioContextCtor === 'function';
  };

  AudioGraph.prototype.ensureContext = function () {
    if (this.ctx) return this.ctx;
    if (!this.isSupported()) {
      this._emitStatus('unsupported', 'Web Audio API is not supported in this browser.');
      return null;
    }

    var ctx = new this._AudioContextCtor();
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = this._cfg.compressorThresholdDb != null ? this._cfg.compressorThresholdDb : -16;
    comp.knee.value = this._cfg.compressorKneeDb != null ? this._cfg.compressorKneeDb : 12;
    comp.ratio.value = this._cfg.compressorRatio != null ? this._cfg.compressorRatio : 6;
    comp.attack.value = this._cfg.compressorAttackSec != null ? this._cfg.compressorAttackSec : 0.003;
    comp.release.value = this._cfg.compressorReleaseSec != null ? this._cfg.compressorReleaseSec : 0.25;
    comp.connect(ctx.destination);

    var musicBus = ctx.createGain();
    musicBus.gain.value = this._musicMuted ? 0 : this._musicVolume;
    musicBus.connect(comp);

    var sfxBus = ctx.createGain();
    sfxBus.gain.value = this._sfxMuted ? 0 : this._sfxVolume;
    sfxBus.connect(comp);

    this.ctx = ctx;
    this.masterCompressor = comp;
    this.musicGainBus = musicBus;
    this.sfxGainBus = sfxBus;

    this._emitStatus('initialized');
    return ctx;
  };

  AudioGraph.prototype.unlock = function () {
    var ctx = this.ensureContext();
    if (!ctx) return Promise.resolve(false);
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      var self = this;
      return Promise.resolve(ctx.resume())
        .then(function () {
          self._emitStatus('resumed');
          return ctx.state === 'running';
        })
        .catch(function (err) {
          self._emitStatus('autoplay-blocked', err ? String(err.message || err) : 'Autoplay blocked');
          return false;
        });
    }
    return Promise.resolve(ctx.state === 'running');
  };

  /**
   * Whole-context suspension reserved strictly for global pause or hidden tab.
   * Do NOT call this when muting only music or only SFX.
   */
  AudioGraph.prototype.suspendContext = function (reason) {
    if (!this.ctx || this.ctx.state !== 'running' || typeof this.ctx.suspend !== 'function') {
      return Promise.resolve(false);
    }
    var self = this;
    return Promise.resolve(this.ctx.suspend())
      .then(function () {
        self._emitStatus('suspended', reason || 'global-pause');
        return true;
      })
      .catch(function () {
        return false;
      });
  };

  AudioGraph.prototype.resumeContext = function (reason) {
    if (!this.ctx || this.ctx.state !== 'suspended' || typeof this.ctx.resume !== 'function') {
      return Promise.resolve(this.ctx ? this.ctx.state === 'running' : false);
    }
    var self = this;
    return Promise.resolve(this.ctx.resume())
      .then(function () {
        self._emitStatus('resumed', reason || 'global-resume');
        return true;
      })
      .catch(function (err) {
        self._emitStatus('autoplay-blocked', err ? String(err.message || err) : 'Resume blocked');
        return false;
      });
  };

  AudioGraph.prototype._applyGain = function (gainNode, targetValue, immediate) {
    if (!gainNode || !this.ctx) return;
    var param = gainNode.gain;
    var now = this.ctx.currentTime || 0;
    var rampSec = immediate ? 0 : (this._cfg.muteRampSec != null ? this._cfg.muteRampSec : 0.015);
    if (typeof param.cancelScheduledValues === 'function') {
      param.cancelScheduledValues(now);
    }
    if (rampSec <= 0 || typeof param.linearRampToValueAtTime !== 'function') {
      if (typeof param.setValueAtTime === 'function') {
        param.setValueAtTime(targetValue, now);
      }
      param.value = targetValue;
      return;
    }
    if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(typeof param.value === 'number' ? param.value : targetValue, now);
    }
    param.linearRampToValueAtTime(targetValue, now + rampSec);
    param.value = targetValue;
  };

  AudioGraph.prototype.setMusicVolume = function (volume) {
    var clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
    this._musicVolume = clamped;
    if (!this._musicMuted) {
      this._applyGain(this.musicGainBus, clamped, false);
    }
    this._emitStatus('music-volume');
    return clamped;
  };

  AudioGraph.prototype.setSfxVolume = function (volume) {
    var clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
    this._sfxVolume = clamped;
    if (!this._sfxMuted) {
      this._applyGain(this.sfxGainBus, clamped, false);
    }
    this._emitStatus('sfx-volume');
    return clamped;
  };

  AudioGraph.prototype.setMusicMuted = function (muted) {
    this._musicMuted = Boolean(muted);
    // Acts ONLY on musicGainBus; never suspends shared AudioContext.
    this._applyGain(this.musicGainBus, this._musicMuted ? 0 : this._musicVolume, true);
    this._emitStatus('music-mute');
    return this._musicMuted;
  };

  AudioGraph.prototype.setSfxMuted = function (muted) {
    this._sfxMuted = Boolean(muted);
    // Acts ONLY on sfxGainBus; never suspends shared AudioContext.
    this._applyGain(this.sfxGainBus, this._sfxMuted ? 0 : this._sfxVolume, true);
    this._emitStatus('sfx-mute');
    return this._sfxMuted;
  };

  AudioGraph.prototype.getState = function () {
    return {
      supported: this.isSupported(),
      contextState: this.ctx ? this.ctx.state : 'uninitialized',
      musicVolume: this._musicVolume,
      sfxVolume: this._sfxVolume,
      musicMuted: this._musicMuted,
      sfxMuted: this._sfxMuted,
      hasMusicBus: Boolean(this.musicGainBus),
      hasSfxBus: Boolean(this.sfxGainBus),
      hasCompressor: Boolean(this.masterCompressor)
    };
  };

  AudioGraph.prototype.destroy = function () {
    if (this.musicGainBus) {
      try { this.musicGainBus.disconnect(); } catch (e) {}
    }
    if (this.sfxGainBus) {
      try { this.sfxGainBus.disconnect(); } catch (e) {}
    }
    if (this.masterCompressor) {
      try { this.masterCompressor.disconnect(); } catch (e) {}
    }
    if (this.ctx && typeof this.ctx.close === 'function') {
      try { this.ctx.close(); } catch (e) {}
    }
    this.ctx = null;
    this.musicGainBus = null;
    this.sfxGainBus = null;
    this.masterCompressor = null;
    this._statusListeners.clear();
  };

  NS.AudioGraph = AudioGraph;
})(typeof globalThis !== 'undefined' ? globalThis : window);
