import test from 'node:test';
import assert from 'node:assert/strict';
import coach from '../api/coach.js';
import transcribe from '../api/transcribe.js';

const session = {mode:'public_speaking',feedback_language:'English',user_goal:'Explain my idea',metrics:{average_pause_s:0.9,max_pause_s:2,speech_rate_wpm:120,fillers:{status:'unknown',count:null},repeats:{status:'unknown',count:null}}};
const feedback = 'You made time for practice. Your average quiet gap was 0.9 s. Replay one gap and decide whether it helped your message.';
async function call(handler, body) {
  const res = {setHeader(){},end(raw){this.body=JSON.parse(raw);}};
  await handler({method:'POST',headers:{host:'keasy.test',origin:'https://keasy.test','content-type':'application/json'},body},res);
  return res;
}
function setup(t, fetcher) {
  for (const [key,value] of Object.entries({CLOUD_ENABLED:'true',OPENROUTER_API_KEY:'test-only',GROQ_API_KEY:'test-only'})) {
    const previous=process.env[key]; process.env[key]=value;
    t.after(()=>{if(previous===undefined)delete process.env[key];else process.env[key]=previous;});
  }
  t.mock.method(globalThis,'fetch',fetcher);
}
test('both APIs refuse missing consent before contacting a provider',async t=>{
  let calls=0; setup(t,async()=>{calls++;throw new Error('unexpected provider call');});
  for (const handler of [coach,transcribe]) assert.equal((await call(handler,{session,consent:false})).statusCode,400);
  assert.equal(calls,0);
});
test('coaching sends only validated summary and returns grounded feedback',async t=>{
  setup(t,async(url,options)=>{
    assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
    const payload=JSON.parse(options.body), summary=JSON.parse(payload.messages[1].content);
    assert.equal(summary.transcript,undefined);
    assert.equal(summary.personal_target,null);
    assert.equal(payload.provider.data_collection,'deny');
    return Response.json({choices:[{message:{content:feedback}}]});
  });
  const res=await call(coach,{consent:true,session:{...session,transcript:'Private text',personal_target:500}});
  assert.equal(res.statusCode,200); assert.equal(res.body.feedback,feedback); assert.equal(res.body.fine_tuned,false);
});
test('invalid coaching retries once then reports failure without fabricated feedback',async t=>{
  let calls=0;setup(t,async()=>{calls++;return Response.json({choices:[{message:{content:feedback.replace('0.9','0.6')}}]});});
  const res=await call(coach,{consent:true,session});
  assert.equal(res.statusCode,502);assert.equal(calls,2);assert.equal(res.body.feedback,undefined);
});
test('provider authorization and usage errors are sanitized',async t=>{
  let status=401;setup(t,async()=>new Response('private provider diagnostic',{status}));
  const unauthorized=await call(coach,{consent:true,session});
  assert.equal(unauthorized.statusCode,503);assert.doesNotMatch(unauthorized.body.error,/private provider/);
  status=429;assert.equal((await call(coach,{consent:true,session})).statusCode,429);
});
test('transcription validates MIME and forwards audio with multilingual model',async t=>{
  let calls=0;setup(t,async(url,options)=>{
    calls++;assert.equal(url,'https://api.groq.com/openai/v1/audio/transcriptions');
    assert.equal(options.body.get('model'),'whisper-large-v3');assert.equal(options.body.get('language'),null);
    assert.equal(options.body.get('file').name,'recording.wav');
    return Response.json({text:'Hello मेरा project',words:[]});
  });
  const audio=Buffer.from('synthetic test bytes').toString('base64');
  assert.equal((await call(transcribe,{consent:true,audio,mime:'text/html'})).statusCode,415);assert.equal(calls,0);
  const res=await call(transcribe,{consent:true,audio,mime:'audio/wav'});
  assert.equal(res.statusCode,200);assert.equal(res.body.text,'Hello मेरा project');assert.equal(calls,1);
});

test('transcription passes chosen language but leaves Hinglish multilingual',async t=>{
  const languages=[];setup(t,async(url,options)=>{languages.push(options.body.get('language'));assert.equal(options.body.get('timestamp_granularities[]'),'word');return Response.json({text:'hello',words:[{word:'hello',start:0,end:1}]});});
  for(const language of ['English','Hindi','Hinglish'])assert.equal((await call(transcribe,{consent:true,audio:'YQ==',mime:'audio/wav',language})).statusCode,200);
  assert.deepEqual(languages,['en','hi',null]);
  assert.equal((await call(transcribe,{consent:true,audio:'YQ==',mime:'audio/wav',language:'invalid'})).statusCode,400);
});
