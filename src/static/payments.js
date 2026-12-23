import { requestId } from "./common.js";
import {
  act,
  api,
  by,
  esc,
  field,
  icon,
  modal,
  money,
  paise,
  select,
  show,
  store,
  submit,
  tableName,
  test,
  visitBy,
} from "./common.js";
import qrcode from "./qrcode.js";

const methods = [
  ["upi", "smartphone", "UPI"],
  ["qr", "qr-code", "QR code"],
  ["card", "credit-card", "Card"],
  ["cash", "banknote", "Cash"],
];
const cards = {
  visa: ["Visa", "4242"],
  mastercard: ["Mastercard", "4444"],
  decline: ["Declined", "0002"],
};
export function paymentShortcuts(v) {
  return (
    act("method:" + v.id + ":qr", icon("qr-code", 18) + "Test QR", "btn outlined") +
    act("method:" + v.id + ":card", icon("credit-card", 18) + "Card", "btn outlined")
  );
}
export function payDialog(id, staff, initial = "upi") {
  const v = visitBy(id);
  const choices = methods.filter(([key]) => staff || key !== "cash");
  show(
    staff ? "Record test payment" : "Test checkout",
    `
 <form data-form="${staff ? "collect" : "pay"}" class="form payForm" data-id="${id}" data-version="${v.version}" data-token="${requestId()}">
 <div>${test}</div>
 <div class="row paySummary"><span><b>${tableName(v)}</b><small>#INV${1000 + v.id}</small></span><span>Balance due<strong>${money(v.due)}</strong></span></div>
 <div class="payTabs" role="group" aria-label="Payment method">
 ${choices.map(([key, i, title]) => `<label><input name="method" value="${key}" type="radio" ${key === initial ? "checked" : ""}><span>${icon(i, 21)}${title}</span></label>`).join("")}
 </div>
 ${field("amount", "Amount (₹)", (v.due / 100).toFixed(2), `type="number" min=".01" inputmode="decimal" step=".01" max="${v.due / 100}" required`)}
 <div class="methodBody"></div>
 ${submit("Confirm test payment")}
 </form>`,
  );
  const form = by(".payForm");
  const details = form.querySelector(".methodBody");
  const button = form.querySelector("[type=submit]");
  function cardVisual() {
    const key = form.elements.test_card.value;
    const [title, digits] = cards[key];
    details.querySelector(".cardPreview").innerHTML = `<div class="plastic ${key}">
 <div class="row"><strong>SmartDine</strong><span>TEST CARD</span></div>
 <div class="chipRow"><i></i>${icon("nfc", 20)}</div>
 <div class="digits">••••   ••••   ••••   ${digits}</div>
 <div class="row"><small>DEMO ACCOUNT</small><b>${title}</b></div></div>`;
  }
  function selectMethod() {
    const method = form.elements.method.value;
    by("#formError").hidden = true;
    button.textContent =
      method === "qr"
        ? "Generate test QR"
        : method === "card"
          ? "Confirm test card payment"
          : "Confirm test payment";
    if (method === "card") {
      details.innerHTML = `<div class="cardPreview"></div>${select("test_card", "Test card", "visa", [
        ["visa", "Visa •• 4242 · Approve"],
        ["mastercard", "Mastercard •• 4444 · Approve"],
        ["decline", "Test card •• 0002 · Decline"],
      ])}<small>Use a preset card. No card number or security code is collected.</small>`;
      cardVisual();
    } else {
      details.innerHTML = `<small>${method === "qr" ? "Generate a five-minute link for this amount. The customer confirms on a separate test checkout page." : "Enter a smaller amount to split the bill. This records a test payment only."}</small>`;
    }
  }
  form.addEventListener("change", (event) => {
    if (event.target.name === "method") selectMethod();
    if (event.target.name === "test_card") {
      cardVisual();
      by("#formError").hidden = true;
    }
  });
  selectMethod();
}
export async function createQR(form, fields) {
  const id = Number(form.dataset.id);
  const v = visitBy(id);
  const result = await api("qr-create", {
    id,
    version: Number(form.dataset.version),
    amount: paise(fields.amount),
  });
  if (!modal.open || !form.isConnected) return;
  const url = new URL("/checkout/", store.data.guest_url || location.origin);
  url.hash = result.key;
  const qr = qrcode(0, "M");
  qr.addData(url.href);
  qr.make();
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  show(
    "Scan to pay",
    `<div class="qrPanel center">
 ${test}
 <p>${tableName(v)} · #INV${1000 + id}</p>
 <h2>${money(result.amount)}</h2>
 <div class="qrImage">${qr.createSvgTag({ cellSize: 5, alt: "Test checkout for this bill" })}</div>
 <b class="countdown"></b>
 <p>${local ? "This server runs on this computer. Open the test checkout here to try it." : "Scan with a camera to open SmartDine’s test checkout."}</p>
 <a class="btn primary wide" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${icon("external-link", 16)}Open test checkout</a>
 ${act("method:" + id + ":qr", "Change amount or regenerate", "btn outlined wide")}
 </div>`,
  );
  const box = by(".qrPanel");
  const timer = box.querySelector(".countdown");
  let checking = false;
  const stop = () => clearInterval(interval);
  function unavailable(message) {
    stop();
    box.querySelector(".qrImage").remove();
    box.querySelector("a").remove();
    box.querySelector("p:last-of-type").remove();
    timer.textContent = message;
  }
  function tick() {
    const remaining = Math.ceil((Date.parse(result.expires) - Date.now()) / 1000);
    if (remaining <= 0) return unavailable("This QR code expired. Generate a new one.");
    timer.textContent =
      "Expires in " + Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2, "0");
  }
  const interval = setInterval(async () => {
    if (!modal.open || !box.isConnected) {
      stop();
      return;
    }
    tick();
    if (checking || !box.querySelector("a")) return;
    checking = true;
    try {
      const info = await api("qr-preview", { key: result.key });
      if (!modal.open || !box.isConnected) return;
      if (info.payment) {
        stop();
        modal.close();
        window.dispatchEvent(new CustomEvent("qr-updated", { detail: { id, paid: true } }));
      }
    } catch (e) {
      if (!modal.open || !box.isConnected) return;
      if (e.status === 409) {
        stop();
        modal.close();
        window.dispatchEvent(new CustomEvent("qr-updated", { detail: { id, paid: false } }));
      } else if (e.status === 410) unavailable(e.message);
      else timer.textContent = "Checking connection…";
    } finally {
      checking = false;
    }
  }, 2000);
  tick();
  modal.addEventListener("close", stop, { once: true });
}

