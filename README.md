# keasy

A focused speaking-practice workspace for English, Hindi, and Hinglish. Public-speaking and stuttering-support modes use the same evidence-bound coaching prompt with different goals.

## Run locally

Requires Node.js 24. There are no application package dependencies.

```sh
npm run dev
npm test
npm run build
```

Open http://127.0.0.1:4173. Choose **Read aloud** or **Talk about a topic**, select English, Hindi, or Hinglish, and start speaking. Finish manually or let the one/two-minute timer stop the take. With connected transcription and once-per-tab cloud consent, results appear automatically: transcript, words per minute/second, pause count/durations, surrounding words, and optional coaching. Uploaded audio (up to two minutes, under 3 MB) follows the same sequence. Transcript editing is optional. The reading passage is never counted as the user's speech.

## Cloud connections

The server supports Groq Whisper transcription and OpenRouter-hosted Llama coaching. Credentials belong in ignored `.env.local` for local work or Vercel environment variables, never in browser code or Git. See `.env.example` for names. Keep `CLOUD_ENABLED=false` until provider accounts, access controls, and usage limits are configured. The UI truthfully shows disconnected services and preserves local tools.

The protected personal preview has Groq transcription enabled through Preview-scoped environment variables. Llama coaching remains disconnected. Keep access protection in place; broader shared use still requires durable per-user rate limiting and provider spending controls. Origin checks are a browser defense, not authentication. The current implementation intentionally does not pretend that per-process rate limiting would protect a serverless deployment.

Coaching sends the aggregate summary and goal, not full audio/transcript. OpenRouter routing requests no provider data collection and no fallback routing. This can reduce provider availability. Request failures stay visible. Model format and number checks do not establish clinical or semantic correctness.

## Measurement definitions

- Live microphone display: Web Audio reads the current microphone stream locally. The bar and recent signal history reflect measured RMS input level. Sound/quiet uses an energy threshold with a short release delay, not a speech classifier; background noise can trigger it. Very loud samples produce a warning. Reduced-motion preference removes scrolling history. Stopping/error/unload disconnects the monitor and closes its audio context.
- Missing word context now explains the cause: disconnected transcription, consent off, pending/failed request, edited transcript, missing/invalid timestamps, or an ambiguous pause-to-word boundary.
- Quiet gaps: internal low-energy intervals, excluding leading/trailing quiet. A robust percentile-based threshold reduces sensitivity to isolated loud clicks; active islands shorter than 60 ms are ignored only with at least 150 ms of quiet on each side. Users can count gaps of at least 0.3, 0.5, or 1.0 seconds. The 10 ms analysis frames describe resolution, not demonstrated accuracy. Quiet voices and sustained noise can still confuse this energy estimate; it is not VAD-confirmed silence or stuttering detection.
- Pace: transcript word count / span from first to last recognized word, including pauses. Missing or invalid timestamps fall back to the detected audio-activity span, labeled in the UI. WPS uses seconds; WPM uses minutes. Word segmentation uses `Intl.Segmenter`; mixed-language comparisons need caution.
- Word context: valid, ordered provider word times are matched to quiet intervals. Each timestamp is checked separately. Invalid timings leave the word visible but untimed; valid word pairs elsewhere retain their links. No pause link skips over an untimed word. Edited or text-mismatched transcripts lose their links. Timing estimates are not forced alignment or exact speech boundaries.
- Pause details show audio start/end/duration, adjacent words, and a separately labeled provider word-timestamp gap. If an audio interval overlaps a timestamped word, that overlap does not establish a pause inside a particular speech sound.
- Boundary letters describe spelling only: English vowel/consonant letters and Hindi independent vowels, consonants, matras, halant, and nasal/visarga marks. They do not identify spoken phonemes. Sound-level alignment is not implemented. Hindi includes translated practice controls, measurement labels, pause definitions, context explanations, and spelling details; the entire site is not yet translated.
- Candidates: conservative hesitation tokens and adjacent repeated words. `like`, `matlab`, and `toh` are not automatically tagged. Automatic recognition can omit disfluencies, so counts remain unreviewed candidates.
- Fluency snapshot: descriptive pause count, total quiet time/share, and transcript candidate counts. No clinical fluency score or claim of precision. Quiet intervals are not assumed to be speech blocks.
- No meaningful audio yields unknown measurements. Continuous detected audio gives zero pause count/total, with unknown mean and maximum because there are no qualifying pauses.

Session-note exports include the original provider word timings and per-word validation diagnostics to help reproduce timing failures. A partial-timing browser fixture (`?timing=partial`) reproduces a zero-duration first word without losing later pause context.

## Architecture

`public/`: accessible vanilla HTML/CSS/JS and browser audio processing. `api/`: small Node handlers shared by local server and Vercel. `lib/`: request and output validation. `prompts/master.txt`: versioned master prompt. `training/`: cloud-only dataset validation and QLoRA starter. No large model runs locally.

## Deployment

Vercel preview: Framework Other, Node 24, build `npm run build`, output `public`. Functions live under `api/`. Deploy a preview, not production. Check `/api/status` and cloud-disabled behavior after deployment. The API upload budget remains below Vercel's 4.5 MB request limit by limiting audio to 3 MB before base64 encoding.

See `PROJECT_RULES.md` and `LAUNCH_CHECKLIST.md`. A working preview is not a public launch. Training has not run and the model is not fine-tuned.

## Verification record

- 41 Node tests pass, including quiet input with isolated clicks, steady low-level noise, consistent pause-cutoff calculations, Hindi word boundaries, spelling labels, live meter levels, audio-resource cleanup, timing validation, WPS/WPM formulas, automatic sequencing, consent enforcement, and provider failures. Synthetic regression tests are not a real-speech accuracy benchmark.
- 6 Python dataset-validation tests pass. The training dependencies and GPU training have not been exercised.
- Build and deployed homepage/status smoke checks pass. A live Groq transcription smoke test passed using a computer-generated English recording: 13 recognized words with timestamps, complete transcript alignment, and a measured 2.16 s audio gap matched between “test.” and “After”. This confirms the connection and matching path, not real-speaker accuracy. Live Llama coaching remains untested.
- Desktop and 390 px mobile layouts inspected; reading/topic selection, custom topics, Hindi/Hinglish passages, and pause-result layout checked without horizontal overflow.
- A clearly labeled development-only browser harness (`node tests/browser-server.mjs`, port 4174) verifies start/finish → automatic results, playback seeking, transcript correction, consent opt-out, and provider-failure recovery with synthetic audio and mocked responses. It is not served by the application or deployed as a function.
- Generated Web Audio streams also verify the live analyser: `?signal=loud&disconnected=1` shows active input; `?signal=quiet&disconnected=1` shows zero input; no `signal` parameter alternates sound and silence. No real microphone is opened by this harness.
- Real-speaker accuracy and live Hindi/Hinglish transcription remain unverified pending a real-speech benchmark. Browser file upload was blocked by extension file-access permission, and the download verification tool timed out; those acceptance checks remain open.
- Source is maintained in the private `SakshamRupakheti/keasy` GitHub repository. Vercel source deployment is manual; automatic Git deployments are not connected.
