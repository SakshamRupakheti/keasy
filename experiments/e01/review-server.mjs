// Local research annotation review only. Never imported by the production app.
import http from 'node:http';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash, randomBytes} from 'node:crypto';
const root = new URL('../../', import.meta.url), port = 4175;
const token = randomBytes(24).toString('hex');
const audio = await readFile(new URL('data/transcription-smoke/english.wav', root));
let pcm, sampleRate;
for (let i = 12; i + 8 <= audio.length;) {
  const tag = audio.toString('ascii', i, i + 4), size = audio.readUInt32LE(i + 4), start = i + 8;
  if (tag === 'fmt ') {
    if (audio.readUInt16LE(start) !== 1 || audio.readUInt16LE(start + 2) !== 1 || audio.readUInt16LE(start + 14) !== 16) throw Error('Expected mono PCM16.');
    sampleRate = audio.readUInt32LE(start + 4);
  }
  if (tag === 'data') pcm = audio.subarray(start, start + size);
  i = start + size + size % 2;
}
if (!pcm || !sampleRate) throw Error('Missing WAV data.');
const samples = Array.from({length: pcm.length / 2}, (_, i) => pcm.readInt16LE(i * 2) / 32768);
const sha256 = createHash('sha256').update(audio).digest('hex');
const page = await readFile(new URL('./review.html', import.meta.url), 'utf8');
const output = new URL('data/e01/human-reference.json', root);
http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; media-src 'self' blob:; frame-ancestors 'none'");
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  try {
    if (req.method === 'GET' && url.pathname === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(page.replace('__TOKEN__', token)); }
    if (req.method === 'GET' && url.pathname === '/audio') { res.setHeader('Content-Type', 'audio/wav'); return res.end(audio); }
    if (req.method === 'GET' && url.pathname === '/samples') { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({sampleRate, samples, sha256})); }
    if (req.method === 'GET' && url.pathname === '/status') {
      res.setHeader('Content-Type', 'application/json');
      try { return res.end(await readFile(output)); } catch { return res.end('{"reviewed":false}'); }
    }
    if (req.method === 'POST' && url.pathname === '/reference') {
      if (req.headers.origin !== `http://127.0.0.1:${port}` || req.headers['x-review-token'] !== token) { res.statusCode = 403; return res.end('Invalid origin or session.'); }
      let body = ''; for await (const chunk of req) { body += chunk; if (body.length > 16000) { res.statusCode = 413; return res.end('Too large.'); } }
      const data = JSON.parse(body), integers = ['startSample', 'endSample', 'uncertaintySamples'];
      if (!data.reviewed || !integers.every(k => Number.isSafeInteger(data[k])) || data.startSample < 0 || data.endSample <= data.startSample || data.endSample > samples.length || data.uncertaintySamples < 0 || data.uncertaintySamples > sampleRate || !['confirmed','uncertain','reject'].includes(data.verdict)) throw Error('Invalid reference.');
      if (typeof data.leftWord !== 'string' || typeof data.rightWord !== 'string' || data.leftWord.length > 100 || data.rightWord.length > 100) throw Error('Invalid words.');
      const record = {version: 1, reviewed: true, reviewer: 'Saksham Rupakheti (user-submitted)', reviewTimeUtc: new Date().toISOString(),
        source: {path: 'data/transcription-smoke/english.wav', sha256, sampleRate, sampleCount: samples.length, sourceOffsetSample: 0},
        provenance: 'Human review of original PCM/audio; initial markers proposed from digital-zero audit, not independent blind annotation.',
        scope: 'One central gap only; word/phone boundaries away from this gap remain unannotated.',
        verdict: data.verdict, pause: {startSample: data.startSample, endSample: data.endSample, uncertaintySamples: data.uncertaintySamples},
        leftWord: data.leftWord.trim(), rightWord: data.rightWord.trim(), notes: String(data.notes || '').slice(0,4000)};
      await mkdir(new URL('data/e01/', root), {recursive: true});
      await writeFile(output, JSON.stringify(record, null, 2) + '\n');
      res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({saved: true, verdict: record.verdict}));
    }
    res.statusCode = 404; res.end('Not found');
  } catch (e) { res.statusCode = 400; res.end(String(e.message)); }
}).listen(port, '127.0.0.1', () => console.log(`Local human reference review: http://127.0.0.1:${port}/`));
