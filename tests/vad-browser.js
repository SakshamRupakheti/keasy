import {detectSpeech,applySpeechDetection} from '/speech.js';
import {analyzeSamples,buildReport} from '/metrics.js';
document.getElementById('run').onclick=async()=>{
  const result=document.getElementById('result');result.textContent='Running…';
  try{
    const sample=document.getElementById('sample').value;
    const audio=await(await fetch(sample==='jfk'?'/__jfk.flac':'/__speech.wav')).arrayBuffer(),context=new AudioContext();
    const decoded=await context.decodeAudioData(audio);await context.close();
    const transcript=sample==='speech'?await(await fetch('/__transcript.json')).json():null;
    const original=new Float32Array(decoded.length);
    for(let channel=0;channel<decoded.numberOfChannels;channel++){const data=decoded.getChannelData(channel);for(let i=0;i<original.length;i++)original[i]+=data[i]/decoded.numberOfChannels;}
    const offline=new OfflineAudioContext(1,Math.ceil(decoded.duration*16000),16000),source=offline.createBufferSource();source.buffer=decoded;source.connect(offline.destination);source.start();
    const buffer=await offline.startRendering(),samples=buffer.getChannelData(0),checks=[];
    for(const mode of ['normal','quiet','noise','silence']){
      const input=mode==='normal'?samples:mode==='quiet'?samples.map(v=>v*.12):new Float32Array(samples.length);
      if(mode==='noise'){let seed=123;for(let i=0;i<input.length;i++){seed=(seed*1664525+1013904223)>>>0;input[i]=(seed/4294967296-.5)*.04;}}
      const start=performance.now(),speech=await detectSpeech(input);
      // Actual VAD uses resampled PCM; fusion uses the decoded recording clock.
      const analysis=applySpeechDetection(analyzeSamples(original,decoded.sampleRate),speech);
      const report=buildReport(analysis,transcript?.text||'',transcript?.words||[]);
      checks.push({mode,milliseconds:Math.round(performance.now()-start),timeline:report.timeline,speech,gaps:report.pauses.map(p=>({start:p.start,end:p.end,duration:p.duration,startSample:p.startSample,endSample:p.endSample,before:p.beforeWord,after:p.afterWord,status:p.association.status})),usable:analysis.usable});result.textContent=JSON.stringify(checks,null,2);
    }
    const passed=checks[0].usable&&checks[1].usable&&!checks[2].usable&&!checks[3].usable&&(sample==='jfk'||checks.slice(0,2).every(c=>c.gaps.some(g=>g.duration>1&&g.before==='test'&&g.after==='After')));
    result.textContent=JSON.stringify({passed,checks},null,2);
  }catch(error){result.textContent=error.stack||error.message;}
};
