# Keasy Research Lab

**Vowel clarity V1** · [Specification and data](vowels/) · [Acoustic design](temporal-fusion.md#vowel-clarity-v1) · [Held-out and live pipeline results](experiments.md#vowel-clarity-v1) · [Provenance](literature.md#vowel-clarity-v1)

**Research direction:** disfluency-aware, real-time speaking practice.  
**Current milestone:** associate acoustic pauses with the exact surrounding spoken words.  
**Status:** E01's approved phoneme model/runtime are prepared; human acoustic review is pending and A/B/C has not run (2026-12-11). Extended E01 is not successful. Not a validated clinical tool.

| Explore | Purpose |
| --- | --- |
| [Clarity Engine V1 test record (PDF)](Keasy_Clarity_Engine_V1_Test_Record.pdf) | Engineering design, measured phone agreement, scoring coverage and original prompt |
| [Articulation map and test record (PDF)](Keasy_Articulation_Map_Test_Record.pdf) | Hindi and Nepali reference map with the separate English test results |
| [Clarity V1 test figure](clarity-v1-results.svg) · [Engineering prompt](clarity-v1-prompt.txt) | [Test inputs, limitations and reproduction steps](experiments.md#clarity-v1-acceptance) |
| [Research history](history.md) | Project discussions, origin of the hypothesis and decisions |
| [Temporal fusion design](temporal-fusion.md) | Architecture, math, uncertainty and implementation brief |
| [Experimental protocol](experiments.md) | Baselines, fixtures, metrics and evaluation |
| [Literature map](literature.md) | Reading list and scope of prior art |
| [E01: acoustic pause detection](e01-acoustic-pauses.md) | Completed ATAS-inspired versus cached Silero comparison; reproducible results and limitations |
| [Existing implementation](../../README.md) | Current architecture, setup and recorded verification |

## Research questions

1. Can a common sample-indexed timeline improve the association of detected gaps with spoken words?
2. Does acoustic boundary refinement improve on provider timestamps and forced alignment?
3. Can this work on quiet speech, repetitions, within-word interruptions and mixed-language speech?
4. Can confirmed pause context subsequently improve conversational turn-taking without interrupting the speaker?

## Research integrity

Use four distinct labels: **hypothesis**, **proposed**, **implemented**, and **verified**. Never turn a synthetic test into a real-speaker accuracy claim. Maintain reproducible test artifacts, but do not commit private audio, transcripts, tokens or identifying participant data. Keasy is educational speaking support, not a diagnosis or treatment.

## Documentation workflow

Every material change should include the date, motivation, decision, alternatives, code or commit reference, test evidence and remaining uncertainty. Append project-relevant communication to the history as clearly attributed excerpts or summaries. Do not invent missing chat records. Keep raw transcripts and recordings out of Git unless explicitly authorized and appropriately protected.

## Current experiment

**Latest checkpoint:** the developer approved the 1.26 GB phoneme model and local dependencies. Download/checksum, CPU runtime and offline tokenizer checks passed. The [local human review page and memory constraint](e01-acoustic-pauses.md#approved-local-phoneme-setup-and-review-checkpoint) are documented. No acoustic acceptance or linguistic accuracy is claimed. The earlier blocked-state record below is historical.

**December 11, 2026:** [E01](e01-acoustic-pauses.md) remains on `experiment/e01-acoustic-pauses`. Its acoustic comparison is complete, but the developer now requires [bidirectional localization](e01-acoustic-pauses.md#mandatory-extension-bidirectional-localization-december-11-2026) within E01. That extension is blocked, not validated: no manual reference labels or cached CTC model/runtime are available. Amann's method and download candidates are documented. No new model, production change, deployment or E02 work occurred. Earlier milestones below are historical.

The `experiment/ktfe-timeline-2026-12-02` branch extends the documentation from [PR #1](https://github.com/SakshamRupakheti/keasy/pull/1). Read the [implemented contract](temporal-fusion.md#implemented-prototype--2026-12-02) and [results](experiments.md#december-2-2026--bounded-prototype-results). Original proposals and communication remain below their historical headings. No main merge or deployment is part of this milestone.


## Latest investigation: acoustic precision

The [independent timestamp/PCM audit](experiments.md#december-2-2026--independent-acoustic-and-timestamp-audit) separates application bookkeeping, library alignment, speech detection and recognition error. Read the [four-way architecture comparison](temporal-fusion.md#december-2-2026--acoustic-precision-investigation-proposed-not-implemented) and [four primary sources](literature.md#four-source-acoustic-precision-review--december-2-2026). The proposed boundary experiment is awaiting developer approval; the application is unchanged.


## Latest source extraction — December 3, 2026

[Three pinned upstream implementations](literature.md#three-repository-source-extraction--december-3-2026) were inspected in the requested order. [Baseline replay](experiments.md#december-3-2026--extraction-checkpoint-comparison-blocked) still gives 1/15 supported links. The [independent alignment experiment](temporal-fusion.md#december-3-2026--extraction-decision-and-resource-gate) is blocked pending approval of a new checkpoint/runtime and needs manually checked reference boundaries. No alternative was implemented or benchmarked; application behavior is unchanged.
