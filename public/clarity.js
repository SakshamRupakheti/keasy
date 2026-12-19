const $=id=>document.getElementById(id);
const storageKey='keasy.sound-history.v1';
const local=['localhost','127.0.0.1'].includes(location.hostname) && location.protocol==='http:';
const score=value=>value==null?'Withheld':value+'%';
function element(tag,text,kind){
  const node=document.createElement(tag);
  node.textContent=text;
  if(kind)node.className=kind;
  return node;
}

function paint(canvas,peaks,phones,duration,selected){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  const max=Math.max(.01,...peaks);
  ctx.fillStyle='#69806b';
  peaks.forEach((p,i)=>ctx.fillRect(i*w/peaks.length,h/2-p/max*h/2,w/peaks.length-1,p/max*h));
  for(const phone of phones){
    ctx.fillStyle=phone===selected?'#8a352d':'#263c3270';
    ctx.fillRect(phone.start_time/duration*w,0,phone===selected?4:1,h);
  }
}

export function soundReview(state,update,record){
  let check,source,report,replayStop,historyId;
  const panel=$('clarity'),target=$('target'),confirm=$('intent'),out=$('sound-result');
  const skip=element('label','','check');
  skip.id='sound-only-label';
  const toggle=document.createElement('input');
  toggle.type='checkbox';toggle.id='sound-only';
  skip.append(toggle,element('span','Skip automatic transcription for sound practice. Enter your own words or use the passage.'));
  $('connection-status').after(skip);
  const player=$('playback'),status=$('sound-state');
  const stopClip=()=>{if(replayStop)player.removeEventListener('timeupdate',replayStop);replayStop=null;};
  player.addEventListener('pause',stopClip);
  function reset(){
    stopClip();
    report=null;
    historyId=null;
    out.replaceChildren();
    try{$('sound-history').hidden=!saved().length;}catch{$('sound-history').hidden=true;}
    $('save-score').hidden=true;
    $('save-score').disabled=false;
    $('progress-note').textContent='';
    status.textContent='';
  }
  function clear(){
    check?.abort();
    reset();
    panel.hidden=true;
    target.value='';
    confirm.checked=$('interference').checked=false;
  }
  function prepare(){
    if(!local||state.take?.language!=='English')return;
    reset();
    panel.hidden=false;
    source=state.take.retry?'retry':state.take.exercise==='read'&&!state.take.upload?'script':'transcript';
    target.value=state.take.retry||(source==='script'?state.take.prompt:$('transcript').value);
    confirm.checked=false;
    $('target-source').textContent=source==='script'?'Reading passage. Edit it if you read only part.':
      source==='retry'?'Practice word. Check it against this attempt.':target.value?'Transcript hypothesis. Edit it or leave it empty for sounds only.':'Enter the intended words or leave empty for sounds only.';
  }
  function lock(locked){
    for(const node of panel.querySelectorAll('button,input,textarea')){
      if(node.id!=='cancel-check'&&node.id!=='save-score')node.disabled=locked;
    }
    $('cancel-check').hidden=!check;
  }
  target.oninput=()=>{reset();source='manual';confirm.checked=false;$('target-source').textContent='Your own reference.';};
  confirm.onchange=reset;
  $('interference').onchange=reset;
  $('cancel-check').onclick=()=>check?.abort();

  function play(phone,canvas){
    stopClip();
    paint(canvas,state.analysis.peaks,report.phones,state.analysis.duration,report.phones[phone.phone_index]||phone);
    const until=phone.end_time+.18;
    player.currentTime=Math.max(0,phone.start_time-.18);
    replayStop=()=>{if(player.currentTime>=until)player.pause();};
    player.addEventListener('timeupdate',replayStop);
    player.play().catch(()=>{stopClip();status.textContent='Use the audio player to replay this take.';});
  }
  function soundButton(index,label,canvas){
    const p=report.phones[index],button=element('button',label,'sound-token');
    button.title='Replay near '+p.start_time.toFixed(3)+' s';
    button.setAttribute('aria-label',label+' · '+button.title);
    button.onclick=()=>play(p,canvas);
    return button;
  }
  function vowelReview(canvas){
    const v=report.vowels;
    if(!v)return;
    const pane=element('details','','vowel-review');
    const timed=v.observations.filter(o=>o.segment).length;
    pane.append(element('summary','Vowel tracks · '+timed+' of '+v.observations.length+' timed'));
    const note=v.status==='uncalibrated'?'Vowel scoring is uncalibrated. Corrections are off.':'Vowels assessed · '+v.assessed+' of '+v.aligned_targets;
    pane.append(element('p',note+' Raw agreement below compares dictionary sounds. Accent differences can change that number.','field-help'));
    const observed=new Map(v.observations.map(o=>[o.phone_index,o]));
    const events=new Map(v.events.filter(e=>e.phone_index!=null).map(e=>[e.phone_index,e]));
    const hz=values=>values?.map(n=>n==null?'?':Math.round(n)).join(' / ')||'Unavailable';
    for(const o of v.observations){
      const e=events.get(o.phone_index),s=o.segment;
      const line=element('details','','sound-word');
      const label=(e?e.word+' · ':'')+'/'+o.observed_ipa+'/';
      line.append(element('summary',label+(s?' · '+s.start_time.toFixed(3)+'–'+s.end_time.toFixed(3)+' s':' · Untimed')));
      if(e?.expected_ipa.length){
        line.append(element('p','Reference variants · /'+e.expected_ipa.join('/, /')+'/'));
      }
      if(s){
        const replay=element('button','Replay /'+o.observed_ipa+'/ with context','sound-token');
        replay.onclick=()=>play({...s,phone_index:o.phone_index},canvas);
        line.append(replay,element('p','Estimated duration '+Math.round(s.duration_ms)+' ms · Pitch at 20%, 50%, 80% · '+hz(s.f0_hz)+' Hz'));
        s.formants_hz.forEach((row,i)=>line.append(element('p',Math.round(s.fractions[i]*100)+'% · F1 / F2 / F3 · '+hz(row)+' Hz','field-help')));
        line.append(element('p','Change from 20% to 80% · '+hz(s.delta_hz)+' Hz','field-help'));
      }
      line.append(element('p',['Raw model support '+(100*o.model_support).toFixed(1)+'%',...o.issues].join(' · '),'field-help'));
      if(e?.suggestion)line.append(element('p',e.suggestion+' Confidence '+(100*e.confidence).toFixed(1)+'%.'));
      pane.append(line);
    }
    for(const e of v.events){
      if(!observed.has(e.phone_index))pane.append(element('p',e.word+' · No vowel track for the reference sound.','field-help'));
    }
    for(const item of v.recurring)pane.append(element('p',item.lexical_set+' → /'+item.observed_ipa+'/ · '+item.count+' times'));
    out.append(pane);
  }
  function render(){
    const {phones,words,coverage,agreement_score,evidence}=report;
    status.textContent=[...report.flags,...(evidence?.warnings||[])].join(' · ');
    if(!phones.length){status.textContent||='No sounds resolved. Try a clearer recording.';return;}
    const canvas=element('canvas','');
    canvas.width=900;canvas.height=86;
    canvas.setAttribute('aria-label','Recording with estimated sound markers. Use the sound buttons below for replay.');
    paint(canvas,state.analysis.peaks,phones,state.analysis.duration);
    const raw=element('details','');
    raw.append(element('summary','Heard sounds and possible words'));
    phones.forEach((p,i)=>raw.append(soundButton(i,p.ipa,canvas)));
    raw.append(element('p','Dictionary matches can overlap. A question mark means no exact match.','field-help'));
    for(const arc of report.acoustic_lattice){
      const text=arc.start_time.toFixed(2)+' s · '+(arc.candidates.join(' / ')||'?');
      raw.append(soundButton(arc.first,text,canvas));
    }
    out.append(canvas,element('p','0 s   ·   Sound markers   ·   '+state.analysis.duration.toFixed(2)+' s','field-help'),raw);
    vowelReview(canvas);
    out.append(element('h4',coverage+'% coverage   ·   '+score(agreement_score)+' agreement on scored sounds'));
    const mean=phones.reduce((s,p)=>s+p.posterior,0)/phones.length;
    out.append(element('p','Mean model support '+(100*mean).toFixed(1)+'%. Confidence is uncalibrated. Agreement compares supported sounds with your target. It does not measure intelligibility.','field-help'));
    if(!confirm.checked)out.append(element('p','Confirm your intended words and run again to see eligible scores.','field-help'));
    for(const word of words){
      const section=element('details','','sound-word');
      section.append(element('summary',word.word+'   ·   '+score(word.agreement_score)));
      if(word.reason)section.append(element('p',word.reason,'field-help'));
      if(word.alignment){
        const names=word.candidates.join(', ')||'Unknown';
        section.append(element('p','Dictionary matches for this aligned span · '+names+(word.distance?' (one edit)':'')));
        section.append(element('p','Target   /'+word.expected_ipa.join(' ')+'/'));
        section.append(element('p','Heard   /'+word.observed_ipa.join(' ')+'/'));
        for(const diff of word.alignment){
          const label=(diff.expected||'∅')+(diff.type==='match'?'':' → '+(diff.observed||'∅'));
          const control=diff.phone_index==null?element('span',label,'sound-token'):soundButton(diff.phone_index,label,canvas);
          if(diff.type!=='match'&&diff.vowel_event==null)control.classList.add('difference');
          section.append(control);
        }
        for(const diff of word.mismatches){
          if(diff.vowel_event!=null){
            const e=report.vowels.events[diff.vowel_event];
            section.append(element('p',e.variant_supported?'Recognized reference variant.':
              'Vowel alignment · '+e.edit+' · '+(e.suggestion||e.reason||e.decision),'field-help'));
            continue;
          }
          const time=diff.start_time==null?'No timed sound':diff.start_time.toFixed(3)+'–'+diff.end_time.toFixed(3)+' s';
          section.append(element('p',time+' · Possible '+diff.type+' · /'+(diff.expected||'∅')+'/ → /'+(diff.observed||'∅')+'/'));
          if(diff.phone_index!=null){
            const p=phones[diff.phone_index],frame=evidence.frames[p.frame_index];
            const measurements=['Model support '+(100*p.posterior).toFixed(1)+'%'];
            const cue=report.targets[diff.expected];
            for(const key of cue?.features||[]){
              const value=p[key]??frame[key];
              if(value==null)continue;
              if(key==='formants_hz'&&value.every(Number.isFinite))measurements.push('F1–F3 '+value.map(Math.round).join(', ')+' Hz');
              if(key==='f0_hz')measurements.push('Pitch '+Math.round(value)+' Hz');
              if(key==='centroid_hz')measurements.push('Spectral center '+Math.round(value)+' Hz');
              if(key==='bandwidth_hz')measurements.push('Bandwidth '+Math.round(value)+' Hz');
              if(key==='frication_seconds')measurements.push('Possible friction '+Math.round(value*1000)+' ms');
              if(key==='vot_seconds')measurements.push('Estimated voice onset lag '+Math.round(value*1000)+' ms');
            }
            section.append(element('p',measurements.join(' · '),'field-help'));
          }
          if(diff.expected&&word.reference_confirmed){
            const cue=report.targets[diff.expected];
            if(word.agreement_score==null)section.append(element('p','Practice reference only. The recording is inconclusive.','field-help'));
            section.append(element('p','If you want to practice /'+diff.expected+'/, try this. '+cue.instruction));
            section.append(element('p',[cue.practice_words.join(', '),...cue.minimal_pairs.map(pair=>pair.join(' / '))].join(' · '),'field-help'));
          }
        }
        const retry=element('button','Record “'+word.word+'” again','text-button');
        retry.onclick=()=>{
          if($('language').value!=='English'||$('transcription-engine').value!=='local'){
            status.textContent='Select English and on-device recognition to practice a word.';return;
          }
          $('record').scrollIntoView({block:'center'});
          record(word.word);
        };
        section.append(retry);
      }
      out.append(section);
    }
    out.append(element('p','Select a sound to hear it with surrounding audio. Markers show model emissions, not exact sound boundaries. Accent and speaker differences can affect matches.','field-help'));
    if(agreement_score!=null)history(report);
  }

  function saved(){
    const values=JSON.parse(localStorage.getItem(storageKey)||'[]');
    return Array.isArray(values)?values:[];
  }
  async function history(current){
    try{
      const key=new TextEncoder().encode(target.value.trim().toLowerCase());
      const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',key))).join('.');
      if(current!==report)return;
      historyId=id;
      $('save-score').hidden=false;
      $('sound-history').hidden=false;
      const entries=saved().filter(row=>row.id===id);
      $('progress-note').textContent=entries.length?'Earlier takes · '+entries.slice(-5).map(row=>
        new Date(row.date).toLocaleDateString()+' '+score(row.score)+' ('+row.coverage+'% covered)').join(' · '):'No previous scores saved for these words.';
    }catch{$('sound-history').hidden=true;status.textContent='Browser storage unavailable. Results remain in this tab.';}
  }
  $('save-score').onclick=()=>{
    if(!report||!historyId||state.busy)return;
    try{
      const entry={id:historyId,date:Date.now(),score:report.agreement_score,coverage:report.coverage};
      localStorage.setItem(storageKey,JSON.stringify([...saved(),entry].slice(-100)));
      $('save-score').disabled=true;
      $('progress-note').textContent+=' Saved in this browser.';
    }catch{$('progress-note').textContent='Could not save in this browser.';}
  };
  $('erase-scores').onclick=()=>{
    if(!window.confirm('Remove all saved sound scores from this browser?'))return;
    try{localStorage.removeItem(storageKey);$('progress-note').textContent='Saved comparisons cleared.';$('save-score').disabled=false;}
    catch{$('progress-note').textContent='Browser storage unavailable.';}
  };
  $('compare').onclick=async()=>{
    if(state.busy||!local||!state.pcm)return;
    reset();
    const controller=check=new AbortController();
    state.busy=true;update();
    status.textContent='Checking sounds on this computer. Longer recordings can take several minutes.';
    const meta={timeline:state.analysis.timeline,speech:state.analysis.speech||[],
      reference:{source,text:target.value.trim(),confirmed:confirm.checked&&!!target.value.trim()},
      interference:$('interference').checked};
    try{
      const response=await fetch('/local/clarity',{method:'POST',signal:controller.signal,
        body:new Blob([JSON.stringify(meta)+'\n',state.pcm],{type:'application/octet-stream'})});
      if(response.status===404)throw Error('Start the local keasy server to check sounds.');
      const data=await response.json();
      if(!response.ok)throw Error(data.error);
      report=data;render();
    }catch(e){status.textContent=controller.signal.aborted?'Sound check cancelled.':e.message;}
    finally{check=null;state.busy=false;update();}
  };
  return {prepare,lock,clear,available:local,get result(){return report;}};
}
