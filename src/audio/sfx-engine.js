/* Birthday Drone Show — Voice-Capped Procedural Fireworks SFX Engine
 * - Routes strictly through AudioGraph.sfxGainBus (independent of music bus).
 * - Enforces strict maxVoices limit across active one-shot sources.
 * - Disconnects and cleans up every node in onended (or immediate stop/eviction).
 * - Never reuses one-shot AudioBufferSourceNodes or OscillatorNodes.
 * - Immediate SFX mute: ramps ONLY sfxGainBus to 0 and stops/disconnects all
 *   active SFX voices immediately WITHOUT suspending the shared AudioContext.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function SfxEngine(audioGraph, options) {
    var opts = options || {};
    var cfg = (NS.Config && NS.Config.audio) || {};

    this.graph = audioGraph;
    this.maxVoices = typeof opts.maxVoices === 'number'
      ? Math.max(1, opts.maxVoices)
      : (cfg.maxSfxVoices != null ? cfg.maxSfxVoices : 16);

    this._noiseBuffer = null;
    this._crackleBuffer = null;
    this._activeVoices = [];
    this._rng = opts.rng || (NS.createRng ? NS.createRng(20261213) : { next: Math.random });

    this.stats = {
      created: 0,
      cleaned: 0,
      evicted: 0,
      mutedDrops: 0,
      peakActive: 0
    };
  }

  SfxEngine.prototype._ensureBuffers = function () {
    var ctx = this.graph.ensureContext();
    if (!ctx) return null;
    var sr = ctx.sampleRate || 44100;

    if (!this._noiseBuffer) {
      var nLen = Math.max(1, Math.floor(sr * 2));
      var nBuf = ctx.createBuffer(1, nLen, sr);
      var nData = nBuf.getChannelData(0);
      for (var i = 0; i < nLen; i++) {
        nData[i] = this._rng.next() * 2 - 1;
      }
      this._noiseBuffer = nBuf;
    }

    // Prebuilt sparse crackle buffer replaces 26-56 separate source nodes per willow!
    if (!this._crackleBuffer) {
      var cLen = Math.max(1, Math.floor(sr * 1.1));
      var cBuf = ctx.createBuffer(1, cLen, sr);
      var cData = cBuf.getChannelData(0);
      var pops = 38;
      for (var p = 0; p < pops; p++) {
        var pos = Math.floor(this._rng.next() * (cLen - 200));
        var popLen = Math.floor(sr * (0.008 + this._rng.next() * 0.016));
        var amp = 0.28 + this._rng.next() * 0.45;
        for (var j = 0; j < popLen && pos + j < cLen; j++) {
          var env = Math.exp(-j / Math.max(1, popLen * 0.22));
          cData[pos + j] += (this._rng.next() * 2 - 1) * amp * env;
        }
      }
      this._crackleBuffer = cBuf;
    }

    return ctx;
  };

  SfxEngine.prototype._registerVoice = function (entry) {
    // Enforce strict maxVoices by evicting the oldest voice first
    while (this._activeVoices.length >= this.maxVoices) {
      var oldest = this._activeVoices.shift();
      this._disposeVoice(oldest, true, true);
    }

    this._activeVoices.push(entry);
    this.stats.created++;
    if (this._activeVoices.length > this.stats.peakActive) {
      this.stats.peakActive = this._activeVoices.length;
    }

    var self = this;
    entry.source.onended = function () {
      self._removeVoice(entry);
      self._disposeVoice(entry, false, false);
    };
  };

  SfxEngine.prototype._removeVoice = function (entry) {
    var idx = this._activeVoices.indexOf(entry);
    if (idx !== -1) {
      this._activeVoices.splice(idx, 1);
    }
  };

  SfxEngine.prototype._disposeVoice = function (entry, stopNode, evicted) {
    if (!entry || entry.disposed) return;
    entry.disposed = true;
    entry.source.onended = null;

    if (stopNode) {
      try { entry.source.stop(); } catch (e) {}
    }
    for (var i = 0; i < entry.nodes.length; i++) {
      try { entry.nodes[i].disconnect(); } catch (e) {}
    }

    this.stats.cleaned++;
    if (evicted) {
      this.stats.evicted++;
    }
  };

  SfxEngine.prototype._makePanner = function (ctx, normX) {
    if (typeof ctx.createStereoPanner === 'function') {
      var pan = ctx.createStereoPanner();
      var x = Number.isFinite(normX) ? normX : 0.5;
      pan.pan.value = Math.max(-0.95, Math.min(0.95, x * 2 - 1));
      pan.connect(this.graph.sfxGainBus);
      return pan;
    }
    return this.graph.sfxGainBus;
  };

  SfxEngine.prototype._playNoiseLayer = function (ctx, buffer, filterType, f0, f1, startAt, dur, vol, normX) {
    var src = ctx.createBufferSource();
    src.buffer = buffer;

    var filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(f0, startAt);
    if (f1 !== f0) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, f1), startAt + dur);
    }

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0005, vol), startAt);
    gain.gain.exponentialRampToValueAtTime(0.0005, startAt + dur);

    var pan = this._makePanner(ctx, normX);
    var nodes = [src, filter, gain];
    src.connect(filter);
    filter.connect(gain);
    gain.connect(pan);
    if (pan !== this.graph.sfxGainBus) {
      nodes.push(pan);
    }

    var entry = { source: src, nodes: nodes, disposed: false };
    this._registerVoice(entry);
    src.start(startAt, 0, dur + 0.02);
    return entry;
  };

  SfxEngine.prototype._playSineLayer = function (ctx, f0, f1, startAt, dur, vol, normX) {
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, startAt);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), startAt + dur);

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0005, vol), startAt);
    gain.gain.exponentialRampToValueAtTime(0.0005, startAt + dur);

    var pan = this._makePanner(ctx, normX);
    var nodes = [osc, gain];
    osc.connect(gain);
    gain.connect(pan);
    if (pan !== this.graph.sfxGainBus) {
      nodes.push(pan);
    }

    var entry = { source: osc, nodes: nodes, disposed: false };
    this._registerVoice(entry);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.02);
    return entry;
  };

  SfxEngine.prototype.canPlay = function () {
    var gs = this.graph.getState();
    return !gs.sfxMuted && Boolean(this.graph.ctx) && this.graph.ctx.state === 'running';
  };

  SfxEngine.prototype.playLaunch = function (normX, durationSec) {
    var gs = this.graph.getState();
    if (gs.sfxMuted) {
      this.stats.mutedDrops++;
      return 0;
    }
    var ctx = this._ensureBuffers();
    if (!ctx || ctx.state !== 'running') return 0;

    var dur = Math.max(0.25, Number.isFinite(durationSec) ? durationSec : 1.0);
    var now = ctx.currentTime || 0;
    var count = 0;

    this._playNoiseLayer(ctx, this._noiseBuffer, 'bandpass', 2500, 5000, now, dur, 0.06, normX);
    count++;

    if (this._rng.next() < 0.6) {
      this._playSineLayer(ctx, 720 + this._rng.next() * 260, 1850 + this._rng.next() * 750, now, dur, 0.04, normX);
      count++;
    }
    return count;
  };

  SfxEngine.prototype.playBurst = function (normX, normY, isWillow) {
    var gs = this.graph.getState();
    if (gs.sfxMuted) {
      this.stats.mutedDrops++;
      return 0;
    }
    var ctx = this._ensureBuffers();
    if (!ctx || ctx.state !== 'running') return 0;

    var x = Number.isFinite(normX) ? normX : 0.5;
    var y = Number.isFinite(normY) ? normY : 0.4;
    var dist = Math.max(0, Math.min(1, 0.25 + (1 - y) * 0.45 + Math.abs(x - 0.5) * 0.3));
    var t0 = (ctx.currentTime || 0) + 0.03 + dist * 0.14;
    var atten = 1 - dist * 0.4;
    var count = 0;

    // 1) Low sine thump
    this._playSineLayer(ctx, 95, 38, t0, 0.45, 0.42 * atten, x);
    count++;

    // 2) Low-pass rumble
    this._playNoiseLayer(ctx, this._noiseBuffer, 'lowpass', 1200, 160, t0, 1.35, 0.32 * atten, x);
    count++;

    // 3) High-pass crack
    this._playNoiseLayer(ctx, this._noiseBuffer, 'highpass', 1900, 1900, t0, 0.12, 0.28 * atten, x);
    count++;

    // 4) Single prebuilt crackle buffer (replaces dozens of nodes per willow)
    if (isWillow || this._rng.next() < 0.4) {
      this._playNoiseLayer(ctx, this._crackleBuffer, 'highpass', 2600, 2600, t0 + (isWillow ? 0.55 : 0.35), 1.0, 0.24 * atten, x);
      count++;
    }

    return count;
  };

  /**
   * Stops and disconnects every active SFX voice immediately.
   * Does NOT suspend the shared AudioContext.
   */
  SfxEngine.prototype.stopAllActive = function () {
    while (this._activeVoices.length > 0) {
      var voice = this._activeVoices.pop();
      this._disposeVoice(voice, true, false);
    }
  };

  SfxEngine.prototype.setVolume = function (volume) {
    return this.graph.setSfxVolume(volume);
  };

  /**
   * Immediate SFX mute:
   * - Ramps only sfxGainBus to 0
   * - Stops and disconnects all active SFX voices immediately
   * - NEVER suspends the shared AudioContext
   */
  SfxEngine.prototype.setMuted = function (muted) {
    var result = this.graph.setSfxMuted(muted);
    if (result) {
      this.stopAllActive();
    }
    return result;
  };

  SfxEngine.prototype.getActiveVoiceCount = function () {
    return this._activeVoices.length;
  };

  SfxEngine.prototype.getState = function () {
    var gs = this.graph.getState();
    return {
      activeVoices: this._activeVoices.length,
      maxVoices: this.maxVoices,
      volume: gs.sfxVolume,
      muted: gs.sfxMuted,
      stats: Object.assign({}, this.stats)
    };
  };

  SfxEngine.prototype.destroy = function () {
    this.stopAllActive();
    this._noiseBuffer = null;
    this._crackleBuffer = null;
  };

  NS.SfxEngine = SfxEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
