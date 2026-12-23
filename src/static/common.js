import upiQR from "./qrcode.js";
export const by = (s) => document.querySelector(s);
export const app = by("#app"),
  modal = by("#modal");
export const store = {
  data: null,
  staff: location.pathname !== "/",
  page: "",
  selected: 0,
  busy: false,
};
export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
export const icon = (id, size = 19) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><use href="/static/icons.svg#${id}"/></svg>`;
export const brand = `<a href="/" class="brand"><img src="/static/logo.svg" alt="">SmartDine</a>`;
export const money = (n) =>
  "₹" +
  (n / 100).toLocaleString("en-IN", {
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
export const paise = (n) => Math.round(Number(n) * 100);
// crypto.randomUUID needs HTTPS. Guest phones can use getRandomValues on local HTTP.
export function requestId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  return Array.from(
    b,
    (v, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + v.toString(16).padStart(2, "0"),
  ).join("");
}
export const rate = (n) => n / 100 + "%";
export const pad = (n) => String(n).padStart(2, "0");
export const clock = (s, date = false) =>
  new Date(s).toLocaleString("en-IN", {
    ...(date ? { day: "numeric", month: "short" } : {}),
    hour: "numeric",
    minute: "2-digit",
  });
export const act = (action, txt, cls = "", extra = "") =>
  `<button type="button" class="${cls}" data-act="${action}" ${extra}>${txt}</button>`;
export const pick = (val, opts) =>
  opts
    .map(
      ([v, l]) =>
        `<option value="${esc(v)}" ${String(v) === String(val) ? "selected" : ""}>${esc(l)}</option>`,
    )
    .join("");
export const field = (name, label, value = "", attrs = "") =>
  `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
export const select = (name, label, value, opts) =>
  `<label>${label}<select name="${name}">${pick(value, opts)}</select></label>`;
export const check = (name, label, on) =>
  `<label class="check"><input type="checkbox" name="${name}" ${on ? "checked" : ""}>${label}</label>`;
export const submit = (txt, cls = "primary") =>
  `<button type="submit" class="btn wide ${cls}">${txt}</button>`;
export const empty = (ico, title, hint, cta = "") =>
  `<div class="empty">${icon(ico, 36)}<h3>${esc(title)}</h3><p>${esc(hint)}</p>${cta}</div>`;
export const test = `<span class="test">${icon("info", 15)} Test mode · No money moves</span>`;
export const photo = (key, cls = "") => {
  const i = store.data.photos.indexOf(key);
  return i < 0
    ? `<div class="photo fallback ${cls}">${icon("chef-hat", 44)}</div>`
    : `<div class="photo ${cls}" style="--col:${i % 3};--row:${Math.floor(i / 3)}"><i></i></div>`;
};
export const label = {
  placed: "Placed",
  accepted: "Accepted",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
  cancelled: "Cancelled",
  paid: "Paid · Test",
  open: "Open",
  requested: "Bill requested",
};
export const status = (s) => `<span class="status ${s}">${label[s] || esc(s)}</span>`;
export const tableName = (v) => "Table " + pad(v.number);
export const active = (v) => ["open", "requested"].includes(v.state);
export const served = (v) => v.orders.every((o) => ["served", "cancelled"].includes(o.status));
export const visitBy = (id) => store.data.visits.find((v) => v.id === Number(id));
export const dueLabel = (v) =>
  v.state === "paid" ? (v.manual?"UPI · Manually confirmed":"Paid · Test") : v.paid ? "Part paid · Test" : "Unpaid";
export const line = (a, b, cls = "") =>
  `<div class="row ${cls}"><span>${a}</span><span>${b}</span></div>`;
