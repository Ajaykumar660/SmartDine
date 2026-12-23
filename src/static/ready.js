import {store,toast} from "./common.js";

const key="smartdine:ready-sound";
let enabled=localStorage.getItem(key)!=="off";
let audio;
const speech=window.speechSynthesis;
const message="Your food is ready.";

export function soundControls(){
  return `<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:16px 0">
  <button type="button" class="btn outlined small" data-sound="toggle" aria-pressed="${enabled}">Ready sound · ${enabled?"On":"Off"}</button>
  <button type="button" class="btn outlined small" data-sound="preview">Preview voice</button></div>`;
}

function unlock(){
  try {
    const Context=window.AudioContext || window.webkitAudioContext;
    if(Context) audio ??= new Context();
    if(audio && audio.state!=="running") audio.resume().catch(()=>{});
    speech?.getVoices();
  } catch {}
}

const cartKey="smartdine:cart-sound";
let cartEnabled=localStorage.getItem(cartKey)!=="off";

export function cartSoundButton(){
  return `<button type="button" class="btn outlined small" data-sound="cart" aria-pressed="${cartEnabled}">Cart sound · ${cartEnabled?"On":"Off"}</button>`;
}

export function cartPop(){
  if(!cartEnabled)return;
  try {
    unlock();
    if(!audio || audio.state==="closed")return;
    const t=audio.currentTime;
    const tone=audio.createOscillator(), level=audio.createGain();
    tone.frequency.setValueAtTime(470,t);
    tone.frequency.exponentialRampToValueAtTime(930,t+.045);
    tone.frequency.exponentialRampToValueAtTime(840,t+.1);
    level.gain.setValueAtTime(0,t);
    level.gain.linearRampToValueAtTime(.115,t+.006);
    level.gain.exponentialRampToValueAtTime(.0001,t+.145);
    tone.connect(level).connect(audio.destination);
    tone.start(t);
    tone.stop(t+.15);
  } catch { /* Audio is optional. */ }
}

let timer;
function stop(){
  clearTimeout(timer);
  speech?.cancel();
}
function announce(){
  stop();
  unlock();
  if(audio?.state==="running"){
    [659.25,987.77].forEach((freq,i)=>{
      const t=audio.currentTime+i*.14;
      const note=audio.createOscillator(), gain=audio.createGain();
      note.frequency.value=freq;
      gain.gain.setValueAtTime(0,t);
      gain.gain.linearRampToValueAtTime(.13,t+.014);
      gain.gain.exponentialRampToValueAtTime(.0001,t+.43);
      note.connect(gain).connect(audio.destination);
      note.start(t);
      note.stop(t+.45);
    });
  }
  if(speech && window.SpeechSynthesisUtterance){
    timer=setTimeout(()=>{
      const line=new SpeechSynthesisUtterance(message);
      const voices=speech.getVoices().filter(v=>/^en[-_]/i.test(v.lang));
      const voice=voices.find(v=>/natural|enhanced|premium/i.test(v.name)) ||
        voices.find(v=>v.lang==="en-IN") || voices.find(v=>v.default) || voices[0];
      if(voice)line.voice=voice;
      line.lang=voice?.lang || "en-IN";
      line.rate=.94;
      line.onerror=e=>{
        if(!["canceled","interrupted"].includes(e.error)) toast("Voice unavailable. Check your device speech settings.");
      };
      speech.speak(line);
    },480);
  } else if(!audio) toast("This browser supports visual alerts only.");
}

if(!store.staff){
  document.addEventListener("click",e=>{
    const button=e.target.closest("[data-sound]");
    if(button?.dataset.sound==="cart"){
      cartEnabled=!cartEnabled;
      localStorage.setItem(cartKey,cartEnabled?"on":"off");
      button.setAttribute("aria-pressed",String(cartEnabled));
      button.textContent="Cart sound · "+(cartEnabled?"On":"Off");
      return;
    }
    if(button?.dataset.sound==="toggle"){
      enabled=!enabled;
      localStorage.setItem(key,enabled?"on":"off");
      button.setAttribute("aria-pressed",String(enabled));
      button.textContent="Ready sound · "+(enabled?"On":"Off");
      if(!enabled) stop();
    }
    if(enabled)unlock();
    if(button?.dataset.sound==="preview")announce();
  });
  window.addEventListener("pagehide",stop);
}

export function readyAlert(before,after){
  if(store.staff || !before)return;
  const previous=new Map(before.visits.flatMap(v=>v.orders.map(o=>[o.id,o.status])));
  const ready=after.visits.flatMap(v=>v.orders).filter(o=>
    o.status==="ready" && previous.has(o.id) && previous.get(o.id)!=="ready");
  if(!ready.length)return;
  let popup=document.getElementById("food-ready");
  if(!popup){
    popup=document.createElement("dialog");
    popup.id="food-ready";
    popup.setAttribute("aria-labelledby","ready-title");
    popup.style.cssText="max-width:min(380px,92vw);text-align:center;padding:32px 22px;border-radius:26px;border:none;background:#fffaf4;color:#064e3b";
    popup.innerHTML=`<img src="/static/logo.svg" width="68" alt=""><h2 id="ready-title" style="margin:15px 0 8px">Your food is ready!</h2><p style="margin-bottom:22px"></p><button type="button" class="btn primary wide">Got it</button>`;
    popup.querySelector("button").onclick=()=>popup.close();
    popup.onclose=()=>{ stop(); popup.remove(); };
    document.body.append(popup);
  }
  popup.querySelector("p").textContent=ready.map(o=>"Order #SD"+(1000+o.id)).join(", ");
  if(!popup.open)popup.showModal();
  if(enabled)announce();
}

