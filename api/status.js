import {send} from '../lib/http.mjs';
export default function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, {error: 'Use GET.'});
  const enabled = process.env.CLOUD_ENABLED === 'true';
  send(res, 200, {transcription: enabled && Boolean(process.env.GROQ_API_KEY), coaching: enabled && Boolean(process.env.OPENROUTER_API_KEY)});
}
