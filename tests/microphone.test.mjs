import test from 'node:test';
import assert from 'node:assert/strict';
import {measureLevel,monitorMicrophone} from '../public/microphone.js';
import {contextExplanation} from '../public/context.js';

test('meter responds to amplitude and flags silence and clipping',()=>{
  const quiet=measureLevel(new Float32Array(100));
  const normal=measureLevel(new Float32Array(100).fill(.05));
  const loud=measureLevel(new Float32Array(100).fill(1));
  assert.equal(quiet.level,0);assert.equal(quiet.active,false);
  assert.ok(normal.level>quiet.level&&normal.level<loud.level);assert.equal(normal.active,true);
  assert.equal(normal.clipping,false);assert.equal(loud.clipping,true);assert.equal(loud.level,100);
});
test('short quiet gaps do not flicker; sustained quiet resets activity',()=>{
  const sound=measureLevel(new Float32Array(10).fill(.05),undefined,100);
  const brief=measureLevel(new Float32Array(10),sound,200);assert.equal(brief.active,true);
  const quiet=measureLevel(new Float32Array(10),brief,500);assert.equal(quiet.active,false);assert.equal(quiet.level,0);
});
test('meter shutdown cancels animation, disconnects nodes, and closes context exactly once',async t=>{
  let closed=0,disconnected=0,cancelled=0,callback,frames=0;
  const prior={window:globalThis.window,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
  t.after(()=>{for(const [key,value] of Object.entries(prior)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}});
  globalThis.requestAnimationFrame=fn=>{callback=fn;return 1;};globalThis.cancelAnimationFrame=()=>{cancelled++;};
  globalThis.window={matchMedia:()=>({matches:false}),AudioContext:class{
    state='running';
    createMediaStreamSource(){return {connect(){},disconnect(){disconnected++;}};}
    createAnalyser(){return {fftSize:1024,getFloatTimeDomainData(a){a.fill(.1);},disconnect(){disconnected++;}};}
    async resume(){} async close(){closed++;this.state='closed';}
  }};
  const stop=monitorMicrophone({}, {onFrame(){frames++;},onUnavailable(){assert.fail('unexpected failure');}});
  await Promise.resolve();callback(100);assert.equal(frames,1);stop();stop();callback(200);
  assert.equal(frames,1);assert.equal(closed,1);assert.equal(disconnected,2);assert.equal(cancelled,1);
});
test('context explanations distinguish connection, consent, failures, edits, and alignment',()=>{
  assert.match(contextExplanation('no_transcript','disconnected'),/not connected/);
  assert.match(contextExplanation('no_transcript','consent'),/No need to record again/);
  assert.match(contextExplanation('no_transcript','failed'),/Retry/);
  assert.match(contextExplanation('missing_timings','edited'),/Transcript edited/);
  assert.match(contextExplanation('overlap','ready'),/overlaps/);
  assert.match(contextExplanation('invalid_timings','ready'),/none of its word timings/);
});
