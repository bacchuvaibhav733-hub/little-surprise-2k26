/* Birthday Drone Show — Central Configuration
 * Classic script (no ES modules) for direct file:// compatibility.
 * Zero external dependencies, URLs, or personal data.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  NS.Config = Object.freeze({
    appTitle: 'Birthday Drone Show',
    finalText: 'MY LOVE',
    customTextEnabled: true,
    defaultCustomText: '',
    maxCustomTextLength: 24,

    // Show timeline & looping
    timeline: Object.freeze({
      durationSec: 68,
      loop: false,
      maxFrameDeltaSec: 0.05,
      defaultScenes: Object.freeze([
        Object.freeze({ id: 'opening', type: 'opening', label: 'Opening Atmosphere', startSec: 0, durationSec: 3, fireworksIntensity: 0.18 }),
        Object.freeze({ id: 'globe', type: 'formation', formation: 'globe', label: 'Globe', startSec: 3, durationSec: 4, fireworksIntensity: 0.22 }),
        Object.freeze({ id: 'portrait-slot', type: 'portrait', photoIndex: 0, label: 'Portrait Reveal', startSec: 7, durationSec: 26, fireworksIntensity: 0.35 }),
        Object.freeze({ id: 'heart', type: 'formation', formation: 'heart', label: 'Heart', startSec: 33, durationSec: 7, fireworksIntensity: 0.6 }),
        Object.freeze({ id: 'infinity', type: 'formation', formation: 'infinity', label: 'Infinity', startSec: 40, durationSec: 6, fireworksIntensity: 0.5 }),
        Object.freeze({ id: 'custom-text', type: 'text', label: 'Custom Message', startSec: 46, durationSec: 6, fireworksIntensity: 0.55 }),
        Object.freeze({ id: 'buildup', type: 'formation', formation: 'star', label: 'Fireworks Build-up', startSec: 52, durationSec: 4, fireworksIntensity: 0.9 }),
        Object.freeze({ id: 'finale', type: 'finale', text: 'MY LOVE', label: 'Finale — MY LOVE', startSec: 56, durationSec: 9, fireworksIntensity: 0.95 }),
        Object.freeze({ id: 'closing', type: 'closing', label: 'Closing Night Sky', startSec: 65, durationSec: 3, fireworksIntensity: 0.3 })
      ])
    }),

    // Configurable particle benchmark tiers (unmeasured targets)
    particles: Object.freeze({
      tiers: Object.freeze({
        standard: 2500,
        high: 5000,
        ultra: 8000
      }),
      activeTier: 'high'
    }),

    // Renderer settings (Canvas 2D default; glow sprites benchmarkable in later stage)
    renderer: Object.freeze({
      mode: 'canvas2d',
      maxDpr: 2,
      glowSpritesEnabled: false
    }),

    // Audio defaults & limits
    audio: Object.freeze({
      musicDefaultVolume: 0.7,
      sfxDefaultVolume: 0.75,
      musicMutedByDefault: false,
      sfxMutedByDefault: false,
      maxSfxVoices: 16,
      compressorThresholdDb: -16,
      compressorKneeDb: 12,
      compressorRatio: 6,
      compressorAttackSec: 0.003,
      compressorReleaseSec: 0.25,
      muteRampSec: 0.015,
      noiseBufferSec: 2,
      crackleBufferSec: 1.1,
      driftSoftThresholdSec: 0.04,
      driftHardThresholdSec: 0.35,
      driftCorrectionRate: 0.25,
      supportedAudioExtensions: Object.freeze(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.webm', '.flac'])
    })
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
