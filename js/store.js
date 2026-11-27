// Data layer. Uses Supabase when config.js has keys, otherwise a demo store in localStorage.
(function () {
  const cfg = window.SWEETNOMS_CONFIG;
  const live = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  // defaults from config.js; replaced by the admin-set fees once loadShopSettings() runs
  const DELIVERY = { insideDhaka: Number(cfg.delivery.insideDhaka), outsideDhaka: Number(cfg.delivery.outsideDhaka) };

  // ---------- shared helpers
  const util = {
    esc(s) {
      return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    },
    taka(n) { return "৳" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 }); },
    normalizePhone(p) {
      let d = String(p || "").replace(/\D/g, "");
      if (d.startsWith("880")) d = d.slice(2);
      return d;
    },
    validPhone(p) { return /^01[3-9]\d{8}$/.test(util.normalizePhone(p)); },
    deliveryFee(district, fees = DELIVERY) { return String(district).toLowerCase() === "dhaka" ? Number(fees.insideDhaka) : Number(fees.outsideDhaka); },
    statusLabel(s) {
      return { pending: "New", confirmed: "Confirmed", preparing: "Preparing", out_for_delivery: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled" }[s] || s;
    },
    toast(msg, kind) {
      let t = document.querySelector(".toast");
      if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
      t.textContent = msg; t.dataset.kind = kind || "";
      t.classList.add("show");
      clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2600);
    }
  };

  // ---------- demo store
  const SEED = [
    ["Belgian Chocolate Cake", "Three layers of moist chocolate sponge with dark ganache.", "Cakes", 1450, "1 lb", "🎂", true],
    ["Red Velvet Cake", "Soft red velvet with cream cheese frosting.", "Cakes", 1550, "1 lb", "🍰", true],
    ["New York Cheesecake", "Baked cheesecake on a buttery biscuit base.", "Cheesecakes", 380, "slice", "🧀", false],
    ["Blueberry Cheesecake", "Creamy cheesecake topped with blueberry compote.", "Cheesecakes", 420, "slice", "🫐", true],
    ["Fudge Brownies", "Dense, gooey brownies with walnuts.", "Brownies", 650, "box of 6", "🍫", false],
    ["Assorted Cupcakes", "Vanilla, chocolate and strawberry cupcakes.", "Cupcakes", 720, "box of 6", "🧁", false],
    ["Mishti Doi Cheesecake", "Our twist on a classic: mishti doi baked into a silky cheesecake.", "Cheesecakes", 450, "slice", "🍮", true],
    ["Tiramisu Jar", "Coffee-soaked ladyfingers with mascarpone cream.", "Jars", 350, "jar", "☕", false]
  ].map((r, i) => ({
    id: "demo-" + (i + 1), name: r[0], description: r[1], category: r[2], price: r[3], unit: r[4],
    emoji: r[5], is_featured: r[6], is_available: true, image_url: "", sort_order: i + 1
  }));

  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const demoDesserts = () => ls.get("sn_demo_desserts", null) || (ls.set("sn_demo_desserts", SEED), SEED);
  const sortD = a => a.slice().sort((x, y) => (x.sort_order - y.sort_order) || x.name.localeCompare(y.name));

  const demo = {
    mode: "demo",
    async listDesserts({ all } = {}) { const d = sortD(demoDesserts()); return all ? d : d.filter(x => x.is_available); },
    async saveDessert(d) {
      const list = demoDesserts();
      if (d.id) { const i = list.findIndex(x => x.id === d.id); list[i] = { ...list[i], ...d }; }
      else list.push({ ...d, id: "demo-" + Date.now() });
      ls.set("sn_demo_desserts", list);
    },
    async deleteDessert(id) { ls.set("sn_demo_desserts", demoDesserts().filter(x => x.id !== id)); },
    async uploadImage(file) {
      return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    },
    async placeOrder(o) {
      const phone = util.normalizePhone(o.phone);
      if (!util.validPhone(phone)) throw new Error("Please enter a valid Bangladeshi mobile number (01XXXXXXXXX).");
      const byId = Object.fromEntries(demoDesserts().map(d => [d.id, d]));
      const items = o.items.map(i => {
        const d = byId[i.id]; if (!d || !d.is_available) throw new Error("One of the desserts in your box is no longer available. Please refresh.");
        return { id: d.id, name: d.name, unit: d.unit, price: d.price, qty: i.qty, line_total: d.price * i.qty };
      });
      const subtotal = items.reduce((s, i) => s + i.line_total, 0);
      const fee = util.deliveryFee(o.district, await demo.getShopSettings());
      const now = new Date();
      const code = "SN-" + now.toISOString().slice(2, 10).replace(/-/g, "") + "-" + Math.random().toString(16).slice(2, 6).toUpperCase();
      const orders = ls.get("sn_demo_orders", []);
      orders.unshift({
        id: "o" + Date.now(), code, customer_name: o.name, phone, address: o.address, area: o.area, district: o.district,
        note: o.note, delivery_date: o.delivery_date || null, items, subtotal, delivery_fee: fee, total: subtotal + fee,
        status: "pending", admin_note: "", created_at: now.toISOString()
      });
      ls.set("sn_demo_orders", orders);
      return { code, subtotal, delivery_fee: fee, total: subtotal + fee };
    },
    async listOrders() { return ls.get("sn_demo_orders", []); },
    async updateOrder(id, patch) {
      const orders = ls.get("sn_demo_orders", []);
      const i = orders.findIndex(o => o.id === id); orders[i] = { ...orders[i], ...patch }; ls.set("sn_demo_orders", orders);
    },
    async deleteOrder(id) { ls.set("sn_demo_orders", ls.get("sn_demo_orders", []).filter(o => o.id !== id)); },
    async session() { return sessionStorage.getItem("sn_demo_admin") ? { email: "demo@sweetnoms.bd" } : null; },
    async signIn() { sessionStorage.setItem("sn_demo_admin", "1"); return { email: "demo@sweetnoms.bd" }; },
    async signOut() { sessionStorage.removeItem("sn_demo_admin"); },
    async isAdmin() { return true; },
    async getShopSettings() { return ls.get("sn_demo_shop", { insideDhaka: cfg.delivery.insideDhaka, outsideDhaka: cfg.delivery.outsideDhaka }); },
    async saveShopSettings(v) { ls.set("sn_demo_shop", v); },
    async getAlerts() { return ls.get("sn_demo_alerts", {}); },
    async saveAlerts(s) { ls.set("sn_demo_alerts", s); },
    async testAlert() { throw new Error("Demo mode can't send alerts. Connect Supabase first."); },
    onNewOrder(cb) { const h = setInterval(cb, 20000); return () => clearInterval(h); }
  };

  // ---------- Supabase store
  function makeLive() {
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    const check = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    return {
      mode: "live",
      async listDesserts({ all } = {}) {
        let q = sb.from("desserts").select("*").order("sort_order").order("name");
        if (!all) q = q.eq("is_available", true);
        return check(await q);
      },
      async saveDessert(d) {
        const row = { ...d }; delete row.id; delete row.created_at;
        if (d.id) check(await sb.from("desserts").update(row).eq("id", d.id));
        else check(await sb.from("desserts").insert(row));
      },
      async deleteDessert(id) { check(await sb.from("desserts").delete().eq("id", id)); },
      async uploadImage(file) {
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        check(await sb.storage.from("dessert-images").upload(path, file, { cacheControl: "31536000", upsert: false }));
        return sb.storage.from("dessert-images").getPublicUrl(path).data.publicUrl;
      },
      async placeOrder(o) {
        const { data, error } = await sb.rpc("place_order", {
          p_name: o.name, p_phone: o.phone, p_address: o.address, p_area: o.area, p_district: o.district,
          p_note: o.note || "", p_delivery_date: o.delivery_date || null,
          p_items: o.items.map(i => ({ id: i.id, qty: i.qty }))
        });
        if (error) throw new Error(error.message);
        return data;
      },
      async listOrders() { return check(await sb.from("orders").select("*").order("created_at", { ascending: false }).limit(300)); },
      async updateOrder(id, patch) { check(await sb.from("orders").update(patch).eq("id", id)); },
      async deleteOrder(id) { check(await sb.from("orders").delete().eq("id", id)); },
      async session() { const { data } = await sb.auth.getSession(); return data.session ? data.session.user : null; },
      async signIn(email, password) { const r = check(await sb.auth.signInWithPassword({ email, password })); return r.user; },
      async signOut() { await sb.auth.signOut(); },
      async isAdmin() { const r = await sb.rpc("is_admin"); return !r.error && r.data === true; },
      async getShopSettings() {
        const r = check(await sb.from("shop_settings").select("*").eq("id", 1).maybeSingle());
        return r ? { insideDhaka: Number(r.delivery_inside_dhaka), outsideDhaka: Number(r.delivery_outside_dhaka) } : { ...cfg.delivery };
      },
      async saveShopSettings(v) {
        check(await sb.from("shop_settings").update({ delivery_inside_dhaka: v.insideDhaka, delivery_outside_dhaka: v.outsideDhaka }).eq("id", 1));
      },
      async getAlerts() { return check(await sb.rpc("get_notify_settings")) || {}; },
      async saveAlerts(s) { check(await sb.rpc("save_notify_settings", { p: s })); },
      async testAlert() { check(await sb.rpc("test_notify")); },
      onNewOrder(cb) {
        // Polling keeps it simple and inside the free tier. Phone alerts come from the database itself.
        const h = setInterval(cb, 20000); return () => clearInterval(h);
      }
    };
  }

  const store = live ? makeLive() : demo;
  // fetch the current delivery fees once per page
  store.loadShopSettings = async () => {
    try { Object.assign(DELIVERY, await store.getShopSettings()); } catch {}
    return { ...DELIVERY };
  };
  window.SN = { store, util, cfg };
})();
