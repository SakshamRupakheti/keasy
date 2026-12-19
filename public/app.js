import {analyzeSamples,buildReport} from './metrics.js';
import {passage,topics} from './practice.js';
import {runAutomaticAnalysis} from './session.js';
import {monitorMicrophone} from './microphone.js';
import {contextExplanation,transcriptionMessage} from './context.js';
import {boundaryDescription} from './letters.js';
import {detectSpeech,applySpeechDetection} from './speech.js';
import {createLocalTranscriber} from './transcription.js';
import {transcriptionProgress} from './transcription-format.js';
import {soundReview} from './clarity.js';
const localTranscriber=createLocalTranscriber();
const $=id=>document.getElementById(id);
const state={blob:null,pcm:null,engine:null,url:null,analysis:null,report:null,words:[],recorder:null,stream:null,timer:null,busy:false,caps:{},feedback:null,passageIndex:0,take:null,wordStatus:'pending',stopMonitor:null};
const sounds=soundReview(state,updateControls,record);
const isLocal=()=>$('transcription-engine').value==='local';
const exercise=()=>document.querySelector('input[name="exercise"]:checked').value;
const clock=seconds=>`${Math.floor(seconds/60).toString().padStart(2,'0')}:${Math.floor(seconds%60).toString().padStart(2,'0')}`;
const preciseTime=seconds=>{const ticks=Math.round(seconds*100);return `${Math.floor(ticks/6000).toString().padStart(2,'0')}:${Math.floor(ticks/100%60).toString().padStart(2,'0')}.${(ticks%100).toString().padStart(2,'0')}`;};
const notice=(text,error=false)=>{$('notice').textContent=text;$('notice').classList.toggle('error',error);};
const languageText=(en,hi)=>$('language').value==='Hindi'?hi:en;
const fmt=(value,unit='')=>value===null?'—':`${value}${unit}`;
function updateControls(){
  const recording=state.recorder?.state==='recording',locked=state.busy||recording;
  sounds.lock(locked);
  $('sound-only-label').hidden=!sounds.available||!isLocal()||$('language').value!=='English';
  $('record').disabled=state.busy;$('upload').disabled=locked;$('clear').disabled=locked;$('save-audio').disabled=locked||!state.blob;
  for(const control of document.querySelectorAll('.setup input,.setup select,.setup textarea,#duration,#new-prompt'))control.disabled=locked;
  $('cloud-options').hidden=isLocal();
  $('cloud-consent').disabled=locked||!state.caps.transcription||isLocal();
  $('connection-status').textContent=isLocal()?'Local Whisper Base. No API key or audio upload. First use downloads about 80 MB of model files plus the runtime; later takes use the browser cache.':state.caps.transcription?'Optional Groq transcription is connected.':'Groq transcription is not configured. Select on-device recognition to continue.';
  $('transcript').disabled=locked;$('download').disabled=locked;
  $('analyze').disabled=locked||(!isLocal()&&!state.caps.transcription)||!state.blob;
  const needsConsent=!isLocal()&&state.caps.transcription&&!$('cloud-consent').checked;
  const analysisHi=state.take?.language==='Hindi';
  $('analysis-consent-note').hidden=!needsConsent||$('analyze').hidden;
  $('analysis-consent-copy').textContent=analysisHi?'अनुमति देने पर यह रिकॉर्डिंग प्रतिलेखन के लिए Groq को भेजी जाएगी। इस टैब में आगे की रिकॉर्डिंग का विश्लेषण भी अपने आप होगा। सुझाव जुड़े होने पर लक्ष्य और माप OpenRouter को भेजे जाते हैं। अभ्यास की सेटिंग में चेकबॉक्स से इसे बंद कर सकते हैं।':'Choosing “Allow & analyze this take” sends this recording to Groq for transcription and enables automatic cloud analysis for later takes in this tab. If coaching is connected, your goal and measurements go through OpenRouter. You can turn this off using the checkbox under Choose your practice.';
  if(!$('analyze').hidden&&!locked)$('analyze').textContent=needsConsent?(analysisHi?'अनुमति दें और इस रिकॉर्डिंग का विश्लेषण करें':'Allow & analyze this take'):(analysisHi?'इस रिकॉर्डिंग का विश्लेषण करें':'Analyze this take');
  $('review').setAttribute('aria-busy',String(state.busy));
  $('pause-threshold').disabled=locked;
  $('record').querySelector('span').textContent=recording?languageText('Finish speaking','बोलना समाप्त करें'):languageText('Start speaking','बोलना शुरू करें');
  $('record-hint').textContent=recording?'Finish whenever you like. Pauses will not stop your recording.':
    isLocal()?'Finish speaking to recognize words and measure pauses on this device.':
    state.caps.transcription&&$('cloud-consent').checked?'Finish speaking to get your results automatically.':
    state.caps.transcription?'Allow automatic analysis once to get words, pace, and pauses after each take.':'Recording and pause estimates work. Automatic word analysis is not connected yet.';
}
function updatePrompt(){
  const language=$('language').value,isReading=exercise()==='read';
  $('topic-options').hidden=isReading;$('custom-topic-field').hidden=$('topic').value!=='custom';
  $('new-prompt').hidden=!isReading;$('prompt-kind').textContent=isReading?languageText('READ ALOUD','पढ़कर बोलें'):languageText('TALK ABOUT THIS','इस विषय पर बोलें');
  const content=isReading?passage(language,state.passageIndex):topics.find(t=>t.id===$('topic').value);
  $('prompt-title').textContent=isReading?content.title:content[language];
  $('practice-prompt').textContent=isReading?content.text:content.id==='custom'?$('custom-topic').value.trim()||'Choose something you would like to talk about.':content.prompts[language];
  $('practice-prompt').lang=language==='Hindi'?'hi':'en';
  $('prompt-instruction').textContent=isReading?languageText('Read at a comfortable pace. You can finish before the timer.','आराम से पढ़ें। आप समय पूरा होने से पहले रुक सकते हैं।'):languageText('Use your own words. You can finish before the timer.','अपने शब्दों में बोलें। आप समय पूरा होने से पहले रुक सकते हैं।');
  $('new-prompt').textContent=languageText('Another passage','दूसरा अनुच्छेद');
  $('session-title').textContent=languageText('Speak when you’re ready','तैयार हों तो बोलें');
  updateControls();
}
function updateTopics(){const selected=$('topic').value;$('topic').replaceChildren(...topics.map(t=>{const option=document.createElement('option');option.value=t.id;option.textContent=t[$('language').value];return option;}));if(selected)$('topic').value=selected;updatePrompt();}
function drawWave(){
  const canvas=$('wave'),ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);
  const peaks=state.analysis?.peaks;ctx.strokeStyle=peaks?'#d8e3aa':'#61705c';ctx.lineWidth=2;
  if(!peaks){ctx.beginPath();ctx.moveTo(0,90);ctx.lineTo(900,90);ctx.stroke();return;}
  const maximum=Math.max(...peaks,0.01);peaks.forEach((v,i)=>{const x=(i+.5)*canvas.width/peaks.length,h=Math.max(2,v/maximum*85);ctx.beginPath();ctx.moveTo(x,50-h/2);ctx.lineTo(x,50+h/2);ctx.stroke();});
}
function stopLiveMeter(){state.stopMonitor?.();state.stopMonitor=null;$('live-input').hidden=true;$('mic-level').value=0;$('wave').setAttribute('aria-label','Your recorded audio waveform');}
function startLiveMeter(){
  stopLiveMeter();$('live-input').hidden=false;$('wave-empty').hidden=true;
  $('wave').setAttribute('aria-label','Live microphone level history');
  const canvas=$('wave'),ctx=canvas.getContext('2d'),history=[];
  $('mic-activity').textContent='Listening for sound…';
  state.stopMonitor=monitorMicrophone(state.stream,{
    onFrame:(input,reduced)=>{
      $('mic-level').value=input.level;
      const label=input.clipping?'Very loud: move a little farther away':input.active?'Sound detected':'Quiet: speak when you’re ready';
      if($('mic-activity').textContent!==label)$('mic-activity').textContent=label;
      $('mic-level').setAttribute('aria-valuetext',`${input.level}% input level`);
      ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle=input.clipping?'#efb28d':'#d8e3aa';
      if(reduced){ctx.fillRect(0,40,canvas.width*input.level/100,20);return;}
      history.push(input.level);if(history.length>80)history.shift();
      history.forEach((level,index)=>{const h=Math.max(1,level/100*90),x=(80-history.length+index)*canvas.width/80;ctx.fillRect(x,50-h/2,5,h);});
    },
    onUnavailable:()=>{$('mic-activity').textContent='Live meter unavailable. Recording can continue.';$('mic-level').value=0;}
  });
}
function replay(time){const audio=$('playback');audio.currentTime=Math.max(0,time-.15);audio.play().catch(()=>notice('Use the player to start playback.',true));}
function renderPauses(report){
  const hi=state.take?.language==='Hindi';
  $('gaps').replaceChildren();
  $('context-help').textContent=contextExplanation(report.alignmentReason,state.wordStatus,state.take?.language);
  $('context-help').hidden=report.aligned&&!['edited','pending','failed'].includes(state.wordStatus);
  $('pause-empty').textContent=!state.analysis.usable?(hi?'स्पष्ट ऑडियो गतिविधि नहीं मिली।':'No clear audio activity was detected.'):report.pauses.length?'':hi?`${report.minimumPause} सेकंड या अधिक का शांत अंतराल नहीं मिला।`:`No internal quiet intervals of ${report.minimumPause} seconds or longer were detected.`;
  for(const gap of report.pauses){
    const item=document.createElement('li'),button=document.createElement('button'),time=document.createElement('span'),length=document.createElement('strong'),context=document.createElement('span');
    time.className='pause-time';time.textContent=`${preciseTime(gap.start)} → ${preciseTime(gap.end)}`;length.textContent=`${gap.duration.toFixed(2)} ${hi?'सेकंड':'s'}`;
    context.className='pause-context';context.textContent=gap.before&&gap.after?`“${gap.before}” → “${gap.after}”`:report.textAligned?contextExplanation(gap.contextReason,'ready',state.take?.language):(hi?'शब्दों का समय अभी नहीं मिला। ऊपर कारण देखें।':'Words not matched yet. See the explanation above.');
    button.setAttribute('aria-label',`Replay pause at ${preciseTime(gap.start)}, ${gap.duration.toFixed(2)} seconds. ${context.textContent}`);
    button.addEventListener('click',()=>replay(gap.start-.35));button.append(time,length,context);item.append(button);
    const detail=document.createElement('p');detail.className='boundary-detail';
    if(gap.beforeWord&&gap.afterWord){
      const before=boundaryDescription(gap.beforeWord,'end',state.take.language),after=boundaryDescription(gap.afterWord,'start',state.take.language);
      detail.textContent=hi?`पहले: “${gap.beforeWord}” का अंतिम लिखित चिह्न ${before}। बाद में: “${gap.afterWord}” का पहला अक्षर ${after}। यह लिखावट है, ध्वनि की पहचान नहीं।`:
        `Before: “${gap.beforeWord}” ends in ${before}. After: “${gap.afterWord}” begins with ${after}. Spelling, not sound identification.`;
      const evidence=document.createElement('span');evidence.className='timing-evidence';
      evidence.textContent=hi?`अनुमानित शब्द-अंतर: ${gap.wordGap.start.toFixed(2)}–${gap.wordGap.end.toFixed(2)} सेकंड (${gap.wordGap.duration.toFixed(2)} सेकंड)। ऊपर का समय ऑडियो के शांत हिस्से का है।`:
        `Estimated word gap: ${gap.wordGap.start.toFixed(2)}–${gap.wordGap.end.toFixed(2)} s (${gap.wordGap.duration.toFixed(2)} s). The pause above comes from ${report.detection?.method==='silero-v6'?'speech detection':'the volume-only fallback'}.`;
      detail.append(evidence);
    }else if(gap.overlappingWords.length){
      detail.textContent=hi?`शब्द के समय से मेल खाता है: “${gap.overlappingWords.join(' ')}”। इससे शब्द के भीतर रुकना या कोई खास ध्वनि साबित नहीं होती।`:
        `Overlaps the timing of “${gap.overlappingWords.join(' ')}”. This does not establish a pause inside that word or a particular sound.`;
    }
    if(gap.association?.status==='unresolved')detail.append(document.createTextNode(hi?' साझा समयरेखा पर शब्दों की सीमा स्पष्ट नहीं है।':' The shared timeline does not support a unique nearby word boundary.'));
    if(gap.approximate)detail.append(document.createTextNode(hi?' शब्द-सीमा पास में अनुमानित है (अधिकतम 0.25 सेकंड का अंतर)।':' Word boundary matched approximately (up to 0.25 s difference).'));
    if(gap.nearbyText)detail.append(document.createTextNode(hi?` आसपास के शब्द: “${gap.nearbyText}”। विराम की सही शब्द-सीमा स्पष्ट नहीं है।`:` Nearby transcript: “${gap.nearbyText}”. The exact word boundary is uncertain.`));
    if(detail.textContent)item.append(detail);$('gaps').append(item);
  }
  $('timed-transcript-area').hidden=!report.words.length;$('timed-transcript').replaceChildren();
  report.words.forEach((word,index)=>{
    for(const gap of report.pauses.filter(g=>g.afterIndex===index)){
      const pause=document.createElement('button');pause.className='pause-token';pause.textContent=`${gap.duration.toFixed(2)} s`;pause.setAttribute('aria-label',`Replay ${gap.duration.toFixed(2)} second pause`);pause.addEventListener('click',()=>replay(gap.start));$('timed-transcript').append(pause,' ');
    }
    const token=document.createElement(word.timingValid?'button':'span');token.className=word.timingValid?'word-token':'word-token untimed-word';token.textContent=word.word;
    if(word.timingValid){token.setAttribute('aria-label',`Replay ${word.word} at ${preciseTime(word.start)}`);token.addEventListener('click',()=>replay(word.start));}
    else token.title=hi?'इस शब्द का भरोसेमंद समय नहीं मिला।':'Timing unavailable for this word.';
    $('timed-transcript').append(token,' ');
  });
}
function localizeResults(r){
  const hi=state.take?.language==='Hindi',speech=state.report?.detection?.method==='silero-v6';
  const labels={'pace-value':['Words per minute','शब्द प्रति मिनट'],'wps-value':['Words per second','शब्द प्रति सेकंड'],'words-value':['Words in transcript','प्रतिलेख में शब्द'],'count-value':[speech?'Pauses between speech':'Low-volume gaps',speech?'बोलने के बीच विराम':'कम आवाज़ वाले अंतराल'],'total-value':['Total pause time','कुल विराम समय'],'pause-value':['Average pause','औसत विराम'],'max-value':['Longest pause','सबसे लंबा विराम']};
  for(const [id,values] of Object.entries(labels))$(id).previousElementSibling.textContent=values[hi?1:0];
  for(const [id,en,hindi] of [['results-title','Here’s your rhythm.','आपके बोलने की लय'],['pauses-title','Where you paused','आप कहाँ रुके'],['timed-transcript-title','Your words, with pauses','आपके शब्द और विराम'],['pause-definition-title','What counts as a pause?','विराम किसे माना गया है?'],['threshold-label','Count pauses of at least','कम से कम इतने समय के विराम गिनें']])$(id).textContent=hi?hindi:en;
  $('pause-definition-text').textContent=hi?'विराम यहाँ दो सक्रिय ऑडियो हिस्सों के बीच चुनी गई अवधि का शांत अंतराल है। 0.06 सेकंड से छोटी आवाज़ तभी हटती है जब दोनों ओर कम से कम 0.15 सेकंड का शांत अंतराल हो। यह साँस लेने, किसी ध्वनि के बीच रुकने या हकलाने का प्रमाण नहीं है।':'An estimated quiet interval between detected audio activity, lasting at least the selected duration. Sounds shorter than 0.06 s are ignored only when separated from other activity by at least 0.15 s on both sides. This is not proof of a breath, a speech block, or a pause inside a sound.';
  $('letters-note').textContent=hi?'स्वर/व्यंजन की जानकारी लिखित अक्षरों की है, बोली गई ध्वनि की नहीं। मात्रा, हलंत और नासिक्य चिह्न अलग दिखाए जाते हैं। किसी ध्वनि पर रुकने की पुष्टि के लिए ध्वनि-स्तर का समय-मिलान चाहिए।':'Vowel/consonant details describe written letters, not the sound you paused on. Hindi vowel signs, halant, and nasal marks are shown separately. Sound identification requires phoneme alignment.';
  $('pause-help').textContent=hi?'विराम का हिस्सा सुनने के लिए उसे चुनें। शब्दों का समय अनुमानित है।':'Select a pause to hear that moment. Words come from estimated transcription timestamps.';
  if(speech)$('pause-definition-text').textContent=hi?'विराम यहाँ पहचाने गए दो बोलने के हिस्सों के बीच चुनी गई अवधि का अंतराल है। हल्की आवाज़ अपने आप चुप्पी नहीं मानी जाती। साँस, संगीत और अस्पष्ट उच्चारण से मॉडल भी गलती कर सकता है।':'A pause is a gap between two detected speech segments lasting at least your selected duration. Quiet speech is not automatically treated as silence. Breathing, music, and unclear speech can still confuse the detector.';
  $('timed-help').textContent=hi?'किसी शब्द या विराम को दोबारा सुनने के लिए चुनें।':'Select a word or pause to replay it.';
  $('fluency-note').textContent=hi?'यह इस रिकॉर्डिंग का वर्णन है, प्रवाह का अंक नहीं। स्वचालित प्रतिलेखन हिचकिचाहट या दोहराव छोड़ सकता है; यह हकलाने का आकलन नहीं करता।':'A description of this take, not a fluency grade. Speech recognition can miss hesitations and repetitions; it cannot assess stuttering.';
  $('review').lang=hi?'hi':'en';
  if(!hi)return;
  $('results-summary').textContent=r.wordCount&&r.span?`${r.span.toFixed(2)} सेकंड में ${r.wordCount} शब्द। रिकॉर्डिंग की कुल अवधि ${state.analysis.duration.toFixed(1)} सेकंड है।`:`रिकॉर्डिंग ${state.analysis.duration.toFixed(1)} सेकंड की है। गति और आसपास के शब्द जानने के लिए प्रतिलेखन चाहिए।`;
  $('metric-note').textContent=speech?`वाणी पहचान मॉडल से कम से कम ${r.minimumPause} सेकंड के विराम। माप लगभग 0.032 सेकंड के हिस्सों में होता है; यह सटीकता की गारंटी नहीं है। शुरुआत और अंत की चुप्पी नहीं गिनी गई।`:`कम से कम ${r.minimumPause} सेकंड के शांत अंतराल का अनुमान। माप 0.01 सेकंड के हिस्सों पर आधारित है; यह सटीकता की गारंटी नहीं है। शुरुआत और अंत की चुप्पी नहीं गिनी गई।`+(r.detection?.uncertainFloor?' शांत आधार-स्तर स्पष्ट नहीं है; पृष्ठभूमि की आवाज़ समय को प्रभावित कर सकती है।':'');
  $('fluency-summary').textContent=r.pauseCount===null?'इस रिकॉर्डिंग का वर्णन करने के लिए पर्याप्त स्पष्ट ऑडियो नहीं है।':`${r.pauseCount} शांत अंतराल: ${r.totalPause} सेकंड, ${r.activitySpan.toFixed(2)} सेकंड की सक्रिय ऑडियो अवधि में (${r.pauseShare}%)।`+(r.fillers===null?' शब्दों के विश्लेषण के लिए प्रतिलेखन चाहिए।':` प्रतिलेख में ${r.fillers} संभावित हिचकिचाहट और ${r.repeats} लगातार दोहराए गए शब्द मिले।`);
}
function renderResults(){
  if(!state.analysis)return;
  const r=buildReport(state.analysis,$('transcript').value,state.words,Number($('pause-threshold').value));state.report=r;
  $('review').hidden=false;$('pace-value').textContent=fmt(r.wpm);$('wps-value').textContent=fmt(r.wps);$('words-value').textContent=fmt(r.wordCount);
  $('count-value').textContent=fmt(r.pauseCount);$('total-value').textContent=fmt(r.totalPause,' s');$('pause-value').textContent=fmt(r.average,' s');$('max-value').textContent=fmt(r.maximum,' s');
  $('results-summary').textContent=r.wordCount&&r.span?`${r.wordCount} words across ${r.span.toFixed(2)} seconds. Your recording is ${state.analysis.duration.toFixed(1)} seconds long.`:`Your recording is ${state.analysis.duration.toFixed(1)} seconds long. Pace and word context need a recognized transcript.`;
  $('metric-note').textContent=`Estimated quiet intervals of at least ${r.minimumPause} s, measured in 0.01 s frames. Leading/trailing quiet is excluded. Pace uses ${r.rateBasis}, including pauses. More decimal places do not mean greater accuracy.`;
  if(r.detection?.method==='silero-v6')$('metric-note').textContent=`Speech-detected pauses of at least ${r.minimumPause} s. Before/after-recording silence is excluded. Pace uses ${r.rateBasis}, including pauses. Boundaries are model estimates in 0.032 s frames.`;
  else $('metric-note').textContent+=' Speech detection was unavailable; these are volume-only estimates.';
  if(r.detection?.uncertainFloor)$('metric-note').textContent+=' No clear quiet baseline: background sound or continuous activity may make pause timing unreliable.';
  $('fluency-summary').textContent=r.pauseCount===null?'There is not enough clear audio to describe this take.':
    `${r.pauseCount} ${r.pauseCount===1?'pause':'pauses'}: ${r.totalPause} s out of a ${r.activitySpan.toFixed(2)} s analysis window (${r.pauseShare}%).`+(r.fillers===null?' Word patterns need a transcript.':` The transcript flagged ${r.fillers} possible ${r.fillers===1?'hesitation':'hesitations'} and ${r.repeats} adjacent ${r.repeats===1?'repetition':'repetitions'}.`);
  $('candidate-summary').textContent=r.candidates.length?`Possible candidates: ${r.candidates.map(c=>`${c.text} (${c.type})`).join(', ')}. Check them in context.`:'No candidate words flagged in the current transcript. This does not mean no disfluencies occurred.';
  renderPauses(r);localizeResults(r);updateControls();
  if(state.wordStatus==='ready')$('transcription-status').textContent=transcriptionMessage(r,state.take?.language);
}
function invalidateFeedback(){state.feedback=null;$('feedback-area').hidden=true;}
function clearTake(){
  sounds.clear();
  stopLiveMeter();
  $('playback').pause();$('playback').removeAttribute('src');$('playback').load();if(state.url)URL.revokeObjectURL(state.url);
  localTranscriber.dispose();
  Object.assign(state,{blob:null,pcm:null,engine:null,url:null,analysis:null,report:null,words:[],feedback:null,take:null,wordStatus:isLocal()?'pending':!state.caps.transcription?'disconnected':!$('cloud-consent').checked?'consent':'pending'});
  $('transcript').value='';$('review').hidden=true;$('audio-tools').hidden=true;$('wave-empty').hidden=false;$('analyze').hidden=true;
  $('wave-empty').textContent='Take the space you need.';$('timer').textContent='00:00';$('record-state').textContent='READY WHEN YOU ARE';
  $('transcription-status').textContent='';$('coaching-status').textContent='';invalidateFeedback();drawWave();updateControls();
}
const takeSettings=()=>({exercise:exercise(),language:$('language').value,mode:$('mode').value,goal:$('goal').value.trim(),prompt:$('practice-prompt').textContent});
async function loadAudio(blob,take){
  if(blob.size>3000000)throw new Error('Choose an audio file smaller than 3 MB.');if(!blob.size)throw new Error('The recording is empty. Please try again.');
  const AudioContext=window.AudioContext||window.webkitAudioContext;if(!AudioContext)throw new Error('This browser cannot analyze audio. Try a current Chrome, Edge, or Safari browser.');
  const context=new AudioContext();let decoded;
  try{decoded=await context.decodeAudioData(await blob.arrayBuffer());}catch{throw new Error('This audio could not be read. Try WAV, MP3, or M4A.');}finally{await context.close();}
  if(decoded.duration>120.5)throw new Error('Choose a recording no longer than 2 minutes.');
  const mono=new Float32Array(decoded.length);for(let channel=0;channel<decoded.numberOfChannels;channel++){const data=decoded.getChannelData(channel);for(let i=0;i<data.length;i++)mono[i]+=data[i]/decoded.numberOfChannels;}
  let analysis=analyzeSamples(mono,decoded.sampleRate);
  // Both models receive this identical untrimmed mono 16 kHz recording, from offset zero.
  const OfflineContext=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  const offline=new OfflineContext(1,Math.ceil(decoded.duration*16000),16000),source=offline.createBufferSource();
  const monoBuffer=offline.createBuffer(1,mono.length,decoded.sampleRate);monoBuffer.copyToChannel(mono,0);
  source.buffer=monoBuffer;source.connect(offline.destination);source.start();
  const resampled=await offline.startRendering(),pcm=resampled.getChannelData(0);
  notice('Checking where speech starts and stops…');
  try{
    const speech=await detectSpeech(pcm,{onProgress:p=>notice(`Checking speech and pauses… ${Math.round(p*100)}%`)});
    analysis=applySpeechDetection(analysis,speech);
  }catch(error){analysis.detection={...analysis.detection,fallbackReason:error.message};}
  clearTake();Object.assign(state,{blob,pcm,analysis,take,url:URL.createObjectURL(blob)});
  $('playback').src=state.url;$('audio-tools').hidden=false;$('wave-empty').hidden=true;$('timer').textContent=clock(decoded.duration);$('record-state').textContent='TAKE COMPLETE';
  drawWave();renderResults();sounds.prepare();
}
async function api(path,body){const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(100000)});const data=await response.json();if(!response.ok)throw new Error(data.error||'Request failed.');return data;}
const base64=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(new Error('Could not read the recording.'));reader.readAsDataURL(blob);});
function summary(){const r=state.report;return {mode:state.take.mode,feedback_language:state.take.language,user_goal:state.take.goal,metrics:{average_pause_s:r.average,max_pause_s:r.maximum,speech_rate_wpm:r.wpm,fillers:{status:r.fillers===null?'unknown':'unreviewed_candidates',count:r.fillers},repeats:{status:r.repeats===null?'unknown':'unreviewed_candidates',count:r.repeats}}};}
async function automaticAnalysis(){
  sounds.clear();
  if(!state.analysis?.usable&&!state.analysis?.hasSignal){state.wordStatus='no_audio';renderResults();notice('No clear audio activity was detected. Check your microphone and try another take.',true);return;}
  if(!isLocal()&&(!state.caps.transcription||!$('cloud-consent').checked)){
    $('analyze').hidden=!state.caps.transcription;$('analyze').textContent='Analyze this take';
    $('transcription-status').textContent=state.caps.transcription?'Allow cloud analysis to recognize your words automatically.':'Word analysis is not connected. Your quiet-pause estimates are ready.';
    notice(languageText('Your recording and quiet-pause estimates are ready.','आपकी रिकॉर्डिंग और शांत अंतराल के अनुमान तैयार हैं।'));return;
  }
  state.wordStatus='pending';renderResults();
  $('analyze').hidden=true;updateControls();invalidateFeedback();$('coaching-status').textContent='';
  try{
    const result=await runAutomaticAnalysis({
      onStage:stage=>{notice(stage==='transcribing'?'Recognizing your words and matching their times…':'Your measurements are ready. Preparing one next step…');$('record-state').textContent=stage==='transcribing'?'ANALYZING YOUR TAKE':'PREPARING COACHING';},
      transcribe:async()=>isLocal()?localTranscriber.transcribe(state.pcm,{language:state.take.language,onProgress:event=>notice(transcriptionProgress(event))}):api('/api/transcribe',{audio:await base64(state.blob),mime:state.blob.type,consent:true,language:state.take.language}),
      showTranscript:result=>{$('transcript').value=result.text;state.words=result.words||[];state.engine=result.engine||{model:'groq/whisper-large-v3'};state.wordStatus='ready';renderResults();$('transcription-status').textContent=transcriptionMessage(state.report,state.take.language);$('analyze').hidden=state.report.aligned;},
      coach:!isLocal()&&state.caps.coaching?async()=>{const result=await api('/api/coach',{session:summary(),consent:true});state.feedback=result.feedback;$('feedback').textContent=result.feedback;$('feedback').lang=state.take.language==='Hindi'?'hi':'en';$('feedback-area').hidden=false;}:null
    });
    $('coaching-status').textContent=isLocal()?`Recognized on this device (${state.engine.device}); ${(state.engine.inferenceMs/1000).toFixed(1)} s processing. Audio was not uploaded.`:result.coachingError||(!state.caps.coaching?languageText('Your measurements are ready. Optional Llama coaching is not connected.','माप तैयार हैं। वैकल्पिक Llama सुझाव अभी जुड़े नहीं हैं।'):'');
    notice(state.analysis.usable?languageText('Your results are ready. Select any timed word or marked pause to listen again.','परिणाम तैयार हैं। किसी शब्द या विराम को चुनकर दोबारा सुनें।'):languageText('The transcript is ready, but the detector found no clear speech. Pace and pause measurements are unavailable. Replay the audio and check the words.','प्रतिलेख तैयार है, लेकिन स्पष्ट बोली नहीं पहचानी गई। गति और विराम का माप उपलब्ध नहीं है। रिकॉर्डिंग सुनकर शब्द जाँचें।'),!state.analysis.usable);
  }catch(error){state.wordStatus='failed';renderResults();$('analyze').hidden=false;$('analyze').textContent='Retry automatic analysis';$('transcription-status').textContent='Automatic analysis did not finish. Your recording and local pause estimates are still available.';notice(error.name==='TimeoutError'?'Analysis timed out. Retry with this take.':error.message,true);}
  finally{$('record-state').textContent='TAKE COMPLETE';}
}
async function processTake(blob,take){
  state.busy=true;updateControls();notice('Measuring the recording…');
  try{
    await loadAudio(blob,take);
    if(!$('sound-only-label').hidden&&$('sound-only').checked){
      $('analyze').hidden=false;
      notice('The recording is ready. Check your intended words under Compare the sounds.');
      $('clarity').scrollIntoView({block:'start'});
    }else{
      await automaticAnalysis();
      sounds.prepare();
    }
  }catch(error){notice(error.message,true);}
  finally{
    state.busy=false;updateControls();
    if(state.report)$('results-title').focus({preventScroll:true});
  }
}
async function record(retry){
  if(state.recorder?.state==='recording'){state.recorder.stop();return;}
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){notice('Recording needs a supported browser on HTTPS or localhost. You can use an audio file instead.',true);return;}
  try{
    state.busy=true;updateControls();state.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false,autoGainControl:false}});
    const take=takeSettings();
    if(typeof retry==='string')take.retry=retry;
    clearTake();
    const type=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
    const recorder=new MediaRecorder(state.stream,type?{mimeType:type}:undefined);state.recorder=recorder;
    const chunks=[],started=Date.now(),limit=Number($('duration').value);let bytes=0;
    recorder.addEventListener('dataavailable',event=>{if(event.data.size){chunks.push(event.data);bytes+=event.data.size;if(bytes>2800000&&recorder.state==='recording')recorder.stop();}});
    recorder.addEventListener('stop',async()=>{clearInterval(state.timer);stopLiveMeter();state.stream?.getTracks().forEach(t=>t.stop());state.stream=null;state.recorder=null;$('record').querySelector('span').textContent='Start speaking';$('record-state').classList.remove('active');await processTake(new Blob(chunks,{type:recorder.mimeType}),take);});
    recorder.addEventListener('error',()=>{notice('Recording was interrupted. Please try again.',true);if(recorder.state==='recording')recorder.stop();});
    recorder.start(500);state.busy=false;$('record').querySelector('span').textContent='Finish speaking';$('record-state').textContent='SPEAK NOW';$('record-state').classList.add('active');startLiveMeter();updateControls();
    notice(take.retry?'Say “'+take.retry+'” once, then finish.':`Read or speak about the topic above. Your take ends after ${limit} seconds, or when you press Finish speaking.`);
    state.timer=setInterval(()=>{const elapsed=(Date.now()-started)/1000;$('timer').textContent=clock(elapsed);if(elapsed>=limit&&recorder.state==='recording')recorder.stop();},200);
  }catch(error){stopLiveMeter();state.stream?.getTracks().forEach(t=>t.stop());state.stream=null;state.recorder=null;state.busy=false;updateControls();notice(error.name==='NotAllowedError'?'Microphone access was declined. Allow it in your browser or use a recording.':'The microphone could not be started. Check your input device or use a recording.',true);}
}
$('record').addEventListener('click',record);$('upload').addEventListener('click',()=>$('audio-file').click());
$('audio-file').addEventListener('change',async event=>{const file=event.target.files[0];if(file)await processTake(file,{...takeSettings(),upload:true});event.target.value='';});
$('analyze').addEventListener('click',async()=>{if(state.busy||!state.blob||(!isLocal()&&!state.caps.transcription))return;if(!isLocal())$('cloud-consent').checked=true;state.busy=true;updateControls();try{await automaticAnalysis();sounds.prepare();}finally{state.busy=false;updateControls();}});
$('save-audio').addEventListener('click',()=>{if(!state.blob||!state.url)return;const ext=state.blob.type.includes('wav')?'wav':state.blob.type.includes('ogg')?'ogg':state.blob.type.includes('mpeg')?'mp3':state.blob.type.includes('mp4')?'m4a':'webm';const a=document.createElement('a');a.href=state.url;a.download=`keasy-take-${new Date().toISOString().replace(/[:.]/g,'-')}.${ext}`;a.click();});
$('clear').addEventListener('click',()=>{clearTake();notice('Take cleared from this tab. Cloud-provider records and downloaded files are not affected.');});
$('cloud-consent').addEventListener('change',updateControls);
$('transcription-engine').addEventListener('change',()=>{$('cloud-consent').checked=false;if(state.blob)$('analyze').hidden=false;updateControls();});
$('transcript').addEventListener('input',()=>{state.words=[];state.wordStatus='edited';sounds.prepare();invalidateFeedback();renderResults();$('transcription-status').textContent='Edited transcript. Word timing links were removed; pace now uses detected audio activity.';$('coaching-status').textContent='';$('analyze').hidden=!isLocal()&&!state.caps.transcription;$('analyze').textContent='Analyze original recording again';});
$('pause-threshold').addEventListener('change',()=>{invalidateFeedback();renderResults();$('coaching-status').textContent='';});
$('language').addEventListener('change',updateTopics);$('topic').addEventListener('change',updatePrompt);$('custom-topic').addEventListener('input',updatePrompt);
document.querySelectorAll('input[name="exercise"]').forEach(input=>input.addEventListener('change',updatePrompt));
$('new-prompt').addEventListener('click',()=>{state.passageIndex++;updatePrompt();});
$('about-open').addEventListener('click',()=>$('about').showModal());$('about-close').addEventListener('click',()=>$('about').close());
$('download').addEventListener('click',()=>{const data={product:'keasy',version:9,clarity:sounds.result,transcriptionEngine:state.engine,created_at:new Date().toISOString(),practice:state.take,...summary(),report:state.report,transcript:$('transcript').value,rawWordTimings:state.words,feedback:state.feedback,measurement_note:'Quiet gaps and word timestamps are estimates, not a clinical fluency assessment.'};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`keasy-session-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
window.addEventListener('beforeunload',()=>{localTranscriber.dispose();stopLiveMeter();state.stream?.getTracks().forEach(t=>t.stop());if(state.url)URL.revokeObjectURL(state.url);});
updateTopics();drawWave();updateControls();
fetch('/api/status').then(r=>{if(!r.ok)throw new Error();return r.json();}).then(caps=>{state.caps=caps;$('connection-status').textContent=caps.transcription?'Automatic word analysis is connected.':'Automatic word analysis is not connected yet.';updateControls();}).catch(()=>{$('connection-status').textContent='Cloud status is unavailable. Local recording still works.';updateControls();});
