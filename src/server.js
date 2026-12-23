const roles = { manager: ["manager"], cash: ["cashier", "manager"], team: ["manager", "kitchen"] };
const open = (v) => ["open", "requested"].includes(v.state);
const now = () => new Date().toISOString();
const newId = (rows) => Math.max(0, ...rows.map((r) => r.id)) + 1;
const dateToday = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
function ensure(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
function text(obj, key, max = 100, optional = false) {
  const s = obj?.[key] ?? "";
  ensure(
    typeof s === "string" && s.length <= max && (optional || s.trim()),
    "Check " + key + " and try again.",
  );
  return s.trim();
}
function number(obj, key, min = 1, max = 1000000000000) {
  const n = obj?.[key];
  ensure(Number.isSafeInteger(n) && n >= min && n <= max, "Invalid " + key + ".");
  return n;
}
function flag(obj, key) {
  ensure(typeof obj[key] === "boolean", "Invalid " + key);
  return obj[key];
}
function pick(obj, key, options) {
  ensure(options.includes(obj[key]), "Choose a valid " + key + ".");
  return obj[key];
}
function find(rows, id) {
  const row = rows.find((r) => r.id === id);
  ensure(row, "This entry was not found. Refresh and try again.", 404);
  return row;
}
function idToken(value) {
  ensure(
    typeof value === "string" && /^[a-f0-9-]{36}$/i.test(value),
    "Invalid session or request. Refresh and try again.",
  );
  return value;
}
const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf), (n) => n.toString(16).padStart(2, "0")).join("");
async function passwordHash(password, salt) {
  ensure(
    typeof password === "string" && password.length >= 8 && password.length <= 128,
    "Enter 8–128 characters for the password.",
  );
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  return hex(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" },
      key,
      256,
    ),
  );
}
const publicUser = (u) =>
  u ? { id: u.id, role: u.role, name: u.first_name, username: u.username } : null;
