/* Birthday Drone Show — Two-Stage Portrait Processing Pipeline & Cache
 * Grounded in the strongest audited techniques across agy, gemini, and claude:
 * - Low-resolution (360 px) segmentation (k-means, flood-fill, largest component)
 * - YCbCr skin-region heuristic + B&W fallback (NOT ML face detection!)
 * - Normalized [0..1] face box mapped back to ORIGINAL-IMAGE pixel coordinates
 *   for higher-resolution face-region sampling
 * - Non-mutating exposure/gamma normalization (p2-p98.5, face p60 -> 0.66)
 * - 17x17 integral image + lip hue exemption + 3-layer spatial-hashed sampling
 * - Manual crop/focus override + explicit heuristic confidence & warnings
 * - Cache keyed by (photoId, cropKey): viewport resize NEVER triggers re-analysis.
 * - Zero remote URLs, zero uploads, zero pixel logging.
 */
(function (global) {
  'use strict';

  var NS = (global.DroneShow = global.DroneShow || {});
  var ANALYSIS_WIDTH = 360;
  var FACE_HIRES_WIDTH = 220;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function luma(r, g, b) {
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  function rgbDist(r1, g1, b1, r2, g2, b2) {
    var dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  }

  function percentile(arr, p) {
    if (!arr || arr.length === 0) return 0;
    var sorted = Float32Array.from(arr).sort();
    var idx = clamp((sorted.length - 1) * p, 0, sorted.length - 1);
    var lo = Math.floor(idx);
    var hi = Math.ceil(idx);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  }

  function rgbToHueSat(r, g, b) {
    var rn = r / 255, gn = g / 255, bn = b / 255;
    var mx = Math.max(rn, gn, bn);
    var mn = Math.min(rn, gn, bn);
    var d = mx - mn;
    if (mx <= 1e-6 || d <= 1e-6) return [0, 0];
    var h = 0;
    if (mx === rn) h = ((gn - bn) / d) % 6;
    else if (mx === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
    return [h, d / mx];
  }

  /**
   * Maps a normalized [0..1] face box back to original-image pixel coordinates.
   */
  function mapNormalizedRectToOriginal(normRect, natW, natH) {
    var x = clamp(normRect.x * natW, 0, Math.max(0, natW - 1));
    var y = clamp(normRect.y * natH, 0, Math.max(0, natH - 1));
    var w = clamp(normRect.w * natW, 1, natW - x);
    var h = clamp(normRect.h * natH, 1, natH - y);
    return {
      x: Math.round(x),
      y: Math.round(y),
      w: Math.round(w),
      h: Math.round(h)
    };
  }

  function kmeans(samples, k, iterations) {
    var n = Math.floor(samples.length / 3);
    if (n === 0) return [[0, 0, 0]];
    var centers = [];
    for (var i = 0; i < k; i++) {
      var idx = Math.floor(((i + 0.5) * n) / k) * 3;
      centers.push([samples[idx], samples[idx + 1], samples[idx + 2]]);
    }
    var counts = new Int32Array(k);
    var sums = new Float64Array(k * 3);

    for (var it = 0; it < iterations; it++) {
      counts.fill(0);
      sums.fill(0);
      for (var s = 0; s < n; s++) {
        var r = samples[s * 3], g = samples[s * 3 + 1], b = samples[s * 3 + 2];
        var best = 0;
        var bestD2 = Infinity;
        for (var c = 0; c < k; c++) {
          var dr = r - centers[c][0];
          var dg = g - centers[c][1];
          var db = b - centers[c][2];
          var d2 = dr * dr + dg * dg + db * db;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = c;
          }
        }
        counts[best]++;
        sums[best * 3] += r;
        sums[best * 3 + 1] += g;
        sums[best * 3 + 2] += b;
      }
      for (var m = 0; m < k; m++) {
        if (counts[m] > 0) {
          centers[m][0] = sums[m * 3] / counts[m];
          centers[m][1] = sums[m * 3 + 1] / counts[m];
          centers[m][2] = sums[m * 3 + 2] / counts[m];
        }
      }
    }

    var kept = [];
    for (var q = 0; q < k; q++) {
      if (counts[q] >= n * 0.1) kept.push(centers[q]);
    }
    return kept.length > 0 ? kept : [centers[0]];
  }

  function removeBackground(data, W, H, oval) {
    var N = W * H;
    var samples = [];
    var maxY = Math.floor(H * 0.62);

    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var isTop = y < 3;
        var isSide = y < maxY && (x < 3 || x >= W - 3);
        if (!isTop && !isSide) continue;
        var i = (y * W + x) * 4;
        if (data[i + 3] < 128) continue;
        samples.push(data[i], data[i + 1], data[i + 2]);
      }
    }

    var clusters = kmeans(samples, 4, 10);
    var sampleDists = [];
    for (var s = 0; s < samples.length; s += 3) {
      var md = Infinity;
      for (var c = 0; c < clusters.length; c++) {
        var d = rgbDist(samples[s], samples[s + 1], samples[s + 2], clusters[c][0], clusters[c][1], clusters[c][2]);
        if (d < md) md = d;
      }
      sampleDists.push(md);
    }

    var spread = sampleDists.length ? percentile(sampleDists, 0.85) : 10;
    var tol = clamp(spread * 1.6 + 16, 24, 72);

    var bgDist = new Float32Array(N);
    for (var idx = 0; idx < N; idx++) {
      var p = idx * 4;
      if (data[p + 3] < 128) {
        bgDist[idx] = 0;
        continue;
      }
      var minD = Infinity;
      var pr = data[p], pg = data[p + 1], pb = data[p + 2];
      for (var cc = 0; cc < clusters.length; cc++) {
        var dd = rgbDist(pr, pg, pb, clusters[cc][0], clusters[cc][1], clusters[cc][2]);
        if (dd < minD) minD = dd;
      }
      bgDist[idx] = minD;
    }

    var isBg = new Uint8Array(N);
    var queue = new Int32Array(N);
    var qHead = 0, qTail = 0;

    function insideOval(x, y) {
      var dx = (x - oval.cx) / Math.max(1, oval.rx);
      var dy = (y - oval.cy) / Math.max(1, oval.ry);
      return dx * dx + dy * dy <= 1;
    }

    function trySeed(x, y) {
      var id = y * W + x;
      if (isBg[id]) return;
      if (insideOval(x, y)) return;
      if (data[id * 4 + 3] < 128 || bgDist[id] < tol) {
        isBg[id] = 1;
        queue[qTail++] = id;
      }
    }

    for (var bx = 0; bx < W; bx++) { trySeed(bx, 0); trySeed(bx, H - 1); }
    for (var by = 0; by < H; by++) { trySeed(0, by); trySeed(W - 1, by); }

    while (qHead < qTail) {
      var cur = queue[qHead++];
      var cx = cur % W;
      var cy = (cur - cx) / W;
      if (cx > 0) trySeed(cx - 1, cy);
      if (cx < W - 1) trySeed(cx + 1, cy);
      if (cy > 0) trySeed(cx, cy - 1);
      if (cy < H - 1) trySeed(cx, cy + 1);
    }

    var subj = new Uint8Array(N);
    for (var m = 0; m < N; m++) {
      subj[m] = !isBg[m] && data[m * 4 + 3] >= 128 ? 1 : 0;
    }

    // Largest connected component
    var visited = new Uint8Array(N);
    var stack = new Int32Array(N);
    var bestCount = 0;
    var bestComp = null;

    for (var k = 0; k < N; k++) {
      if (!subj[k] || visited[k]) continue;
      var sp = 0;
      stack[sp++] = k;
      visited[k] = 1;
      var piece = [];
      while (sp > 0) {
        var cur2 = stack[--sp];
        piece.push(cur2);
        var x2 = cur2 % W;
        var y2 = (cur2 - x2) / W;
        if (x2 > 0 && subj[cur2 - 1] && !visited[cur2 - 1]) { visited[cur2 - 1] = 1; stack[sp++] = cur2 - 1; }
        if (x2 < W - 1 && subj[cur2 + 1] && !visited[cur2 + 1]) { visited[cur2 + 1] = 1; stack[sp++] = cur2 + 1; }
        if (y2 > 0 && subj[cur2 - W] && !visited[cur2 - W]) { visited[cur2 - W] = 1; stack[sp++] = cur2 - W; }
        if (y2 < H - 1 && subj[cur2 + W] && !visited[cur2 + W]) { visited[cur2 + W] = 1; stack[sp++] = cur2 + W; }
      }
      if (piece.length > bestCount) {
        bestCount = piece.length;
        bestComp = piece;
      }
    }

    var coverage = bestCount / Math.max(1, N);
    var ok = coverage >= 0.05 && coverage <= 0.92;
    var out = new Uint8Array(N);
    if (bestComp) {
      for (var t = 0; t < bestComp.length; t++) out[bestComp[t]] = 1;
    }
    return { mask: out, ok: ok, coverage: coverage };
  }

  /**
   * Heuristic skin/blob face-region estimator (NOT ML face detection).
   * Explicitly returns { found, heuristicScore, confidenceKind: 'heuristic' }.
   */
  function estimateFaceRegion(data, W, H, subj) {
    var N = W * H;
    var satSum = 0;
    var subjCount = 0;

    for (var i = 0; i < N; i++) {
      if (!subj[i]) continue;
      var p = i * 4;
      satSum += Math.max(data[p], data[p + 1], data[p + 2]) - Math.min(data[p], data[p + 1], data[p + 2]);
      subjCount++;
    }

    var isBW = subjCount > 0 && satSum / subjCount < 16;
    var cand = new Uint8Array(N);

    if (!isBW) {
      var skinL = [];
      var skinIdx = [];
      for (var s = 0; s < N; s++) {
        if (!subj[s]) continue;
        var sp = s * 4;
        var r = data[sp], g = data[sp + 1], b = data[sp + 2];
        var Y = 0.299 * r + 0.587 * g + 0.114 * b;
        var Cb = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b;
        var Cr = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b;
        if (Y > 30 && Cr > 136 && Cr < 178 && Cb > 80 && Cb < 132 && r > b) {
          skinL.push(Y);
          skinIdx.push(s);
        }
      }
      if (skinL.length > 0) {
        var thresh = percentile(skinL, 0.9) * 0.55;
        for (var k = 0; k < skinIdx.length; k++) {
          if (skinL[k] > thresh) cand[skinIdx[k]] = 1;
        }
      }
    } else {
      var maxY = Math.floor(H * 0.7);
      var lumas = [];
      var idxs = [];
      for (var y = 0; y < maxY; y++) {
        for (var x = 0; x < W; x++) {
          var id = y * W + x;
          if (!subj[id]) continue;
          var bp = id * 4;
          lumas.push(luma(data[bp], data[bp + 1], data[bp + 2]));
          idxs.push(id);
        }
      }
      if (lumas.length > 0) {
        var bThresh = percentile(lumas, 0.62);
        for (var m = 0; m < idxs.length; m++) {
          if (lumas[m] > bThresh) cand[idxs[m]] = 1;
        }
      }
    }

    var minArea = Math.max(30, Math.round(N * 0.0004));
    var visited = new Uint8Array(N);
    var stack = new Int32Array(N);
    var bestScore = -1;
    var bestBlob = null;

    for (var q = 0; q < N; q++) {
      if (!cand[q] || visited[q]) continue;
      var top = 0;
      stack[top++] = q;
      visited[q] = 1;
      var minX = W, maxX = 0, minY = H, maxY2 = 0, sumX = 0, area = 0;
      var rowCounts = new Map();

      while (top > 0) {
        var cur = stack[--top];
        var cx = cur % W;
        var cy = (cur - cx) / W;
        area++;
        sumX += cx;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY2) maxY2 = cy;
        var rc = rowCounts.get(cy);
        if (!rc) rowCounts.set(cy, [cx, cx]);
        else {
          if (cx < rc[0]) rc[0] = cx;
          if (cx > rc[1]) rc[1] = cx;
        }
        if (cx > 0 && cand[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; stack[top++] = cur - 1; }
        if (cx < W - 1 && cand[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; stack[top++] = cur + 1; }
        if (cy > 0 && cand[cur - W] && !visited[cur - W]) { visited[cur - W] = 1; stack[top++] = cur - W; }
        if (cy < H - 1 && cand[cur + W] && !visited[cur + W]) { visited[cur + W] = 1; stack[top++] = cur + W; }
      }

      if (area < minArea) continue;
      var bw = maxX - minX + 1;
      var bh = maxY2 - minY + 1;
      var aspect = bh / bw;
      var fill = area / (bw * bh);
      var score = Math.sqrt(area);
      score *= (aspect >= 0.7 && aspect <= 3.0) ? 1 : 0.35;
      score *= fill > 0.4 ? 1 : fill > 0.25 ? 0.6 : 0.3;
      if (minX === 0 || maxX === W - 1 || minY === 0 || maxY2 === H - 1) score *= 0.12;
      if (area > N * 0.25) score *= 0.1;
      var bCx = sumX / area;
      score *= Math.max(0.2, 1 - Math.abs(bCx - W * 0.5) / (W * 0.6));

      if (score > bestScore) {
        bestScore = score;
        bestBlob = { minX: minX, maxX: maxX, minY: minY, maxY: maxY2, bw: bw, bh: bh, area: area, fill: fill, aspect: aspect, rowCounts: rowCounts };
      }
    }

    if (!bestBlob) {
      var fw = W * 0.34;
      var fh = fw * 1.32;
      var fx = W * 0.5 - fw * 0.5;
      var fy = H * 0.18;
      return {
        found: false,
        isBW: isBW,
        heuristicScore: 0,
        confidenceKind: 'heuristic',
        x: fx, y: fy, w: fw, h: fh,
        cx: fx + fw * 0.5, cy: fy + fh * 0.5,
        rx: fw * 0.5 * 1.06, ry: fh * 0.5 * 1.06
      };
    }

    var topCut = bestBlob.minY + bestBlob.bh * 0.45;
    var widths = [];
    var midSum = 0;
    var midCount = 0;
    bestBlob.rowCounts.forEach(function (pair, ry) {
      if (ry <= topCut) {
        widths.push(pair[1] - pair[0] + 1);
        midSum += (pair[0] + pair[1]) * 0.5;
        midCount++;
      }
    });

    var estW = Math.max(18, percentile(widths, 0.7));
    var estH = estW * 1.32;
    var estCx = midCount > 0 ? midSum / midCount : (bestBlob.minX + bestBlob.maxX) * 0.5;
    var estY = Math.max(0, bestBlob.minY - 0.08 * estW);
    var estX = estCx - estW * 0.5;
    var heuristicScore = clamp(
      (bestBlob.fill > 0.4 ? 0.5 : 0.25) +
      (bestBlob.aspect >= 0.75 && bestBlob.aspect <= 2.2 ? 0.3 : 0.1) +
      (bestBlob.area > N * 0.015 ? 0.2 : 0.05),
      0,
      0.95
    );

    return {
      found: true,
      isBW: isBW,
      heuristicScore: heuristicScore,
      confidenceKind: 'heuristic',
      x: estX, y: estY, w: estW, h: estH,
      cx: estCx, cy: estY + estH * 0.5,
      rx: estW * 0.5 * 1.06, ry: estH * 0.5 * 1.06
    };
  }

  /**
   * Core pure analysis function working on raw RGBA pixels (testable in Node!).
   * Returns normalized [0..1] portrait target points + warnings + metadata.
   */
  function analyzeFromPixels(rgba, W, H, options) {
    var opts = options || {};
    var natW = opts.naturalWidth || W;
    var natH = opts.naturalHeight || H;
    var N = W * H;
    var warnings = [];

    // 1) Check flat/uniform or near-empty/dark images BEFORE inventing fake portraits
    var lumaSamples = [];
    var step = Math.max(1, Math.floor(N / 2000));
    var sumL = 0, sumL2 = 0, cntL = 0;
    for (var s = 0; s < N; s += step) {
      var sp = s * 4;
      var lv = luma(rgba[sp], rgba[sp + 1], rgba[sp + 2]) / 255;
      sumL += lv;
      sumL2 += lv * lv;
      lumaSamples.push(lv);
      cntL++;
    }
    var meanL = cntL > 0 ? sumL / cntL : 0;
    var varianceL = cntL > 0 ? Math.max(0, sumL2 / cntL - meanL * meanL) : 0;
    var stdL = Math.sqrt(varianceL);

    if (stdL < 0.025) {
      warnings.push('Image appears flat or uniform (no detectable subject contrast). Manual crop or a different portrait is recommended.');
      return {
        ok: false,
        points: [],
        warnings: warnings,
        confidence: { score: 0, kind: 'heuristic', label: 'none' },
        faceBoxNorm: null,
        originalFaceRect: null,
        segmentationCoverage: 0,
        sourceDimensions: { width: natW, height: natH }
      };
    }

    if (meanL < 0.1) {
      warnings.push('Image is very dark; facial details may be lost. Consider brightening the photo.');
    }

    // 2) Two-pass background removal + heuristic face estimation
    var bg1 = removeBackground(rgba, W, H, {
      cx: W * 0.5, cy: H * 0.42, rx: W * 0.13, ry: H * 0.18
    });
    var face = estimateFaceRegion(rgba, W, H, bg1.mask);

    var bg2 = removeBackground(rgba, W, H, {
      cx: face.cx, cy: face.cy, rx: face.rx * 1.2, ry: face.ry * 1.2
    });
    var subj = bg2.ok ? bg2.mask : bg1.mask;
    var segOk = bg2.ok || bg1.ok;
    var coverage = bg2.ok ? bg2.coverage : bg1.coverage;

    if (!segOk) {
      warnings.push('Background could not be separated cleanly (coverage ' + Math.round(coverage * 100) + '%). Use manual crop/focus to isolate the subject.');
    }
    if (!face.found) {
      warnings.push('Heuristic skin-region finder did not locate a clear face (NOT ML face detection). Please verify framing or adjust manual crop/focus.');
    } else if (face.isBW) {
      warnings.push('Low-saturation/monochrome image detected; used brightness heuristic for face-region estimate.');
    }

    // 3) Normalized face box & mapping back to ORIGINAL image coordinates
    var faceBoxNorm = {
      x: clamp(face.x / W, 0, 1),
      y: clamp(face.y / H, 0, 1),
      w: clamp(face.w / W, 0.02, 1),
      h: clamp(face.h / H, 0.02, 1)
    };
    var originalFaceRect = mapNormalizedRectToOriginal(faceBoxNorm, natW, natH);

    // If neither segmentation nor face estimate succeeded, DO NOT fabricate a fake portrait!
    if (!segOk && !face.found) {
      return {
        ok: false,
        points: [],
        warnings: warnings,
        confidence: { score: 0.05, kind: 'heuristic', label: 'low' },
        faceBoxNorm: faceBoxNorm,
        originalFaceRect: originalFaceRect,
        segmentationCoverage: coverage,
        sourceDimensions: { width: natW, height: natH }
      };
    }

    // 4) Non-mutating exposure & gamma normalization inside subject
    var subjLumas = [];
    for (var i = 0; i < N; i++) {
      if (!subj[i]) continue;
      var p = i * 4;
      subjLumas.push(luma(rgba[p], rgba[p + 1], rgba[p + 2]) / 255);
    }
    var pLow = subjLumas.length ? percentile(subjLumas, 0.02) : 0;
    var pHigh = Math.max(pLow + 0.05, subjLumas.length ? percentile(subjLumas, 0.985) : 1);

    var normRGB = new Float32Array(N * 3);
    var normL = new Float32Array(N);
    for (var j = 0; j < N; j++) {
      var jp = j * 4;
      var oldL = luma(rgba[jp], rgba[jp + 1], rgba[jp + 2]) / 255;
      var stretched = clamp((oldL - pLow) / (pHigh - pLow), 0, 1);
      normL[j] = stretched;
      var sc = oldL > 1e-4 ? stretched / oldL : 0;
      normRGB[j * 3] = clamp(rgba[jp] * sc, 0, 255);
      normRGB[j * 3 + 1] = clamp(rgba[jp + 1] * sc, 0, 255);
      normRGB[j * 3 + 2] = clamp(rgba[jp + 2] * sc, 0, 255);
    }

    var faceLumas = [];
    for (var fy = 0; fy < H; fy++) {
      for (var fx = 0; fx < W; fx++) {
        var fdx = (fx - face.cx) / Math.max(1, face.rx * 0.5);
        var fdy = (fy - face.cy) / Math.max(1, face.ry * 0.5);
        if (fdx * fdx + fdy * fdy <= 1) faceLumas.push(normL[fy * W + fx]);
      }
    }
    var fP60 = clamp(faceLumas.length ? percentile(faceLumas, 0.6) : 0.5, 0.08, 0.95);
    var gamma = clamp(Math.log(0.66) / Math.log(fP60), 0.35, 2.6);

    for (var gIdx = 0; gIdx < N; gIdx++) {
      var ol = normL[gIdx];
      var nl = Math.pow(ol, gamma);
      var gSc = ol > 1e-4 ? nl / ol : 0;
      normL[gIdx] = nl;
      normRGB[gIdx * 3] = clamp(normRGB[gIdx * 3] * gSc, 0, 255);
      normRGB[gIdx * 3 + 1] = clamp(normRGB[gIdx * 3 + 1] * gSc, 0, 255);
      normRGB[gIdx * 3 + 2] = clamp(normRGB[gIdx * 3 + 2] * gSc, 0, 255);
    }

    // 5) Skin map & bust mask
    var fr = 0, fg = 0, fb = 0, fl = 0, fc = 0;
    for (var sy = 0; sy < H; sy++) {
      for (var sx = 0; sx < W; sx++) {
        var sdx = (sx - face.cx) / Math.max(1, face.rx * 0.5);
        var sdy = (sy - face.cy) / Math.max(1, face.ry * 0.5);
        if (sdx * sdx + sdy * sdy <= 1) {
          var sid = sy * W + sx;
          fr += normRGB[sid * 3];
          fg += normRGB[sid * 3 + 1];
          fb += normRGB[sid * 3 + 2];
          fl += normL[sid];
          fc++;
        }
      }
    }
    if (fc > 0) { fr /= fc; fg /= fc; fb /= fc; fl /= fc; }
    else { fr = 220; fg = 180; fb = 150; fl = 0.65; }
    var FACE_L = Math.max(0.3, fl);

    var isSkin = new Uint8Array(N);
    var bust = new Uint8Array(N);
    for (var by = 0; by < H; by++) {
      for (var bx = 0; bx < W; bx++) {
        var bid = by * W + bx;
        if (!subj[bid]) continue;
        var bdx = (bx - face.cx) / Math.max(1, W * 0.5);
        if (by < H * 0.985 - H * 0.06 * bdx * bdx) {
          bust[bid] = 1;
        }
        if (normL[bid] > 0.6 * fl &&
            rgbDist(normRGB[bid * 3], normRGB[bid * 3 + 1], normRGB[bid * 3 + 2], fr, fg, fb) < 62) {
          isSkin[bid] = 1;
        }
      }
    }

    // 6) 17x17 integral image for local contrast feature gaps
    var stride = W + 1;
    var integral = new Float64Array(stride * (H + 1));
    for (var iy = 0; iy < H; iy++) {
      var rowSum = 0;
      for (var ix = 0; ix < W; ix++) {
        rowSum += normL[iy * W + ix];
        integral[(iy + 1) * stride + (ix + 1)] = integral[iy * stride + (ix + 1)] + rowSum;
      }
    }
    function localAvg17(cx, cy) {
      var x0 = Math.max(0, cx - 8), y0 = Math.max(0, cy - 8);
      var x1 = Math.min(W - 1, cx + 8), y1 = Math.min(H - 1, cy + 8);
      var sum = integral[(y1 + 1) * stride + (x1 + 1)]
              - integral[y0 * stride + (x1 + 1)]
              - integral[(y1 + 1) * stride + x0]
              + integral[y0 * stride + x0];
      return sum / ((x1 - x0 + 1) * (y1 - y0 + 1));
    }

    function inFaceOval(x, y) {
      var dx = (x - face.cx) / Math.max(1, face.rx);
      var dy = (y - face.cy) / Math.max(1, face.ry);
      return dx * dx + dy * dy <= 1;
    }

    function tint(r, g, b, L, isLine) {
      var cr = r * 1.35 + 30;
      var cg = g * 1.35 + 20;
      var cb = b * 1.35 + 25;
      var m = (cr + cg + cb) / 3;
      cr = Math.max(0, m + (cr - m) * 1.45);
      cg = Math.max(0, m + (cg - m) * 1.45);
      cb = Math.max(0, m + (cb - m) * 1.45);
      var mx = Math.max(cr, cg, cb, 1);
      var sc = 255 / mx;
      cr *= sc; cg *= sc; cb *= sc;
      if (isLine) {
        cr = cr * 0.62 + 76.5;
        cg = cg * 0.62 + 76.5;
        cb = cb * 0.62 + 76.5;
      } else {
        var v = Math.min(1, 0.5 + 0.7 * Math.pow(clamp(L, 0, 1), 0.9));
        cr *= v; cg *= v; cb *= v;
      }
      return [Math.round(clamp(cr, 0, 255)), Math.round(clamp(cg, 0, 255)), Math.round(clamp(cb, 0, 255))];
    }

    // 7) 3-layer spatial-hashed sampling in normalized [0..1] portrait space
    var maxPoints = opts.maxPoints || 2400;
    var sp = clamp(Math.sqrt((W * H * Math.max(0.08, coverage)) / (maxPoints * 1.15)), 2.5, 16);
    var hash = NS.SpatialHash ? new NS.SpatialHash(sp) : null;
    var aspect = W / Math.max(1, H);
    var boxH = 0.74;
    var boxW = boxH * aspect;
    if (boxW > 0.78) {
      boxW = 0.78;
      boxH = boxW / Math.max(0.2, aspect);
    }
    var left = 0.5 - boxW * 0.5;
    var top = 0.46 - boxH * 0.5;
    var points = [];

    function pushPoint(px, py, col, role, alphaMul) {
      var nx = left + (px / W) * boxW;
      var ny = top + (py / H) * boxH;
      var fade = 0.16 + 0.84 * clamp((H * 0.985 - py) / (H * 0.2), 0, 1);
      points.push({
        x: nx,
        y: ny,
        r: col[0],
        g: col[1],
        b: col[2],
        alpha: fade * (alphaMul != null ? alphaMul : 1),
        size: role === 'silhouette' ? 1.05 : role === 'face' ? 0.95 : 0.9,
        role: role
      });
    }

    // Layer 1: Silhouette edges
    for (var ey = 1; ey < H - 1; ey++) {
      for (var ex = 1; ex < W - 1; ex++) {
        var eid = ey * W + ex;
        if (!bust[eid]) continue;
        if (subj[eid - 1] && subj[eid + 1] && subj[eid - W] && subj[eid + W]) continue;
        if (hash && hash.hasNear(ex, ey, 0.92 * sp)) continue;
        if (hash) hash.add(ex, ey, points.length);
        var ec = tint(normRGB[eid * 3], normRGB[eid * 3 + 1], normRGB[eid * 3 + 2], normL[eid], true);
        pushPoint(ex, ey, ec, 'silhouette', 1);
      }
    }

    // Layer 2: Hex skin/face fill with 17x17 integral gaps (lips exempt)
    var rowStep = sp * 0.866;
    for (var gy = 0, rIdx = 0; gy < H; gy += rowStep, rIdx++) {
      var xOff = rIdx % 2 === 1 ? sp * 0.5 : 0;
      for (var gx = xOff; gx < W; gx += sp) {
        var gix = Math.round(gx);
        var giy = Math.round(gy);
        if (gix < 0 || gix >= W || giy < 0 || giy >= H) continue;
        var gid = giy * W + gix;
        if (!bust[gid]) continue;
        var inF = inFaceOval(gix, giy);
        if (!inF && !isSkin[gid]) continue;
        if (inF) {
          var hs = rgbToHueSat(normRGB[gid * 3], normRGB[gid * 3 + 1], normRGB[gid * 3 + 2]);
          var isLip = (hs[0] < 15 || hs[0] > 335) && hs[1] > 0.3;
          var avg17 = localAvg17(gix, giy);
          if ((!isLip && normL[gid] < 0.8 * avg17) || normL[gid] < FACE_L * 0.58) {
            continue;
          }
        }
        if (hash && hash.hasNear(gix, giy, 0.62 * sp)) continue;
        if (hash) hash.add(gix, giy, points.length);
        var fc2 = tint(normRGB[gid * 3], normRGB[gid * 3 + 1], normRGB[gid * 3 + 2], normL[gid], false);
        pushPoint(gix, giy, fc2, inF ? 'face' : 'skin', 1);
      }
    }

    // Layer 3: Hair & clothes lines from strongest 38% gradients
    var grads = [];
    var gradPts = [];
    for (var ly = 2; ly < H - 2; ly += 2) {
      for (var lx = 2; lx < W - 2; lx += 2) {
        var lid = ly * W + lx;
        if (!bust[lid] || isSkin[lid] || inFaceOval(lx, ly)) continue;
        var mag = Math.hypot(normL[lid + 1] - normL[lid - 1], normL[lid + W] - normL[lid - W]);
        grads.push(mag);
        gradPts.push([lx, ly, mag, lid]);
      }
    }
    if (grads.length > 0) {
      var cut = percentile(grads, 0.62);
      gradPts.sort(function (a, b) { return b[2] - a[2]; });
      for (var gp = 0; gp < gradPts.length; gp++) {
        var gItem = gradPts[gp];
        if (gItem[2] < cut) break;
        if (hash && hash.hasNear(gItem[0], gItem[1], 0.98 * sp)) continue;
        if (hash) hash.add(gItem[0], gItem[1], points.length);
        var gid2 = gItem[3];
        var lc = tint(normRGB[gid2 * 3], normRGB[gid2 * 3 + 1], normRGB[gid2 * 3 + 2], normL[gid2], true);
        pushPoint(gItem[0], gItem[1], lc, 'line', 0.95);
      }
    }

    var highResSampled = false;
    // Optional Stage-2 high-res face detail sampling directly from original image
    if (typeof opts.sampleOriginalFaceFn === 'function' && face.found) {
      var hiRes = opts.sampleOriginalFaceFn(originalFaceRect);
      if (hiRes && hiRes.data && hiRes.width > 0 && hiRes.height > 0) {
        highResSampled = true;
        var hw = hiRes.width;
        var hh = hiRes.height;
        var hd = hiRes.data;
        var fStep = Math.max(2, Math.floor(Math.sqrt((hw * hh) / 260)));
        var fLeft = left + faceBoxNorm.x * boxW;
        var fTop = top + faceBoxNorm.y * boxH;
        var fW = faceBoxNorm.w * boxW;
        var fH = faceBoxNorm.h * boxH;

        for (var hvy = 1; hvy < hh - 1; hvy += fStep) {
          for (var hvx = 1; hvx < hw - 1; hvx += fStep) {
            var ndx = (hvx - hw * 0.5) / (hw * 0.45);
            var ndy = (hvy - hh * 0.5) / (hh * 0.45);
            if (ndx * ndx + ndy * ndy > 1) continue;
            var hi = (hvy * hw + hvx) * 4;
            var hL = luma(hd[hi], hd[hi + 1], hd[hi + 2]) / 255;
            var hLRight = luma(hd[hi + 4], hd[hi + 5], hd[hi + 6]) / 255;
            var hLDown = luma(hd[hi + hw * 4], hd[hi + hw * 4 + 1], hd[hi + hw * 4 + 2]) / 255;
            var edgeMag = Math.hypot(hLRight - hL, hLDown - hL);
            if (edgeMag > 0.14) {
              var hc = tint(hd[hi], hd[hi + 1], hd[hi + 2], hL, true);
              points.push({
                x: fLeft + (hvx / hw) * fW,
                y: fTop + (hvy / hh) * fH,
                r: hc[0], g: hc[1], b: hc[2],
                alpha: 0.92,
                size: 0.85,
                role: 'face-detail'
              });
            }
          }
        }
      }
    }

    var heuristicScore = face.found ? face.heuristicScore : 0.15;
    if (!segOk) heuristicScore *= 0.5;
    var label = heuristicScore >= 0.65 ? 'moderate (heuristic)' : heuristicScore >= 0.35 ? 'uncertain (heuristic)' : 'low (heuristic)';

    return {
      ok: points.length > 0,
      points: points,
      warnings: warnings,
      confidence: {
        score: Number(heuristicScore.toFixed(2)),
        kind: 'heuristic',
        label: label
      },
      faceBoxNorm: faceBoxNorm,
      originalFaceRect: originalFaceRect,
      highResSampled: highResSampled,
      segmentationCoverage: Number(coverage.toFixed(3)),
      sourceDimensions: { width: natW, height: natH }
    };
  }

  /**
   * High-clarity, identity-preserving drone portrait reconstruction.
   * Works directly on high-resolution cropped source pixels (solo, glasses, veil,
   * pets, or two-person couples — no brittle single-face flood-fill deletions).
   * Combines:
   *  - Tone/gamma stretch preserving shadows & highlights (non-mutating)
   *  - Local contrast enhancement (crisp eyes, glasses, brows, nose, smile)
   *  - Sobel facial/hair/contour edge detection
   *  - Two-tier spatial-hashed sampling: feature edges FIRST, then soft tonal
   *    highlights with crisp negative space in dark pupils/brows/mouth lines
   *  - Soft elliptical vignette so portraits float naturally in the night sky
   */
  function reconstructPortraitFromPixels(rgba, W, H, options) {
    var opts = options || {};
    var N = W * H;
    var targetCount = Math.max(400, Math.floor(opts.maxPoints || 2400));
    var warnings = [];

    // 1) Compute raw luminance & detect flat/uniform images honestly
    var lum = new Float32Array(N);
    var sumL = 0, sumL2 = 0;
    for (var i = 0; i < N; i++) {
      var p = i * 4;
      var lv = luma(rgba[p], rgba[p + 1], rgba[p + 2]) / 255;
      lum[i] = lv;
      sumL += lv;
      sumL2 += lv * lv;
    }
    var meanL = sumL / Math.max(1, N);
    var stdL = Math.sqrt(Math.max(0, sumL2 / Math.max(1, N) - meanL * meanL));

    if (stdL < 0.025) {
      return {
        ok: false,
        points: [],
        warnings: ['Image appears flat or uniform (no detectable contrast).'],
        confidence: { score: 0, kind: 'heuristic', label: 'none' },
        faceBoxNorm: null,
        originalFaceRect: null,
        segmentationCoverage: 0,
        sourceDimensions: { width: opts.naturalWidth || W, height: opts.naturalHeight || H }
      };
    }
    if (meanL < 0.1) {
      warnings.push('Image is very dark; facial details may be reduced.');
    }

    // 2) Percentile tone stretch (p2..p98) + gentle lift so faces read clearly
    var sampleArr = [];
    var sStep = Math.max(1, Math.floor(N / 4000));
    for (var s = 0; s < N; s += sStep) sampleArr.push(lum[s]);
    var pLo = percentile(sampleArr, 0.02);
    var pHi = Math.max(pLo + 0.08, percentile(sampleArr, 0.98));

    var normL = new Float32Array(N);
    for (var j = 0; j < N; j++) {
      normL[j] = clamp((lum[j] - pLo) / (pHi - pLo), 0, 1);
    }

    // 3) 3x3 smoothed luminance + Sobel edge magnitude
    var blur = new Float32Array(N);
    for (var by = 1; by < H - 1; by++) {
      for (var bx = 1; bx < W - 1; bx++) {
        var idx = by * W + bx;
        blur[idx] = (
          normL[idx - W - 1] + 2 * normL[idx - W] + normL[idx - W + 1] +
          2 * normL[idx - 1] + 4 * normL[idx] + 2 * normL[idx + 1] +
          normL[idx + W - 1] + 2 * normL[idx + W] + normL[idx + W + 1]
        ) / 16;
      }
    }

    var edge = new Float32Array(N);
    var edgeMax = 0.001;
    for (var ey = 1; ey < H - 1; ey++) {
      for (var ex = 1; ex < W - 1; ex++) {
        var eIdx = ey * W + ex;
        var gx =
          -blur[eIdx - W - 1] + blur[eIdx - W + 1] -
          2 * blur[eIdx - 1] + 2 * blur[eIdx + 1] -
          blur[eIdx + W - 1] + blur[eIdx + W + 1];
        var gy =
          -blur[eIdx - W - 1] - 2 * blur[eIdx - W] - blur[eIdx - W + 1] +
          blur[eIdx + W - 1] + 2 * blur[eIdx + W] + blur[eIdx + W + 1];
        var mag = Math.hypot(gx, gy);
        edge[eIdx] = mag;
        if (mag > edgeMax) edgeMax = mag;
      }
    }

    // 4) Integral image for fast local-contrast enhancement (eyes, lips, glasses)
    var stride = W + 1;
    var integral = new Float64Array(stride * (H + 1));
    for (var iy = 0; iy < H; iy++) {
      var rSum = 0;
      for (var ix = 0; ix < W; ix++) {
        rSum += normL[iy * W + ix];
        integral[(iy + 1) * stride + (ix + 1)] = integral[iy * stride + (ix + 1)] + rSum;
      }
    }
    var winR = Math.max(8, Math.round(Math.min(W, H) * 0.045));
    function localMean(cx, cy) {
      var x0 = Math.max(0, cx - winR), y0 = Math.max(0, cy - winR);
      var x1 = Math.min(W - 1, cx + winR), y1 = Math.min(H - 1, cy + winR);
      var sum = integral[(y1 + 1) * stride + (x1 + 1)]
              - integral[y0 * stride + (x1 + 1)]
              - integral[(y1 + 1) * stride + x0]
              + integral[y0 * stride + x0];
      return sum / ((x1 - x0 + 1) * (y1 - y0 + 1));
    }

    // 5) Normalized stage placement preserving exact cropped aspect ratio
    var aspect = W / Math.max(1, H);
    var boxH = 0.80;
    var boxW = boxH * aspect;
    if (boxW > 0.80) {
      boxW = 0.80;
      boxH = boxW / Math.max(0.2, aspect);
    }
    var left = 0.5 - boxW * 0.5;
    var top = 0.47 - boxH * 0.5;

    function liftColor(r, g, b, L, isEdge) {
      // Gentle natural warmth & saturation lift without blowing out faces
      var mean = (r + g + b) / 3;
      var sat = 1.22;
      var cr = mean + (r - mean) * sat;
      var cg = mean + (g - mean) * sat;
      var cb = mean + (b - mean) * sat;
      var gain = isEdge ? 1.15 : (0.58 + 0.62 * Math.pow(clamp(L, 0, 1), 0.78));
      cr = clamp(cr * gain + (isEdge ? 32 : 14), 0, 255);
      cg = clamp(cg * gain + (isEdge ? 26 : 12), 0, 255);
      cb = clamp(cb * gain + (isEdge ? 28 : 14), 0, 255);
      return [Math.round(cr), Math.round(cg), Math.round(cb)];
    }

    function vignetteWeight(x, y) {
      var dx = (x - W * 0.5) / (W * 0.48);
      var dy = (y - H * 0.5) / (H * 0.49);
      var d = Math.hypot(dx, dy);
      if (d <= 0.78) return 1.0;
      if (d >= 1.12) return 0.0;
      return clamp((1.12 - d) / (1.12 - 0.78), 0, 1);
    }

    // 6) Deterministic spatial-hashed importance sampling
    //    Allocate ~44% budget to sharp facial/hair edges, ~56% to tonal fill
    var edgeBudget = Math.round(targetCount * 0.44);
    var fillBudget = targetCount - edgeBudget;
    var minDistEdge = Math.max(1.5, Math.sqrt((W * H * 0.52) / Math.max(100, edgeBudget)) * 0.62);
    var minDistFill = Math.max(1.5, Math.sqrt((W * H * 0.65) / Math.max(100, targetCount)) * 0.64);
    var hash = NS.SpatialHash ? new NS.SpatialHash(Math.max(2, minDistFill)) : null;
    var points = [];

    // Pass A: Strongest structural edges (eyes, glasses, brows, nose, lips, hair)
    var edgeCands = [];
    var eStep = Math.max(1, Math.round(Math.min(W, H) / 260));
    for (var yA = 2; yA < H - 2; yA += eStep) {
      for (var xA = 2; xA < W - 2; xA += eStep) {
        var vig = vignetteWeight(xA, yA);
        if (vig <= 0.05) continue;
        var aIdx = yA * W + xA;
        var en = edge[aIdx] / edgeMax;
        if (en < 0.085) continue;
        // Boost center slightly (where faces sit) for sharper facial detail
        var cBoost = 1.0 + 0.55 * (1.0 - clamp(Math.hypot((xA - W * 0.5) / (W * 0.5), (yA - H * 0.44) / (H * 0.5)), 0, 1));
        edgeCands.push([en * vig * cBoost, xA, yA, vig, aIdx]);
      }
    }
    edgeCands.sort(function (a, b) { return b[0] - a[0]; });

    var edgePlaced = 0;
    for (var ec = 0; ec < edgeCands.length && edgePlaced < edgeBudget; ec++) {
      var item = edgeCands[ec];
      var ex2 = item[1], ey2 = item[2], evig = item[3], ei = item[4];
      if (hash && hash.hasNear(ex2, ey2, minDistEdge)) continue;
      if (hash) hash.add(ex2, ey2, points.length);
      var ep = ei * 4;
      var colE = liftColor(rgba[ep], rgba[ep + 1], rgba[ep + 2], normL[ei], true);
      points.push({
        x: left + (ex2 / W) * boxW,
        y: top + (ey2 / H) * boxH,
        r: colE[0], g: colE[1], b: colE[2],
        alpha: clamp((0.68 + 0.32 * clamp(edge[ei] / (edgeMax * 0.4), 0, 1)) * evig, 0.08, 1),
        size: 0.92,
        role: 'edge'
      });
      edgePlaced++;
    }

    // Pass B: Local-contrast-aware hexagonal tonal fill (bright skin/smile/highlights glow;
    //         deep pupils/brows/mouth recesses remain dark negative space for clarity!)
    var fillStep = Math.max(1.5, Math.sqrt((W * H * 0.72) / Math.max(100, fillBudget)) * 0.86);
    var fillRowStep = fillStep * 0.866;
    var fillCands = [];
    for (var fy2 = 2, rIdx = 0; fy2 < H - 2; fy2 += fillRowStep, rIdx++) {
      var xOff = (rIdx % 2 === 1) ? fillStep * 0.5 : 0;
      for (var fx2 = 2 + xOff; fx2 < W - 2; fx2 += fillStep) {
        var fxi = Math.round(fx2), fyi = Math.round(fy2);
        var fvig = vignetteWeight(fxi, fyi);
        if (fvig <= 0.06) continue;
        var fi = fyi * W + fxi;
        var fl = normL[fi];
        var lm = localMean(fxi, fyi);
        // Preserve dark eye/brow/mouth contrast gaps!
        if (fl < lm * 0.76 && fl < 0.52) continue;
        if (fl < 0.14) continue;
        var fp = fi * 4;
        var brightnessScore = fl * fvig;
        fillCands.push([brightnessScore, fxi, fyi, fvig, fi, fp]);
      }
    }
    fillCands.sort(function (a, b) { return b[0] - a[0]; });

    var fillPlaced = 0;
    for (var fc2 = 0; fc2 < fillCands.length && fillPlaced < fillBudget; fc2++) {
      var fItem = fillCands[fc2];
      var qx = fItem[1], qy = fItem[2], qvig = fItem[3], qi = fItem[4], qp = fItem[5];
      if (hash && hash.hasNear(qx, qy, minDistFill * 0.78)) continue;
      if (hash) hash.add(qx, qy, points.length);
      var ql = normL[qi];
      var colF = liftColor(rgba[qp], rgba[qp + 1], rgba[qp + 2], ql, false);
      points.push({
        x: left + (qx / W) * boxW,
        y: top + (qy / H) * boxH,
        r: colF[0], g: colF[1], b: colF[2],
        alpha: clamp((0.36 + 0.64 * Math.pow(ql, 0.85)) * qvig, 0.06, 0.96),
        size: 0.78 + 0.28 * ql,
        role: 'tone'
      });
      fillPlaced++;
    }

    return {
      ok: points.length > 0,
      points: points,
      warnings: warnings,
      confidence: {
        score: 0.9,
        kind: 'heuristic',
        label: 'high-clarity ROI reconstruction'
      },
      faceBoxNorm: { x: 0, y: 0, w: 1, h: 1 },
      originalFaceRect: { x: 0, y: 0, w: opts.naturalWidth || W, h: opts.naturalHeight || H },
      highResSampled: true,
      segmentationCoverage: 1.0,
      stats: { edgePoints: edgePlaced, tonePoints: fillPlaced, totalPoints: points.length },
      sourceDimensions: { width: opts.naturalWidth || W, height: opts.naturalHeight || H }
    };
  }

  /**
   * Browser wrapper: accepts an HTMLImageElement / ImageBitmap + optional manual crop
   * in normalized [0..1] coords ({ x, y, w, h }).
   */
  function analyzeImage(img, options) {
    var opts = options || {};
    var natW = img.naturalWidth || img.width;
    var natH = img.naturalHeight || img.height;
    if (!natW || !natH) {
      return {
        ok: false,
        points: [],
        warnings: ['Invalid image dimensions.'],
        confidence: { score: 0, kind: 'heuristic', label: 'none' },
        faceBoxNorm: null,
        originalFaceRect: null,
        sourceDimensions: { width: 0, height: 0 }
      };
    }

    var crop = opts.crop || { x: 0, y: 0, w: 1, h: 1 };
    var origCrop = mapNormalizedRectToOriginal(crop, natW, natH);

    // High-resolution crop directly from original source image (NEVER 360px JPEG intermediate!)
    var sampleW = Math.min(opts.sampleWidth || 480, origCrop.w);
    var sampleH = Math.max(48, Math.round(sampleW * (origCrop.h / Math.max(1, origCrop.w))));
    var c = document.createElement('canvas');
    c.width = sampleW;
    c.height = sampleH;
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, origCrop.x, origCrop.y, origCrop.w, origCrop.h, 0, 0, sampleW, sampleH);
    var data = ctx.getImageData(0, 0, sampleW, sampleH).data;

    if (opts.mode !== 'legacy') {
      if (NS.BlueNoisePortrait) {
        return NS.BlueNoisePortrait.reconstructBlueNoise(data, sampleW, sampleH, {
          naturalWidth: origCrop.w,
          naturalHeight: origCrop.h,
          maxPoints: opts.maxPoints || 5000,
          faceRegions: opts.faceRegions,
          bgSuppression: opts.bgSuppression
        });
      }
      return reconstructPortraitFromPixels(data, sampleW, sampleH, {
        naturalWidth: origCrop.w,
        naturalHeight: origCrop.h,
        maxPoints: opts.maxPoints || 5000
      });
    }

    return analyzeFromPixels(data, sampleW, sampleH, {
      naturalWidth: origCrop.w,
      naturalHeight: origCrop.h,
      maxPoints: opts.maxPoints || 2400
    });
  }

  /**
   * Cache ensuring viewport resize NEVER re-runs portrait segmentation or analysis.
   */
  function PortraitCache() {
    this._entries = new Map();
    this.analysisCount = 0;
  }

  PortraitCache.prototype.getOrAnalyze = function (cacheKey, analyzeFn) {
    if (this._entries.has(cacheKey)) {
      return this._entries.get(cacheKey);
    }
    this.analysisCount++;
    var result = analyzeFn();
    this._entries.set(cacheKey, result);
    return result;
  };

  PortraitCache.prototype.get = function (cacheKey) {
    return this._entries.get(cacheKey) || null;
  };

  PortraitCache.prototype.clear = function () {
    this._entries.clear();
  };

  NS.PortraitPipeline = {
    ANALYSIS_WIDTH: ANALYSIS_WIDTH,
    mapNormalizedRectToOriginal: mapNormalizedRectToOriginal,
    kmeans: kmeans,
    removeBackground: removeBackground,
    estimateFaceRegion: estimateFaceRegion,
    analyzeFromPixels: analyzeFromPixels,
    reconstructPortraitFromPixels: reconstructPortraitFromPixels,
    analyzeImage: analyzeImage,
    PortraitCache: PortraitCache
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
