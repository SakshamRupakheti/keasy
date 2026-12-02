# Keasy Temporal Fusion Engine (KTFE)

> Proposed research component — not implemented or validated by this documentation change.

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
