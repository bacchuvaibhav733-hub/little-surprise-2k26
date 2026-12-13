/* Birthday Drone Show — Export Module (Priority PNG Snapshot + Gated Video Capability Check)
 * - PNG export renders to a dedicated offscreen canvas so live playback and
 *   audio are NEVER disturbed.
 * - Validates PNG data URL signature header and dimensions.
 * - Video export is capability-gated only (never claims support without browser test).
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});
  var PNG_SIGNATURE_B64 = 'iVBORw0KGgo'; // Base64 prefix of bytes 89 50 4E 47 0D 0A 1A 0A

  function isValidPngDataUrl(dataUrl) {
    if (typeof dataUrl !== 'string') return false;
    var prefix = 'data:image/png;base64,';
    if (dataUrl.indexOf(prefix) !== 0) return false;
    var b64 = dataUrl.slice(prefix.length);
    return b64.length > 64 && b64.indexOf(PNG_SIGNATURE_B64) === 0;
  }

  function detectVideoExportCapability() {
    var hasRecorder = typeof global.MediaRecorder === 'function';
    var probeCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    var hasCapture = Boolean(probeCanvas && typeof probeCanvas.captureStream === 'function');
    var supportedMime = '';

    if (hasRecorder && typeof global.MediaRecorder.isTypeSupported === 'function') {
      var candidates = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4'
      ];
      for (var i = 0; i < candidates.length; i++) {
        if (global.MediaRecorder.isTypeSupported(candidates[i])) {
          supportedMime = candidates[i];
          break;
        }
      }
    }

    return {
      supported: Boolean(hasRecorder && hasCapture && supportedMime),
      hasMediaRecorder: hasRecorder,
      hasCaptureStream: hasCapture,
      mimeType: supportedMime || null,
      status: hasRecorder && hasCapture && supportedMime ? 'available (best-effort, untested in hardware)' : 'unsupported in this browser'
    };
  }

  function exportSnapshotPng(renderer, choreographer, timeSec, fileName) {
    if (!renderer || !choreographer || typeof document === 'undefined') {
      return { ok: false, error: 'Renderer unavailable for PNG export.' };
    }

    var W = Math.max(320, renderer.width || 1280);
    var H = Math.max(240, renderer.height || 720);
    var dpr = Math.min(2, renderer.dpr || 1);

    var snap = document.createElement('canvas');
    snap.width = Math.round(W * dpr);
    snap.height = Math.round(H * dpr);
    var sctx = snap.getContext('2d');
    sctx.scale(dpr, dpr);

    // Evaluate desired moment & render 6 silent celebration bursts around edges
    var pool = choreographer.evaluateAt(timeSec);
    var fw = new NS.FireworksEngine({ maxSparks: 900, maxRockets: 0, maxFlashes: 8 });
    var horizonY = renderer.getHorizonY();
    var spots = [
      [W * 0.14, horizonY * 0.24],
      [W * 0.86, horizonY * 0.24],
      [W * 0.12, horizonY * 0.56],
      [W * 0.88, horizonY * 0.56],
      [W * 0.3, horizonY * 0.12],
      [W * 0.7, horizonY * 0.12]
    ];
    for (var i = 0; i < spots.length; i++) {
      fw.spawnBurst(spots[i][0], spots[i][1], W, H, { silent: true, count: 110 });
    }
    for (var s = 0; s < 14; s++) {
      fw.step(0.035, W, H, horizonY, 0);
    }

    renderer.renderToContext(sctx, W, H, pool, fw);
    var dataUrl = snap.toDataURL('image/png');
    if (!isValidPngDataUrl(dataUrl)) {
      return { ok: false, error: 'Generated PNG failed signature validation.' };
    }

    var downloadName = (fileName || 'birthday-drone-show-my-love') + '.png';
    var link = document.createElement('a');
    link.download = downloadName;
    link.href = dataUrl;
    link.click();

    return {
      ok: true,
      fileName: downloadName,
      width: snap.width,
      height: snap.height,
      bytesApprox: Math.round((dataUrl.length * 3) / 4)
    };
  }

  NS.Exporter = {
    isValidPngDataUrl: isValidPngDataUrl,
    detectVideoExportCapability: detectVideoExportCapability,
    exportSnapshotPng: exportSnapshotPng
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
