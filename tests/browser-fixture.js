// Only injected by browser-server.mjs. Data are explicitly synthetic, not speech.
const realVAD=new URLSearchParams(location.search).has('realvad'),NativeWorker=window.Worker;
window.Worker=class{
  constructor(url,options){this.asr=String(url).endsWith('/transcription-worker.js');if(realVAD||(!this.asr&&!String(url).endsWith('/speech-worker.js')))return new NativeWorker(url,options);}
  postMessage(data){queueMicrotask(async()=>{
    if(!this.asr)return this.onmessage?.({data:{intervals:[{start:1,end:2},{start:3,end:4}]}});
    const response=await fetch('/api/transcribe',{body:JSON.stringify({language:data.language})}),result=await response.json();
    this.onmessage?.({data:response.ok?{type:'result',result:{...result,engine:{device:'mock (development test)',inferenceMs:0}}}:{type:'error',message:result.error}});
  });}
  terminate(){}
};
function fixtureWav(){
  const rate=16000,length=rate*5,buffer=new ArrayBuffer(44+length*2),view=new DataView(buffer);
  const text=(at,s)=>[...s].forEach((c,i)=>view.setUint8(at+i,c.charCodeAt(0)));
  text(0,'RIFF');view.setUint32(4,36+length*2,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,length*2,true);
  for(let i=0;i<length;i++){const t=i/rate,active=t>=1&&t<2||t>=3&&t<4;view.setInt16(44+i*2,active?Math.sin(t*440*2*Math.PI)*12000:0,true);}
  return new Blob([buffer],{type:'audio/wav'});
}
Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{
  const context=new AudioContext(),oscillator=context.createOscillator(),gain=context.createGain(),destination=context.createMediaStreamDestination();
  oscillator.connect(gain);gain.connect(destination);oscillator.frequency.value=440;
  const signal=new URLSearchParams(location.search).get('signal');
  for(let second=0;second<125;second++)gain.gain.setValueAtTime(signal==='quiet'?0:signal==='loud'?.15:second%6<3?.08:0,context.currentTime+second);
  oscillator.start();await context.resume();
  const track=destination.stream.getAudioTracks()[0],stop=track.stop.bind(track);
  track.stop=()=>{stop();oscillator.stop();context.close();};
  return destination.stream;
}},configurable:true});
window.MediaRecorder=class extends EventTarget{
  static isTypeSupported(){return true;}
  constructor(){super();this.state='inactive';this.mimeType='audio/wav';}
  start(){this.state='recording';}
  async stop(){this.state='inactive';const blob=realVAD?await(await fetch('/__speech.wav')).blob():fixtureWav();const event=new Event('dataavailable');Object.defineProperty(event,'data',{value:blob});this.dispatchEvent(event);this.dispatchEvent(new Event('stop'));}
};
const realFetch=window.fetch.bind(window);
window.fetch=async(url,options)=>{
  if(url==='/api/status'){const connected=!new URLSearchParams(location.search).has('disconnected');return Response.json({transcription:connected,coaching:connected});}
  if(url==='/api/transcribe'){
    if(realVAD)return realFetch('/__transcript.json');
    if(new URLSearchParams(location.search).has('fail'))return Response.json({error:'Synthetic provider limit reached.'},{status:429});
    const hindi=JSON.parse(options.body).language==='Hindi';
    const result=hindi?{text:'मैं आज आया हूँ',words:[{word:'मैं',start:1,end:1.5},{word:'आज',start:1.5,end:2},{word:'आया',start:3,end:3.5},{word:'हूँ',start:3.5,end:4}]}:{text:'Hello world my friend',words:[{word:'Hello',start:1,end:1.5},{word:'world',start:1.5,end:2},{word:'my',start:3,end:3.5},{word:'friend',start:3.5,end:4}]};
    if(new URLSearchParams(location.search).get('timing')==='partial')result.words[0].end=result.words[0].start;
    return Response.json(result);
  }
  if(url==='/api/coach')return Response.json({feedback:'You made time for practice. Your average quiet pause was 1 s. Replay it and notice where your idea continued.'});
  return realFetch(url,options);
};
