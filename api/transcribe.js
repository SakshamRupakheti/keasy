import {protect, readJson, providerJson, send, errorResponse} from '../lib/http.mjs';
import {HttpError} from '../lib/validation.mjs';
export default async function handler(req,res) {
  try {
    protect(req);
    if (!process.env.GROQ_API_KEY) throw new HttpError(503,'Cloud transcription is not connected yet.');
    const body = await readJson(req, 4200000);
    if (body.consent !== true) throw new HttpError(400,'Consent is required before sending audio.');
    if (typeof body.audio !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.audio)) throw new HttpError(400,'Invalid recording.');
    const types = {'audio/webm':'webm','audio/ogg':'ogg','audio/wav':'wav','audio/x-wav':'wav','audio/mpeg':'mp3','audio/mp4':'m4a'};
    const mime = typeof body.mime === 'string' ? body.mime.split(';')[0] : '';
    if (!types[mime]) throw new HttpError(415,'Use a WAV, MP3, M4A, OGG, or WebM recording.');
    const audio = Buffer.from(body.audio,'base64');
    if (!audio.length || audio.length > 3000000) throw new HttpError(413,'Use a recording smaller than 3 MB.');
    const form = new FormData();
    form.set('file',new Blob([audio],{type:mime}),`recording.${types[mime]}`);
    form.set('model','whisper-large-v3'); form.set('response_format','verbose_json');
    form.set('timestamp_granularities[]','word'); form.set('temperature','0');
    const result = await providerJson('https://api.groq.com/openai/v1/audio/transcriptions', {method:'POST',headers:{Authorization:`Bearer ${process.env.GROQ_API_KEY}`},body:form});
    send(res,200,{text:typeof result.text === 'string' ? result.text : '',words:result.words || []});
  } catch(error) {errorResponse(res,error);}
}
