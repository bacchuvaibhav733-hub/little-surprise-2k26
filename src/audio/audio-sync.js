/* Birthday Drone Show — Audio Synchronization Interface
 * Single-clock contract:
 * - ShowClock is the SOLE owner of show timeline state.
 * - MusicEngine reports actual audio playback time via getPlaybackTime().
 * - AudioSync performs bounded drift reconciliation without creating a second clock.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function AudioSync(options) {
    var opts = options || {};
    var cfg = (NS.Config && NS.Config.audio) || {};

    this.musicEngine = opts.musicEngine || null;
    this.sfxEngine = opts.sfxEngine || null;
    this.audioGraph = opts.audioGraph || null;

    this.softThresholdSec = typeof opts.driftSoftThresholdSec === 'number'
      ? opts.driftSoftThresholdSec
      : (cfg.driftSoftThresholdSec != null ? cfg.driftSoftThresholdSec : 0.04);
    this.hardThresholdSec = typeof opts.driftHardThresholdSec === 'number'
      ? opts.driftHardThresholdSec
      : (cfg.driftHardThresholdSec != null ? cfg.driftHardThresholdSec : 0.35);
    this.correctionRate = typeof opts.driftCorrectionRate === 'number'
      ? opts.driftCorrectionRate
      : (cfg.driftCorrectionRate != null ? cfg.driftCorrectionRate : 0.25);

    this.lastDriftSec = 0;
    this.lastCorrectionType = 'none';
    this.correctionCount = 0;
  }

  AudioSync.prototype.attachEngines = function (engines) {
    if (!engines) return;
    if (engines.musicEngine !== undefined) this.musicEngine = engines.musicEngine;
    if (engines.sfxEngine !== undefined) this.sfxEngine = engines.sfxEngine;
    if (engines.audioGraph !== undefined) this.audioGraph = engines.audioGraph;
  };

  AudioSync.prototype.onPlay = function (timeSec) {
    if (this.audioGraph) {
      this.audioGraph.resumeContext('show-play');
    }
    if (this.musicEngine && this.musicEngine.hasTrack()) {
      this.musicEngine.playAt(timeSec);
    }
  };

  AudioSync.prototype.onPause = function (timeSec) {
    if (this.musicEngine && this.musicEngine.hasTrack()) {
      this.musicEngine.pause(timeSec);
    }
    if (this.sfxEngine) {
      this.sfxEngine.stopAllActive('show-pause');
    }
    if (this.audioGraph) {
      this.audioGraph.suspendContext('global-pause');
    }
  };

  AudioSync.prototype.onResume = function (timeSec) {
    if (this.audioGraph) {
      this.audioGraph.resumeContext('show-resume');
    }
    if (this.musicEngine && this.musicEngine.hasTrack()) {
      this.musicEngine.playAt(timeSec);
    }
  };

  AudioSync.prototype.onRestart = function (timeSec, shouldPlay) {
    if (this.sfxEngine) {
      this.sfxEngine.stopAllActive('show-restart');
    }
    if (this.musicEngine && this.musicEngine.hasTrack()) {
      if (shouldPlay) {
        if (this.audioGraph) this.audioGraph.resumeContext('show-restart');
        this.musicEngine.playAt(timeSec);
      } else {
        this.musicEngine.pause(timeSec);
      }
    }
  };

  AudioSync.prototype.onSeek = function (timeSec, isPlaying) {
    if (this.sfxEngine) {
      this.sfxEngine.stopAllActive('show-seek');
    }
    if (this.musicEngine && this.musicEngine.hasTrack()) {
      this.musicEngine.seek(timeSec, isPlaying);
    }
    this.lastDriftSec = 0;
    this.lastCorrectionType = 'seek';
  };

  AudioSync.prototype.onLoop = function (timeSec) {
    if (this.musicEngine && this.musicEngine.hasTrack()) {
      this.musicEngine.playAt(timeSec);
    }
  };

  AudioSync.prototype.onEnd = function () {
    if (this.musicEngine && this.musicEngine.hasTrack()) {
      this.musicEngine.stop();
    }
    if (this.sfxEngine) {
      this.sfxEngine.stopAllActive('show-end');
    }
  };

  AudioSync.prototype.onVisibilityChange = function (isHidden, wasPlayingBeforeHide, timeSec) {
    if (isHidden) {
      if (this.musicEngine && this.musicEngine.hasTrack() && wasPlayingBeforeHide) {
        this.musicEngine.pause(timeSec);
      }
      if (this.sfxEngine) {
        this.sfxEngine.stopAllActive('tab-hidden');
      }
      if (this.audioGraph) {
        this.audioGraph.suspendContext('tab-hidden');
      }
    } else if (wasPlayingBeforeHide) {
      if (this.audioGraph) {
        this.audioGraph.resumeContext('tab-visible');
      }
      if (this.musicEngine && this.musicEngine.hasTrack()) {
        this.musicEngine.playAt(timeSec);
      }
    }
  };

  /**
   * Bounded drift reconciliation called by ShowClock.tick().
   * Returns reconciled show time without running an independent clock.
   */
  AudioSync.prototype.reconcile = function (proposedTimeSec) {
    if (!this.musicEngine || !this.musicEngine.hasTrack() || !this.musicEngine.isPlaying()) {
      this.lastDriftSec = 0;
      this.lastCorrectionType = 'free-run';
      return proposedTimeSec;
    }

    var audioTime = this.musicEngine.getPlaybackTime();
    if (!Number.isFinite(audioTime)) {
      this.lastDriftSec = 0;
      this.lastCorrectionType = 'unavailable';
      return proposedTimeSec;
    }

    // Only reconcile inside the loaded track duration
    var trackDuration = this.musicEngine.getDuration();
    if (trackDuration > 0 && proposedTimeSec > trackDuration) {
      this.lastDriftSec = 0;
      this.lastCorrectionType = 'past-track-end';
      return proposedTimeSec;
    }

    var drift = audioTime - proposedTimeSec;
    var absDrift = Math.abs(drift);
    this.lastDriftSec = drift;

    if (absDrift <= this.softThresholdSec) {
      this.lastCorrectionType = 'locked';
      return proposedTimeSec;
    }

    this.correctionCount++;
    if (absDrift > this.hardThresholdSec) {
      this.lastCorrectionType = 'hard-snap';
      return Math.max(0, audioTime);
    }

    this.lastCorrectionType = 'soft-nudge';
    return Math.max(0, proposedTimeSec + drift * this.correctionRate);
  };

  AudioSync.prototype.getDiagnostics = function () {
    return {
      lastDriftSec: this.lastDriftSec,
      lastCorrectionType: this.lastCorrectionType,
      correctionCount: this.correctionCount,
      softThresholdSec: this.softThresholdSec,
      hardThresholdSec: this.hardThresholdSec
    };
  };

  NS.AudioSync = AudioSync;
})(typeof globalThis !== 'undefined' ? globalThis : window);
