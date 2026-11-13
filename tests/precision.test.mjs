import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSamples,buildReport} from '../public/metrics.js';
import {boundaryLetter} from '../public/letters.js';
import {contextExplanation} from '../public/context.js';

test('a brief loud transient does not hide quiet activity or split its pause',()=>{
  const samples=new Float32Array(5000);samples.fill(.012,1000,2000);samples.fill(.012,3000,4000);samples.fill(.9,2500,2520);
  const result=analyzeSamples(samples,1000);assert.equal(result.gaps.length,1);assert.equal(result.gaps[0].start,2);assert.equal(result.gaps[0].end,3);assert.equal(result.detection.frameSeconds,.01);
});
test('steady low-level noise is not reported as usable speaking activity',()=>{
  const result=analyzeSamples(new Float32Array(3000).fill(.01),1000);assert.equal(result.usable,false);assert.equal(result.average,null);
});
test('pause cutoff changes counts and totals together without changing word rate',()=>{
  const samples=new Float32Array(4000).fill(.2);samples.fill(0,500,900);samples.fill(0,2000,3000);
  const analysis=analyzeSamples(samples,1000),all=buildReport(analysis,'one two three four',[],.3),long=buildReport(analysis,'one two three four',[],.5);
  assert.equal(all.pauseCount,2);assert.equal(all.totalPause,1.4);assert.equal(all.average,.7);
  assert.equal(long.pauseCount,1);assert.equal(long.totalPause,1);assert.equal(long.average,1);assert.equal(all.wpm,long.wpm);
});
test('matched Hindi pause retains exact adjacent words and separate timing evidence',()=>{
  const samples=new Float32Array(4000).fill(.2);samples.fill(0,1500,2200);
  const r=buildReport(analyzeSamples(samples,1000),'मैं आज आया',[{word:'मैं',start:0,end:.7},{word:'आज',start:.8,end:1.48},{word:'आया',start:2.23,end:4}]);
  assert.equal(r.pauses[0].beforeWord,'आज');assert.equal(r.pauses[0].afterWord,'आया');assert.equal(r.pauses[0].duration,.7);assert.ok(Math.abs(r.pauses[0].wordGap.duration-.75)<.001);
});
test('spelling labels do not claim phonetic correctness for silent letters or ambiguous y',()=>{
  assert.equal(boundaryLetter('hour').kind,'consonant');assert.equal(boundaryLetter('make','end').kind,'vowel');assert.equal(boundaryLetter('my','end').kind,'ambiguous');
});
test('Hindi distinguishes independent vowels, consonants, matras, halant, and nasal marks',()=>{
  assert.equal(boundaryLetter('आज').kind,'vowel');assert.equal(boundaryLetter('कल').kind,'consonant');
  assert.equal(boundaryLetter('की','end').kind,'vowel_sign');assert.equal(boundaryLetter('वाक्','end').kind,'halant');
  assert.equal(boundaryLetter('हाँ','end').kind,'mark');assert.equal(boundaryLetter('क़लम').kind,'consonant');
  assert.equal(boundaryLetter('123').kind,'unknown');
  assert.match(contextExplanation('missing_timings','ready','Hindi'),/शब्दों/);
});
