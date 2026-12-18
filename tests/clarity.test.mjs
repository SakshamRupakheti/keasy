import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {clarity,validate} from '../lib/clarity.mjs';

const valid={timeline:{sampleRate:48000,sampleCount:48000},speech:[{start:0,end:.5}],
  reference:{source:'script',text:'ship',confirmed:true},interference:false};

test('PCM length is checked against the original timeline, including resampling rounding',()=>{
  assert.equal(validate(valid,64000),true);
  assert.equal(validate(valid,64004),true);
  assert.equal(validate(valid,64008),false);
  assert.equal(validate({...valid,speech:[{start:0,end:2}]},64000),false);
  assert.equal(validate({...valid,reference:{...valid.reference,confirmed:'yes'}},64000),false);
  assert.equal(validate({...valid,reference:{...valid.reference,text:'a'.repeat(3001)}},64000),false);
});
test('local worker rejects cross-origin and unsafe requests without starting inference',async t=>{
  const server=createServer(clarity);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  for(const headers of [{},{origin:'https://example.org','content-type':'application/octet-stream'},
    {origin,'content-type':'text/plain'}]){
    const res=await fetch(origin,{method:'POST',headers,body:'test'});
    assert.equal(res.status,403);
  }
});
