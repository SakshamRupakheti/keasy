import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import status from './api/status.js';
import coach from './api/coach.js';
import transcribe from './api/transcribe.js';
import {send} from './lib/http.mjs';
import {clarity} from './lib/clarity.mjs';
const root = path.resolve(fileURLToPath(new URL('./public/',import.meta.url)));
const config = JSON.parse(await readFile(new URL('./vercel.json',import.meta.url),'utf8'));
const routes = {'/api/status':status,'/api/coach':coach,'/api/transcribe':transcribe,'/local/clarity':clarity};
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.svg':'image/svg+xml','.txt':'text/plain'};
const server = http.createServer(async(req,res)=>{
  for (const h of config.headers[0].headers) res.setHeader(h.key,h.value);
  try {
    const pathname = new URL(req.url,'http://localhost').pathname;
    if (routes[pathname]) return await routes[pathname](req,res);
    if (!['GET','HEAD'].includes(req.method)) return send(res,405,{error:'Method not allowed.'});
    const file = path.resolve(root, '.' + decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) return send(res,403,{error:'Forbidden.'});
    const bytes = await readFile(file);
    res.setHeader('Content-Type',types[path.extname(file)] || 'application/octet-stream');
    res.end(req.method === 'HEAD' ? undefined : bytes);
  } catch { send(res,404,{error:'Page not found.'}); }
});
server.requestTimeout = 60000;
server.listen(Number(process.env.PORT) || 4173,'127.0.0.1',()=>console.log(`keasy: http://127.0.0.1:${server.address().port}`));