function calculate(v) {
  const part = (n, r) => Math.floor((n * r + 5000) / 10000);
  const subtotal = v.orders
    .filter((o) => o.status !== "cancelled")
    .flatMap((o) => o.lines)
    .reduce((n, l) => n + l.price * l.qty, 0);
  const discount = v.discount_type === "percent" ? part(subtotal, v.discount_value) : v.discount_value;
  const central = part(subtotal - discount, v.cgst),
    stateTax = part(subtotal - discount, v.sgst);
  const total = subtotal - discount + central + stateTax,
    paid = v.payments.reduce((n, p) => n + p.amount, 0);
  return Object.assign(v, { subtotal, discount, central, stateTax, total, paid, due: total - paid });
}
function visible(db, user, guest, staff) {
  if (staff) ensure(user, "Please sign in.", 401);
  const admin = staff && user.role === "manager";
  const tables = db.tables.map((t) => {
    const visit = db.visits.find((v) => open(v) && v.table === t.id);
    return visit
      ? {
          ...t,
          state: visit.state === "requested" ? "billing" : "occupied",
          mine: visit.guest === guest,
        }
      : t;
  });
  const visits = db.visits
    .filter((v) =>
      staff
        ? user.role === "kitchen"
          ? v.state === "open"
          : open(v) || Date.parse(v.closed) > Date.now() - 31 * 86400000
        : v.guest === guest,
    )
    .map(({ guest: ignored, ...v }) => ({
      ...v,
      payments: v.payments.map((p) => (staff ? p : { ...p, operator: "Test" })),
    }));
  const data = {
    tables,
    visits,
    dishes: db.dishes.filter((d) => admin || !d.archived),
    config: db.config,
    mode: "test",
    photos: db.photos,
    today: dateToday(),
    zone: db.zone,
    guest_only: false, wifi_enabled: false, me: publicUser(user),
  };
  if(admin || (db.bank?.enabled && (!staff || user?.role==="cashier") &&
    visits.some(v=>v.state==="requested" && v.due>0))) data.bank=db.bank || {};
  if (admin)
    data.staff = db.staff.map(({ id, role, first_name, username, is_active }) => ({
      id,
      role,
      first_name,
      username,
      is_active,
    }));
  return data;
}
async function manage(db, user, a, f) {
  if (a === "settings") {
    Object.assign(db.config, {
      name: text(f, "name", 60),
      address: text(f, "address", 140),
      cgst: number(f, "cgst", 0, 5000),
      sgst: number(f, "sgst", 0, 5000),
      accepting: flag(f, "accepting"),
    });
    return;
  }
  const rows = { dish: db.dishes, staff: db.staff, table: db.tables }[a];
  const row = f.id === undefined ? { id: newId(rows) } : find(rows, number(f, "id"));
  const unique = (k, v) =>
    ensure(
      !rows.some((r) => r !== row && String(r[k]).toLowerCase() === String(v).toLowerCase()),
      "That " + k + " is already in use.",
      409,
    );
  if (a === "dish") {
    const name = text(f, "name", 60);
    unique("name", name);
    Object.assign(row, {
      name,
      category: text(f, "category", 30),
      description: text(f, "description", 180),
      photo: pick(f, "photo", ["", ...db.photos]),
      veg: flag(f, "veg"),
      price: number(f, "price", 1, 10000000),
      minutes: number(f, "minutes", 1, 240),
      available: flag(f, "available"),
      archived: flag(f, "archived"),
      badge: text(f, "badge", 24, true),
      allergens: text(f, "allergens", 100, true),
    });
  } else if (a === "table") {
    ensure(
      !db.visits.some((v) => open(v) && v.table === row.id),
      "Settle the open bill before editing this table.",
      409,
    );
    const n = number(f, "number", 1, 999);
    unique("number", n);
    Object.assign(row, {
      number: n,
      area: text(f, "area", 40),
      state: pick(f, "state", ["available", "reserved", "cleaning", "offline"]),
      seats: number(f, "seats", 1, 100),
    });
  } else {
    ensure(row.id !== user.id, "You cannot change your own access.", 403);
    const username = text(f, "username", 150).toLowerCase();
    ensure(
      /^[a-z0-9@+_.-]{3,150}$/.test(username),
      "Use at least three letters or numbers for the username.",
    );
    unique("username", username);
    Object.assign(row, {
      username,
      first_name: text(f, "name", 60),
      role: pick(f, "role", ["manager", "cashier", "kitchen"]),
      is_active: flag(f, "active"),
    });
    if (!row.hash || f.password) {
      row.salt = crypto.randomUUID();
      row.hash = await passwordHash(f.password, row.salt);
    }
    for (const k of Object.keys(db.sessions)) if (db.sessions[k].id === row.id) delete db.sessions[k];
  }
  if (f.id === undefined) rows.push(row);
  db.tables.sort((a, b) => a.number - b.number);
}
function place(db, guest, f) {
  const config = db.config;
  ensure(config.accepting, "Ordering is paused.", 409);
  const t = find(db.tables, number(f, "table"));
  ensure(t.state === "available", "Choose an available table.", 409);
  let v = db.visits.find((v) => open(v) && (v.table === t.id || v.guest === guest));
  if (v)
    ensure(
      v.guest === guest && v.table === t.id && v.state === "open",
      "The table is occupied or already in billing.",
      409,
    );
  else {
    v = {
      id: newId(db.visits),
      table: t.id,
      number: t.number,
      guest,
      name: config.name,
      address: config.address,
      cgst: config.cgst,
      sgst: config.sgst,
      discount_type: "percent",
      discount_value: 0,
      orders: [],
      payments: [],
      version: 0,
      state: "open",
      created: now(),
      closed: null,
    };
    db.visits.unshift(v);
  }
  ensure(f.cgst === v.cgst && f.sgst === v.sgst, "Tax rates changed. Review your cart.", 409);
  ensure(Array.isArray(f.items) && f.items.length > 0 && f.items.length <= 40, "Select 1–40 items.");
  const seen = new Set();
  const lines = f.items.map((i) => {
    const d = find(db.dishes, number(i, "id"));
    ensure(!seen.has(d.id), "Repeated dish.");
    seen.add(d.id);
    ensure(!d.archived && d.available, d.name + " is unavailable. Remove it from your cart.", 409);
    ensure(i.price === d.price, "Prices have changed. Review the cart.", 409);
    return {
      name: d.name,
      price: d.price,
      qty: number(i, "qty", 1, 20),
      minutes: d.minutes,
      photo: d.photo,
    };
  });
  const order = {
    id: db.nextOrder++,
    created: now(),
    note: text(f, "note", 250, true),
    lines,
    status: "placed",
    events: [{ status: "placed", time: now() }],
  };
  v.orders.unshift(order);
  v.version++;
  calculate(v);
  return { id: order.id };
}
function advance(db, user, f) {
  const v = db.visits.find((v) => v.orders.some((o) => o.id === f.id));
  ensure(v?.state === "open", "Ticket closed or missing.", 409);
  const o = find(v.orders, number(f, "id"));
  const next = { placed: "accepted", accepted: "preparing", preparing: "ready", ready: "served" };
  if (f.status === "cancelled")
    ensure(
      user.role === "manager" && ["placed", "accepted"].includes(o.status),
      "Only managers can cancel before preparation.",
      403,
    );
  else ensure(next[o.status] && next[o.status] === f.status, "Order step is out of sequence.", 409);
  o.events.push({ status: f.status, time: now() });
  o.status = f.status;
  if (v.orders.every((o) => o.status === "cancelled")) {
    v.state = "cancelled";
    v.closed = now();
  }
  v.version++;
  calculate(v);
}
function settle(db, user, guest, a, f, qr=false) {
  const v = find(db.visits, number(f, "id"));
  const customer = ["request", "pay"].includes(a);
  if (customer) ensure(v.guest === guest, "Bill unavailable.", 404);
  ensure(open(v) && f.version === v.version, "Bill changed. Review the balance.", 409);
  ensure(
    v.orders.every((o) => ["served", "cancelled"].includes(o.status)),
    "Serve all orders first.",
    409,
  );
  if (["upi-start","upi-confirm","upi-stop"].includes(a)){
    ensure(v.state==="requested" && !v.paid && v.due>0 && v.due===f.amount && f.checked===true,"Review the unpaid bill and confirm.",409);
    if(a==="upi-start"){
      const b=db.bank;
      ensure(!v.manual && b?.enabled && b.upi && f.upi===b.upi && f.holder===b.holder,"Check your enabled UPI details and reload.",409);
      v.manual={upi:b.upi,holder:b.holder,tr:"SD"+crypto.randomUUID().replaceAll("-","").slice(0,24)};
    }else{
      ensure(v.manual && v.manual.tr===f.tr,"Refresh this bill.",409);
      if(a==="upi-stop")delete v.manual;
      else{
        const ref=text(f,"reference",12);
        ensure(/^[0-9]{12}$/.test(ref),"Enter the 12-digit UPI reference from your bank.");
        ensure(!db.visits.some(x=>x.payments.some(p=>p.reference===ref)),"That reference is already recorded.",409);
        v.payments.push({id:db.nextPayment++,amount:v.due,method:"upi",mode:"manual",reference:ref,operator:user.username,time:now()});
        calculate(v);
        v.closed=now();v.state="paid";
      }
    }
    v.version++;
    return;
  }
  ensure(!v.manual,"This bill is reserved for a manual UPI transfer.",409);
  if (["request", "bill"].includes(a)) {
    ensure(v.state === "open", "Bill already requested.", 409);
    v.state = "requested";
  } else {
    ensure(v.state === "requested", "Open the bill first.", 409);
    if (a === "discount") {
      ensure(!v.paid, "Discounts lock after the first payment.", 409);
      v.discount_type = pick(f, "type", ["percent", "fixed"]);
      v.discount_value = number(f, "value", 0, v.discount_type === "fixed" ? v.subtotal - 1 : 9999);
      ensure(calculate(v).due > 0, "Leave a positive balance.");
    } else {
      ensure(!f.mode || f.mode === "test", "Only test payments are supported.");
      const amount = number(f, "amount", 1, v.due);
      const method = qr ? "qr" : pick(f, "method", customer ? ["upi", "card"] : ["upi", "card", "cash"]);
      const test_card=method==="card"?pick(f,"test_card",["visa","mastercard","decline"]):"";
      ensure(test_card!=="decline","Test card declined. Choose another test card.",402);
      v.payments.push({ id: db.nextPayment++,test_card,
        amount,
        method,
        mode: "test",
        time: now(),
        operator: customer ? "Guest" : user.username,
      });
      if (!calculate(v).due) {
        v.state = "paid";
        v.closed = now();
      }
    }
  }
  v.version++;
}
async function transact(db, guest, session, user, a, f) {
  if (["qr-create","qr-preview","qr-redeem"].includes(a)){
    const digest=async key=>hex(await crypto.subtle.digest("SHA-256",enc.encode(key)));
    db.links??={};
    if(a==="qr-create"){
      const v=find(db.visits,number(f,"id"));
      ensure(v.guest===guest || (user && roles.cash.includes(user.role)),"Bill unavailable.",403);
      ensure(!v.manual && v.state==="requested" && v.version===f.version,"Bill changed.",409);
      const amount=number(f,"amount",1,v.due), key=crypto.randomUUID()+crypto.randomUUID(),expires=new Date(Date.now()+300000).toISOString();
      for(const [k,l] of Object.entries(db.links))if(Date.parse(l.expires)<=Date.now() || (v.id===l.id && !l.payment))delete db.links[k];
      db.links[await digest(key)]={id:v.id,version:v.version,expires,amount};
      return {key,expires,amount};
    }
    const l=db.links[await digest(text(f,"key",100))];
    ensure(l && Date.parse(l.expires)>Date.now(),"QR expired or invalid.",410);
    const v=find(db.visits,l.id);
    ensure(l.payment || (v.state==="requested" && v.version===l.version),"Bill changed. Generate another QR.",409);
    if(a==="qr-redeem" && !l.payment){
      settle(db,null,v.guest,"pay",l,true);
      l.payment=v.payments.at(-1).id;
    }
    return {payment:l.payment,amount:l.amount,table:v.number,invoice:v.id+1000,restaurant:db.config.name};
  }
  const permitted = {
    "upi-start":roles.manager, "upi-confirm":roles.manager, "upi-stop":roles.manager,
    bank: roles.manager,
    "change-password": roles.manager,
    "account-email": roles.manager,
    dish: roles.manager,
    staff: roles.manager,
    settings: roles.manager,
    table: roles.manager,
    advance: roles.team,
    bill: roles.cash,
    discount: roles.manager,
    collect: roles.cash,
  };
  ensure(
    ["login", "logout", "place", "request", "pay", ...Object.keys(permitted)].includes(a),
    "Unknown action.",
    404,
  );
  if (permitted[a])
    ensure(
      user && permitted[a].includes(user.role),
      "Sign in with an authorized role.",
      user ? 403 : 401,
    );
  for (const k of Object.keys(db.sessions))
    if (db.sessions[k].expiry < Date.now()) delete db.sessions[k];
  if (a === "bank" || a === "account-email" || a === "change-password") {
    ensure(typeof f.current === "string" && f.current.length >= 8 && f.current.length <= 128 &&
      await passwordHash(f.current,user.salt) === user.hash,"Current password is incorrect.");
    if (a==="bank"){
      ensure(!db.visits.some(v=>v.manual && v.state==="requested"),"Finish or stop open UPI requests before changing bank details.");
      if(f.clear===true){delete db.bank;return {ok:true};}
      const holder=text(f,"holder",100),upi=text(f,"upi",100,true),
        bank_name=text(f,"bank_name",80,true),account=text(f,"account",18,true),
        ifsc=text(f,"ifsc",11,true).toUpperCase(),enabled=flag(f,"enabled");
      ensure(!upi || /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(upi),"Enter a valid UPI ID.");
      ensure(upi || account,"Enter a UPI ID or bank account.");
      if(account || bank_name || ifsc)ensure(bank_name && /^\d{6,18}$/.test(account) && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc),"Check bank name, account number and IFSC.");
      db.bank={holder,upi,bank_name,account,ifsc,enabled};
      return {ok:true};
    }
    if (a === "account-email") {
      const email=text(f,"email",150).toLowerCase();
      ensure(/^[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email),"Enter a valid sign-in email.");
      ensure(!db.staff.some(u=>u.id!==user.id && u.username.toLowerCase()===email),"This email is already in use.");
      user.username=email;
    } else {
      const next=f.new_password;
      ensure(typeof next==="string" && next.trim().length>=8 && next.length<=128 && !/^\d+$/.test(next),"Use 8–128 characters including a non-digit.");
      ensure(next===f.confirm,"New passwords do not match.");
      ensure(next!==f.current,"Choose a different password.");
      user.salt=crypto.randomUUID();
      user.hash=await passwordHash(next,user.salt);
      for(const [key,info] of Object.entries(db.sessions))if(info.id===user.id && key!==session)delete db.sessions[key];
    }
    return {ok:true};
  }
  if (a === "login") {
    const who = db.staff.find((u) => u.username === text(f, "username", 150).toLowerCase());
    const hash =
      typeof f.password === "string" && f.password.length >= 8
        ? await passwordHash(f.password, who?.salt || "unknown")
        : null;
    ensure(who?.is_active && hash === who.hash, "Incorrect sign-in details or inactive account.", 401);
    const token = crypto.randomUUID();
    delete db.sessions[session];
    db.sessions[token] = { id: who.id, expiry: Date.now() + 43200000, guest };
    return { me: publicUser(who), session: token };
  }
  if (a === "logout") {
    delete db.sessions[session];
    return { ok: true };
  }
  const token = ["place", "pay", "collect"].includes(a) ? idToken(f.token) : null;
  const signature = token
    ? hex(await crypto.subtle.digest("SHA-256", enc.encode(JSON.stringify([guest, a, f]))))
    : null;
  if (token && db.requests[token]) {
    ensure(db.requests[token].signature === signature, "Request already used.", 409);
    return db.requests[token].result;
  }
  let result = { ok: true };
  if (["staff", "dish", "table", "settings"].includes(a)) await manage(db, user, a, f);
  else if (a === "place") result = place(db, guest, f);
  else if (a === "advance") advance(db, user, f);
  else settle(db, user, guest, a, f);
  if (token) db.requests[token] = { signature, result };
  return result;
}
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
async function firstManager(db, f, guest, hash, recovery=false) {
  if(recovery){
    const [digest,until]=String(hash||"").split(":");
    const owner=find(db.staff,1);
    ensure(db.ownerReady && owner.role==="manager" && owner.is_active &&
      digest && Number(until)>Date.now() && db.usedRecovery!==digest,
      "Recovery code expired or already used.",403);
    hash=digest;
    db.usedRecovery=digest;
  } else ensure(!db.ownerReady,"Manager already set up. Reload to sign in.",409);
  const code=text(f,"code",64);
  ensure(hash && hex(await crypto.subtle.digest("SHA-256",enc.encode(code)))===hash,"Incorrect owner code.",403);
  const email=text(f,"email",150).toLowerCase();
  ensure(/^[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email),"Enter a valid email.");
  ensure(typeof f.password==="string" && f.password.trim().length>=12 && f.password.length<=128 &&
      !/^\d+$/.test(f.password) && f.password.toLowerCase()!==email,"Choose a unique password of 12–128 characters including a non-digit.");
  ensure(f.password===f.confirm,"Passwords do not match.");
  const owner=find(db.staff,1);
  ensure(!db.staff.some(u=>u.id!==1 && u.username.toLowerCase()===email),"Email already in use.");
  const salt=crypto.randomUUID();
  Object.assign(owner,{username:email,first_name:recovery?owner.first_name:"Owner",role:"manager",is_active:true,salt,hash:await passwordHash(f.password,salt)});
  for(const [key,s] of Object.entries(db.sessions)) if(s.id===owner.id)delete db.sessions[key];
  const session=crypto.randomUUID();
  db.sessions[session]={guest,id:owner.id,expiry:Date.now()+43200000};
  db.ownerReady=true;
  return {session,me:publicUser(owner)};
}
async function api(req, url, DB, ownerHash, recoveryHash) {
  const action = url.pathname.slice(5);
  ensure(req.method === (action === "state" ? "GET" : "POST"), "Invalid method.", 405);
  const guest = idToken(req.headers.get("X-SD-Guest"));
  const session = req.headers.get("X-SD-Staff") || "";
  let f;
  if (action !== "state") {
    ensure(req.headers.get("Content-Type") === "application/json", "Expected JSON.", 415);
    ensure(
      !req.headers.get("Sec-Fetch-Site") || req.headers.get("Sec-Fetch-Site") === "same-origin",
      "Cross-site request blocked.",
      403,
    );
    const body = await req.text();
    ensure(body.length < 64000, "Request too large.");
    try {
      f = JSON.parse(body);
    } catch {
      ensure(false, "Invalid JSON.");
    }
    ensure(f && typeof f === "object" && !Array.isArray(f), "Expected JSON object.");
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    let row = await DB.prepare("SELECT revision, document FROM restaurant WHERE id=1").first();
    if (!row) {
      await DB.prepare("INSERT OR IGNORE INTO restaurant (id, revision, document) VALUES (1,0,?)")
        .bind(startingData)
        .run();
      continue;
    }
    const db = JSON.parse(row.document);
    if (!db.ownerReady) {
      db.sessions={};
      for(const u of db.staff) {
        if (u.id<=3 && !u.retiredDemo) {
          u.is_active=false;
          u.retiredDemo=true;
          u.hash=null;
          u.salt=null;
        }
      }
      if(action==="state" && url.searchParams.get("scope")==="staff")
        return json({setupRequired:true,me:null,visits:[]});
      ensure(action!=="login","The owner must finish manager setup first.",403);
    }
    const s = db.sessions[session];
    const user =
      s?.guest === guest && s.expiry > Date.now()
        ? db.staff.find((u) => u.id === s.id && u.is_active)
        : null;
    if (action === "state")
      return json(visible(db, user, guest, url.searchParams.get("scope") === "staff"));
    const result = action==="setup-manager" ? await firstManager(db,f,guest,ownerHash)
      : action==="recover-manager" ? await firstManager(db,f,guest,recoveryHash,true)
      : await transact(db, guest, session, user, action, f);
    if(action==="qr-preview")return json(result);
    const changed = await DB.prepare(
      "UPDATE restaurant SET document=?, revision=revision+1 WHERE id=1 AND revision=?",
    )
      .bind(JSON.stringify(db), row.revision)
      .run();
    if (changed.meta.changes === 1) return json(result);
  }
  return json({ error: "The restaurant is busy. Check the latest data and retry." }, 409);
}
export default {
  async fetch(req, env) {
    try {
      const url = new URL(req.url),
        path = url.pathname;
      if (path.startsWith("/api/")) return await api(req, url, env.DB, env.OWNER_CODE_HASH, env.MANAGER_RECOVERY);
      if (["/manager", "/kitchen", "/billing"].includes(path))
        return new Response(null, { status: 302, headers: { location: path + "/" } });
      if (["/menu", "/menu/", "/customer", "/customer/"].includes(path))
        return new Response(null, { status: 302, headers: { location: "/" } });
      const key = ["/manager/", "/kitchen/", "/billing/"].includes(path) ? "/" : path;
      const resource = resources[key];
      if (!resource) return new Response("Not found", { status: 404 });
      const [type, bytes] = resource;
      return new Response(
        Uint8Array.from(atob(bytes), (ch) => ch.charCodeAt(0)),
        {
          headers: {
            "content-type": type,
            "cache-control": "no-store",
            "x-content-type-options": "nosniff",
            "content-security-policy":
              "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; object-src 'none'",
          },
        },
      );
    } catch (e) {
      if (e.status) return json({ error: e.message }, e.status);
      console.error("SmartDine request failed", e.name, e.message);
      return json({ error: "Service unavailable. Please refresh." }, 503);
    }
  },
};

