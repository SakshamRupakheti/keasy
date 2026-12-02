# Experimental protocol

**Status:** planned, not executed in this documentation change.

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
