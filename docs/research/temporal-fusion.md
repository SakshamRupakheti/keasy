# Keasy Temporal Fusion Engine (KTFE)

> Original proposal retained below. A bounded sample-indexed prototype was implemented on the experimental branch on 2026-12-02; see the implementation record at the end.

## Goal

Associate a detected acoustic gap with the correct spoken context, including inter-word and potentially within-word gaps. Example: Ram [pause: 600 ms] is a good boy. The example is synthetic.

The current README already documents ordered provider-word timestamps, partial-timing validation and approximate pause links. This proposal investigates improvements rather than assuming there is no existing association logic.

## Architecture

```mermaid
flowchart TD
    A[Microphone or uploaded audio] --> B[Original PCM and sample-index timeline]
    B --> C[Acoustic features and VAD]
    B --> D[ASR and word or phoneme alignment]
    B --> E[Offset and discontinuity tracking]
    C --> F[Temporal fusion and local refinement]
    D --> F
    E --> F
    F --> G[Pause-annotated transcript]
    F --> H[Uncertainty and diagnostic evidence]
```

For sample index n and sample rate f, time in milliseconds = 1000 n / f. For a half-open interval [start, end), duration = 1000 (end - start) / f. At 16 kHz, 9,600 samples span 600 ms. Sample resolution is not model boundary accuracy; current Silero frames are documented as 32 ms.

### Timeline contract

Use one captured recording as source of truth. Retain original sampling rate, sample offsets, chunk IDs, resampling mapping, discontinuities and any preprocessing edits. Never use network response time as speech occurrence time. Use timestamps relative to original audio, not a silence-stripped copy unless mapped back.

### Acoustic branch

Retain existing VAD and benchmark acoustic features: short-time energy, spectral flux, frequency bands, periodicity, mel representations and speech probability. Do not equate quietness with silence or assume every gap is a block. Account for breaths, background noise and unvoiced phonemes. Save evidence and boundaries.

### Linguistic branch

Compare existing provider timestamps, forced alignment and a hybrid refinement method. Preserve disfluencies when supported. Use local audio windows for difficult boundaries and test phoneme alignment for within-word events. Do not invent words omitted by ASR.

### Fusion

Find the nearest reliable adjacent words around a gap; preserve overlap, disagreement, missing word timings and uncertainty. Reprocess a local window if useful. Distinguish inter-word, possible within-word and unresolved events. A confirmed following word requires subsequent audio and recognition; live detections may be provisional.

Illustrative schema:

```json
{
  "startMs": 460,
  "endMs": 1060,
  "durationMs": 600,
  "previousWord": "Ram",
  "nextWord": "is",
  "location": "inter_word",
  "confidence": null,
  "status": "illustrative_example"
}
```

## Codex implementation brief

Act as audio software architect and experimental ML engineer. Audit existing files, run baseline tests, trace audio timing and document failure modes. Preserve working functionality. Research Web Audio/AudioWorklet, PCM, resampling, streaming ASR, Whisper/WhisperX, Silero, CTC and phoneme alignment; use available research tools where helpful. Build an isolated minimal prototype and a development-only lab showing waveform, timeline, VAD probability, word boundaries, playback highlighting, uncertainties, manual annotations and JSON/CSV export. Benchmark against existing matching and forced alignment using the same recordings. Iterate on measured failures, not intuition alone. See [evaluation protocol](experiments.md).

Prefer free/local tools, respect provider budget and privacy, avoid production deployments, and do not train a foundation model. Consider fine-tuning only once data and baseline errors justify it. Document code changes, research sources, decisions, execution instructions and test results. Do not claim clinical efficacy, exact timing or novel invention before evidence supports those claims.

## Open decisions

- Which timestamp and alignment backend provides the best accuracy and latency under real conditions?
- How should acoustic and linguistic disagreement affect confidence?
- How much contextual audio is required for local refinement?
- How should mixed-language or omitted tokens be represented?
- When does confirmed alignment become available for conversational turn-taking?

