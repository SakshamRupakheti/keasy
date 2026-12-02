import {sampleInterval} from './timeline.js';
export const SPEECH_FRAME_SECONDS=512/16000;

// Hysteresis follows Silero's published speech-probability segmentation method.
// Wait for 100 ms of non-speech, but place the boundary at its start, not at
// the later confirmation frame. Padding is deliberately zero for pause review.
export function speechIntervals(probabilities,duration) {
  if(!Number.isFinite(duration)||duration<=0)throw new Error('Invalid audio duration.');
  const frame=SPEECH_FRAME_SECONDS,intervals=[];
  let start=null,quiet=null;
  for(let i=0;i<probabilities.length;i++){
    const p=probabilities[i],time=i*frame;
    if(!Number.isFinite(p)||p<0||p>1)throw new Error('Invalid speech probabilities.');
    if(p>=0.5){if(start===null)start=time;quiet=null;}
    else if(p<0.35&&start!==null){
      if(quiet===null)quiet=time;
      if(time+frame-quiet>=0.1){if(quiet-start>=0.096)intervals.push({start,end:Math.min(quiet,duration)});start=null;quiet=null;}
    }
  }
  if(start!==null){const end=quiet??duration;if(end-start>=0.096)intervals.push({start,end:Math.min(end,duration)});}
  return intervals;
}

export function applySpeechDetection(energy,intervals) {
  const speech=intervals.filter(s=>s.end>s.start).map(s=>{
    if(!energy.timeline)return s;
    // Resampling rounds up its final frame; trim only that sub-sample tail.
    if(s.end>energy.duration+1/16000)throw new Error('Speech interval exceeds the source audio.');
    const mapped=sampleInterval(energy.timeline,s.start,Math.min(s.end,energy.duration));
    return {start:mapped.start,end:mapped.end};
  }),gaps=[];
  for(let i=1;i<speech.length;i++){
    const start=speech[i-1].end,end=speech[i].start;
    if(end-start+1e-9>=0.3)gaps.push({start,end,duration:end-start});
  }
  const usable=speech.length>0,start=speech[0]?.start,end=speech.at(-1)?.end;
  return {...energy,usable,start,end,span:usable?end-start:null,gaps,speech,hasSignal:energy.peaks.some(p=>p>0.0001),
    average:gaps.length?gaps.reduce((sum,g)=>sum+g.duration,0)/gaps.length:null,
    maximum:gaps.length?Math.max(...gaps.map(g=>g.duration)):null,
    detection:{method:'silero-v6',frameSeconds:SPEECH_FRAME_SECONDS,sourceSampleRate:16000,sourceOffsetSample:0,mapping:'absolute time to nearest decoded-recording sample',minimumPause:0.3,positiveThreshold:0.5,negativeThreshold:0.35,paddingSeconds:0}};
}

export function detectSpeech(samples,{onProgress=()=>{},timeoutMs=90000,workerFactory=()=>new Worker(new URL('./speech-worker.js',import.meta.url),{type:'module'})}={}) {
  return new Promise((resolve,reject)=>{
    let worker,timer,settled=false;
    const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);worker?.terminate();error?reject(error):resolve(result);};
    try{
      worker=workerFactory();timer=setTimeout(()=>finish(new Error('Speech detection timed out.')),timeoutMs);
      worker.onmessage=({data})=>{if(data.error)finish(new Error(data.error));else if(data.intervals)finish(null,data.intervals);else if(Number.isFinite(data.progress))onProgress(data.progress);};
      worker.onerror=()=>finish(new Error('Speech detection could not start.'));
      const copy=samples.slice();worker.postMessage({samples:copy},[copy.buffer]);
    }catch(error){finish(error);}
  });
}
