export function contextExplanation(reason,status) {
  if(status==='edited')return 'Transcript edited. Word timing is unavailable for edited text; cloud transcription of the original recording can restore it.';
  if(status==='no_audio')return 'No clear audio activity was detected. Try another take before matching words to pauses.';
  if(status==='disconnected')return 'Transcription is not connected. Pause timing works locally, but matching words needs cloud transcription.';
  if(status==='consent')return 'Automatic analysis is off. Allow cloud analysis, then choose Analyze this take to match words to pauses.';
  if(status==='pending')return 'Matching words to pauses after transcription finishes…';
  if(status==='failed')return 'Transcription did not finish. Retry automatic analysis to get words for these pauses.';
  return ({no_transcript:'No words were recognized for this take.',missing_timings:'The transcript has no word timestamps. Try analyzing the recording again.',invalid_timings:'The transcript timing was inconsistent. Word links were withheld rather than guessed.',transcript_mismatch:'The timed words do not match the full transcript. Try analyzing the recording again.',overlap:'This quiet interval overlaps a recognized word, so its word boundary is uncertain.',outside_words:'This interval is outside a pair of recognized words.'})[reason]||'';
}
