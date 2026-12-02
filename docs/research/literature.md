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

## Bounded prototype references — checked 2026-12-02

Four primary sources were consulted; the older reading list is preserved, not re-researched. Installed versions remain `@ricky0123/vad-web 0.0.31` and `onnxruntime-web 1.22.0`.

| Source | Evidence used | Decision |
| --- | --- | --- |
| [W3C Web Audio API](https://www.w3.org/TR/2026/WD-webaudio-1.1-20260922/) | AudioBuffer length/rate; decoding resamples to context rate; AudioWorklet exposes currentFrame | Use decoded PCM sample indices for complete takes. Do not confuse UI time with sample time; defer AudioWorklet capture replacement. |
| [Silero reference implementation](https://github.com/snakers4/silero-vad/blob/master/src/silero_vad/utils_vad.py) | 512-sample framing at 16 kHz, hysteresis, speech segmentation and original-rate mapping | Keep cached model and existing thresholds; make mapping explicit. Online master is a reference, not a new dependency or claim of byte-identical segmentation. |
| [Groq speech-to-text documentation](https://console.groq.com/docs/speech-to-text) | Word timestamps use verbose_json and timestamp_granularities | Preserve provider estimates independently; do not treat them as exact acoustic alignment. No API calls were made in this experiment. |
| [WhisperX, Bain et al., INTERSPEECH 2023](https://arxiv.org/abs/2303.00747) | VAD plus forced alignment addresses word timestamp localization | Useful future comparison; adding/downloading an alignment model is unnecessary for this first bounded prototype. |

GitHub MCP was used to inspect PR #1; local Git/Node and the existing browser harness performed implementation/testing. No Context7 tool was exposed. SciSpace/Undermind tools were available, but their free usage was not established; direct primary sources were sufficient. No research-service credits were intentionally consumed.


## Local ASR sources — checked December 2, 2026

- [Transformers.js](https://github.com/huggingface/transformers.js) and the installed 3.8.1 source: worker-compatible pipeline, browser caching, disposal, WASM/WebGPU and quantization. Apache-2.0; full notice retained in `licenses/transformers.txt`.
- [Official ASR pipeline documentation](https://huggingface.co/docs/transformers.js/v3.8.1/api/pipelines): `return_timestamps: "word"` and chunking. Estimated timestamps require exported cross-attention outputs, verified against installed model-generation code.
- [Requested onnx-community Whisper Base](https://huggingface.co/onnx-community/whisper-base), revision `27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c`: Apache-2.0 model-card metadata; q8 available, but the tested export lacks required timestamp outputs.
- [Selected Xenova Whisper Base](https://huggingface.co/Xenova/whisper-base), revision `64da57285918e20ea79ea5c88eed7197933abaa8`: Apache-2.0 metadata and alignment heads; real WASM test confirmed word timestamps. This consumed the one fallback download.
- [OpenAI Whisper license](https://github.com/openai/whisper/blob/main/LICENSE): underlying code and weights under MIT; preserved in `licenses/whisper.txt`. Existing ONNX Runtime MIT attribution remains.
- [browser-whisper](https://github.com/tanpreetjolly/browser-whisper): reference application only; no source copied. No alternate server transcription engine or training stack was added.

Runtime distribution includes license notices under `public/vendor/`; weights and caches remain outside Git. Source consultation and local inference used no paid APIs or research agents.


## Four-source acoustic precision review — December 2, 2026

Only these four primary research sources were consulted for this investigation; installed source inspection and GitHub baseline verification are recorded separately.

| Primary source | Relevant finding and scope |
| --- | --- |
| [Wagner et al., CrisperWhisper (2024)](https://arxiv.org/abs/2408.16589), §§2–3 | Attention-DTW timing, tokenizer changes, verbatim fine-tuning and pause heuristics. Supports investigating pause absorption by tokens; does not establish a training-free Base fix. |
| [Baevski et al., wav2vec 2.0 (2020)](https://arxiv.org/abs/2006.11477), §§2–4 | Convolutional audio features plus contextual Transformer; CTC heads trained for character or phone targets. Time-indexed representations are accessible, but a pretrained encoder alone is not a phoneme recognizer. |
| [Graves et al., CTC (2006)](https://www.cs.toronto.edu/~graves/icml_2006.pdf), §3 and Figure 1 | Blank denotes no label; best-path decoding collapses paths to label sequences. Sparse emissions do not establish silence or full phone extents. |
| [Bain et al., WhisperX (2023)](https://arxiv.org/abs/2303.00747), §§2.4–2.7 | Separates transcription from acoustic forced alignment; language-specific alignment and transcript mismatch remain relevant. Published comparative results are not keasy measurements. |

The proposed independent CTC comparison is an engineering inference from these sources and the local audit. No model artifact, software dependency or dataset was downloaded; no new license was accepted. A later checkpoint choice requires verifying its actual label inventory and license. Do not infer phone labels from an ordinary character-ASR checkpoint or treat forced alignment as evidence that an omitted word was never spoken.
