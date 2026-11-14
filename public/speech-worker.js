import * as ort from './vendor/ort.wasm.min.mjs';
import {speechIntervals} from './speech.js';
ort.env.wasm.numThreads=1;
ort.env.wasm.proxy=false;
ort.env.wasm.wasmPaths=new URL('./vendor/',import.meta.url).href;
self.onmessage=async({data})=>{
  let session,state,sr;
  try{
    const samples=data.samples;
    if(!(samples instanceof Float32Array)||!samples.length||samples.length>16000*121)throw new Error('Invalid speech detector input.');
    session=await ort.InferenceSession.create(new URL('./vendor/silero_vad_v6.onnx',import.meta.url).href,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
    state=new ort.Tensor('float32',new Float32Array(256),[2,1,128]);sr=new ort.Tensor('int64',[16000n]);
    const probabilities=[],context=new Float32Array(64);
    for(let offset=0;offset<samples.length;offset+=512){
      const frame=new Float32Array(576);frame.set(context);frame.set(samples.subarray(offset,offset+512),64);
      const input=new ort.Tensor('float32',frame,[1,576]);
      const result=await session.run({input,state,sr});
      probabilities.push(Number(result.output.data[0]));state.dispose();input.dispose();result.output.dispose();state=result.stateN;
      context.set(frame.subarray(512));
      if(probabilities.length%32===0)self.postMessage({progress:Math.min(1,(offset+512)/samples.length)});
    }
    self.postMessage({intervals:speechIntervals(probabilities,samples.length/16000)});
  }catch{self.postMessage({error:'Speech detection is unavailable. Volume-based results are labeled as a fallback.'});}
  finally{state?.dispose();sr?.dispose();await session?.release();}
};
