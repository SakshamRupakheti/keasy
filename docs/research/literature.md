# Literature map

Initial reading list from the November 15 discussion. These are research leads rather than proof that Keasy's hypothesis succeeds. Titles and dates are retained from the discussion; bibliographic details should be independently verified before formal publication.

| Work | Relevance |
| --- | --- |
| A Review of MEMS Capacitive Microphones (Zawawi et al., 2020) | Physical sound capture and diaphragm response |
| Recent Trends in Structures and Interfaces of MEMS Transducers for Audio Applications: A Review (2023) | Interfaces, signal conditioning and digitization |
| [Robust Speech Recognition via Large-Scale Weak Supervision](https://arxiv.org/abs/2212.04356) (Radford et al., 2023) | Whisper audio representations and transcription |
| [wav2vec 2.0](https://arxiv.org/abs/2006.11477) (Baevski et al., 2020) | Pretrained acoustic representations and fine-tuning |
| Connectionist Temporal Classification (Graves et al., 2006) | Alignment between frames and label sequences; blank labels are not necessarily silence |
| MarbleNet: Deep 1D Time-Channel Separable Convolutional Neural Network for Voice Activity Detection (2020) | Learned speech/non-speech detection |
| [WhisperX: Time-Accurate Speech Transcription of Long-Form Audio](https://arxiv.org/abs/2303.00747) (Bain et al., 2023) | Word-level forced alignment and timing baseline |
| SEP-28k: A Dataset for Stuttering Event Detection From Podcasts With People Who Stutter (Lea et al., 2021) | Labeled disfluencies and distinction from acoustic gaps |

## Implementation references

- [Silero VAD](https://github.com/snakers4/silero-vad)
- [WhisperX](https://github.com/m-bain/whisperX)
- [Whisper](https://github.com/openai/whisper)
- [Web Audio API specification](https://www.w3.org/TR/webaudio/)
- [AudioWorkletGlobalScope](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorkletGlobalScope)

## Reading questions

- What does each system observe: physical waveform, learned audio features, tokens or aligned labels?
- What are its frame size, temporal precision, latency and known failure modes?
- Does it preserve repetitions and hesitations?
- What assumptions would fail on disfluent or multilingual speech?
- What can we reproduce locally?

Prior review documents are identified in [history](history.md); the full files are not part of this archive. Expand this map with verified bibliographic references, reproducibility details and experimental evidence as research progresses.
