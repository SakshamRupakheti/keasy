import {detectSpeech,applySpeechDetection} from '/speech.js';
import {analyzeSamples} from '/metrics.js';
document.getElementById('run').onclick=async()=>{
  const result=document.getElementById('result');result.textContent='Running…';
  try{
    const sample=document.getElementById('sample').value;
    const audio=await(await fetch(sample==='jfk'?'/__jfk.flac':'/__speech.wav')).arrayBuffer(),context=new AudioContext();
    const decoded=await context.decodeAudioData(audio);await context.close();
    const offline=new OfflineAudioContext(1,Math.ceil(decoded.duration*16000),16000),source=offline.createBufferSource();source.buffer=decoded;source.connect(offline.destination);source.start();
    const buffer=await offline.startRendering(),samples=buffer.getChannelData(0),checks=[];
    for(const mode of ['normal','quiet','noise','silence']){
      const input=mode==='normal'?samples:mode==='quiet'?samples.map(v=>v*.12):new Float32Array(samples.length);
      if(mode==='noise'){let seed=123;for(let i=0;i<input.length;i++){seed=(seed*1664525+1013904223)>>>0;input[i]=(seed/4294967296-.5)*.04;}}
      const start=performance.now(),speech=await detectSpeech(input),analysis=applySpeechDetection(analyzeSamples(input,16000),speech);
      checks.push({mode,milliseconds:Math.round(performance.now()-start),speech,gaps:analysis.gaps,usable:analysis.usable});result.textContent=JSON.stringify(checks,null,2);
    }
    const passed=checks[0].usable&&checks[1].usable&&!checks[2].usable&&!checks[3].usable&&(sample==='jfk'||checks[0].gaps.some(g=>g.duration>1)&&checks[1].gaps.some(g=>g.duration>1));
    result.textContent=JSON.stringify({passed,checks},null,2);
  }catch(error){result.textContent=error.stack||error.message;}
};
