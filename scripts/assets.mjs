import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('public/vendor',{recursive:true});
for(const name of ['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'])await copyFile(`node_modules/onnxruntime-web/dist/${name}`,`public/vendor/${name}`);
await copyFile('node_modules/@ricky0123/vad-web/dist/silero_vad_v6.onnx','public/vendor/silero_vad_v6.onnx');

for(const name of ['onnxruntime','vad-and-silero'])await copyFile(`licenses/${name}.txt`,`public/vendor/${name}-LICENSE.txt`);
// Transformers.js bundles its own compatible ORT. Keep it separate from Silero's runtime.
await mkdir('public/vendor/transformers',{recursive:true});
for(const name of ['transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm'])await copyFile(`node_modules/@huggingface/transformers/dist/${name}`,`public/vendor/transformers/${name}`);
await copyFile('node_modules/@huggingface/transformers/LICENSE','public/vendor/transformers/LICENSE.txt');
await copyFile('licenses/whisper.txt','public/vendor/whisper-LICENSE.txt');
await copyFile('licenses/local-transcription.txt','public/vendor/local-transcription.txt');
