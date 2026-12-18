import * as ort from 'onnxruntime-web';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {speechIntervals} from '../../public/speech.js';
import {detectAcousticPauses, asSeconds, gapIntervals, intervalAgreement, scoreSynthetic} from './detector.mjs';
import {loadFixtures, sampleRate} from './fixtures.mjs';

const root = new URL('../../', import.meta.url);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const memory = () => { const m = process.memoryUsage(); return {rss: m.rss, heapUsed: m.heapUsed, arrayBuffers: m.arrayBuffers}; };
const delta = (a, b) => Object.fromEntries(Object.keys(a).map(key => [key, b[key] - a[key]]));
const rounded = n => Math.round(n * 1000) / 1000;

// Mirrors public/speech-worker.js; same local model, recurrent state, context, frame and segmentation.
export async function silero(session, pcm) {
  let state = new ort.Tensor('float32', new Float32Array(256), [2, 1, 128]);
  const sr = new ort.Tensor('int64', [16000n]), context = new Float32Array(64), probabilities = [];
  try {
    for (let offset = 0; offset < pcm.length; offset += 512) {
      const frame = new Float32Array(576);
      frame.set(context); frame.set(pcm.subarray(offset, offset + 512), 64);
      const input = new ort.Tensor('float32', frame, [1, 576]);
      let result;
      try { result = await session.run({input, state, sr}); }
      finally { input.dispose(); }
      probabilities.push(Number(result.output.data[0]));
      state.dispose(); result.output.dispose(); state = result.stateN;
      context.set(frame.subarray(512));
    }
    return {activity: speechIntervals(probabilities, pcm.length / sampleRate), probabilities};
  } finally { state.dispose(); sr.dispose(); }
}

async function main() {
  const fixtures = await loadFixtures(root); // Fails clearly if authorized local audio is missing; never fetches it.
  const weights = await readFile(new URL('public/vendor/silero_vad_v6.onnx', root));
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  const beforeLoad = memory(), startLoad = performance.now();
  const session = await ort.InferenceSession.create(weights, {executionProviders: ['wasm'], graphOptimizationLevel: 'all'});
  const report = {experiment: 'E01', iteration: 1, timestampUtc: new Date().toISOString(), node: process.version,
    baselineCommit: '7d6bd669f2521c63652bbb706e0186b495b224b8',
    checkoutCommit: execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim(),
    model: {path: 'public/vendor/silero_vad_v6.onnx', sha256: hash(weights), bytes: weights.length,
      runtime: 'onnxruntime-web 1.22.0, WASM, one thread', loadMs: rounded(performance.now() - startLoad), memoryDeltaBytes: delta(beforeLoad, memory())},
    baselineSettings: {sampleRate, frameSamples: 512, contextSamples: 64, on: .5, off: .35,
      silenceConfirmationMs: 100, minimumSpeechMs: 96, paddingMs: 0, productionMinimumPauseMs: 300},
    metricPolicy: 'IoU >= 0.5 one-to-one greedy matching on synthetic absence only; speech is agreement-only. No manual speech gold available.', cases: []};
  const raw = [];
  try {
    for (const fixture of fixtures) {
      const beforeSilero = memory(), t0 = performance.now(), baseline = await silero(session, fixture.pcm);
      const sileroMs = performance.now() - t0, sileroMemory = delta(beforeSilero, memory());
      const beforeExperiment = memory(), t1 = performance.now(), experiment = detectAcousticPauses(fixture.pcm, sampleRate);
      const experimentalMs = performance.now() - t1, experimentMemory = delta(beforeExperiment, memory());
      const at50 = asSeconds(experiment.pauses, sampleRate), at300 = at50.filter(x => x.end - x.start + 1e-9 >= .3);
      const silero50 = gapIntervals(baseline.activity, .05), silero300 = gapIntervals(baseline.activity, .3);
      const references = fixture.references?.filter(x => x.end - x.start + 1e-9 >= .05);
      const refs300 = references?.filter(x => x.end - x.start + 1e-9 >= .3);
      const result = {id: fixture.id, kind: fixture.kind, sampleRate, sampleCount: fixture.pcm.length,
        duration: fixture.pcm.length / sampleRate, pcmSha256: hash(new Uint8Array(fixture.pcm.buffer)),
        source: fixture.source ?? {sourceOffsetSample: 0, sampleRate, sampleCount: fixture.pcm.length},
        referenceIntervals: references ?? null,
        silero: {pauses50: silero50, pauses300: silero300, elapsedMs: rounded(sileroMs), memoryDeltaBytes: sileroMemory},
        experimental: {pauses50: at50, pauses300: at300, rawCandidateCount: experiment.rawCandidates.length,
          rawCandidates: asSeconds(experiment.rawCandidates, sampleRate), conflicts: experiment.conflicts,
          settings: experiment.settings, elapsedMs: rounded(experimentalMs), memoryDeltaBytes: experimentMemory,
          numericBufferBytes: experiment.numericBufferBytes, frameCount: experiment.frames.length},
        agreement50: intervalAgreement(silero50, at50), agreement300: intervalAgreement(silero300, at300),
        scores50: references ? {silero: scoreSynthetic(silero50, references), experimental: scoreSynthetic(at50, references)} : null,
        scores300: refs300 ? {silero: scoreSynthetic(silero300, refs300), experimental: scoreSynthetic(at300, refs300)} : null};
      report.cases.push(result);
      raw.push({id: fixture.id, probabilities: baseline.probabilities, experiment});
      console.log(`${fixture.id}: >=50ms Silero ${silero50.length}, E01 ${at50.length}; >=300ms ${silero300.length}/${at300.length}; ${rounded(sileroMs)}/${rounded(experimentalMs)} ms`);
    }
  } finally { await session.release(); }
  report.memoryAfterReleaseBytes = memory();
  await mkdir(new URL('data/e01/', root), {recursive: true});
  await writeFile(new URL('data/e01/results.json', root), JSON.stringify(report, null, 2) + '\n');
  await writeFile(new URL('data/e01/raw-evidence.json', root), JSON.stringify(raw) + '\n');
  console.log('Saved local data/e01/results.json and raw-evidence.json; no audio exported.');
}

if(import.meta.main) main().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
