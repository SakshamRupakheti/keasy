// One worker per take bounds lifetime and frees inference resources after each run.
// Browser Cache Storage keeps the weights; audio is never persisted or uploaded.
export function createLocalTranscriber({workerFactory=()=>new Worker(new URL('./transcription-worker.js',import.meta.url),{type:'module'}),timeoutMs=300000}={}) {
  let active = null;
  function dispose() {active?.cancel();}
  async function transcribe(samples,{language='English',onProgress=()=>{},device='auto',cacheOnly=false}={}) {
    if(active)throw new Error('Local transcription is already running.');
    async function attempt(backend) {
      return new Promise((resolve,reject)=>{
        let worker, timer, settled=false;
        const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);worker?.terminate();active=null;error?reject(error):resolve(result);};
        try {
          worker=workerFactory();
          active={cancel:()=>finish(new Error('Local transcription cancelled.'))};
          timer=setTimeout(()=>finish(new Error('Local transcription timed out. Your recording is preserved; try a shorter take.')),timeoutMs);
          worker.onerror=()=>finish(new Error('Local speech worker could not run. Check that browser model assets are available.'));
          worker.onmessage=({data})=>{
            if(data.type==='progress')onProgress(data);
            else if(data.type==='result')finish(null,data.result);
            else if(data.type==='error')finish(Object.assign(new Error(data.message),{device:data.device}));
          };
          // Transfer a copy, retaining the same full PCM for retries and Silero.
          const copy=samples.slice();
          worker.postMessage({samples:copy,language,device:backend,cacheOnly},[copy.buffer]);
        }catch(error){finish(error);}
      });
    }
    try{return await attempt(device);}
    catch(error){
      if(error.device!=='webgpu')throw error;
      onProgress({status:'fallback'});
      return attempt('wasm'); // One bounded backend fallback, same q8 model and cache.
    }
  }
  return {transcribe,dispose};
}
