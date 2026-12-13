/* Birthday Drone Show — Time-Pure Scene Choreographer
 * Driven exclusively by Stage 2's authoritative ShowClock (no second clock!).
 * Evaluating evaluateAt(timeSec) produces identical particle state regardless
 * of frame rate or previous frame history.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function Choreographer(options) {
    var opts = options || {};
    var cfg = (NS.Config && NS.Config.timeline) || {};
    var tierCfg = (NS.Config && NS.Config.particles) || { tiers: { standard: 2500 }, activeTier: 'standard' };
    var initialCapacity = opts.capacity || tierCfg.tiers[tierCfg.activeTier] || 2500;

    this.seed = typeof opts.seed === 'number' ? opts.seed : 20261213;
    this.transitionSec = typeof opts.transitionSec === 'number' ? opts.transitionSec : 2.6;
    this.pool = opts.pool || new NS.ParticlePool(initialCapacity, this.seed);
    this.scenes = Array.isArray(opts.scenes) ? opts.scenes.slice() : (cfg.defaultScenes ? cfg.defaultScenes.slice() : []);
    this.customText = typeof opts.customText === 'string' ? opts.customText : ((NS.Config && NS.Config.defaultCustomText) || '');
    this.finalText = (NS.Config && NS.Config.finalText) || 'MY LOVE';
    this.portraitResult = null;
    this.portraitResults = [];
    this.activePortraitIndex = 0;
    this.canvasFactory = opts.canvasFactory || null;

    this._sceneSlots = [];     // Normalized slots per scene (length === pool.capacity)
    this._sceneWarnings = [];  // Warnings from text/portrait generators
    this._transitionStats = []; // Diagnostic stats from BandMatcher
    this._compileCount = 0;

    this.compileTimeline();
  }

  Choreographer.prototype.setCustomText = function (text) {
    var maxLen = (NS.Config && NS.Config.maxCustomTextLength) || 24;
    this.customText = String(text || '').slice(0, maxLen);
    this.compileTimeline();
  };

  Choreographer.prototype.setPortraitResult = function (portraitResult) {
    this.portraitResult = portraitResult || null;
    this.portraitResults = portraitResult ? [portraitResult] : [];
    this.activePortraitIndex = 0;
    this.compileTimeline();
  };

  Choreographer.prototype.setPortraitResults = function (resultsList, activeIndex) {
    this.portraitResults = Array.isArray(resultsList) ? resultsList.slice() : [];
    this.activePortraitIndex = typeof activeIndex === 'number' ? activeIndex : 0;
    this.portraitResult = this.portraitResults[this.activePortraitIndex] || null;
    this.compileTimeline();
  };

  Choreographer.prototype.setCapacity = function (newCapacity) {
    var cap = Math.max(1, Math.floor(newCapacity));
    if (cap === this.pool.getCapacity()) return;
    this.pool.resetCapacity(cap, this.seed);
    this.compileTimeline();
  };

  Choreographer.prototype._generateRawForScene = function (scene, capacity) {
    var F = NS.Formations;
    if (scene.type === 'opening') {
      return F.generateLaunchGrid(capacity);
    }
    if (scene.type === 'opening-heart') {
      return F.generateHeart(Math.min(capacity, 1400), { scale: 0.0115, cx: 0.5, cy: 0.34 });
    }
    if (scene.type === 'ready-swirl') {
      return F.generateCircle(Math.min(capacity, 1100), { radius: 0.28, cx: 0.5, cy: 0.5 });
    }
    if (scene.type === 'ambient-stars') {
      // Soft ambient golden/white sky constellation behind nicknames, quotes & letter
      var rngS = NS.createRng ? NS.createRng(7719 + (scene.startSec | 0)) : { next: Math.random };
      var starPts = [];
      var sCount = Math.min(capacity, 320);
      for (var si = 0; si < sCount; si++) {
        var sx = 0.05 + rngS.next() * 0.90;
        var sy = 0.06 + rngS.next() * 0.80;
        var gold = si % 2 === 0;
        starPts.push({
          x: sx, y: sy,
          r: gold ? 255 : 220,
          g: gold ? 214 : 230,
          b: gold ? 150 : 255,
          alpha: 0.20 + rngS.next() * 0.38,
          size: 0.55 + rngS.next() * 0.55,
          role: 'star'
        });
      }
      return { type: 'ambient-stars', points: starPts, warnings: [] };
    }
    if (scene.type === 'heart-infinity') {
      return F.generateHeart(Math.min(capacity, Math.round(capacity * 0.82)), { scale: 0.0185, cx: 0.5, cy: 0.48 });
    }
    if (scene.type === 'portrait') {
      var pRes = (typeof scene.photoIndex === 'number' && this.portraitResults[scene.photoIndex])
        ? this.portraitResults[scene.photoIndex]
        : this.portraitResult;
      if (pRes && pRes.ok && pRes.points.length > 0) {
        return {
          type: 'portrait',
          points: pRes.points,
          warnings: pRes.warnings || []
        };
      }
      // Honest placeholder when no valid portrait is loaded (never fakes a face!)
      var circle = F.generateCircle(Math.min(capacity, 900), { radius: 0.25 });
      circle.warnings = pRes && pRes.warnings && pRes.warnings.length
        ? pRes.warnings.slice()
        : ['No photo loaded for Portrait Slot — showing neutral ring placeholder.'];
      return circle;
    }
    if (scene.type === 'closing') {
      return F.generateLaunchGrid(capacity);
    }
    if (scene.type === 'formation') {
      if (scene.formation === 'globe') return F.generateGlobe(capacity);
      if (scene.formation === 'heart') return F.generateHeart(Math.min(capacity, Math.round(capacity * 0.85)));
      if (scene.formation === 'infinity') return F.generateInfinity(Math.min(capacity, Math.round(capacity * 0.8)));
      if (scene.formation === 'star') return F.generateStar(Math.min(capacity, Math.round(capacity * 0.72)));
      if (scene.formation === 'circle') return F.generateCircle(Math.min(capacity, Math.round(capacity * 0.7)));
      return F.generateGlobe(capacity);
    }
    if (scene.type === 'text') {
      var txt = (this.customText || '').trim();
      if (!txt) {
        return F.generateInfinity(Math.min(capacity, Math.round(capacity * 0.8)));
      }
      return F.generateText(txt, {
        canvasFactory: this.canvasFactory,
        maxPoints: Math.min(capacity, 2200),
        stepUnits: 0.34,
        heightNorm: 0.22
      });
    }
    if (scene.type === 'finale') {
      return F.generateFinale({
        canvasFactory: this.canvasFactory,
        stepUnits: 0.32,
        heightNorm: 0.24
      });
    }
    return F.generateGlobe(capacity);
  };

  /**
   * Compiles all scene formations into fixed-capacity matched slot arrays.
   * Called ONLY on setup / tier change / portrait change / custom text edit —
   * NEVER on viewport resize or per animation frame.
   */
  Choreographer.prototype.compileTimeline = function () {
    var cap = this.pool.getCapacity();
    var matcher = NS.BandMatcher;
    this._sceneSlots = new Array(this.scenes.length);
    this._sceneWarnings = [];
    this._transitionStats = [];

    var prevSlots = null;
    for (var i = 0; i < this.scenes.length; i++) {
      var scene = this.scenes[i];
      var generated = this._generateRawForScene(scene, cap);
      if (generated.warnings && generated.warnings.length > 0) {
        for (var w = 0; w < generated.warnings.length; w++) {
          this._sceneWarnings.push({ sceneId: scene.id, message: generated.warnings[w] });
        }
      }

      var normalized = matcher.normalizeToCapacity(generated.points, cap, { seed: this.seed + i * 97 });
      var matched = prevSlots
        ? matcher.matchByBands(prevSlots, normalized.slots)
        : normalized.slots;

      if (prevSlots) {
        var diag = matcher.analyzeTransition(prevSlots, matched);
        diag.fromScene = this.scenes[i - 1].id;
        diag.toScene = scene.id;
        this._transitionStats.push(diag);
      }

      this._sceneSlots[i] = {
        scene: scene,
        slots: matched,
        meta: {
          sourceCount: normalized.sourceCount,
          activeCount: normalized.activeCount,
          parkedCount: normalized.parkedCount,
          trimmedCount: normalized.trimmedCount
        }
      };
      prevSlots = matched;
    }

    this._compileCount++;
  };

  Choreographer.prototype.getCompileCount = function () {
    return this._compileCount;
  };

  Choreographer.prototype.getWarnings = function () {
    return this._sceneWarnings.slice();
  };

  Choreographer.prototype.getTransitionStats = function () {
    return this._transitionStats.slice();
  };

  Choreographer.prototype.getSceneMeta = function (sceneIndex) {
    var entry = this._sceneSlots[sceneIndex];
    return entry ? entry.meta : null;
  };

  Choreographer.prototype._findSceneIndex = function (timeSec) {
    for (var i = 0; i < this.scenes.length; i++) {
      var s = this.scenes[i];
      if (timeSec >= s.startSec && timeSec < s.startSec + s.durationSec) {
        return i;
      }
    }
    return Math.max(0, this.scenes.length - 1);
  };

  /**
   * Pure function of timeSec: fills the reusable typed-array ParticlePool in place
   * with zero per-particle object allocations.
   */
  Choreographer.prototype.evaluateAt = function (timeSec) {
    var pool = this.pool;
    var cap = pool.getCapacity();
    if (this._sceneSlots.length === 0) return pool;

    var t = Math.max(0, Number.isFinite(timeSec) ? timeSec : 0);
    var idx = this._findSceneIndex(t);
    var curEntry = this._sceneSlots[idx];
    var curScene = curEntry.scene;
    var curSlots = curEntry.slots;
    var prevSlots = idx > 0 ? this._sceneSlots[idx - 1].slots : curSlots;

    var prevScene = idx > 0 ? this.scenes[idx - 1] : curScene;
    var localT = Math.max(0, t - curScene.startSec);
    var isPhotoToPhoto = curScene.type === 'portrait' && idx > 0 && prevScene.type === 'portrait';
    var transDur = curScene.type === 'portrait'
      ? Math.min(1.35, curScene.durationSec * 0.35)
      : Math.min(this.transitionSec, curScene.durationSec * 0.55);
    var baseProgress = idx === 0 ? 1 : (transDur > 0 ? localT / transDur : 1);
    var smoother = NS.Math.smootherstep;
    var rotY = curScene.formation === 'globe' ? localT * 0.75 : 0;
    var cosR = Math.cos(rotY);
    var sinR = Math.sin(rotY);
    var prevIsGlobe = idx > 0 && prevScene.formation === 'globe';
    var prevRotY = prevIsGlobe ? prevScene.durationSec * 0.75 : 0;
    var prevCosR = Math.cos(prevRotY);
    var prevSinR = Math.sin(prevRotY);
    var isPortraitHold = curScene.type === 'portrait' && localT > transDur * 0.6;
    var breathScale = isPortraitHold ? 1 + 0.005 * Math.sin((Math.PI * 2 * localT) / 4.8) : 1;
    var closingFade = curScene.type === 'closing'
      ? Math.max(0, 1 - smoother(localT / Math.max(0.5, curScene.durationSec)))
      : (curScene.type === 'finale' && localT > curScene.durationSec - 2.2
          ? Math.max(0, 1 - smoother((localT - (curScene.durationSec - 2.2)) / 2.2))
          : 1);

    // Smooth heart -> infinity morph inside 'heart-infinity' scene (first half heart, second half infinity)
    var infMorph = curScene.type === 'heart-infinity'
      ? smoother(NS.Math.clamp((localT - curScene.durationSec * 0.34) / (curScene.durationSec * 0.42), 0, 1))
      : 0;
    var swirlAngle = curScene.type === 'ready-swirl' ? localT * 1.45 : 0;
    var swirlCos = Math.cos(swirlAngle);
    var swirlSin = Math.sin(swirlAngle);

    // Distinct perimeter drone motifs for Q1..Q7, Recap, and Letter passages (never obscure center text!)
    var activeMotif = '';
    var motifLocalT = localT;
    var motifDur = Math.max(0.5, curScene.durationSec);
    if (curScene.id === 'quotations' && NS.ContentPack && NS.ContentPack.getActiveQuotation) {
      var aq = NS.ContentPack.getActiveQuotation(t);
      if (aq) {
        activeMotif = aq.motif || '';
        motifLocalT = Math.max(0, t - aq.startSec);
        motifDur = Math.max(0.5, aq.endSec - aq.startSec);
      }
    } else if (curScene.id === 'letter' && NS.ContentPack && NS.ContentPack.getActiveLetterPart) {
      var al = NS.ContentPack.getActiveLetterPart(t);
      if (al) {
        activeMotif = al.motif || '';
        motifLocalT = Math.max(0, t - al.startSec);
        motifDur = Math.max(0.5, al.endSec - al.startSec);
      }
    }
    var motifU = motifDur > 0 ? Math.min(1, motifLocalT / motifDur) : 0;
    var motifEnv = activeMotif ? Math.min(1, motifU / 0.14) * (motifU > 0.88 ? Math.max(0, (1 - motifU) / 0.12) : 1) : 0;
    var motifCount = activeMotif === 'grand-reveal' ? 280 : (activeMotif ? 160 : 0);

    var active = 0;
    var parked = 0;

    for (var i = 0; i < cap; i++) {
      var a = prevSlots[i];
      var b = curSlots[i];
      var stg = pool.stagger[i];
      var qRaw = baseProgress >= 1 ? 1 : (baseProgress - stg) / Math.max(0.001, 1 - stg);
      var q = smoother(qRaw);

      var ax = a.x, ay = a.y, aa = a.alpha;
      var bx = b.x, by = b.y, ba = b.alpha;

      // Preserve exact final rotated globe coordinates at the globe->next boundary
      if (prevIsGlobe && a.role === 'globe' && a.gx !== undefined) {
        var prx = a.gx * prevCosR + a.gz * prevSinR;
        var prz = -a.gx * prevSinR + a.gz * prevCosR;
        var pPersp = 1 / (1.85 - prz * 0.55);
        ax = 0.5 + prx * 0.44 * pPersp;
        ay = 0.5 + a.gy * 0.44 * pPersp;
        aa = 0.32 + 0.68 * ((prz + 1) * 0.5);
      }

      // Rotate globe points in 3D when in globe formation
      if (b.role === 'globe' && b.gx !== undefined) {
        var rx = b.gx * cosR + b.gz * sinR;
        var rz = -b.gx * sinR + b.gz * cosR;
        var persp = 1 / (1.85 - rz * 0.55);
        bx = 0.5 + rx * 0.44 * persp;
        by = 0.5 + b.gy * 0.44 * persp;
        ba = 0.32 + 0.68 * ((rz + 1) * 0.5);
      }

      if (breathScale !== 1 && !b.parked) {
        bx = 0.5 + (bx - 0.5) * breathScale;
        by = 0.5 + (by - 0.5) * breathScale;
      }

      // Playful particle swirl for "Ready aa, Madam?" scene
      if (swirlAngle !== 0 && !b.parked) {
        var rdx = bx - 0.5;
        var rdy = by - 0.5;
        var pulse = 1 + 0.14 * Math.sin(localT * 3.0 + i * 0.03);
        bx = 0.5 + (rdx * swirlCos - rdy * swirlSin) * pulse;
        by = 0.5 + (rdx * swirlSin + rdy * swirlCos) * pulse;
      }

      // Smooth Heart -> Infinity morph inside 'heart-infinity' scene
      if (infMorph > 0 && !b.parked) {
        var tt = (i / Math.max(1, cap)) * Math.PI * 2 + localT * 0.45;
        var denom = 1 + Math.sin(tt) * Math.sin(tt);
        var ix = 0.5 + (Math.cos(tt) / denom) * 0.36;
        var iy = 0.48 + ((Math.sin(tt) * Math.cos(tt)) / denom) * 0.32;
        bx = bx + (ix - bx) * infMorph;
        by = by + (iy - by) * infMorph;
      }

      var px = ax + (bx - ax) * q;
      var py = ay + (by - ay) * q;
      var pa = (aa + (ba - aa) * q) * closingFade;
      var pr = Math.round(a.r + (b.r - a.r) * q);
      var pg = Math.round(a.g + (b.g - a.g) * q);
      var pb = Math.round(a.b + (b.b - a.b) * q);
      var psz = a.size + (b.size - a.size) * q;

      // Coordinated cinematic drone-fleet arc lift during photo-to-photo transitions ONLY.
      // Pure 2D rotation matrix (zero per-particle atan2/sqrt/cos/sin!) — vanishes identically at q===0 and q===1.
      if (isPhotoToPhoto && q > 0.001 && q < 0.999) {
        var arc = Math.sin(q * Math.PI);
        var swirl = arc * 0.58;
        var ca = Math.cos(swirl);
        var sa = Math.sin(swirl);
        var dx = px - 0.5;
        var dy = py - 0.46;
        var lift = 1 + arc * (0.14 + 0.12 * ((i % 7) / 6));
        px = 0.5 + (dx * ca - dy * sa) * lift;
        py = 0.46 + (dx * sa + dy * ca) * (0.85 * lift + 0.15);
        // Subtle warm golden mid-flight shimmer; blends back to exact portrait RGB as q -> 1
        var gMix = arc * 0.42;
        pr = (pr + (255 - pr) * gMix) | 0;
        pg = (pg + (222 - pg) * gMix) | 0;
        pb = (pb + (165 - pb) * gMix) | 0;
        pa = Math.min(1, pa + arc * 0.14);
      }

      // Apply purposeful, non-obscuring perimeter drone motif for first motifCount drones
      if (activeMotif && i < motifCount && motifEnv > 0.01) {
        var u = i / motifCount;
        var theta = u * Math.PI * 2;
        var mx = px, my = py, ma = 0.72 * motifEnv;
        var mr = 255, mg = 212, mb = 136, msz = 1.25;

        if (activeMotif === 'constellation-trail' || activeMotif === 'light-trail') {
          // Graceful sweeping golden arc above & below message
          var top = i % 2 === 0;
          var s = (Math.floor(i / 2) / (motifCount * 0.5));
          mx = 0.10 + s * 0.80;
          var wave = Math.sin(s * Math.PI * 2 + motifLocalT * 1.1) * 0.035;
          my = (top ? 0.27 : 0.69) + wave;
          ma = (0.45 + 0.45 * Math.sin(s * Math.PI)) * motifEnv;
        } else if (activeMotif === 'orbiting-hearts') {
          // Playful golden & rose lights orbiting safely around text ellipse
          var oa = theta + motifLocalT * 0.65;
          var wobble = 1 + 0.08 * Math.sin(oa * 3 + motifLocalT * 2);
          mx = 0.5 + Math.cos(oa) * 0.40 * wobble;
          my = 0.48 + Math.sin(oa) * 0.21 * wobble;
          if (i % 3 === 0) { mr = 255; mg = 148; mb = 186; }
          ma = (0.55 + 0.35 * Math.sin(theta * 5 + motifLocalT * 2.4)) * motifEnv;
          msz = 1.35;
        } else if (activeMotif === 'pulsing-heart' || activeMotif === 'protective-heart' || activeMotif === 'small-heart') {
          // Wide heart halo framing message cleanly (heart-shaped perimeter, never over center!)
          var hp = activeMotif === 'small-heart' ? 0.0175 : 0.0235;
          var hPulse = hp * (1 + 0.035 * Math.sin(motifLocalT * 2.8));
          var hx = 16 * Math.pow(Math.sin(theta), 3);
          var hy = -(13 * Math.cos(theta) - 5 * Math.cos(2 * theta) - 2 * Math.cos(3 * theta) - Math.cos(4 * theta));
          mx = 0.5 + hx * hPulse * (activeMotif === 'protective-heart' ? 1.15 : 1.0);
          my = (activeMotif === 'small-heart' ? 0.47 : 0.48) + hy * hPulse * 0.68;
          if (activeMotif === 'protective-heart' && i % 4 === 0) {
            mr = 255; mg = 226; mb = 175; ma = 0.45 * motifEnv;
          } else {
            mr = 255; mg = 158; mb = 188; ma = 0.68 * motifEnv;
          }
          msz = activeMotif === 'small-heart' ? 1.15 : 1.35;
        } else if (activeMotif === 'rising-dreams' || activeMotif === 'rising-sparks') {
          // Slow upward-moving golden light streams on the left & right flanks
          var right = i % 2 === 0;
          var lane = ((Math.floor(i / 2) % 4) - 1.5) * 0.028;
          mx = (right ? 0.87 : 0.13) + lane;
          my = 0.82 - ((u * 2.3 + motifLocalT * 0.14) % 0.72);
          ma = (0.35 + 0.55 * Math.sin((my - 0.10) / 0.72 * Math.PI)) * motifEnv;
          msz = 1.2 + (i % 3) * 0.2;
        } else if (activeMotif === 'infinity-frame') {
          // Elegant wide infinity trail framing the quote
          var it = theta + motifLocalT * 0.55;
          var iden = 1 + Math.sin(it) * Math.sin(it);
          mx = 0.5 + (Math.cos(it) / iden) * 0.42;
          my = 0.48 + ((Math.sin(it) * Math.cos(it)) / iden) * 0.44;
          mr = 255; mg = 222; mb = 154;
          ma = (0.48 + 0.40 * Math.cos(it * 2 - motifLocalT * 2)) * motifEnv;
          msz = 1.35;
        } else if (activeMotif === 'grand-reveal') {
          // Grand Q7 reveal: wide glowing heart + expanding golden sparkle burst!
          if (i < 180) {
            var gt = (i / 180) * Math.PI * 2;
            var gp = 0.0245 * (1 + 0.045 * Math.sin(motifLocalT * 3.1));
            var ghx = 16 * Math.pow(Math.sin(gt), 3);
            var ghy = -(13 * Math.cos(gt) - 5 * Math.cos(2 * gt) - 2 * Math.cos(3 * gt) - Math.cos(4 * gt));
            mx = 0.5 + ghx * gp;
            my = 0.47 + ghy * gp * 0.72;
            mr = i % 3 === 0 ? 255 : 255;
            mg = i % 3 === 0 ? 150 : 214;
            mb = i % 3 === 0 ? 182 : 122;
            ma = 0.85 * motifEnv;
            msz = 1.55;
          } else {
            var bu = (i - 180) / 100;
            var ba2 = bu * Math.PI * 2 + motifLocalT * 0.2;
            var brad = 0.24 + ((motifLocalT * 0.08 + bu * 0.35) % 0.22);
            mx = 0.5 + Math.cos(ba2) * brad;
            my = 0.47 + Math.sin(ba2) * brad * 0.65;
            mr = 255; mg = 228; mb = 160;
            ma = 0.62 * motifEnv;
            msz = 1.25;
          }
        } else if (activeMotif === 'soft-arc' || activeMotif === 'soft-border') {
          // Soft intimate horizontal borders above and below letter passage
          var isTop = i % 2 === 0;
          var bu2 = Math.floor(i / 2) / (motifCount * 0.5);
          mx = 0.14 + bu2 * 0.72;
          my = isTop ? 0.30 : 0.66;
          if (activeMotif === 'soft-arc') my += (isTop ? -1 : 1) * Math.sin(bu2 * Math.PI) * 0.025;
          ma = 0.46 * motifEnv * Math.sin(bu2 * Math.PI);
          msz = 1.1;
        } else if (activeMotif === 'golden-stars') {
          // Gentle twinkling outer-ring stars around letter
          var sa = theta + motifLocalT * 0.12;
          var sr = 0.40 + (i % 5) * 0.018;
          mx = 0.5 + Math.cos(sa) * sr;
          my = 0.48 + Math.sin(sa) * sr * 0.55;
          ma = (0.35 + 0.40 * Math.sin(motifLocalT * 2.5 + i)) * motifEnv;
          msz = 1.15;
        }

        px = mx; py = my; pa = Math.max(pa, ma);
        pr = mr; pg = mg; pb = mb; psz = msz;
      }

      pool.x[i] = px;
      pool.y[i] = py;
      pool.r[i] = pr;
      pool.g[i] = pg;
      pool.b[i] = pb;
      pool.alpha[i] = pa;
      pool.size[i] = psz;
      var isParked = pa <= 0.02 || (q >= 1 && b.parked && !(activeMotif && i < motifCount && motifEnv > 0.01));
      pool.parked[i] = isParked ? 1 : 0;
      if (isParked) parked++;
      else active++;
    }

    pool.activeCount = active;
    pool.parkedCount = parked;
    return pool;
  };

  NS.Choreographer = Choreographer;
})(typeof globalThis !== 'undefined' ? globalThis : window);