export function totals(v) {
  return `<div class="totals">
 ${line("Subtotal", money(v.subtotal))}
 ${v.discount ? line("Discount" + (v.discount_type === "percent" ? " (" + rate(v.discount_value) + ")" : ""), "−" + money(v.discount), "green") : ""}
 ${line("CGST (" + rate(v.cgst) + ")", money(v.central))}
 ${line("SGST (" + rate(v.sgst) + ")", money(v.stateTax))}
 ${line("Total", money(v.total), "grand")}
 ${v.paid ? line(v.manual?"UPI · Manually confirmed":"Test payments", money(v.paid)) + line("Balance due", money(v.due), "strong") : ""}
 </div>`;
}
function paymentMethod(p) {
  if(p.mode==="manual")return "UPI · Bank ref "+esc(p.reference);
  if (p.test_card === "visa") return "Visa •• 4242";
  if (p.test_card === "mastercard") return "Mastercard •• 4444";
  return p.method.toUpperCase();
}
export function manualUPI(v,full=false){
  if(!v.manual || v.state!=="requested" || !v.due)return "";
  const {upi,holder,tr}=v.manual;
  const params={pa:upi,pn:holder,tr,tn:"SmartDine INV"+(1000+v.id),am:(v.due/100).toFixed(2),cu:"INR"};
  const uri="upi://pay?"+Object.entries(params).map(([k,val])=>k+"="+encodeURIComponent(val)).join("&");
  const qr=upiQR(0,"M");
  qr.addData(uri);
  qr.make();
  return `<section class="center" style="border:2px solid #07513d;border-radius:18px;padding:16px;overflow-wrap:anywhere;break-inside:avoid;margin:16px 0">
  <strong>Real UPI transfer · ${money(v.due)}</strong>
  <div class="qrImage" style="width:100%;max-width:${full?350:250}px;margin:auto">${qr.createSvgTag({cellSize:5,alt:"UPI payment for invoice "+(1000+v.id)})}</div>
  ${full?"":`<a class="btn outlined wide noPrint" href="/checkout/?upi=${v.id}${store.staff?"&amp;staff=1":""}">Show large UPI QR</a>`}
  <b>${esc(holder)}</b><p>${esc(upi)} · #INV${1000+v.id}</p>
  <small>Scan in a UPI app. Check the recipient and amount before approving. Pay only once. Awaiting manager confirmation.</small>
  </section>`;
}
function receivingDetails(v){
  if(v.manual)return manualUPI(v);
  const b=store.data.bank;
  if(!b?.enabled || v.state!=="requested" || !v.due) return "";
  return `<section style="overflow-wrap:anywhere;border:1px solid #b4d5c7;border-radius:14px;padding:15px;margin:16px 0;break-inside:avoid">
    <strong>Manual transfer · ${money(v.due)}</strong>
    <p>${esc(b.holder)}</p>
    ${b.upi?"<p>UPI ID · "+esc(b.upi)+"</p>":""}
    ${b.account?"<p>"+esc(b.bank_name)+"<br>Account · "+esc(b.account)+"<br>IFSC · "+esc(b.ifsc)+"</p>":""}
    <small>Reference #INV${1000+v.id}. Confirm details with staff before transferring. SmartDine cannot verify bank transfers. Test payments do not send money.</small>
  </section>`;
}
export function invoice(v) {
  const lines = v.orders.filter((o) => o.status !== "cancelled").flatMap((o) => o.lines);
  return `<div class="invoice">
 <div class="center"><h3>${esc(v.name)}</h3><p>${esc(v.address)}</p>${v.manual?"":test}</div>
 <hr>${line(`<strong>#INV${1000 + v.id} · ${tableName(v)}</strong>`, v.manual?status(v.state==="paid"?"Manually confirmed":"Awaiting UPI"):status(v.state === "paid" ? "paid" : v.paid ? "Part paid" : "Unpaid"))}
 <p>${clock(v.closed || v.created, true)} · ${new Date(v.closed || v.created).getFullYear()}</p>
 <div class="billLine muted"><span>Item</span><span>Qty</span><span>Price</span><span>Amount</span></div>
 ${lines.map((l) => `<div class="billLine"><span>${esc(l.name)}</span><span>${l.qty}</span><span>${money(l.price)}</span><b>${money(l.price * l.qty)}</b></div>`).join("")}
 ${totals(v)}${receivingDetails(v)}
 ${v.payments.map((p) => line(`${paymentMethod(p)} · #TX${p.id} · ${clock(p.time)}`, money(p.amount), "muted")).join("")}
 </div>`;
}
export function show(title, body, cls = "") {
  modal.className = cls;
  modal.innerHTML = `<div class="modalHead"><h2 id="modal-title">${esc(title)}</h2>${act("close", icon("x"), "circle", 'aria-label="Close"')}</div><div class="inside">${body}<div id="formError" role="alert" hidden></div></div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
let timer;
export function toast(msg) {
  const el = by("#toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (el.hidden = true), 3200);
}
export function error(msg) {
  if (modal.open) {
    const el = by("#formError");
    el.hidden = false;
    el.textContent = msg;
    el.scrollIntoView({ block: "nearest" });
  } else toast(msg);
}
export async function api(action, body) {
  let guest = localStorage.getItem("sd:guest");
  if (!guest) {
    guest = crypto.randomUUID();
    localStorage.setItem("sd:guest", guest);
  }
  const headers = { "X-SD-Guest": guest, "X-SD-Staff": sessionStorage.getItem("sd:staff") || "" };
  let response;
  try {
    response = await fetch(
      "/api/" + action,
      body
        ? {
            method: "POST",
            body: JSON.stringify(body),
            headers: { ...headers, "Content-Type": "application/json" },
          }
        : { headers, cache: "no-store" },
    );
  } catch {
    throw new Error("Connection lost. Check your connection and retry.");
  }
  const data = await response.json().catch(() => ({ error: "Service unavailable. Please try again." }));
  if (data.error || !response.ok) {
    const e = new Error(data.error || "Unable to complete request.");
    e.status = response.status;
    throw e;
  }
  if (["login","setup-manager","recover-manager"].includes(action)) sessionStorage.setItem("sd:staff", data.session);
  if (action === "logout") sessionStorage.removeItem("sd:staff");
  return data;
}
export function receipt(id) {
  const v = visitBy(id);
  show(
    v.state === "paid" ? (v.manual?"UPI receipt":"Test receipt") : "Itemized bill",
    invoice(v) + act("print", icon("printer") + "Print / Save PDF", "btn primary wide noPrint"),
    "printable",
  );
}
