// ATAS-inspired, not a reproduction. See NOTICE.txt and docs/research/e01-acoustic-pauses.md.
// No model, normalization, trimming, spectral gate, or production integration.
export function detectAcousticPauses(samples, sampleRate, {minimumPauseMs = 50, minimumVocalMs = 100} = {}) {
  if (!(samples instanceof Float32Array) || !samples.length || !Number.isInteger(sampleRate) || sampleRate < 1000)
    throw new Error('Expected nonempty mono Float32 PCM and an integer sample rate.');
  if (![minimumPauseMs, minimumVocalMs].every(x => Number.isFinite(x) && x >= 0)) throw new Error('Invalid duration threshold.');
  const n = samples.length, width = Math.round(sampleRate * .05);
  const energy = new Float64Array(n + 1), crossings = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(samples[i])) throw new Error('Nonfinite PCM.');
    energy[i + 1] = energy[i] + samples[i] ** 2;
    // Zero is nonnegative. A transition is counted only between two samples inside the window.
    crossings[i + 1] = crossings[i] + Number(i > 0 && (samples[i] < 0) !== (samples[i - 1] < 0));
  }
  const rms = (a, b) => Math.sqrt(Math.max(0, energy[b] - energy[a]) / (b - a));
  const thresholds = [];
  for (let a = 0; a < n; a += 3 * sampleRate) {
    const end = Math.min(n, a + 3 * sampleRate), values = [];
    for (let b = a; b < end; b += sampleRate) values.push(rms(b, Math.min(end, b + sampleRate)));
    thresholds.push(values.reduce((sum, x) => sum + x, 0) / values.length);
  }
  const frames = [], rawCandidates = [], conflicts = {lowRmsNonzeroZcr: 0, highRmsZeroZcr: 0};
  const starts = [];
  // Round each absolute millisecond position, not the hop: no cumulative drift at 22.05 kHz.
  for (let ms = 0; Math.round(ms * sampleRate / 1000) + width <= n; ms++) starts.push(Math.round(ms * sampleRate / 1000));
  if (n >= width && starts.at(-1) !== n - width) starts.push(n - width);
  for (const start of starts) {
    const end = start + width, value = rms(start, end);
    const count = crossings[end] - crossings[start + 1], zcr = count / (width - 1);
    const segment = Math.floor(start / (3 * sampleRate)), threshold = thresholds[segment];
    const low = value <= threshold, zero = count === 0, candidate = low && zero;
    if (low && !zero) conflicts.lowRmsNonzeroZcr++;
    if (!low && zero) conflicts.highRmsZeroZcr++;
    frames.push({startSample: start, endSample: end, rms: value, zcr, threshold, segment, candidate});
    if (candidate) {
      const last = rawCandidates.at(-1);
      if (last && start <= last.endSample) last.endSample = end;
      else rawCandidates.push({startSample: start, endSample: end});
    }
  }
  const activityCandidates = [];
  let cursor = 0;
  for (const gap of rawCandidates) {
    if (cursor < gap.startSample) activityCandidates.push({startSample: cursor, endSample: gap.startSample});
    cursor = gap.endSample;
  }
  if (cursor < n) activityCandidates.push({startSample: cursor, endSample: n});
  const minVocal = Math.ceil(minimumVocalMs * sampleRate / 1000);
  const vocalEvents = activityCandidates.filter(x => x.endSample - x.startSample >= minVocal);
  const qualifyingEnds = new Set(vocalEvents.map(x => x.endSample));
  const qualifyingStarts = new Set(vocalEvents.map(x => x.startSample));
  const minPause = Math.ceil(minimumPauseMs * sampleRate / 1000);
  const pauses = rawCandidates.filter(x => x.endSample - x.startSample >= minPause &&
    qualifyingEnds.has(x.startSample) && qualifyingStarts.has(x.endSample));
  // Short neighboring activity remains uncertain: do not erase it and bridge two gaps.
  return {sampleRate, sampleCount: n, sourceOffsetSample: 0, frames, thresholds, conflicts,
    rawCandidates, activityCandidates, vocalEvents, pauses,
    settings: {windowMs: 50, stepMs: 1, segmentSeconds: 3, thresholdSubsegmentSeconds: 1,
      minimumPauseMs, minimumVocalMs, spectralGating: false, segmentBoundary: 'continuous windows; threshold from window start'},
    numericBufferBytes: energy.byteLength + crossings.byteLength};
}

export function gapIntervals(activity, minimumSeconds = .05) {
  const gaps = [];
  for (let i = 1; i < activity.length; i++) {
    const start = activity[i - 1].end, end = activity[i].start;
    if (end - start + 1e-9 >= minimumSeconds) gaps.push({start, end});
  }
  return gaps;
}

export function asSeconds(intervals, sampleRate) {
  return intervals.map(x => ({start: x.startSample / sampleRate, end: x.endSample / sampleRate}));
}

export function intervalAgreement(a, b) {
  const duration = xs => xs.reduce((sum, x) => sum + x.end - x.start, 0);
  let intersection = 0;
  for (const x of a) for (const y of b) intersection += Math.max(0, Math.min(x.end, y.end) - Math.max(x.start, y.start));
  const union = duration(a) + duration(b) - intersection;
  return {intersectionSeconds: intersection, unionSeconds: union, jaccard: union ? intersection / union : null};
}

// Exact synthetic signal-absence references only. Not a speech/clinical accuracy measure.
export function scoreSynthetic(predictions, references) {
  const pairs = [];
  predictions.forEach((p, i) => references.forEach((r, j) => {
    const intersection = Math.max(0, Math.min(p.end, r.end) - Math.max(p.start, r.start));
    const iou = intersection / (Math.max(p.end, r.end) - Math.min(p.start, r.start));
    if (iou >= .5) pairs.push({i, j, iou});
  }));
  pairs.sort((a, b) => b.iou - a.iou || a.i - b.i || a.j - b.j);
  const usedP = new Set(), usedR = new Set(), matches = [];
  for (const pair of pairs) if (!usedP.has(pair.i) && !usedR.has(pair.j)) {
    usedP.add(pair.i); usedR.add(pair.j);
    const p = predictions[pair.i], r = references[pair.j];
    matches.push({...pair, onsetErrorMs: 1000 * (p.start - r.start), offsetErrorMs: 1000 * (p.end - r.end),
      durationErrorMs: 1000 * (p.end - p.start - r.end + r.start)});
  }
  const tp = matches.length, fp = predictions.length - tp, fn = references.length - tp;
  const mae = key => tp ? matches.reduce((sum, x) => sum + Math.abs(x[key]), 0) / tp : null;
  return {referenceKind: 'constructed internal signal absence, not speech gold', minimumIou: .5,
    tp, fp, fn, precision: tp + fp ? tp / (tp + fp) : null, recall: tp + fn ? tp / (tp + fn) : null,
    f1: 2 * tp + fp + fn ? 2 * tp / (2 * tp + fp + fn) : null,
    onsetMaeMs: mae('onsetErrorMs'), offsetMaeMs: mae('offsetErrorMs'), durationMaeMs: mae('durationErrorMs'), matches};
}
