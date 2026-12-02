import {sampleInterval} from './timeline.js';

// A timing association, not a calibrated confidence or a new forced aligner.
// Existing 80/250 ms tolerances are retained; sample precision is not accuracy.
export function fusePauses(timeline,gaps,words,{allowTouching=true}={}) {
  const tolerance=Math.round(.25*timeline.sampleRate),overlapTolerance=Math.round(.08*timeline.sampleRate);
  const timed=words.map(w=>{
    if(!w.timingValid)return null;
    try{return sampleInterval(timeline,w.start,w.end);}catch{return null;}
  });
  const results=gaps.map(g=>{
    const pause=sampleInterval(timeline,g.start,g.end),candidates=[];
    for(let i=0;i<words.length-1;i++){
      const left=timed[i],right=timed[i+1];
      if(!left||!right)continue; // Never skip an untimed transcript token.
      if(words[i].timingUnit==='phrase'||words[i+1].timingUnit==='phrase')continue;
      const leftError=left.endSample-pause.startSample,rightError=right.startSample-pause.endSample;
      if(Math.abs(leftError)>tolerance||Math.abs(rightError)>tolerance)continue;
      // Both words must have support on the proper side of this pause.
      if(left.startSample>=pause.startSample||right.endSample<=pause.endSample)continue;
      const conflicting=timed.some((w,j)=>w&&j!==i&&j!==i+1&&w.startSample<pause.endSample-overlapTolerance&&w.endSample>pause.startSample+overlapTolerance);
      if(conflicting)continue;
      const contained=leftError<=overlapTolerance&&rightError>=-overlapTolerance;
      const intersection=Math.max(0,Math.min(pause.endSample,right.startSample)-Math.max(pause.startSample,left.endSample));
      const positiveGap=right.startSample>left.endSample&&intersection>=Math.min(pause.endSample-pause.startSample,right.startSample-left.endSample)*.5;
      // One controlled refinement: touching/slightly overlapping provider words
      // can straddle a model-detected gap. Keep original times, flag disagreement.
      const touching=allowTouching&&right.startSample<=left.endSample&&leftError>=0&&rightError<=0&&left.startSample<pause.startSample-overlapTolerance&&right.endSample>pause.endSample+overlapTolerance;
      if(contained||positiveGap||touching)candidates.push({beforeIndex:i,afterIndex:i+1,approximate:!contained,wordBoundaryDeltaMs:{before:1000*leftError/timeline.sampleRate,after:1000*rightError/timeline.sampleRate}});
    }
    return {...pause,beforeIndex:null,afterIndex:null,approximate:false,status:'unresolved',reason:candidates.length>1?'ambiguous_candidates':'no_supported_pair',...(candidates.length===1?{...candidates[0],status:candidates[0].approximate?'approximate':'matched',reason:null}:{})};
  });
  // Several acoustic gaps cannot all be the same single inter-word boundary.
  const counts=new Map();
  for(const r of results)if(r.afterIndex!==null)counts.set(r.afterIndex,(counts.get(r.afterIndex)||0)+1);
  return results.map(r=>r.afterIndex!==null&&counts.get(r.afterIndex)>1?{...r,beforeIndex:null,afterIndex:null,approximate:false,status:'unresolved',reason:'reused_word_pair'}:r);
}
