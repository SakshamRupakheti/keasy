# Project requirements

The product name is **keasy**, always lowercase. Use the master prompt in `prompts/master.txt`. Support English, Hindi, Hinglish, and distinct public-speaking and stuttering-support modes. The December 2 local-transcription directive supersedes the original cloud-only preference: allow one quantized multilingual Whisper Base download and at most one fallback model export for browser inference (Tiny if memory requires it). Keep the full recording on-device by default. No training or paid compute in this experiment. Prefer free resources, and never start paid compute without an approved budget.

## Design

Use deliberate typography, spacing, hierarchy, and a task-focused layout. Current direction: warm paper, dark forest green, restrained olive accents, serif editorial headings, plain readable body text, thin dividers. No purple gradients, generic SaaS hero, repetitive card grid, large rounded panels, glass effects, glow, gratuitous shadows, stock imagery, emoji icons, cursor effects, or distracting animation. Respect reduced motion. No marketing fluff or unnecessary em dashes. Every section and control must serve a real task.

## Truth and functionality

Never fabricate social proof, statistics, testimonials, session data, model responses, or training results. Missing connections must be clearly unavailable, never simulated. Every enabled control must work. Verify keyboard access, responsive layout, loading, empty, success, and failure states. Keep all visible links valid.

## Engineering

Maintain a Git repository from the beginning and connect it to GitHub when repository access is available. Prefer small readable modules, minimal dependencies, open-source tools where practical, and explicit measurement definitions. Secrets stay server-side and out of source control. Do not infer a clinical condition from transcript events. Do not collect users' sessions for training without separate consent.

## Hosting and launch

Develop locally and use Vercel for the requested preview. A custom domain, favicon, accurate Privacy Policy and Terms, permitted branding removal, working essential flows, mobile checks, production build verification, and no fake or placeholder content are mandatory before public production launch. The latest instruction allows a Vercel preview before a custom domain is available; it does not remove the production launch requirements.
