import {createLocalTranscriber} from '/transcription.js';
import {transcriptionProgress} from '/transcription-format.js';
import {detectSpeech,applySpeechDetection} from '/speech.js';
import {analyzeSamples,buildReport} from '/metrics.js';
const $=id=>document.getElementById(id),asr=createLocalTranscriber();
$('cancel').onclick=()=>asr.dispose();
$('run').onclick=async()=>{
  $('run').disabled=true;$('result').textContent='';
  let ticks=0;const heartbeat=setInterval(()=>ticks++,100);
  try{
    const isJfk=$('sample').value==='jfk';
    const context=new AudioContext(),decoded=await context.decodeAudioData(await(await fetch(isJfk?'/__jfk.flac':'/__speech.wav')).arrayBuffer());await context.close();
    const long=$('sample').value==='long',rate=decoded.sampleRate;
    const original=new Float32Array(long?rate*60:decoded.length);
    const fixture=decoded.getChannelData(0);
    if(long){for(let at=0;at+fixture.length<original.length;at+=rate*7.5)original.set(fixture,at);}
    else original.set(fixture);
    const offline=new OfflineAudioContext(1,Math.ceil(original.length/rate*16000),16000),buffer=offline.createBuffer(1,original.length,rate);
    buffer.copyToChannel(original,0);const source=offline.createBufferSource();source.buffer=buffer;source.connect(offline.destination);source.start();
    const pcm=(await offline.startRendering()).getChannelData(0);
    $('progress').textContent='Running real Silero…';
    const speech=await detectSpeech(pcm),analysis=applySpeechDetection(analyzeSamples(original,rate),speech);
    const start=performance.now();
    const recognized=await asr.transcribe(pcm,{device:$('backend').value,cacheOnly:$('offline').checked,onProgress:event=>$('progress').textContent=transcriptionProgress(event)});
    const report=buildReport(analysis,recognized.text,recognized.words);
    const result={case:long?'60-seconds':isJfk?'jfk':'original',cacheOnly:$('offline').checked,wallMs:Math.round(performance.now()-start),uiHeartbeatTicks:ticks,duration:original.length/rate,engine:recognized.engine,transcript:recognized.text,rawWords:recognized.words,
      wordCount:report.wordCount,wpm:report.wpm,wps:report.wps,span:report.span,timingDiagnostics:report.timingDiagnostics,
      pauses:report.pauses.map(p=>({start:p.start,end:p.end,duration:p.duration,before:p.beforeWord,after:p.afterWord,status:p.association.status})),
      passed:report.pauses.some(p=>isJfk?!!p.beforeWord&&!!p.afterWord:
        p.beforeWord?.toLowerCase()==='test'&&p.afterWord?.toLowerCase()==='after'||long&&p.beforeWord?.toLowerCase()==='speaking'&&p.afterWord?.toLowerCase()==='this'),
    };
    $('result').textContent=JSON.stringify(result,null,2);$('progress').textContent='Finished';
    await fetch('/__asr-results',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(result)});
  }catch(error){$('progress').textContent='Failed: '+error.message;$('result').textContent=error.stack;}
  finally{clearInterval(heartbeat);$('run').disabled=false;}
};
