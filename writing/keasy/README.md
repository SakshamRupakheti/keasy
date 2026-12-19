# keasy project record

[Team log](../../README.md) / [Evidence](evidence.md) / [Revisions and snapshots](revisions.md)

**Developer and research lead** · Saksham Rupakheti

**Checkpoint** · [Main at 9cadbd4](https://github.com/SakshamRupakheti/keasy/tree/9cadbd41d1d132de7b2c4f9cc1a7d1e13dee2165) and [Vowel Clarity V1 at dd6f6ec](https://github.com/SakshamRupakheti/keasy/tree/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1)

The project began with a practical question. Can someone speak once, see where they paused, and replay the surrounding words without manually entering measurements? The next question was harder. How much of the apparent precision comes from the recording, and how much comes from a model filling in gaps?

## 1. From a coaching prompt to a speaking practice app

The first design turned a short summary of pauses, pace, fillers and repeats into a supportive exercise. Keasy separated public speaking practice from stuttering support and added guided reading, topic prompts, microphone feedback, recorded playback and file input. The measurements include words per minute and second, pause lengths and candidate words on either side of a gap.

The app added English, Hindi and Hinglish practice, consent controls for cloud processing and a local path. Written vowel and consonant details describe letters and marks. They do not establish the sound a person was making. A training starter was prepared separately. There was no production fine-tuning in this work.

[Coaching prompt](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/prompts/master.txt) · [Practice flow](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/public/practice.js) · [Training notes](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/training/README.md)

## 2. Preserving the recording timeline

Early recordings exposed two separate failure modes. Background noise affected activity detection, and a single inconsistent word timestamp could hide useful context elsewhere in the transcript. The work added a live microphone level display, isolated unreliable timestamps and introduced Silero voice activity detection.

The temporal fusion engine uses the original sample timeline. It compares the left and right word boundaries independently, preserving unresolved sides and repeated occurrences. It cannot insert an omitted word into a gap. A quiet interval is an acoustic observation. It cannot diagnose a speech block.

[Timing design](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/temporal-fusion.md) · [Fusion implementation](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/public/fusion.js)

## 3. Taking transcription off the cloud

The browser worker runs a cached multilingual Whisper Base model. It keeps the untrimmed recording, requests word-level timing and maps chunk offsets back to the source. Groq remains an optional path. The short English test was promising, but repeated speech over a minute exposed substantial gaps in word timing. Only one of 15 pause pairs had enough support in that fixture.

This motivated a study of alternative timing methods, including independent alignment, greedy CTC, verbatim transcription and disfluency-aware alignment. The record distinguishes reviewed methods from experiments that actually ran.

[Transcription worker](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/public/transcription-worker.js) · [Research sources and upstream implementations](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/literature.md)

## 4. Testing acoustic pauses independently

E01 compared Silero with an ATAS-inspired detector using energy and zero-crossing measurements. The experiment included silence, noise, short events, repeated speech and segment boundaries. Constructed signals supplied exact gap references. Real recordings did not provide equivalent human boundary labels. The results did not justify replacing the application detector.

A separate phoneme-model setup and audio-review checkpoint were prepared. The full human-verified comparison of Whisper timing, standard CTC and disfluency-aware CTC remains open. Running the phoneme decoder for clarity does not complete that alignment comparison.

[E01 report](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/e01-acoustic-pauses.md) · [Machine-readable measurements](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/e01-results.json)

## 5. Comparing sounds with intended words

English Clarity V1 uses a local Wav2Vec2 phoneme decoder before consulting the reference. It reconstructs possible words independently, then compares observed phones with dictionary variants. The listener can inspect changes, replay the original segment, try a word again and save a comparison locally. Unsupported events stay visible. Dictionary agreement and the fraction eligible for scoring are reported separately.

[Original request](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/clarity-v1-prompt.txt) · [Test figure](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/clarity-v1-results.svg) · [Articulation record](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/Keasy_Articulation_Map_Test_Record.pdf) · [Clarity record](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/Keasy_Clarity_Engine_V1_Test_Record.pdf)

## 6. Vowel Clarity V1

The next experiment added local Praat pitch and formant measurements. Each supported vowel has an estimated interval, pitch, F1–F3 trajectories, change across the interval, quality warnings and replay. The comparison layer uses selected dialect variants and preserves missing, repeated or uncertain sounds. The camera adapter is a future data interface only.

The research pack contains 78 group measurements, 22 English lexical sets, Hindi and Nepali reference mappings, 24 contrast prompts and 17 source entries. The diagnostic fitted separate distributions on individual adult recordings. It never used group averages as personal targets. The recorded **nine false flags out of ten** are the reason live vowel corrections remain disabled.

[Specification](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/vowels/Keasy_Vowel_Clarity_Research_V1.pdf) · [Data definitions](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/vowels/README.md) · [Test methods](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/experiments.md#vowel-clarity-v1) · [Pull request #3](https://github.com/SakshamRupakheti/keasy/pull/3)

## What remains unresolved

- Validate pause boundaries and the immediately adjacent words against independent annotations. Include repetitions, partial words and omitted speech.
- Evaluate automatic vowel boundaries on more speakers, conversational audio, accents and noisy recordings. Measure false corrections alongside coverage.
- Keep Hindi, Hinglish and Nepali phonetic scoring claims separate from the existing language interface and reference mappings.

This checkpoint records work already performed. No application change, new model run, deployment or merge is part of the archive. See the [original research history](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/history.md) for earlier decisions.
