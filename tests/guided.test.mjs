import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSamples,buildReport,validateWordTimings} from '../public/metrics.js';
import {runAutomaticAnalysis} from '../public/session.js';
import {passage,topics} from '../public/practice.js';

function audio(){const samples=new Float32Array(5000);samples.fill(.2,1000,2000);samples.fill(.2,3000,4000);return analyzeSamples(samples,1000);}
const words=[{word:'Hello',start:1,end:1.5},{word:'world',start:1.5,end:2},{word:'my',start:3,end:3.5},{word:'friend',start:3.5,end:4}];
test('pace includes internal pauses but excludes boundary quiet; contexts match both sides',()=>{
  const report=buildReport(audio(),'Hello world my friend',words);
  assert.equal(report.wpm,80);assert.equal(report.wps,1.33);assert.equal(report.span,3);
  assert.equal(report.pauseCount,1);assert.equal(report.totalPause,1);assert.equal(report.pauseShare,33.33);
  assert.equal(report.pauses[0].before,'Hello world');assert.equal(report.pauses[0].after,'my friend');
});
test('no transcript cannot produce words per second, fluency counts, or word context',()=>{
  const report=buildReport(audio());assert.equal(report.wps,null);assert.equal(report.wordCount,null);
  assert.equal(report.fillers,null);assert.equal(report.repeats,null);assert.equal(report.pauses[0].before,null);
});
test('partial transcript mismatches retain only unambiguous word times',()=>{
  const report=buildReport(audio(),'Hello world my colleague',words);
  assert.equal(report.aligned,false);assert.equal(report.words.at(-1).word,'colleague');assert.equal(report.words.at(-1).timingValid,false);
  assert.equal(report.pauses[0].afterWord,'my');
  const edited=buildReport(audio(),'Hello world my colleague',[]);assert.deepEqual(edited.words,[]);assert.equal(edited.pauses[0].after,null);
});
test('invalid, overlapping, and out-of-recording timestamps are not silently repaired',()=>{
  for(const bad of [[{word:'a',start:-1,end:2}],[{word:'a',start:2,end:1}],[{word:'a',start:0,end:8}],[{word:'a',start:NaN,end:2}],[{word:'a',start:0,end:2},{word:'b',start:1,end:3}]])assert.deepEqual(validateWordTimings(bad,5),[]);
});
test('word overlapping an acoustic gap keeps uncertain context unlabeled',()=>{
  const report=buildReport(audio(),'Hello friend',[{word:'Hello',start:1,end:2.5},{word:'friend',start:3,end:4}]);
  assert.equal(report.aligned,true);assert.equal(report.pauses[0].before,null);
});
test('silence and no qualifying gaps remain distinct',()=>{
  const silent=buildReport(analyzeSamples(new Float32Array(1000),1000));assert.equal(silent.pauseCount,null);assert.equal(silent.pauseShare,null);
  const continuous=buildReport(analyzeSamples(new Float32Array(1000).fill(.2),1000),'hello');assert.equal(continuous.pauseCount,0);assert.equal(continuous.totalPause,0);assert.equal(continuous.average,null);
});
test('Hindi timing alignment and Hinglish material preserve language switching',()=>{
  const report=buildReport(audio(),'Hello मेरा project',[{word:'Hello',start:1,end:1.5},{word:'मेरा',start:1.5,end:2},{word:'project',start:3,end:4}]);assert.equal(report.wordCount,3);assert.equal(report.aligned,true);
  for(const language of ['English','Hindi','Hinglish']){assert.ok(passage(language).text.length>150);assert.notEqual(passage(language).text,passage(language,1).text);for(const topic of topics)assert.ok(topic[language]);}
});
test('automatic pipeline shows results before coaching without another user action',async()=>{
  const calls=[];await runAutomaticAnalysis({onStage:s=>calls.push(s),transcribe:async()=>({text:'Hello world',words}),showTranscript:r=>calls.push(r.text),coach:async()=>calls.push('feedback')});
  assert.deepEqual(calls,['transcribing','Hello world','coaching','feedback']);
});
test('optional coaching failure preserves successful transcription',async()=>{
  let rendered=false;const result=await runAutomaticAnalysis({onStage(){},transcribe:async()=>({text:'Hello'}),showTranscript(){rendered=true;},coach:async()=>{throw new Error('Provider limit');}});
  assert.equal(rendered,true);assert.equal(result.coachingError,'Provider limit');
});
test('missing recognized words do not trigger coaching or invented results',async()=>{
  let rendered=false;await assert.rejects(()=>runAutomaticAnalysis({onStage(){},transcribe:async()=>({text:''}),showTranscript(){rendered=true;},coach:async()=>{throw new Error('should not run');}}),/No words/);assert.equal(rendered,false);
});
