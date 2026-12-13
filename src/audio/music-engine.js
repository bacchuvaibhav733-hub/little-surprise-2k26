/* Birthday Drone Show — Local Music Engine
 * - Uses FileReader.readAsArrayBuffer() + AudioContext.decodeAudioData() for
 *   strict offline / direct file:// compatibility (zero network uploads).
 * - Creates a fresh one-shot AudioBufferSourceNode on EVERY play/resume/seek.
 * - Never reuses a started AudioBufferSourceNode.
 * - Routes strictly through AudioGraph.musicGainBus (independent of SFX bus).
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function MusicEngine(audioGraph, options) {
    var opts = options || {};
    var cfg = (NS.Config && NS.Config.audio) || {};

    this.graph = audioGraph;
    this._supportedExts = opts.supportedExtensions || cfg.supportedAudioExtensions || ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.webm', '.flac'];

    this._buffer = null;
    this._fileName = '';
    this._source = null;
    this._playing = false;
    this._startedAtCtxTime = 0;
    this._startOffsetSec = 0;
    this._pausedOffsetSec = 0;
    this._lastError = null;
    this._listeners = new Set();
    this._nodeCreateCount = 0;
    this._nodeCleanupCount = 0;
  }

  MusicEngine.prototype.onChange = function (fn) {
    if (typeof fn !== 'function') return function () {};
    this._listeners.add(fn);
    var self = this;
    return function () {
      self._listeners.delete(fn);
    };
  };

  MusicEngine.prototype._emit = function (event, detail) {
    var state = this.getState();
    state.event = event;
    if (detail) state.detail = detail;
    this._listeners.forEach(function (fn) {
      fn(state);
    });
  };

  MusicEngine.prototype.isSupportedFile = function (file) {
    if (!file) return false;
    if (file.type && file.type.indexOf('audio/') === 0) return true;
    var name = String(file.name || '').toLowerCase();
    for (var i = 0; i < this._supportedExts.length; i++) {
      if (name.endsWith(this._supportedExts[i])) return true;
    }
    return false;
  };

  MusicEngine.prototype.loadFile = function (file) {
    var self = this;
    this._lastError = null;

    if (!file) {
      this._lastError = 'No audio file selected.';
      this._emit('error', this._lastError);
      return Promise.reject(new Error(this._lastError));
    }

    if (!this.isSupportedFile(file)) {
      this._lastError = 'Unsupported audio format: ' + (file.name || 'unknown') + '. Try MP3, WAV, OGG, or M4A.';
      this._emit('error', this._lastError);
      return Promise.reject(new Error(this._lastError));
    }

    var ctx = this.graph.ensureContext();
    if (!ctx) {
      this._lastError = 'Web Audio API is unavailable in this browser.';
      this._emit('error', this._lastError);
      return Promise.reject(new Error(this._lastError));
    }

    this._emit('loading', file.name || 'audio file');

    return this._readFileAsArrayBuffer(file)
      .then(function (arrayBuffer) {
        return new Promise(function (resolve, reject) {
          var settled = false;
          var ok = function (decoded) {
            if (!settled) { settled = true; resolve(decoded); }
          };
          var fail = function (err) {
            if (!settled) { settled = true; reject(err || new Error('Could not decode audio file.')); }
          };
          var maybePromise = ctx.decodeAudioData(arrayBuffer, ok, fail);
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise.then(ok, fail);
          }
        });
      })
      .then(function (decodedBuffer) {
        self.stop();
        self._buffer = decodedBuffer;
        self._fileName = file.name || 'Local Audio';
        self._pausedOffsetSec = 0;
        self._startOffsetSec = 0;
        self._lastError = null;
        self._emit('loaded', self._fileName);
        return self.getState();
      })
      .catch(function (err) {
        self._lastError = 'Failed to decode "' + (file.name || 'audio file') + '": ' + (err && err.message ? err.message : 'corrupt or unsupported file');
        self._emit('error', self._lastError);
        return Promise.reject(new Error(self._lastError));
      });
  };

  MusicEngine.prototype._readFileAsArrayBuffer = function (file) {
    if (typeof file.arrayBuffer === 'function') {
      return file.arrayBuffer();
    }
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('Could not read local audio file.')); };
      reader.readAsArrayBuffer(file);
    });
  };

  /**
   * Decodes a local embedded data URL (used for CORS-free file:// default BGM mix).
   */
  MusicEngine.prototype.loadFromDataUrl = function (dataUrl, fileName) {
    var self = this;
    this._lastError = null;
    if (typeof dataUrl !== 'string' || dataUrl.indexOf('data:audio/') !== 0) {
      this._lastError = 'Invalid embedded audio data URL.';
      this._emit('error', this._lastError);
      return Promise.reject(new Error(this._lastError));
    }
    var ctx = this.graph.ensureContext();
    if (!ctx) {
      this._lastError = 'Web Audio API is unavailable in this browser.';
      this._emit('error', this._lastError);
      return Promise.reject(new Error(this._lastError));
    }
    var commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) {
      return Promise.reject(new Error('Malformed audio data URL.'));
    }
    var binary = global.atob(dataUrl.slice(commaIdx + 1));
    var len = binary.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Promise(function (resolve, reject) {
      var settled = false;
      var ok = function (decoded) {
        if (!settled) { settled = true; resolve(decoded); }
      };
      var fail = function (err) {
        if (!settled) { settled = true; reject(err || new Error('Could not decode embedded audio.')); }
      };
      var maybePromise = ctx.decodeAudioData(bytes.buffer, ok, fail);
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(ok, fail);
      }
    }).then(function (decodedBuffer) {
      self.stop();
      self._buffer = decodedBuffer;
      self._fileName = fileName || 'birthday_show_mix_68s.mp3';
      self._pausedOffsetSec = 0;
      self._startOffsetSec = 0;
      self._lastError = null;
      self._emit('loaded', self._fileName);
      return self.getState();
    });
  };

  MusicEngine.prototype._cleanupSource = function (sourceNode, stopNode) {
    if (!sourceNode) return;
    sourceNode.onended = null;
    if (stopNode) {
      try { sourceNode.stop(); } catch (e) {}
    }
    try { sourceNode.disconnect(); } catch (e) {}
    this._nodeCleanupCount++;
    if (this._source === sourceNode) {
      this._source = null;
    }
  };

  MusicEngine.prototype.hasTrack = function () {
    return Boolean(this._buffer);
  };

  MusicEngine.prototype.getDuration = function () {
    return this._buffer ? this._buffer.duration : 0;
  };

  MusicEngine.prototype.isPlaying = function () {
    return this._playing;
  };

  MusicEngine.prototype.getPlaybackTime = function () {
    if (!this._buffer) return 0;
    if (!this._playing || !this.graph.ctx) return this._pausedOffsetSec;
    var elapsed = Math.max(0, this.graph.ctx.currentTime - this._startedAtCtxTime);
    return Math.min(this._buffer.duration, this._startOffsetSec + elapsed);
  };

  /**
   * Starts playback at offsetSec using a BRAND NEW one-shot AudioBufferSourceNode.
   */
  MusicEngine.prototype.playAt = function (offsetSec) {
    if (!this._buffer) return false;
    var ctx = this.graph.ensureContext();
    if (!ctx || !this.graph.musicGainBus) return false;

    var dur = this._buffer.duration;
    var safeOffset = Math.max(0, Math.min(dur, Number.isFinite(offsetSec) ? offsetSec : this._pausedOffsetSec));

    if (this._source) {
      this._cleanupSource(this._source, true);
    }

    if (safeOffset >= dur) {
      this._playing = false;
      this._pausedOffsetSec = dur;
      this._emit('ended');
      return false;
    }

    // Fresh one-shot node — NEVER reused
    var source = ctx.createBufferSource();
    source.buffer = this._buffer;
    source.connect(this.graph.musicGainBus);
    this._nodeCreateCount++;

    var self = this;
    source.onended = function () {
      var wasCurrent = self._source === source;
      self._cleanupSource(source, false);
      if (wasCurrent && self._playing) {
        self._playing = false;
        self._pausedOffsetSec = dur;
        self._emit('ended');
      }
    };

    this._source = source;
    this._startOffsetSec = safeOffset;
    this._startedAtCtxTime = ctx.currentTime || 0;
    this._pausedOffsetSec = safeOffset;
    this._playing = true;

    source.start(this._startedAtCtxTime, safeOffset);
    this._emit('play');
    return true;
  };

  MusicEngine.prototype.pause = function (atOffsetSec) {
    if (!this._playing && this._source === null) {
      if (typeof atOffsetSec === 'number' && Number.isFinite(atOffsetSec)) {
        this._pausedOffsetSec = Math.max(0, Math.min(this.getDuration(), atOffsetSec));
      }
      return;
    }
    var currentPos = typeof atOffsetSec === 'number' && Number.isFinite(atOffsetSec)
      ? Math.max(0, Math.min(this.getDuration(), atOffsetSec))
      : this.getPlaybackTime();

    this._playing = false;
    this._pausedOffsetSec = currentPos;
    if (this._source) {
      this._cleanupSource(this._source, true);
    }
    this._emit('pause');
  };

  MusicEngine.prototype.seek = function (offsetSec, keepPlaying) {
    var clamped = Math.max(0, Math.min(this.getDuration(), Number.isFinite(offsetSec) ? offsetSec : 0));
    var shouldPlay = typeof keepPlaying === 'boolean' ? keepPlaying : this._playing;
    this._pausedOffsetSec = clamped;
    if (shouldPlay && this._buffer) {
      this.playAt(clamped);
    } else if (this._source) {
      this._cleanupSource(this._source, true);
      this._playing = false;
      this._emit('seek');
    } else {
      this._emit('seek');
    }
  };

  MusicEngine.prototype.stop = function () {
    this._playing = false;
    this._pausedOffsetSec = 0;
    this._startOffsetSec = 0;
    if (this._source) {
      this._cleanupSource(this._source, true);
    }
    this._emit('stop');
  };

  MusicEngine.prototype.setVolume = function (volume) {
    return this.graph.setMusicVolume(volume);
  };

  MusicEngine.prototype.setMuted = function (muted) {
    return this.graph.setMusicMuted(muted);
  };

  MusicEngine.prototype.unload = function () {
    this.stop();
    this._buffer = null;
    this._fileName = '';
    this._lastError = null;
    this._emit('unloaded');
  };

  MusicEngine.prototype.getState = function () {
    return {
      hasTrack: this.hasTrack(),
      fileName: this._fileName,
      durationSec: this.getDuration(),
      playbackTimeSec: this.getPlaybackTime(),
      playing: this._playing,
      volume: this.graph.getState().musicVolume,
      muted: this.graph.getState().musicMuted,
      error: this._lastError,
      nodesCreated: this._nodeCreateCount,
      nodesCleaned: this._nodeCleanupCount,
      hasActiveSource: Boolean(this._source)
    };
  };

  MusicEngine.prototype.destroy = function () {
    this.unload();
    this._listeners.clear();
  };

  NS.MusicEngine = MusicEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
