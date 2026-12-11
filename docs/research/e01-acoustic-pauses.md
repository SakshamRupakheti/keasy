# E01: Acoustic pause detection

Date: December 11, 2026. Status: **implemented and compared; stopped**.
Orchestrator: Saksham Rupakheti. Implementation and evaluation: Codex.
Branch: `experiment/e01-acoustic-pauses`, forked from clean KTFE commit
`7d6bd669f2521c63652bbb706e0186b495b224b8` on
`experiment/ktfe-timeline-2026-12-02`.

## Question and decision

**Developer hypothesis:** mathematical acoustic measurements inspired by ATAS might improve pause boundaries or supply useful independent evidence alongside Silero. Speech recognition is not the authority for this experiment. The existing word-timestamp problem motivates the work but is not E01's outcome measure.

**Finding:** the independent detector tracks constructed digital gaps and is inexpensive, but loses the speech gap under added noise, accepts nonzero DC as a candidate, and suppresses gaps adjoining short activity. **Revise** before considering it as auxiliary evidence. Reject replacement of Silero on these results. No production code, detector defaults, Whisper processing, temporal fusion, UI, or deployment changed. E02 has not started.

## Source inspection and attribution

ATAS code snapshot: [`c916fcec9d85f00d63cbb0122c79d34797422da6`](https://github.com/vishrutay/ATAS/tree/c916fcec9d85f00d63cbb0122c79d34797422da6), confirmed through GitHub MCP. Relevant code cells were inspected, not just the README.

| Exact upstream path | Functions / evidence |
| --- | --- |
| [`Running_a_Single_File/ATAS_functions.ipynb`](https://github.com/vishrutay/ATAS/blob/c916fcec9d85f00d63cbb0122c79d34797422da6/Running_a_Single_File/ATAS_functions.ipynb) | `reduce_file_noise_wf`, `detect_silence_t`, `detect_nonsilent_t`, `event_detection_seg_wf`, `event_detection_seg_wf_window`, `detect_proper_events` |
| [`Running_a_Single_File/Running_a_file.ipynb`](https://github.com/vishrutay/ATAS/blob/c916fcec9d85f00d63cbb0122c79d34797422da6/Running_a_Single_File/Running_a_file.ipynb) | Runner: 50 ms pause, 100 ms vocal, 1 s threshold subsegments, 3 s outer segments; noise-reduction call |
| [`LICENSE`](https://github.com/vishrutay/ATAS/blob/c916fcec9d85f00d63cbb0122c79d34797422da6/LICENSE) | MIT, Copyright (c) 2024 vishrutay; full notice preserved in [`experiments/e01/NOTICE.txt`](../../experiments/e01/NOTICE.txt) |

The [ATAS paper](https://doi.org/10.3758/s13428-025-02733-z), Data processing and ATAS algorithm, describes spectral gating, optional trimming, amplitude normalization, independent 3 s segments, 50 ms windows at 1 ms steps, RMS/ZCR tests, and duration filtering. Its two stated feature combinations do not specify all contradictory cases. This experiment does not adopt clinical interpretations or transfer the paper's participant results to Keasy.

### Code details and discrepancies

| Topic | Inspected implementation and consequence |
| --- | --- |
| Noise reduction | Calls `noisereduce.reduce_noise(y=x, sr=sr)` without explicit gate configuration. Dependency defaults/version affect behavior. The notebook writes/reloads audio; E01 does neither. |
| RMS | Outer 50 ms slice contains librosa RMS frames with `frame_length=25`, `hop_length=10`, in **samples**, not milliseconds. It averages those RMS values. Thresholds average RMS within 1 s subsegments of each 3 s segment. This is not necessarily the same as one 50 ms RMS or a 3 s RMS. |
| ZCR | Sums librosa ZCR values and tests equality to zero. This is not the paper's displayed square-root expression. For nonnegative components, summing preserves the zero/nonzero test but framing/padding/sign conventions still matter. |
| Amplitude scaling | Window helper divides input by 32768, then segment helper divides again before threshold calculation; detection reloads float audio. Potential scale inconsistency established by inspection, **not an executed upstream failure**. E01 keeps a single float-PCM scale. |
| Conflicting features | Silence requires low/equal RMS **and** zero ZCR; nonsilent is the complement. Thus low RMS/nonzero ZCR and high RMS/zero ZCR both fall outside silence. These are not evidence of speech. |
| Window arguments | Slice length is hard-coded to 50 ms; nonsilent wrapper supplies 50/1 rather than forwarding configurable arguments. |
| Temporal equality | Event filter uses strict `>50` and `>100` ms. The paper includes 50 ms pauses. E01 explicitly uses `>=50` / `>=100` for reporting and records its different policy. |
| Segment seams | Each 3 s segment is scanned separately, then offsets are added. Windows cannot straddle seams. Short final segments need care. Event cleanup combines endpoints; it is not a sample-indexed boundary reference. |

Python module discovery found no NumPy, librosa, or noisereduce. No dependency was installed. Faithful spectral gating is therefore absent. No model is required by the mathematical method; the original notebooks use a scientific Python/audio stack. E01's O(N + F) prefix calculations replace repeated slicing, with O(N + F) memory for N samples and F retained frames. This is an **ATAS-inspired diagnostic**, not a reproduction or a benchmark of the full upstream pipeline.

[De Jong and Bosker (2013)](https://www.isca-archive.org/diss_2013/jong13_diss.html) examine pause cutoffs in relation to L2 proficiency and perceived fluency. This motivates recording threshold policy explicitly; 50 ms is not a universal hesitation definition. [Xu et al.](https://doi.org/10.1159/000553182) describe inconsistent disfluency terminology across disciplines and languages. E01 labels signal gaps, not stuttering blocks, intentions, breaths, or diagnoses.

## Implemented method

Code: [`detector.mjs`](../../experiments/e01/detector.mjs), [`fixtures.mjs`](../../experiments/e01/fixtures.mjs), [`run.mjs`](../../experiments/e01/run.mjs). This is one implementation iteration, one live comparative run; no threshold tuning after results.

For a half-open window `[a,b)`, L = b-a:

```text
RMS = sqrt(sum(x[i]^2, i=a..b-1) / L)
ZCR = count(signbit(x[i]) != signbit(x[i-1]), i=a+1..b-1) / (L-1)
T(segment) = arithmetic mean of the RMS of each available 1 s subsegment
candidate = RMS <= T(segment) AND zero sign transitions
```

Zero is nonnegative in this implementation. RMS and ZCR are retained independently for every frame, along with thresholds, segment IDs, and contradiction counts. Energy and crossing prefix sums preserve the sample coordinates; numerical summation can still lose precision at extreme dynamic ranges. No value is a speech probability.

Windows are 50 ms with absolute starts `round(ms * sampleRate / 1000)` at each millisecond. The final full window ends at the final sample. Inputs shorter than a full window produce no candidates. Unlike ATAS's per-segment scans, windows cross 3 s boundaries and use the threshold of their start segment. This avoids deterministic truncation at a seam but does not eliminate all threshold discontinuities.

Overlapping accepted windows are unioned into **raw candidates**, before reporting duration filters. Their complement is **activity candidates**, not recognized speech. A reported gap must be at least 50 ms and have immediate activity neighbors of at least 100 ms on both sides. Leading/trailing quiet is excluded. Short activity is preserved as uncertain: adjacent gaps are not silently joined across it. A second report filters to 300 ms without altering production settings. The fixed window already prevents detection of sub-50 ms gaps.

Zero ZCR alone is insufficient. Even the RMS conjunction is only a heuristic: the DC and noisy cases below demonstrate failures. A 1 ms hop is sampling resolution, not evidence of 1 ms accuracy.

## Baseline and common input

Baseline uses the existing [`speechIntervals`](../../public/speech.js) with a local runner mirroring [`speech-worker.js`](../../public/speech-worker.js). Actual cached Silero inference ran; probabilities were not mocked. State and 64-sample context reset for every recording, with the final 512-sample frame zero-padded exactly as in production.

| Setting | Value |
| --- | --- |
| Silero / runtime | v6, installed `onnxruntime-web` 1.22.0, WASM, one thread, graph optimization `all` |
| Model SHA-256 | `1a153a22f4509e292a94e67d6f9b85e8deb25b4988682b7e174c65279d8788e3` |
| Model size | 2,327,524 bytes, already present locally |
| Input / frame | 16 kHz mono float PCM / 512 samples (32 ms) |
| Hysteresis | On 0.5; off below 0.35; 100 ms quiet confirmation, backdated to first quiet frame |
| Speech minimum / padding | 96 ms / zero |
| Production pause minimum | 300 ms; unchanged |
| Comparison-only gap reporting | 50 ms and 300 ms; Silero's native confirmation settings remain unchanged |

Authorized speech fixture: `data/transcription-smoke/english.wav`, previously generated Windows SAPI speech. Original mono PCM16: 22,050 Hz, 142,520 samples, 6.463492 s. SHA-256: `29d9e549074f0b4f804889dd9778d7d768265078716abdace13c12a8cffc9b13`.

Both detectors receive the **same untrimmed Float32Array**, linearly resampled once to 16 kHz (103,416 samples). Mapping is `round(inputSample * sourceRate / 16000)`, clamped to the original count; source offset is zero. The 0.008 ms rounded tail is not scaled into the original duration. No gaps are removed. This simple interpolation is not a bandlimited resampler or the browser AudioContext decoder, so these are Node-harness results, not browser performance measurements.

Derived recordings: gain ×0.01 (-40 dB), additive seeded uniform noise ±0.008, and three source copies at 0/7/14 s in a 21 s array. Repetition copy offsets are explicit; padding is synthetic, never mislabeled as original audio. Synthetic fixtures use seed 20261211, a 180 Hz tone or differentiated noise as an **unvoiced-like proxy**. The proxy is not actual isolated /s/ or /f/ speech. The source speech contains unvoiced sounds but has no phoneme annotations.

The existing `data/benchmarks/jfk.flac` remains available but was not used: no FFmpeg decoder is installed. Existing short/60 s saved Whisper results remain historical and were not rerun. No private recordings or model weights were added to Git.

## Evaluation protocol

No manually verified human speech boundaries exist in the available fixtures. Therefore speech results are **agreement/disagreement, not accuracy**, including the noise and gain transformations. No claims about word associations follow from these pause-only measurements.

Only constructed internal signal-absence intervals have exact reference samples. For those diagnostics, predictions and references are greedily matched one-to-one in descending interval IoU at a fixed **0.5** cutoff. References below the reporting minimum are excluded. Report TP/FP/FN, precision/recall/F1, and signed edge/duration errors plus MAE over matched intervals. No positive predictions means precision is undefined; no positive references means recall is undefined. MAE excludes misses and must be read beside coverage.

These synthetic tones/noise are not speech: Silero's lack of speech intervals is expected and must not be presented as inferior speech accuracy. Nonzero DC counts as a false positive **only against the constructed signal-absence definition**; it is not a speech annotation. The two systems target different evidence.

Speech overlap uses duration Jaccard: intersection / union of internal gap intervals. Empty/empty is undefined, not perfect agreement. The frozen [numeric report](e01-results.json) includes all intervals, matched errors, hashes, settings, and memory observations. Full per-frame RMS/ZCR and Silero probabilities remain in ignored `data/e01/raw-evidence.json`; no waveform is exported by the runner.

## Actual comparative results

Run timestamp: 2026-12-11T16:21:11.102Z. Windows 11, Ryzen 5 7535HS, 8 GB RAM; Node 24.15.0. RTX 3050 was not used. Single run, fixed order, no statistical timing study.

| Input | Duration s | Gaps >=50 ms, Silero / E01 | Gaps >=300 ms, Silero / E01 | Time ms, Silero / E01 |
| --- | ---: | ---: | ---: | ---: |
| Digital silence | 3.2 | 0 / 0 | 0 / 0 | 209.6 / 13.3 |
| Short gaps in tone | 4.5 | 0 / 5 | 0 / 1 | 222.9 / 11.3 |
| Gap away from seam | 6.1 | 0 / 1 | 0 / 0 | 229.4 / 4.8 |
| Gap across 3 s seam | 6.1 | 0 / 1 | 0 / 0 | 251.3 / 15.5 |
| 80/100 ms tone activity islands | 1.8 | 0 / 0 | 0 / 0 | 68.6 / 1.3 |
| Unvoiced-like noise proxy | 2.5 | 0 / 2 | 0 / 1 | 87.6 / 6.8 |
| Nonzero DC plateau | 2.0 | 0 / 1 | 0 / 1 | 75.2 / 1.2 |
| Authorized SAPI speech | 6.4635 | 1 / 1 | 1 / 1 | 259.5 / 8.9 |
| Low-volume speech | 6.4635 | 1 / 1 | 1 / 1 | 226.3 / 4.4 |
| Speech plus background noise | 6.4635 | 1 / 0 | 1 / 0 | 195.2 / 3.9 |
| Noise only | 3.2 | 0 / 0 | 0 / 0 | 87.7 / 1.9 |
| Repeated SAPI speech | 21.0 | 5 / 5 | 5 / 5 | 501.8 / 35.3 |

### Speech agreement, not accuracy

| Input | Silero gap s | E01 gap s | Duration Jaccard |
| --- | --- | --- | ---: |
| Clean | 1.952–3.936 | 1.909–3.894 | 0.9581 |
| Quiet | 1.920–4.000 | 1.909–3.894 | 0.9440 |
| Added noise | 1.920–3.936 | None | 0 |
| Repeated | Five gaps; see report | Five gaps; see report | 0.9623 |

The original clean waveform has a known internal exact-zero run around 1.908934–3.894467 s from the previous audit. E01 is near those digital boundaries, while Silero is delayed roughly 42 ms. That is signal-level evidence, **not a manually verified speech onset/offset reference**. The new clean Silero result also agrees with the historical cached short-test gap, without relying on its saved probabilities.

### Synthetic diagnostics at 50 ms

E01: 9 matched gaps, 1 false signal-absence interval, 3 misses; precision 0.900, recall 0.750, F1 0.818. Matched onset MAE rounds to 0 ms, offset/duration MAE to 0.667 ms. These small errors describe only the nine easy matched synthetic gaps. Silero: no internal speech gaps, 12 synthetic-absence misses, precision undefined, recall/F1 zero, boundary error unmeasured. **This aggregate is not a valid ranking of speech detectors.**

At the unchanged 300 ms reporting threshold, E01 has 2 synthetic matches and 1 DC false positive (precision 0.667, recall 1, F1 0.8); Silero has no predictions and 2 misses. Per-case errors and exact thresholds are in the report.

## Failed hypotheses and unexpected behavior

- Added background noise eliminates **all** E01 raw candidates, despite Silero retaining a gap. The exact-zero-crossing requirement cannot substitute for the missing spectral gate.
- A 0.001-amplitude DC plateau passes both feature conditions and becomes a 400 ms reported gap. Zero crossings plus low relative energy do not establish literal silence or speech absence.
- The short tone-island case retains three raw gaps but reports none. Positive portions of the sine extend candidates by about 2 ms, shrinking the nominal 100 ms island to about 98 ms; the vocal filter then rejects it. The sample-exact alternating-sign unit test passes at precisely 100 ms, so the difference is acoustic/window behavior, not a changed threshold.
- The cross-seam gap remains one interval, but its end extends by 2 ms; the away-from-seam case has zero rounded error. This pair does not isolate threshold effects from tone phase, and one passing seam test is not proof of seam invariance.
- Pure silence has a full-length raw candidate but no internal pause. Noise-only also has no reported pause, for a different reason: there are no accepted raw candidates. Retaining raw evidence prevents conflating those states.
- The 40 ms inserted gap is below the analysis window and is intentionally not recovered. Repeated phrase copies do not test natural disfluent word repetitions or incomplete words.

## Resource measurements

Model initialization took 1,018.0 ms, separate from inference, with about 76.0 MiB additional process RSS. Across the 12 inputs: Silero inference/segmentation 2,415.1 ms; E01 108.8 ms. Input decoding, file serialization and model loading are excluded from these per-detector times. Order, JIT, garbage collection and host activity affect results; no second run was used to select better timings.

For the 21 s case, E01 allocates 4,032,012 bytes (3.85 MiB) of numeric prefix buffers, plus retained frame objects, input and other arrays. Its measured heap delta was +9.51 MiB and RSS delta +14.01 MiB. Other cases show negative deltas from garbage collection. Post-release whole-process RSS was 143.24 MiB. These snapshots are **not peak or model-only memory**, and the runner retains earlier raw diagnostics. Runtime session/tensors are disposed; the process exits after files are saved. No resource claim is extrapolated to mobile or browser UI execution.

## Reproduction and checks

Use the existing installed dependencies and cached model. Do not download replacement assets for this experiment. From the repository root:

```powershell
node --test tests/e01.test.mjs tests/speech.test.mjs tests/temporal-fusion.test.mjs
node experiments/e01/run.mjs
npm test
npm run build
```

The runner requires the authorized local WAV at the path above; it fails explicitly if absent. Results go to ignored `data/e01/`, leaving the committed first-run report untouched. A fresh clone without that private/local fixture cannot reproduce the speech comparison; the deterministic unit tests need neither audio nor model files. The build copies assets from existing node_modules and makes no model request.

Checks: 31 focused tests passed; all **77** repository tests passed; build passed. Seven new tests cover edge exclusion, 40/50 ms discrimination, contradictory features, a 22.05 kHz seam and drift check, short-event uncertainty, short/invalid input, and scoring semantics. Existing API tests use mocks, not paid provider calls. No existing tests failed; detector failure cases above are retained findings, not hidden by the passing test suite.

## E02 recommendation, approval required

Revise toward **auxiliary boundary evidence**, not a new production detector. First obtain manually checked speech/noise/unvoiced boundary annotations on authorized recordings and define how uncertainty should be combined with Silero. A later controlled noise-floor/spectral-gating study would need its own approved scope and dependency review. Do not infer word associations from E01 or widen fusion tolerances. No E02 code, model download, training, merge, or deployment was performed.
