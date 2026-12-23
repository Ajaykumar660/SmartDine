import qrcode from "./qrcode.js";
import { manualUPI, app, api, brand, esc, icon, money, pad, test } from "./common.js";
const query = new URLSearchParams(location.search);
const staff = query.get("staff")==="1";
const back = staff?"/billing/":"/#orders";
let busy=false, monitor;
function testQR(){
  const code=qrcode(0,"M");
  code.addData(location.origin+"/checkout/#"+location.hash.slice(1));
  code.make();
  return `<div class="qrImage" style="margin:18px auto">${code.createSvgTag({cellSize:5,alt:"Open test checkout on another device"})}</div>
  <b>Scan with a phone camera</b><p>Opens this test checkout on another device. This is not a UPI payment code.</p>`;
}
async function showUPI(){
  if(busy)return;
  busy=true;
  document.title="SmartDine · UPI QR";
  try{
    const data=await api(staff?"state?scope=staff":"state");
    const v=data.visits.find(item=>item.id===Number(query.get("upi")));
    if(!v?.manual)throw Error("This UPI request is no longer available. Return to the bill.");
    const body=v.state==="paid"?"<h3>Bank credit confirmed by manager</h3><p>Do not pay again.</p>":manualUPI(v,true);
    const html=`<section class="panel center">${brand}<hr><p>Table ${pad(v.number)} · #INV${1000+v.id}</p>${body}<a href="${back}" class="btn outlined wide">Back to bills</a></section>`;
    if(app.dataset.version!==String(v.version)){
      app.innerHTML=html;
      app.dataset.version=String(v.version);
    }
    if(v.state==="paid")clearInterval(monitor);
  }catch(e){
    clearInterval(monitor);
    app.innerHTML=`<section class="panel center">${brand}<h3>QR unavailable</h3><p role="alert">${esc(e.message)}</p><a class="btn outlined wide" href="${back}">Back to bills</a></section>`;
  }finally{busy=false;}
}
const key = location.hash.slice(1);
function display(content) {
  app.innerHTML = `<section class="panel center">${brand}<hr>${test}${content}</section>`;
}
function problem(message) {
  clearInterval(monitor);
  display(
    `<h2>Checkout unavailable</h2><p role="alert">${esc(message)}</p><button class="btn outlined">Check again</button><a href="/#orders" class="btn primary wide">My orders</a>`,
  );
  app.querySelector("button").onclick = () => update("qr-preview");
}
async function update(action) {
  try {
    if (!key) return problem("Scan a valid SmartDine test QR code.");
    const info = await api(action, { key });
    const paid = !!info.payment;
    clearInterval(monitor);
    if(!paid)monitor=setInterval(async()=>{
      if(document.hidden || busy)return;
      busy=true;
      try{
        const next=await api("qr-preview",{key});
        if(next.payment)await update("qr-preview");
      }catch(e){problem(e.message)}
      finally{busy=false;}
    },4000);
    display(`
 ${paid?`<div class="checkoutMark">${icon("circle-check",33)}</div>`:""}
 <h3>${esc(info.restaurant)}</h3>
 <p>Table ${pad(info.table)} · #INV${info.invoice}</p>
 <h2>${money(info.amount)}</h2>
 ${paid ? `<h3>Test payment recorded</h3><p>QR · #TX${info.payment}</p><small>This amount was recorded once. Return to your bill to see the remaining balance.</small>` : `${testQR()}<button class="btn primary wide">Confirm QR test payment</button>`}`);
    if (!paid)
      app.querySelector("button").onclick = (e) => {
        clearInterval(monitor);
        e.currentTarget.disabled = true;
        update("qr-redeem");
      };
  } catch (e) {
    problem(e.message);
  }
}
window.addEventListener("hashchange", () => location.reload());
if(query.has("upi")){
  monitor=setInterval(()=>{if(!document.hidden)showUPI();},3000);
  showUPI();
}else update("qr-preview");
