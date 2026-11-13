// Orthographic labels only. English silent letters and Hindi schwa deletion
// prevent spelling from being used as an acoustic phoneme classifier.
export function boundaryLetter(word,edge='start') {
  const text=(word||'').normalize('NFD').replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}]+$/gu,'');
  if(!text)return {symbol:null,kind:'unknown'};
  const letters=[...text].filter(c=>!/[\u200c\u200d\u093c]/u.test(c));
  const symbol=edge==='end'?letters.at(-1):letters[0];
  if(!symbol)return {symbol:null,kind:'unknown'};
  if(/[AEIOUaeiou]/u.test(symbol))return {symbol,kind:'vowel'};
  if(/[Yy]/u.test(symbol))return {symbol,kind:'ambiguous'};
  if(/[A-Za-z]/u.test(symbol))return {symbol,kind:'consonant'};
  if(/[\u0904-\u0914\u0960\u0961]/u.test(symbol))return {symbol,kind:'vowel'};
  if(/[\u093e-\u094c\u094e\u094f\u0962\u0963]/u.test(symbol))return {symbol,kind:'vowel_sign'};
  if(symbol==='्')return {symbol,kind:'halant'};
  if(/[\u0915-\u0939\u0958-\u095f]/u.test(symbol))return {symbol,kind:'consonant'};
  if(/[ँंः]/u.test(symbol))return {symbol,kind:'mark'};
  return {symbol,kind:'unknown'};
}
export function boundaryDescription(word,edge,language='English') {
  const value=boundaryLetter(word,edge);
  const hi=language==='Hindi';
  const names=hi?{vowel:'स्वर अक्षर',consonant:'व्यंजन अक्षर',vowel_sign:'स्वर की मात्रा',halant:'हलंत',mark:'अनुस्वार / चंद्रबिंदु / विसर्ग',ambiguous:'स्वर या व्यंजन हो सकता है',unknown:'अज्ञात'}:
    {vowel:'vowel letter',consonant:'consonant letter',vowel_sign:'vowel sign (matra)',halant:'halant (vowel-suppressing sign)',mark:'nasal or visarga mark',ambiguous:'ambiguous vowel/consonant letter',unknown:'unclassified'};
  return value.symbol?`${value.symbol} · ${names[value.kind]}`:names.unknown;
}
