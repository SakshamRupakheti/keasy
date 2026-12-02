// Development-only harness. Never routed by server.mjs or deployed as a function.
// Exercises the browser UI/audio decoder without recording the user's surroundings.
import http from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(fileURLToPath(new URL('../public/',import.meta.url)));
const fixture=await readFile(new URL('./browser-fixture.js',import.meta.url));
const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
http.createServer(async(req,res)=>{
  for(const h of config.headers[0].headers)res.setHeader(h.key,h.value);
  try{
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(pathname==='/__asr-check'){res.setHeader('Content-Type','text/html');return res.end(await readFile(new URL('./asr-browser.html',import.meta.url)));}
    if(pathname==='/__asr-check.js'){res.setHeader('Content-Type','text/javascript');return res.end(await readFile(new URL('./asr-browser.js',import.meta.url)));}
    if(pathname==='/__asr-results'&&req.method==='POST'){
      if(req.headers.origin!==`http://${req.headers.host}`){res.statusCode=403;return res.end();}
      let body='';for await(const chunk of req){body+=chunk;if(body.length>100000){res.statusCode=413;return res.end();}}
      const result=JSON.parse(body),folder=new URL('../data/local-asr/',import.meta.url);await mkdir(folder,{recursive:true});
      await writeFile(new URL(`${result.case==='60-seconds'?'long':result.case==='jfk'?'jfk':'short'}-${result.cacheOnly?'cached':'initial'}.json`,folder),JSON.stringify(result,null,2));
      return res.end('Saved locally');
    }
    if(pathname==='/__vad-check'){res.setHeader('Content-Type','text/html');return res.end(await readFile(new URL('./vad-browser.html',import.meta.url)));}
    if(pathname==='/__vad-check.js'){res.setHeader('Content-Type','text/javascript');return res.end(await readFile(new URL('./vad-browser.js',import.meta.url)));}
    if(pathname==='/__speech.wav'){res.setHeader('Content-Type','audio/wav');return res.end(await readFile(new URL('../data/transcription-smoke/english.wav',import.meta.url)));}
    if(pathname==='/__jfk.flac'){res.setHeader('Content-Type','audio/flac');return res.end(await readFile(new URL('../data/benchmarks/jfk.flac',import.meta.url)));}
    if(pathname==='/__transcript.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(JSON.parse(await readFile(new URL('../data/transcription-smoke/result.json',import.meta.url),'utf8')).transcription));}
    if(pathname==='/__fixture.js'){res.setHeader('Content-Type','text/javascript');return res.end(fixture);}
    const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(root+path.sep)){res.statusCode=403;return res.end();}
    let content=await readFile(file);
    if(pathname==='/')content=content.toString().replace('<script type="module"','<script src="/__fixture.js"></script><script type="module"').replace('<body>','<body><p role="note" style="padding:12px;background:#ffefbc;color:#222">DEVELOPMENT TEST: synthetic audio. Default speech detection and transcription are mocked; ?realvad=1 uses actual local models. No real microphone or cloud inference.</p>');
    res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.css':'text/css','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(content);
  }catch{res.statusCode=404;res.end('Not found');}
}).listen(Number(process.env.PORT||4174),'127.0.0.1',()=>console.log(`Browser test: http://127.0.0.1:${process.env.PORT||4174}`));
