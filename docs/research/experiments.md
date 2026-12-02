# Experimental protocol

**Status:** original protocol retained; the bounded December 2 run below is executed. Unlisted comparisons remain planned.

## Baselines and comparisons

| ID | Method | Purpose |
| --- | --- | --- |
| A | Existing provider timestamps + current pause matching | Preserve the current reference |
| B | Forced alignment on original audio | Compare word localization |
| C | Sample-indexed acoustic + transcript fusion | Test the developer's hypothesis |
| D | Optional local refinement or phoneme alignment | Investigate hard boundaries |

Evaluate on the same audio and reference annotations. Freeze dataset versions and configuration; report thresholds, sample rates, model versions and compute environment. Split by speaker if learning or tuning from data; avoid leakage.

## Test matrix

- Synthetic silence inserted at known sample indices, including chunk boundaries and resampling.
- Manually annotated natural recordings: fluent speech, inter-word gaps, within-word interruptions, repetitions, fillers, quiet speech, breaths, unvoiced sounds and background noise.
- English, Hindi, Hinglish and exploratory Nepali where backend coverage permits.
- Long recordings, network jitter, processing delays and missing timestamps.
- Existing regressions, no speech, leading and trailing silence, repeated word ambiguity and transcript edits.

## Metrics

| Metric | Definition |
| --- | --- |
| Pause detection precision / recall / F1 | Match intervals one-to-one with a preregistered overlap or boundary tolerance |
| Start/end MAE | Mean absolute timestamp error against manually checked boundaries |
| Duration MAE | Absolute detected-versus-reference duration error |
| Context accuracy | Fraction of matched pauses with both neighboring words correctly linked |
| Coverage | Fraction of detected pauses with a confirmed context (report alongside accuracy) |
| Within-word localization | Agreement with annotated location, with uncertainty |
| WER | Standard word error rate against the reference transcript |
| Latency | Audio event to provisional/confirmed result; report median and tail |
| Drift | Difference between original clock and mapped timing over a recording |
| Resources | CPU, memory, processing time and provider cost |

Report per-language and per-condition breakdowns where sample sizes permit. Report uncertainty, failed cases and annotation disagreements. Do not count unresolved outputs as correct.

## Acceptance criteria

First prove original timeline preservation and correct deterministic pause-to-word association. Then evaluate on natural recordings and report whether C improves over A and B at a comparable coverage level. No numerical accuracy target is yet validated. Do not confuse millisecond timestamp representation with millisecond boundary accuracy.

## Evidence handling

Record fixture license or consent, annotation protocol, configuration, git commit, commands and aggregate results. Use de-identified or synthetic fixtures in Git. Keep private recordings, identifying transcripts and credentials outside version control. Do not send audio to third parties without consent.

The existing root README records earlier synthetic and smoke tests; those remain historical evidence, not a benchmark for the proposed engine.

## December 2, 2026 — bounded prototype results

**Implementation:** `experiment/ktfe-timeline-2026-12-02`, commit titled `Implement sample-indexed pause fusion and record bounded experiments`. This record belongs to that commit. Documentation starts from PR #1; baseline matcher is `f2063d9b2f6c32ba74a28c9948e3a3c5a49cc0fc`. No merge or deployment.

### Commands and environment

```sh
npm test
node tests/ktfe-benchmark.mjs
npm run build
node tests/browser-server.mjs
```

Windows, Node v24.15.0, existing pinned package/model versions; browser checks used the ChatGPT in-app Chromium browser. No new dependencies, model downloads, paid services, cloud transcription calls or training. Four primary sources, one interval-matching approach, one controlled touching-timestamp refinement. Account token/daily quota was not exposed by the available tools and is unknown.

Baseline suite before editing: **52 passed, 0 failed**. Final suite: **65 passed, 0 failed**. Build and `git diff --check` passed. Existing privacy/consent/provider-failure tests were preserved. Training tests were not rerun because no training code changed.

### Deterministic association experiment

`tests/ktfe-fixtures.mjs` creates signals, exact silence intervals, oracle speech regions, supplied transcript times and explicit expected associations. These signals are not human speech; the detector and recognizer are not being evaluated here. Unknown reference pairs mean the evidence is intentionally insufficient, not that an acoustically annotated alternative word pair exists. The baseline matcher is loaded from Git in `tests/ktfe-benchmark.mjs`; current shared normalization helpers are reused, with no normalization change affecting these fixtures.

| Case | Pauses | Baseline | Prototype |
| --- | ---: | --- | --- |
| Known 600 ms interval | 1 | Correct | Correct |
| Multiple pauses | 2 | Both correct | Both correct |
| Repeated word occurrences | 2 | Both correct | Both correct |
| Missing boundary timestamp | 1 | Unresolved | Unresolved |
| Zero-duration boundary timestamp | 1 | Unresolved | Unresolved |
| Touching provider timestamps over a 400 ms acoustic gap | 1 | Unresolved | Approximate correct pair; source times unchanged |
| Distant words bracketing a gap | 1 | Unsupported link | Unresolved |
| Untranscribed middle speech between two gaps | 2 | Same unsupported pair twice | Both unresolved |
| Hindi written words | 1 | Correct | Correct |

