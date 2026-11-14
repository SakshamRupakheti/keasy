import {boundaryLetter} from './letters.js';
import {inspectWordTimings} from './timing.js';
import {reconcileWordChunks} from './word-chunks.js';
// Quiet intervals are an energy-based estimate, never a speech-block detector.
export const MIN_GAP = 0.3;
export function analyzeSamples(samples, sampleRate) {
  if (!samples.length || !Number.isFinite(sampleRate) || sampleRate <= 0) throw new Error('Audio could not be decoded.');
  const hop = Math.max(1, Math.round(sampleRate * 0.01));
  const frames = [];
  for (let start = 0; start < samples.length; start += hop) {
    let sum = 0;
    const end = Math.min(start + hop, samples.length);
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    frames.push(Math.sqrt(sum / (end - start)));
  }
  // Robust levels keep one loud click from masking an otherwise quiet voice.
  const sorted=[...frames].sort((a,b)=>a-b);
  const floor=sorted[Math.floor((sorted.length-1)*0.1)];
  const high=sorted[Math.floor((sorted.length-1)*0.95)];
  const threshold=Math.max(0.002,Math.min(high*0.25,Math.max(high*0.08,floor*2.5)));
  const uncertainFloor=floor>high*0.45;
  const active=frames.map(v=>v>threshold),originalActivity=[...active];
  // Ignore isolated activity under 60 ms when estimating quiet intervals.
  // These intervals can include brief clicks and are not guaranteed silence.
  for(let start=0;start<active.length;){
    if(!active[start]){start++;continue;}
    let end=start+1;while(end<active.length&&active[end])end++;
    const isolation=Math.ceil(0.15*sampleRate/hop);
    const isolated=!originalActivity.slice(Math.max(0,start-isolation),start).some(Boolean)&&!originalActivity.slice(end,end+isolation).some(Boolean);
    if((end-start)*hop/sampleRate<0.06&&isolated)active.fill(false,start,end);
    start=end;
  }
  if(uncertainFloor&&high<0.025)active.fill(false);
  const first = active.indexOf(true);
  const last = active.lastIndexOf(true);
  const duration = samples.length / sampleRate;
  const peakCount = Math.min(180, frames.length);
  const peaks = Array.from({length: peakCount}, (_, i) => {
    const from = Math.floor(i * frames.length / peakCount);
    const to = Math.max(from + 1, Math.floor((i + 1) * frames.length / peakCount));
    return Math.max(...frames.slice(from, to));
  });
  const detection={frameSeconds:hop/sampleRate,minimumPause:MIN_GAP,threshold,noiseFloor:floor,uncertainFloor,method:'robust-energy-v3'};
  if (first < 0) return {duration, span: null, gaps: [], average: null, maximum: null, peaks, usable: false,detection};
  const gaps = [];
  let quietStart = null;
  for (let i = first; i <= last; i++) {
    if (!active[i] && quietStart === null) quietStart = i;
    if (active[i] && quietStart !== null) {
      const length = (i - quietStart) * hop / sampleRate;
      if (length+1e-9 >= MIN_GAP) gaps.push({start: quietStart * hop / sampleRate, end: i * hop / sampleRate, duration: length});
      quietStart = null;
    }
  }
  return {duration, start:first * hop / sampleRate, end:Math.min(duration,(last + 1) * hop / sampleRate), span: (last - first + 1) * hop / sampleRate, gaps,
    average: gaps.length ? gaps.reduce((n, g) => n + g.duration, 0) / gaps.length : null,
    maximum: gaps.length ? Math.max(...gaps.map(g => g.duration)) : null, peaks, usable: true,detection};
}
export function countWords(text) {
  return [...new Intl.Segmenter('hi', {granularity: 'word'}).segment(text)].filter(x => x.isWordLike).length;
}
export function findCandidates(text) {
  const words = [...text.matchAll(/[\p{L}\p{M}]+/gu)].map(m => ({text: m[0], index: m.index}));
  const candidates = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i].text.toLocaleLowerCase();
    if (['um', 'uh', 'erm', 'हम्म'].includes(word)) candidates.push({...words[i], type: 'filler'});
    if (i && word === words[i - 1].text.toLocaleLowerCase()) candidates.push({...words[i], type: 'repeat'});
  }
  return candidates;
}
export const rounded = value => value === null ? null : Math.round(value * 100) / 100;

// Keep provider timestamps as estimates. Never invent timing for missing words.
export function validateWordTimings(words, duration) {
  const checked=inspectWordTimings(words,duration);
  return checked.validCount===checked.words.length?checked.words.map(({word,start,end})=>({word,start,end})):[];
}

