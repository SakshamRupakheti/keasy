import test from 'node:test';
import assert from 'node:assert/strict';
import {speechIntervals,applySpeechDetection,detectSpeech,SPEECH_FRAME_SECONDS as frame} from '../public/speech.js';
import {reconcileWordChunks} from '../public/word-chunks.js';
import {analyzeSamples,buildReport} from '../public/metrics.js';

test('speech boundaries use the start of quiet, not delayed confirmation or padding',()=>{
  const probabilities=[...Array(5).fill(.01),...Array(20).fill(.9),...Array(20).fill(.01),...Array(20).fill(.9),...Array(5).fill(.01)];
  assert.deepEqual(speechIntervals(probabilities,70*frame),[{start:5*frame,end:25*frame},{start:45*frame,end:65*frame}]);
});
test('short low-probability speech transitions do not split a phrase',()=>{
  const p=[...Array(10).fill(.9),.2,.2,...Array(10).fill(.9)];
  assert.deepEqual(speechIntervals(p,22*frame),[{start:0,end:22*frame}]);
});
test('leading/trailing non-speech and noise never become internal speech pauses',()=>{
  const energy=analyzeSamples(new Float32Array(5000).fill(.1),1000);
  const r=applySpeechDetection(energy,[{start:1,end:2},{start:3,end:4}]);
  assert.equal(r.span,3);assert.deepEqual(r.gaps,[{start:2,end:3,duration:1}]);
  const silent=applySpeechDetection(energy,[]);assert.equal(silent.usable,false);assert.equal(silent.span,null);assert.deepEqual(silent.gaps,[]);
});
test('speech worker is terminated on completion, failure, and timeout',async()=>{
  for(const outcome of ['complete','error','timeout']){
    let terminated=0;
    const workerFactory=()=>({postMessage(){if(outcome==='complete')queueMicrotask(()=>this.onmessage({data:{intervals:[]}}));if(outcome==='error')queueMicrotask(()=>this.onerror());},terminate(){terminated++;}});
    const result=detectSpeech(new Float32Array(1000),{workerFactory,timeoutMs:5});
    if(outcome==='complete')assert.deepEqual(await result,[]);else await assert.rejects(result);
    assert.equal(terminated,1);
  }
});
test('Hindi timestamp fragments rejoin only when their text reconstructs a word',()=>{
  const raw=[{word:'न',start:1,end:1},{word:'मस्ते',start:1,end:1.5},{word:'दोस्त',start:2,end:2.5}];
  const joined=reconcileWordChunks(raw,'नमस्ते दोस्त');
  assert.equal(joined[0].word,'नमस्ते');assert.equal(joined[0].start,1);assert.equal(joined[0].end,1.5);assert.equal(joined[0].sourcePieces,2);
  assert.equal(joined[0].timingUnit,'joined_fragments');
  assert.deepEqual(reconcileWordChunks(raw,'नमस्ते भाई'),raw);
});
test('provider phrases are not split into invented individual word times',()=>{
  const result=reconcileWordChunks([{word:'hello world',start:1,end:2}],'Hello world');
  assert.equal(result.length,1);assert.equal(result[0].timingUnit,'phrase');assert.equal(result[0].start,1);assert.equal(result[0].end,2);
});
test('fragment gaps and backwards timing cannot create a trustworthy merged time',()=>{
  const r=reconcileWordChunks([{word:'न',start:1,end:1.2},{word:'मस्ते',start:2,end:2.5}],'नमस्ते');
  assert.equal(r[0].start,null);assert.equal(r[0].end,null);
});
test('bounded timing drift retains an explicitly approximate word boundary',()=>{
  const analysis=applySpeechDetection(analyzeSamples(new Float32Array(5000).fill(.2),1000),[{start:.1,end:2},{start:3,end:4}]);
  const r=buildReport(analysis,'hello world',[{word:'hello',start:.1,end:2.15},{word:'world',start:2.9,end:4}]);
  assert.equal(r.pauses[0].beforeWord,'hello');assert.equal(r.pauses[0].afterWord,'world');assert.equal(r.pauses[0].approximate,true);
  assert.equal(r.pauses[0].duration,1);assert.equal(r.pauses[0].wordGap.start,2.15);
});
test('large timing disagreement gives nearby text, never a claimed boundary',()=>{
  const analysis=applySpeechDetection(analyzeSamples(new Float32Array(5000).fill(.2),1000),[{start:.1,end:2},{start:3,end:4}]);
  const r=buildReport(analysis,'hello world',[{word:'hello',start:.1,end:2.8},{word:'world',start:3,end:4}]);
  assert.equal(r.pauses[0].beforeWord,null);assert.match(r.pauses[0].nearbyText,/hello/);
});
test('partial text differences retain only mandatory unambiguous sequence matches',()=>{
  const raw=['one','two','three','four'].map((word,i)=>({word,start:i,end:i+.5}));
  const r=reconcileWordChunks(raw,'one new three four');
  assert.equal(r[0].start,0);assert.equal(r[1].start,null);assert.equal(r[2].start,2);assert.equal(r[3].start,3);
});
test('repeated-word ambiguity cannot assign the wrong occurrence a time',()=>{
  const raw=['I','I','think','so'].map((word,i)=>({word,start:i,end:i+.5}));
  const r=reconcileWordChunks(raw,'I think so');
  assert.equal(r[0].start,null);assert.equal(r[1].start,2);assert.equal(r[2].start,3);
});
