// Each non-overlapping window has a known original sample offset. Missing times
// remain unknown. No text deduplication, acoustic snapping or interpolation.
export function normalizeWhisper(output, offsetSeconds=0) {
  if (!output || typeof output.text !== 'string') throw new Error('Local recognition returned no transcript.');
  return {
    text: output.text.trim(),
    words: (output.chunks || []).filter(chunk => typeof chunk.text === 'string' && chunk.text.trim()).map(chunk => ({
      word: chunk.text.trim(),
      start: Number.isFinite(chunk.timestamp?.[0]) ? chunk.timestamp[0]+offsetSeconds : null,
      end: Number.isFinite(chunk.timestamp?.[1]) ? chunk.timestamp[1]+offsetSeconds : null,
    })),
  };
}

export function transcriptionProgress(event) {
  if (event.status === 'fallback') return 'WebGPU could not run this model. Trying the same cached model on the CPU…';
  if (event.status === 'progress') return `Loading speech model: ${event.file} ${Number.isFinite(event.progress) ? Math.round(event.progress) + '%' : ''}`;
  if (event.status === 'generating') return `Recognizing on this device… ${event.tokens} tokens processed (${event.seconds}s).`;
  if (event.status === 'ready') return `Speech model ready (${event.device}). Recognizing your recording…`;
  return 'Preparing local speech recognition. The first use downloads and caches the model…';
}
