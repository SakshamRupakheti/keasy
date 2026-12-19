// Keep transcript order and individual failures; never invent word boundaries.
export function inspectWordTimings(rawWords, duration, sampleRate=null) {
  if(!Array.isArray(rawWords)||!Number.isFinite(duration)||duration<=0)return {words:[],validCount:0,issues:{}};
  const words=rawWords.map(raw=>{
    const word=typeof raw?.word==='string'?raw.word.trim():'';
    const start=raw?.start,end=raw?.end;
    let timingIssue=null;
    if(!word)timingIssue='missing_word';
    else if(!Number.isFinite(start)||!Number.isFinite(end))timingIssue='missing_time';
    else if(end===start)timingIssue='zero_duration';
    else if(end<start)timingIssue='reversed_time';
    else if(start<0||start>=duration||end>duration+0.05)timingIssue='outside_audio';
    else if(sampleRate&&Math.round(Math.min(duration,end)*sampleRate)<=Math.round(start*sampleRate))timingIssue='sub_sample_duration';
    return {word,start:timingIssue?null:start,end:timingIssue?null:Math.min(duration,end),timingIssue,clippedToAudio:!timingIssue&&end>duration,timingUnit:raw?.timingUnit||'word',sourcePieces:raw?.sourcePieces||1};
  });
  // Check candidates before marking conflicts so one bad pair does not suppress
  // checks on the next pair. Keep both conflicting words visible but untimed.
  const candidates=words.filter(w=>!w.timingIssue);
  for(let i=1;i<candidates.length;i++){
    const previous=candidates[i-1],current=candidates[i];
    if(current.start<previous.start||current.start<previous.end-0.05){
      previous.timingIssue='overlap_or_order';current.timingIssue='overlap_or_order';
    }
  }
  const issues={};
  for(const word of words){
    word.timingValid=!word.timingIssue;
    if(word.timingIssue){issues[word.timingIssue]=(issues[word.timingIssue]||0)+1;word.start=null;word.end=null;}
  }
  return {words,validCount:words.filter(w=>w.timingValid).length,issues};
}
