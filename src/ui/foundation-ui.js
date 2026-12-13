/* Birthday Drone Show — Stage 3 UI Controller (preserves all Stage 2 controls) */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function FoundationUI(deps) {
    this.clock = deps.clock;
    this.audioGraph = deps.audioGraph;
    this.musicEngine = deps.musicEngine;
    this.sfxEngine = deps.sfxEngine;
    this.audioSync = deps.audioSync;
    this.choreographer = deps.choreographer;
    this.portraitCache = deps.portraitCache;
    this.config = deps.config || NS.Config;

    this._isScrubbing = false;
    this._currentPhoto = null;
    this._currentPhotoId = null;
    this._dragDepth = 0;

    this.el = {
      finaleLabel: document.getElementById('finale-label'),
      particleCountBadge: document.getElementById('particle-count-badge'),
      clockBadge: document.getElementById('clock-state-badge'),
      timeCurrent: document.getElementById('time-current'),
      timeDuration: document.getElementById('time-duration'),
      sceneLabel: document.getElementById('scene-label'),
      seekSlider: document.getElementById('seek-slider'),
      btnStart: document.getElementById('btn-start'),
      btnPauseResume: document.getElementById('btn-pause-resume'),
      btnRestart: document.getElementById('btn-restart'),
      btnJumpFinale: document.getElementById('btn-jump-finale'),
      photoBadge: document.getElementById('portrait-status-badge'),
      photoFile: document.getElementById('photo-file'),
      photoFileName: document.getElementById('photo-file-name'),
      tierSelect: document.getElementById('tier-select'),
      customTextInput: document.getElementById('custom-text-input'),
      cropZoom: document.getElementById('crop-zoom'),
      cropZoomLabel: document.getElementById('crop-zoom-label'),
      cropFocusY: document.getElementById('crop-focus-y'),
      cropFocusYLabel: document.getElementById('crop-focus-y-label'),
      portraitWarnings: document.getElementById('portrait-warnings'),
      dropOverlay: document.getElementById('drop-overlay'),
      musicBadge: document.getElementById('music-status-badge'),
      musicFile: document.getElementById('music-file'),
      musicFileName: document.getElementById('music-file-name'),
      musicVolume: document.getElementById('music-volume'),
      musicVolLabel: document.getElementById('music-vol-label'),
      btnMusicMute: document.getElementById('btn-music-mute'),
      btnMusicUnload: document.getElementById('btn-music-unload'),
      sfxVoiceBadge: document.getElementById('sfx-voice-badge'),
      sfxVolume: document.getElementById('sfx-volume'),
      sfxVolLabel: document.getElementById('sfx-vol-label'),
      btnSfxMute: document.getElementById('btn-sfx-mute'),
      btnSfxLaunch: document.getElementById('btn-sfx-launch'),
      btnSfxBurst: document.getElementById('btn-sfx-burst'),
      btnSfxWillow: document.getElementById('btn-sfx-willow'),
      diagContext: document.getElementById('diag-context'),
      diagSync: document.getElementById('diag-sync'),
      diagDrift: document.getElementById('diag-drift'),
      diagTier: document.getElementById('diag-tier'),
      diagAnalyses: document.getElementById('diag-analyses'),
      diagCompiles: document.getElementById('diag-compiles'),
      statusMessage: document.getElementById('status-message')
    };

    this._initLabels();
    this._bindEvents();
    this.render();
  }

  FoundationUI.prototype._initLabels = function () {
    if (this.el.finaleLabel) {
      this.el.finaleLabel.textContent = this.config.finalText;
    }
    if (this.el.seekSlider) {
      this.el.seekSlider.max = String(this.clock.getDuration());
    }
    if (this.el.timeDuration) {
      this.el.timeDuration.textContent = NS.Math.formatTime(this.clock.getDuration());
    }
    if (this.el.tierSelect && this.config.particles) {
      this.el.tierSelect.value = this.config.particles.activeTier;
    }
    var gs = this.audioGraph.getState();
    if (this.el.musicVolume) this.el.musicVolume.value = String(gs.musicVolume);
    if (this.el.sfxVolume) this.el.sfxVolume.value = String(gs.sfxVolume);
  };

  FoundationUI.prototype.setStatus = function (message, isError) {
    if (!this.el.statusMessage) return;
    this.el.statusMessage.textContent = message;
    this.el.statusMessage.classList.toggle('error', Boolean(isError));
  };

  FoundationUI.prototype._getCropRect = function () {
    var zoom = parseFloat(this.el.cropZoom ? this.el.cropZoom.value : '1') || 1;
    var focusY = parseFloat(this.el.cropFocusY ? this.el.cropFocusY.value : '0.5');
    var w = 1 / zoom;
    var h = 1 / zoom;
    var x = (1 - w) * 0.5;
    var y = Math.max(0, Math.min(1 - h, focusY - h * 0.5));
    return { x: x, y: y, w: w, h: h };
  };

  FoundationUI.prototype._analyzeCurrentPhoto = function () {
    if (!this._currentPhoto || !this._currentPhotoId) return;
    var crop = this._getCropRect();
    var cacheKey = this._currentPhotoId + '|' + crop.x.toFixed(3) + ',' + crop.y.toFixed(3) + ',' + crop.w.toFixed(3);
    var img = this._currentPhoto;
    var cap = this.choreographer.pool.getCapacity();

    var result = this.portraitCache.getOrAnalyze(cacheKey, function () {
      return NS.PortraitPipeline.analyzeImage(img, { crop: crop, maxPoints: Math.min(cap, 2400) });
    });

    this.choreographer.setPortraitResult(result);
    this._updateWarnings();

    if (result.ok) {
      this.el.photoBadge.textContent = result.confidence.label;
      this.el.photoBadge.className = 'badge active';
      this.setStatus('Portrait analyzed locally (' + result.points.length + ' pts, ' + result.confidence.label + ').', false);
    } else {
      this.el.photoBadge.textContent = 'Low confidence / fallback';
      this.el.photoBadge.className = 'badge muted';
      this.setStatus('Portrait analysis could not isolate a clear subject. Check warnings and adjust manual crop.', true);
    }
    this.render();
  };

  FoundationUI.prototype._handlePhotoFile = function (file) {
    var self = this;
    if (!file) return;
    if (!file.type || file.type.indexOf('image/') !== 0) {
      this.setStatus('Unsupported image format: ' + (file.name || 'unknown') + '. Choose a JPG, PNG, or WebP.', true);
      return;
    }

    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        self._currentPhoto = img;
        self._currentPhotoId = file.name + ':' + file.size + ':' + file.lastModified;
        self.el.photoFileName.textContent = file.name + ' (' + img.naturalWidth + 'x' + img.naturalHeight + ')';
        self._analyzeCurrentPhoto();
      };
      img.onerror = function () {
        self.setStatus('Could not decode image "' + file.name + '". It may be corrupt or unsupported.', true);
      };
      img.src = ev.target.result;
    };
    reader.onerror = function () {
      self.setStatus('Could not read local image file.', true);
    };
    reader.readAsDataURL(file);
  };

  FoundationUI.prototype._updateWarnings = function () {
    if (!this.el.portraitWarnings) return;
    var warnings = this.choreographer.getWarnings();
    if (!warnings || warnings.length === 0) {
      this.el.portraitWarnings.hidden = true;
      this.el.portraitWarnings.textContent = '';
      return;
    }
    this.el.portraitWarnings.hidden = false;
    this.el.portraitWarnings.textContent = warnings.map(function (w) {
      return '[' + w.sceneId + '] ' + w.message;
    }).join('\n');
  };

  FoundationUI.prototype._bindEvents = function () {
    var self = this;

    // Transport
    this.el.btnStart.addEventListener('click', function () {
      self.audioGraph.unlock().then(function () {
        self.clock.play();
        self.setStatus('Show playing.', false);
        self.render();
      });
    });

    this.el.btnPauseResume.addEventListener('click', function () {
      if (self.clock.isPlaying()) {
        self.clock.pause();
        self.setStatus('Show paused.', false);
      } else {
        self.audioGraph.unlock().then(function () {
          self.clock.resume();
          self.setStatus('Show resumed.', false);
          self.render();
        });
      }
      self.render();
    });

    this.el.btnRestart.addEventListener('click', function () {
      self.audioGraph.unlock().then(function () {
        self.clock.restart(true);
        self.setStatus('Show restarted from 00:00.0.', false);
        self.render();
      });
    });

    if (this.el.btnJumpFinale) {
      this.el.btnJumpFinale.addEventListener('click', function () {
        var finale = self.config.timeline.defaultScenes.find(function (s) { return s.type === 'finale'; });
        if (finale) {
          self.clock.seek(finale.startSec + 2.8);
          self.setStatus('Jumped to final formation: ' + self.config.finalText, false);
          self.render();
        }
      });
    }

    this.el.seekSlider.addEventListener('pointerdown', function () { self._isScrubbing = true; });
    this.el.seekSlider.addEventListener('pointerup', function () { self._isScrubbing = false; });
    this.el.seekSlider.addEventListener('input', function () {
      self.clock.seek(parseFloat(self.el.seekSlider.value));
      self.render();
    });
    this.el.seekSlider.addEventListener('change', function () {
      self._isScrubbing = false;
      self.clock.seek(parseFloat(self.el.seekSlider.value));
      self.render();
    });

    // Portrait & Formations
    if (this.el.photoFile) {
      this.el.photoFile.addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (file) self._handlePhotoFile(file);
        self.el.photoFile.value = '';
      });
    }

    // dragDepth-tracked drag-and-drop overlay
    global.addEventListener('dragenter', function (e) {
      e.preventDefault();
      self._dragDepth++;
      if (self.el.dropOverlay) self.el.dropOverlay.hidden = false;
    });
    global.addEventListener('dragover', function (e) { e.preventDefault(); });
    global.addEventListener('dragleave', function (e) {
      e.preventDefault();
      self._dragDepth = Math.max(0, self._dragDepth - 1);
      if (self._dragDepth === 0 && self.el.dropOverlay) self.el.dropOverlay.hidden = true;
    });
    global.addEventListener('drop', function (e) {
      e.preventDefault();
      self._dragDepth = 0;
      if (self.el.dropOverlay) self.el.dropOverlay.hidden = true;
      var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) self._handlePhotoFile(file);
    });

    if (this.el.tierSelect) {
      this.el.tierSelect.addEventListener('change', function () {
        var tier = self.el.tierSelect.value;
        var count = self.config.particles.tiers[tier] || 2500;
        self.choreographer.setCapacity(count);
        self.setStatus('Switched particle pool tier to ' + count.toLocaleString() + ' particles.', false);
        self.render();
      });
    }

    if (this.el.customTextInput) {
      this.el.customTextInput.addEventListener('change', function () {
        self.choreographer.setCustomText(self.el.customTextInput.value);
        self._updateWarnings();
        self.setStatus(
          self.el.customTextInput.value.trim()
            ? 'Updated custom text formation: "' + self.el.customTextInput.value.trim() + '"'
            : 'Custom text cleared (using Infinity formation).',
          false
        );
        self.render();
      });
    }

    if (this.el.cropZoom) {
      this.el.cropZoom.addEventListener('input', function () {
        if (self.el.cropZoomLabel) self.el.cropZoomLabel.textContent = Math.round(parseFloat(self.el.cropZoom.value) * 100) + '%';
      });
      this.el.cropZoom.addEventListener('change', function () {
        self._analyzeCurrentPhoto();
      });
    }
    if (this.el.cropFocusY) {
      this.el.cropFocusY.addEventListener('input', function () {
        if (self.el.cropFocusYLabel) self.el.cropFocusYLabel.textContent = Math.round(parseFloat(self.el.cropFocusY.value) * 100) + '%';
      });
      this.el.cropFocusY.addEventListener('change', function () {
        self._analyzeCurrentPhoto();
      });
    }

    // Audio controls (preserved from Stage 2)
    this.el.musicFile.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      self.setStatus('Decoding local audio file: ' + file.name + ' ...', false);
      self.audioGraph.unlock().then(function () {
        return self.musicEngine.loadFile(file);
      }).then(function (state) {
        self.setStatus('Loaded local music: ' + state.fileName + ' (' + NS.Math.formatTime(state.durationSec) + ').', false);
        if (self.clock.isPlaying()) self.musicEngine.playAt(self.clock.getTime());
        self.render();
      }).catch(function (err) {
        self.setStatus(err.message || 'Could not load audio file.', true);
        self.render();
      }).finally(function () {
        self.el.musicFile.value = '';
      });
    });

    this.el.btnMusicUnload.addEventListener('click', function () {
      self.musicEngine.unload();
      self.setStatus('Local music removed. Show clock continues independently.', false);
      self.render();
    });

    this.el.musicVolume.addEventListener('input', function () {
      self.musicEngine.setVolume(parseFloat(self.el.musicVolume.value));
      self.render();
    });

    this.el.btnMusicMute.addEventListener('click', function () {
      var next = !self.audioGraph.getState().musicMuted;
      self.musicEngine.setMuted(next);
      self.setStatus(next ? 'Music bus muted (SFX unaffected).' : 'Music bus unmuted.', false);
      self.render();
    });

    this.el.sfxVolume.addEventListener('input', function () {
      self.sfxEngine.setVolume(parseFloat(self.el.sfxVolume.value));
      self.render();
    });

    this.el.btnSfxMute.addEventListener('click', function () {
      var next = !self.audioGraph.getState().sfxMuted;
      self.sfxEngine.setMuted(next);
      self.setStatus(next ? 'SFX bus muted immediately (music unaffected).' : 'SFX bus unmuted.', false);
      self.render();
    });

    this.el.btnSfxLaunch.addEventListener('click', function () {
      self.audioGraph.unlock().then(function () {
        var played = self.sfxEngine.playLaunch(Math.random(), 0.9);
        self.setStatus(played > 0 ? 'Triggered launch whistle SFX.' : 'SFX muted or unavailable.', false);
        self.render();
      });
    });

    this.el.btnSfxBurst.addEventListener('click', function () {
      self.audioGraph.unlock().then(function () {
        var played = self.sfxEngine.playBurst(0.2 + Math.random() * 0.6, 0.35, false);
        self.setStatus(played > 0 ? 'Triggered firework burst SFX.' : 'SFX muted or unavailable.', false);
        self.render();
      });
    });

    this.el.btnSfxWillow.addEventListener('click', function () {
      self.audioGraph.unlock().then(function () {
        var played = self.sfxEngine.playBurst(0.2 + Math.random() * 0.6, 0.4, true);
        self.setStatus(played > 0 ? 'Triggered willow crackle SFX.' : 'SFX muted or unavailable.', false);
        self.render();
      });
    });

    this.musicEngine.onChange(function () { self.render(); });
    this.audioGraph.onStatusChange(function () { self.render(); });
    this._updateWarnings();
  };

  FoundationUI.prototype.render = function () {
    var cs = this.clock.getState();
    var gs = this.audioGraph.getState();
    var ms = this.musicEngine.getState();
    var ss = this.sfxEngine.getState();
    var diag = this.audioSync.getDiagnostics();
    var pCounts = this.choreographer.pool.getCounts();

    this.el.timeCurrent.textContent = NS.Math.formatTime(cs.timeSec);
    this.el.sceneLabel.textContent = cs.activeScene ? cs.activeScene.label : '—';
    if (!this._isScrubbing) this.el.seekSlider.value = String(cs.timeSec.toFixed(2));

    if (this.el.particleCountBadge) {
      this.el.particleCountBadge.textContent =
        pCounts.active.toLocaleString() + ' / ' + pCounts.capacity.toLocaleString() + ' active';
    }

    if (cs.hidden) {
      this.el.clockBadge.textContent = 'Tab Hidden (Paused)';
      this.el.clockBadge.className = 'badge muted';
    } else if (cs.playing) {
      this.el.clockBadge.textContent = 'Playing';
      this.el.clockBadge.className = 'badge active';
    } else if (cs.ended) {
      this.el.clockBadge.textContent = 'Ended';
      this.el.clockBadge.className = 'badge';
    } else if (cs.timeSec > 0) {
      this.el.clockBadge.textContent = 'Paused';
      this.el.clockBadge.className = 'badge';
    } else {
      this.el.clockBadge.textContent = 'Stopped';
      this.el.clockBadge.className = 'badge';
    }

    this.el.btnStart.disabled = cs.playing;
    this.el.btnPauseResume.disabled = !cs.playing && cs.timeSec === 0 && !cs.ended;
    this.el.btnPauseResume.textContent = cs.playing ? 'Pause' : 'Resume';

    if (ms.hasTrack) {
      this.el.musicFileName.textContent = ms.fileName + ' (' + NS.Math.formatTime(ms.durationSec) + ')';
      this.el.btnMusicUnload.disabled = false;
      this.el.musicBadge.textContent = gs.musicMuted ? 'Muted' : (ms.playing ? 'Playing' : 'Ready');
      this.el.musicBadge.className = gs.musicMuted ? 'badge muted' : (ms.playing ? 'badge active' : 'badge');
    } else {
      this.el.musicFileName.textContent = 'No file selected (stays 100% local)';
      this.el.btnMusicUnload.disabled = true;
      this.el.musicBadge.textContent = gs.musicMuted ? 'Muted' : 'No track';
      this.el.musicBadge.className = gs.musicMuted ? 'badge muted' : 'badge';
    }

    this.el.musicVolLabel.textContent = Math.round(gs.musicVolume * 100) + '%';
    this.el.btnMusicMute.setAttribute('aria-pressed', String(gs.musicMuted));
    this.el.btnMusicMute.textContent = gs.musicMuted ? 'Unmute Music' : 'Mute Music';

    this.el.sfxVolLabel.textContent = Math.round(gs.sfxVolume * 100) + '%';
    this.el.btnSfxMute.setAttribute('aria-pressed', String(gs.sfxMuted));
    this.el.btnSfxMute.textContent = gs.sfxMuted ? 'Unmute SFX' : 'Mute SFX';
    this.el.sfxVoiceBadge.textContent = ss.activeVoices + ' / ' + ss.maxVoices + ' voices';
    this.el.sfxVoiceBadge.className = gs.sfxMuted ? 'badge muted mono' : 'badge mono';

    this.el.diagContext.textContent = gs.contextState;
    this.el.diagSync.textContent = diag.lastCorrectionType;
    this.el.diagDrift.textContent = Math.round(diag.lastDriftSec * 1000) + ' ms';
    if (this.el.diagTier) this.el.diagTier.textContent = pCounts.capacity.toLocaleString();
    if (this.el.diagAnalyses) this.el.diagAnalyses.textContent = String(this.portraitCache.analysisCount);
    if (this.el.diagCompiles) this.el.diagCompiles.textContent = String(this.choreographer.getCompileCount());
  };

  NS.FoundationUI = FoundationUI;
})(typeof globalThis !== 'undefined' ? globalThis : window);
