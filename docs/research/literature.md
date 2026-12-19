# Literature map

## Bidirectional localization: Amann inspection, December 11, 2026

The [E01 extension](e01-acoustic-pauses.md#amann-method-inspected-not-implemented) records Amann et al. (arXiv:2409.10177v1), exact source snapshot `6c65b1b54b760bfee8d9a20f422df14cf0f55471`, separator-state blank-score flooring in forward/backtrace, and preprocessing/timeline pitfalls. No license was found for upstream source, so no code was copied. Official model cards distinguish the 378 MB English character checkpoint from a 1.26 GB multilingual phone checkpoint; neither is cached or approved for download. A CTC blank, an alignment gap, an acoustic pause, and unrecognized speech remain distinct concepts.

## E01 source follow-up: December 11, 2026

The [E01 record](e01-acoustic-pauses.md#source-inspection-and-attribution) adds the requested ATAS paper, Xu et al. scoping review, and De Jong/Bosker threshold study to the pinned ATAS notebook inspection. It records paper/code differences, exact functions and license, and the deliberate omission of unavailable spectral gating. This ATAS-inspired implementation does not reproduce the full upstream algorithm. The upstream MIT notice is retained with the isolated experiment.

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


## Three-repository source extraction — December 3, 2026

Inspected actual source through GitHub MCP in the requested order. These are immutable snapshots, not endorsements of every upstream behavior. Only three application repositories were studied; official model metadata was read to assess the download gate. No source, weights or whole application was imported.

| Upstream snapshot | Exact inspected paths | License and attribution |
| --- | --- | --- |
| [speechCoach](https://github.com/Melwin-2007/speechCoach/tree/7497dfaa31eecb9ba859e4f27a3a3f4ee87a5886) | `src/speechcoach/align/aligner.py`, `align/transcript.py` under the same package, `src/speechcoach/audio/io.py`, `src/speechcoach/features/frame.py`, `src/speechcoach/features/phrases.py`, `requirements-cpu.txt`, `LICENSE` | MIT; Copyright (c) 2026 SpeechCoach Team. Model license is separate. |
| [ATAS](https://github.com/vishrutay/ATAS/tree/c916fcec9d85f00d63cbb0122c79d34797422da6) | `Running_a_Single_File/ATAS_functions.ipynb`, `Running_a_Single_File/Running_a_file.ipynb`, `Stat_csv_files/Long_short_pause_compute_functions.ipynb`, `LICENSE` | MIT; Copyright (c) 2024 vishrutay. Code cells, not stored plots, were inspected. |
| [WhisperX](https://github.com/m-bain/whisperX/tree/8d8e43bf3698dd1df4b011c0f1a8dd1d468ae365) | `whisperx/alignment.py`, `whisperx/audio.py`, `pyproject.toml`, `LICENSE` | BSD-2-Clause; Copyright (c) 2024, Max Bain. Alignment source also attributes the TorchAudio forced-alignment tutorial. |

No upstream code was copied in this checkpoint. Any later extraction must retain the applicable copyright, license conditions and disclaimer, including attribution embedded in the extracted source. Permissive application licenses do not override weight licenses.

### speechCoach: useful alignment path, unacceptable fallback

`audio/io.py` loads mono at 16 kHz with librosa and normalizes integrated loudness to -23 LUFS. `aligner.py` lazily loads TorchAudio MMS_FA, obtains acoustic emissions, calls `torchaudio.functional.forced_align(..., blank=0)`, merges token spans and groups them by transcript character positions. Frame positions become seconds using waveform duration divided by emission-frame count. This is transcript-constrained acoustic alignment; it cannot verify that supplied words were actually spoken.

Crucial exception: low-memory detection or model-load failure invokes `_proportional_align`. That function apportions time by character count, inserts punctuation-based pauses and assigns every word confidence 0.90. The waveform only gates silent/inaudible input. This path is **not acoustic word alignment** and must never be adopted. Unsupported characters are silently skipped by the real path; unmatched words can receive 0/0 times. Keasy must retain explicit unknowns instead. The code averages returned alignment scores without probability calibration; do not display them as calibrated confidence.

`features/phrases.py` defines pauses from successive aligned word edges and punctuation, with a 0.25 s grouping threshold. It is therefore not an independent silence reference. `features/frame.py` computes 20 ms centered RMS at 10 ms hops, relative dB, pitch and spectral features separately, but those features do not refine word edges in the inspected aligner.

CPU requirements pin Torch/TorchAudio 2.5.1 plus a substantial scientific stack. Model residency and emission tensors dominate memory; the dependency file's wheel-size comment is not a measurement on this laptop. [Official MMS_FA documentation](https://docs.pytorch.org/audio/2.8/generated/torchaudio.pipelines.MMS_FA.html) identifies **CC-BY-NC-4.0** weights and no word-separator token. Exclude these restricted weights from the proposed Keasy path.

### ATAS: independent signal benchmark, not a word aligner

`detect_silence_t` scans 50 ms slices at 1 ms steps. A slice is accepted only when mean short-frame RMS is below a segment-derived threshold **and** summed zero-crossing rate is exactly zero. Accepted overlapping slices are merged. RMS is sqrt(mean(x²)); ZCR counts sign transitions. Duration filters then classify speech/pause events, with a 150 ms long/short distinction. Runner defaults include 3 s windows, 1 s threshold segments, 50 ms pause and 100 ms speech thresholds.

Implementation caveats matter before a port: inner librosa frame/hop values are **25/10 samples**, not milliseconds; the slice length is hard-coded to 50 ms; the nonsilent wrapper ignores supplied duration/step overrides. The runner uses noise reduction and optional trimming. Already normalized librosa audio is divided by 32768 in the window helper and again in the segment helper used for thresholds, while detection reloads float audio. That is a static scale-consistency concern, not a reproduced upstream failure. Some classification branches disagree on equality at 150 ms.

The reusable idea is independent waveform segmentation with explicit window offsets. Do not copy normalization, trim away original positions, treat zero crossings as a speech oracle, or claim 1 ms step means 1 ms accuracy. Noise, unvoiced consonants and closures need separate labels. Requires NumPy/librosa/SciPy/pydub/noisereduce for the original notebook; no acoustic model. Dense overlapping scans incur work proportional to windows times samples per window. A simplified new RMS detector would not be a faithful ATAS benchmark.

### WhisperX: extract the aligner, not its application stack

`alignment.py` separates an existing transcript from acoustic timing. English defaults to WAV2VEC2_ASR_BASE_960H, with a Hugging Face equivalent. It computes frame log-softmax emissions and a maximum-score trellis:

`D[t+1,j] = max(D[t,j] + logP(blank,t), D[t,j-1] + logP(token[j-1],t))`.

Backtracking selects a monotonic path; repeated path entries are grouped by **transcript occurrence index**, then characters are grouped into words excluding spaces. This inspected recurrence is the implementation's stay/advance alignment, not a full description of every CTC topology. It costs O(T×U) time and trellis memory for T frames and U target tokens; model inference is additional.

Do not import it unchanged: blank-stay frames are attached to a token during path grouping, so resulting spans can still absorb gaps. Unknown characters can use a maximum-nonblank wildcard; missing word and sentence times can be interpolated. Those inferred boundaries cannot become verified acoustic observations in Keasy. CTC blank does not mean silence. Its English vocabulary is **characters**, despite a phoneme-oriented function description.

Audio loading uses FFmpeg to mono 16 kHz. Alignment crops by segment times, then adds offsets back after frame-to-time conversion. Keasy should instead carry integer source-sample offsets and valid sample counts explicitly, avoid scaling padded regions into real duration, and retain original intervals. The full package requires Python >=3.10,<3.14 and many unrelated dependencies; do not install the entire application.

### Concrete checkpoint approval candidate

[facebook/wav2vec2-base-960h model card](https://huggingface.co/facebook/wav2vec2-base-960h/blob/main/README.md): Apache-2.0 metadata, English, 16 kHz. [Single safetensors weight file](https://huggingface.co/facebook/wav2vec2-base-960h/blob/main/model.safetensors): approximately **378 MB**, SHA-256 `8aa76ab2243c81747a1f832954586bc566090c83a0ac167df6f31f0fa917d74a`. Downloading all framework variants would be unnecessary. [Vocabulary](https://huggingface.co/facebook/wav2vec2-base-960h/raw/main/vocab.json) has 32 entries: letters, apostrophe, separator and special tokens, not phonemes or Hindi script.

This is a prospective CPU alignment-only checkpoint, not a second transcription UI or a downloaded asset. Expected benefit: time-indexed acoustic evidence independent of Whisper attention. Improvement is unmeasured. About 378 MB of float32 weights is a lower bound on runtime storage; activations, framework, trellis and browser add memory. No peak RAM or latency has been measured. A minimal Python runner would also require CPU PyTorch, Transformers and their dependencies in an isolated compatible environment; exact platform wheel/download footprint remains unresolved. These are not currently installed. Approval is required before installation or model download.

## Clarity V1 sources

The developer supplied the three-page Clarity Engine V1 specification and Articulation Map V2. Their examples are design cases, never inference results. The map distinguishes Hindi dental/retroflex sounds and Nepali variants. English practice uses its own inventory and does not transfer Hindi or Nepali rules. Retroflex labels are descriptive only.

- [Wav2Vec2-Large phoneme model card](https://huggingface.co/facebook/wav2vec2-lv-60-espeak-cv-ft/tree/ae45363bf3413b374fecd9dc8bc1df0e24c3b7f4) declares Apache-2.0. Local E01 checkpoint only, no redistribution. No external LM. Retain existing Whisper, Silero and runtime notices.
- [CMUdict, pinned revision](https://github.com/cmusphinx/cmudict/tree/74790861f652b15e4ac49015a90074ad62a27690) and [two-clause license](https://github.com/cmusphinx/cmudict/blob/74790861f652b15e4ac49015a90074ad62a27690/LICENSE). Copyright (C) 1993-2015 Carnegie Mellon University. The installer keeps the full license and disclaimer alongside the dictionary under ignored data. Preserve them on redistribution. No dictionary weights or data checked in.
- [International Phonetic Association chart](https://www.internationalphoneticassociation.org/content/ipa-chart) and [Seeing Speech, University of Glasgow](https://www.seeingspeech.ac.uk/ipa-charts/) inform place, manner and practice descriptions. Original text and examples in the code. No diagrams, recordings or videos copied. The exercises are unvalidated.

## Vowel clarity V1

- Saksham supplied the [nine-page specification](vowels/Keasy_Vowel_Clarity_Research_V1.pdf) and [pack](vowels/README.md), including [17 references](vowels/sources.csv). Original SHA-256 values are `507fc85f8397e05e48c32e8e1c358991fe750c016b4a7ff89e6516c703be8076` for the PDF and `dbbe260501003836e6957e3d1d2bef17b6b4251f60de1995bb6366916fddb0cd` for the source ZIP. The pack is unpacked with normalized text whitespace. The example JSON is illustrative only.
- H95 Table V (36 rows), D97 Table 2 (22) and Yadav (20) are descriptive aggregates. All Hindi rows remain quarantined, including three arithmetic discrepancies. The 44 Hindi/Nepali inventory entries and 13 Devanagari mappings are qualitative references only. No Nepali numeric baseline. The 22 English lexical sets and 24 contrast pairs inform reference variants and tests. Treat each underlying study's rights separately.
- [Parselmouth 0.4.7](https://pypi.org/project/praat-parselmouth/0.4.7/) embeds Praat 6.1.38 in the tested wheel. See the [Burg manual](https://praat.org/manual/Sound__To_Formant__burg____.html). The optional GPLv3+ binding is installed locally. No binaries are redistributed. Check corresponding source and license obligations before bundling.
- James Hillenbrand, Laura Getty, Michael Clark and Kimberlee Wheeler, [Acoustic characteristics of American English vowels](https://doi.org/10.1121/1.411872), 1995. [Barreda archive at the tested revision](https://github.com/santiagobarreda/hillenbrand_et_al_1995/tree/7fee5b548ad3898b1d0be3755253f1cb33ad083d) states hosting permission and includes a repository MIT notice. Respect the original James Hillenbrand copyright in the dataset. Only aggregate results from the local adult recordings are included here.
- AMI Consortium, [AMI Meeting Corpus](https://groups.inf.ed.ac.uk/ami/download/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [FluidInference mirror](https://huggingface.co/datasets/FluidInference/ami-corpus-mirror/tree/722d8891643e1e4dc62cfd0d198fa05a1646c3cc/sdm), EN2002a Mix-Headset, excerpt 15–45 s converted to float PCM. No audio or transcripts distributed. Additional synthetic prompts used the existing local eSpeak NG 1.52.0 executable.