export function buildReport(analysis, transcript='', rawWords=[],minimumPause=MIN_GAP) {
  if(![0.3,0.5,1].includes(minimumPause))throw new Error('Unsupported pause threshold.');
  const reconciled=reconcileWordChunks(rawWords,transcript);
  const timing=inspectWordTimings(reconciled,analysis.duration),words=timing.words;
  const count=transcript.trim() ? countWords(transcript) : null;
  const tokens=text=>[...new Intl.Segmenter('hi',{granularity:'word'}).segment(text.normalize('NFC'))].filter(s=>s.isWordLike).map(s=>s.segment.toLocaleLowerCase()).join('|');
  // Match the full text while retaining unavailable timings as explicit gaps.
  const textAligned=Boolean(words.length && count && tokens(words.map(w=>w.word).join(' '))===tokens(transcript));
  const aligned=textAligned&&timing.validCount===words.length;
  const alignmentReason=aligned?null:!count?'no_transcript':!words.length?'missing_timings':!textAligned?'transcript_mismatch':timing.validCount?'partial_timings':'invalid_timings';
  const timedWords=textAligned?words:[];
  const timedSpan=textAligned&&words[0]?.timingValid&&words.at(-1)?.timingValid&&words.at(-1).end>words[0].start;
  const span=analysis.usable ? (timedSpan ? words.at(-1).end-words[0].start : analysis.span) : null;
  const gaps=analysis.gaps.filter(g=>g.duration+1e-9>=minimumPause);
  const totalPause=gaps.reduce((sum,g)=>sum+g.duration,0);
  const pauses=gaps.map(g=>{
    const overlaps=timedWords.some(w=>w.timingValid&&w.start < g.end-0.08 && w.end > g.start+0.08);
    let before=timedWords.findLastIndex(w=>w.timingValid&&w.end <= g.start+0.08);
    let after=timedWords.findIndex(w=>w.timingValid&&w.start >= g.end-0.08);
    let matched=!overlaps && before>=0 && after===before+1,approximate=false;
    if(!matched){
      const candidates=[];
      for(let i=0;i<timedWords.length-1;i++){
        const left=timedWords[i],right=timedWords[i+1];
        if(!left.timingValid||!right.timingValid||right.start<=left.end)continue;
        const intersection=Math.max(0,Math.min(g.end,right.start)-Math.max(g.start,left.end));
        if(Math.abs(left.end-g.start)<=0.25&&Math.abs(right.start-g.end)<=0.25&&intersection>=Math.min(g.duration,right.start-left.end)*0.5)candidates.push(i);
      }
      if(candidates.length===1){before=candidates[0];after=before+1;matched=true;approximate=true;}
    }
    const nearbyIndex=timedWords.findIndex(w=>w.timingValid&&w.end>=g.start&&w.start<=g.end+1);
    const nearbyText=!matched&&nearbyIndex>=0?timedWords.slice(Math.max(0,nearbyIndex-2),nearbyIndex+3).map(w=>w.word).join(' '):null;
    return {...g,before:matched?timedWords.slice(Math.max(0,before-2),before+1).map(w=>w.word).join(' '):null,
      after:matched?timedWords.slice(after,after+3).map(w=>w.word).join(' '):null,
      beforeWord:matched?timedWords[before].word:null,afterWord:matched?timedWords[after].word:null,
      boundarySpelling:matched?{before:boundaryLetter(timedWords[before].word,'end'),after:boundaryLetter(timedWords[after].word,'start'),basis:'written characters, not identified speech sounds'}:null,
      wordGap:matched?{start:timedWords[before].end,end:timedWords[after].start,duration:timedWords[after].start-timedWords[before].end}:null,
      overlappingWords:overlaps?timedWords.filter(w=>w.timingValid&&w.start<g.end-0.08&&w.end>g.start+0.08).map(w=>w.word):[],
      approximate,nearbyText,afterIndex:matched?after:null,contextReason:matched?null:alignmentReason||(overlaps?'overlap':'outside_words')};
  });
  const candidates=transcript.trim()?findCandidates(transcript):[];
  return {wordCount:count,words:timedWords,aligned,textAligned,alignmentReason,span,activitySpan:analysis.span,minimumPause,detection:analysis.detection,speechSegments:analysis.speech||null,
    timingDiagnostics:{total:words.length,usable:textAligned?timing.validCount:0,issues:timing.issues,textMatches:textAligned,sourceEntries:Array.isArray(rawWords)?rawWords.length:0,joinedWords:reconciled.filter(w=>w?.timingUnit==='joined_fragments').length},
    rateBasis:timedSpan?'first to last timed word':'first to last detected audio activity',
    wps:count && span?rounded(count/span):null,wpm:count && span?Math.round(count*60/span):null,
    pauses,pauseCount:analysis.usable?pauses.length:null,totalPause:analysis.usable?rounded(totalPause):null,
    average:gaps.length?rounded(totalPause/gaps.length):null,maximum:gaps.length?rounded(Math.max(...gaps.map(g=>g.duration))):null,
    pauseShare:analysis.usable&&analysis.span?rounded(totalPause/analysis.span*100):null,
    fillers:transcript.trim()?candidates.filter(c=>c.type==='filler').length:null,
    repeats:transcript.trim()?candidates.filter(c=>c.type==='repeat').length:null,
    candidates};
}
