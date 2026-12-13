/* Birthday Drone Show — Final Stage 4 Setup & Presentation UI Controller */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function AppUI(deps) {
    this.clock = deps.clock;
    this.audioGraph = deps.audioGraph;
    this.musicEngine = deps.musicEngine;
    this.sfxEngine = deps.sfxEngine;
    this.choreographer = deps.choreographer;
    this.portraitCache = deps.portraitCache;
    this.renderer = deps.renderer;
    this.fireworks = deps.fireworks;
    this.config = deps.config || NS.Config;

    this._presenting = false;
    this._isScrubbing = false;
    this._dragDepth = 0;
    this._hideHudTimer = null;

    // Multi-photo store (each photo analyzed once & cached independently)
    this._photos = []; // [{ id, name, img, result }]
    this._activePhotoIdx = -1;

    this.el = {
      setupOverlay: document.getElementById('setup-overlay'),
      finaleLabel: document.getElementById('finale-label'),
      photoFile: document.getElementById('photo-file'),
      photoStatus: document.getElementById('photo-status'),
      photoChips: document.getElementById('photo-chips'),
      selectedPhotoLabel: document.getElementById('selected-photo-label'),
      cropZoom: document.getElementById('crop-zoom'),
      cropZoomLabel: document.getElementById('crop-zoom-label'),
      cropFocusY: document.getElementById('crop-focus-y'),
      cropFocusYLabel: document.getElementById('crop-focus-y-label'),
      portraitWarnings: document.getElementById('portrait-warnings'),
      customTextInput: document.getElementById('custom-text-input'),
      tierSelect: document.getElementById('tier-select'),
      glowToggle: document.getElementById('glow-toggle'),
      musicFile: document.getElementById('music-file'),
      musicFileName: document.getElementById('music-file-name'),
      musicVolume: document.getElementById('music-volume'),
      musicVolLabel: document.getElementById('music-vol-label'),
      sfxVolume: document.getElementById('sfx-volume'),
      sfxVolLabel: document.getElementById('sfx-vol-label'),
      statusMessage: document.getElementById('status-message'),
      btnStartShow: document.getElementById('btn-start-show'),
      btnExportPngSetup: document.getElementById('btn-export-png-setup'),
      videoCapHint: document.getElementById('video-cap-hint'),
      hudBar: document.getElementById('hud-bar'),
      hudScene: document.getElementById('hud-scene'),
      hudCurrent: document.getElementById('hud-current'),
      hudDuration: document.getElementById('hud-duration'),
      hudSeek: document.getElementById('hud-seek'),
      btnPlayPause: document.getElementById('btn-play-pause'),
      btnRestart: document.getElementById('btn-restart'),
      btnMusicMute: document.getElementById('btn-music-mute'),
      btnSfxMute: document.getElementById('btn-sfx-mute'),
      btnSavePng: document.getElementById('btn-save-png'),
      btnExitShow: document.getElementById('btn-exit-show'),
      dropOverlay: document.getElementById('drop-overlay'),
      heroTextOverlay: document.getElementById('hero-text-overlay'),
      captionOverlay: document.getElementById('caption-overlay'),
      nicknameSky: document.getElementById('nickname-sky'),
      messageOverlay: document.getElementById('message-overlay'),
      messageText: document.getElementById('message-text')
    };

    this._lastCaptionText = '';
    this._lastHeroText = '';
    this._lastMessageKey = '';
    this._nicknameNodes = [];
    this._previewSelectedPortrait = false;

    this._initLabels();
    this._bindEvents();
    this._preloadEmbeddedAssets();
    this.renderHud();
  }

  AppUI.prototype._initLabels = function () {
    this.el.finaleLabel.textContent = (NS.ContentPack && NS.ContentPack.FINALE_DISPLAY_TEXT) || this.config.finalText;
    this.el.hudDuration.textContent = NS.Math.formatTime(this.clock.getDuration());
    this.el.hudSeek.max = String(this.clock.getDuration());
    this.el.tierSelect.value = this.config.particles.activeTier;
    this.el.glowToggle.checked = Boolean(this.renderer.glowSpritesEnabled);
    var gs = this.audioGraph.getState();
    this.el.musicVolume.value = String(gs.musicVolume);
    this.el.sfxVolume.value = String(gs.sfxVolume);

    if (NS.Exporter && this.el.videoCapHint) {
      var cap = NS.Exporter.detectVideoExportCapability();
      this.el.videoCapHint.textContent = 'Video export: ' + cap.status;
    }
  };

  AppUI.prototype.setStatus = function (msg, isError) {
    if (!this.el.statusMessage) return;
    this.el.statusMessage.textContent = msg;
    this.el.statusMessage.classList.toggle('error', Boolean(isError));
  };

  AppUI.prototype._getCropRect = function () {
    var zoom = parseFloat(this.el.cropZoom.value) || 1;
    var focusY = parseFloat(this.el.cropFocusY.value);
    var w = 1 / zoom;
    var h = 1 / zoom;
    return {
      x: (1 - w) * 0.5,
      y: Math.max(0, Math.min(1 - h, focusY - h * 0.5)),
      w: w,
      h: h
    };
  };

  AppUI.prototype._analyzePhotoAt = function (idx) {
    var entry = this._photos[idx];
    if (!entry) return;
    var crop = this._getCropRect();
    var cacheKey = entry.id + '|' + crop.x.toFixed(3) + ',' + crop.y.toFixed(3) + ',' + crop.w.toFixed(3);
    var cap = this.choreographer.pool.getCapacity();
    var faceRegions = (entry.key && NS.ContentPack && NS.ContentPack.FACE_REGIONS && NS.ContentPack.FACE_REGIONS[entry.key]) || undefined;
    var bgSup = (entry.key === 'photo_06' || entry.key === 'photo_08') ? 0.78 : 0.65;

    entry.result = this.portraitCache.getOrAnalyze(cacheKey + '|c' + cap, function () {
      return NS.PortraitPipeline.analyzeImage(entry.img, {
        crop: crop,
        maxPoints: cap,
        sampleWidth: 520,
        faceRegions: faceRegions,
        bgSuppression: bgSup
      });
    });

    this._syncChoreographerPortraits();
  };

  AppUI.prototype._syncChoreographerPortraits = function () {
    var results = this._photos.map(function (p) { return p.result; }).filter(Boolean);
    if (this._activePhotoIdx >= 0 && this._photos[this._activePhotoIdx]) {
      this.choreographer.setPortraitResults(results, this._activePhotoIdx);
    }
    if (this._activePhotoIdx >= 0 && this._photos[this._activePhotoIdx] && this.el.selectedPhotoLabel) {
      var curP = this._photos[this._activePhotoIdx];
      this.el.selectedPhotoLabel.textContent = 'Photo ' + (this._activePhotoIdx + 1) + ' (' + (curP.key || curP.name) + ')';
    }
    this._renderPhotoChips();
    this._renderWarnings();
  };

  AppUI.prototype._renderPhotoChips = function () {
    var self = this;
    this.el.photoChips.innerHTML = '';
    this._photos.forEach(function (p, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (i === self._activePhotoIdx ? ' active' : '');
      btn.textContent = (i + 1) + '. ' + p.name.slice(0, 18);
      btn.title = p.result ? p.result.confidence.label : p.name;
      btn.addEventListener('click', function () {
        self._activePhotoIdx = i;
        self._previewSelectedPortrait = true;
        self._syncChoreographerPortraits();
        self.setStatus('Previewing photo ' + (i + 1) + ': ' + p.name + ' (Crop Zoom & Focus Y apply to this photo).', false);
      });
      self.el.photoChips.appendChild(btn);
    });
    if (this._photos.length > 0) {
      this.el.photoStatus.textContent = this._photos.length + ' photo(s) cached locally';
    }
  };

  AppUI.prototype._renderWarnings = function () {
    var warnings = this.choreographer.getWarnings();
    if (!warnings || warnings.length === 0) {
      this.el.portraitWarnings.hidden = true;
      this.el.portraitWarnings.textContent = '';
      return;
    }
    this.el.portraitWarnings.hidden = false;
    this.el.portraitWarnings.textContent = warnings.map(function (w) {
      return w.message;
    }).join('\n');
  };

  AppUI.prototype._handlePhotoFiles = function (fileList) {
    var self = this;
    if (!fileList || fileList.length === 0) return;

    Array.from(fileList).forEach(function (file) {
      if (!file.type || file.type.indexOf('image/') !== 0) {
        self.setStatus('Skipped unsupported file: ' + (file.name || 'unknown'), true);
        return;
      }
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var id = file.name + ':' + file.size + ':' + file.lastModified;
          var entry = { id: id, name: file.name, img: img, result: null };
          self._photos.push(entry);
          var idx = self._photos.length - 1;
          self._activePhotoIdx = idx;
          self._analyzePhotoAt(idx);
          if (entry.result && entry.result.ok) {
            self.setStatus('Loaded "' + file.name + '" (' + entry.result.points.length + ' pts, ' + entry.result.confidence.label + ').', false);
          } else {
            self.setStatus('"' + file.name + '" had low confidence — see warnings.', true);
          }
        };
        img.onerror = function () {
          self.setStatus('Could not decode image: ' + file.name, true);
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  };

  AppUI.prototype._preloadEmbeddedAssets = function () {
    var self = this;
    var embedded = NS.EmbeddedAssets;
    if (!embedded) return;

    if (Array.isArray(embedded.photos) && embedded.photos.length > 0) {
      var loadedCount = 0;
      embedded.photos.forEach(function (item, idx) {
        var img = new Image();
        img.onload = function () {
          var entry = { id: 'embedded:' + item.key, name: item.key + ' (' + item.role + ')', key: item.key, img: img, result: null };
          self._photos[idx] = entry;
          self._analyzePhotoAt(idx);
          loadedCount++;
          if (loadedCount === embedded.photos.length) {
            self._activePhotoIdx = 0;
            self._syncChoreographerPortraits();
            self.setStatus('Loaded all 6 local photos & ready to play blended 4-track BGM.', false);
          }
        };
        img.src = item.dataUrl;
      });
    }

    if (embedded.audioMix && this.el.musicFileName) {
      this.el.musicFileName.textContent = 'Ready: ' + embedded.audioMix.name + ' (4-track mix, 150s)';
    }

    // Pre-build DOM nodes for all 35 sky-scattered nicknames (zero per-frame allocation)
    if (this.el.nicknameSky && NS.ContentPack && Array.isArray(NS.ContentPack.NICKNAME_LAYOUT)) {
      this.el.nicknameSky.innerHTML = '';
      this._nicknameNodes = NS.ContentPack.NICKNAME_LAYOUT.map(function (item) {
        var el = document.createElement('span');
        el.className = 'nickname-tag ' + item.tone;
        el.textContent = item.text;
        el.style.left = item.xPct + '%';
        el.style.top = item.yPct + '%';
        el.style.opacity = '0';
        self.el.nicknameSky.appendChild(el);
        return { el: el, meta: item };
      });
    }
  };

  AppUI.prototype._fillHighlightedQuote = function (container, fullText) {
    container.textContent = '';
    var needle = 'YOU ARE THE ONE.';
    var pos = fullText.indexOf(needle);
    if (pos < 0) {
      container.textContent = fullText;
      return;
    }
    var before = document.createTextNode(fullText.slice(0, pos));
    var emph = document.createElement('span');
    emph.className = 'quote-emphasis';
    emph.textContent = needle;
    var after = document.createTextNode(fullText.slice(pos + needle.length));
    container.appendChild(before);
    container.appendChild(emph);
    container.appendChild(after);
  };

  AppUI.prototype.enterPresentation = function () {
    this._presenting = true;
    this.el.setupOverlay.hidden = true;
    this.el.hudBar.hidden = false;
    if (this.el.heroTextOverlay) this.el.heroTextOverlay.hidden = false;
    if (this.el.captionOverlay) this.el.captionOverlay.hidden = false;
    if (this.el.nicknameSky) this.el.nicknameSky.hidden = false;
    if (this.el.messageOverlay) this.el.messageOverlay.hidden = false;
    this._pokeHud();
    var self = this;
    this.audioGraph.unlock().then(function () {
      var needsMix = !self.musicEngine.hasTrack() && NS.EmbeddedAssets && NS.EmbeddedAssets.audioMix;
      var ready = needsMix
        ? self.musicEngine.loadFromDataUrl(NS.EmbeddedAssets.audioMix.dataUrl, NS.EmbeddedAssets.audioMix.name).catch(function () {})
        : Promise.resolve();
      return ready;
    }).then(function () {
      self.fireworks.clear();
      self.clock.restart(true);
      self.renderHud();
    });
  };

  AppUI.prototype.exitPresentation = function () {
    this._presenting = false;
    this.clock.pause();
    this.el.hudBar.hidden = true;
    this.el.setupOverlay.hidden = false;
    if (this.el.heroTextOverlay) {
      this.el.heroTextOverlay.hidden = true;
      this.el.heroTextOverlay.classList.remove('visible', 'playful');
    }
    if (this.el.captionOverlay) {
      this.el.captionOverlay.hidden = true;
      this.el.captionOverlay.classList.remove('visible');
    }
    if (this.el.nicknameSky) {
      this.el.nicknameSky.hidden = true;
      this._nicknameNodes.forEach(function (n) { n.el.style.opacity = '0'; });
    }
    if (this.el.messageOverlay) {
      this.el.messageOverlay.hidden = true;
      this.el.messageOverlay.classList.remove('visible', 'highlight', 'letter', 'sweep');
      this._lastMessageKey = '';
    }
    clearTimeout(this._hideHudTimer);
    this.renderHud();
  };

  AppUI.prototype._pokeHud = function () {
    if (!this._presenting) return;
    this.el.hudBar.classList.remove('quiet');
    clearTimeout(this._hideHudTimer);
    var self = this;
    this._hideHudTimer = setTimeout(function () {
      if (self._presenting && self.clock.isPlaying()) {
        self.el.hudBar.classList.add('quiet');
      }
    }, 3200);
  };

  AppUI.prototype._exportPng = function () {
    if (!NS.Exporter) return;
    var targetTime = this._presenting ? this.clock.getTime() : Math.max(0, this.clock.getDuration() - 5.5); // MY LOVE finale frame when called from setup
    var res = NS.Exporter.exportSnapshotPng(this.renderer, this.choreographer, targetTime, 'birthday-drone-show-my-love');
    if (res.ok) {
      this.setStatus('Saved PNG snapshot (' + res.width + 'x' + res.height + ', valid PNG signature).', false);
    } else {
      this.setStatus(res.error || 'PNG export failed.', true);
    }
  };

  AppUI.prototype._bindEvents = function () {
    var self = this;

    this.el.photoFile.addEventListener('change', function (e) {
      self._handlePhotoFiles(e.target.files);
      self.el.photoFile.value = '';
    });

    global.addEventListener('dragenter', function (e) {
      e.preventDefault();
      self._dragDepth++;
      self.el.dropOverlay.hidden = false;
    });
    global.addEventListener('dragover', function (e) { e.preventDefault(); });
    global.addEventListener('dragleave', function (e) {
      e.preventDefault();
      self._dragDepth = Math.max(0, self._dragDepth - 1);
      if (self._dragDepth === 0) self.el.dropOverlay.hidden = true;
    });
    global.addEventListener('drop', function (e) {
      e.preventDefault();
      self._dragDepth = 0;
      self.el.dropOverlay.hidden = true;
      if (e.dataTransfer && e.dataTransfer.files) self._handlePhotoFiles(e.dataTransfer.files);
    });

    this.el.cropZoom.addEventListener('input', function () {
      self.el.cropZoomLabel.textContent = Math.round(parseFloat(self.el.cropZoom.value) * 100) + '%';
    });
    this.el.cropZoom.addEventListener('change', function () {
      self._previewSelectedPortrait = true;
      if (self._activePhotoIdx >= 0) self._analyzePhotoAt(self._activePhotoIdx);
    });
    this.el.cropFocusY.addEventListener('input', function () {
      self.el.cropFocusYLabel.textContent = Math.round(parseFloat(self.el.cropFocusY.value) * 100) + '%';
    });
    this.el.cropFocusY.addEventListener('change', function () {
      self._previewSelectedPortrait = true;
      if (self._activePhotoIdx >= 0) self._analyzePhotoAt(self._activePhotoIdx);
    });

    this.el.customTextInput.addEventListener('change', function () {
      self.choreographer.setCustomText(self.el.customTextInput.value);
      self._renderWarnings();
    });

    this.el.tierSelect.addEventListener('change', function () {
      var tier = self.el.tierSelect.value;
      var count = self.config.particles.tiers[tier] || 5000;
      self.choreographer.setCapacity(count);
      // Re-sample cached photos to match new particle tier density!
      for (var i = 0; i < self._photos.length; i++) {
        if (self._photos[i]) self._analyzePhotoAt(i);
      }
      self.setStatus('Particle tier set to ' + count.toLocaleString() + ' drones (portraits resampled).', false);
    });

    this.el.glowToggle.addEventListener('change', function () {
      self.renderer.setGlowSprites(self.el.glowToggle.checked);
    });

    this.el.musicFile.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      self.setStatus('Decoding local music: ' + file.name + ' ...', false);
      self.audioGraph.unlock().then(function () {
        return self.musicEngine.loadFile(file);
      }).then(function (st) {
        self.el.musicFileName.textContent = st.fileName + ' (' + NS.Math.formatTime(st.durationSec) + ')';
        self.setStatus('Loaded local music: ' + st.fileName, false);
      }).catch(function (err) {
        self.setStatus(err.message || 'Could not load music file.', true);
      }).finally(function () {
        self.el.musicFile.value = '';
      });
    });

    this.el.musicVolume.addEventListener('input', function () {
      var v = parseFloat(self.el.musicVolume.value);
      self.musicEngine.setVolume(v);
      self.el.musicVolLabel.textContent = Math.round(v * 100) + '%';
    });
    this.el.sfxVolume.addEventListener('input', function () {
      var v = parseFloat(self.el.sfxVolume.value);
      self.sfxEngine.setVolume(v);
      self.el.sfxVolLabel.textContent = Math.round(v * 100) + '%';
    });

    this.el.btnStartShow.addEventListener('click', function () { self.enterPresentation(); });
    this.el.btnExportPngSetup.addEventListener('click', function () { self._exportPng(); });
    this.el.btnExitShow.addEventListener('click', function () { self.exitPresentation(); });
    this.el.btnSavePng.addEventListener('click', function () { self._exportPng(); self._pokeHud(); });

    this.el.btnPlayPause.addEventListener('click', function () {
      if (self.clock.isPlaying()) self.clock.pause();
      else self.audioGraph.unlock().then(function () { self.clock.resume(); });
      self._pokeHud();
      self.renderHud();
    });
    this.el.btnRestart.addEventListener('click', function () {
      self.audioGraph.unlock().then(function () {
        self.fireworks.clear();
        self.clock.restart(true);
      });
      self._pokeHud();
      self.renderHud();
    });

    this.el.btnMusicMute.addEventListener('click', function () {
      self.musicEngine.setMuted(!self.audioGraph.getState().musicMuted);
      self._pokeHud();
      self.renderHud();
    });
    this.el.btnSfxMute.addEventListener('click', function () {
      self.sfxEngine.setMuted(!self.audioGraph.getState().sfxMuted);
      self._pokeHud();
      self.renderHud();
    });

    this.el.hudSeek.addEventListener('pointerdown', function () { self._isScrubbing = true; });
    this.el.hudSeek.addEventListener('pointerup', function () { self._isScrubbing = false; });
    this.el.hudSeek.addEventListener('input', function () {
      self.fireworks.clear();
      self.clock.seek(parseFloat(self.el.hudSeek.value));
      self._pokeHud();
      self.renderHud();
    });

    ['mousemove', 'touchstart', 'pointerdown'].forEach(function (evt) {
      global.addEventListener(evt, function () { self._pokeHud(); }, { passive: true });
    });

    global.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      var k = e.key.toLowerCase();
      if (self._presenting) {
        if (k === ' ') { e.preventDefault(); self.el.btnPlayPause.click(); }
        else if (k === 'r') self.el.btnRestart.click();
        else if (k === 'm') self.el.btnMusicMute.click();
        else if (k === 'x') self.el.btnSfxMute.click();
        else if (k === 's') { e.preventDefault(); self._exportPng(); }
        else if (k === 'escape') self.exitPresentation();
        self._pokeHud();
      }
    });
  };

  AppUI.prototype.renderHud = function () {
    var cs = this.clock.getState();
    var gs = this.audioGraph.getState();
    this.el.hudCurrent.textContent = NS.Math.formatTime(cs.timeSec);
    this.el.hudScene.textContent = cs.activeScene ? cs.activeScene.label : '';
    if (!this._isScrubbing) this.el.hudSeek.value = String(cs.timeSec.toFixed(2));
    this.el.btnPlayPause.textContent = cs.playing ? 'Pause' : 'Play';
    this.el.btnMusicMute.setAttribute('aria-pressed', String(gs.musicMuted));
    this.el.btnMusicMute.textContent = gs.musicMuted ? 'Music Off' : 'Music On';
    this.el.btnSfxMute.setAttribute('aria-pressed', String(gs.sfxMuted));
    this.el.btnSfxMute.textContent = gs.sfxMuted ? 'SFX Off' : 'SFX On';

    // Update synchronized overlays strictly from ShowClock.getTime()
    if (this._presenting && NS.ContentPack) {
      var t = cs.timeSec;
      var sceneType = cs.activeScene ? cs.activeScene.type : '';
      var sceneId = cs.activeScene ? cs.activeScene.id : '';

      // 1) Opening ("A small digital surprise...") & Ready aa, Madam?
      if (this.el.heroTextOverlay) {
        if (sceneType === 'opening-heart') {
          if (this._lastHeroText !== NS.ContentPack.OPENING_TEXT) {
            this.el.heroTextOverlay.textContent = NS.ContentPack.OPENING_TEXT;
            this._lastHeroText = NS.ContentPack.OPENING_TEXT;
          }
          this.el.heroTextOverlay.classList.remove('playful');
          this.el.heroTextOverlay.classList.add('visible');
        } else if (sceneType === 'ready-swirl') {
          if (this._lastHeroText !== NS.ContentPack.READY_TEXT) {
            this.el.heroTextOverlay.textContent = NS.ContentPack.READY_TEXT;
            this._lastHeroText = NS.ContentPack.READY_TEXT;
          }
          this.el.heroTextOverlay.classList.add('playful', 'visible');
        } else {
          this.el.heroTextOverlay.classList.remove('visible', 'playful');
        }
      }

      // 2) Photo captions (exact 6 photos, 7s -> 34s)
      var cap = NS.ContentPack.getActiveCaption(t);
      if (this.el.captionOverlay) {
        if (cap && cap.text) {
          if (this._lastCaptionText !== cap.text) {
            this.el.captionOverlay.textContent = cap.text;
            this._lastCaptionText = cap.text;
          }
          this.el.captionOverlay.classList.add('visible');
        } else {
          this.el.captionOverlay.classList.remove('visible');
        }
      }

      // 3) Sky-scattered nicknames (34s -> 42s, multiple visible simultaneously!)
      if (this._nicknameNodes.length > 0) {
        var inNicks = sceneId === 'nicknames';
        for (var ni = 0; ni < this._nicknameNodes.length; ni++) {
          var node = this._nicknameNodes[ni];
          var m = node.meta;
          if (inNicks && t >= m.startSec && t < m.endSec) {
            var dur = m.endSec - m.startSec;
            var u = (t - m.startSec) / Math.max(0.1, dur);
            var alpha = u < 0.2 ? u / 0.2 : (u > 0.78 ? (1 - u) / 0.22 : 1);
            var floatY = -8 * Math.sin(u * Math.PI);
            node.el.style.opacity = Math.max(0, Math.min(1, alpha)).toFixed(2);
            node.el.style.transform = 'translate(-50%, calc(-50% + ' + floatY.toFixed(1) + 'px))';
          } else {
            node.el.style.opacity = '0';
          }
        }
      }

      // 4) Complete-message reveal (ZERO typewriter, ZERO blinking cursor)
      //    for all 7 romantic quotations & all 10 personal birthday letter passages
      if (this.el.messageOverlay && this.el.messageText) {
        var activeItem = sceneId === 'quotations'
          ? NS.ContentPack.getActiveQuotation(t)
          : (sceneId === 'letter' ? NS.ContentPack.getActiveLetterPart(t) : null);

        if (activeItem) {
          var isLetter = sceneId === 'letter';
          var key = sceneId + ':' + (isLetter ? activeItem.part : activeItem.id);
          if (this._lastMessageKey !== key) {
            this._lastMessageKey = key;
            if (activeItem.highlight) {
              this._fillHighlightedQuote(this.el.messageText, activeItem.text);
            } else {
              this.el.messageText.textContent = activeItem.text;
            }
            this.el.messageOverlay.classList.remove('sweep');
            // Re-trigger gentle golden light-sweep once per new message
            void this.el.messageOverlay.offsetWidth;
            this.el.messageOverlay.classList.add('sweep');
          }
          var segDur = Math.max(0.8, activeItem.endSec - activeItem.startSec);
          var localU = Math.max(0, Math.min(1, (t - activeItem.startSec) / segDur));
          var fadeIn = Math.min(1, localU / 0.10);
          var fadeOut = localU > 0.90 ? Math.max(0, (1 - localU) / 0.10) : 1;
          var msgAlpha = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));
          this.el.messageOverlay.style.opacity = msgAlpha.toFixed(3);
          this.el.messageOverlay.classList.add('visible');
          this.el.messageOverlay.classList.toggle('highlight', Boolean(activeItem.highlight));
          this.el.messageOverlay.classList.toggle('letter', isLetter);
        } else {
          this._lastMessageKey = '';
          this.el.messageOverlay.style.opacity = '0';
          this.el.messageOverlay.classList.remove('visible', 'highlight', 'letter', 'sweep');
        }
      }
      // All 6 photos are native consecutive scenes compiled via BandMatcher,
      // so the drone fleet smoothly rearranges from Photo 1 -> Photo 2 -> ... -> Photo 6 automatically!
    }
  };

  NS.AppUI = AppUI;
})(typeof globalThis !== 'undefined' ? globalThis : window);
