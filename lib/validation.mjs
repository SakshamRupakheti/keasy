export class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = message => { throw new HttpError(400, message); };
export function validateSession(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('A session summary is required.');
  if (!['public_speaking','stuttering_support'].includes(input.mode)) fail('Choose a valid practice mode.');
  if (!['English','Hindi','Hinglish'].includes(input.feedback_language)) fail('Choose a supported feedback language.');
  const cleanText = (value, max) => { if (typeof value !== 'string' || value.length > max) fail('A text field is too long or missing.'); return value; };
  const m = input.metrics;
  if (!m || typeof m !== 'object') fail('Measurements are missing.');
  const number = (name, max) => {
    const v = m[name];
    if (v !== null && (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max)) fail('Measurements are invalid.');
    return v;
  };
  const average = number('average_pause_s', 120), maximum = number('max_pause_s', 120);
  if ((average === null) !== (maximum === null) || (average !== null && average > maximum)) fail('Pause measurements disagree.');
  const event = name => {
    const value = m[name];
    if (!value || !['unknown','unreviewed_candidates','user_reviewed'].includes(value.status)) fail('Event review status is invalid.');
    if (value.count !== null && (!Number.isInteger(value.count) || value.count < 0 || value.count > 10000)) fail('Event count is invalid.');
    if (value.status === 'unknown' && value.count !== null) fail('Unknown events cannot have a count.');
    return {status: value.status, count: value.count};
  };
  return {mode: input.mode, feedback_language: input.feedback_language, context: 'Short speaking practice',
    user_goal: cleanText(input.user_goal, 300), metrics: {average_pause_s: average, max_pause_s: maximum,
      speech_rate_wpm: number('speech_rate_wpm', 1000), fillers: event('fillers'), repeats: event('repeats')},
    quality: {status: 'uncertain', flags: ['Pauses are approximate quiet intervals from audio energy, not confirmed speech pauses.', 'Word counts and timing come from automatic transcription or user edits and can be wrong.']},
    personal_target: null, comparison: null};
}
export function validFeedback(text, session) {
  if (typeof text !== 'string' || !text.trim() || text.length > 3000) return false;
  if (text.trim().split(/\s+/u).length >= 150 || /\n\s*[-#*]/.test(text)) return false;
  const sentences = text.replace(/(\d)\.(\d)/g, '$1,$2').split(/[.!?।]+/u).filter(x => x.trim());
  if (sentences.length < 3 || sentences.length > 4) return false;
  // Conservative check for numeric claims with measurement units; not a semantic validator.
  const numericClaims = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:wpm|words per minute|s\b|seconds?\b|सेकंड|शब्द प्रति मिनट)/giu)];
  const allowed = [session.metrics.average_pause_s, session.metrics.max_pause_s, session.metrics.speech_rate_wpm].filter(x => x !== null);
  return numericClaims.every(m => allowed.includes(Number(m[1])));
}
