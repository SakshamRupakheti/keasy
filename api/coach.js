import {readFile} from 'node:fs/promises';
import {protect, readJson, providerJson, send, errorResponse} from '../lib/http.mjs';
import {HttpError, validateSession, validFeedback} from '../lib/validation.mjs';
const prompt = readFile(new URL('../prompts/master.txt', import.meta.url), 'utf8');
export default async function handler(req, res) {
  try {
    protect(req);
    if (!process.env.OPENROUTER_API_KEY) throw new HttpError(503, 'Llama coaching is not connected yet.');
    const body = await readJson(req);
    if (body.consent !== true) throw new HttpError(400, 'Consent is required before sending session details.');
    const session = validateSession(body.session);
    const messages = [{role:'system',content:await prompt},{role:'user',content:JSON.stringify(session)}];
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await providerJson('https://openrouter.ai/api/v1/chat/completions', {
        method:'POST', headers:{Authorization:`Bearer ${process.env.OPENROUTER_API_KEY}`,'Content-Type':'application/json'},
        body:JSON.stringify({model:process.env.LLAMA_MODEL || 'meta-llama/llama-3.3-70b-instruct:free', messages, temperature:0.2, max_tokens:450,
          provider:{data_collection:'deny',allow_fallbacks:false}})
      });
      const text = result.choices?.[0]?.message?.content;
      if (validFeedback(text, session)) return send(res,200,{feedback:text.trim(), source:'Llama', fine_tuned:false});
      messages.push({role:'user',content:'Return exactly 3 or 4 short sentences, under 150 words, with only measurements from the session. No headings or lists.'});
    }
    throw new HttpError(502, 'The response did not pass our format and number checks. Please try again.');
  } catch(error) { errorResponse(res,error); }
}
