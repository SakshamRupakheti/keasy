const key=text=>text.normalize('NFC').toLocaleLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
function partialMatch(source,expected) {
  const n=source.length,m=expected.length,width=m+1;
  if(!n||!m||n*m>2000000)return source;
  const a=source.map(w=>key(w.word)),b=expected.map(key),prefix=new Uint16Array((n+1)*width),suffix=new Uint16Array((n+1)*width);
  for(let i=0;i<n;i++)for(let j=0;j<m;j++)prefix[(i+1)*width+j+1]=a[i]===b[j]?prefix[i*width+j]+1:Math.max(prefix[i*width+j+1],prefix[(i+1)*width+j]);
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)suffix[i*width+j]=a[i]===b[j]?suffix[(i+1)*width+j+1]+1:Math.max(suffix[(i+1)*width+j],suffix[i*width+j+1]);
  const length=prefix[n*width+m],matches=new Map();
  // Credit only matches that occur in every optimal alignment. Repeated-word
  // ambiguities stay untimed rather than choosing an arbitrary occurrence.
  if(length<Math.max(n,m)*0.6)return source;
  for(let i=0;i<n;i++){
    let without=0;const candidates=[];
    for(let j=0;j<=m;j++)without=Math.max(without,prefix[i*width+j]+suffix[(i+1)*width+j]);
    if(without===length)continue;
    for(let j=0;j<m;j++)if(a[i]===b[j]&&prefix[i*width+j]+1+suffix[(i+1)*width+j+1]===length)candidates.push(j);
    if(candidates.length===1)matches.set(candidates[0],source[i]);
  }
  return expected.map((word,i)=>matches.has(i)?{...matches.get(i),word}:{word,start:null,end:null,timingUnit:'unmatched_text'});
}
// Some multilingual responses split one written word into several timestamped
// pieces. Rejoin only when their text exactly reconstructs the transcript.
// A provider phrase stays a phrase: its time is never split among guessed words.
export function reconcileWordChunks(rawWords,transcript) {
  if(!Array.isArray(rawWords)||!rawWords.length)return [];
  if(rawWords.some(w=>typeof w?.word!=='string'))return rawWords;
  const expected=[...new Intl.Segmenter('hi',{granularity:'word'}).segment(transcript)].filter(s=>s.isWordLike).map(s=>s.segment);
  const source=rawWords.filter(w=>key(w.word));
  if(!expected.length)return rawWords;
  if(key(expected.join(''))!==key(source.map(w=>w.word).join('')))return partialMatch(source,expected);
  const result=[];let i=0,j=0;
  while(i<source.length&&j<expected.length){
    const from=i,wordFrom=j;let left=key(source[i++].word),right=key(expected[j++]);
    while(left!==right){
      if(right.startsWith(left)&&i<source.length)left+=key(source[i++].word);
      else if(left.startsWith(right)&&j<expected.length)right+=key(expected[j++]);
      else return rawWords;
    }
    const pieces=source.slice(from,i),first=pieces[0],last=pieces.at(-1);
    const ordered=pieces.every((w,index)=>Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.end>=w.start&&(!index||(w.start>=pieces[index-1].start&&w.end>=pieces[index-1].end&&w.start<=pieces[index-1].end+0.12)));
    result.push({word:expected.slice(wordFrom,j).join(' '),start:pieces.length===1||ordered?first.start:null,end:pieces.length===1||ordered?last.end:null,sourcePieces:pieces.length,timingUnit:j-wordFrom>1?'phrase':pieces.length>1?'joined_fragments':'word'});
  }
  return i===source.length&&j===expected.length?result:rawWords;
}
