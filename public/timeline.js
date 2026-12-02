// The decoded, untrimmed recording is authoritative, not wall-clock time.
export function createTimeline(sampleRate, sampleCount) {
  if(!Number.isInteger(sampleRate)||sampleRate<=0||!Number.isSafeInteger(sampleCount)||sampleCount<=0)throw new Error('Invalid PCM timeline.');
  return {version:1,origin:'decoded-recording',sampleRate,sampleCount};
}

export function sampleAt(timeline, seconds) {
  if(!Number.isFinite(seconds)||seconds<0)throw new Error('Invalid recording time.');
  const sample=Math.round(seconds*timeline.sampleRate);
  if(sample>timeline.sampleCount)throw new Error('Time is outside the recording.');
  return sample;
}

// Chunk offset is in original samples. Map absolute source indices once:
// do not repeatedly add rounded frame lengths (which accumulates drift).
export function mapSample(timeline, sourceSample, sourceRate, offsetSample=0) {
  if(!Number.isSafeInteger(sourceSample)||sourceSample<0||!Number.isInteger(sourceRate)||sourceRate<=0||!Number.isSafeInteger(offsetSample)||offsetSample<0)throw new Error('Invalid source mapping.');
  const sample=offsetSample+Math.round(sourceSample*timeline.sampleRate/sourceRate);
  if(sample>timeline.sampleCount)throw new Error('Mapped sample is outside the recording.');
  return sample;
}

export function sampleInterval(timeline, start, end) {
  const startSample=sampleAt(timeline,start),endSample=sampleAt(timeline,end);
  if(endSample<=startSample)throw new Error('Empty or reversed sample interval.');
  return {startSample,endSample,start:startSample/timeline.sampleRate,end:endSample/timeline.sampleRate,duration:(endSample-startSample)/timeline.sampleRate};
}
