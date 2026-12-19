// Available only in the loopback development server. No Vercel function or cloud fallback.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import {send} from './http.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const python=root+'data/e01/python/'+(process.platform==='win32'?'Scripts/python.exe':'bin/python');
const ready=()=>[python,root+'data/clarity/cmudict.dict',root+'data/e01/phoneme-model/pytorch_model.bin'].every(p=>existsSync(p));
let busy=false;

export function validate(meta,size){
  const {timeline:t,speech,reference:r,interference}=meta??{};
  if(!Number.isInteger(t?.sampleRate)||t.sampleRate<8000||t.sampleRate>384000||
     !Number.isSafeInteger(t.sampleCount)||t.sampleCount<=0||size<4||size%4||
     Math.abs(size/4-t.sampleCount*16000/t.sampleRate)>1||size>120.5*64000)return false;
  if(!Array.isArray(speech)||speech.length>1500||speech.some(({start,end},i)=>
    !Number.isFinite(start)||!Number.isFinite(end)||start<(speech[i-1]?.end??0)||
    end<=start||end>t.sampleCount/t.sampleRate+1/t.sampleRate))return false;
  return typeof interference==='boolean' && typeof r?.text==='string' && r.text.length<=3000 &&
    typeof r.confirmed==='boolean' && ['script','transcript','manual','retry'].includes(r.source);
}

export async function clarity(req,res){
  if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host))return send(res,403,{error:'Local access only.'});
  if(req.method==='GET')return send(res,200,{available:ready()});
  if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||
      req.headers['content-type']!=='application/octet-stream')return send(res,403,{error:'Use the local app.'});
  if(!ready())return send(res,503,{error:'Set up the local clarity model and dictionary first.'});
  if(busy)return send(res,409,{error:'One sound check is already running.'});
  const chunks=[];
  let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    if(size>8000000)return send(res,413,{error:'Recording too large.'});
    chunks.push(chunk);
  }
  const body=Buffer.concat(chunks),split=body.indexOf(10);
  try{
    if(split<1||split>180000||!validate(JSON.parse(body.subarray(0,split)),size-split-1))throw Error();
  }catch{return send(res,400,{error:'Invalid audio timeline or reference.'});}
  if(busy)return send(res,409,{error:'Sound check busy.'});
  busy=true;
  const child=spawn(python,['-B','-m','clarity.engine'],{
    cwd:root,windowsHide:true,timeout:360000,stdio:['pipe','pipe','ignore'],
    env:{...process.env,HF_HUB_OFFLINE:'1',OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'2'}
  });
  const output=[];
  let bytes=0;
  child.stdout.on('data',part=>{
    bytes+=part.length;
    if(bytes>32000000)child.kill();
    else output.push(part);
  });
  res.once('close',()=>{if(!res.writableEnded)child.kill();});
  child.stdin.on('error',()=>child.kill());
  child.once('error',()=>{}); // close also fires when spawning fails
  child.once('close',code=>{
    busy=false;
    if(res.destroyed)return;
    if(code!==0)return send(res,503,{error:'Local model stopped. Check dependencies or try a shorter take.'});
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(Buffer.concat(output));
  });
  child.stdin.end(body);
}
