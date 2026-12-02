// Synthetic signal + oracle VAD regions and transcript times. These isolate
// timeline/association behavior; they do not benchmark recognition accuracy.
const word=(word,start,end)=>({word,start,end});
export const fusionCases=[
  {name:'known 600 ms',speech:[[.2,1],[1.6,2.5]],words:[word('Ram',.2,1),word('is',1.6,2.5)],expected:[[0,1]]},
  {name:'multiple pauses',speech:[[.2,1],[1.6,2.4],[2.8,3.5]],words:[word('Ram',.2,1),word('is',1.6,2.4),word('here',2.8,3.5)],expected:[[0,1],[1,2]]},
  {name:'repeated words',speech:[[.2,1],[1.6,2.2],[2.6,3.5]],words:[word('I',.2,1),word('I',1.6,2.2),word('think',2.6,3.5)],expected:[[0,1],[1,2]]},
  {name:'missing boundary timestamp',speech:[[.2,1],[1.6,2.5]],words:[word('Ram',.2,1),word('is',null,null)],expected:[null]},
  {name:'invalid boundary timestamp',speech:[[.2,1],[1.6,2.5]],words:[word('Ram',.2,.2),word('is',1.6,2.5)],expected:[null]},
  {name:'touching timestamps',speech:[[.2,1],[1.4,2.5]],words:[word('Ram',.2,1.2),word('is',1.2,2.5)],expected:[[0,1]]},
  {name:'distant bracket',speech:[[.2,1],[1.6,2.5]],words:[word('Ram',.2,.5),word('is',2,2.5)],expected:[null]},
  {name:'untranscribed middle speech',speech:[[.2,1],[1.4,1.6],[2,2.5]],words:[word('Ram',.2,1),word('is',2,2.5)],expected:[null,null]},
  {name:'Hindi',speech:[[.2,1],[1.6,2.5]],words:[word('राम',.2,1),word('है',1.6,2.5)],expected:[[0,1]]},
];
export function fixture(input,sampleRate=16000,{gain=1,noise=0}={}) {
  const samples=new Float32Array(sampleRate*4);let seed=37;
  for(let n=0;n<samples.length;n++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const active=input.speech.some(([a,b])=>n>=Math.round(a*sampleRate)&&n<Math.round(b*sampleRate));
    samples[n]=(active?.2*Math.sin(2*Math.PI*220*n/sampleRate)*gain:0)+(seed/2**32-.5)*noise;
  }
  return {samples,sampleRate,speech:input.speech.map(([start,end])=>({start,end})),text:input.words.map(w=>w.word).join(' '),words:input.words};
}