| Measure | Baseline | Prototype |
| --- | ---: | ---: |
| Correct associations / 7 linkable pauses | 6 / 7 | 7 / 7 |
| Unsupported links / 12 total pauses | 3 / 12 | 0 / 12 |
| Unresolved / 12 total pauses | 3 / 12 (25%) | 5 / 12 (41.67%) |
| Correct among emitted links | 6 / 9 | 7 / 7 |

The increased unresolved rate is intentional: one missing link was recovered and three unsupported links were withheld. This does not demonstrate perfect natural-speech accuracy. The `falseLinks` field in benchmark JSON counts protocol-unsupported links, not manually established real-speaker errors.

- Duration MAE against the supplied oracle intervals: approximately **0 ms** (floating-point residue `1.11e-13 ms`); pause boundaries themselves were supplied. No acoustic detection accuracy claim follows.
- Absolute 16 kHz → 44.1 kHz mapping over 120 seconds at 512-sample positions: maximum rounding discrepancy **0.0090703 ms** (0.4 original samples), with no accumulated drift. Known 32-second chunk offsets produced identical mapped indices. Arbitrary discontinuous capture and independent chunk recognition were not tested.
- Artificial 12 ms processing delay left the report's words and pause coordinates unchanged. Low gain (0.12) plus seeded noise with unchanged oracle speech regions also left associations unchanged; this test isolates fusion, not VAD noise robustness.
- One benchmark pass over nine cases: report-construction latency median **0.4485 ms**, maximum **3.2433 ms**. This excludes decoding, VAD and network inference and is not a stable performance guarantee.
- Additional regressions keep multiword phrases unresolved and sub-sample-duration words untimed. Disabling the sole refinement (`allowTouching:false`) leaves the touching-timestamp case unresolved; enabling it recovers the pair without changing its recorded times.

### Cached-model and interface checks

The existing `/__vad-check` harness was extended to retain the decoded recording's 48 kHz clock while running actual cached Silero v6 on the 16 kHz resampled copy. No mocked VAD was used in these checks. Generated-speech transcription is an existing saved response, not a new provider call. Test noise is deterministic uniform noise, not representative room noise.

| Input | Result | Measured processing time |
| --- | --- | --- |
| Existing generated English recording | 1.984 s pause, original samples 93,696–188,928 at 48 kHz; linked `test` → `After` | 1,043 ms |
| Same input at 12% amplitude | Identical pause samples and word pair | 805 ms |
| Noise-only / silence at same duration | No speech segments or pauses | 788 / 815 ms |
| Existing public JFK recording | Three pauses: 1.056, 0.992, 0.544 s | 954 ms |
| JFK at 12% amplitude | Three pauses: 1.024, 1.024, 0.544 s; corresponding pause-edge shifts at most 32 ms | 926 ms |
| Noise-only / silence at JFK duration | No speech segments or pauses | 940 / 945 ms |

The JFK sample has no cached timestamped transcript in this workspace, so all its word contexts correctly remained unresolved. It validates timeline plumbing and a narrow VAD robustness case, **not natural-speech neighboring-word accuracy or duration MAE**. No human boundary annotations were available.

The existing `/?realvad=1` UI flow also passed: start/finish using the generated recording → actual decode/resample/model → frozen transcript response → fusion → existing waveform, pause playback controls and annotated transcript. It displayed 13 words, a 1.98 s pause, and `test` → `After`. The harness explicitly labels mocked cloud responses; no real microphone was opened. No redesign or new dashboard was needed.

### Fixture provenance

Audio and saved responses remain ignored under `data/`. No private recordings or transcripts are committed. The generated speech fixture was created earlier with Windows speech synthesis. The public natural fixture was previously obtained from [OpenAI Whisper's test fixture](https://github.com/openai/whisper/blob/main/tests/jfk.flac); it was reused, not downloaded again. These local fixtures are optional and not required for `npm test` or the deterministic benchmark. Reproduction of browser results requires the same fixture bytes.

| Local fixture | SHA-256 |
| --- | --- |
| `data/transcription-smoke/english.wav` | `29d9e549074f0b4f804889dd9778d7d768265078716abdace13c12a8cffc9b13` |
| `data/transcription-smoke/result.json` | `7c979a56eaeaacc2d63335fef79aaf3bd68db1c8f27099aa8acd7e99b5416274` |
| `data/benchmarks/jfk.flac` | `63a4b1e4c1dc655ac70961ffbf518acd249df237e5a0152faae9a4a836949715` |
| cached `silero_vad_v6.onnx` | `1a153a22f4509e292a94e67d6f9b85e8deb25b4988682b7e174c65279d8788e3` |

### Failed approaches, limits and stopping point

The baseline's positive-gap rule fails the touching-times fixture; simply loosening containment accepts remote/unsupported contexts. Both behaviors are retained in the reproducible baseline comparison. No model fine-tuning, forced alignment comparison, local acoustic boundary snapping, phoneme classification or new streaming capture was attempted. A shared timeline organizes evidence; it cannot repair ASR omissions, calibrate codec offsets, or prove which sound caused a pause.

The original failing user take remains unavailable. The fixed 250/80 ms tolerances have not been calibrated on a representative dataset. Only a small synthetic association matrix and two existing audio fixtures were exercised. Broad Hindi/Hinglish, quiet-consonant, breath and real-noise reliability remains unknown. Stop this session after the branch commit. The single recommended next step is a small consented multilingual recording set with manually checked word and pause boundaries, evaluated under this same protocol.
