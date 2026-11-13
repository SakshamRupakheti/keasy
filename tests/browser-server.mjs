// Development-only harness. Never routed by server.mjs or deployed as a function.
// Exercises the browser UI/audio decoder without recording the user's surroundings.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(fileURLToPath(new URL('../public/',import.meta.url)));
const fixture=await readFile(new URL('./browser-fixture.js',import.meta.url));
http.createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(pathname==='/__fixture.js'){res.setHeader('Content-Type','text/javascript');return res.end(fixture);}
    const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(root+path.sep)){res.statusCode=403;return res.end();}
    let content=await readFile(file);
    if(pathname==='/')content=content.toString().replace('<script type="module"','<script src="/__fixture.js"></script><script type="module"').replace('<body>','<body><p role="note" style="padding:12px;background:#ffefbc;color:#222">DEVELOPMENT TEST: synthetic audio and mocked cloud responses. No microphone or provider calls.</p>');
    res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(content);
  }catch{res.statusCode=404;res.end('Not found');}
}).listen(4174,'127.0.0.1',()=>console.log('Synthetic browser test: http://127.0.0.1:4174'));
