// Audio-energy activity, not a speech classifier. No audio is played or uploaded.
export function measureLevel(samples, previous={active:false,lastSound:-Infinity}, now=0) {
  let sum=0,peak=0;
  for(const sample of samples){sum+=sample*sample;peak=Math.max(peak,Math.abs(sample));}
  const rms=samples.length?Math.sqrt(sum/samples.length):0;
  const above=rms>(previous.active?0.009:0.015);
  const lastSound=above?now:previous.lastSound;
  const active=above||(previous.active&&now-lastSound<350);
  const level=Math.round(Math.max(0,Math.min(100,(20*Math.log10(Math.max(rms,0.000001))+60)/60*100)));
  return {rms,level,active,lastSound,clipping:peak>=0.98};
}

export function monitorMicrophone(stream,{onFrame,onUnavailable}) {
  let context,source,analyser,frame,closed=false,previous={active:false,lastSound:-Infinity},lastDraw=-Infinity;
  const stop=()=>{
    if(closed)return;closed=true;cancelAnimationFrame(frame);
    source?.disconnect();analyser?.disconnect();
    if(context&&context.state!=='closed')context.close().catch(()=>{});
  };
  try{
    const AudioContext=window.AudioContext||window.webkitAudioContext;
    context=new AudioContext();source=context.createMediaStreamSource(stream);
    analyser=context.createAnalyser();analyser.fftSize=1024;source.connect(analyser);
    const samples=new Float32Array(analyser.fftSize);
    const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
    const draw=now=>{
      if(closed)return;
      if(now-lastDraw>=(reducedMotion.matches?200:65)){
        lastDraw=now;analyser.getFloatTimeDomainData(samples);
        previous=measureLevel(samples,previous,now);onFrame(previous,reducedMotion.matches);
      }
      frame=requestAnimationFrame(draw);
    };
    context.resume().then(()=>{if(!closed)frame=requestAnimationFrame(draw);}).catch(()=>{stop();onUnavailable();});
  }catch{stop();onUnavailable();}
  return stop;
}
