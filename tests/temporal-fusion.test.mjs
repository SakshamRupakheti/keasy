import test from 'node:test';
import assert from 'node:assert/strict';
import {createTimeline,sampleAt,mapSample} from '../public/timeline.js';
import {fusePauses} from '../public/fusion.js';
import {analyzeSamples,buildReport} from '../public/metrics.js';
import {applySpeechDetection} from '../public/speech.js';
import {fixture,fusionCases} from './ktfe-fixtures.mjs';
const report=f=>buildReport(applySpeechDetection(analyzeSamples(f.samples,f.sampleRate),f.speech),f.text,f.words);

for(const input of fusionCases)test(`KTFE: ${input.name}`,()=>{
  const r=report(fixture(input));assert.equal(r.pauses.length,input.expected.length);
  r.pauses.forEach((p,i)=>{
    const pair=input.expected[i];
    assert.deepEqual(p.afterIndex===null?null:[p.association.beforeIndex,p.afterIndex],pair);
    assert.equal(p.association.endSample-p.association.startSample,Math.round((input.speech[i+1][0]-input.speech[i][1])*r.timeline.sampleRate));
    if(pair){assert.equal(p.beforeWord,input.words[pair[0]].word);assert.equal(p.afterWord,input.words[pair[1]].word);}
  });
  if(input.name==='touching timestamps'){
    assert.equal(r.pauses[0].approximate,true);assert.equal(r.words[0].end,1.2);assert.equal(r.pauses[0].wordGap.duration,0);
    const strict=fusePauses(r.timeline,r.pauses,r.words,{allowTouching:false});assert.equal(strict[0].status,'unresolved');
  }
});
test('KTFE: absolute mapping avoids cumulative drift across resampling and chunks',()=>{
  const t=createTimeline(44100,44100*120);let maximum=0;
  for(let i=0;i<3750;i++){
    const source=i*512,actual=mapSample(t,source,16000);
    maximum=Math.max(maximum,Math.abs(actual-source*44100/16000));
    // A 32-second chunk boundary is exact in both sample rates.
    const chunk=Math.floor(source/(16000*32))*32;
    assert.equal(mapSample(t,source-chunk*16000,16000,chunk*44100),actual);
  }
  assert.ok(maximum<=.5);
  assert.equal(sampleAt(t,120),t.sampleCount);
  assert.throws(()=>sampleAt(t,121));assert.throws(()=>mapSample(t,NaN,16000));
});
test('KTFE: processing delays and quiet/noisy PCM cannot shift an existing time reference',async()=>{
  const input=fusionCases[0],normal=report(fixture(input));
  const pending=Promise.resolve(fixture(input,16000,{gain:.12,noise:.04}));
  await new Promise(resolve=>setTimeout(resolve,12));
  const delayed=report(await pending);
  assert.deepEqual(delayed.pauses,normal.pauses);
  assert.deepEqual(delayed.words,normal.words);
});
test('KTFE: a multiword provider phrase does not claim a specific boundary word',()=>{
  const f=fixture(fusionCases[0]);f.text='Ram is here';f.words=[{word:'Ram is',start:.2,end:1},{word:'here',start:1.6,end:2.5}];
  assert.equal(report(f).pauses[0].beforeWord,null);
});
test('KTFE: sub-sample word durations remain untimed instead of crashing',()=>{
  const f=fixture(fusionCases[0]);f.words=[{word:'Ram',start:.2,end:.20000001},f.words[1]];
  const r=report(f);assert.equal(r.words[0].timingValid,false);assert.equal(r.words[0].timingIssue,'sub_sample_duration');
});
