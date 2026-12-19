# Experimental protocol

## December 11, 2026: E01 completed

**Later directive:** only the acoustic comparison described below is complete. The [mandatory bidirectional-localization extension](e01-acoustic-pauses.md#mandatory-extension-bidirectional-localization-december-11-2026) is blocked before implementation. No human-reference accuracy or CTC comparison is available; pause detection alone is not success.

The bounded [acoustic pause experiment](e01-acoustic-pauses.md) compares actual cached Silero v6 with one ATAS-inspired RMS/ZCR implementation on twelve identical-input recordings/signals. [Frozen numeric results](e01-results.json) separate synthetic signal-absence metrics from unannotated speech agreement. No new model or dependency, production change, or deployment. All 77 tests and the build passed. Recommendation: revise the auxiliary approach; E02 has not begun. Historical protocols and results follow.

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


## December 2, 2026 — local Whisper acceptance and limits

**Status: first local transcription and one supported approximate pause association demonstrated. This is not a precision acceptance pass.** No new model trials after this result. No paid API calls, training, production deploy, or audio/model commits.

### Actual browser runs

Existing authorized `english.wav` (hash recorded above), decoded at 48 kHz, was resampled once to 16 kHz. The long fixture places eight complete copies at 0, 7.5, …, 52.5 seconds in a 60-second buffer. Silence is retained. Its known source wording contains 104 words; repeated phrases are deliberately difficult for ASR. Both models see the same PCM. These are generated speech tests, not a natural-speaker benchmark.

| Test | Measured result |
| --- | --- |
| Initial `onnx-community/whisper-base` q8 | Failed: missing cross-attention outputs required for word timestamps. No guessed times returned. |
| Fallback `Xenova/whisper-base` q8, WebGPU | Failed parity: corrupted multilingual text, 273 timestamp entries, only 19 usable after normalization; 130.759 s inference. This path is disabled for normal use. |
| Same fallback, cached WASM, 6.463 s English | Exact known 13-word sentence; 13 usable times. Model load 3.898 s, inference 10.712 s, total adapter wall time 14.883 s. 138 WPM / 2.30 WPS using a 5.64 s recognized span. |
| Short take, pause association | Silero gap 1.952–3.936 s = 1.984 s. Whisper ends “test” at 1.92 s but starts “After” at 2.40 s. KTFE leaves the link unresolved rather than moving the word to 3.936 s. |
| 60 s, library overlap merger | Failed repetition preservation: 13 words across the entire minute; 12 usable times; 0/15 pause links. Inference 29.707 s. Original result retained locally as `data/local-asr/long-overlap-baseline.json`. |
| 60 s, explicit consecutive windows | Two 30 s windows, absolute offsets, 96 recognized words / 76 usable times; 20 zero-duration entries remain untimed. Load 3.857 s, inference 27.398 s, total 31.569 s. 99 WPM / 1.65 WPS from recognized text over 58.08 s. |
| Long-take pause association | 1/15 supported approximate links: “speaking” → “This”, gap 28.256–30.112 s = 1.856 s. This is the known boundary between source copies. Remaining 14 links unresolved. Silero gap estimates otherwise range 1.856–2.016 s. No manually annotated boundary-accuracy claim. |

**96 recognized words does not mean 96 correct words.** The minute-long result still substitutes repeated second sentences for several first sentences. The adapter no longer collapses all windows into one phrase, but Whisper itself still makes repetition errors inside windows. Its WPM/WPS are arithmetic descriptions of the recognized transcript, not independently verified speaking rates. Repeated-word/disfluency accuracy has **not** passed. The short take's successful transcript does not establish general word-alignment accuracy.

### Offline, resources and failure recovery

Both WASM runs used a fresh worker with `local_files_only:true` and `env.allowRemoteModels:false`, loading previously cached weights. They completed without remote model access; same-origin app/runtime/fixture assets remained available from localhost. This verifies cached model operation, not a service worker, offline installation or a fresh page load without the local server. Model files can be evicted by the browser.

The 60 s mono input is 3,840,000 bytes; worker transfer duplicates it while retaining the original for retry. JS heap telemetry was unavailable (`null`). During the first long WASM test, a Windows process snapshot showed the active in-app renderer around 1,566 MiB private / 784 MiB resident; that includes browser overhead and is neither model-only memory nor a measured peak. The failed WebGPU run had around 1,085 MiB renderer private and 1,475 MiB shared GPU-process private memory, not a VRAM measurement. No crash occurred. The final long test's main-thread 100 ms heartbeat fired 353 times across decoding, VAD and ASR; this shows continued event-loop activity, not a frame-rate guarantee.

Actual failures were surfaced and a later cached WASM run recovered. Deterministic worker tests cover missing-cache/load errors, retry recovery, one GPU execution fallback, timeout, cancellation, transfer copying, and termination. A separate clearly labeled mocked UI smoke test passed Start → Finish → automatic transcript, WPM/WPS and pause controls without cloud consent. This verifies the UI flow, not recognition accuracy. Browser UI inspection confirmed local mode is selected initially, cloud consent starts unchecked, switching back to local clears consent, and local controls work without cloud configuration. The default UI harness mocks local inference explicitly to avoid accidental model downloads on test tones; `?realvad=1` and `/__asr-check` run the real models.

### Checks, reproducibility and remaining work

`npm test`: **70/70 passed**. `npm run build`: passed. Existing KTFE and Silero tests remain intact. Session export version 8 records engine and window metadata. License notices are preserved and copied with browser runtime assets.

Use the README's harness instructions and the existing ignored fixtures. Exact local results are under `data/local-asr/`; no recordings, cached weights, or raw transcript files are added to Git. English is the only real-ASR language exercised. Hindi/Hinglish, word cuts at 30 s boundaries, natural speakers, reliable repetitions, broad device compatibility and calibrated word-boundary accuracy remain unverified. The initial model plus one fallback exhaust this experiment's model-download allowance. The next developer decision is whether to fund/authorize a separate forced-alignment evaluation against consented manually annotated speech; it is outside this completed bounded integration.


## December 2, 2026 — independent acoustic and timestamp audit

**Read-only evidence, not a new model benchmark.** Baseline is GitHub commit `489b1e56c52e8e03a9bd5f00339b64588a1fa281`, verified through GitHub MCP. No inference, downloads, training, dependencies, UI or production changes were made during this investigation.

| Independent check | Observed result |
| --- | --- |
| Replay saved short output through reconciliation, validation and KTFE | 13 input/output entries, all usable, zero valid times numerically changed; 0/1 links. |
| Replay saved 60 s output through the same path | 96 input/output entries, 76 usable; all 20 zero-duration intervals already existed in raw saved output. Zero usable times moved. Reproduced 1/15 links. All 15 gaps intersect at least one usable estimated word interval. |
| Existing accepted link | 28.256–30.112 s, speaking → This; word edges differ from the respective VAD edges by −176/−112 ms. This is acceptance under a tolerance rule, not an annotation-verified boundary. |
| Independent PCM check using Python `wave` and exact-zero sample runs | Source is mono PCM16 at 22,050 Hz, 142,520 samples. Internal digital silence is 1.908934–3.894467 s (1.985533 s). Saved Silero interval is 1.952–3.936 s (1.984 s): edges approximately +43.1/+41.5 ms, duration −1.53 ms relative to exact-zero support. |
| Word estimate versus that waveform | Saved “After” starts at 2.40 s, approximately 1.494 s inside exact digital silence. Its end is 4.18 s. The disagreement predates keasy's validation/fusion. This is a post-library word estimate, not proof that the linguistic decoder alone caused it. |
| Frame-phase check across identical source copies | Internal VAD gaps alternate between 1.984 and 2.016 s as copy positions shift relative to 32 ms frames. Quantization and classifier response both remain relevant. |

Exact zeros give a useful independent anchor in this synthetic file, not universal phoneme boundaries: real speech has coarticulation, noise, unvoiced consonants and stop closures. These tests do not validate VAD on the user's missing take or natural disfluencies. At 48 kHz, rounding an absolute position contributes at most about 0.0104 ms per edge, far below the observed second-scale disagreement.

### Suspected library frame-unit mismatch

Installed Transformers.js 3.8.1 `src/pipelines.js:1878` passes `floor(inputSamples / hop_length)` as `num_frames`. `src/models.js:3579` slices the cross-attention time axis directly to that value, while its DTW conversion uses 0.02 seconds per encoder position (`:3543`). With the standard 160-sample mel hop at 16 kHz, the 103,416-sample short take gives 646 mel frames but roughly 323–324 valid encoder positions. This potentially admits padded attention positions corresponding to almost twice the real duration. **Static suspicion, not a demonstrated causal fix:** runtime config/tensor dimensions and exact convolution rounding must be captured before patching. A direct halving of returned timestamps would be wrong. Both windows in the 60-second case are a full 30 seconds, so this short-window issue cannot explain its 1/15 result by itself. No dependency patch was applied.

Other reviewed processing: original PCM is resampled once, shared by both models, and not silence-trimmed. Consecutive windows add `startSample / 16000` exactly once. The adapter preserves missing times. Word validation permits/clips at most 50 ms beyond the final recording boundary and rejects substantial overlaps; no clipping changed usable times in these two replays. Token grouping and two-decimal rounding occur upstream in the library. The current export does not retain per-window tokens/attention arrays or validate each word against its own window bounds; those are diagnostic gaps. KTFE deliberately rejects ambiguous adjacency rather than increasing coverage by changing timestamps.

**Causal qualification of the earlier archive:** replacing overlap merging changed both window coverage and aggregation. Without per-window decoder outputs, the earlier claim that overlap merging alone caused the 13-word long result is too strong. It remains a plausible contributor; current within-window repetition errors and timestamp extraction require separate controls.

### Reproduce this audit

Local files remain ignored. SHA-256: `short-cached.json` = `497a42a32bdf8895f9e3770b8ed24163f08456d91b195ff8bf72f334d6ba5b3a`; `long-cached.json` = `c9d3a646243a8186aacd6ca763b2e2a33f5926251711825c1cd5f2af49abafde`. Audio hash is unchanged from the preceding record. Replay `reconcileWordChunks(rawWords, transcript)`, `inspectWordTimings(..., duration, 48000)` and `fusePauses(createTimeline(48000, round(duration*48000)), pauses, words)` on each saved JSON. Count raw zero-length intervals and compare valid pre/post-validation endpoints. For the waveform check, scan contiguous signed PCM16 samples equal to zero with Python `wave`/`array`; retain runs ≥0.3 s and divide their integer start/end samples by 22,050. This requires no model or cloud call.

Executed `node --test tests/local-transcription.test.mjs tests/temporal-fusion.test.mjs tests/speech.test.mjs tests/timing-recovery.test.mjs`: **36/36 passed**. These deterministic checks do not measure phonetic accuracy.

### Smallest proposed boundary experiment (approval required)

1. Start with the existing 6.46 s generated English and 11 s JFK clips, plus the already constructed 60 s repeated-copy stress case. Keep the latter out of independent-speaker counts. Have a human annotate word and phone boundaries in original sample coordinates from listening and spectrograms; record ambiguous boundaries as ranges, including closures separately from pauses. A second independent annotation on the boundary subset estimates label disagreement. These labels do not yet exist.
2. Before changing models, instrument the cached baseline to save window/sample offsets, actual mel/encoder lengths, token IDs, selected attention matrices and word grouping. Compare original versus correctly bounded attention cropping with the **same decoded token sequence**; do not modify output times by scaling or snap them to VAD. Check PCM/VAD error separately. This isolates software timing from recognition.
3. After explicit approval of one pretrained phone-capable CTC checkpoint's license, inventory and local resource fit, compare greedy phone recognition and forced alignment under two texts: verified verbatim reference (alignment-only control) and unchanged Whisper output (end-to-end result). No external LM, beam search, fine-tuning, or blank-to-silence conversion. A character-only checkpoint cannot satisfy the phoneme test; no such capability should be inferred from its name.
4. Freeze labels/rules before comparison. Report matched-occurrence word and phone onset/offset median, p90 and signed error; percentages within 20/50/100 ms; and coverage over **all** labeled boundaries, with unmatched/error tokens counted separately. Add phone/word error rates, repetition/fragment recall, false pause links and unresolved-link coverage. Evaluate VAD gap onset/offset/duration against independently labeled nonspeech, separately from alignment. Keep the current 250 ms association rule fixed. Compare runtime and approximate memory on the same device.

For actual repetition/fragment fidelity, the existing fixtures are insufficient: before claiming success, obtain one separately consented short natural-speech take containing repetitions, a false start/incomplete word, a filler, an unvoiced consonant and a stop closure. Until then those categories are **unmeasured**, not passed. Hindi/Hinglish need language-appropriate inventories and new labels. This small experiment is a mechanism check, not population-level validation. Reject an apparent timing improvement that merely deletes difficult events or lowers coverage. No implementation starts until developer approval.


## December 3, 2026 — extraction checkpoint, comparison blocked

Inspected speechCoach, ATAS and WhisperX source at the [recorded commits](literature.md#three-repository-source-extraction--december-3-2026). Replayed existing authorized saved results through current reconciliation, timing validation and KTFE. This is a fresh deterministic **baseline replay**, not new ASR inference or an adapted-aligner experiment.

| Metric | Existing Keasy | Independent CTC adaptation |
| --- | --- | --- |
| 6.463 s fixture | 13 recognized words, 13 valid times, 0/1 supported pause links | Not run |
| 60 s copy stress fixture | 96 recognized words, 76 valid times, 20 raw zero-duration entries; 1/15 supported links (6.67% coverage) | Not run |
| Correct associations / false associations | Unmeasured against manually checked reference boundaries; supported is not synonymous with correct | Not run |
| Word-boundary error | Unmeasured; no human boundary gold set exists | Not run |
| Inference latency | Historical saved measurements: 10.712 s short, 27.398 s long; not remeasured today | Not run |
| Memory | Historical renderer snapshot ~1,566 MiB private; includes browser overhead, not peak/model-only | Not run |

Replay commands use Node ESM imports of `reconcileWordChunks`, `inspectWordTimings`, `createTimeline` and `fusePauses`, with the two ignored `data/local-asr/*-cached.json` files, original 48 kHz decoded timeline, and saved pauses. Their hashes and the exact replay recipe remain in the preceding audit. No timestamps or tolerance constants were changed. The prior digital-zero audit remains signal-level evidence only.

**Resource check:** Python module discovery found no torch, torchaudio, transformers or numpy in the active Python 3.14 environment. The default Torch checkpoint directory is absent. The inspected Hugging Face cache contains faster-whisper Base/Small recognition assets, not the proposed CTC checkpoint. Browser Whisper/Silero assets remain available, but cannot substitute for CTC emissions. WhisperX's complete package also excludes Python 3.14.

**Stop reason:** the requested independent alignment test needs a new model and major dependencies. The developer explicitly requires approval before either. No download, installation, new experiment implementation or controlled iteration was performed. Human-checked word boundaries are a second evaluation prerequisite; no accuracy or speed improvement is claimed. No paid calls, model training, audio upload, agents or deployment occurred. Documentation is the only changed artifact.

## Clarity V1 acceptance

Start point `a167645`. Question: can the approved phone model supply independent, inspectable differences and word suggestions within this laptop's memory budget? One diagnostic implementation and one bounded refinement. Local only, no training, paid requests or new acoustic model.

### Evidence from local inference

**Measured phone agreement.** The saved FFmpeg runs at `8b58243` matched **68/69 (98.55%)** target phones in the public clip and **42/44 (95.45%)** in the synthetic clip. Each had substitutions only, so the raw match fraction equals 1 minus PER here. The targets came from the selected dictionary variants. No independent listeners annotated the actual sounds. These figures cannot establish real-world pronunciation accuracy.

![In the public clip 27 phones were scored, 41 more matched but were withheld and one differed. All 44 synthetic phones were withheld, including two differences.](clarity-v1-results.svg)

**Figure 1.** The app's 100% score uses the 27 included phones. Read it alongside 39.13% coverage. The public sample informed the refinement and the synthetic target was unconfirmed, so the two clips should be reported separately.

### Engineering prompt and test references

[Original developer prompt, all 13 sections](clarity-v1-prompt.txt) · [Audio test source](../../tests/clarity-audio.mjs)

The prompt specified the engineering work. The acoustic model received audio alone. The comparison stage used these texts, with capitalization and punctuation preserved from the test inputs.

- **Public clip, fixed script**
  “And so my fellow Americans ask not what your country can do for you ask what you can do for your country”
- **Generated clip, unconfirmed saved transcript**
  “This is a speaking practice test. After the pause I will keep speaking.”

The prompt's “ship” and “sip” example was illustrative. The measured differences were the first vowel in “Americans” (/ə/ → /ɐ/, 1.640 to 1.665 s), “a” (/eɪ/ → /ɐ/, 0.440 to 0.465 s) and the vowel in “pause” (/ɔː/ → /ɑː/, 4.440 to 4.465 s). Times mark model emissions. A phonetic variant can differ from a dictionary target without indicating a speaker error.

### Run details

Run [the audio check](../../tests/clarity-audio.mjs) from the repo root. It decodes authorized files with FFmpeg, uses the existing one-thread WASM Silero model, then posts the original untrimmed 16 kHz representation to a temporary loopback server. The model runs on CPU with two Torch threads. The public human speech recording uses the known sentence as the experimenter's target. No human phonetic labels were provided. The generated recording uses a previously saved Whisper transcript as an unconfirmed hypothesis. Neither is independently annotated ground truth.

| Input | Silero islands | Observed tokens | Matches / S / D / I | Raw PER | Scored weight | Agreement on covered phones | Inference / worker | Peak working set |
| --- | ---: | ---: | --- | ---: | ---: | ---: | --- | ---: |
| OpenAI Whisper JFK, 11 s | 5 | 69 | 68 / 1 / 0 / 0 | 1.45% | 27/69 (39.13%) | 100% | 62.90 / 66.62 s | 1,385,422,848 B |
| Generated English, 6.46 s | 2 | 44 | 42 / 2 / 0 / 0 | 4.55% | 0/44 | withheld | 33.57 / 36.28 s | 1,466,937,344 B |

Times include model loading and vary with paging. Worker excludes browser work, Silero, serialization and network loopback. On the human fixture nine words were scored. The one differing word was excluded. The 100% is conditional and can be misleading in isolation. The dictionary target is not an expert transcription. Approximate top-two beam log margins were 0.0298 and 0.5552 respectively. No probability calibration is implied.

Actual JSON excerpt for the start of “Americans” in the public sample, also linked to the raw phone and feature arrays:

```json
{"type":"substitution","expected":"ə","observed":"ɐ","phone_index":11,
 "start_time":1.64,"end_time":1.665,"frame_index":163,
 "posterior":0.7093162536621094,"expected_place":"vowel","observed_place":"vowel",
 "practice_words":["about","sofa","away"],"minimal_pairs":[]}
```

Possible reduction or model variation, no correction warranted. The first word had observed /æ n d/ and the exact candidate “and”. The first pass withheld the whole take for potential clipping and competing periods. It counted four substitutions and two deletions (6/71). Some disagreements were tokenization, e.g. /ɔːɹ/ versus /ɔː/ + /ɹ/. The refinement indexed compound dictionary forms and confined frame warnings to affected windows. This was done after looking at the sample. It cannot establish improved accuracy. A separate Chromium pass via Web Audio, with external requests blocked, reported 52.17% coverage and 100% on that subset. The decode paths disagree, so retain the PCM and audit resampling and saturation before comparing environments. The final interface regression used the saved FFmpeg report with live browser controls and Silero. Both viewport sizes (390 and 1280 px) passed overflow, and tests exercised replay, saving, invalidation and clearing.

### Reproduction and remaining validation

After the [local setup](../../README.md#local-english-sound-practice), use these PowerShell commands. The audio scripts expect user-provided, authorized local fixtures and do not fetch them.

```powershell
npm test
npm run build
data/e01/python/Scripts/python.exe -B -m unittest clarity.test_engine
# Set FFMPEG to an absolute executable if ffmpeg isn't on PATH.
$env:FFMPEG='C:\Program Files\Amuse\ffmpeg.exe'
node tests/clarity-audio.mjs
node tests/clarity-audio.mjs --generated
# Optional local Playwright and Chromium with npm run dev in another shell.
# Set PLAYWRIGHT_PATH to the installed package directory and CHROME to its browser if needed.
node tests/clarity-browser.mjs --replay
# Omit --replay to re-run the local phone model.
```

Required paths are `data/benchmarks/jfk.flac`, `data/transcription-smoke/english.wav` and `data/local-asr/short-cached.json`. Local reports go to `data/clarity/jfk.json` and `generated.json`. No recordings or derived sessions are tracked. The current test suite has 79 Node and 11 Python tests. The latter include 961 small sequence pairs compared against a recursive distance oracle, blank separation, tied acoustic boundaries, substitution, omitted/extra/repeated sounds, supported pronunciation variants, silence, noise, homophones, unknown targets, abstention, synthetic evaluator math and a tiny exact beam case. Artificial repetitions and dictionary variants do not establish performance on stuttering or accents.

Independent human measurements are **unavailable**. To evaluate a reviewed take run `python -m clarity.evaluate report.json gold.json`. The report may be a session export. Gold JSON needs matching `reference` text and `timeline`, plus `variants` (one accepted IPA array per word), `events` and `listener_words`. Each event uses zero-based `word`, `position` within the variant and `observed` IPA or null for deletion. Add optional `start_time`, `end_time` in seconds, `uncertain` or zero-based `insertion` ordinal before a target position. Include every target phone, marking uncertain ones explicitly. Each listener supplies a word array aligned by occurrence, null for misses. Annotate independently before matching indices. The tool measures exact mismatch identity precision and recall, boundary MAE on timed matched labels, uncalibrated posterior Brier score on paired observations and listener word identification. These are different denominators. Missing denominators return null.

Before wider use, collect consented speaker-disjoint minimal pairs and conversational speech, include accent variation, restarts, background sounds and overlapping speakers. Measure rejection and coverage by group. Validate voicing, burst, frication, noise and overlap heuristics, model calibration, phoneme boundaries, repeated-word attribution, correction quality and agreement with independent listeners. Repeated benchmark tuning is not a substitute for a held-out test. No live microphone, long-clip performance or Hindi/Nepali clarity claim.

## Vowel clarity V1

### End-to-end local checks

Local Silero → Wav2Vec2 CTC → Praat, followed by optional reference alignment. Timed means a supported voiced run. Every timed track in these runs returned all three pitch and formant samples. Clean means no local review flags. Neither count measures identification correctness.

| Input | CTC vowels | Timed | Clean | Aligned targets | Reference PER | Worker s | Peak MB |
|---|---:|---:|---:|---:|---:|---:|---:|
| JFK speech | 28 | 27 | 13 | 28 | 1/69 (1.45%) | 32.41 | 1557 |
| Windows TTS, unconfirmed transcript | 17 | 17 | 5 | 17 | 2/44 (4.55%) | 24.66 | 1685 |
| 24 pairs, eSpeak en-us | 45 | 45 | 22 | 48 | 46/140 (32.86%) | 34.45 | 1608 |
| 24 pairs, eSpeak en-gb | 48 | 48 | 24 | 48 | 43/140 (30.71%) | 30.72 | 1793 |
| JFK + nominal 10 dB SNR noise | 23 | 23 | 0 | 28 | 44/68 (64.71%) | 27.32 | 1796 |
| AMI meeting, 30 s | 79 | 42 | 4 | none | unavailable | 47.54 | 1634 |

PER = (substitutions + deletions + insertions) / phones in the chosen dictionary paths. Paths can change between runs with different audio. These are comparisons with intended words or a frozen transcript. No independent live phone labels or boundary errors are available. Both synthetic voices read each isolated pair in order. Neither establishes human accent performance. The noisy input adds deterministic uniform noise (seed 123) to the original waveform. The meeting has no target, no diarization and no speaker normalization. Its observed counts alone tell us little about precision. Live assessment coverage was 0/169 aligned target nuclei across the first five runs. Correction precision and recall in the application remain unknown.

### Independent H95 diagnostic

The offline experiment uses 1,116 individual adult WAVs from 93 speakers. It supplies the published nucleus intervals from timedata.dat to the same Praat extractor. This bypasses CTC and automatic segmentation. Labels require more than 10 of the 20 identification votes in iddata.dat. The three distinct, issue-free calibration recordings /i æ u/ are reserved per speaker, leaving a nine-class task. No published group means enter the model.

Speaker numbers modulo 5 select the test (0), temperature calibration (1) or fit (2–4) partition before quality exclusions. The usable fit set contained 174 recordings from 22 speakers and temperature calibration used 67 from eight others. Ridge λ = 0.1. T = 1.3335 from a 161-point logarithmic grid spanning 0.01 to 100. All 18 held-out speakers count toward 162 potential targets. Only eight had usable profiles. Of the 162 targets, 161 had majority labels. The test assumes known reference boundaries and excludes unusable tracks from identification accuracy.

| Diagnostic | Result |
|---|---:|
| Assessed / all targets | 64/162 (39.51%) |
| Correct / assessed with majority | 55/64 (85.94%) |
| Multiclass Brier score, summed across classes then averaged | 0.2410 |
| Top-label expected calibration error, 10 equal-width bins | 0.0861 |
| Majority differed from stimulus | 1/161 |
| Predicted class differed from stimulus, among labeled cases | 10 |
| Disagreement precision | 1/10 |
| Disagreement recall, abstentions counted as misses | 1/1 |

**Nine of ten disagreement flags were false positives.** The single positive gives no useful assurance about recall. The detector here simply checks whether the most likely class differs from the stimulus. Listener disagreement is a proxy and cannot establish a pronunciation problem. In particular, /i/ was a calibration anchor, so this result does not establish ship/sheep performance. The held-out diagnostic must remain separate from live feedback. No parameters were exported and no neural weights changed.

### Reproduce

Follow the [local setup](../../README.md#vowel-clarity-v1) and the Clarity V1 fixture instructions above. The new ignored output files use the suffix `-vowel.json`. The browser test reads the refreshed JFK report. The meeting test retains only console aggregates. Use the existing eSpeak NG installation or set ESPEAK to its executable.

```powershell
npm test
npm run build
data/e01/python/Scripts/python.exe -B -m unittest clarity.test_engine clarity.test_vowels
node tests/clarity-audio.mjs
node tests/clarity-audio.mjs --generated
node tests/clarity-audio.mjs en-us
node tests/clarity-audio.mjs en-gb
node tests/clarity-audio.mjs --noise
node tests/clarity-audio.mjs --meeting
data/e01/python/Scripts/python.exe -B -m clarity.benchmark_vowels
node tests/clarity-browser.mjs --replay
```

Use the [pinned sources and attribution](literature.md#vowel-clarity-v1). Put h95-alldata.zip under data/benchmarks/ with SHA-256 `2560548591e3a726c88549b6dc9d226995616c26874d601c69fee8b9eee9d730`. For the meeting, save bytes 0 through 1920043 inclusive of EN2002a.Mix-Headset.wav as data/benchmarks/ami-prefix.wav (SHA-256 `4c494e969078bcfe68a26b95f3f9569a706d21aff7daa330d4e78358307fa56a`). Decode 15–45 seconds. The original host returned HTTP 503 and the dataset viewer exceeded its scan limit, so we used the licensed mirror. No fixture downloads occur during tests.

A unit check caught an overbroad pin–pen allowance and restricted it to the mapped single-nucleus context. The first browser run timed out on a busy loopback port. A fresh temporary server passed the frozen-response replay at 390 and 1280 px including sound playback, saving, invalidation and clearing. This does not test microphone capture or human comprehension.
