// Offline acceptance check, never downloads a recording or contacts a provider.
import {execFileSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import * as ort from 'onnxruntime-web';
import {silero} from '../experiments/e01/run.mjs';
import {clarity} from '../lib/clarity.mjs';
import {resolve} from 'node:path';

const generated=process.argv.includes('--generated');
const meeting=process.argv.includes('--meeting');
const voice=process.argv.find(a=>['en-us','en-gb'].includes(a));
const noisy=process.argv.includes('--noise');
const fixture=meeting?'benchmarks/ami-prefix.wav':voice||(generated?'transcription-smoke/english.wav':'benchmarks/jfk.flac');
let text=meeting?'':generated?JSON.parse(await readFile('data/local-asr/short-cached.json')).transcript:
  'And so my fellow Americans ask not what your country can do for you ask what you can do for your country';
let input;
if(voice){
  const dir=resolve('data/e01/espeak/eSpeak NG');
  const pairs=(await readFile('docs/research/vowels/minimal_pair_prompts.csv','utf8'))
    .trim().split(/[\r\n]+/).slice(1).map(row=>row.split(',').slice(0,2).join(' '));
  assert.equal(pairs.length,24);
  text=pairs.join('. ')+'.';
  input=execFileSync(process.env.ESPEAK||resolve(dir,'espeak-ng.exe'),
    [...(process.env.ESPEAK?[]:['--path='+dir]),'-v',voice,'-s','160','--stdout',text],{maxBuffer:8000000});
}
const bytes=execFileSync(process.env.FFMPEG||'ffmpeg',['-v','error','-i',input?'pipe:0':'data/'+fixture,
  ...(meeting?['-ss','15','-t','30']:[]),'-ar','16000','-ac','1','-f','f32le','-'],{input,maxBuffer:8000000});
const pcm=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
if(noisy){
  let seed=123;
  const amplitude=Math.sqrt(3*pcm.reduce((s,x)=>s+x*x,0)/pcm.length/10);
  for(let i=0;i<pcm.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    pcm[i]+=amplitude*(2*seed/2**32-1);
  }
}
ort.env.wasm.numThreads=1;
const session=await ort.InferenceSession.create(await readFile('public/vendor/silero_vad_v6.onnx'),{executionProviders:['wasm']});
const {activity:speech}=await silero(session,pcm);
await session.release();
const header={timeline:{sampleRate:16000,sampleCount:pcm.length},speech,interference:false,
  reference:{source:meeting?'manual':generated?'transcript':'script',text,confirmed:!generated&&!meeting}};
const server=createServer(clarity);
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
  const origin='http://127.0.0.1:'+server.address().port;
  const res=await fetch(origin+'/local/clarity',{method:'POST',headers:{origin,'content-type':'application/octet-stream'},
    body:Buffer.concat([Buffer.from(JSON.stringify(header)+'\n'),bytes])});
  const report=await res.json();
  assert.equal(res.status,200,report.error);
  const {phones,words,flags,counts,coverage,per,agreement_score,inference_seconds,process_seconds,peak_working_set}=report;
  assert.ok(speech.length && phones.length && report.acoustic_lattice.length);
  assert.ok(phones.every(p=>p.start_sample>=0&&p.end_sample<=pcm.length&&p.alternatives.length));
  if(!meeting)assert.equal(words.flatMap(w=>w.observed_ipa).join(' '),phones.map(p=>p.ipa).join(' '));
  if(generated)assert.equal(agreement_score,null);
  const {observations,events,assessed,aligned_targets}=report.vowels;
  const timed=observations.filter(o=>o.segment);
  assert.ok(timed.length && (meeting?!events.length:events.length) && assessed===0);
  assert.ok(timed.every(({segment:s})=>s.start_sample>=0&&s.end_sample<=pcm.length&&s.end_sample>s.start_sample));
  assert.ok(events.every(e=>e.decision==='withheld'&&!e.suggestion));
  console.log({observed:observations.length,timed:timed.length,complete:timed.filter(o=>
    o.segment.formants_hz.every(Boolean)&&o.segment.f0_hz.every(Boolean)).length,
    clean:timed.filter(o=>!o.issues.length).length,aligned_targets,assessed});
  if(voice)assert.equal(words.length,48);
  const id=(voice||(generated?'generated':'jfk'))+(noisy?'-noise':'');
  if(!meeting)await writeFile('data/clarity/'+id+'-vowel.json',JSON.stringify(report));
  console.log({fixture,intervals:speech.length,phones:phones.length,flags,counts,coverage,per,agreement_score,
    noisy,inference_seconds,process_seconds,peak_working_set});
}finally{server.close();}
