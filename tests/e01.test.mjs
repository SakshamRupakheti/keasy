import test from 'node:test';
import assert from 'node:assert/strict';
import {detectAcousticPauses, asSeconds, scoreSynthetic, intervalAgreement} from '../experiments/e01/detector.mjs';

function fixture(rate, seconds, gaps) {
  const samples = Float32Array.from({length: Math.round(rate * seconds)}, (_, i) => i % 2 ? -.2 : .2);
  for (const [start, end] of gaps) samples.fill(0, Math.round(start * rate), Math.round(end * rate));
  return samples;
}

test('E01 silence retains a raw interval but never reports leading/trailing quiet as a pause', () => {
  const result = detectAcousticPauses(new Float32Array(16000), 16000);
  assert.deepEqual(result.rawCandidates, [{startSample: 0, endSample: 16000}]);
  assert.deepEqual(result.pauses, []);
});

test('E01 50 ms threshold and 1 ms scanning do not admit a 40 ms gap', () => {
  const result = detectAcousticPauses(fixture(16000, 1, [[.2, .24], [.5, .55]]), 16000);
  assert.deepEqual(asSeconds(result.pauses, 16000), [{start: .5, end: .55}]);
  assert.equal(result.frames.find(x => x.startSample === 8000).rms, 0);
});

test('E01 retains crossing evidence independently from low RMS, without declaring it silence', () => {
  const samples = fixture(16000, 1, []);
  for (let i = 4800; i < 11200; i++) samples[i] *= .001;
  const result = detectAcousticPauses(samples, 16000);
  assert.ok(result.conflicts.lowRmsNonzeroZcr > 0);
  assert.equal(result.rawCandidates.length, 0);
});

test('E01 crosses the 3 s seam without splitting a gap or accumulating noninteger hop error', () => {
  const rate = 22050, result = detectAcousticPauses(fixture(rate, 6.1, [[2.95, 3.15]]), rate);
  assert.equal(result.rawCandidates.length, 1);
  const gap = result.rawCandidates[0];
  assert.ok(Math.abs(gap.startSample - Math.round(2.95 * rate)) <= 1);
  assert.ok(Math.abs(gap.endSample - Math.round(3.15 * rate)) <= 1);
  assert.ok(result.frames.some(x => x.startSample < 3 * rate && x.endSample > 3 * rate));
  assert.equal(result.frames.at(-1).endSample, result.sampleCount);
});

test('E01 preserves raw candidates around short activity instead of silently bridging it', () => {
  const result = detectAcousticPauses(fixture(16000, 1.8, [[.5, .7], [.78, .98], [1.08, 1.28]]), 16000);
  assert.equal(result.rawCandidates.length, 3);
  assert.deepEqual(asSeconds(result.pauses, 16000), [{start: 1.08, end: 1.28}]);
});

test('E01 uses full windows only and rejects nonfinite input', () => {
  assert.equal(detectAcousticPauses(new Float32Array(100), 16000).frames.length, 0);
  assert.throws(() => detectAcousticPauses(new Float32Array([NaN]), 16000), /Nonfinite/);
});

test('E01 scoring enforces one-to-one matches and leaves absent-reference recall unknown', () => {
  const score = scoreSynthetic([{start: 1, end: 2}, {start: 1.1, end: 1.9}], [{start: 1, end: 2}]);
  assert.equal(score.tp, 1); assert.equal(score.fp, 1); assert.equal(score.precision, .5);
  assert.equal(score.onsetMaeMs, 0);
  const empty = scoreSynthetic([], []);
  assert.equal(empty.recall, null); assert.equal(empty.f1, null);
  assert.equal(intervalAgreement([], []).jaccard, null);
});
