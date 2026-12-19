# keasy

**A speaking-practice workspace and experimental speech intelligence research lab.**

`English · Hindi · Hinglish` · `Local VAD + Whisper` · `Research prototype`

[Getting started](#run-locally) · [Architecture](#architecture) · [Verification](#verification-record) · [Research lab](docs/research/README.md)

## Local English sound practice

On the clarity experiment branch, choose English, record or open a short clip and find **Compare the sounds** in your results. For a fast start, select **Skip automatic transcription** to use just the passage or your own intended words. Otherwise Whisper supplies a hypothesis for unscripted takes. Check the target before confirming it. **Check sounds** also works without a reference for raw IPA and acoustic word candidates. Expand a word to compare sounds, replay an emission with context, or record it again. Only saved comparisons persist. Session notes contain the full analysis.

The optional CPU process runs on localhost only. It requires the existing E01 environment and model under ignored `data/e01`. On this machine those are already present. To prepare a fresh Windows checkout use Python 3.14 and Node 24. The model download is about 1.26 GB. Skip the first five commands if the environment and model are already present.

```powershell
npm ci --ignore-scripts
py -3.14 -m venv data/e01/python
data/e01/python/Scripts/python.exe -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.15.0+cpu
data/e01/python/Scripts/python.exe -m pip install -r experiments/e01/requirements-cpu.txt
data/e01/python/Scripts/python.exe experiments/e01/download_phoneme.py
data/e01/python/Scripts/python.exe -m clarity.setup_dictionary
data/e01/python/Scripts/python.exe -m pip install praat-parselmouth==0.4.7
npm run dev
```

Open http://127.0.0.1:4173 or the port logged at startup. CMUdict, Silero and the phone model work offline after setup. Normal local word recognition still needs the Whisper browser cache. The optional check sends PCM and the target only to the local process. The public app has no phone inference endpoint. Expect slow CPU runs. Try a single word first.

[Architecture and formulas](docs/research/temporal-fusion.md#english-clarity-v1) · [Actual results, tests and limits](docs/research/experiments.md#clarity-v1-acceptance) · [Sources](docs/research/literature.md#clarity-v1-sources)

### Vowel clarity V1

In the local English sound check, expand **Vowel tracks**. Select a vowel to hear the original audio with context and inspect estimated duration, pitch and F1–F3 at three points. Leave the target blank to inspect sounds alone. With a target, the app also shows dictionary differences and selected US and British variants.

**Live corrections are withheld.** Audio quality, raw phone support and dictionary agreement have different meanings. No live vowel classifier has been validated for the speaker. If the optional Praat binding is missing, vowel tracks are unavailable and the existing phone analysis still works. The local dependency uses GPLv3+ and is installed separately.

[Vowel design](docs/research/temporal-fusion.md#vowel-clarity-v1) · [Benchmarks and reproduction](docs/research/experiments.md#vowel-clarity-v1) · [Research pack](docs/research/vowels/)

## Research lab

Our current research question is whether a shared audio timeline, acoustic evidence and word alignment can reliably identify the linguistic context of pauses in disfluent speech.

| Documentation | Explore |
| --- | --- |
| Research history and developer–AI communication | [Conversation log](docs/research/history.md) |
| Proposed temporal fusion architecture | [Engineering design](docs/research/temporal-fusion.md) |
| Baselines, metrics and validation | [Experimental protocol](docs/research/experiments.md) |
| Papers and technical references | [Literature map](docs/research/literature.md) |

The experimental branch now contains a sample-indexed temporal fusion prototype. Nine deterministic fixtures cover 12 pauses: seven supported associations, five unresolved cases, and no unsupported links under the fixture protocol. This is not a real-speaker accuracy claim. See the [measured results and limitations](docs/research/experiments.md#december-2-2026--bounded-prototype-results). Existing implementation details and historical evidence follow below.

A focused speaking-practice workspace for English, Hindi, and Hinglish. Public-speaking and stuttering-support modes use the same evidence-bound coaching prompt with different goals.

## Run locally

Requires Node.js 24 and a browser with WebAssembly (current Chrome/Edge recommended). Pinned Transformers.js 3.8.1 runs multilingual Whisper Base q8 in a dedicated worker. Silero retains its separate pinned ONNX runtime. Install with `--ignore-scripts`: native Node inference is not used.

```sh
npm ci --ignore-scripts
npm run dev
npm test
npm run build
```

Open http://127.0.0.1:4173. Choose **Read aloud** or **Talk about a topic**, select English, Hindi, or Hinglish, and start speaking. Finish manually or let the one/two-minute timer stop the take. Recognition defaults to **On this device**: no API key, audio upload, or cloud coaching. Finish speaking to get recognized words, WPM/WPS, and pause context where timestamps support it. The first use downloads the quantized model (about 80 MB) plus about 22 MB of runtime assets. The selected timestamp-compatible export is `Xenova/whisper-base`, pinned to `64da57285918e20ea79ea5c88eed7197933abaa8`. Recognition uses consecutive 30-second windows with explicit original offsets, preserving silence and repeated occurrences across windows. Model weights are reused from browser Cache Storage; audio stays in memory. The tested q8 export currently uses single-thread WASM: WebGPU returned corrupted text on this laptop and is disabled in normal use pending parity validation. The development harness retains an explicit WebGPU check and one bounded WASM fallback for execution errors, using the same cached model. Sessions are disposed after successful inference and workers terminate after each take or failure. CPU inference can be slow; the five-minute timeout preserves the recording for retry. Estimated timestamps can be missing or disagree with pauses. Uploaded audio (up to two minutes, under 3 MB) follows the same sequence. Transcript editing is optional. The reading passage is never counted as the user's speech.

### Cached use and acceptance test

Keep the app available through localhost. Once model assets are cached in the same browser profile and origin, recognition can work without an internet connection. This is not an installable offline app: a fresh visit still needs the local server (or the hosted page and runtime). Browser cache eviction can require a new download. Hindi uses the multilingual model’s Hindi setting; Hinglish uses automatic language detection. Neither has passed a real-audio acceptance test yet; code-switching, repetitions, quiet words, and word times need review.

For the existing authorized fixture, stop the normal server, then run `node tests/browser-server.mjs` and open `http://127.0.0.1:4174/__asr-check`. To reuse the app’s 4173 cache, set `PORT=4173` before starting the harness. Choose the original or 60-second case; **Cached only** disables remote model access. Results save under ignored `data/local-asr/`. The harness is development-only and requires the already available `data/transcription-smoke/english.wav`; no audio is committed. Do not run fixture tests on the public deployment.

## Optional cloud connections

The server supports Groq Whisper transcription and OpenRouter-hosted Llama coaching. Credentials belong in ignored `.env.local` for local work or Vercel environment variables, never in browser code or Git. See `.env.example` for names. Keep `CLOUD_ENABLED=false` until provider accounts, access controls, and usage limits are configured. Select **Optional cloud · Groq** and explicitly consent before audio can leave the device. Cloud consent resets when switching back to local recognition. Local mode does not call either cloud inference endpoint.

The protected personal preview has Groq transcription enabled through Preview-scoped environment variables. Llama coaching remains disconnected. Keep access protection in place; broader shared use still requires durable per-user rate limiting and provider spending controls. Origin checks are a browser defense, not authentication. The current implementation intentionally does not pretend that per-process rate limiting would protect a serverless deployment.

Coaching sends the aggregate summary and goal, not full audio/transcript. OpenRouter routing requests no provider data collection and no fallback routing. This can reduce provider availability. Request failures stay visible. Model format and number checks do not establish clinical or semantic correctness.

## Measurement definitions

- Live microphone display: Web Audio reads the current microphone stream locally. The bar and recent signal history reflect measured RMS input level. Sound/quiet uses an energy threshold with a short release delay, not a speech classifier; background noise can trigger it. Very loud samples produce a warning. Reduced-motion preference removes scrolling history. Stopping/error/unload disconnects the monitor and closes its audio context.
- Missing word context now explains the cause: disconnected transcription, consent off, pending/failed request, edited transcript, missing/invalid timestamps, or an ambiguous pause-to-word boundary.
- Pauses: gaps between speech segments detected by Silero v6 in a dedicated browser worker. Audio is resampled to mono 16 kHz; 512-sample frames give 32 ms resolution, not guaranteed accuracy. Probability hysteresis uses 0.5/0.35 thresholds; 100 ms of non-speech confirms a boundary backdated to the first non-speech frame, with no padding. Speech islands shorter than 96 ms are excluded. Leading/trailing silence is excluded. The user selects a 0.3, 0.5, or 1.0 second minimum pause. Breaths, music, unclear speech, and noise can still cause errors.
- If the model fails or times out, a clearly labeled volume-only fallback uses 10 ms RMS frames and a robust percentile threshold. This is less reliable for quiet voices or continuous noise; it never silently claims speech detection.
- Pace: transcript word count / span from first to last recognized word, including pauses. Missing or invalid timestamps fall back to the detected audio-activity span, labeled in the UI. WPS uses seconds; WPM uses minutes. Word segmentation uses `Intl.Segmenter`; mixed-language comparisons need caution.
- Word context: decoded PCM establishes a shared integer-sample timeline for pauses and word times. The experimental matcher requires a unique adjacent pair with both edges within 250 ms of the pause boundaries; distant or competing pairs remain unresolved. Valid, ordered provider word times are matched to detected pauses. Each timestamp is checked separately. Invalid timings leave the word visible but untimed; valid word pairs elsewhere retain their links. No pause link skips over an untimed word. Hindi provider fragments are joined only when their text and times agree. Partial transcripts retain uniquely matched words; missing or ambiguous repeated words stay untimed. Manual transcript edits clear original timings. A unique adjacent word pair within 0.25 seconds of both pause boundaries may be shown as approximate; larger disagreements show nearby text without inventing a boundary. The bounded refinement also accepts touching provider timestamps when both words extend onto the proper sides of the acoustic gap. Original timestamps remain unchanged; these links are labeled approximate. Timing estimates are not forced alignment or exact speech boundaries.
- Pause details show audio start/end/duration, adjacent words, and a separately labeled provider word-timestamp gap. If an audio interval overlaps a timestamped word, that overlap does not establish a pause inside a particular speech sound.
- Boundary letters describe spelling only: English vowel/consonant letters and Hindi independent vowels, consonants, matras, halant, and nasal/visarga marks. They do not identify spoken phonemes. Sound-level alignment is not implemented. Hindi includes translated practice controls, measurement labels, pause definitions, context explanations, and spelling details; the entire site is not yet translated.
- Candidates: conservative hesitation tokens and adjacent repeated words. `like`, `matlab`, and `toh` are not automatically tagged. Automatic recognition can omit disfluencies, so counts remain unreviewed candidates.
- Fluency snapshot: descriptive pause count, total quiet time/share, and transcript candidate counts. No clinical fluency score or claim of precision. Quiet intervals are not assumed to be speech blocks.
- No meaningful audio yields unknown measurements. Continuous detected audio gives zero pause count/total, with unknown mean and maximum because there are no qualifying pauses.

Session-note exports include the original provider word timings and per-word validation diagnostics to help reproduce timing failures. A partial-timing browser fixture (`?timing=partial`) reproduces a zero-duration first word without losing later pause context.

## Architecture

`public/`: accessible vanilla HTML/CSS/JS and browser audio processing. `api/`: small Node handlers shared by local server and Vercel. `lib/`: request and output validation. `prompts/master.txt`: versioned master prompt. `training/`: cloud-only dataset validation and QLoRA starter. No large transcription or language model runs locally. The speech detector downloads about 14 MB of same-origin model/runtime assets, uses one CPU worker, and releases it after each take. It does not use the GPU. `scripts/assets.mjs` copies pinned package assets at build time; licenses are in `licenses/` and served beside the assets.

## Deployment

Vercel preview: Framework Other, Node 24, build `npm run build`, output `public`. Functions live under `api/`. Deploy a preview, not production. Check `/api/status` and cloud-disabled behavior after deployment. The API upload budget remains below Vercel's 4.5 MB request limit by limiting audio to 3 MB before base64 encoding.

See `PROJECT_RULES.md` and `LAUNCH_CHECKLIST.md`. A working preview is not a public launch. Training has not run and the model is not fine-tuned.

## Verification record

- December 2 local-ASR integration: **70 tests pass**, build passes; cached WASM recognizes the short English fixture correctly. A 60-second repetition test gives 96 recognized words but still has transcription errors, 76 usable times, and only **1 of 15** supported pause links. WebGPU failed parity and is disabled in normal use. This is a working local prototype, not a precision fix. See [actual results and limits](docs/research/experiments.md#december-2-2026--local-whisper-acceptance-and-limits).

- December 2 experimental branch: **65 Node tests passed**, build passed, and cached-model browser flow passed. [KTFE experiment record](docs/research/experiments.md#december-2-2026--bounded-prototype-results) separates synthetic associations, frozen transcription, and actual VAD results. Earlier observations below remain historical.

- 52 Node tests pass, including quiet input with isolated clicks, steady low-level noise, consistent pause-cutoff calculations, Hindi word boundaries, spelling labels, live meter levels, audio-resource cleanup, timing validation, WPS/WPM formulas, automatic sequencing, consent enforcement, and provider failures. Synthetic regression tests are not a real-speech accuracy benchmark.
- 6 Python dataset-validation tests pass. The training dependencies and GPU training have not been exercised.
- Build and deployed homepage/status smoke checks pass. A live Groq transcription smoke test passed using a computer-generated English recording: 13 recognized words with timestamps, complete transcript alignment, and a volume-estimated gap matched between “test.” and “After”. This confirms the connection and matching path, not real-speaker accuracy. Live Llama coaching remains untested.
- Desktop and 390 px mobile layouts inspected; reading/topic selection, custom topics, Hindi/Hinglish passages, and pause-result layout checked without horizontal overflow.
- A clearly labeled development-only browser harness (`node tests/browser-server.mjs`, port 4174) verifies start/finish → automatic results, playback seeking, transcript correction, consent opt-out, and provider-failure recovery with synthetic audio and mocked responses. It is not served by the application or deployed as a function.
- Generated Web Audio streams also verify the live analyser: `?signal=loud&disconnected=1` shows active input; `?signal=quiet&disconnected=1` shows zero input; no `signal` parameter alternates sound and silence. No real microphone is opened by this harness.
- Real WASM speech detection was checked on generated English speech and the public human-voice `jfk.flac` fixture from OpenAI Whisper. At 12% amplitude the human sample retained all three qualifying pauses, with boundary changes of at most 32 ms; deterministic noise and digital silence produced no speech segments. This is a robustness check, not a manually annotated accuracy benchmark. Live Hindi/Hinglish transcription and broader speaker accuracy remain unverified. Browser file upload was blocked by extension file-access permission, and the download verification tool timed out; those acceptance checks remain open.
- Source is maintained in the public `SakshamRupakheti/keasy` GitHub repository. This experimental branch has not been deployed.

## Reproduce speech-detector checks

Run `npm run build`, then `node tests/browser-server.mjs` and open `http://127.0.0.1:4174/__vad-check`. The harness uses the actual browser WASM model. Its fixtures are deliberately kept out of Git: place the public [Whisper JFK fixture](https://raw.githubusercontent.com/openai/whisper/main/tests/jfk.flac) at `data/benchmarks/jfk.flac`, then choose Public speech. The generated-speech option expects `data/transcription-smoke/english.wav`. The full-app `?realvad=1` harness uses the existing generated audio and real local Whisper by default. Its optional cloud mode still uses a frozen response from `data/transcription-smoke/result.json`; cloud calls remain explicitly mocked there. Default harness mode needs no fixture files and mocks both the detector and local recognizer.

The detector follows [Silero segmentation](https://github.com/snakers4/silero-vad/blob/master/src/silero_vad/utils_vad.py), using the v6 model distributed with [vad-web](https://docs.vad.ricky0123.com/user-guide/models/). Session notes export speech segments, detector settings, original word timings, and validation diagnostics. Save recording exports the current take without sending it anywhere.
