import { readyAlert } from "./ready.js";
import { app, by, store, modal, api, empty, act, error, receipt, visitBy } from "./common.js";
import { renderMenu, menuAction, menuInput, filterSubmit, reopenCart } from "./menu.js";
import { renderStaff, loginPage, staffAction, saveForm } from "./staff.js";
import { payDialog, createQR } from "./payments.js";
import { toast } from "./common.js";

function route() {
  const page = location.hash.slice(1);
  store.page = store.staff
    ? page || { billing: "billing", kitchen: "orders" }[location.pathname.split("/")[1]] || "dashboard"
    : ["orders", "favourites"].includes(page)
      ? page
      : "menu";
}
function render() {
  if (store.staff) renderStaff();
  else renderMenu();
  document.title =
    (store.staff ? "Staff" : store.page[0].toUpperCase() + store.page.slice(1)) + " · SmartDine";
}
let revision = 0;
async function refresh(quiet = false) {
  const rev = ++revision;
  try {
    const data = await api("state" + (store.staff ? "?scope=staff" : ""));
    if (rev !== revision) return;
    by("#connection").hidden = true;
    if (
      quiet &&
      (store.busy ||
        (modal.open && !by("#wifiStatus")) ||
        JSON.stringify(data) === JSON.stringify(store.data))
    )
      return;
    if (store.staff && store.data?.me && data.me && data.me.role !== "cashier") {
      const existing = new Set(store.data.visits.flatMap((v) => v.orders.map((o) => o.id)));
      const incoming = data.visits.filter((v) =>
        v.orders.some((o) => o.status === "placed" && !existing.has(o.id)),
      );
      if (incoming.length) {
        const message =
          "New order · " + incoming.map((v) => "Table " + String(v.number).padStart(2, "0")).join(", ");
        if (modal.open && by("#wifiStatus")) by("#wifiStatus").textContent = message;
        else toast(message);
      }
    }
    const previous = store.data;
    store.data = data;
    // Keep focus and search text while checking an active order on the menu.
    if (!(quiet && !store.staff && store.page !== "orders")) render();
    readyAlert(previous, data);
  } catch (e) {
    if (rev !== revision) return;
    if (e.status === 401 && store.staff) {
      store.data = null;
      modal.close();
      loginPage();
      return;
    }
    if (!store.data)
      app.innerHTML = empty(
        "circle-alert",
        "Could not open SmartDine",
        e.message,
        act("retry", "Try again", "btn primary"),
      );
    else {
      by("#connection").textContent =
        "Unable to refresh. Showing the last saved view. Check your connection.";
      by("#connection").hidden = false;
    }
  }
}
async function handle(fn, button) {
  if (store.busy) return;
  store.busy = true;
  if (button) button.setAttribute("aria-busy", "true");
  try {
    if (await fn()) {
      app.inert = true;
      await refresh();
      modal.close();
      const id = store.pendingReceipt;
      store.pendingReceipt = null;
      if (id && store.data && visitBy(id)?.state === "paid") receipt(id);
    }
  } catch (e) {
    if (by("#loginError")) {
      by("#loginError").textContent = e.message;
      by("#loginError").hidden = false;
    } else {
      if ([404, 409, 401, 403].includes(e.status)) {
        if (modal.open && modal.querySelector("[data-version]")) modal.close();
        await refresh();
        reopenCart();
      }
      error(e.message);
    }
  } finally {
    app.inert = false;
    store.busy = false;
    button?.removeAttribute("aria-busy");
  }
}
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const [action, id, extra] = btn.dataset.act.split(":");
  if (action === "retry") return refresh();
  if (action === "close") return modal.close();
  if (action === "print") return window.print();
  if (action === "method") return payDialog(id, store.staff, extra);
  handle(() => (store.staff ? staffAction : menuAction)(action, id, extra), btn);
});
modal.addEventListener("click", (e) => {
  if (e.target === modal) {
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      modal.close();
  }
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const el = e.target,
    f = Object.fromEntries(new FormData(el));
  if(el.dataset.form==="bank" && e.submitter?.name==="clear"){
    if(!confirm("Remove bank and UPI details from all outstanding bills?"))return;
    f.clear=true;
  }
  if (el.dataset.form === "filters") return filterSubmit(f);
  if (el.classList.contains("payForm") && f.method === "qr")
    return handle(() => createQR(el, f), e.submitter);
  handle(() => saveForm(el, f), e.submitter);
});
document.addEventListener("input", (e) => menuInput(e.target));
window.addEventListener("online", () => {
  if (!modal.open && !store.busy) refresh();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !modal.open && by("#query") && e.target.tagName !== "INPUT") {
    e.preventDefault();
    by("#query").focus();
  }
});
window.addEventListener("hashchange", () => {
  route();
  modal.close();
  window.scrollTo(0, 0);
  if (store.data) render();
  refresh();
});
window.addEventListener("qr-updated", async ({ detail }) => {
  await refresh();
  if (detail.paid && store.data && visitBy(detail.id)?.state === "paid") receipt(detail.id);
  else
    toast(
      detail.paid
        ? "QR test payment recorded. Balance updated."
        : "Bill changed. Review the new balance.",
    );
});
route();
refresh();
setInterval(() => {
  if (
    !store.busy &&
    (!modal.open || by("#wifiStatus")) &&
    !document.hidden &&
    store.data &&
    (["dashboard", "billing", "orders", "tables"].includes(store.page) ||
      (!store.staff && store.data.visits.some(v =>
        v.orders.some(o => ["placed","accepted","preparing"].includes(o.status)))))
  )
    refresh(true);
}, 3000);
