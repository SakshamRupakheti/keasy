// The same sequence runs after recording and upload. Coaching is optional;
// losing a coaching response must never discard successful transcription/results.
export async function runAutomaticAnalysis({transcribe,showTranscript,coach,onStage}) {
  onStage('transcribing');
  const result=await transcribe();
  if (!result || typeof result.text !== 'string' || !result.text.trim()) throw new Error('No words were recognized. Try a clearer recording.');
  showTranscript(result);
  if (!coach) return {coachingError:null};
  onStage('coaching');
  try {await coach();return {coachingError:null};}
  catch(error){return {coachingError:error.message||'Coaching is unavailable. Your measurements are ready.'};}
}
