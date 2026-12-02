# Research history and communication

Curated on 2026-12-02 from available project conversation. This is not a complete verbatim export. Developer quotations below are from supplied messages; assistant entries are summaries.

## November 15, 2026

**Developer:**

> So can you detect anything, like by calling any other model context protocol or anything to detect pause without volume? Like when you listen something, you write the exact words using AI. What if we create a model, not an actual new model, but, like, using and fine-tuning the model we are using to build that will know what is pause.

**Assistant:** Proposed Silero speech detection, Whisper transcription, forced alignment and human-checked labels. MCP connects services but does not inherently improve detection. Fine-tuning should follow measured baseline errors.

**Developer:**

> Okay, so can you drop some research paper that studies about how AI gives the, like, the voice to transcript, and also some research paper about how does microphone works, like the transcription, what is passed to the thing, and yeah, everything. I want research paper.

**Assistant:** Suggested eight works covering microphones, digitization, Whisper, wav2vec 2.0, CTC, MarbleNet, WhisperX and SEP-28k. See [literature map](literature.md). The original formula discussion was truncated in the supplied history; do not reconstruct missing dialogue.

## Earlier project context

The project concerns multilingual, disfluency-aware speaking practice. Earlier assistant discussion identified three review documents (Keasy_Annotated_Literature_Dossier.docx, Keasy_Narrative_Literature_Review.docx, Keasy_Narrative_Review_Paper.docx); their full contents are not imported or independently verified here. The existing root README records implementation details, 52 Node tests and six Python tests, with explicit limits on real-speaker verification.

## December 2, 2026 — temporal fusion hypothesis

**Developer:**

> so we weren't able to detect the words in between, where we took pause: like we took pause betwe ram and is, keasy detech pause but can't detect words; so we will use simple engineering: time, audio vibration, transcription, we start all of them together; we look out time of pause and words spoken during that exact time (may be precise as milliseconds);

> so dont be AI which look on data of 99% and says this is impossible but be the one which look out of the box imagine and we will ask codex to work and research on it; let's do it

**Assistant:** Proposed a master sample-indexed timeline, synchronized acoustic and linguistic branches, local refinement, comparison against forced alignment and a development laboratory. Suggested provisional name Keasy Temporal Fusion Engine (KTFE). The underlying three-stream concept is the developer's. The 600 ms example is illustrative, not a measurement. See [design](temporal-fusion.md) and [experiments](experiments.md).

**Developer:**

> also, document all the things we have also our communication and store that on github;github shpuld look awesome

**Decision:** Maintain a navigable research archive with clearly attributed dialogue, decisions, references, test evidence and limitations. Keep private recordings and unrelated personal conversations out of Git.

## Future entry template

- Date / participants / source:
- Problem and evidence:
- Developer idea:
- Assistant or Codex proposal:
- Decision and alternatives:
- Implementation reference:
- Test results and limitations:
- Next experiment:
