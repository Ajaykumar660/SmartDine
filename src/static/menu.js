import { soundControls, cartPop, cartSoundButton } from "./ready.js";
import { manualUPI, requestId } from "./common.js";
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
  select,
  check,
  submit,
  empty,
  photo,
  status,
  tableName,
  active,
  served,
  totals,
  show,
  toast,
  api,
  modal,
  receipt,
  label,
  test,
} from "./common.js";

function read(key, def) {
  try {
    return JSON.parse(localStorage.getItem("sd:" + key)) ?? def;
  } catch {
    return def;
  }
}
const favs = new Set(read("favs", []));
let cart = read("cart", {}),
  note = read("note", ""),
  table = read("table", null),
  token = read("key", null);
let group = "",
  veg = false,
  sort = "",
  query = "",
  onlyAvailable = false,
  slide = 0;
function save(invalidate = true) {
  if (invalidate) token = null;
  for (const [k, v] of Object.entries({ cart, note, table, key: token, favs: [...favs] }))
    localStorage.setItem("sd:" + k, JSON.stringify(v));
}
const dishes = () => store.data.dishes;
const categories = () => [...new Set(dishes().map((d) => d.category))];
const dish = (id) => dishes().find((d) => d.id === Number(id));
const visit = () => store.data.visits.find(active);
const chosen = () => store.data.tables.find((t) => t.id === table);
const rows = () =>
  Object.entries(cart)
    .filter(([, q]) => q > 0)
    .map(([id, qty]) => ({ d: dish(id), id: +id, qty }));
const count = () => rows().reduce((t, l) => t + l.qty, 0);
const preferred = () =>
  store.data.tables.find((t) => t.number === 5 && t.state === "available") ||
  store.data.tables.find((t) => t.state === "available");
const icons = {
  Starters: "salad",
  Biryani: "cooking-pot",
  "Main Course": "soup",
  Breads: "wheat",
  "South Indian": "utensils",
  Desserts: "ice-cream-bowl",
  Drinks: "cup-soda",
};
const menuButton = () => act("page:menu", "Browse menu", "btn primary");
const navItems = [
  ["menu", "utensils", "Menu"],
  ["orders", "receipt-text", "My Orders"],
  ["favourites", "heart", "Favourites"],
];
const nav = () =>
  navItems
    .map(([pg, ico, title]) =>
      act(
        "page:" + pg,
        icon(ico) + title + (pg === "orders" && visit() ? '<b class="liveDot"></b>' : ""),
        store.page === pg ? "selected" : "",
      ),
    )
    .join("");
const vegIcon = (v) =>
  `<i class="diet ${v ? "" : "meat"}" aria-label="${v ? "Vegetarian" : "Non-vegetarian"}" title="${v ? "Vegetarian" : "Non-vegetarian"}"></i>`;
const cartButton = () => icon("shopping-bag", 20) + `<span>Cart</span><b>${count()}</b>`;
const tableButton = () =>
  icon("map-pin", 18) + (chosen() ? tableName(chosen()) : "Select table") + icon("chevron-down", 16);
const qty = (id, hero = false) =>
  cart[id]
    ? `<div class="stepper ${hero ? "orange" : ""}">${act("minus:" + id, icon("minus", 17), "", 'aria-label="Decrease quantity"')}<b>${cart[id]}</b>${act("plus:" + id, icon("plus", 17), "", 'aria-label="Increase quantity"')}</div>`
    : act(
        "plus:" + id,
        hero ? icon("plus", 18) + "Add to cart" : "Add " + icon("plus", 17),
        hero ? "btn orange" : "add",
        `aria-label="Add ${esc(dish(id)?.name)} to cart"`,
      );
