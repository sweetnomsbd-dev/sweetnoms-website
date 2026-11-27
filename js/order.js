// Checkout page: box contents, delivery form, guest order.
(function () {
  const { store, util, cart, ui, cfg } = window.SN;
  ui.mountChrome("order");

  const DISTRICTS = ["Dhaka", "Bagerhat", "Bandarban", "Barguna", "Barishal", "Bhola", "Bogura", "Brahmanbaria", "Chandpur",
    "Chapai Nawabganj", "Chattogram", "Chuadanga", "Cox's Bazar", "Cumilla", "Dinajpur", "Faridpur", "Feni", "Gaibandha",
    "Gazipur", "Gopalganj", "Habiganj", "Jamalpur", "Jashore", "Jhalokathi", "Jhenaidah", "Joypurhat", "Khagrachhari",
    "Khulna", "Kishoreganj", "Kurigram", "Kushtia", "Lakshmipur", "Lalmonirhat", "Madaripur", "Magura", "Manikganj",
    "Meherpur", "Moulvibazar", "Munshiganj", "Mymensingh", "Naogaon", "Narail", "Narayanganj", "Narsingdi", "Natore",
    "Netrokona", "Nilphamari", "Noakhali", "Pabna", "Panchagarh", "Patuakhali", "Pirojpur", "Rajbari", "Rajshahi",
    "Rangamati", "Rangpur", "Satkhira", "Shariatpur", "Sherpur", "Sirajganj", "Sunamganj", "Sylhet", "Tangail", "Thakurgaon"];

  const $ = id => document.getElementById(id);
  $("district").innerHTML = DISTRICTS.map(d => `<option>${util.esc(d)}</option>`).join("");

  // earliest delivery date = today in Bangladesh
  const today = new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);
  $("delivery_date").min = today;

  // remember details for repeat customers (this browser only)
  const SAVED = "sn_customer";
  try {
    const s = JSON.parse(localStorage.getItem(SAVED) || "null");
    if (s) ["name", "phone", "address", "area", "district"].forEach(k => { if (s[k]) $(k).value = s[k]; });
  } catch {}

  // current delivery fees set by the admin
  store.loadShopSettings().then(renderBox);

  // keep cart prices fresh in case they changed
  let menu = {};
  store.listDesserts().then(list => {
    menu = Object.fromEntries(list.map(d => [String(d.id), d]));
    const items = cart.read();
    let changed = false;
    const fresh = items.filter(i => menu[i.id]).map(i => {
      const d = menu[i.id];
      if (Number(d.price) !== i.price || d.name !== i.name) changed = true;
      return { ...i, name: d.name, price: Number(d.price), unit: d.unit, emoji: d.emoji, image_url: d.image_url };
    });
    if (fresh.length !== items.length || changed) {
      cart.write(fresh);
      if (fresh.length !== items.length) util.toast("Some items are no longer available and were removed.");
    }
    renderBox();
  }).catch(() => {});

  function renderBox() {
    const items = cart.read();
    $("lines").innerHTML = items.length ? items.map(i => `
      <div class="line">
        ${ui.dessertVisual(i)}
        <div><div class="nm">${util.esc(i.name)}</div><div class="sub">${util.taka(i.price)} / ${util.esc(i.unit)}</div></div>
        <div class="right">
          <div class="qty">
            <button type="button" data-dec="${util.esc(i.id)}" aria-label="Remove one">−</button>
            <span>${i.qty}</span>
            <button type="button" data-inc="${util.esc(i.id)}" aria-label="Add one">+</button>
          </div>
          <b>${util.taka(i.qty * i.price)}</b>
        </div>
      </div>`).join("")
      : `<div class="empty">Your box is empty.<br><br><a class="btn" href="index.html#menu">Browse desserts</a></div>`;
    const sub = cart.subtotal();
    const fee = items.length ? util.deliveryFee($("district").value) : 0;
    $("t-sub").textContent = util.taka(sub);
    $("t-fee").textContent = util.taka(fee);
    $("t-zone").textContent = items.length ? ($("district").value === "Dhaka" ? "(inside Dhaka)" : "(outside Dhaka)") : "";
    $("t-total").textContent = util.taka(sub + fee);
    $("submit").disabled = items.length === 0;
  }

  document.addEventListener("click", e => {
    const inc = e.target.closest("[data-inc]"), dec = e.target.closest("[data-dec]");
    const id = (inc || dec)?.dataset[inc ? "inc" : "dec"];
    if (!id) return;
    const it = cart.read().find(i => String(i.id) === id);
    if (it) { cart.setQty(it.id, it.qty + (inc ? 1 : -1)); renderBox(); }
  });
  $("district").addEventListener("change", renderBox);

  function fieldError(el, msg) {
    el.classList.toggle("invalid", !!msg);
    let e = el.parentElement.querySelector(".err");
    if (msg) { if (!e) { e = document.createElement("div"); e.className = "err"; el.parentElement.appendChild(e); } e.textContent = msg; }
    else if (e) e.remove();
    return !msg;
  }

  function validate() {
    let ok = true;
    ok = fieldError($("name"), $("name").value.trim().length < 2 ? "Please enter your name." : "") && ok;
    ok = fieldError($("phone"), !util.validPhone($("phone").value) ? "Enter an 11-digit number starting with 01." : "") && ok;
    ok = fieldError($("address"), $("address").value.trim().length < 5 ? "Please enter your full address." : "") && ok;
    ok = fieldError($("area"), $("area").value.trim().length < 2 ? "Please enter your area." : "") && ok;
    const dd = $("delivery_date").value;
    ok = fieldError($("delivery_date"), dd && dd < today ? "Pick today or a later date." : "") && ok;
    return ok;
  }

  $("form").addEventListener("submit", async e => {
    e.preventDefault();
    $("form-error").hidden = true;
    if (!validate()) { document.querySelector(".invalid")?.focus(); return; }
    const items = cart.read();
    if (!items.length) return;
    const payload = {
      name: $("name").value.trim(), phone: util.normalizePhone($("phone").value), address: $("address").value.trim(),
      area: $("area").value.trim(), district: $("district").value, note: $("note").value.trim(),
      delivery_date: $("delivery_date").value || null, items: items.map(i => ({ id: i.id, qty: i.qty }))
    };
    $("submit").disabled = true; $("submit").textContent = "Placing order…";
    try {
      const res = await store.placeOrder(payload);
      try { localStorage.setItem("sn_customer", JSON.stringify({ name: payload.name, phone: payload.phone, address: payload.address, area: payload.area, district: payload.district })); } catch {}
      cart.clear();
      showDone(res, payload);
    } catch (err) {
      $("form-error").textContent = err.message || "Something went wrong. Please try again or call us.";
      $("form-error").hidden = false;
      $("submit").disabled = false; $("submit").textContent = "Place order";
    }
  });

  function showDone(res, p) {
    const s = cfg.shop;
    const waText = encodeURIComponent(`Hi SweetNoms! I just placed order ${res.code}.`);
    $("checkout").hidden = true;
    $("done").hidden = false;
    $("done").innerHTML = `
      <div class="big">🎉</div>
      <h2>Thank you, ${util.esc(p.name.split(" ")[0])}!</h2>
      <p>Your order number is</p>
      <div class="code">${util.esc(res.code)}</div>
      <p>Total <b>${util.taka(res.total)}</b> (including ${util.taka(res.delivery_fee)} delivery), paid in cash on delivery.</p>
      <p class="muted">We'll call you on <b>${util.esc(p.phone)}</b> to confirm. Keep your order number handy.</p>
      <div class="cta" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px">
        ${s.whatsapp ? `<a class="btn" href="https://wa.me/${util.esc(s.whatsapp)}?text=${waText}" target="_blank" rel="noopener">Message us on WhatsApp</a>` : ""}
        <a class="btn ghost" href="index.html">Back to desserts</a>
      </div>`;
    window.scrollTo({ top: 0 });
  }

  renderBox();
})();
