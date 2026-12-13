/* Birthday Drone Show — Final Stage 4 Application Bootstrap
 * Single authoritative ShowClock + dual-bus AudioGraph + PortraitCache +
 * Choreographer + pooled FireworksEngine + CinematicRenderer + AppUI.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  function bootstrap() {
    var config = NS.Config;
    var audioGraph = new NS.AudioGraph();
    var musicEngine = new NS.MusicEngine(audioGraph);
    var sfxEngine = new NS.SfxEngine(audioGraph);
    var audioSync = new NS.AudioSync({
      musicEngine: musicEngine,
      sfxEngine: sfxEngine,
      audioGraph: audioGraph
    });
    var master = NS.MasterTimeline;
    var activeScenes = master ? master.scenes : config.timeline.defaultScenes;
    var activeDuration = master ? master.durationSec : config.timeline.durationSec;

    var clock = new NS.ShowClock({
      durationSec: activeDuration,
      loop: config.timeline.loop,
      maxFrameDeltaSec: config.timeline.maxFrameDeltaSec,
      scenes: activeScenes,
      syncAdapter: audioSync
    });
    clock.attachVisibilityListener();

    var portraitCache = new NS.PortraitPipeline.PortraitCache();
    var choreographer = new NS.Choreographer({
      capacity: config.particles.tiers[config.particles.activeTier],
      scenes: activeScenes
    });
    var fireworks = new NS.FireworksEngine({
      maxSparks: 900,
      maxRockets: 10,
      maxFlashes: 12,
      sfxEngine: sfxEngine
    });
    var canvas = document.getElementById('stage-canvas');
    var renderer = new NS.CinematicRenderer(canvas);

    var ui = new NS.AppUI({
      clock: clock,
      audioGraph: audioGraph,
      musicEngine: musicEngine,
      sfxEngine: sfxEngine,
      choreographer: choreographer,
      portraitCache: portraitCache,
      renderer: renderer,
      fireworks: fireworks,
      config: config
    });

    global.addEventListener('resize', function () {
      renderer.resize();
    });

    var lastFrameMs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    // Seed a calm ambient glowing heart behind the setup card (NO globe!)
    var setupPreviewTime = 2.6;

    function frame(nowMs) {
      var rawDt = Math.max(0, (nowMs - lastFrameMs) / 1000);
      var dt = Math.min(0.05, rawDt);
      lastFrameMs = nowMs;

      if (ui._presenting) {
        var appliedDt = clock.tick(nowMs);
        var scene = clock.getActiveScene();
        var fwLevel = scene && typeof scene.fireworksIntensity === 'number' ? scene.fireworksIntensity : 0.3;
        if (clock.isPlaying() && !clock.isHidden()) {
          fireworks.step(appliedDt > 0 ? appliedDt : dt, renderer.width, renderer.height, renderer.getHorizonY(), fwLevel);
        }
        var pool = choreographer.evaluateAt(clock.getTime());
        renderer.render(pool, fireworks);
        ui.renderHud();
      } else {
        // Preview currently selected portrait behind setup card when user picks/crops a photo;
        // otherwise show the calm ambient glowing heart (zero globe, zero audio!)
        var previewT = 2.6;
        if (ui._previewSelectedPortrait && ui._activePhotoIdx >= 0) {
          previewT = 7 + ui._activePhotoIdx * 5.5 + 3.2; // full-clarity stationary hold frame!
        } else {
          setupPreviewTime = 2.2 + ((setupPreviewTime - 2.2 + dt * 0.25) % 1.4);
          previewT = setupPreviewTime;
        }
        var ambientPool = choreographer.evaluateAt(previewT);
        renderer.render(ambientPool, null);
      }

      global.requestAnimationFrame(frame);
    }

    NS.app = {
      config: config,
      clock: clock,
      audioGraph: audioGraph,
      musicEngine: musicEngine,
      sfxEngine: sfxEngine,
      audioSync: audioSync,
      portraitCache: portraitCache,
      choreographer: choreographer,
      fireworks: fireworks,
      renderer: renderer,
      ui: ui
    };

    global.requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
