import {show,esc,toast} from "./common.js";
import qrcode from "./qrcode.js";
let promptEvent;
window.addEventListener("beforeinstallprompt", e=>{
  e.preventDefault();
  promptEvent=e;
});
window.addEventListener("appinstalled", ()=>{
  promptEvent=null;
  document.querySelector("#modal:has([data-install-info])")?.close();
  toast("SmartDine installed");
});
if (isSecureContext && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(()=>console.warn("Offline page unavailable"));
document.addEventListener("click",async e=>{
  if(e.target.closest("[data-native-install]") && promptEvent){
    const pending=promptEvent;
    promptEvent=null;
    e.target.closest("button").hidden=true;
    try {await pending.prompt()} catch {toast("Use the browser menu to install")}
    return;
  }
  if(!e.target.closest("[data-install]"))return;
  const installed=matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const url=location.origin+"/";
  let share="<p>This address is local. To connect phones on different networks, host SmartDine at a shared HTTPS address and open it on each device.</p>";
  if(location.protocol==="https:" && !["localhost","127.0.0.1","[::1]"].includes(location.hostname)){
    const qr=qrcode(0,"M");
    qr.addData(url);
    qr.make();
    share=`<div class="installQR">${qr.createSvgTag({cellSize:5,alt:"Open SmartDine on another device"})}<strong>Scan to open SmartDine</strong><small>${esc(url)}</small></div>`;
  }
  show(installed?"SmartDine is installed":"Install SmartDine",`<div class="form" data-install-info>
  ${!installed && promptEvent?'<button class="btn primary" data-native-install>Install on this device</button>':""}
  ${share}
  <div><b>iPhone · Safari</b><br>Share → Add to Home Screen → Open as Web App → Add.</div>
  <div><b>Android · Chrome</b><br>Menu ⋮ → Add to Home screen → Install.</div>
  <small>Install before ordering. Each device has its own cart and guest session. Staff can sign in from Account to see restaurant orders. An internet connection is required for remote access.</small></div>`);
});
