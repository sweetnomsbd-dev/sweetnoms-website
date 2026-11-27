// Admin: sign in, manage orders and desserts.
(function () {
  const { store, util, ui } = window.SN;
  const $ = id => document.getElementById(id);
  const esc = util.esc;
  const STATUSES = ["pending", "confirmed", "preparing", "out_for_delivery", "delivered", "cancelled"];
  let orders = [], desserts = [], currentList = [], stopPoll = null, lastPending = null;

  if (store.mode === "demo") {
    $("demo-bar").innerHTML = `<div class="demo-bar">Demo mode: any email and password signs in. Add Supabase keys in config.js to protect this page.</div>`;
    $("login-hint").textContent = "Demo mode: type anything to sign in.";
  }

  // ---------------- auth
  async function boot() {
    const user = await store.session();
    if (user && await store.isAdmin()) return showApp(user);
    if (user) { await store.signOut(); showLogin("This account is not an admin. Ask the owner to add it."); return; }
    showLogin();
  }
  function showLogin(msg) {
    $("app").hidden = true; $("login").hidden = false;
    $("login-error").hidden = !msg; $("login-error").textContent = msg || "";
  }
  async function showApp(user) {
    $("login").hidden = true; $("app").hidden = false;
    $("who").textContent = user.email || "";
    await Promise.all([loadOrders(), loadDesserts()]);
    stopPoll = store.onNewOrder(loadOrders);
  }
  $("login").addEventListener("submit", async e => {
    e.preventDefault();
    try {
      const user = await store.signIn($("email").value.trim(), $("password").value);
      if (!(await store.isAdmin())) { await store.signOut(); return showLogin("This account is not an admin."); }
      $("password").value = "";
      showApp(user);
    } catch (err) { showLogin(err.message === "Invalid login credentials" ? "Wrong email or password." : err.message); }
  });
  $("logout").addEventListener("click", async () => { if (stopPoll) stopPoll(); await store.signOut(); showLogin(); });

  // ---------------- tabs
  document.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll("[data-tab]").forEach(x => x.classList.toggle("on", x === b));
    ["orders", "desserts", "alerts"].forEach(t => { $("tab-" + t).hidden = b.dataset.tab !== t; });
    if (b.dataset.tab === "alerts") loadAlerts();
  }));

  // ---------------- alerts settings
  const soundOn = () => { try { return localStorage.getItem("sn_admin_sound") === "1"; } catch { return false; } };
  async function loadAlerts() {
    $("a-sound").checked = soundOn();
    store.getShopSettings().then(f => { $("f-inside").value = f.insideDhaka; $("f-outside").value = f.outsideDhaka; })
      .catch(err => util.toast("Could not load delivery charges: " + err.message, "error"));
    try {
      const s = await store.getAlerts();
      $("a-wa-phone").value = s.whatsapp_phone || ""; $("a-wa-key").value = s.whatsapp_apikey || "";
      $("a-sms-to").value = s.sms_to || ""; $("a-sms-url").value = s.sms_url || "";
      $("a-sms-params").value = Object.entries(s.sms_params || {}).map(([k, v]) => `${k}=${v}`).join("\n");
    } catch (err) { util.toast("Could not load alert settings: " + err.message, "error"); }
  }
  $("fees-form").addEventListener("submit", async e => {
    e.preventDefault();
    const inside = Number($("f-inside").value), outside = Number($("f-outside").value);
    if ($("f-inside").value === "" || $("f-outside").value === "" || !(inside >= 0) || !(outside >= 0) || inside > 100000 || outside > 100000)
      return util.toast("Enter both charges as amounts of 0 or more.", "error");
    try { await store.saveShopSettings({ insideDhaka: inside, outsideDhaka: outside }); util.toast("Delivery charges saved"); }
    catch (err) { util.toast(err.message, "error"); }
  });

  // CallMeBot wants the number with country code: +8801XXXXXXXXX
  function waPhone(v) {
    let d = String(v || "").replace(/\D/g, "");
    if (!d) return "";
    if (d.startsWith("01")) d = "88" + d;
    return "+" + d;
  }
  function readAlerts() {
    const params = {};
    $("a-sms-params").value.split("\n").map(l => l.trim()).filter(Boolean).forEach(l => {
      const i = l.indexOf("="); if (i > 0) params[l.slice(0, i).trim()] = l.slice(i + 1).trim();
    });
    return {
      whatsapp_phone: waPhone($("a-wa-phone").value), whatsapp_apikey: $("a-wa-key").value.trim(),
      sms_to: $("a-sms-to").value.trim(), sms_url: $("a-sms-url").value.trim(), sms_params: params
    };
  }
  $("alerts-form").addEventListener("submit", async e => {
    e.preventDefault();
    const s = readAlerts();
    if (s.sms_url && !/^https?:\/\//.test(s.sms_url)) return util.toast("The gateway address should start with https://", "error");
    if (s.sms_url && !Object.values(s.sms_params).some(v => v.includes("{message}"))) return util.toast("Add {message} to one of the SMS parameters.", "error");
    try {
      localStorage.setItem("sn_admin_sound", $("a-sound").checked ? "1" : "0");
      if ($("a-sound").checked && "Notification" in window && Notification.permission === "default") Notification.requestPermission();
    } catch {}
    try { await store.saveAlerts(s); util.toast("Alert settings saved"); } catch (err) { util.toast(err.message, "error"); }
  });
  $("a-test").addEventListener("click", async () => {
    try { await store.saveAlerts(readAlerts()); await store.testAlert(); util.toast("Test sent. Check your phone in a few seconds."); }
    catch (err) { util.toast(err.message, "error"); }
  });

  function ding(o) {
    if (!soundOn()) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [880, 1175, 1568].forEach((f, i) => {
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.frequency.value = f; osc.connect(g); g.connect(ctx.destination);
        const t = ctx.currentTime + i * 0.18;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        osc.start(t); osc.stop(t + 0.32);
      });
    } catch {}
    try {
      if ("Notification" in window && Notification.permission === "granted" && o)
        new Notification("New Sweetnoms order " + o.code, { body: `${o.customer_name} · ${util.taka(o.total)}` });
    } catch {}
  }

  // ---------------- orders
  async function loadOrders() {
    try { orders = await store.listOrders(); }
    catch (err) { util.toast("Could not load orders: " + err.message, "error"); return; }
    const pending = orders.filter(o => o.status === "pending").length;
    if (lastPending !== null && pending > lastPending) { util.toast("New order received!"); ding(orders.find(o => o.status === "pending")); }
    lastPending = pending;
    renderOrders();
  }

  const fmtDate = s => new Date(s).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  function renderOrders() {
    const pending = orders.filter(o => o.status === "pending").length;
    $("new-count").textContent = pending; $("new-count").hidden = !pending;

    const todayBD = new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);
    const isToday = o => new Date(new Date(o.created_at).getTime() + 6 * 3600e3).toISOString().slice(0, 10) === todayBD;
    const open = orders.filter(o => !["delivered", "cancelled"].includes(o.status));
    const todays = orders.filter(o => isToday(o) && o.status !== "cancelled");
    $("stats").innerHTML = [
      [pending, "New orders"], [open.length, "Open orders"], [todays.length, "Orders today"],
      [util.taka(todays.reduce((s, o) => s + Number(o.total), 0)), "Sales today"]
    ].map(([n, l]) => `<div class="stat"><div class="n">${n}</div><div class="l">${l}</div></div>`).join("");

    const f = $("f-status").value, q = $("q").value.trim().toLowerCase();
    const list = orders.filter(o =>
      (f === "all" || (f === "open" ? !["delivered", "cancelled"].includes(o.status) : o.status === f)) &&
      (!q || [o.code, o.customer_name, o.phone].some(v => String(v).toLowerCase().includes(q))));
    currentList = list;
    $("print-shown").textContent = `🧾 Slips for ${list.length} shown`;
    $("print-shown").disabled = !list.length;

    $("orders").innerHTML = list.length ? list.map(o => `
      <article class="order-card" data-status="${esc(o.status)}">
        <div class="oc-head">
          <div><span class="oc-code">${esc(o.code)}</span> · <span class="muted">${fmtDate(o.created_at)}</span></div>
          <span class="status-pill">${esc(util.statusLabel(o.status))}</span>
        </div>
        <div class="oc-grid">
          <div>
            <b>${esc(o.customer_name)}</b> · <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a>
            <div>${esc(o.address)}</div>
            <div>${esc(o.area)}, ${esc(o.district)}</div>
            ${o.delivery_date ? `<div>📅 Deliver on <b>${esc(o.delivery_date)}</b></div>` : ""}
            ${o.note ? `<div>📝 ${esc(o.note)}</div>` : ""}
          </div>
          <div>
            <ul>${(o.items || []).map(i => `<li>${esc(i.qty)} × ${esc(i.name)} <span class="muted">(${esc(i.unit)})</span> · ${util.taka(i.line_total)}</li>`).join("")}</ul>
            <div style="margin-top:6px">Delivery ${util.taka(o.delivery_fee)} · <b>Total ${util.taka(o.total)}</b> (cash)</div>
          </div>
        </div>
        <div class="oc-actions">
          <select data-status-for="${esc(o.id)}" aria-label="Order status">
            ${STATUSES.map(s => `<option value="${s}" ${s === o.status ? "selected" : ""}>${util.statusLabel(s)}</option>`).join("")}
          </select>
          <input data-note-for="${esc(o.id)}" placeholder="Private note" value="${esc(o.admin_note || "")}" style="flex:1 1 200px;width:auto">
          <button class="btn small" data-slip="${esc(o.id)}">🧾 Download slip</button>
          <a class="btn ghost small" href="tel:${esc(o.phone)}">Call</a>
          <a class="btn ghost small" href="https://wa.me/88${esc(o.phone)}" target="_blank" rel="noopener">WhatsApp</a>
          <button class="btn danger small" data-del-order="${esc(o.id)}">Delete</button>
        </div>
      </article>`).join("") : `<div class="empty">No orders here.</div>`;
  }

  $("orders").addEventListener("change", async e => {
    const s = e.target.closest("[data-status-for]"), n = e.target.closest("[data-note-for]");
    try {
      if (s) { await store.updateOrder(s.dataset.statusFor, { status: s.value }); util.toast("Status updated"); await loadOrders(); }
      if (n) { await store.updateOrder(n.dataset.noteFor, { admin_note: n.value.slice(0, 500) }); util.toast("Note saved"); }
    } catch (err) { util.toast(err.message, "error"); }
  });
  // ---------------- order slips (print or "Save as PDF"; browser printing handles Bangla text correctly)
  function slipHTML(o) {
    const s = window.SN.cfg.shop;
    return `
    <div class="slip">
      <div class="top">
        <div><div class="logo">${esc(s.name)}</div><div class="small">${esc(s.phone)}${s.instagram ? " · " + esc(s.instagram.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")) : ""}</div></div>
        <div class="right"><div class="code">${esc(o.code)}</div><div class="small">Ordered ${fmtDate(o.created_at)}</div></div>
      </div>
      <div class="to">
        <div class="lbl">Deliver to</div>
        <div class="nm">${esc(o.customer_name)}</div>
        <div class="ph">📞 ${esc(o.phone)}</div>
        <div>${esc(o.address)}</div>
        <div>${esc(o.area)}, ${esc(o.district)}</div>
        ${o.delivery_date ? `<div class="dd">Delivery date: <b>${esc(o.delivery_date)}</b></div>` : ""}
      </div>
      <table>
        <thead><tr><th>Item</th><th>Qty</th><th class="r">Amount</th></tr></thead>
        <tbody>${(o.items || []).map(i => `<tr><td>${esc(i.name)} <span class="small">(${esc(i.unit)})</span></td><td>${esc(i.qty)}</td><td class="r">${util.taka(i.line_total)}</td></tr>`).join("")}</tbody>
        <tfoot>
          <tr><td colspan="2">Subtotal</td><td class="r">${util.taka(o.subtotal)}</td></tr>
          <tr><td colspan="2">Delivery</td><td class="r">${util.taka(o.delivery_fee)}</td></tr>
          <tr class="due"><td colspan="2">Cash to collect</td><td class="r">${util.taka(o.total)}</td></tr>
        </tfoot>
      </table>
      ${o.note ? `<div class="note">Note: ${esc(o.note)}</div>` : ""}
      <div class="thanks">Thank you for choosing ${esc(s.name)}! 🧁</div>
    </div>`;
  }

  function printSlips(list) {
    if (!list.length) return util.toast("No orders to print.", "error");
    const css = `
      @page { size: A5; margin: 10mm; }
      * { box-sizing: border-box; }
      body { margin: 0; font: 13px/1.45 "Inter", "Noto Sans Bengali", system-ui, sans-serif; color: #222; }
      .slip { border: 2px dashed #999; border-radius: 10px; padding: 14px 16px; page-break-after: always; break-after: page; }
      .slip:last-child { page-break-after: auto; break-after: auto; }
      .top { display: flex; justify-content: space-between; gap: 10px; border-bottom: 1px solid #ccc; padding-bottom: 8px; }
      .logo { font: 700 22px Georgia, serif; color: #b8304f; }
      .code { font: 700 18px ui-monospace, Menlo, monospace; }
      .right { text-align: right; }
      .small { font-size: 11px; color: #666; }
      .to { margin: 12px 0; padding: 10px 12px; background: #f6f6f6; border-radius: 8px; font-size: 14px; }
      .to .lbl { font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: #666; }
      .to .nm { font-size: 18px; font-weight: 700; }
      .to .ph { font-size: 16px; font-weight: 600; margin: 2px 0 4px; }
      .dd { margin-top: 4px; }
      table { width: 100%; border-collapse: collapse; }
      th, td { text-align: left; padding: 5px 4px; border-bottom: 1px solid #e3e3e3; }
      th { font-size: 11px; text-transform: uppercase; color: #666; }
      .r { text-align: right; }
      tfoot td { border: 0; padding: 3px 4px; }
      .due td { font-size: 16px; font-weight: 700; border-top: 2px solid #222; padding-top: 6px; }
      .note { margin-top: 10px; padding: 8px 10px; border: 1px solid #ddd; border-radius: 8px; }
      .thanks { margin-top: 12px; text-align: center; font-style: italic; color: #555; }`;
    const title = list.length === 1 ? `Sweetnoms-${list[0].code}` : `Sweetnoms-slips-${list.length}`;
    const doc = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Noto+Sans+Bengali:wght@400;700&display=swap" rel="stylesheet">
      <style>${css}</style></head><body>${list.map(slipHTML).join("")}</body></html>`;
    document.getElementById("slip-frame")?.remove();
    const f = document.createElement("iframe");
    f.id = "slip-frame"; f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(doc); f.contentDocument.close();
    // the PDF file name comes from the document title, so set it on the main page while printing
    const oldTitle = document.title;
    const go = () => { document.title = title; f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => { document.title = oldTitle; }, 1000); };
    const fonts = f.contentDocument.fonts;
    Promise.race([fonts ? fonts.ready : Promise.resolve(), new Promise(r => setTimeout(r, 1500))]).then(() => setTimeout(go, 150));
  }
  window.SN.printSlips = printSlips;

  $("print-shown").addEventListener("click", () => printSlips(currentList));

  $("orders").addEventListener("click", async e => {
    const sl = e.target.closest("[data-slip]");
    if (sl) { const o = orders.find(x => String(x.id) === sl.dataset.slip); if (o) printSlips([o]); return; }
    const d = e.target.closest("[data-del-order]");
    if (!d) return;
    if (d.dataset.confirm !== "1") { d.dataset.confirm = "1"; d.textContent = "Click again to delete"; setTimeout(() => { d.dataset.confirm = ""; d.textContent = "Delete"; }, 3000); return; }
    try { await store.deleteOrder(d.dataset.delOrder); util.toast("Order deleted"); await loadOrders(); } catch (err) { util.toast(err.message, "error"); }
  });
  $("q").addEventListener("input", renderOrders);
  $("f-status").addEventListener("change", renderOrders);
  $("refresh").addEventListener("click", loadOrders);

  // ---------------- desserts
  async function loadDesserts() {
    try { desserts = await store.listDesserts({ all: true }); }
    catch (err) { util.toast("Could not load desserts: " + err.message, "error"); return; }
    $("cat-list").innerHTML = [...new Set(desserts.map(d => d.category))].map(c => `<option value="${esc(c)}">`).join("");
    $("dessert-rows").innerHTML = desserts.length ? desserts.map(d => `
      <tr>
        <td>${ui.dessertVisual(d)}</td>
        <td><b>${esc(d.name)}</b>${d.is_featured ? ` <span class="status-pill" style="background:#eef6e6;color:#4d6b34">Favourite</span>` : ""}<div class="muted" style="font-size:12.5px">${esc(d.unit)}</div></td>
        <td>${esc(d.category)}</td>
        <td>${util.taka(d.price)}</td>
        <td>${d.is_available ? "Showing" : `<span class="muted">Hidden</span>`}</td>
        <td style="white-space:nowrap">
          <button class="btn ghost small" data-edit="${esc(d.id)}">Edit</button>
          <button class="btn ghost small" data-toggle="${esc(d.id)}">${d.is_available ? "Hide" : "Show"}</button>
          <button class="btn danger small" data-del="${esc(d.id)}">Delete</button>
        </td>
      </tr>`).join("") : `<tr><td colspan="6" class="empty">No desserts yet. Add your first one.</td></tr>`;
  }

  function preview() {
    const img = $("d-img").value;
    $("d-preview").innerHTML = ui.dessertVisual({ image_url: img, emoji: $("d-emoji").value || "🍰", name: "" });
    $("d-clear-img").hidden = !img;
  }
  function openDialog(d) {
    d = d || { name: "", description: "", category: "", unit: "piece", price: "", sort_order: desserts.length + 1, emoji: "🍰", image_url: "", is_available: true, is_featured: false };
    $("dtitle").textContent = d.id ? "Edit dessert" : "Add dessert";
    $("d-id").value = d.id || "";
    $("d-name").value = d.name; $("d-desc").value = d.description || ""; $("d-cat").value = d.category;
    $("d-unit").value = d.unit; $("d-price").value = d.price; $("d-sort").value = d.sort_order || 0;
    $("d-emoji").value = d.emoji || ""; $("d-img").value = d.image_url || ""; $("d-file").value = "";
    $("d-avail").checked = !!d.is_available; $("d-feat").checked = !!d.is_featured;
    preview();
    $("dlg").showModal();
  }

  $("add-dessert").addEventListener("click", () => openDialog());
  $("d-cancel").addEventListener("click", () => $("dlg").close());
  $("d-emoji").addEventListener("input", preview);
  $("d-clear-img").addEventListener("click", () => { $("d-img").value = ""; $("d-file").value = ""; preview(); });
  $("d-file").addEventListener("change", async () => {
    const f = $("d-file").files[0]; if (!f) return;
    if (f.size > 3 * 1024 * 1024) { util.toast("Please use a photo under 3 MB.", "error"); $("d-file").value = ""; return; }
    $("d-save").disabled = true; $("d-save").textContent = "Uploading…";
    try { $("d-img").value = await store.uploadImage(f); preview(); }
    catch (err) { util.toast("Upload failed: " + err.message, "error"); }
    finally { $("d-save").disabled = false; $("d-save").textContent = "Save"; }
  });

  $("dform").addEventListener("submit", async e => {
    e.preventDefault();
    const price = Number($("d-price").value);
    if (!$("d-name").value.trim() || !$("d-cat").value.trim() || !$("d-unit").value.trim() || !(price >= 0) || $("d-price").value === "") {
      util.toast("Please fill name, category, unit and price.", "error"); return;
    }
    const row = {
      name: $("d-name").value.trim(), description: $("d-desc").value.trim(), category: $("d-cat").value.trim(),
      unit: $("d-unit").value.trim(), price, sort_order: Number($("d-sort").value) || 0,
      emoji: $("d-emoji").value.trim() || "🍰", image_url: $("d-img").value || null,
      is_available: $("d-avail").checked, is_featured: $("d-feat").checked
    };
    if ($("d-id").value) row.id = $("d-id").value;
    try { await store.saveDessert(row); $("dlg").close(); util.toast("Saved"); await loadDesserts(); }
    catch (err) { util.toast(err.message, "error"); }
  });

  $("dessert-rows").addEventListener("click", async e => {
    const ed = e.target.closest("[data-edit]"), tg = e.target.closest("[data-toggle]"), del = e.target.closest("[data-del]");
    const find = id => desserts.find(d => String(d.id) === id);
    try {
      if (ed) openDialog(find(ed.dataset.edit));
      if (tg) { const d = find(tg.dataset.toggle); await store.saveDessert({ id: d.id, is_available: !d.is_available }); await loadDesserts(); }
      if (del) {
        if (del.dataset.confirm !== "1") { del.dataset.confirm = "1"; del.textContent = "Sure?"; setTimeout(() => { del.dataset.confirm = ""; del.textContent = "Delete"; }, 3000); return; }
        await store.deleteDessert(del.dataset.del); util.toast("Deleted"); await loadDesserts();
      }
    } catch (err) { util.toast(err.message, "error"); }
  });

  boot();
})();
