/* Birthday Drone Show — Master Final Approved Content Pack
 * Contains ONLY user-approved verbatim text:
 * - Opening: "A small digital surprise for you, Sravssammaa ❤️"
 * - Playful: "Ready aa, Madam? ✨"
 * - Exact 6 photo captions (photo_06, 07, 08, 10, 02, 03)
 * - Exact 35 affectionate nicknames (sky-scattered staggered waves)
 * - EXACTLY 7 approved romantic quotations (mandatory order, Q7 highlighted)
 * - Complete 10-part personal birthday letter (verbatim voice & Telugu terms)
 * - Mandatory finale: MY LOVE ❤️
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});

  var OPENING_TEXT = 'A small digital surprise for you, Sravssammaa \u2764\uFE0F';
  var OPENING_CAPTION = 'Tonight, the stars shine a little brighter\u2026 \u2728';
  var READY_TEXT = 'Ready aa, Madam? \u2728';

  // Exact 6 photos x 5.5s = 33.0s (7.0s -> 40.0s: 1.35s drone morph + 4.15s full-clarity hold)
  var PHOTO_CAPTIONS = Object.freeze([
    Object.freeze({ key: 'photo_06', file: 'photo_06_enhanced_2x.png', role: 'solo',   caption: 'Your smile has a beautiful way of making every moment brighter. \uD83C\uDF37',                          startSec: 7.0,  endSec: 12.5 }),
    Object.freeze({ key: 'photo_07', file: 'photo_07_enhanced_2x.png', role: 'solo',   caption: 'Simply beautiful, just the way you are. \uD83D\uDC96',                                                 startSec: 12.5, endSec: 18.0 }),
    Object.freeze({ key: 'photo_08', file: 'photo_08_enhanced_2x.png', role: 'solo',   caption: 'Never lose the little spark that makes you uniquely you. \uD83E\uDD8B',                                startSec: 18.0, endSec: 23.5 }),
    Object.freeze({ key: 'photo_10', file: 'photo_10_enhanced_2x.png', role: 'solo',   caption: 'Some people are special without even trying, and you are one of them for me. \uD83C\uDF39',            startSec: 23.5, endSec: 29.0 }),
    Object.freeze({ key: 'photo_02', file: 'photo_02_enhanced_2x.png', role: 'couple', caption: 'The moments that mean the most are the ones with you in them. \uD83E\uDD79',                           startSec: 29.0, endSec: 34.5 }),
    Object.freeze({ key: 'photo_03', file: 'photo_03_enhanced_2x.png', role: 'couple', caption: 'If I could choose all over again, I would still choose every moment with you. \u267E\uFE0F',           startSec: 34.5, endSec: 40.0 })
  ]);

  // Exact 35 user-supplied affectionate nicknames (zero invented additions, zero "Nen poledhu" prefix)
  var NICKNAMES = Object.freeze([
    'Maa',
    'Thalli',
    'Bangaram',
    'Darling',
    'Vajram',
    'Chitti Thalli',
    'Bangarthalli',
    'Chitti Vajram',
    'Sravssii',
    'Sravssii Chinnammaaaaa',
    'Kutti Thalli',
    'Kutti Vajram',
    'Sravsiii',
    'Kutti Nannaa',
    'Vajraluu',
    'Ammuluu',
    'Bujjithalli',
    'Bujjibangaramm',
    'Ammulu Vajram',
    'Madam',
    'My Dear Master',
    'My Dear Chosen One',
    'My Dear Boss',
    'Cutie',
    'Bujji Cutie',
    'My Dear Lovely Girl',
    'Gundekay',
    'Bujjoduu',
    'Chittoduu',
    'Meyyy',
    'Nannaa',
    'Kannammaa',
    'Bujjammaa',
    'Chitti Thandhirii',
    'My Dear Love'
  ]);

  // EXACTLY 7 romantic quotations in mandatory sequence (48.0s -> 83.0s = 35.0s)
  // Word-count calibrated comfortable reading times; full sentence revealed at once (zero typewriter).
  var QUOTATIONS = Object.freeze([
    Object.freeze({
      id: 1,
      motif: 'constellation-trail',
      text: 'Some people make ordinary moments magical\u2026 somehow, you make even the simplest moments unforgettable. \u2728',
      startSec: 48.0, endSec: 52.8, highlight: false
    }),
    Object.freeze({
      id: 2,
      motif: 'orbiting-hearts',
      text: "Your smile is becoming my favourite distraction\u2026 and honestly, I don't even want a cure. \uD83E\uDD79\u2764\uFE0F",
      startSec: 52.8, endSec: 57.6, highlight: false
    }),
    Object.freeze({
      id: 3,
      motif: 'pulsing-heart',
      text: "I don't know how you do it, but you make my heart smile without even trying. \uD83D\uDC97",
      startSec: 57.6, endSec: 62.4, highlight: false
    }),
    Object.freeze({
      id: 4,
      motif: 'rising-dreams',
      text: 'You deserve a universe full of happiness, endless reasons to smile and dreams that come true. \u2764\uFE0F',
      startSec: 62.4, endSec: 67.2, highlight: false
    }),
    Object.freeze({
      id: 5,
      motif: 'infinity-frame',
      text: 'If I could steal one thing from this universe, it would be a little more time with you. \uD83E\uDEF6',
      startSec: 67.2, endSec: 72.0, highlight: false
    }),
    Object.freeze({
      id: 6,
      motif: 'protective-heart',
      text: 'And if you ever forget how special you are, let me remind you a million times. \uD83D\uDC9E',
      startSec: 72.0, endSec: 76.6, highlight: false
    }),
    Object.freeze({
      id: 7,
      motif: 'grand-reveal',
      text: 'Out of all the beautiful possibilities in this world\u2026 YOU ARE THE ONE. \u2764\uFE0F',
      startSec: 76.6, endSec: 83.0, highlight: true
    })
  ]);

  // Complete 10-part personal birthday letter (83.0s -> 136.0s = 53.0s)
  // Word-count calibrated comfortable reading times; full passage revealed at once (zero typewriter).
  var PERSONAL_LETTER = Object.freeze([
    Object.freeze({
      part: 1,
      motif: 'small-heart',
      text: 'Happiest birthday, Thalli! \u2764\uFE0F\nLove you so much, Maa.',
      startSec: 83.0, endSec: 86.8
    }),
    Object.freeze({
      part: 2,
      motif: 'soft-arc',
      text: "I know I may hurt you sometimes, and I'm truly sorry for those moments.\nI cannot promise that I'll always be perfect, but I can promise to keep becoming a better version of myself.",
      startSec: 86.8, endSec: 94.0
    }),
    Object.freeze({
      part: 3,
      motif: 'golden-stars',
      text: 'Love you for everything, Maa.\nSorry for everything, Vajram.\nNaa Chinni Thalli, stay healthy, stay safe and stay strong.',
      startSec: 94.0, endSec: 99.0
    }),
    Object.freeze({
      part: 4,
      motif: 'light-trail',
      text: 'You are already a wonderful person.\nNever change who you are because of bad influences.\nKeep going, keep growing and continue being the beautiful person you are.',
      startSec: 99.0, endSec: 105.2
    }),
    Object.freeze({
      part: 5,
      motif: 'soft-border',
      text: "You may not realise how strong you are, but I believe in you.\nEverything will fall into place. Don't worry. Believe in yourself.",
      startSec: 105.2, endSec: 110.8
    }),
    Object.freeze({
      part: 6,
      motif: 'small-heart',
      text: 'God brought us together, and I hope He keeps us together forever. \u2764\uFE0F',
      startSec: 110.8, endSec: 114.8
    }),
    Object.freeze({
      part: 7,
      motif: 'rising-sparks',
      text: "Let's study well, work hard and achieve all the dreams we are aiming for together.\nUmmaahhhhh! \uD83D\uDE18\nNannaaaa, love you so much!",
      startSec: 114.8, endSec: 119.6
    }),
    Object.freeze({
      part: 8,
      motif: 'soft-arc',
      text: 'Once again, happiest birthday, Maa! \uD83C\uDF82\nMay the year ahead bring all your dreams closer, fill your life with positive thoughts, happiness, good health, safety and beautiful memories.',
      startSec: 119.6, endSec: 126.0
    }),
    Object.freeze({
      part: 9,
      motif: 'golden-stars',
      text: "I'm lucky to have you in my life, Bangaram.\nI'm proud of you, Thalli, and the way you keep moving forward in every aspect of your life.\nCome on, keep going, Sravsiii! \u2764\uFE0F",
      startSec: 126.0, endSec: 132.2
    }),
    Object.freeze({
      part: 10,
      motif: 'light-trail',
      text: 'Yay yayyy! Party eppuduu mariiii?\nHehehehe! \uD83C\uDF89',
      startSec: 132.2, endSec: 136.0
    })
  ]);

  // Verified ZERO-CROP per-photo facial importance ellipses inside wider lossless ROIs
  var FACE_REGIONS = Object.freeze({
    photo_06: Object.freeze([Object.freeze({ cx: 0.40, cy: 0.34, rx: 0.25, ry: 0.24 })]),
    photo_07: Object.freeze([Object.freeze({ cx: 0.48, cy: 0.42, rx: 0.36, ry: 0.32 })]),
    photo_08: Object.freeze([
      Object.freeze({ cx: 0.48, cy: 0.22, rx: 0.22, ry: 0.20 }),
      Object.freeze({ cx: 0.40, cy: 0.56, rx: 0.22, ry: 0.16 })
    ]),
    photo_10: Object.freeze([Object.freeze({ cx: 0.50, cy: 0.44, rx: 0.38, ry: 0.32 })]),
    photo_02: Object.freeze([
      Object.freeze({ cx: 0.36, cy: 0.30, rx: 0.27, ry: 0.24 }),
      Object.freeze({ cx: 0.78, cy: 0.50, rx: 0.28, ry: 0.25 })
    ]),
    photo_03: Object.freeze([
      Object.freeze({ cx: 0.38, cy: 0.48, rx: 0.25, ry: 0.24 }),
      Object.freeze({ cx: 0.64, cy: 0.33, rx: 0.25, ry: 0.24 })
    ])
  });

  // Build collision-aware sky-scattered layout for ALL 35 nicknames (5 waves x 7 names)
  // Window: 34.0s -> 42.0s (8.0s total). Even/odd waves use alternating non-overlapping
  // sky positions so incoming and outgoing waves NEVER collide at the same coordinates.
  var NICKNAME_LAYOUT = (function () {
    var layoutA = [
      { x: 24, y: 12 }, { x: 74, y: 14 },
      { x: 50, y: 26 },
      { x: 22, y: 39 }, { x: 76, y: 41 },
      { x: 24, y: 56 }, { x: 74, y: 58 }
    ];
    var layoutB = [
      { x: 50, y: 10 },
      { x: 26, y: 25 }, { x: 74, y: 27 },
      { x: 50, y: 46 },
      { x: 24, y: 66 }, { x: 76, y: 67 },
      { x: 50, y: 74 }
    ];
    var waveCount = 5;
    var perWave = 7;
    var winStart = 40.0;
    var winDur = 8.0;
    var waveDur = 1.90;
    var step = (winDur - waveDur) / (waveCount - 1);
    var out = [];
    for (var i = 0; i < NICKNAMES.length; i++) {
      var w = Math.floor(i / perWave);
      var slot = i % perWave;
      var base = (w % 2 === 0 ? layoutA : layoutB)[slot];
      var jx = ((i * 7) % 5) - 2;
      var jy = ((i * 5) % 3) - 1;
      var start = winStart + w * step + (slot % 3) * 0.04;
      out.push(Object.freeze({
        text: NICKNAMES[i],
        wave: w,
        xPct: Math.max(14, Math.min(86, base.x + jx)),
        yPct: Math.max(9, Math.min(76, base.y + jy)),
        startSec: Number(start.toFixed(2)),
        endSec: Number(Math.min(48.0, start + waveDur).toFixed(2)),
        tone: i % 3 === 0 ? 'gold' : (i % 3 === 1 ? 'white' : 'rose')
      }));
    }
    return Object.freeze(out);
  })();

  function getActiveCaption(timeSec) {
    for (var i = 0; i < PHOTO_CAPTIONS.length; i++) {
      var c = PHOTO_CAPTIONS[i];
      if (timeSec >= c.startSec && timeSec < c.endSec) {
        return { text: c.caption, startSec: c.startSec, endSec: c.endSec, key: c.key, kind: 'photo' };
      }
    }
    return null;
  }

  function getActivePhotoKey(timeSec) {
    for (var i = 0; i < PHOTO_CAPTIONS.length; i++) {
      var c = PHOTO_CAPTIONS[i];
      if (timeSec >= c.startSec && timeSec < c.endSec) return c.key;
    }
    return PHOTO_CAPTIONS[0].key;
  }

  function getActiveQuotation(timeSec) {
    for (var i = 0; i < QUOTATIONS.length; i++) {
      var q = QUOTATIONS[i];
      if (timeSec >= q.startSec && timeSec < q.endSec) return q;
    }
    return null;
  }

  function getActiveLetterPart(timeSec) {
    for (var i = 0; i < PERSONAL_LETTER.length; i++) {
      var p = PERSONAL_LETTER[i];
      if (timeSec >= p.startSec && timeSec < p.endSec) return p;
    }
    return null;
  }

  function getVisibleNicknames(timeSec) {
    var list = [];
    for (var i = 0; i < NICKNAME_LAYOUT.length; i++) {
      var n = NICKNAME_LAYOUT[i];
      if (timeSec >= n.startSec && timeSec < n.endSec) list.push(n);
    }
    return list;
  }

  NS.ContentPack = {
    OPENING_TEXT: OPENING_TEXT,
    OPENING_CAPTION: OPENING_CAPTION,
    READY_TEXT: READY_TEXT,
    PHOTO_CAPTIONS: PHOTO_CAPTIONS,
    NICKNAMES: NICKNAMES,
    NICKNAME_LAYOUT: NICKNAME_LAYOUT,
    QUOTATIONS: QUOTATIONS,
    PERSONAL_LETTER: PERSONAL_LETTER,
    FACE_REGIONS: FACE_REGIONS,
    FINALE_DISPLAY_TEXT: '\uD83D\uDC96\u267E\uFE0F\uD83E\uDDFFMY LOVE\uD83E\uDDFF\u267E\uFE0F\uD83D\uDC96',
    FINALE_VECTOR_TEXT: 'MY LOVE',
    getActiveCaption: getActiveCaption,
    getActivePhotoKey: getActivePhotoKey,
    getActiveQuotation: getActiveQuotation,
    getActiveLetterPart: getActiveLetterPart,
    getVisibleNicknames: getVisibleNicknames
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