function hero() {
  const picks = ["biryani", "tikka", "butter"]
    .map((k) => dishes().find((d) => d.photo === k && d.available))
    .filter(Boolean);
  if (!picks.length) return "";
  slide %= picks.length;
  const d = picks[slide];
  return `<section class="hero ${d.photo !== "biryani" ? "alternate" : ""}">
 ${d.photo !== "biryani" ? photo(d.photo, "bannerPic") : ""}
 <div class="heroText"><div class="eyebrow">${icon("chef-hat", 20)} Chef’s special <i></i></div>
 <h1>${esc(d.name)}</h1>
 <p>${esc(d.description)}</p>
 <div class="offer"><strong>${money(d.price)}</strong>${qty(d.id, true)}</div></div>
 ${picks.length > 1 ? `<div class="slides">${act("prev", icon("chevron-left"), "circle", 'aria-label="Previous special"')}${picks.map((_, i) => act("go:" + i, "", i === slide ? "current" : "", `aria-label="Special ${i + 1}"`)).join("")}${act("next", icon("chevron-right"), "circle", 'aria-label="Next special"')}</div>` : ""}
 </section>`;
}
function filters() {
  return `<div class="tools"><label class="search">${icon("search", 20)}<input type="search" aria-label="Search menu" placeholder="Search dishes..." id="query" value="${esc(query)}"><kbd>/</kbd></label>
 <button data-act="veg" class="toggle" aria-pressed="${veg}"><i></i> Veg only</button>
 ${act("filters", icon("sliders-horizontal", 17) + "Filters" + (sort || onlyAvailable ? " •" : ""), "btn outlined")}</div>`;
}
function chips() {
  return ["", ...categories()]
    .map((c, i) =>
      act(
        "group:" + i,
        icon(icons[c] || "layout-grid", 18) + esc(c || "All Items"),
        group === c ? "on" : "",
      ),
    )
    .join("");
}
function cards() {
  const favorite = store.page === "favourites";
  const q = query.toLowerCase().trim();
  const list = dishes().filter(
    (d) =>
      (!favorite || favs.has(d.id)) &&
      (!veg || d.veg) &&
      (!group || group === d.category) &&
      (!onlyAvailable || d.available) &&
      [d.name, d.description, d.category].join(" ").toLowerCase().includes(q),
  );
  if (sort)
    list.sort((a, b) =>
      sort === "low" ? a.price - b.price : sort === "high" ? b.price - a.price : a.minutes - b.minutes,
    );
  if (favorite && !favs.size)
    return empty("heart", "No favourites yet", "Tap a heart on the menu to save a dish.", menuButton());
  if (!list.length)
    return empty(
      "search",
      "No dishes found",
      "Try a different search or clear the filters.",
      act("reset", "Clear filters", "btn outlined"),
    );
  return list
    .map(
      (d) => `<article class="card">
 <div class="cardPic">
 <button class="detail" aria-label="View ${esc(d.name)}" data-act="detail:${d.id}">${photo(d.photo)}</button>
 ${d.badge ? `<span class="badge">${icon(d.badge === "Chef’s pick" ? "chef-hat" : "flame", 15)}${esc(d.badge)}</span>` : ""}
 ${act("fav:" + d.id, icon("heart", 19), "circle like " + (favs.has(d.id) ? "liked" : ""), `aria-label="Favourite ${esc(d.name)}" aria-pressed="${favs.has(d.id)}"`)}
 </div>
 <div class="cardBody">
 ${act("detail:" + d.id, vegIcon(d.veg) + esc(d.name), "dishName")}
 <p>${esc(d.description)}</p>
 <div class="row buy"><strong>${money(d.price)}</strong><span class="time">${icon("clock", 14)}${d.minutes} min</span>${d.available ? qty(d.id) : status("Sold out")}</div>
 </div></article>`,
    )
    .join("");
}
function reset() {
  query = group = sort = "";
  veg = onlyAvailable = false;
}
function fillMenu() {
  if (by("#cards")) by("#cards").innerHTML = cards();
}
export function renderMenu() {
  const v = visit();
  if (v) table = v.table;
  else if (!chosen() && !table && !count() && !store.data.guest_only) table = preferred()?.id;
  else if (chosen()?.state !== "available") table = null;
  const isOrders = store.page === "orders",
    isMenu = store.page === "menu";
  app.classList.toggle("guestOnly", store.data.guest_only);
  app.innerHTML = `<header><div class="wrap head">
 ${brand}<nav>${nav()}</nav><div class="actions">${act("tables", tableButton(), "tableBtn") + act("cart", cartButton(), "btn primary cartBtn", `aria-label="Cart, ${count()} items"`) + act("account", icon("user-round", 21), "circle account", 'aria-label="Account and staff access" title="Staff access"')}</div></div></header>
 <main class="wrap guest">
 ${!store.data.config.accepting ? '<div class="notice">Ordering is paused. You can still browse and track previous orders.</div>' : ""}
 ${
   isOrders
     ? tracking()
     : `
 <div id="hero">${isMenu ? hero() : ""}</div>
 <div class="menuHead"><h2>${isMenu ? "Explore Menu" : "Favourites"}<span class="rays" aria-hidden="true"></span></h2>${filters()}</div>
 <div id="chips" class="chips">${chips()}</div>
 <div class="cards" id="cards">${cards()}</div>`
 }
 </main>
 <footer class="wrap"><span>${esc(store.data.config.name)} · ${esc(store.data.config.address)}</span><button type="button" class="btn outlined" data-install>Install SmartDine</button><div><a href="/manager/">Manager</a><a href="/billing/">Billing</a><a href="/kitchen/">Kitchen</a></div></footer>
 <nav class="mobileNav">${nav()}${act("account", icon("user-round") + "Account")}</nav>
 ${count() && !isOrders ? act("cart", icon("shopping-bag") + "View cart · " + count() + icon("arrow-right"), "btn primary floating") : ""}`;
}
function tracking() {
  return `<h2>My Orders</h2><p>Orders placed in this browser session</p>${soundControls()}<div class="history">
 ${
   store.data.visits
     .map(
       (v) => `<section class="panel">
 <div class="row"><h3>${tableName(v)} · ${money(v.total)}</h3>${v.manual?status(v.state==="paid"?"Manually confirmed":"Awaiting UPI"):status(v.state)}</div>
 <p>${clock(v.created, true)} · #INV${1000 + v.id}</p>
 ${v.orders
   .map(
     (o) => `<hr><div class="row"><b>Order #SD${1000 + o.id}</b>${status(o.status)}</div>
 ${o.lines.map((l) => `<div class="mini">${photo(l.photo)}<span>${l.qty} × ${esc(l.name)}</span><b>${money(l.qty * l.price)}</b></div>`).join("")}
 ${o.note ? `<p>Kitchen note · ${esc(o.note)}</p>` : ""}
 ${
   o.status !== "cancelled"
     ? `<div class="steps">${Object.keys(label)
         .slice(0, 5)
         .map((s) => {
           const event = o.events.find((e) => e.status === s);
           return `<div class="${event ? "done" : ""}"><i>${event ? icon("check", 13) : ""}</i>${label[s]}<small>${event ? clock(event.time) : ""}</small></div>`;
         })
         .join("")}</div>`
     : ""
 }`,
   )
   .join("")}
 ${
   v.state !== "cancelled"
     ? `<div class="buttons">
 ${v.state === "open" ? act("page:menu", "Order more", "btn outlined") + (served(v) ? act("request:" + v.id, "Request bill", "btn primary") : "") : ""}
 ${act("receipt:" + v.id, v.state === "paid" ? (v.manual?"View UPI receipt":"View test receipt") : "View bill", "btn outlined")}
 ${!v.manual && v.state === "requested" ? act("pay:" + v.id, "Pay " + money(v.due) + " · Test", "btn primary") + paymentShortcuts(v) : ""}</div>`
     : ""
 }
 ${v.manual?manualUPI(v):v.payments.length || v.state === "requested" ? test : ""}
 </section>`,
     )
     .join("") ||
   empty(
     "receipt-text",
     "Your orders will appear here",
     "Place an order to follow its progress from kitchen to table.",
     menuButton(),
   )
 }
 </div>`;
}
function cartView() {
  const items = rows(),
    v = visit(),
    cfg = v || store.data.config;
  if (!count()) {
    show(
      "Your cart",
      empty(
        "shopping-bag",
        "Your cart is empty",
        "Choose a dish from the menu to start your order.",
        menuButton(),
      ),
      "drawer",
    );
    return;
  }
  const subtotal = items.reduce((s, l) => s + (l.d?.price || 0) * l.qty, 0);
  const tax = (r) => Math.floor((subtotal * r + 5000) / 10000);
  const central = tax(cfg.cgst),
    stateTax = tax(cfg.sgst),
    total = subtotal + central + stateTax;
  const blocked =
    !chosen() ||
    items.some((l) => !l.d?.available) ||
    !store.data.config.accepting ||
    v?.state === "requested";
  show(
    "Your cart",
    `
 <div class="row cartTable">${act("tables:cart", tableButton(), "tableBtn")}<span>Dine in</span></div>
 ${items
   .map(
     ({ d, id, qty: n }) => `<div class="mini">${photo(d?.photo)}
 <span><b>${esc(d?.name || "Removed dish")}</b><small>${d?.available ? money(d.price * n) : "Unavailable · Remove"}</small></span>
 ${qty(id)}${act("remove:" + id, icon("trash-2", 16), "plain", 'aria-label="Remove dish"')}</div>`,
   )
   .join("")}
 <div style="margin:12px 0">${cartSoundButton()}</div>
 <label>Kitchen instructions<textarea id="note" maxlength="250" placeholder="Any requests for the kitchen?">${esc(note)}</textarea></label>
 ${v ? "<p>Added to the same table bill. Taxes below are estimated for this round.</p>" : ""}
 ${totals({ subtotal, central, stateTax, total, cgst: cfg.cgst, sgst: cfg.sgst })}
 ${blocked ? '<p class="notice">' + (v?.state === "requested" ? "Your table is in billing." : !chosen() ? "Choose an available table to continue." : !cfg.accepting ? "Ordering is paused." : "Remove unavailable items to continue.") + "</p>" : ""}
 ${act("place", "Place order · " + money(total) + icon("arrow-right"), "btn primary wide", blocked ? "disabled" : "")}`,
    "drawer",
  );
}
function tables(returnCart) {
  show(
    "Select your table",
    `<p>Choose the table where you’re seated. Each table has one active party.</p>
 <div class="tableGrid">${store.data.tables.map((t) => act("choose:" + t.id + (returnCart ? ":cart" : ""), `<b>${tableName(t)}</b><small>${esc(t.area)} · ${t.seats} seats</small><small>${t.mine ? "Your table" : t.state}</small>`, table === t.id ? "picked" : "", t.mine || (!visit() && t.state === "available") ? "" : "disabled")).join("") || "No tables configured."}</div>`,
  );
}
export function menuInput(el) {
  if (el.id === "query") {
    query = el.value;
    fillMenu();
  }
  if (el.id === "note") {
    note = el.value;
    save();
  }
}
export function filterSubmit(f) {
  sort = f.sort;
  onlyAvailable = !!f.available;
  modal.close();
  renderMenu();
}
export async function menuAction(action, id, extra) {
  switch (action) {
    case "account":
      show(
        "Staff access",
        `<p>Choose a workspace to sign in.</p><div class="form">${[
          ["manager", "layout-dashboard", "Manager"],
          ["billing", "receipt-text", "Billing"],
          ["kitchen", "chef-hat", "Kitchen"],
        ]
          .map(([url, i, name]) => `<a class="btn outlined" href="/${url}/">${icon(i)}${name}</a>`)
          .join("")}<button type="button" class="btn outlined" data-install>Install SmartDine</button></div>`,
      );
      break;
    case "page":
      reset();
      modal.close();
      location.hash = id;
      if (store.page === id) renderMenu();
      break;
    case "next":
    case "prev":
    case "go":
      slide =
        action === "go" ? +id : slide + (action === "next" ? 1 : by(".slides").children.length - 3);
      by("#hero").innerHTML = hero();
      break;
    case "filters":
      show(
        "Filters",
        `<form data-form="filters" class="form">${select("sort", "Sort by", sort, [
          ["", "Recommended"],
          ["low", "Price · Low to high"],
          ["high", "Price · High to low"],
          ["time", "Fastest first"],
        ])}${check("available", "Available dishes only", onlyAvailable)}${submit("Apply filters")}${act("reset", "Clear filters")}</form>`,
      );
      break;
    case "reset":
      reset();
      modal.close();
      renderMenu();
      break;
    case "group":
      group = ["", ...categories()][+id];
      by("#chips").innerHTML = chips();
      by("#chips .on").scrollIntoView({ block: "nearest", inline: "nearest" });
      fillMenu();
      break;
    case "veg":
      veg = !veg;
      by(".toggle").setAttribute("aria-pressed", veg);
      fillMenu();
      break;
    case "detail": {
      const d = dish(id);
      show(
        d.name,
        `${photo(d.photo, "large")}<p>${esc(d.description)}</p><b>${vegIcon(d.veg)} ${d.veg ? "Vegetarian" : "Non-vegetarian"} · ${d.minutes} min</b><p>Allergens · ${esc(d.allergens || "Ask staff for details")}</p><div class="row buy"><strong>${money(d.price)}</strong>${d.available ? qty(id) : "Sold out"}</div>`,
      );
      break;
    }
    case "fav":
      if (favs.has(+id)) favs.delete(+id);
      else favs.add(+id);
      save(false);
      fillMenu();
      break;
    case "plus":
    case "minus":
    case "remove": {
      if (action === "plus" && cart[id] >= 20) throw new Error("Maximum 20 per dish.");
      cart[id] = action === "remove" ? 0 : (cart[id] || 0) + (action === "plus" ? 1 : -1);
      save();
      if (action === "plus") cartPop();
      const drawer = modal.open && modal.classList.contains("drawer");
      if (!drawer) modal.close();
      renderMenu();
      if (drawer) cartView();
      break;
    }
    case "tables":
      tables(id === "cart");
      break;
    case "choose":
      table = +id;
      save();
      modal.close();
      renderMenu();
      if (extra) cartView();
      break;
    case "cart":
      cartView();
      break;
    case "place": {
      if (!chosen()) throw new Error("Choose an available table.");
      token = token || requestId();
      save(false);
      const cfg = visit() || store.data.config;
      await api("place", {
        table,
        items: rows().map((l) => ({ id: l.id, qty: l.qty, price: l.d.price })),
        token,
        note,
        cgst: cfg.cgst,
        sgst: cfg.sgst,
      });
      cart = {};
      note = "";
      save();
      modal.close();
      location.hash = "orders";
      toast("Order sent to the kitchen");
      return true;
    }
    case "request":
      await api("request", { id: +id, version: visit().version });
      toast("Bill requested");
      return true;
    case "receipt":
      receipt(id);
      break;
    case "pay":
      payDialog(id, false);
      break;
  }
}
export function reopenCart() {
  if (modal.open && modal.classList.contains("drawer")) cartView();
}
