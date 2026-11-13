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
  return {duration, span: (last - first + 1) * hop / sampleRate, gaps,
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
