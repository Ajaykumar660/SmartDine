import qrcode from "./qrcode.js";
import { payDialog, paymentShortcuts } from "./payments.js";
import {
  app,
  by,
  store,
  esc,
  icon,
  brand,
  money,
  clock,
  act,
  field,
  select,
  check,
  submit,
  empty,
  photo,
  status,
  tableName,
  active,
  served,
  show,
  toast,
  api,
  modal,
  receipt,
  invoice,
  test,
  visitBy,
  paise,
  dueLabel,
} from "./common.js";
const manager = () => store.data.me.role === "manager";
const pages = {
  dashboard: ["layout-dashboard", "Dashboard"],
  orders: ["clipboard-list", "Live orders"],
  tables: ["armchair", "Tables"],
  dishes: ["utensils", "Menu"],
  staff: ["users", "Staff & roles"],
  billing: ["receipt-text", "Billing"],
  settings: ["settings", "Settings"],
};
const noOrders = () =>
  empty("circle-check", "All caught up", "New table orders will appear here automatically.");
const edit = (a, id) => act(a + ":" + id, icon("pencil", 17) + "Edit", "btn outlined small");
export function loginPage() {
  const target = location.pathname.split("/")[1];
  const recover = new URLSearchParams(location.search).has("recover") && !store.data?.setupRequired;
  if (target==="manager" && (store.data?.setupRequired || recover)) {
    app.innerHTML = `<div class="login"><section><div class="panel">${brand}
      <h2>${recover?"Reset manager login":"Set up manager access"}</h2>
      <form class="form" data-form="${recover?"recover-manager":"setup-manager"}">
      <small>${recover?"Owner only · Enter your private recovery code, preferred email and a new password. This signs out your other devices.":"First sign-in · Restaurant owner only. Enter your private one-time code to create the manager account."}</small>
      ${field("code",recover?"Recovery code":"Owner setup code","","type=password required autocomplete=off maxlength=64")}
      ${field("email","Manager email","","type=email required autocomplete=username maxlength=150")}
      ${field("password","Create password","","type=password required autocomplete=new-password minlength=12 maxlength=128")}
      <small>Use 12–128 characters including a non-digit.</small>
      ${field("confirm","Confirm password","","type=password required autocomplete=new-password minlength=12 maxlength=128")}
      <div id="loginError" role="alert" hidden></div>
      ${submit(recover?"Reset and sign in":"Create manager account")}
      ${recover?'<a href="/manager/">Back to sign in</a>':""}<a href="/">← Customer menu</a></form></div></section></div>`;
    return;
  }
  app.innerHTML = `<div class="login">
 <section><div class="panel">${brand}<h2>${target[0].toUpperCase() + target.slice(1)} sign in</h2>
 <form class="form" data-form="login">
 ${field("username", "Username or email", "", 'autocomplete="username" autocapitalize="none" required maxlength="150"')}
 ${field("password", "Password", "", 'type="password" autocomplete="current-password" required maxlength="128"')}
 <div id="loginError" role="alert" hidden></div>
 ${submit("Sign in " + icon("arrow-right"))}
 ${target==="manager"?'<a href="/manager/?recover=1">Forgot your manager login?</a>':""}
 <button type="button" class="btn outlined" data-install>Install SmartDine</button><a href="/">← Customer menu</a>
 </form></div></section></div>`;
}
export function renderStaff() {
  const { me, visits, config } = store.data;
  if (!me) return loginPage();
  const allowed = manager() ? Object.keys(pages) : [me.role === "cashier" ? "billing" : "orders"];
  if (!allowed.includes(store.page)) store.page = allowed[0];
  const pg = store.page;
  const open = visits.filter(active);
  const waiting = open.flatMap((v) => v.orders).filter((o) => o.status === "placed").length;
  const content = {
    dashboard: () => dashboard(visits, open),
    orders: () => orders(open),
    tables: () => tables(open),
    dishes,
    staff,
    settings,
    billing: () => billing(visits),
  };
  const newBtn = {
    tables: ["table", "table"],
    dishes: ["dish", "dish"],
    staff: ["staff", "staff member"],
  }[pg];
  app.innerHTML = `<div class="workspace"><aside>${brand}
 <p>${esc(config.name)} · ${esc(me.role)}</p>
 <nav>${allowed.map((k) => act("tab:" + k, icon(pages[k][0]) + pages[k][1] + (k === "orders" && waiting ? '<span class="orderCount">' + waiting + "</span>" : ""), pg === k ? "on" : "")).join("")}</nav>
 <div class="user"><b>${esc(me.name)}</b>${act("logout", icon("log-out") + "Sign out")}</div></aside>
 <main><div class="row workspaceHeader"><h2>${pages[pg][1]}</h2>
 <div class="buttons">${pg === "dashboard" && store.data.wifi_enabled ? act("wifi:info", icon("wifi", 18) + (store.data.guest_url ? "Guest Wi-Fi on" : "Guest Wi-Fi"), "btn outlined") : ""}${newBtn ? act(newBtn[0], icon("plus") + "Add " + newBtn[1], "btn primary") : ""}
 ${act("refresh", icon("refresh-cw", 17), "circle", 'aria-label="Refresh"')}
 ${act("logout", icon("log-out", 17), "circle mobileLogout", 'aria-label="Sign out"')}</div></div>
 ${content[pg]()}<div class="installStaff"><button type="button" class="btn outlined" data-install>Install SmartDine</button></div></main></div>`;
  const nav = by("aside nav"),
    current = by("aside .on");
  if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = current.offsetLeft - nav.offsetLeft - 12;
}
function dashboard(vs, open) {
  const today = store.data.today;
  const day = (x) => new Date(x).toLocaleDateString("sv-SE", { timeZone: store.data.zone });
  const paid = vs.filter((v) => v.state === "paid" && !v.manual);
  const sales = (d) => paid.reduce((sum, v) => sum + (day(v.closed) === d ? v.total : 0), 0);
  const live = open
    .flatMap((v) => v.orders)
    .filter((o) => o.status !== "cancelled" && o.status !== "served");
  const stats = [
    ["indian-rupee", "Today’s test sales", money(sales(today))],
    ["clipboard-list", "Live orders", live.length],
    ["armchair", "Occupied tables", open.length + " / " + store.data.tables.length],
    ["receipt-text", "Awaiting payment", open.filter((v) => v.state === "requested").length],
  ];
  const days = Array.from({ length: 7 }, (_, i) => {
    let d = new Date(today);
    d.setUTCDate(d.getUTCDate() - 6 + i);
    return [
      d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }),
      sales(d.toISOString().slice(0, 10)),
    ];
  });
  const peak = Math.max(1, ...days.map((a) => a[1]));
  const counts = new Map();
  paid
    .filter(
      (v) => day(v.closed) >= new Date(Date.parse(today) - 6 * 86400000).toISOString().slice(0, 10),
    )
    .forEach((v) =>
      v.orders
        .filter((o) => o.status !== "cancelled")
        .forEach((o) => o.lines.forEach((l) => counts.set(l.name, (counts.get(l.name) || 0) + l.qty))),
    );
  return `<p>Today’s manually confirmed UPI · <b>${money(vs.filter(v=>v.manual && v.state==="paid" && day(v.closed)===today).reduce((n,v)=>n+v.total,0))}</b></p><div class="stats">${stats.map(([i, l, n]) => `<div class="panel">${icon(i, 23)}<p>${l}</p><h2>${n}</h2></div>`).join("")}</div>
 <div class="columns"><section class="panel"><h3>Test sales · Last 7 days</h3><div class="chart">${days.map(([d, n]) => `<div><small>${money(n)}</small><i style="height:${(n * 78) / peak}%"></i>${d}</div>`).join("")}</div></section>
 <section class="panel"><h3>Popular dishes · 7 days</h3>${
   [...counts]
     .sort((a, b) => b[1] - a[1])
     .slice(0, 5)
     .map(([name, qty]) => `<div class="listRow"><b>${esc(name)}</b><span>${qty} sold</span></div>`)
     .join("") || "<p>No completed sales yet.</p>"
 }</section></div>
 <div class="row"><h3>On the floor</h3>${act("tab:orders", "Live orders " + icon("arrow-right", 16), "green")}</div>
 <div class="panel">${open.map((v) => `<div class="listRow"><b>${tableName(v)}</b><span>${clock(v.created)}</span>${status(v.state)}<b>${money(v.total)}</b>${act("view:" + v.id, "View", "btn small outlined")}</div>`).join("") || noOrders()}</div>`;
}
function orders(open) {
  const steps = {
    placed: ["accepted", "Accept order"],
    accepted: ["preparing", "Start cooking"],
    preparing: ["ready", "Mark ready"],
    ready: ["served", "Mark served"],
  };
  return `<div class="tiles">${
    open
      .filter((v) => v.state === "open")
      .flatMap((v) => v.orders.map((o) => [v, o]))
      .filter(([, o]) => o.status !== "cancelled")
      .sort((a, b) => b[1].id - a[1].id)
      .map(
        ([v, o]) => `
 <section class="panel ticket"><div class="row"><h3>${tableName(v)}</h3>${status(o.status)}</div>
 <p>#SD${1000 + o.id} · ${clock(o.created, true)}</p>
 ${o.lines.map((l) => `<div class="mini">${photo(l.photo)}<b>${l.qty} × ${esc(l.name)}</b></div>`).join("")}
 ${o.note ? `<p class="notice">${esc(o.note)}</p>` : ""}
 <div class="buttons">
 ${steps[o.status] ? act("advance:" + o.id + ":" + steps[o.status][0], steps[o.status][1], "btn primary") : manager() ? act("view:" + v.id, "Billing", "btn outlined") : "Served"}
 ${manager() && ["placed", "accepted"].includes(o.status) ? act("cancel:" + o.id, "Cancel", "danger") : ""}</div></section>`,
      )
      .join("") || noOrders()
  }</div>`;
}
function tables(open) {
  return `<div class="tiles">${
    store.data.tables
      .map((t) => {
        const v = open.find((a) => a.table === t.id);
        return `<section class="panel"><div class="row"><h3>${tableName(t)}</h3>${status(t.state)}</div><p>${esc(t.area)} · ${t.seats} seats</p>
 ${v ? act("view:" + v.id, "View bill · " + money(v.total), "btn outlined") : edit("table", t.id)}</section>`;
      })
      .join("") || empty("armchair", "No tables", "Add your first table above.")
  }</div>`;
}
function dishes() {
  return `<div class="panel">${
    store.data.dishes
      .map(
        (d) => `<div class="listRow">
 ${photo(d.photo)}<div><b>${esc(d.name)}</b><small>${esc(d.category)} · ${d.veg ? "Veg" : "Non-veg"}</small></div><b>${money(d.price)}</b>
 ${status(d.archived ? "Archived" : d.available ? "Available" : "Sold out")}${edit("dish", d.id)}</div>`,
      )
      .join("") || empty("utensils", "No dishes", "Add your first dish above.")
  }</div>`;
}
function staff() {
  return `<p>Managers control the restaurant and discounts. Cashiers handle bills and test payments. Kitchen staff advance orders.</p>
 <div class="panel">${store.data.staff.map((m) => `<div class="listRow"><div><b>${esc(m.first_name)}</b><small>${esc(m.username)}</small></div><span>${esc(m.role)}</span>${status(m.is_active ? "Active" : "Inactive")}${m.id !== store.data.me.id ? edit("staff", m.id) : "You"}</div>`).join("")}</div>`;
}
function settings() {
  const c = store.data.config;
  return `<section class="panel narrow form" style="margin-bottom:20px">
 <h3>Manager sign-in</h3><p style="overflow-wrap:anywhere">Signed in as <strong>${esc(store.data.me.username)}</strong></p>
 <div class="buttons" style="flex-wrap:wrap">${act("account-email","Change sign-in email","btn outlined")}${act("change-password","Change password","btn primary")}</div></section>
 <section class="panel narrow form" style="margin-bottom:20px">
 <h3>Bank &amp; UPI details</h3>
 <p style="overflow-wrap:anywhere">${store.data.bank?.holder ? esc(store.data.bank.holder)+(store.data.bank.account?" · •••• "+esc(store.data.bank.account.slice(-4)):""):"No receiving details saved"}</p>
 <small>${store.data.bank?.enabled?"Visible on requested bills":"Hidden from customers"} · Manual transfers only</small>
 ${act("bank-details",store.data.bank?.holder?"Edit bank details":"Add bank details","btn outlined")}
 </section>
 <form class="form panel narrow" data-form="settings">
 ${field("name", "Restaurant name", c.name, 'required maxlength="60"')}
 ${field("address", "Receipt address", c.address, 'required maxlength="140"')}
 <div class="pair">${field("cgst", "CGST (%)", c.cgst / 100, 'type="number" min="0" max="50" step=".01" required')}
 ${field("sgst", "SGST (%)", c.sgst / 100, 'type="number" min="0" max="50" step=".01" required')}</div>
 <p>Receipt details and tax changes apply to new visits. Prices are in INR.</p>
 ${check("accepting", "Accept new orders", c.accepting)}
 ${test}${submit("Save settings")}</form>`;
}
let history = false;
function billing(vs) {
  const list = vs
    .filter((v) => (history ? v.state === "paid" : active(v)))
    .sort((a, b) => Number(b.state === "requested") - Number(a.state === "requested"));
  const v = list.find((v) => v.id === store.selected) || list[0];
  store.selected = v?.id || 0;
  return `${v?.manual?"":test}<div class="buttons billTabs">${act("open", "Open bills", "btn " + (!history ? "primary" : "outlined")) + act("history", "Receipts · 30 days", "btn " + (history ? "primary" : "outlined"))}</div>
 ${
   !v
     ? empty(
         "receipt-text",
         "No " + (history ? "receipts" : "open bills"),
         "Bills and receipts appear here automatically.",
       )
     : `
 <div class="billing"><div class="billList">${list.map((a) => act("select:" + a.id, `<div class="row"><b>${tableName(a)}</b><strong>${money(a.due || a.total)}</strong></div><small>#INV${1000 + a.id} · ${a.state === "open" ? (served(a) ? "Served" : "In service") : dueLabel(a)}</small>`, a.id === v.id ? "picked" : "")).join("")}</div>
 <section class="panel">${invoice(v)}
 <div class="buttons">
 ${v.state === "open" ? (served(v) ? act("bill:" + v.id, "Open bill", "btn primary") : "Waiting for all orders to be served.") : ""}
 ${v.state==="requested" && v.manual ? (manager()?act("upi-confirm:"+v.id,"Confirm bank credit","btn primary")+act("upi-stop:"+v.id,"Stop QR","btn outlined"):"Manager confirmation required") :
 v.state === "requested" ? (manager() && !v.paid && store.data.bank?.enabled && store.data.bank.upi ? act("upi-start:"+v.id,"Use real UPI QR","btn outlined"):"") + (manager() && !v.paid ? act("discount:" + v.id, icon("badge-percent") + "Discount", "btn outlined") : "") + act("collect:" + v.id, "Record test payment", "btn primary") + paymentShortcuts(v) : ""}
 ${act("receipt:" + v.id, icon("printer", 17) + (history ? "Receipt" : "Print bill"), "btn outlined")}</div>
 </section></div>`
 }`;
}
function editor(action, id) {
  const isEdit = !!id;
  let body = "",
    noun = "";
  if (action === "dish") {
    const d = store.data.dishes.find((d) => d.id === +id) || { available: true, veg: true, minutes: 15 };
    noun = "dish";
    body =
      field("name", "Dish name", d.name, 'required maxlength="60"') +
      field("category", "Category", d.category, 'required list="cats" maxlength="30"') +
      `<datalist id="cats">${[...new Set(store.data.dishes.map((i) => i.category))].map((c) => `<option value="${esc(c)}"></option>`).join("")}</datalist>` +
      field("description", "Description", d.description, 'required maxlength="180"') +
      `<div class="pair">${field("price", "Price (₹)", d.price ? d.price / 100 : "", 'required type="number" min=".01" max="100000" step=".01"')}${field("minutes", "Prep (min)", d.minutes, 'required type="number" min="1" max="240"')}</div>` +
      select("photo", "Photo", d.photo, [["", "No photo"], ...store.data.photos.map((k) => [k, k])]) +
      field("allergens", "Allergens", d.allergens, 'maxlength="100"') +
      field("badge", "Badge", d.badge, 'maxlength="24"') +
      check("veg", "Vegetarian", d.veg) +
      check("available", "Available", d.available) +
      check("archived", "Archive and hide from menu", d.archived);
  } else if (action === "table") {
    const t = store.data.tables.find((t) => t.id === +id) || { seats: 4, area: "Main hall" };
    noun = "table";
    body =
      field("number", "Table number", t.number, 'type="number" min="1" max="999" required') +
      field("seats", "Seats", t.seats, 'type="number" min="1" max="100" required') +
      field("area", "Area", t.area, 'required maxlength="40"') +
      select(
        "state",
        "Status",
        t.state,
        ["available", "reserved", "cleaning", "offline"].map((s) => [s, s]),
      );
  } else {
    const m = store.data.staff.find((m) => m.id === +id) || { is_active: true };
    noun = "staff member";
    body =
      field("name", "Full name", m.first_name, 'required maxlength="60"') +
      field(
        "username",
        "Username or email",
        m.username,
        'autocapitalize="none" required maxlength="150"',
      ) +
      select("role", "Role", m.role, [
        ["kitchen", "Kitchen"],
        ["cashier", "Cashier"],
        ["manager", "Manager"],
      ]) +
      field(
        "password",
        isEdit ? "New password (leave blank to keep)" : "Password",
        "",
        'autocomplete="new-password" type="password" minlength="8" maxlength="128" ' +
          (isEdit ? "" : "required"),
      ) +
      check("active", "Active account", m.is_active);
  }
  show(
    (isEdit ? "Edit " : "Add ") + noun,
    `<form class="form" data-form="${action}" data-id="${id || ""}">${body}${submit("Save " + noun)}</form>`,
  );
}
export async function staffAction(action, id, extra) {
  switch (action) {
    case "wifi": {
      const result = await api("wifi", { mode: id, address: by("#networkAddress")?.value });
      store.data.guest_url = result.url;
      renderStaff();
      if (result.url) {
        const qr = qrcode(0, "M");
        qr.addData(result.url + "/");
        qr.make();
        show(
          "Guest Wi-Fi",
          `<div class="qrPanel center"><p>On the same trusted Wi-Fi, scan to open the menu. Choose your table before ordering.</p>
        <div class="qrImage">${qr.createSvgTag({ cellSize: 6, alt: "Open guest menu" })}</div><strong>${esc(result.url)}/</strong>
        <p>Orders appear under Live orders. Keep SmartDine running. Staff access stays on this computer.</p>
        <div id="wifiStatus" class="green" role="status"></div>
        ${act("wifi:stop", "Stop guest sharing", "btn outlined wide")}</div>`,
        );
      } else {
        show(
          "Guest Wi-Fi",
          `<p>Share the customer menu and test checkout over HTTP. Anyone who can reach this address can place test orders. Use only a trusted private network.</p>
        ${result.addresses.length ? `<label>Restaurant network<select id="networkAddress">${result.addresses.map((ip) => `<option>${esc(ip)}</option>`).join("")}</select></label><p>Choose this computer’s Wi-Fi address. Sharing stops when you stop the server.</p>${act("wifi:start", "Start guest sharing", "btn primary wide")}` : "<b>No private network found. Join Wi-Fi and restart SmartDine.</b>"}`,
        );
      }
      return;
    }
    case "bank-details": {
      const b=store.data.bank || {};
      show("Bank & UPI details",`<form class="form" data-form="bank" autocomplete="off">
        <p>Add a receiving UPI ID, a bank account, or both. Never enter your banking password, PIN, OTP or card details.</p>
        ${field("holder","Beneficiary name",b.holder,"required maxlength=100")}
        ${field("upi","UPI ID",b.upi,'maxlength=100 placeholder="restaurant@bank" autocapitalize="off"')}
        ${field("bank_name","Bank name",b.bank_name,"maxlength=80")}
        ${field("account","Account number",b.account,'inputmode="numeric" maxlength=18')}
        ${field("ifsc","IFSC",b.ifsc,'maxlength=11 autocapitalize="characters"')}
        ${check("enabled","Show full details on requested bills",b.enabled)}
        <small>Customers with a requested bill can see and print these details. SmartDine does not collect or verify transfers. Enable details and save a UPI ID to use real UPI QR in Billing. Other checkout buttons are tests.</small>
        ${field("current","Confirm manager password","",'type="password" required autocomplete="current-password" maxlength=128')}
        ${submit("Save bank details")}
        ${b.holder?'<button type="submit" class="btn outlined" name="clear" value="yes" formnovalidate>Remove saved details</button>':""}
      </form>`);
      return;
    }
    case "change-password":
    case "account-email": {
      const email = action === "account-email";
      const username = store.data.me.username;
      show(email ? "Change sign-in email" : "Change password", `<form class="form" data-form="${action}">
        ${email ? field("email","New sign-in email", username.includes("@") ? username : "", 'type="email" required maxlength="150" autocomplete="username"') : '<input type="hidden" autocomplete="username" name="username" value="'+esc(username)+'">'}
        ${field("current","Current password","",'type="password" required maxlength="128" autocomplete="current-password"')}
        ${email ? "<small>This replaces your current sign-in name. Your password stays the same.</small>" :
          field("new_password","New password","",'type="password" required minlength="8" maxlength="128" autocomplete="new-password"') +
          field("confirm","Confirm new password","",'type="password" required minlength="8" maxlength="128" autocomplete="new-password"') +
          "<small>Use 8–128 characters. Changing your password signs you out on other devices.</small>"}
        ${submit(email ? "Save sign-in email" : "Update password")}
      </form>`);
      return;
    }
    case "logout":
      await api("logout", {});
      location.href = "/";
      return;
    case "tab":
      store.page = id;
      history = false;
      location.hash = id;
      window.scrollTo(0, 0);
      break;
    case "refresh":
      return true;
    case "advance":
      await api("advance", { id: +id, status: extra });
      modal.close();
      toast("Order " + extra);
      return true;
    case "cancel":
      show(
        "Cancel order?",
        `<p>This will remove order #SD${1000 + Number(id)} from the bill.</p>${act("advance:" + id + ":cancelled", "Confirm cancellation", "btn primary wide")}`,
      );
      return;
    case "dish":
    case "table":
    case "staff":
      editor(action, id);
      return;
    case "history":
    case "open":
      history = action === "history";
      break;
    case "view":
      history = false;
      store.page = "billing";
      location.hash = "billing";
      store.selected = +id;
      break;
    case "select":
      store.selected = +id;
      break;
    case "bill":
      await api("bill", { id: +id, version: visitBy(id).version });
      return true;
    case "receipt":
      receipt(id);
      return;
    case "upi-start":
    case "upi-stop":
    case "upi-confirm": {
      const v=visitBy(id), b=v.manual||store.data.bank;
      const confirmCredit=action==="upi-confirm", start=action==="upi-start";
      const title=start?"Use real UPI QR":confirmCredit?"Confirm bank credit":"Stop QR";
      const warning=start?"I verified this payee. Show a real payment QR to the customer and lock discounts and test payments.":confirmCredit?"I checked the bank account and verified the full credit. A screenshot alone is insufficient.":"I checked that no payment is pending or credited. Previously saved QR images can still send money.";
      show(title,`<form class="form" data-form="${action}" data-id="${id}" data-version="${v.version}">
       <h3>#INV${1000+v.id} · ${money(v.due)}</h3><p style="overflow-wrap:anywhere">${esc(b.holder)} · ${esc(b.upi)}</p>
       ${confirmCredit?field("reference","12-digit bank reference (UTR)","","inputmode=numeric required pattern=[0-9]{12} maxlength=12"):""}
       <label class="check"><input name="checked" type="checkbox" required>${warning}</label>
       ${submit(title)}</form>`);
      return;
    }
    case "discount": {
      const v = visitBy(id);
      show(
        "Bill discount",
        `<form class="form" data-form="discount" data-id="${id}" data-version="${v.version}">${select(
          "type",
          "Discount type",
          v.discount_type,
          [
            ["percent", "Percentage (%)"],
            ["fixed", "Amount (₹)"],
          ],
        )}${field("value", "Discount before taxes", v.discount_value / 100, 'type="number" min="0" step=".01" required')}<small>Use zero to remove the discount. Discounts lock after the first payment.</small>${submit("Apply discount")}</form>`,
      );
      return;
    }
    case "collect":
      payDialog(id, true);
      return;
  }
  renderStaff();
}
export async function saveForm(el, f) {
  const action = el.dataset.form;
  if(action.startsWith("upi-")){
    const v=visitBy(+el.dataset.id), b=v.manual||store.data.bank;
    await api(action,{id:v.id,version:+el.dataset.version,amount:v.due,checked:el.elements.checked.checked,
      upi:b.upi,holder:b.holder,tr:b.tr,reference:f.reference});
    if(action==="upi-confirm"){history=true;store.selected=v.id;}
    toast(action==="upi-confirm"?"Bank credit recorded manually":action==="upi-start"?"Real UPI QR enabled":"QR removed from the bill");
    return true;
  }
  if(action==="bank"){
    f.enabled=el.elements.enabled.checked;
    await api("bank",f);
    el.reset();
    modal.innerHTML="";
    toast(f.clear?"Bank details removed":"Bank details saved");
    return true;
  }
  if (action === "setup-manager" || action === "recover-manager") {
    await api(action,f);
    el.reset();
    location.replace("/manager/");
    return;
  }
  if (action === "login") {
    const { me } = await api("login", f);
    const pg =
      me.role === "cashier"
        ? "billing"
        : me.role === "kitchen"
          ? "kitchen"
          : location.pathname.split("/")[1];
    location.href = "/" + pg + "/";
    return;
  }
  if (["account-email","change-password"].includes(action)) {
    await api(action, f);
    el.reset();
    toast(action === "account-email" ? "Sign-in email updated" : "Password changed");
    return true;
  }
  const { id, version, token } = el.dataset;
  if (id) f.id = +id;
  if (version) f.version = +version;
  if (token) f.token = token;
  for (const k of ["amount", "value", "price", "cgst", "sgst"]) if (k in f) f[k] = paise(f[k]);
  for (const k of ["number", "seats", "minutes"]) if (k in f) f[k] = Number(f[k]);
  for (const cb of el.querySelectorAll("input[type=checkbox]")) f[cb.name] = cb.checked;
  await api(action, f);
  if (["pay", "collect"].includes(action)) {
    const closed = f.amount === visitBy(id)?.due;
    if (closed) store.pendingReceipt = +id;
    if (action === "collect" && closed) {
      history = true;
      store.selected = +id;
    }
    toast("Test payment recorded. No money moved.");
  } else toast("Changes saved");
  return true;
}
