import {analyzeSamples,buildReport} from './metrics.js';
import {passage,topics} from './practice.js';
import {runAutomaticAnalysis} from './session.js';
import {monitorMicrophone} from './microphone.js';
import {contextExplanation} from './context.js';
const $=id=>document.getElementById(id);
const state={blob:null,url:null,analysis:null,report:null,words:[],recorder:null,stream:null,timer:null,busy:false,caps:{},feedback:null,passageIndex:0,take:null,wordStatus:'disconnected',stopMonitor:null};
const exercise=()=>document.querySelector('input[name="exercise"]:checked').value;
const clock=seconds=>`${Math.floor(seconds/60).toString().padStart(2,'0')}:${Math.floor(seconds%60).toString().padStart(2,'0')}`;
const preciseTime=seconds=>`${clock(seconds)}.${Math.floor((seconds%1)*100).toString().padStart(2,'0')}`;
const notice=(text,error=false)=>{$('notice').textContent=text;$('notice').classList.toggle('error',error);};
const fmt=(value,unit='')=>value===null?'—':`${value}${unit}`;
function updateControls(){
  const recording=state.recorder?.state==='recording',locked=state.busy||recording;
  $('record').disabled=state.busy;$('upload').disabled=locked;$('clear').disabled=locked;
  for(const control of document.querySelectorAll('.setup input,.setup select,.setup textarea,#duration,#new-prompt'))control.disabled=locked;
  $('cloud-consent').disabled=locked||!state.caps.transcription;
  $('transcript').disabled=locked;$('download').disabled=locked;
  $('analyze').disabled=locked||!state.caps.transcription||!$('cloud-consent').checked;
  $('review').setAttribute('aria-busy',String(state.busy));
  $('record-hint').textContent=recording?'Finish whenever you like. Pauses will not stop your recording.':
    state.caps.transcription&&$('cloud-consent').checked?'Finish speaking to get your results automatically.':
    state.caps.transcription?'Allow automatic analysis once to get words, pace, and pauses after each take.':'Recording and pause estimates work. Automatic word analysis is not connected yet.';
}
function updatePrompt(){
  const language=$('language').value,isReading=exercise()==='read';
  $('topic-options').hidden=isReading;$('custom-topic-field').hidden=$('topic').value!=='custom';
  $('new-prompt').hidden=!isReading;$('prompt-kind').textContent=isReading?'READ ALOUD':'TALK ABOUT THIS';
  const content=isReading?passage(language,state.passageIndex):topics.find(t=>t.id===$('topic').value);
  $('prompt-title').textContent=isReading?content.title:content[language];
  $('practice-prompt').textContent=isReading?content.text:content.id==='custom'?$('custom-topic').value.trim()||'Choose something you would like to talk about.':content.prompts[language];
  $('practice-prompt').lang=language==='Hindi'?'hi':'en';
  $('prompt-instruction').textContent=isReading?'Read at a comfortable pace. You can finish before the timer.':'Use your own words. You can finish before the timer.';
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
  $('gaps').replaceChildren();
  $('context-help').textContent=contextExplanation(report.alignmentReason,state.wordStatus);
  $('context-help').hidden=report.aligned&&!['edited','pending','failed'].includes(state.wordStatus);
  $('pause-empty').textContent=!state.analysis.usable?'No clear audio activity was detected.':report.pauses.length?'':'No internal quiet pauses of 0.3 seconds or longer were detected.';
  for(const gap of report.pauses){
    const item=document.createElement('li'),button=document.createElement('button'),time=document.createElement('span'),length=document.createElement('strong'),context=document.createElement('span');
    time.className='pause-time';time.textContent=preciseTime(gap.start);length.textContent=`${gap.duration.toFixed(2)} s`;
    context.className='pause-context';context.textContent=gap.before&&gap.after?`“${gap.before}” → “${gap.after}”`:report.aligned?contextExplanation(gap.contextReason,'ready'):'Words not matched yet. See the explanation above.';
    button.setAttribute('aria-label',`Replay pause at ${preciseTime(gap.start)}, ${gap.duration.toFixed(2)} seconds. ${context.textContent}`);
    button.addEventListener('click',()=>replay(gap.start-.35));button.append(time,length,context);item.append(button);$('gaps').append(item);
  }
  $('timed-transcript-area').hidden=!report.aligned;$('timed-transcript').replaceChildren();
  report.words.forEach((word,index)=>{
    for(const gap of report.pauses.filter(g=>g.afterIndex===index)){
      const pause=document.createElement('button');pause.className='pause-token';pause.textContent=`${gap.duration.toFixed(2)} s`;pause.setAttribute('aria-label',`Replay ${gap.duration.toFixed(2)} second pause`);pause.addEventListener('click',()=>replay(gap.start));$('timed-transcript').append(pause,' ');
    }
    const button=document.createElement('button');button.className='word-token';button.textContent=word.word;button.setAttribute('aria-label',`Replay ${word.word} at ${preciseTime(word.start)}`);button.addEventListener('click',()=>replay(word.start));$('timed-transcript').append(button,' ');
  });
}
function renderResults(){
  if(!state.analysis)return;
  const r=buildReport(state.analysis,$('transcript').value,state.words);state.report=r;
  $('review').hidden=false;$('pace-value').textContent=fmt(r.wpm);$('wps-value').textContent=fmt(r.wps);$('words-value').textContent=fmt(r.wordCount);
  $('count-value').textContent=fmt(r.pauseCount);$('total-value').textContent=fmt(r.totalPause,' s');$('pause-value').textContent=fmt(r.average,' s');$('max-value').textContent=fmt(r.maximum,' s');
  $('results-summary').textContent=r.wordCount&&r.span?`${r.wordCount} words across ${r.span.toFixed(2)} seconds. Your recording is ${state.analysis.duration.toFixed(1)} seconds long.`:`Your recording is ${state.analysis.duration.toFixed(1)} seconds long. Pace and word context need a recognized transcript.`;
  $('metric-note').textContent=`Estimates, not exact measurements. Pace uses ${r.rateBasis}, including pauses. Quiet pauses use audio volume in 0.02 s frames, with a 0.3 s minimum; leading and trailing quiet are excluded.`;
  $('fluency-summary').textContent=r.pauseCount===null?'There is not enough clear audio to describe this take.':
    `${r.pauseCount} quiet ${r.pauseCount===1?'pause':'pauses'} took up ${r.pauseShare}% of the detected audio span.`+(r.fillers===null?' Word patterns need a transcript.':` The transcript flagged ${r.fillers} possible ${r.fillers===1?'hesitation':'hesitations'} and ${r.repeats} adjacent ${r.repeats===1?'repetition':'repetitions'}.`);
  $('candidate-summary').textContent=r.candidates.length?`Possible candidates: ${r.candidates.map(c=>`${c.text} (${c.type})`).join(', ')}. Check them in context.`:'No candidate words flagged in the current transcript. This does not mean no disfluencies occurred.';
  renderPauses(r);updateControls();
}
function invalidateFeedback(){state.feedback=null;$('feedback-area').hidden=true;}
function clearTake(){
  stopLiveMeter();
  $('playback').pause();$('playback').removeAttribute('src');$('playback').load();if(state.url)URL.revokeObjectURL(state.url);
  Object.assign(state,{blob:null,url:null,analysis:null,report:null,words:[],feedback:null,take:null,wordStatus:!state.caps.transcription?'disconnected':!$('cloud-consent').checked?'consent':'pending'});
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
  const analysis=analyzeSamples(mono,decoded.sampleRate);clearTake();Object.assign(state,{blob,analysis,take,url:URL.createObjectURL(blob)});
  $('playback').src=state.url;$('audio-tools').hidden=false;$('wave-empty').hidden=true;$('timer').textContent=clock(decoded.duration);$('record-state').textContent='TAKE COMPLETE';
  drawWave();renderResults();
}
async function api(path,body){const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(100000)});const data=await response.json();if(!response.ok)throw new Error(data.error||'Request failed.');return data;}
const base64=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(new Error('Could not read the recording.'));reader.readAsDataURL(blob);});
function summary(){const r=state.report;return {mode:state.take.mode,feedback_language:state.take.language,user_goal:state.take.goal,metrics:{average_pause_s:r.average,max_pause_s:r.maximum,speech_rate_wpm:r.wpm,fillers:{status:r.fillers===null?'unknown':'unreviewed_candidates',count:r.fillers},repeats:{status:r.repeats===null?'unknown':'unreviewed_candidates',count:r.repeats}}};}
async function automaticAnalysis(){
  if(!state.analysis?.usable){state.wordStatus='no_audio';renderResults();notice('No clear audio activity was detected. Check your microphone and try another take.',true);return;}
  if(!state.caps.transcription||!$('cloud-consent').checked){
    $('analyze').hidden=!state.caps.transcription;$('analyze').textContent='Analyze this take';
    $('transcription-status').textContent=state.caps.transcription?'Allow cloud analysis to recognize your words automatically.':'Word analysis is not connected. Your quiet-pause estimates are ready.';
    notice('Your recording and quiet-pause estimates are ready.');return;
  }
  state.wordStatus='pending';renderResults();
  $('analyze').hidden=true;invalidateFeedback();$('coaching-status').textContent='';
  try{
    const result=await runAutomaticAnalysis({
      onStage:stage=>{notice(stage==='transcribing'?'Recognizing your words and matching their times…':'Your measurements are ready. Preparing one next step…');$('record-state').textContent=stage==='transcribing'?'ANALYZING YOUR TAKE':'PREPARING COACHING';},
      transcribe:async()=>api('/api/transcribe',{audio:await base64(state.blob),mime:state.blob.type,consent:true,language:state.take.language}),
      showTranscript:result=>{$('transcript').value=result.text;state.words=result.words||[];state.wordStatus='ready';renderResults();$('transcription-status').textContent=state.report.aligned?'Automatic transcript. Word times and pause context are estimates; correct any recognition mistakes below.':'Words recognized, but reliable word timings were unavailable. Pace uses the detected audio span; pause-to-word links are omitted.';},
      coach:state.caps.coaching?async()=>{const result=await api('/api/coach',{session:summary(),consent:true});state.feedback=result.feedback;$('feedback').textContent=result.feedback;$('feedback').lang=state.take.language==='Hindi'?'hi':'en';$('feedback-area').hidden=false;}:null
    });
    $('coaching-status').textContent=result.coachingError||(!state.caps.coaching?'Your measurements are ready. Optional Llama coaching is not connected.':'');
    notice('Your results are ready. Select any timed word or marked pause to listen again.');
  }catch(error){state.wordStatus='failed';renderResults();$('analyze').hidden=false;$('analyze').textContent='Retry automatic analysis';$('transcription-status').textContent='Automatic analysis did not finish. Your recording and local pause estimates are still available.';notice(error.name==='TimeoutError'?'Analysis timed out. Retry with this take.':error.message,true);}
  finally{$('record-state').textContent='TAKE COMPLETE';}
}
async function processTake(blob,take){state.busy=true;updateControls();notice('Measuring the recording…');try{await loadAudio(blob,take);await automaticAnalysis();}catch(error){notice(error.message,true);}finally{state.busy=false;updateControls();if(state.report)$('results-title').focus({preventScroll:true});}}
async function record(){
  if(state.recorder?.state==='recording'){state.recorder.stop();return;}
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){notice('Recording needs a supported browser on HTTPS or localhost. You can use an audio file instead.',true);return;}
  try{
    state.busy=true;updateControls();state.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false,autoGainControl:false}});
    const take=takeSettings();clearTake();
    const type=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
    const recorder=new MediaRecorder(state.stream,type?{mimeType:type}:undefined);state.recorder=recorder;
    const chunks=[],started=Date.now(),limit=Number($('duration').value);let bytes=0;
    recorder.addEventListener('dataavailable',event=>{if(event.data.size){chunks.push(event.data);bytes+=event.data.size;if(bytes>2800000&&recorder.state==='recording')recorder.stop();}});
    recorder.addEventListener('stop',async()=>{clearInterval(state.timer);stopLiveMeter();state.stream?.getTracks().forEach(t=>t.stop());state.stream=null;state.recorder=null;$('record').querySelector('span').textContent='Start speaking';$('record-state').classList.remove('active');await processTake(new Blob(chunks,{type:recorder.mimeType}),take);});
    recorder.addEventListener('error',()=>{notice('Recording was interrupted. Please try again.',true);if(recorder.state==='recording')recorder.stop();});
    recorder.start(500);state.busy=false;$('record').querySelector('span').textContent='Finish speaking';$('record-state').textContent='SPEAK NOW';$('record-state').classList.add('active');startLiveMeter();updateControls();
    notice(`Read or speak about the topic above. Your take ends after ${limit} seconds, or when you press Finish speaking.`);
    state.timer=setInterval(()=>{const elapsed=(Date.now()-started)/1000;$('timer').textContent=clock(elapsed);if(elapsed>=limit&&recorder.state==='recording')recorder.stop();},200);
  }catch(error){stopLiveMeter();state.stream?.getTracks().forEach(t=>t.stop());state.stream=null;state.recorder=null;state.busy=false;updateControls();notice(error.name==='NotAllowedError'?'Microphone access was declined. Allow it in your browser or use a recording.':'The microphone could not be started. Check your input device or use a recording.',true);}
}
$('record').addEventListener('click',record);$('upload').addEventListener('click',()=>$('audio-file').click());
$('audio-file').addEventListener('change',async event=>{const file=event.target.files[0];if(file)await processTake(file,takeSettings());event.target.value='';});
$('analyze').addEventListener('click',async()=>{state.busy=true;updateControls();try{await automaticAnalysis();}finally{state.busy=false;updateControls();}});
$('clear').addEventListener('click',()=>{clearTake();notice('Take cleared from this tab. Cloud-provider records and downloaded files are not affected.');});
$('cloud-consent').addEventListener('change',updateControls);
$('transcript').addEventListener('input',()=>{state.words=[];state.wordStatus='edited';invalidateFeedback();renderResults();$('transcription-status').textContent='Edited transcript. Word timing links were removed; pace now uses detected audio activity.';$('coaching-status').textContent='';$('analyze').hidden=!state.caps.transcription;$('analyze').textContent='Analyze original recording again';});
$('language').addEventListener('change',updateTopics);$('topic').addEventListener('change',updatePrompt);$('custom-topic').addEventListener('input',updatePrompt);
document.querySelectorAll('input[name="exercise"]').forEach(input=>input.addEventListener('change',updatePrompt));
$('new-prompt').addEventListener('click',()=>{state.passageIndex++;updatePrompt();});
$('about-open').addEventListener('click',()=>$('about').showModal());$('about-close').addEventListener('click',()=>$('about').close());
$('download').addEventListener('click',()=>{const data={product:'keasy',version:2,created_at:new Date().toISOString(),practice:state.take,...summary(),report:state.report,transcript:$('transcript').value,feedback:state.feedback,measurement_note:'Quiet gaps and word timestamps are estimates, not a clinical fluency assessment.'};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`keasy-session-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
window.addEventListener('beforeunload',()=>{stopLiveMeter();state.stream?.getTracks().forEach(t=>t.stop());if(state.url)URL.revokeObjectURL(state.url);});
updateTopics();drawWave();updateControls();
fetch('/api/status').then(r=>{if(!r.ok)throw new Error();return r.json();}).then(caps=>{state.caps=caps;$('connection-status').textContent=caps.transcription?'Automatic word analysis is connected.':'Automatic word analysis is not connected yet.';updateControls();}).catch(()=>{$('connection-status').textContent='Cloud status is unavailable. Local recording still works.';updateControls();});
