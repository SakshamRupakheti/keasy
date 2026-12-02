# Keasy Research Lab

**Research direction:** disfluency-aware, real-time speaking practice.  
**Current milestone:** associate acoustic pauses with the exact surrounding spoken words.  
**Status:** experimental design; not a validated clinical tool.

| Explore | Purpose |
| --- | --- |
| [Research history](history.md) | Project discussions, origin of the hypothesis and decisions |
| [Temporal fusion design](temporal-fusion.md) | Architecture, math, uncertainty and implementation brief |
| [Experimental protocol](experiments.md) | Baselines, fixtures, metrics and evaluation |
| [Literature map](literature.md) | Reading list and scope of prior art |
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
