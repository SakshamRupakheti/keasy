# E01: Acoustic pause detection

Date: December 11, 2026. Status: **approved phoneme model and runtime prepared; human acoustic review pending; A/B/C not yet run**.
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

## Mandatory extension: bidirectional localization (December 11, 2026)

This later developer instruction extends **E01**, not E02. Success now requires independently supported preceding and following words, within-word interruptions, repetitions and partial words. Detection alone does not satisfy it. The first-run results above remain unchanged historical evidence; they do not validate the experimental detector for real speech.

### Acoustic validation gate

The E01 RMS/ZCR variant fails under additive noise and accepts a low DC plateau. Its generated-signal tests cannot establish human-speech pause accuracy. Existing Silero is a usable baseline, **not a manually validated reference**. No human-verified pause/word/phoneme annotations were found in the existing local fixture inventory; research records explicitly identify this omission. Therefore the required acoustic validation is not complete and linguistic localization has not been run.

Before A/B/C comparison, review authorized original PCM against independently annotated pause start/end ranges, including noise, low volume, unvoiced sounds and closures. Record annotator/review provenance and unresolved boundaries; an AI-generated or ASR-derived label is not human reference truth. Keep Silero's existing 0.5/0.35, 100 ms confirmation, 96 ms activity and 300 ms pause settings fixed for that validation. Do not repair gaps with ASR timestamps. If validation fails, record failure within the remaining iteration budget rather than silently switching detectors. Only after validation may those frozen pause intervals be used for all three alignment arms.

### Amann method: inspected, not implemented

