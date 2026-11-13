import {analyzeSamples, countWords, findCandidates, rounded} from './metrics.js';
const $ = id => document.getElementById(id);
const state = {blob:null, url:null, analysis:null, recorder:null, stream:null, timer:null, busy:false, caps:{}, candidates:[], feedback:null, revision:0};
const prompts = {
  public_speaking:['Tell someone about something you’re making. What is it, and why does it matter to you?','Explain a small decision you made recently. What helped you choose?','Introduce a place you know well to someone who has never been there.'],
  stuttering_support:['Share something you would like a listener to know about you. Take the space you need.','Talk about something you enjoyed recently. You do not have to finish in a particular way.','Describe an idea that matters to you, using the words you want to use.']
};
let promptIndex = 0;
const mode = () => document.querySelector('input[name="mode"]:checked').value;
const notice = (text, error = false) => { $('notice').textContent = text; $('notice').classList.toggle('error',error); };
const clock = seconds => `${Math.floor(seconds/60).toString().padStart(2,'0')}:${Math.floor(seconds%60).toString().padStart(2,'0')}`;
function updateControls() {
  const recording = state.recorder?.state === 'recording';
  $('upload').disabled = state.busy || recording;
  $('record').disabled = state.busy;
  $('clear').disabled = state.busy || recording;
  $('transcribe').disabled = state.busy || recording || !state.blob || !state.caps.transcription || !$('cloud-consent').checked;
  $('coach').disabled = state.busy || recording || !state.analysis?.usable || !state.caps.coaching || !$('cloud-consent').checked || !$('transcript').value.trim();
  $('transcription-status').textContent = state.caps.transcription ? 'Review the transcript. Automatic transcription can miss or add words.' : 'Cloud transcription is not connected. You can type your transcript here.';
  $('coaching-status').textContent = state.caps.coaching ? 'Review your words and allow cloud processing to continue.' : 'Cloud coaching is not connected. You can still review and download your take.';
}
function invalidateFeedback() { state.revision++; state.feedback=null; $('feedback-area').hidden=true; }
function drawWave() {
  const canvas = $('wave'), ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const peaks = state.analysis?.peaks;
  if (!peaks) {ctx.strokeStyle='#61705c';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,125);ctx.lineTo(900,125);ctx.stroke();return;}
  const maximum = Math.max(...peaks,0.01);
  ctx.strokeStyle='#d8e3aa';ctx.lineWidth=2;
  peaks.forEach((value,index)=>{const x=(index+.5)*canvas.width/peaks.length;const height=Math.max(2,value/maximum*110);ctx.beginPath();ctx.moveTo(x,70-height/2);ctx.lineTo(x,70+height/2);ctx.stroke();});
}
function metrics() {
  const analysis=state.analysis, transcript=$('transcript').value;
  const reviewed=$('events-reviewed').checked;
  const count=type => state.candidates.filter(c=>c.type===type && c.included).length;
  return {average_pause_s:rounded(analysis?.average ?? null),max_pause_s:rounded(analysis?.maximum ?? null),
    speech_rate_wpm:analysis?.span && transcript.trim() ? Math.round(countWords(transcript)*60/analysis.span) : null,
    fillers:{status:reviewed?'user_reviewed':'unreviewed_candidates',count:count('filler')},
    repeats:{status:reviewed?'user_reviewed':'unreviewed_candidates',count:count('repeat')}};
}
function refreshMetrics() {
  const m=metrics();
  $('duration-value').textContent=state.analysis ? `${state.analysis.duration.toFixed(1)} s` : '—';
  $('pause-value').textContent=m.average_pause_s === null ? '—' : `${m.average_pause_s} s`;
  $('pace-value').textContent=m.speech_rate_wpm === null ? '—' : `${m.speech_rate_wpm} wpm`;
  updateControls();
}
function refreshCandidates() {
  state.candidates=findCandidates($('transcript').value).map(c=>({...c,included:true}));
  $('events-reviewed').checked=false;
  $('candidate-area').hidden=!state.candidates.length;
  $('candidates').replaceChildren();
  state.candidates.forEach(c=>{
    const label=document.createElement('label'), checkbox=document.createElement('input'), word=document.createElement('span'), type=document.createElement('small');
    checkbox.type='checkbox';checkbox.checked=true;word.textContent=c.text;type.textContent=c.type==='repeat'?'repeat?':'hesitation?';
    checkbox.addEventListener('change',()=>{c.included=checkbox.checked;invalidateFeedback();refreshMetrics();});
    label.append(checkbox,word,type);$('candidates').append(label);
  });
  refreshMetrics();
}
async function loadAudio(blob) {
  if (blob.size>3000000) throw new Error('Please choose an audio file smaller than 3 MB.');
  if (!blob.size) throw new Error('The recording is empty. Please try again.');
  const AudioContext=window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) throw new Error('This browser cannot analyze audio. Try a current Chrome, Edge, or Safari browser.');
  const context=new AudioContext();
  let decoded;
  try {decoded=await context.decodeAudioData(await blob.arrayBuffer());} catch {throw new Error('This audio format could not be read. Try WAV, MP3, or M4A.');} finally {await context.close();}
  if (decoded.duration>120.5) throw new Error('Please choose a recording no longer than 2 minutes.');
  const mono=new Float32Array(decoded.length);
  for(let channel=0;channel<decoded.numberOfChannels;channel++){const data=decoded.getChannelData(channel);for(let i=0;i<data.length;i++)mono[i]+=data[i]/decoded.numberOfChannels;}
  const analysis=analyzeSamples(mono,decoded.sampleRate);
  clearTake();
  state.blob=blob;state.analysis=analysis;state.url=URL.createObjectURL(blob);
  $('playback').src=state.url;$('audio-tools').hidden=false;$('review').hidden=false;$('wave-empty').hidden=true;
  $('timer').textContent=clock(decoded.duration);$('record-state').textContent='YOUR TAKE IS READY';
  $('gaps').replaceChildren();$('gap-area').hidden=!analysis.gaps.length;
  analysis.gaps.forEach(g=>{const button=document.createElement('button');button.textContent=`${clock(g.start)} · ${g.duration.toFixed(1)} s gap`;button.setAttribute('aria-label',`Play from quiet gap at ${g.start.toFixed(1)} seconds, lasting ${g.duration.toFixed(1)} seconds`);button.addEventListener('click',()=>{const a=$('playback');a.currentTime=Math.max(0,g.start-0.5);a.play().catch(()=>notice('Use the audio player to start playback.'));});$('gaps').append(button);});
  drawWave();refreshMetrics();notice(analysis.usable?'Your take is ready. Listen back, then review the words below.':'No clear audio activity was found. Check the microphone or try a clearer recording.',!analysis.usable);
}
function clearTake() {
  $('playback').pause();$('playback').removeAttribute('src');$('playback').load();
  if(state.url)URL.revokeObjectURL(state.url);
  state.url=null;state.blob=null;state.analysis=null;state.candidates=[];
  $('transcript').value='';$('cloud-consent').checked=false;$('events-reviewed').checked=false;
  $('review').hidden=true;$('audio-tools').hidden=true;$('candidate-area').hidden=true;$('wave-empty').hidden=false;
  $('wave-empty').textContent='This space is yours.';
  $('timer').textContent='00:00';$('record-state').textContent='READY WHEN YOU ARE';invalidateFeedback();drawWave();updateControls();
}
async function record() {
  if(state.recorder?.state==='recording'){state.recorder.stop();return;}
  if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder){notice('Microphone recording needs a supported browser on HTTPS or localhost. You can upload audio instead.',true);return;}
  try{
    state.busy=true;updateControls();
    state.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false,autoGainControl:false}});
    clearTake();
    const type=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
    const recorder=new MediaRecorder(state.stream,type?{mimeType:type}:undefined);state.recorder=recorder;
    let chunks=[],bytes=0;const started=Date.now();
    recorder.addEventListener('dataavailable',event=>{if(event.data.size){chunks.push(event.data);bytes+=event.data.size;if(bytes>2800000 && recorder.state==='recording')recorder.stop();}});
    recorder.addEventListener('stop',async()=>{
      clearInterval(state.timer);state.stream?.getTracks().forEach(t=>t.stop());state.stream=null;state.recorder=null;
      $('record').querySelector('span').textContent='Start recording';$('record-state').classList.remove('active');state.busy=true;updateControls();
      try {await loadAudio(new Blob(chunks,{type:recorder.mimeType}));}catch(error){notice(error.message,true);}finally{state.busy=false;updateControls();}
    });
    recorder.addEventListener('error',()=>{notice('The microphone recording was interrupted. Please try again.',true);if(recorder.state==='recording')recorder.stop();});
    recorder.start(500);state.busy=false;updateControls();
    $('record').querySelector('span').textContent='Stop recording';$('record-state').textContent='RECORDING';$('record-state').classList.add('active');$('wave-empty').textContent='Take your time.';
    notice('Recording in this tab. Your audio has not been uploaded.');
    state.timer=setInterval(()=>{const elapsed=(Date.now()-started)/1000;$('timer').textContent=clock(elapsed);if(elapsed>=120 && recorder.state==='recording')recorder.stop();},200);
  }catch(error){state.stream?.getTracks().forEach(t=>t.stop());state.stream=null;state.busy=false;updateControls();notice(error.name==='NotAllowedError'?'Microphone access was declined. Allow it in your browser or upload a recording.':'The microphone could not be started. Check your input device or upload audio.',true);}
}
async function api(path,body){const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(100000)});const data=await response.json();if(!response.ok)throw new Error(data.error||'Request failed.');return data;}
function base64(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(new Error('Could not read this recording.'));reader.readAsDataURL(blob);});}
async function transcribe(){state.busy=true;updateControls();notice('Transcribing your recording in the cloud…');try{const result=await api('/api/transcribe',{audio:await base64(state.blob),mime:state.blob.type,consent:$('cloud-consent').checked});$('transcript').value=result.text;invalidateFeedback();refreshCandidates();notice('Transcript received. Please check the words against your recording.');}catch(error){notice(error.name==='TimeoutError'?'Transcription timed out. Your recording is still here.':error.message,true);}finally{state.busy=false;updateControls();}}
function summary(){return {mode:mode(),feedback_language:$('language').value,user_goal:$('goal').value.trim(),metrics:metrics()};}
async function coach(){state.busy=true;updateControls();notice('Finding one useful next step…');const revision=state.revision;try{const result=await api('/api/coach',{session:summary(),consent:$('cloud-consent').checked});if(revision!==state.revision){notice('Your session changed while feedback was being generated. Request a fresh next step.');return;}state.feedback=result.feedback;$('feedback').textContent=result.feedback;$('feedback').lang=$('language').value==='Hindi'?'hi':'en';$('feedback-area').hidden=false;notice('Your next practice is ready.');}catch(error){notice(error.name==='TimeoutError'?'Coaching timed out. Please try again.':error.message,true);}finally{state.busy=false;updateControls();}}
$('record').addEventListener('click',record);$('upload').addEventListener('click',()=>$('audio-file').click());
$('audio-file').addEventListener('change',async event=>{const file=event.target.files[0];if(!file)return;state.busy=true;updateControls();try{await loadAudio(file);}catch(error){notice(error.message,true);}finally{state.busy=false;event.target.value='';updateControls();}});
$('clear').addEventListener('click',()=>{clearTake();notice('Take cleared from this tab. Downloaded files and cloud-provider records are not affected.');});
$('transcribe').addEventListener('click',transcribe);$('coach').addEventListener('click',coach);
$('cloud-consent').addEventListener('change',()=>{invalidateFeedback();updateControls();});
$('transcript').addEventListener('input',()=>{invalidateFeedback();refreshCandidates();});
$('events-reviewed').addEventListener('change',()=>{invalidateFeedback();refreshMetrics();});
for(const id of ['language','goal'])$(id).addEventListener('input',invalidateFeedback);
document.querySelectorAll('input[name="mode"]').forEach(input=>input.addEventListener('change',()=>{promptIndex=0;$('practice-prompt').textContent=prompts[mode()][0];$('mode-note').textContent=mode()==='stuttering_support'?'You do not need to hide repetitions or avoid words. The focus is saying what you want to say.':'Focus on sharing one clear idea. You choose what, if anything, to change.';invalidateFeedback();}));
$('new-prompt').addEventListener('click',()=>{$('practice-prompt').textContent=prompts[mode()][++promptIndex%prompts[mode()].length];});
$('about-open').addEventListener('click',()=>$('about').showModal());$('about-close').addEventListener('click',()=>$('about').close());
$('download').addEventListener('click',()=>{const data={product:'keasy',version:1,created_at:new Date().toISOString(),...summary(),transcript:$('transcript').value,feedback:state.feedback,measurement_note:'Quiet gaps are estimated from audio energy; they are not confirmed speech pauses or blocks.'};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`keasy-session-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
window.addEventListener('beforeunload',()=>{state.stream?.getTracks().forEach(t=>t.stop());if(state.url)URL.revokeObjectURL(state.url);});
drawWave();
fetch('/api/status').then(r=>{if(!r.ok)throw new Error();return r.json();}).then(caps=>{state.caps=caps;updateControls();}).catch(()=>{notice('Cloud status is unavailable. Local recording and review still work.',true);updateControls();});
