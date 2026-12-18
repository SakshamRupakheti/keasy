// Offline acceptance check, never downloads a recording or contacts a provider.
import {execFileSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import * as ort from 'onnxruntime-web';
import {silero} from '../experiments/e01/run.mjs';
import {clarity} from '../lib/clarity.mjs';

const generated=process.argv.includes('--generated');
const fixture=generated?'transcription-smoke/english.wav':'benchmarks/jfk.flac';
const text=generated?JSON.parse(await readFile('data/local-asr/short-cached.json')).transcript:
  'And so my fellow Americans ask not what your country can do for you ask what you can do for your country';
const bytes=execFileSync(process.env.FFMPEG||'ffmpeg',['-v','error','-i','data/'+fixture,'-ar','16000','-ac','1','-f','f32le','-']);
const pcm=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
ort.env.wasm.numThreads=1;
const session=await ort.InferenceSession.create(await readFile('public/vendor/silero_vad_v6.onnx'),{executionProviders:['wasm']});
const {activity:speech}=await silero(session,pcm);
await session.release();
const header={timeline:{sampleRate:16000,sampleCount:pcm.length},speech,interference:false,
  reference:{source:generated?'transcript':'script',text,confirmed:!generated}};
const server=createServer(clarity);
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
  const origin='http://127.0.0.1:'+server.address().port;
  const res=await fetch(origin+'/local/clarity',{method:'POST',headers:{origin,'content-type':'application/octet-stream'},
    body:Buffer.concat([Buffer.from(JSON.stringify(header)+'\n'),bytes])});
  const report=await res.json();
  assert.equal(res.status,200,report.error);
  const {phones,words,flags,counts,coverage,per,agreement_score,inference_seconds,process_seconds,peak_working_set}=report;
  assert.ok(speech.length && phones.length && words.length && report.acoustic_lattice.length);
  assert.ok(phones.every(p=>p.start_sample>=0&&p.end_sample<=pcm.length&&p.alternatives.length));
  assert.equal(words.flatMap(w=>w.observed_ipa).join(' '),phones.map(p=>p.ipa).join(' '));
  if(generated)assert.equal(agreement_score,null);
  await writeFile('data/clarity/'+(generated?'generated':'jfk')+'.json',JSON.stringify(report));
  console.log({fixture,intervals:speech.length,phones:phones.length,flags,counts,coverage,per,agreement_score,
    inference_seconds,process_seconds,peak_working_set,first:words[0],firstDifference:words.flatMap(w=>w.mismatches)[0]});
}finally{server.close();}
