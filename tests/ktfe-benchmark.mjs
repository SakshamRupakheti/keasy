import {execFileSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {analyzeSamples,buildReport} from '../public/metrics.js';
import {applySpeechDetection} from '../public/speech.js';
import {createTimeline,mapSample} from '../public/timeline.js';
import {fusionCases,fixture} from './ktfe-fixtures.mjs';
const baselineCommit='f2063d9b2f6c32ba74a28c9948e3a3c5a49cc0fc';
// Load the actual immutable baseline, not a reimplementation of its matcher.
const source=execFileSync('git',['show',baselineCommit+':public/metrics.js'],{encoding:'utf8'}).replace(/from '\.\/(.*?)'/g,(_,file)=>`from '${new URL('../public/'+file,import.meta.url).href}'`);
const baseline=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const totals={baseline:{linked:0,correct:0,falseLinks:0},prototype:{linked:0,correct:0,falseLinks:0}},rows=[],latencies=[];
let pauses=0,linkable=0,durationError=0;
for(const input of fusionCases){
  const f=fixture(input),analysis=applySpeechDetection(analyzeSamples(f.samples,f.sampleRate),f.speech);
  const a=baseline.buildReport(analysis,f.text,f.words),start=performance.now(),b=buildReport(analysis,f.text,f.words);latencies.push(performance.now()-start);
  rows.push({case:input.name,baseline:a.pauses.map(p=>p.afterIndex),prototype:b.pauses.map(p=>p.afterIndex)});
  input.expected.forEach((expected,i)=>{
    pauses++;if(expected)linkable++;
    durationError+=Math.abs(b.pauses[i].duration-(input.speech[i+1][0]-input.speech[i][1]))*1000;
    for(const [name,r] of [['baseline',a],['prototype',b]])if(r.pauses[i].afterIndex!==null){totals[name].linked++;if(expected&&r.pauses[i].afterIndex===expected[1])totals[name].correct++;else totals[name].falseLinks++;}
  });
}
const t=createTimeline(44100,44100*120);let driftSamples=0;
for(let n=0;n<16000*120;n+=512)driftSamples=Math.max(driftSamples,Math.abs(mapSample(t,n,16000)-n*44100/16000));
for(const v of Object.values(totals)){v.unresolvedRate=(pauses-v.linked)/pauses;v.correctOfLinkable=v.correct/linkable;}
latencies.sort((a,b)=>a-b);
console.log(JSON.stringify({baselineCommit,node:process.version,fixtureCount:rows.length,pauses,linkable,totals,durationMAEms:durationError/pauses,maximumMappingDriftMs:driftSamples*1000/44100,associationLatencyMs:{median:latencies[Math.floor(latencies.length/2)],max:latencies.at(-1)},rows,scope:'Synthetic PCM, oracle speech boundaries and supplied transcript. No ASR or VAD accuracy claim.'},null,2));