## Implemented prototype — 2026-12-02

**Developer hypothesis:** synchronize time, acoustic evidence and transcription against one recording. **Codex implementation proposal:** preserve the existing Silero/Whisper flow and make its timing contract explicit, with conservative interval matching. This is engineering integration, not a claim of a novel model or verified general accuracy.

### Baseline findings

Baseline code: `f2063d9b2f6c32ba74a28c9948e3a3c5a49cc0fc`; documentation base: `56ef7aa90d0b2b03f3070c11604e609d10df26a0` (PR #1). The code already used clip-relative seconds and never used response arrival time as word time. There is no evidence that asynchronous requests caused the reported problem. The old failing user recording is unavailable, so its specific error is not reproduced.

Reproduced mechanisms in `public/metrics.js`:

- Recovery required a positive provider word gap. Touching word timestamps could therefore hide a real acoustic gap even with a unique adjacent pair.
- The main containment branch had no maximum boundary-distance check. Remote transcript words could bracket a pause and appear certain despite insufficient local evidence, including multiple gaps around untranscribed activity.
- Provider phrase entries were displayed as though they identified a single boundary word.
- Missing/zero-duration/overlapping timestamps still cannot identify an exact boundary. These are data limitations, not something a shared clock alone resolves.

### Timeline contract now implemented

`public/timeline.js` defines `{origin: decoded-recording, sampleRate, sampleCount}`. The untrimmed AudioBuffer decoded from the original take supplies the clock. Web Audio may resample on decode, so this rate is **not claimed to be the microphone's native hardware rate**. Duration is sampleCount / sampleRate.

For original sample rate F and source rate f:

- `time_ms = sample_index * 1000 / F`
- `pause_ms = (end_sample - start_sample) * 1000 / F`
- `original_sample = offset_sample + round(source_sample * F / f)`

Intervals are half-open. Round absolute positions once, never add rounded frame increments. `mapSample` supports known chunk offsets in original-sample units; arbitrary cuts, dropped frames, overlap deduplication and discontinuous streams are **not implemented**. Production capture still processes complete takes. AudioWorklet was reviewed but is unnecessary for this completed-take prototype.

Silero processes a continuous 16 kHz copy in 512-sample frames. Detected seconds map back to the original decoded clock; only the sub-sample tail introduced by rounded-up resampling is clipped. VAD provenance records rate, zero offset, frame size and mapping. Validated provider seconds independently map to sample indices; the server receives the same original encoded take. Codec/provider leading-padding differences are not calibrated. Network delays cannot alter these indices.

### Fusion and one controlled refinement

`public/fusion.js` selects only consecutive timed transcript entries, with both boundaries within the inherited 250 ms tolerance. It requires support on the appropriate sides, rejects competing word intervals and multiword phrases, and withholds reused or ambiguous pairs. Existing 80 ms overlap tolerance is retained. A gap is not identified from volume here: production evidence remains Silero speech boundaries, or the explicitly labeled existing fallback.

The single controlled refinement permits touching/slightly overlapping provider times when both words extend beyond opposite sides of the acoustic pause and the same 250 ms limits hold. Disabling `allowTouching` reproduces the strict result on that fixture. No word timestamp or acoustic boundary is moved; `wordBoundaryDeltaMs` records the disagreement. This is an approximate association, not recovered phoneme timing. Missing tokens are never skipped. No local energy-only boundary snapping was added.

```mermaid
flowchart LR
  A[Original encoded take] --> B[Decode untrimmed PCM]
  B --> T[Sample rate and count: authoritative clock]
  B --> C[Resample to 16 kHz and run cached Silero]
  A --> D[Existing transcription response]
  C --> E[Map pause boundaries to original samples]
  D --> F[Validate text and word times; map samples]
  T --> E
  T --> F
  E --> G[Unique adjacent pair with bounded disagreement]
  F --> G
  G --> H[Matched, approximate or unresolved]
  H --> I[Existing playback UI and version 7 session export]
```

`buildReport` exposes the timeline, sample-indexed words/pauses, status, reasons and boundary disagreement. The existing UI shows uncertain results and still replays the original recording. No new dashboard, dependency, model, training, API or production deployment was added. Tests and measurements are in [experiments](experiments.md).

### Deferred work

Forced alignment remains a possible future comparison, not a dependency or a completed result. Accurate handling of within-word interruptions, omitted speech, code-switching and codec offsets needs human-annotated natural recordings. No clinical inference, fine-tuning or conversational turn-taking was attempted.


## December 2, 2026 — local transcription adapter

The developer authorized removing the mandatory cloud dependency with one initial model download and one fallback, $0 spend, no training and no deployment. `public/transcription-worker.js` now uses Transformers.js 3.8.1 and a pinned multilingual `Xenova/whisper-base` q8 export. The initially requested onnx-community export lacked cross-attention outputs required by word timestamps; the single fallback was another export of Base, not another inference engine.

The original decoded mono recording still establishes KTFE's sample clock. The app resamples it once to 16 kHz and passes identical, untrimmed PCM to Silero and Whisper. Whisper runs in a dedicated worker. Model downloads use browser Cache Storage; runtime assets are served locally. Audio and text are neither cached nor sent to a cloud provider in local mode. Groq remains an explicit alternative with separate consent; local mode never invokes cloud coaching.

A 60-second repeated-phrase test exposed destructive text deduplication in the library's overlapping-window merger. The controlled refinement processes consecutive 30-second windows without overlap and concatenates recognized occurrences, adding `windowStartSample / 16000` to each finite local timestamp. Every sample, including pauses, remains in one window. Missing times remain unknown. A cut can bisect a word; no invented seam repair or passage-based completion is performed.

Word records continue through the unchanged normalization, validation and KTFE matcher. Silero thresholds and KTFE tolerances are unchanged. The short fixture demonstrates why recognition is not forced alignment: correctly recognized “After” starts too early in Whisper's estimate, so its pause association stays unresolved.

WebGPU was tested and produced corrupted text with q8 on this setup. Normal operation therefore uses single-thread WASM until this exact model/backend passes parity. The harness retains explicit WebGPU diagnostics; execution errors allow one WASM retry using the same cached weights. Successful sessions are disposed; parent workers terminate on completion, error, cancellation or the five-minute timeout. The recording is retained for retry. Version 8 session exports identify the model, revision, backend, input clock, windows and measured processing time. JS heap size is reported only if exposed; it is not total GPU/WASM memory.


## December 2, 2026 — acoustic precision investigation (proposed, not implemented)

The developer's hypothesis is that readable-sentence reconstruction may discard the repetitions, incomplete words and timing needed by keasy. This is plausible, but the current 1/15 result does not isolate decoder behavior from timestamp extraction, VAD or rejection rules. The [independent audit](experiments.md#december-2-2026--independent-acoustic-and-timestamp-audit) narrows these causes without changing the application.

### Measurements versus estimates

| Operation in the current path | What it establishes |
| --- | --- |
| Decoded PCM sample values/count; sample index divided by sample rate | Measured digital amplitude and time relative to the recording. Browser processing/codec/resampling mean this is not calibrated acoustic pressure or an absolute microphone clock. |
| Mono resampling, RMS and log-mel analysis | Deterministic signal transforms. Energy is measurable; a threshold declaring speech is an inference. |
| Silero probabilities and 0.5/0.35 hysteresis | Learned speech classification plus policy: 32 ms frames, 100 ms end confirmation backdated to its first quiet frame, 96 ms minimum speech, 300 ms gap cutoff. A VAD gap is not proven silence, a breath, or a speech block. |
| Whisper encoder and autoregressive decoder | Learned contextual representations and token predictions. The encoder grid is time-indexed, but its states incorporate context and are not labeled sounds. |
| Selected decoder attention heads, normalization, median filtering and DTW | Estimated token alignment, then token-to-word grouping; not a physical word-boundary measurement. |
| Window offsets, word validation and KTFE | Deterministic bookkeeping and acceptance rules over estimates. 250/80 ms tolerances are engineering choices; sample rounding cannot create acoustic certainty. WPM/WPS inherit transcript and span errors. |

### Four approaches

| Approach | Useful property | Constraint for keasy |
| --- | --- | --- |
| Current Whisper Base + attention DTW | Existing multilingual text and cached model; baseline costs already measured | Contextual decoding can normalize speech; attention/grouping can absorb pauses. |
| wav2vec 2.0 with greedy CTC, no external LM | Time-indexed label probabilities; removes autoregressive text generation and optional beam/LM rescoring | The encoder is still contextual and supervised label inventories matter. Character checkpoints do not output phonemes. CTC peaks are not full sound durations. |
| Phoneme recognition plus forced alignment | Separates acoustic label evidence from the supplied text; permits phone-boundary evaluation | Requires an appropriate pretrained phone inventory and pronunciation handling. Incorrect text can force incorrect paths; unmatched fragments must stay unresolved. |
| CrisperWhisper | Modifies the tokenizer, attention-based timing and verbatim training | Not a Base inference flag or a training-free tokenizer swap. Its pause-duration heuristic is not an independent acoustic measurement. |

The four primary sources and their specific contributions are in [literature](literature.md#four-source-acoustic-precision-review--december-2-2026). CTC collapse merges consecutive identical labels before removing blanks: `A, blank, A` represents two occurrences. A blank means no emitted label, **not silence**. Do not turn a blank run into a keasy pause or equate the emission spike with phone onset/offset.

### Reuse and the single alternative to evaluate

Keep the waveform, original sample clock, resampling, Silero and KTFE. Existing Whisper log-mel features, encoder outputs and exported cross-attention are reusable for diagnostics. First check frame units and token-to-word grouping; decoder conditioning on a fixed verified transcript could isolate timing from recognition in a later experiment. This remains model-based alignment. Encoder states alone cannot produce named phonemes without an appropriate trained output head or mapping. Do not train such a head in this project phase.

**Proposed alternative: existing Whisper text plus an independent, phone-capable CTC acoustic aligner**, with greedy phone decoding retained as a separate fidelity diagnostic. Align both a human-verified verbatim transcript and the unchanged Whisper hypothesis against the same emissions. The former measures alignment capability; the latter exposes recognition-induced alignment failures. Derive word boundaries only from supported constituent phones, retain omissions/partial words as unmatched, and use independent VAD gaps for pause candidates. This is a smaller boundary-focused change than replacing the full multilingual recognizer, but adds model/memory cost. The cheaper-decoder CTC-only word recognizer remains a conceptual comparator, not a second implementation proposal.

CrisperWhisper specifically separates spaces from word tokens, excludes punctuation from its DTW cost matrix, and fine-tunes for verbatim transcription. It also redistributes short estimated pauses with a 160 ms cap. Its improvements do not prove that applying those heuristics to unchanged Base would work. We should not import its learned tokenizer or alter measured gap durations without independent evaluation. [Paper](https://arxiv.org/abs/2408.16589).

**Decision:** retain the current implementation. First obtain boundary labels and resolve the suspected short-window frame-unit issue; then, only after developer approval, evaluate one suitable pretrained CTC aligner. No alternative has been installed, downloaded, trained or implemented.


## December 3, 2026 — extraction decision and resource gate

**Status: inspected and specified; no alternative implemented.** See the [pinned source analysis](literature.md#three-repository-source-extraction--december-3-2026). The smallest promising component is independent CTC emissions plus transcript-constrained monotonic alignment, retaining Whisper Base for recognition and Silero for independent pause detection. Neither existing Whisper weights nor Silero's speech probabilities supply the needed character emission head.

For the one proposed isolated experiment, accept the frozen recognized transcript, never the displayed reading passage. Keep occurrence IDs for repetitions. Represent unsupported, omitted or disputed boundaries as unknown; do not silently delete unsupported characters, interpolate times, invent proportional durations, or label blank spans as silence. Keep original PCM and sample offsets, and pass separately labeled acoustic boundaries to unchanged KTFE. Preserve the existing 80/250 ms rules. Retain raw character emissions/path evidence to inspect blank absorption rather than assuming a Viterbi span is a phone extent.

ATAS can inform an independent pause audit, but implementing it now would consume the one experiment without supplying independent word timing. Its source also needs scale/units controls. We therefore stop at the requested resource gate instead of substituting a different benchmark for the central alignment test.

After approval: evaluate the short existing fixture first, using manually checked word/gap boundary ranges frozen before comparison. Compare unchanged Whisper timing with independent alignment on the same recognized words; use a separately verified transcript only as a labeled diagnostic control. Reuse the 60 s copy stress case after the short case, without counting copies as independent speakers. Measure matched-occurrence onset/offset error, reference coverage, correct links, false links, unresolved links, wall time and process peak memory. Do not claim phoneme accuracy from this character checkpoint. Human-checked labels are still needed; source zeros alone are not phoneme labels.

No package, model, production code, UI, fusion threshold or deployment changed. The approval candidate and resource uncertainty are recorded in literature; no CPU/GPU fit guarantee is implied by model file size.

## English clarity V1

This separate, opt-in experiment preserves the E01 and KTFE rules. It does not supply phoneme alignment to the pause matcher. The observed phones, reported differences and listening tests have different sources of evidence.

```text
original blob + decoded sample rate and count (browser)
    ├─ original waveform and bounded replay
    └─ untrimmed float32 mono, 16 kHz, origin 0
        ├─ Silero → original-time speech islands → existing KTFE / pause report
        ├─ local Whisper → transcript hypothesis ───────────┐
        │  or passage / speaker-supplied target ───────────┤
        └─ loopback POST → one CPU process                 │
            ├─ Wav2Vec2 → greedy phones → CMUdict lattice  │
            └─ signal features → quality review            │
                            ↓                              ↓
                   variant-aware edit alignment ← English pronunciations
                            ↓
                 evidence gates → replay / practice / optional history
```

**Boundaries.** Only the PCM and decoded timeline reach the phone recognizer. Neither text nor Silero cuts or prompts it. The model normalizes once per recording. Six-second cores have up to one second of left/right context. Each output has a 320-sample stride and a 400-sample convolutional receptive field. Keep core frames once, concatenate before decoding and project absolute indices back onto the original sample grid. The first and last fields of a collapsed run delimit emission evidence. They do not delimit the physical gesture. Transformer context extends beyond that field. Blank tokens are removed after collapsing consecutive equal IDs. They carry no pause label.

**Signal evidence.** [features.py](../../clarity/features.py) uses 640-sample windows and 160-sample hops. Mean-centered RMS and sign flips, power-weighted spectral centroid and standard deviation, 40 natural-log triangular Mel bands and 13 orthonormal cosine coefficients are stored with frame centers. The 1024-point FFT uses a Hann taper. A cumulative mean normalized difference finds candidate periods in a restricted pitch search (~50–500 Hz). A Beta(2,18) threshold prior gives a descriptive voicing probability proxy. F0 takes the first majority-supported trough. LPC on differentiated, Hamming-windowed voiced frames returns up to three low-frequency pole-angle estimates. These can include spurious resonances. No articulator tracking is implied.

The VAD island bounds the midpoint support window used for duration. Other duration fields are experimental proxies. Frication counts unvoiced frames above that window’s median centroid. Positive voice onset lag uses the strongest local RMS rise from an unvoiced frame to subsequent periodicity. Absence of evidence yields null. Neither constitutes validated release, friction or phoneme boundaries. The feature index links each event to the frame arrays in the session export.

**Dictionary.** The US English adapter collapses lexical stress but distinguishes weak AH0/ER0/IY0. It also indexes alternate tokenizations for compound phone labels such as /ɔːɹ/. This expands only the dictionary. Raw IPA stays unchanged. No external text model participates in reconstruction. A backward dynamic program minimizes unmatched tokens, then word count, returning all tied paths as arcs with exclusive stop indices. Exact homophones remain tied. Unknown arcs are explicit. Separately, spans from reference alignment get all nearest names within one edit, otherwise unknown. Those span boundaries depend on the target. Never present those as independent segmentation. Acronyms, names and short vowel sequences can produce unlikely dictionary words. No semantic reranking occurs.

**Comparison.** Greedy output is B(argmax Pₜ) over softmax probabilities. The additional width-four prefix beam sums blank and nonblank path masses in log space, pruning to five strongest classes plus blank and active endings per frame. Δ is top minus second log score, null when no runner-up exists. This diagnostic cannot replace greedy observations. Selected phone posteriors and competitors are run means. The model confidence field stays null pending calibration.

For observed phones a and target b, E(i,0)=i and E(0,j)=j. Take the minimum of E(i-1,j)+1, E(i,j-1)+1 and E(i-1,j-1)+[aᵢ≠bⱼ]. Each reference word forks across lexicon variants and rejoins at the lowest cumulative cost for every possible endpoint. Backtracking assigns spans without using Whisper times. Equivalent paths can disagree on attribution. Within each span minimize normalized distance across variants. Preserve raw edits even on withheld spans. A deleted phone has neighboring evidence times only. Empty inputs and out-of-dictionary targets abstain from sentence comparison to avoid shifting all later words.

For each word Nⱼ=max(observed count, expected count,1), Aⱼ=100(1−distance/Nⱼ). Sentence agreement is Σ NⱼAⱼ / Σ Nⱼ over supported words. Coverage uses supported weight / all aligned weight. Raw transcript-relative PER=(substitutions+deletions+insertions)/expected count includes extra and missing phones, even when withheld from feedback. Null means no usable denominator. This is a reference discrepancy measure. Listener intelligibility requires separate listeners.

**Abstention.** Whole-take scoring requires confirmation and independent speech evidence. User-reported interference or background median RMS at least as high as speech suppresses it. Per-word exclusions include unsupported timing, a non-majority winning label compared with all alternatives, special symbols, full-scale samples, competing periodicities, boundary disagreement between best variants, insertions or deletions. Additional/missing material remains visible and does not automatically lower a practice score. Coverage can therefore be highly selective. The rule is a conservative decision policy, not a scientifically calibrated threshold. Speaker identity, overlap and stuttering cannot be reliably determined. Competing non-harmonic periods are only a review flag and can occur in one speaker. The user can explicitly request abstention. English cues describe a practice target, never observed anatomy. No clinical interpretation.

**Local lifecycle.** JSON metadata, newline, then little-endian PCM travel only to the same-origin loopback server. It checks host, origin, MIME, input size and timing, runs at most one job, terminates on disconnect or six-minute timeout, returns no-store JSON and drops the process. No public API or deployment changes. The browser retains the take until cleared. Optional history stores up to 100 timestamped score/coverage pairs with a SHA-256 target fingerprint in localStorage. The fingerprint is guessable. Session notes include derived speech features and target text. Treat exports as sensitive.

## Vowel clarity V1

The local Python worker extends English Clarity V1. Silero boundaries, the CTC decoder, the reference alignment, consonant measurements and raw agreement scores are unchanged. The browser sends mono 16 kHz float PCM to loopback and retains original-rate samples for playback. Neither practice text nor Whisper output enters vowel extraction.

### Acoustic branch

`clarity/vowel_acoustics.py` takes the original uncut resample, the ordered phone emissions, quality flags and source clock. It selects vowel-initial IPA tokens, retaining composite emissions. These are acoustic hypotheses. Each search region is bounded by neighboring emission midpoints and one speech island. We choose the contiguous voiced run that intersects the emission nearest its center, clip to that region and round both endpoints to original sample indices. Unvoiced or unsupported events stay untimed. Replay uses the original player with 180 ms of context on each side. Frame resolution, playback seek precision and actual boundary error differ.

The forward model is S(f) = G(f)H(f)R(f), with glottal source, tract transfer and lip radiation. The uniform-tube approximation fₙ = (2n−1)c/(4L) uses c = 343 m/s and L = 0.17 m only as an illustration. The two forward functions are testable. They cannot infer the speaker's anatomy. Praat estimates pitch separately (75–500 Hz) and uses Burg LPC for the envelope, with 50 Hz pre-emphasis, five formants, 25 ms effective window, 5 ms step and 5/5.5 kHz ceilings. We prefer the more complete trajectory and break ties at 5 kHz. The inherited LPC display features are separate.

For d = t₁ − t₀, evaluate t₀ + τd at τ = 0.2, 0.5, 0.8. Store pitch, ordered F1–F3 triples, duration, sample offsets, and ΔF = F(0.8) − F(0.2). Nulls stay missing. Full-window support under 50 ms, missing values, pitch ratio ≥1.9, adjacent formant jump ≥1 octave, or a ceiling discrepancy exceeding 25% of the lower estimate mark tracks for review. These engineering checks need validation. Short segments may include neighboring sounds. F0 describes voicing. Neither F0 nor duration grades the vowel.

### Reference and decision

The existing dictionary edit graph uses the minimum cost among insertion, deletion and diagonal match/substitution. It retains pronunciation alternatives, occurrence order and uncertain words. `clarity/vowels.py` joins this trace to the independent observations by phone index. No time is assigned to a deleted vowel. Insertions, retries and missing emissions remain uncertain. The variant table covers single-nucleus pack words with US/British alternatives, length variants and conservative allowances for mergers such as cot/caught. It is incomplete. A raw CMUdict edit or percentage can reflect accent. This is why vowel-specific exercise cues bypass the earlier unconditional reference hints.

`clarity/vowel_model.py` computes z = (F − μ)/σ per formant using sample statistics of separate calibration midpoints from one speaker. Three normalized triples, their three endpoint differences and log duration give 13 features. Classification uses the 12 formant coordinates. For each class v, solve D² = (z − μᵥ)ᵀ(Σᵥ + λI)⁻¹(z − μᵥ). Equal-prior distance scores −D²/2 enter softmax after division by temperature T selected by minimum log loss on separate speakers. Profile, fit, calibration and test tokens must be individual observations. Aggregate tables are never inputs.

Target mass sums probabilities over accepted forms. A future validated policy must supply reviewed words, minimum support and margin. The top formant class and CTC observation must agree. A confirmed, reliable target and good track are required. Repeated supported substitutions are counted within a take. Events link word, occurrence, edit, variants, decision and any suggestion to observations with IPA, alternatives, raw support, segment, quality and optional calibrated probabilities. Coverage is assessed/aligned target nuclei. Unaligned targets are excluded explicitly. The mismatch rate uses assessed nuclei only. A zero denominator gives null.

**Live V1 has no fitted model, speaker calibration or validated policy.** It exposes evidence and abstains. The isolated H95 diagnostic never sets a live threshold. No clinical conclusions, stuttering penalties or claims of fixed lip or tongue positions.

### Future video

Observations carry null video. The optional adapter accepts externally synchronized landmark coordinates, time mapped to the sample clock, an eye-distance scale, and a supplied rounding proxy. It computes normalized corner width W, opening H, W/max(H, ε), inner-lip polygon area divided by scale squared and a normalized chin-distance proxy. Compare frames over time to derive movement. No landmark model, camera access, inferred rounding or video storage is enabled.
