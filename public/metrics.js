// Quiet intervals are an energy-based estimate, never a speech-block detector.
export const MIN_GAP = 0.3;
export function analyzeSamples(samples, sampleRate) {
  if (!samples.length || sampleRate <= 0) throw new Error('Audio could not be decoded.');
  const hop = Math.max(1, Math.round(sampleRate * 0.02));
  const frames = [];
  for (let start = 0; start < samples.length; start += hop) {
    let sum = 0;
    const end = Math.min(start + hop, samples.length);
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    frames.push(Math.sqrt(sum / (end - start)));
  }
  const peak = Math.max(...frames);
  const threshold = Math.max(0.008, peak * 0.08);
  const first = frames.findIndex(v => v > threshold);
  const last = frames.findLastIndex(v => v > threshold);
  const duration = samples.length / sampleRate;
  const peakCount = Math.min(180, frames.length);
  const peaks = Array.from({length: peakCount}, (_, i) => {
    const from = Math.floor(i * frames.length / peakCount);
    const to = Math.max(from + 1, Math.floor((i + 1) * frames.length / peakCount));
    return Math.max(...frames.slice(from, to));
  });
  if (first < 0) return {duration, span: null, gaps: [], average: null, maximum: null, peaks, usable: false};
  const gaps = [];
  let quietStart = null;
  for (let i = first; i <= last; i++) {
    if (frames[i] <= threshold && quietStart === null) quietStart = i;
    if (frames[i] > threshold && quietStart !== null) {
      const length = (i - quietStart) * hop / sampleRate;
      if (length >= MIN_GAP) gaps.push({start: quietStart * hop / sampleRate, end: i * hop / sampleRate, duration: length});
      quietStart = null;
    }
  }
  return {duration, start:first * hop / sampleRate, end:Math.min(duration,(last + 1) * hop / sampleRate), span: (last - first + 1) * hop / sampleRate, gaps,
    average: gaps.length ? gaps.reduce((n, g) => n + g.duration, 0) / gaps.length : null,
    maximum: gaps.length ? Math.max(...gaps.map(g => g.duration)) : null, peaks, usable: true};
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
  if (!Array.isArray(words) || !words.length || !Number.isFinite(duration)) return [];
  let previousEnd=0;
  for (const word of words) {
    if (typeof word.word !== 'string' || !word.word.trim() || !Number.isFinite(word.start) ||
        !Number.isFinite(word.end) || word.start < 0 || word.end <= word.start ||
        word.end > duration + 0.05 || word.start < previousEnd - 0.05) return [];
    previousEnd=word.end;
  }
  return words.map(w=>({word:w.word.trim(),start:w.start,end:Math.min(duration,w.end)}));
}

export function buildReport(analysis, transcript='', rawWords=[]) {
  const words=validateWordTimings(rawWords,analysis.duration);
  const count=transcript.trim() ? countWords(transcript) : null;
  const tokens=text=>[...new Intl.Segmenter('hi',{granularity:'word'}).segment(text.normalize('NFC'))].filter(s=>s.isWordLike).map(s=>s.segment.toLocaleLowerCase()).join('|');
  // Partial provider alignments cannot label the full transcript or define its pace.
  const aligned=Boolean(words.length && count && tokens(words.map(w=>w.word).join(' '))===tokens(transcript));
  const alignmentReason=aligned?null:!count?'no_transcript':!Array.isArray(rawWords)||!rawWords.length?'missing_timings':!words.length?'invalid_timings':'transcript_mismatch';
  const timedWords=aligned ? words : [];
  const span=analysis.usable ? (aligned ? words.at(-1).end-words[0].start : analysis.span) : null;
  const totalPause=analysis.gaps.reduce((sum,g)=>sum+g.duration,0);
  const pauses=analysis.gaps.map(g=>{
    const overlaps=timedWords.some(w=>w.start < g.end-0.08 && w.end > g.start+0.08);
    const before=timedWords.findLastIndex(w=>w.end <= g.start+0.08);
    const after=timedWords.findIndex(w=>w.start >= g.end-0.08);
    const matched=!overlaps && before>=0 && after===before+1;
    return {...g,before:matched?timedWords.slice(Math.max(0,before-2),before+1).map(w=>w.word).join(' '):null,
      after:matched?timedWords.slice(after,after+3).map(w=>w.word).join(' '):null,
      afterIndex:matched?after:null,contextReason:matched?null:alignmentReason||(overlaps?'overlap':'outside_words')};
  });
  const candidates=transcript.trim()?findCandidates(transcript):[];
  return {wordCount:count,words:timedWords,aligned,alignmentReason,span,
    rateBasis:aligned?'first to last timed word':'first to last detected audio activity',
    wps:count && span?rounded(count/span):null,wpm:count && span?Math.round(count*60/span):null,
    pauses,pauseCount:analysis.usable?pauses.length:null,totalPause:analysis.usable?rounded(totalPause):null,
    average:rounded(analysis.average),maximum:rounded(analysis.maximum),
    pauseShare:analysis.usable&&analysis.span?rounded(totalPause/analysis.span*100):null,
    fillers:transcript.trim()?candidates.filter(c=>c.type==='filler').length:null,
    repeats:transcript.trim()?candidates.filter(c=>c.type==='repeat').length:null,
    candidates};
}
