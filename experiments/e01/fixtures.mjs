import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

export const sampleRate = 16000;
const count = seconds => Math.round(seconds * sampleRate);
function noise(seed) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 31 - 1; };
}
function signal(seconds, gaps = [], kind = 'tone') {
  const pcm = new Float32Array(count(seconds)), rand = noise(20261211);
  let previous = 0;
  for (let i = 0; i < pcm.length; i++) {
    const next = rand();
    pcm[i] = kind === 'unvoiced-proxy' ? .08 * (next - previous) : .2 * Math.sin(2 * Math.PI * 180 * i / sampleRate);
    previous = next;
  }
  for (const {start, end} of gaps) pcm.fill(0, count(start), count(end));
  return pcm;
}

export async function loadFixtures(root) {
  const path = new URL('data/transcription-smoke/english.wav', root), bytes = await readFile(path);
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Expected WAV.');
  let format, data;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const size = bytes.readUInt32LE(offset + 4), chunk = bytes.subarray(offset + 8, offset + 8 + size);
    if (chunk.length !== size) throw new Error('Truncated WAV.');
    const tag = bytes.toString('ascii', offset, offset + 4);
    if (tag === 'fmt ') format = chunk;
    if (tag === 'data') data = chunk;
    offset += 8 + size + (size % 2);
  }
  if (!format || !data || format.readUInt16LE(0) !== 1 || format.readUInt16LE(2) !== 1 || format.readUInt16LE(14) !== 16)
    throw new Error('Fixture must be mono PCM16 WAV.');
  const sourceRate = format.readUInt32LE(4), original = new Float32Array(data.length / 2);
  for (let i = 0; i < original.length; i++) original[i] = data.readInt16LE(i * 2) / 32768;
  // One common, untrimmed linear-resampled array for both detectors. Not the browser decoder.
  const speech = new Float32Array(Math.ceil(original.length * sampleRate / sourceRate));
  for (let i = 0; i < speech.length; i++) {
    const position = i * sourceRate / sampleRate, left = Math.floor(position), weight = position - left;
    speech[i] = (original[Math.min(left, original.length - 1)] * (1 - weight)) +
      (original[Math.min(left + 1, original.length - 1)] * weight);
  }
  const source = {path: 'data/transcription-smoke/english.wav', sha256: createHash('sha256').update(bytes).digest('hex'),
    sampleRate: sourceRate, sampleCount: original.length, sourceOffsetSample: 0,
    inputSampleRate: sampleRate, inputSampleCount: speech.length,
    mapping: 'round(inputSample * sourceSampleRate / 16000), clamped to sourceSampleCount; no trimmed or removed samples'};
  const fixtures = [{id: 'digital-silence', pcm: new Float32Array(count(3.2)), references: [], kind: 'synthetic'}];
  const shortGaps = [.04, .05, .08, .1, .15, .3].map((duration, i) => ({start: .4 + i * .65, end: .4 + i * .65 + duration}));
  fixtures.push({id: 'short-gaps-tone', pcm: signal(4.5, shortGaps), references: shortGaps, kind: 'synthetic'});
  for (const start of [2.45, 2.95]) {
    const references = [{start, end: start + .2}];
    fixtures.push({id: start === 2.95 ? 'three-second-seam' : 'away-from-seam', pcm: signal(6.1, references), references, kind: 'synthetic'});
  }
  const vocalGaps = [{start: .5, end: .7}, {start: .78, end: .98}, {start: 1.08, end: 1.28}];
  fixtures.push({id: 'short-vocal-events', pcm: signal(1.8, vocalGaps), references: vocalGaps, kind: 'synthetic'});
  const unvoicedGaps = [{start: .7, end: .9}, {start: 1.5, end: 1.8}];
  fixtures.push({id: 'unvoiced-noise-proxy', pcm: signal(2.5, unvoicedGaps, 'unvoiced-proxy'), references: unvoicedGaps, kind: 'synthetic'});
  const dc = signal(2);
  dc.fill(.001, count(.7), count(1.1));
  fixtures.push({id: 'nonzero-dc-plateau', pcm: dc, references: [], kind: 'synthetic'});
  fixtures.push({id: 'authorized-sapi-speech', pcm: speech, source, kind: 'speech-unannotated'});
  fixtures.push({id: 'low-volume-speech', pcm: speech.map(x => x * .01), source, kind: 'speech-unannotated'});
  const rand = noise(20261211);
  fixtures.push({id: 'speech-background-noise', pcm: speech.map(x => x + .008 * rand()), source, kind: 'speech-unannotated'});
  const noiseOnly = Float32Array.from({length: count(3.2)}, () => .008 * rand());
  fixtures.push({id: 'background-noise-only', pcm: noiseOnly, kind: 'noise-unannotated'});
  const repeated = new Float32Array(count(21));
  for (let i = 0; i < 3; i++) repeated.set(speech, count(7 * i));
  fixtures.push({id: 'repeated-sapi-speech', pcm: repeated, kind: 'speech-unannotated',
    source: {...source, inputSampleCount: repeated.length, copyOffsetsSamples: [0, count(7), count(14)],
      mapping: 'three untrimmed source copies at 0, 7, 14 s; per-copy source sample = round((inputSample - copyOffset) * sourceRate / 16000); padding is synthetic'}});
  return fixtures;
}
