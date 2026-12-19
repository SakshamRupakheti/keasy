import {pipeline, env, WhisperTextStreamer} from './vendor/transformers/transformers.min.js';
import {normalizeWhisper} from './transcription-format.js';

// The onnx-community export lacks cross-attention outputs. This compatible export
// is the one permitted fallback download, still multilingual Whisper Base q8.
const MODEL = 'Xenova/whisper-base';
const REVISION = '64da57285918e20ea79ea5c88eed7197933abaa8';
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = new URL('./vendor/transformers/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
let recognizer;

self.onmessage = async ({data}) => {
  if (data.type === 'dispose') {
    await recognizer?.dispose();
    self.close();
    return;
  }
  let device = data.device;
  const started = performance.now();
  const progress = event => self.postMessage({type:'progress', ...event});
  try {
    if (!(data.samples instanceof Float32Array) || !data.samples.length || data.samples.length > 16000 * 120.5) throw new Error('Use a nonempty recording up to two minutes.');
    // Cached-only mode is also used by the offline acceptance test. No remote fetches.
    env.allowRemoteModels = !data.cacheOnly;
    env.allowLocalModels = !!data.cacheOnly;
    if (!recognizer) {
      // WebGPU q8 produced corrupted text in the acceptance test on this laptop.
      // Use the verified WASM path until this exact export/backend passes parity.
      // Explicit WebGPU remains available only to the development acceptance harness.
      if (device === 'auto') device = 'wasm';
      recognizer = await pipeline('automatic-speech-recognition', MODEL, {
        revision:REVISION, dtype:'q8', device, progress_callback:progress,
        local_files_only:!!data.cacheOnly,
      });
      if (!recognizer.model.sessions.decoder_model_merged.outputNames.some(name=>name.startsWith('cross_attentions'))) {
        throw new Error('This model export cannot produce word timestamps (missing cross-attention outputs).');
      }
    }
    const loaded = performance.now();
    progress({status:'ready', device});
    let tokens = 0, lastUpdate = 0;
    const streamer = new WhisperTextStreamer(recognizer.tokenizer, {
      skip_prompt:true, skip_special_tokens:true, callback_function:()=>{},
      token_callback_function:() => {
        tokens++;
        const now = performance.now();
        if (now - lastUpdate > 500) {lastUpdate = now; progress({status:'generating', tokens, seconds:Math.round((now-loaded)/1000)});}
      },
    });
    // Library overlap/LCS merging collapsed repeated phrases in the 60 s test.
    // Consecutive 30 s windows cover every sample exactly once. Keep source times
    // and add an absolute sample-derived offset; never merge identical text.
    const parts=[],windowSamples=30*16000;
    for(let start=0;start<data.samples.length;start+=windowSamples){
      const output = await recognizer(data.samples.subarray(start,start+windowSamples), {
        return_timestamps:'word', chunk_length_s:0,
        task:'transcribe', ...(data.language === 'Hindi' ? {language:'hindi'} : data.language === 'English' ? {language:'english'} : {}),
        streamer,
      });
      parts.push(normalizeWhisper(output,start/16000));
    }
    const result={text:parts.map(p=>p.text).join(' ').trim(),words:parts.flatMap(p=>p.words)};
    const response={...result, engine:{
      model:MODEL, revision:REVISION, dtype:'q8', device, sourceSampleRate:16000, sourceOffset:0,
      windowSeconds:30,windowCount:parts.length,
      loadMs:Math.round(loaded-started), inferenceMs:Math.round(performance.now()-loaded),
      inputBytes:data.samples.byteLength, timedEntries:result.words.filter(w=>w.start!==null&&w.end!==null).length,
      // This is JS heap only when exposed, never a claim about total WASM/GPU memory.
      jsHeapBytes:performance.memory?.usedJSHeapSize ?? null,
    }};
    await recognizer.dispose();recognizer=null;
    self.postMessage({type:'result', result:response});
  } catch (error) {
    self.postMessage({type:'error', message:error.message, device});
  }
};
