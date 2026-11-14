import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSamples,buildReport} from '../public/metrics.js';
import {inspectWordTimings} from '../public/timing.js';
import {transcriptionMessage} from '../public/context.js';
const words=[{word:'Hello',start:1,end:1.5},{word:'world',start:1.5,end:2},{word:'my',start:3,end:3.5},{word:'friend',start:3.5,end:4}];
function audio(){const samples=new Float32Array(5000);samples.fill(.2,1000,2000);samples.fill(.2,3000,4000);return analyzeSamples(samples,1000);}

test('one zero-length word does not erase unrelated pause context or transcript',()=>{
  const input=words.map(w=>({...w}));input[0].end=1;
  const report=buildReport(audio(),'Hello world my friend',input);
  assert.equal(report.aligned,false);assert.equal(report.textAligned,true);
  assert.equal(report.words.length,4);assert.equal(report.words[0].start,null);
  assert.equal(report.words[0].timingIssue,'zero_duration');
  assert.equal(report.timingDiagnostics.usable,3);
  assert.equal(report.pauses[0].beforeWord,'world');assert.equal(report.pauses[0].afterWord,'my');
  assert.equal(report.rateBasis,'first to last detected audio activity');
  assert.match(transcriptionMessage(report),/3 of 4/);
  assert.match(transcriptionMessage(report,'Hindi'),/4 में से 3/);
});
test('an untimed word at a pause is never skipped to invent adjacency',()=>{
  const input=words.map(w=>({...w}));input[1].end=input[1].start;
  const report=buildReport(audio(),'Hello world my friend',input);
  assert.equal(report.pauses[0].beforeWord,null);assert.equal(report.pauses[0].afterIndex,null);
  assert.equal(report.words[1].word,'world');assert.equal(report.words[1].timingValid,false);
  assert.equal(report.rateBasis,'first to last timed word');
});
test('a bad last word preserves valid earlier words and reports its exact failure',()=>{
  const input=words.map(w=>({...w}));input[3].end=8;
  const report=buildReport(audio(),'Hello world my friend',input);
  assert.equal(report.pauses[0].beforeWord,'world');assert.equal(report.words[3].timingIssue,'outside_audio');
  assert.equal(report.timingDiagnostics.usable,3);assert.equal(report.span,3);
});
test('overlapping word pairs are isolated without dropping later valid boundaries',()=>{
  const input=[{word:'Well',start:.5,end:1.2},...words];
  const report=buildReport(audio(),'Well Hello world my friend',input);
  assert.equal(report.timingDiagnostics.issues.overlap_or_order,2);
  assert.equal(report.words[0].timingValid,false);assert.equal(report.words[1].timingValid,false);
  assert.equal(report.pauses[0].beforeWord,'world');assert.equal(report.pauses[0].afterWord,'my');
});
test('malformed timing entries do not throw or acquire invented times',()=>{
  for(const raw of [null,{}, {word:'a',start:NaN,end:1},{word:'a',start:2,end:1},{word:'a',start:-1,end:1}]){
    const result=inspectWordTimings([raw],5);assert.equal(result.validCount,0);assert.equal(result.words[0].start,null);assert.equal(result.words[0].end,null);
  }
  const edge=inspectWordTimings([{word:'a',start:5.01,end:5.03}],5);assert.equal(edge.validCount,0);
  const rounding=inspectWordTimings([{word:'a',start:4.9,end:5.02}],5);assert.equal(rounding.words[0].clippedToAudio,true);assert.equal(rounding.words[0].end,5);
});
test('Hindi partial timing preserves both the script and a usable pause boundary',()=>{
  const input=words.map((w,i)=>({...w,word:['मैं','आज','आया','हूँ'][i]}));input[0].end=1;
  const report=buildReport(audio(),'मैं आज आया हूँ',input);
  assert.equal(report.pauses[0].beforeWord,'आज');assert.equal(report.pauses[0].afterWord,'आया');assert.equal(report.words[0].word,'मैं');
});
test('short activity close to speech is retained instead of inflating the pause',()=>{
  const samples=new Float32Array(3000);samples.fill(.2,0,1000);samples.fill(.2,1100,1140);samples.fill(.2,2000,3000);
  const result=analyzeSamples(samples,1000);assert.equal(result.gaps.length,1);assert.equal(result.gaps[0].start,1.14);assert.equal(result.gaps[0].duration,.86);
});
