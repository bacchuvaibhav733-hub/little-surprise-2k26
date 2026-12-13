/* Birthday Drone Show — Master Final 150-Second Timeline (ZERO Globe, ZERO Recap)
 * Emotional arc:
 *   Opening Heart (4s) -> Ready aa, Madam? (3s)
 *   -> 6 Consecutive Portrait Scenes (33s: 5.5s each = 1.35s drone morph + 4.15s full-clarity hold)
 *   -> 35 Nicknames Sky (8s) -> 7 Complete Romantic Quotations (35s, distinct drone motifs)
 *   -> 10 Complete Personal Birthday Letter Passages (53s, intimate drone motifs)
 *   -> Heart-to-Infinity (6s) -> Grand MY LOVE finale (8s).
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  NS.MasterTimeline = Object.freeze({
    durationSec: 150,
    scenes: Object.freeze([
      Object.freeze({ id: 'opening',        type: 'opening-heart',  label: 'Opening Surprise',            startSec: 0,    durationSec: 4,   fireworksIntensity: 0.14 }),
      Object.freeze({ id: 'ready',          type: 'ready-swirl',    label: 'Ready aa, Madam?',            startSec: 4,    durationSec: 3,   fireworksIntensity: 0.20 }),
      Object.freeze({ id: 'photo-06',       type: 'portrait',       photoIndex: 0, label: 'Memory 1 of 6', startSec: 7,    durationSec: 5.5, fireworksIntensity: 0.16 }),
      Object.freeze({ id: 'photo-07',       type: 'portrait',       photoIndex: 1, label: 'Memory 2 of 6', startSec: 12.5, durationSec: 5.5, fireworksIntensity: 0.16 }),
      Object.freeze({ id: 'photo-08',       type: 'portrait',       photoIndex: 2, label: 'Memory 3 of 6', startSec: 18,   durationSec: 5.5, fireworksIntensity: 0.16 }),
      Object.freeze({ id: 'photo-10',       type: 'portrait',       photoIndex: 3, label: 'Memory 4 of 6', startSec: 23.5, durationSec: 5.5, fireworksIntensity: 0.16 }),
      Object.freeze({ id: 'photo-02',       type: 'portrait',       photoIndex: 4, label: 'Memory 5 of 6', startSec: 29,   durationSec: 5.5, fireworksIntensity: 0.18 }),
      Object.freeze({ id: 'photo-03',       type: 'portrait',       photoIndex: 5, label: 'Memory 6 of 6', startSec: 34.5, durationSec: 5.5, fireworksIntensity: 0.20 }),
      Object.freeze({ id: 'nicknames',      type: 'ambient-stars',  label: 'Sky Full of Affection',       startSec: 40,   durationSec: 8,   fireworksIntensity: 0.28 }),
      Object.freeze({ id: 'quotations',     type: 'ambient-stars',  label: 'Seven Romantic Quotes',       startSec: 48,   durationSec: 35,  fireworksIntensity: 0.22 }),
      Object.freeze({ id: 'letter',         type: 'ambient-stars',  label: 'Personal Birthday Letter',    startSec: 83,   durationSec: 53,  fireworksIntensity: 0.14 }),
      Object.freeze({ id: 'heart-infinity', type: 'heart-infinity', label: 'Heart \u2192 Infinity',       startSec: 136,  durationSec: 6,   fireworksIntensity: 0.58 }),
      Object.freeze({ id: 'finale',         type: 'finale',         text: 'MY LOVE', label: 'MY LOVE \u2764\uFE0F', startSec: 142, durationSec: 8, fireworksIntensity: 0.92 })
    ])
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
