export function contextExplanation(reason,status,language='English') {
  if(language==='Hindi')return ({edited:'प्रतिलेख बदला गया है। मूल रिकॉर्डिंग के क्लाउड प्रतिलेखन से शब्दों का समय दोबारा मिल सकता है।',no_audio:'स्पष्ट ऑडियो गतिविधि नहीं मिली। एक और रिकॉर्डिंग करें।',disconnected:'प्रतिलेखन जुड़ा नहीं है। शांत अंतराल स्थानीय रूप से मापे जाते हैं, लेकिन आसपास के शब्दों के लिए क्लाउड प्रतिलेखन चाहिए।',consent:'आपकी रिकॉर्डिंग तैयार है। शब्द पहचानने और विरामों से जोड़ने के लिए ऊपर विश्लेषण का बटन चुनें। दोबारा रिकॉर्ड करने की ज़रूरत नहीं है।',pending:'प्रतिलेखन के बाद शब्दों और विरामों का समय मिलाया जा रहा है…',failed:'प्रतिलेखन पूरा नहीं हुआ। शब्दों के लिए स्वचालित विश्लेषण फिर से करें।'})[status]||({no_transcript:'इस रिकॉर्डिंग में शब्द पहचाने नहीं गए।',missing_timings:'प्रतिलेख में शब्दों का समय नहीं मिला। दोबारा विश्लेषण करें।',partial_timings:'कुछ शब्दों का समय भरोसेमंद नहीं है। बाकी शब्द सुन सकते हैं; विराम केवल लगातार सही समय वाले शब्दों से जोड़े गए हैं।',invalid_timings:'प्रतिलेख मिला, लेकिन शब्दों का समय उपयोग योग्य नहीं है। रिकॉर्डिंग का विश्लेषण फिर से करें।',transcript_mismatch:'समय वाले शब्द पूरे प्रतिलेख से मेल नहीं खाते।',overlap:'यह शांत अंतराल किसी शब्द के अनुमानित समय से मेल खाता है। सीमा स्पष्ट नहीं है।',outside_words:'यह अंतराल पहचाने गए दो शब्दों के बीच नहीं आता।'})[reason]||'';
  if(status==='edited')return 'Transcript edited. Word timing is unavailable for edited text; cloud transcription of the original recording can restore it.';
  if(status==='no_audio')return 'No clear audio activity was detected. Try another take before matching words to pauses.';
  if(status==='disconnected')return 'Transcription is not connected. Pause timing works locally, but matching words needs cloud transcription.';
  if(status==='consent')return 'Your recording is ready. Use the analysis button above to recognize your words and match them to pauses. No need to record again.';
  if(status==='pending')return 'Matching words to pauses after transcription finishes…';
  if(status==='failed')return 'Transcription did not finish. Retry automatic analysis to get words for these pauses.';
  return ({no_transcript:'No words were recognized for this take.',missing_timings:'The transcript has no word timestamps. Try analyzing the recording again.',partial_timings:'Some words have unusable timing. Other words remain playable; pause links are shown only between consecutive words with usable times.',invalid_timings:'The transcript is available, but none of its word timings can be used. Try analyzing the recording again.',transcript_mismatch:'The timed words do not match the full transcript. Try analyzing the recording again.',overlap:'This quiet interval overlaps a recognized word, so its word boundary is uncertain.',outside_words:'This interval is outside a pair of recognized words.'})[reason]||'';
}

export function transcriptionMessage(report,language='English') {
  const hi=language==='Hindi',d=report.timingDiagnostics;
  if(report.aligned)return hi?'प्रतिलेख तैयार है। शब्दों और विरामों का समय अनुमानित है।':'Transcript ready. Word times and pause boundaries are estimates.';
  if(report.textAligned){
    const zero=d.issues.zero_duration||0,overlap=d.issues.overlap_or_order||0,other=Object.entries(d.issues).filter(([key])=>!['zero_duration','overlap_or_order'].includes(key)).reduce((sum,[,value])=>sum+value,0);
    return hi?`${d.total} में से ${d.usable} शब्दों का समय उपयोग योग्य है। बिना अवधि: ${zero}; समय का टकराव: ${overlap}; अन्य समस्या: ${other}। रेखांकित शब्दों का समय नहीं मिला; बाकी शब्द सुन सकते हैं।`:`Timing is usable for ${d.usable} of ${d.total} transcript entries. Missing duration: ${zero}; conflicting times: ${overlap}; missing or out-of-range times: ${other}. Underlined words are untimed; other words can still be replayed.`;
  }
  return contextExplanation(report.alignmentReason,'ready',language);
}
