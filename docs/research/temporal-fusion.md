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
