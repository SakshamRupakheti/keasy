import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeWhisper} from '../public/transcription-format.js';
import {createLocalTranscriber} from '../public/transcription.js';

test('Whisper normalization preserves repeated occurrences, global offsets and unknown times',()=>{
  const result=normalizeWhisper({text:' I I फिर',chunks:[{text:' I',timestamp:[29.1,29.4]},{text:' I',timestamp:[30.2,30.5]},{text:' फिर',timestamp:[31,null]}]});
  assert.deepEqual(result.words,[{word:'I',start:29.1,end:29.4},{word:'I',start:30.2,end:30.5},{word:'फिर',start:31,end:null}]);
  assert.equal(result.text,'I I फिर');
  assert.equal(normalizeWhisper({text:'words without timing'}).words.length,0);
  const second=normalizeWhisper({text:' I I',chunks:[{text:' I',timestamp:[0,.2]},{text:' I',timestamp:[.7,null]}]},30);
  assert.deepEqual(second.words,[{word:'I',start:30,end:30.2},{word:'I',start:30.7,end:null}]);
});

test('local worker copies untrimmed PCM and terminates after success',async()=>{
  const pcm=new Float32Array([0,.2,0,0,.4,0]);let stopped=0;
  const worker={terminate(){stopped++;},postMessage(data){assert.notEqual(data.samples,pcm);assert.deepEqual(data.samples,pcm);assert.equal(data.language,'Hindi');queueMicrotask(()=>this.onmessage({data:{type:'result',result:{text:'नमस्ते',words:[]}}}));}};
  const client=createLocalTranscriber({workerFactory:()=>worker});
  assert.equal((await client.transcribe(pcm,{language:'Hindi'})).text,'नमस्ते');assert.equal(stopped,1);assert.equal(pcm.length,6);
});

test('WebGPU failure retries once with WASM and preserves cache-only mode',async()=>{
  const attempts=[],stopped=[];
  const client=createLocalTranscriber({workerFactory:()=>({terminate(){stopped.push(true);},postMessage(data){attempts.push(data);queueMicrotask(()=>this.onmessage({data:data.device==='wasm'?{type:'result',result:{text:'okay'}}:{type:'error',device:'webgpu',message:'unsupported operator'}}));}})});
  assert.equal((await client.transcribe(new Float32Array(10),{cacheOnly:true})).text,'okay');
  assert.deepEqual(attempts.map(a=>a.device),['auto','wasm']);assert.ok(attempts.every(a=>a.cacheOnly));assert.equal(stopped.length,2);
});

test('load failure is surfaced, releases the worker and allows a new take',async()=>{
  let tries=0,stopped=0;
  const client=createLocalTranscriber({workerFactory:()=>({terminate(){stopped++;},postMessage(){tries++;queueMicrotask(()=>this.onmessage({data:tries===1?{type:'error',device:'wasm',message:'offline cache missing'}:{type:'result',result:{text:'recovered'}}}));}})});
  await assert.rejects(client.transcribe(new Float32Array(10)),/offline cache missing/);
  assert.equal((await client.transcribe(new Float32Array(10))).text,'recovered');assert.equal(stopped,2);
});

test('timeout and explicit cancellation release resources without automatic retries',async()=>{
  let stopped=0;
  const factory=()=>({terminate(){stopped++;},postMessage(){}});
  const timed=createLocalTranscriber({workerFactory:factory,timeoutMs:5});
  await assert.rejects(timed.transcribe(new Float32Array(10)),/timed out/);
  const cancelled=createLocalTranscriber({workerFactory:factory});const pending=cancelled.transcribe(new Float32Array(10));cancelled.dispose();
  await assert.rejects(pending,/cancelled/);assert.equal(stopped,2);
});
