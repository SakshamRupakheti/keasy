# keasy

A focused speaking-practice workspace for English, Hindi, and Hinglish. Public-speaking and stuttering-support modes use the same evidence-bound coaching prompt with different goals.

## Run locally

Requires Node.js 24. There are no application package dependencies.

```sh
npm run dev
npm test
npm run build
```

Open http://127.0.0.1:4173. Record up to two minutes or upload an audio file under 3 MB. Play it back, inspect approximate quiet gaps, edit the transcript, review candidate words, and download session notes. No sample results are shown as real data.

## Cloud connections

The server supports Groq Whisper transcription and OpenRouter-hosted Llama coaching. Credentials belong in ignored `.env.local` for local work or Vercel environment variables, never in browser code or Git. See `.env.example` for names. Keep `CLOUD_ENABLED=false` until provider accounts, access controls, and usage limits are configured. The UI truthfully shows disconnected services and preserves local tools.

The development deployment is access protected and has cloud services disabled. Before enabling cloud calls on a shared deployment, protect access and configure durable per-user rate limiting and provider spending controls. Origin checks are a browser defense, not authentication. The current implementation intentionally does not pretend that per-process rate limiting would protect a serverless deployment.

Coaching sends the aggregate summary and goal, not full audio/transcript. OpenRouter routing requests no provider data collection and no fallback routing. This can reduce provider availability. Request failures stay visible. Model format and number checks do not establish clinical or semantic correctness.

## Measurement definitions

- Quiet gaps: internal intervals of at least 0.3 s below an audio-energy threshold, excluding leading/trailing quiet. This is an estimate, not VAD-confirmed silence or stuttering detection.
- Pace: reviewed transcript word count / estimated active-span minutes, including internal quiet intervals. Word segmentation uses `Intl.Segmenter`; mixed-language comparisons need caution.
- Candidates: conservative hesitation tokens and adjacent repeated words. `like`, `matlab`, and `toh` are not automatically tagged. Users can exclude candidates and mark review complete.
- No meaningful audio or no qualifying gaps yields null measurements, not a good/bad score.

## Architecture

`public/`: accessible vanilla HTML/CSS/JS and browser audio processing. `api/`: small Node handlers shared by local server and Vercel. `lib/`: request and output validation. `prompts/master.txt`: versioned master prompt. `training/`: cloud-only dataset validation and QLoRA starter. No large model runs locally.

## Deployment

Vercel preview: Framework Other, Node 24, build `npm run build`, output `public`. Functions live under `api/`. Deploy a preview, not production. Check `/api/status` and cloud-disabled behavior after deployment. The API upload budget remains below Vercel's 4.5 MB request limit by limiting audio to 3 MB before base64 encoding.

See `PROJECT_RULES.md` and `LAUNCH_CHECKLIST.md`. A working preview is not a public launch. Training has not run and the model is not fine-tuned.

## Verification record

- 13 Node tests pass, including mocked provider calls, consent enforcement, sanitized provider errors, and bounded retries for invalid feedback.
- 6 Python dataset-validation tests pass. The training dependencies and GPU training have not been exercised.
- Build and deployed homepage/status smoke checks pass. Neither live inference nor live transcription has been tested without credentials.
- Desktop and 390 px mobile layouts inspected; mode, language, practice prompts, help dialog, Escape dismissal, and focus restoration checked. Accessible section labels resolve.
- Browser file-upload automation is blocked by the extension's file-access permission. Recording, upload, playback, review, and export still require a complete real-audio browser acceptance test.
- Source is maintained in the private `SakshamRupakheti/keasy` GitHub repository. Vercel source deployment is manual; automatic Git deployments are not connected.
