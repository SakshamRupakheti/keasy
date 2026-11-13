import {HttpError} from './validation.mjs';
export function send(res, status, body) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = status; res.end(JSON.stringify(body));
}
export function protect(req) {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST for this request.');
  if (req.headers['sec-fetch-site'] === 'cross-site') throw new HttpError(403, 'Use the keasy app to submit a session.');
  const origin = req.headers.origin;
  if (origin) {
    let host;
    try { host = new URL(origin).host; } catch { throw new HttpError(403, 'Invalid origin.'); }
    if (host !== req.headers.host) throw new HttpError(403, 'Request origin does not match.');
  }
  if (process.env.CLOUD_ENABLED !== 'true') throw new HttpError(503, 'Cloud services are not connected in this preview. Recording, playback, and manual review still work.');
}
export async function readJson(req, maxBytes = 50000) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Send a JSON request.');
  if (Number(req.headers['content-length']) > maxBytes) throw new HttpError(413, 'This recording or request is too large.');
  let bytes = 0, chunks = [];
  if (req.body !== undefined) {
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(raw) > maxBytes) throw new HttpError(413, 'This request is too large.');
    try { return JSON.parse(raw); } catch { throw new HttpError(400, 'Invalid JSON.'); }
  }
  for await (const chunk of req) { bytes += chunk.length; if (bytes > maxBytes) throw new HttpError(413, 'This request is too large.'); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON.'); }
}
export async function providerJson(url, options) {
  let response;
  try { response = await fetch(url, {...options, signal: AbortSignal.timeout(40000)}); }
  catch { throw new HttpError(502, 'The cloud service did not respond. Your recording is still available here.'); }
  if (!response.ok) {
    if (response.status === 429) throw new HttpError(429, 'The provider usage limit was reached. Please try again later.');
    if ([401,403].includes(response.status)) throw new HttpError(503, 'The cloud connection needs attention from the app owner.');
    throw new HttpError(502, 'The cloud service could not complete this request. Please try again.');
  }
  return response.json();
}
export function errorResponse(res, error) { send(res, error.status || 500, {error: error.status ? error.message : 'Something went wrong. Please try again.'}); }