[Amann et al., *Augmenting Automatic Speech Recognition Models with Disfluency Detection*, §2.2.2](https://arxiv.org/html/2409.10177v1#S2.SS2.SSS2), changes the stay score at word-separator states: floor the blank log score with a constant. This allows alignment gaps to retain omitted speech rather than stretching neighboring words over it. Too large a floor can shrink words. Their separate gap classifier distinguishes speech-containing gaps from silence; the alignment modification alone does not. No published accuracy is a Keasy result.

Inspected source snapshot: [`Robin-Amann/bachelor-thesis@6c65b1b54b760bfee8d9a20f422df14cf0f55471`](https://github.com/Robin-Amann/bachelor-thesis/tree/6c65b1b54b760bfee8d9a20f422df14cf0f55471).

- [`tasks/audio_transcript_alignment/ctc.py`](https://github.com/Robin-Amann/bachelor-thesis/blob/6c65b1b54b760bfee8d9a20f422df14cf0f55471/tasks/audio_transcript_alignment/ctc.py): `get_emission` uses TorchAudio `WAV2VEC2_ASR_BASE_960H` and log-softmax. `get_trellis` and `backtrack` both apply `max(logP(blank), c_log)` on separator states. Parameter zero is a sentinel for **unmodified** mode, not an actual log-probability floor of zero. A future implementation must explicitly separate mode from constant. `merge_repeats` groups token occurrence indices; `merge_words` uses `|`. The leading token is assumed to be a separator. These implementation contracts need tests before adaptation.
- [`tasks/audio_transcript_alignment/audio_transcript_alignment_custom.py`](https://github.com/Robin-Amann/bachelor-thesis/blob/6c65b1b54b760bfee8d9a20f422df14cf0f55471/tasks/audio_transcript_alignment/audio_transcript_alignment_custom.py): prefixes/suffixes separators and simplifies text, deleting entries that simplify to empty. It scales frame indices by waveform-length/frame-count and returns crop-local times. Its failure branch attempts equally spaced timings (with a local-list assignment issue). Keasy must not copy text deletion, guessed timings or crop-local timestamp assumptions. Preserve original occurrences and explicit source offsets; failed alignment stays unknown.
- Repository metadata reports `license: null`; no license file was found in the inspected tree. No source was copied. A later implementation can independently implement the published mathematical idea with attribution; public visibility is not permission to copy this repository's code. Model licensing is separate.

Planned controlled recurrence, in log space, for the paper's stay/advance topology:

```text
q(t,j) = max(logP(blank,t), c_log) if modified AND state j is separator
         logP(blank,t)           otherwise
D(t+1,j) = max(D(t,j) + q(t,j), D(t,j-1) + logP(label_j,t))
```

Both forward and traceback must use the same rule and frame indexing. Compare standard and modified paths using identical CTC emissions, transcript occurrences and sample mapping. Do not reinterpret blank runs or separator spans as acoustic silence. Preserve unassigned spans as unknown/untranscribed candidates; their lexical identities remain unknown. A parameter is to be fixed before evaluation, not swept to improve link coverage. No classifier training or gap classifier download is authorized.

### Required association and evaluation contract

All coordinates remain original half-open PCM sample intervals with explicit resampling/chunk offsets. For pause `[s,e]`, retain left endpoint estimate `b` and right endpoint estimate `a` independently, with `d_left = abs(s-b)` and `d_right = abs(e-a)` in samples and milliseconds. A missing estimate produces null, never zero. Keep signed differences as diagnostics as well. Detector/word disagreement is **not** reference timing error: also measure each edge against the verified annotation separately.

Each side needs its own occurrence ID, estimated endpoint, evidence source and unresolved reason. Repeated spellings are distinct occurrences. If only one side is supported, retain that side but mark the pair unresolved. Never advance across an omitted/untimed occurrence, unsupported speech span, or ambiguous repeated occurrence to create adjacency. Within-word interruptions need independently supported sound spans on both sides with the same lexical occurrence; a pause overlapping a Whisper word is insufficient. Partial words stay partial and uncertain, not expanded to a guessed complete word.

The existing `public/fusion.js` already refuses to skip explicit untimed transcript entries, but it cannot discover ASR-omitted words and emits a joint pair status. Its 80/250 ms rules remain unchanged; it does not yet meet this extension's independent-side/phone-evidence contract.

Evaluation must use the same fixed detector and actual local Whisper transcript for A (Whisper times), B (standard CTC), and C (modified CTC). An additional verified-verbatim transcript run can isolate alignment error from ASR omissions, but must be labeled an oracle control, never the product result. Do not force the displayed reading passage onto the recording.

| Metric | Required denominator / rule |
| --- | --- |
| Left/right word accuracy | Correct occurrence identities on that side divided by all reference-evaluable pause sides; unresolved counts as not correct. Also report boundary agreement separately. |
| Both-word accuracy | Both occurrences correct divided by all reference-evaluable pairs, including unresolved pairs in the denominator. |
| Coverage | Supported left sides, right sides and complete pairs reported separately over all eligible references. Exclusions/ambiguous labels remain visible. |
| Incorrect association rate | Incorrect asserted pairs / all asserted pairs; also retain each side's error rate. Undefined if nothing is asserted. |
| Word-boundary error | Absolute and signed left-end/right-start error against annotations, conditional on correct identities; include support counts and boundary-range uncertainty. |
| Pause-duration error | Detected duration minus reference duration, MAE and signed error; identical across A/B/C because the detector is fixed. |
| Missed repetitions / partial words | Separate counts and miss rates by annotated occurrence, including ASR omissions, missing alignments and incorrect completions. No repeated-copy fixture is a substitute for annotated natural disfluency. |
| Within-word localization | Separate supported/incorrect/unknown counts and phone-boundary errors; spelling labels and character timestamps do not qualify as phonemes. |
| Computational cost | Emission inference time, each alignment time, ASR time, process memory and known tensor/trellis allocations. Reuse emissions for a fair B/C comparison. |

### Resource gate and concrete download candidates

Local recheck: repository has no CTC checkpoint or manual annotation artifact; the inspected Hugging Face hub contains only faster-whisper Base/Small. The default Torch checkpoint directory is absent. Active Python 3.14 has no torch, torchaudio, transformers or NumPy. Installed JavaScript Transformers.js/ORT and cached Whisper/Silero do not supply CTC acoustic emissions. No assets were downloaded or dependencies installed.

| Candidate, not downloaded | License / size / language | Expected benefit and cost |
| --- | --- | --- |
| [`facebook/wav2vec2-base-960h`](https://huggingface.co/facebook/wav2vec2-base-960h/blob/main/README.md), same family used by Amann | Apache-2.0; one [safetensors file, 378 MB](https://huggingface.co/facebook/wav2vec2-base-960h/blob/main/model.safetensors), SHA-256 `8aa76ab2243c81747a1f832954586bc566090c83a0ac167df6f31f0fa917d74a`; English, 16 kHz, 32 character/special labels | Smallest scoped candidate for B/C **English word alignment**, not phones or Hindi/Hinglish. CPU inference is possible; roughly 378 MB of float weights plus activations/runtime/trellis. A CPU PyTorch/Transformers environment and token/config assets are additional downloads whose exact footprint is not yet resolved. |
| [`facebook/wav2vec2-lv-60-espeak-cv-ft`](https://huggingface.co/facebook/wav2vec2-lv-60-espeak-cv-ft/raw/main/README.md), phone-capable alternative for later selection | Apache-2.0; [PyTorch weights 1.26 GB](https://huggingface.co/facebook/wav2vec2-lv-60-espeak-cv-ft/tree/main); 16 kHz; multilingual phonetic labels. Tokenizer defaults to `en-us`/eSpeak. Model card does not establish Hindi/Hinglish acceptance. | Phones need pronunciation/word grouping and verification. At least about 1.26 GB float weights plus substantial runtime/activation storage; CPU runtime and possibly phonemizer dependencies needed. No peak-memory or speed measurement exists on this 8 GB laptop; 4 GB VRAM fit is not assumed. Not approved as a second concurrent engine. |

These are **alternatives for an approval decision**, not authorization to download both. The smaller checkpoint cannot satisfy the full phoneme/within-word acceptance requirement. The larger one is not a drop-in reproduction of Amann's character/separator setup. No claim is made that either resolves partial words without additional evidence. For the smaller model, configured convolution strides multiply to 320 samples (20 ms at 16 kHz); that is representation spacing, not measured endpoint precision. A float32 trellis costs about `4*T*U` bytes for T emission frames and U transcript states, excluding backtrace, model and activations. Use original offsets and exact feature geometry, not duration stretching.

### Actual comparison status and stopping point

| Arm | Available evidence | Missing acceptance evidence |
| --- | --- | --- |
| A: Whisper | Historical cached short/60 s results: 0/1 and 1/15 supported pairs; no new ASR run after the acoustic gate failed | All human-reference left/right/both-word accuracy, phone/partial-word metrics and timing accuracy remain unmeasured |
| B: standard CTC | Source/method inspected | No cached CTC model/runtime; not run |
| C: modified CTC | Paper and actual trellis/backtrace inspected | Same resource gate; not run; no claimed recovery of omitted words |

One E01 implementation iteration has been used. This extension performed inspection/documentation only and used no further implementation iteration. The acoustic validation gate, missing alignment model/runtime, and absent manual reference annotations prevent the requested success demonstration. Per the developer's explicit download stop rule, stop before downloading. Required next decisions: provide/produce human-verified annotations for authorized recordings, and approve a specific model plus local runtime footprint if proceeding. Detector and tolerance settings stay frozen; no E02, training, paid calls, deployment or main merge.

## Approved local phoneme setup and review checkpoint

**Later authorization:** the developer approved the 1.26 GB phoneme checkpoint and required local dependencies, keeping acoustic validation before A/B/C inference, $0, experimental isolation and no deployment/main merge. The developer also agreed to perform a short human reference review. This supersedes the download-approval blocker above, but does not create reference annotations or validate a detector.

Prepared on the same experimental branch:

- [`download_phoneme.py`](../../experiments/e01/download_phoneme.py) downloads only the approved model's seven files. Revision `ae45363bf3413b374fecd9dc8bc1df0e24c3b7f4`; actual weights **1,263,535,127 bytes**, SHA-256 `3173bde9e9ce490fa0f989e413c42f25bc1820c020adc1e6b9b87025b3cfcc5e`. Download and checksum verification completed. The model card and per-file manifest are retained in ignored `data/e01/phoneme-model/`. No model has been loaded for audio inference.
- An isolated Python 3.14 environment is installed under ignored `data/e01/python/`. Direct requirements: CPU-only torch 2.15.0+cpu, Transformers 4.57.6, NumPy 2.5.5, psutil 7.2.2 and phonemizer 3.3.0. The initially selected NumPy 2.4.0 was flagged as yanked by PyPI and replaced before use. `pip check` passes. Torch/Transformers/model-class imports pass; CUDA is disabled in this environment.
- Native eSpeak NG 1.52.0 was downloaded from the [official release](https://github.com/espeak-ng/espeak-ng/releases/tag/1.52.0) and administratively extracted into ignored `data/e01/espeak/`, not installed system-wide. MSI SHA-256 `7f673c709ea5dd579d3b5ebb98688cc575328a6ab7438d2bc405b88cedaeafb9`. Phonemizer/eSpeak are external GPL-licensed runtime dependencies, not vendored source or production integration; original package notices remain installed. The approved model card declares Apache-2.0.
- Offline tokenizer smoke check passed: `test` maps to token IDs `[6,14,5,6]`. The model has **392 labels, no `|`/space token, and `word_delimiter_token=None`**. A later B/C comparison needs explicit transcript-occurrence/word-boundary states; it cannot assume a learned separator emission or claim an exact character-model reproduction. No G2P output is acoustic evidence.
- [`review-server.mjs`](../../experiments/e01/review-server.mjs) and [`review.html`](../../experiments/e01/review.html) provide a localhost-only original-PCM waveform/audio review at `http://127.0.0.1:4175/`. The user can audition either boundary, zoom, correct times, enter uncertainty and independently enter neighboring words. Submission requires a reviewed checkbox, explicit verdict and same-origin session token. Only user-submitted reviews are saved to ignored `data/e01/human-reference.json`. The assistant has not submitted a review.

Review scope is one central gap of the existing generated English recording, with initial markers at source samples **42092–85873**, taken from the exact-zero audit. They are proposals, not gold. Provenance explicitly records that review is not blind; this is not natural-speaker, phone-boundary, repetition or partial-word validation. Existing frozen detector outputs remain unchanged.

Reproduction after installed dependencies:

```powershell
node experiments/e01/review-server.mjs
# Open http://127.0.0.1:4175/ and have the human reviewer save the reference.
data/e01/python/Scripts/python.exe -m pip check
# Download is already complete; this command verifies/reuses existing files:
data/e01/python/Scripts/python.exe experiments/e01/download_phoneme.py
```

The isolated CPU environment is created with `python -m venv data/e01/python`. Install the pinned torch wheel from `https://download.pytorch.org/whl/cpu` first, then [`requirements-cpu.txt`](../../experiments/e01/requirements-cpu.txt). Complete installed versions are in ignored `data/e01/environment-freeze.txt`. For tokenizer use, point `PHONEMIZER_ESPEAK_LIBRARY` to the extracted `libespeak-ng.dll`, `ESPEAK_DATA_PATH` to its `espeak-ng-data` folder, and set `HF_HUB_OFFLINE=1`, `TRANSFORMERS_OFFLINE=1`. No second model or GPU runtime was installed.

Checks performed: review server and inline JavaScript syntax checks; actual browser page load and start-boundary zoom; original sample indices visible; no review submitted; package consistency and offline tokenizer smoke test; exact model checksum. A sandbox server was unreachable from the host browser, so the local-only server was restarted outside the sandbox and verified reachable. Production code and defaults remain untouched.

**Resource checkpoint:** available physical memory ranged from 424 to 837 MiB on a 7,365 MiB usable system during setup. Inference was deliberately not started under that constraint. This is not evidence of a model failure or measured inference footprint. Recheck available memory after unused applications are closed; do not kill user applications or silently switch to cloud compute. Human review is still required before acoustic validation and the A/B/C comparison. This setup consumes no model-comparison iteration; E01's one completed detector iteration remains recorded, with at most one controlled refinement remaining.

## Earlier E02 recommendation (superseded in scope by the E01 extension)

Revise toward **auxiliary boundary evidence**, not a new production detector. First obtain manually checked speech/noise/unvoiced boundary annotations on authorized recordings and define how uncertainty should be combined with Silero. A later controlled noise-floor/spectral-gating study would need its own approved scope and dependency review. Do not infer word associations from E01 or widen fusion tolerances. No E02 code, model download, training, merge, or deployment was performed.
