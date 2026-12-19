# Research history and communication

## December 11, 2026: phoneme model approved; human review prepared

**Developer authorization:** use the 1.26 GB phoneme model and required dependencies locally for free; validate acoustic boundaries first, then compare A/B/C on the experimental branch, without deployment or main merge. The developer answered yes to reviewing a short audio clip and proposed boundaries.

**Actual checkpoint:** pinned model downloaded and hash-verified, isolated CPU environment installed, offline tokenizer smoke test passed. A localhost-only waveform/audio reference review is ready; no user reference has yet been submitted. Available RAM was only 424–837 MiB during setup, so no large-model inference was attempted. The phone vocabulary has no word separator, which needs explicit handling in the forthcoming comparison. [Details](e01-acoustic-pauses.md#approved-local-phoneme-setup-and-review-checkpoint). No model result, reference label, or success claim was fabricated.

## December 11, 2026: mandatory bidirectional localization extension

**Developer instruction:** preceding and following word identities, interruptions inside words, repetitions and partial words are required. Compare Whisper, standard CTC and Amann-style modified CTC with a fixed acoustic detector and manually verified references. Validate acoustics first; stop before downloading any essential additional model. This extends E01 and retains the two-iteration/zero-dollar constraints.

**Codex findings:** the first acoustic comparison remains useful but does not establish real-speech accuracy. No manual speech-boundary labels or cached CTC model/runtime were found in the targeted local resources. Amann's source applies a separator-state blank-score floor in both trellis and traceback; it does not recover omitted word identity or establish silence. The existing matcher already refuses explicit untimed entries, but cannot detect omitted words and does not report independent side evidence. No code or matching tolerance was changed.

**Checkpoint:** [extended acceptance contract and resource gate](e01-acoustic-pauses.md#mandatory-extension-bidirectional-localization-december-11-2026) saved. Model sizes, licenses, language/phone limitations and computational requirements are disclosed before download. A/B/C accuracy is unmeasured. Extended E01 remains blocked, not successful; no second implementation iteration, E02, paid call, model installation, merge or deployment.

## December 11, 2026: developer authorizes E01 acoustic experiment

**Saksham Rupakheti's directive, summarized:** investigate ATAS-inspired mathematical evidence alongside Silero, use existing local assets, preserve original sample time and production defaults, compare identical inputs, distinguish agreement from accuracy, and stop after one bounded experiment. No model downloads, training, paid calls, deployment or E02 without approval.

**Codex implementation and findings:** one isolated RMS/ZCR diagnostic plus an actual cached Silero runner, twelve cases, and retained raw candidates. Clean/quiet speech each produced one gap with both methods; repeated speech produced five. Added noise retained one Silero gap but no experimental gap. Synthetic cases exposed a DC false candidate and short-event filtering sensitivity. No human speech reference annotations were available, so no speech accuracy claim is made. See [E01 methods and results](e01-acoustic-pauses.md).

**Decision:** revise as auxiliary evidence; do not replace the production detector. Existing defaults, Whisper and temporal fusion remain unchanged. Seven new tests and all existing checks passed (77 tests total, build passed). Work is isolated on `experiment/e01-acoustic-pauses`; no main merge or E02 implementation.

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

## December 2, 2026 — bounded KTFE implementation

**Source:** user-supplied “KEASY — Master Engineering & Research Directive,” read directly from the attachment in this Codex session. This entry summarizes that available instruction and work, not missing historical conversation.

**Developer directive (excerpt):**

> All three should reference the same original audio timeline.

**Developer constraints (summary):** $0 incremental spend; reuse existing tools/models; at most six primary sources, one approach and one controlled refinement; experimental branch only; preserve research documentation; no training or production deployment; stop after the first validated prototype and its record.

**Codex observation:** the earlier implementation already used clip-relative seconds. Missing context was not proven to be network delay. Synthetic reproduction exposed a positive-word-gap requirement and unbounded containment matching; the particular lost user take could not be recovered.

**Codex implementation:** integer-sample timeline, bounded consecutive-word association, explicit disagreement/uncertainty, and one optional touching-timestamp recovery rule. Original developer concept remains attributed to the developer. Implementation is described in [temporal fusion](temporal-fusion.md); actual measurements and their scope are in [experiments](experiments.md).

**Decision:** reuse PR #1's documentation by branching from its head. Keep both `main` and `docs/research-lab-2026-12-02` unchanged. Do not merge, deploy, call paid inference, fine-tune, or create an elaborate research UI. The existing development harness suffices.

**Outcome:** deterministic and browser checks completed; stop after documentation and commit on `experiment/ktfe-timeline-2026-12-02`. Remaining limitation: manually annotated real-speaker association accuracy is unknown. Recommended next experiment is one small consented, manually labeled multilingual set, not another model integration.


## December 2, 2026 — developer requests local, key-free recognition

**Source:** the developer's current “KEASY — Local Open-Source Transcription Engine” instruction, not reconstructed conversation.

**Developer request:** preserve Silero and KTFE, recognize actual words locally with estimated timestamps, use a worker and cached open-source weights, retain optional Groq, test real existing fixtures including a minute-long take, and commit on this experimental branch. Budget: $0, one initial model plus at most one fallback, no training, no deployment or research agents.

**Codex observations and decisions:** the requested model export failed word-timestamp extraction; a compatible Base export consumed the permitted fallback. WebGPU returned corrupted multilingual output on an English fixture, while cached WASM recovered its 13 words. Automatic GPU preference was consequently disabled for normal use. The library's overlap merger collapsed repeated text in a minute-long fixture; the adapter was refined to preserve consecutive source windows and explicit offsets. Neither observation licenses guessing uncertain pause links or modifying Silero/KTFE thresholds.

See the measured outcome and remaining limitations in [experiments](experiments.md). No fine-tuning, paid API inference, production deployment or Git history rewrite was performed.


## December 2, 2026 — developer hypothesis: acoustic precision over reconstruction

**Developer hypothesis, summarized from the current request:** Whisper may reconstruct readable language more aggressively than needed; keasy should prioritize spoken sounds, repetitions, fragments and their temporal boundaries. Investigate rather than assume Whisper is solely responsible. Compare CTC, phoneme alignment and CrisperWhisper; never label CTC blanks as silence.

**Constraints:** $0, four primary research sources, no downloads, training, implementation, UI changes, new dependencies or agents. Archive findings, then await approval.

**Codex findings:** saved-output replay reproduces 1/15 links without moving usable timestamps; twenty zero-duration intervals originate upstream of validation. An independent PCM exact-zero check separates approximately 42 ms VAD boundary shifts from a roughly 1.49 s early word onset. Installed library code flags a potential mel-frame/encoder-frame crop mismatch for short windows, not a proven explanation for the full-minute failure. Earlier attribution to overlap merging is qualified because it was not a controlled causal test.

**Proposal, not implementation:** check units and annotate boundaries first; then compare existing Whisper text with independent phone-capable CTC alignment and a greedy-phone diagnostic, using reference and predicted transcripts separately. Preserve unknowns. The [experiment](experiments.md#smallest-proposed-boundary-experiment-approval-required) requires developer approval before any instrumentation, model download or alternative implementation. GitHub MCP verified the baseline; local commands performed only reads, saved-output calculations and 36 existing deterministic checks. Only research Markdown changes are committed.


## December 3, 2026 — developer requests engineering extraction

**Developer instruction:** study actual speechCoach, ATAS and WhisperX implementations in order; keep Whisper recognition and extract one independent acoustic alignment method; compare with manually checked boundaries; stop for approval if a model or major dependency is needed. Acoustic fidelity, preserved repetitions/omissions and original samples take priority over coverage.

**Codex findings:** speechCoach's real MMS_FA path is useful prior art, but its proportional fallback fabricates timings and confidence, and MMS_FA weights have a non-commercial license. ATAS offers signal-only segmentation with implementation-specific scaling/unit concerns, not word identity. WhisperX supplies a separable acoustic-emission/trellis approach, but wildcard/interpolated times and blank-attached spans need explicit uncertainty handling.

**Decision:** propose one English character-CTC alignment experiment using the approximately 378 MB Apache-2.0 wav2vec2-base-960h checkpoint, not restricted MMS_FA weights or a complete WhisperX installation. The active environment lacks its runtime and model. Current user authorization covers an experiment with existing assets, but explicitly excludes new downloads/dependencies until approval. Saved-output replay still returns 0/1 and 1/15 supported links. No manual gold labels or new-model results exist. Archive the evidence and stop at that gate; no implementation, UI changes or deployment.

## Clarity engine V1 on experiment/clarity-v1

The [original engineering prompt](clarity-v1-prompt.txt) and [test figure and reference sentences](experiments.md#evidence-from-local-inference) are archived separately so readers can distinguish the implementation request from the audio-only model input. Original UTF-8 prompt SHA-256 using LF line endings is `8e9fc2820503080c77cc86613e5e1cb057af3ddc7bd26f937b9a1b5213987f9f`.

Saksham asked for independent phone evidence, acoustic dictionary candidates, target comparison and optional practice tracking. He supplied the design and articulation PDFs. The implementation decision was to reuse the pinned E01 acoustic model in a one-shot local process with memory-mapped parameters, and the existing browser transcript as an editable hypothesis. This keeps context out of the acoustic decoder. This feature does not resolve or run the pending E01 human review or A/B/C comparison. See the [design](temporal-fusion.md#english-clarity-v1) and [measured results](experiments.md#clarity-v1-acceptance).

## Vowel clarity V1

Saksham requested independent acoustic vowel observations, dialect-aware comparison, calibrated evidence and future optional video support. The implementation adds an isolated Praat path and a held-out diagnostic using the individual recordings linked from the supplied pack. The engineering decision was to keep live corrections withheld after the benchmark produced nine false disagreement flags in ten. See the [experiment](experiments.md#vowel-clarity-v1) and [design](temporal-fusion.md#vowel-clarity-v1). The feature branch starts at `b814bd5` to preserve the existing experimental English clarity engine.
