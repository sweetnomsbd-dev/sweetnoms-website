// Cart (kept in the customer's browser) and the shared header/footer.
(function () {
  const { util, cfg, store } = window.SN;
  const KEY = "sn_cart";

  const cart = {
    read() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } },
    write(items) { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch {} cart.render(); },
    add(d, qty = 1) {
      const items = cart.read();
      const it = items.find(i => i.id === d.id);
      if (it) it.qty = Math.min(50, it.qty + qty);
      else items.push({ id: d.id, name: d.name, price: Number(d.price), unit: d.unit, emoji: d.emoji, image_url: d.image_url, qty });
      cart.write(items);
    },
    setQty(id, qty) {
      let items = cart.read();
      if (qty <= 0) items = items.filter(i => i.id !== id);
      else items.forEach(i => { if (i.id === id) i.qty = Math.min(50, qty); });
      cart.write(items);
    },
    clear() { cart.write([]); },
    count() { return cart.read().reduce((s, i) => s + i.qty, 0); },
    subtotal() { return cart.read().reduce((s, i) => s + i.qty * i.price, 0); },
    render() {
      const n = cart.count();
      document.querySelectorAll("[data-cart-count]").forEach(el => { el.textContent = n; el.hidden = n === 0; });
      const fab = document.querySelector(".cart-fab");
      if (fab) { fab.hidden = n === 0; const t = fab.querySelector("[data-cart-total]"); if (t) t.textContent = util.taka(cart.subtotal()); }
    }
  };

  // "SweetNoms.bd" -> SweetNoms with a pink ".bd"
  function brandName(n) {
    const i = String(n).lastIndexOf(".");
    return i > 0 ? `${util.esc(n.slice(0, i))}<span class="tld">${util.esc(n.slice(i))}</span>` : util.esc(n);
  }

  function header(active) {
    const s = cfg.shop;
    return `
    ${store.mode === "demo" ? `<div class="demo-bar">Demo mode: orders are saved in this browser only. Add your Supabase keys in config.js to go live.</div>` : ""}
    <header class="site-header">
      <div class="wrap nav">
        <a class="brand" href="index.html" aria-label="${util.esc(s.name)} home">
          <img class="brand-mark" src="assets/logo.png" alt=""><span class="brand-name">${brandName(s.name)}</span>
        </a>
        <nav>
          <a href="index.html#menu" class="${active === "menu" ? "on" : ""}">Desserts</a>
          <a href="index.html#instagram">Instagram</a>
          <a href="order.html" class="nav-cart ${active === "order" ? "on" : ""}">Your box <span class="badge" data-cart-count hidden>0</span></a>
        </nav>
      </div>
    </header>`;
  }

  function footer() {
    const s = cfg.shop;
    const ICON = {
      ig: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none"/></svg>`,
      wa: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2.1.7 2.8.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>`,
      fb: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.5 1.6-1.5h1.7V4.4c-.3 0-1.3-.1-2.5-.1-2.4 0-4.1 1.5-4.1 4.2v2.3H7.5V14h2.7v8h3.3z"/></svg>`
    };
    const link = (href, icon, label) => `<a class="social" href="${util.esc(href)}" target="_blank" rel="noopener">${icon}<span>${label}</span></a>`;
    const ig = s.instagram ? link(s.instagram, ICON.ig, "Instagram") : "";
    const fb = s.facebook ? link(s.facebook, ICON.fb, "Facebook") : "";
    const wa = s.whatsapp ? link(`https://wa.me/${s.whatsapp}`, ICON.wa, "WhatsApp") : "";
    return `
    <footer class="site-footer">
      <div class="wrap foot">
        <div>
          <div class="brand"><img class="brand-mark" src="assets/logo.png" alt=""><span class="brand-name">${brandName(s.name)}</span></div>
          <p class="muted">${util.esc(s.tagline)}</p>
        </div>
        <div>
          <h4>Contact</h4>
          <p><a href="tel:${util.esc(s.phone)}">${util.esc(s.phone)}</a><br>${util.esc(s.address)}</p>
        </div>
        <div>
          <h4>Follow</h4>
          <p class="links">${ig} ${fb} ${wa}</p>
        </div>
      </div>
      <div class="wrap fine muted">Cash on delivery · Prices in BDT · © ${new Date().getFullYear()} ${util.esc(s.name)}</div>
    </footer>`;
  }

  function mountChrome(active) {
    const h = document.getElementById("site-header"); if (h) h.innerHTML = header(active);
    const f = document.getElementById("site-footer"); if (f) f.innerHTML = footer();
    cart.render();
    window.addEventListener("storage", e => { if (e.key === KEY) cart.render(); });
  }

  function dessertVisual(d, cls = "") {
    return d.image_url
      ? `<img class="dv ${cls}" src="${util.esc(d.image_url)}" alt="${util.esc(d.name)}" loading="lazy">`
      : `<div class="dv dv-emoji ${cls}" aria-hidden="true">${util.esc(d.emoji || "🍰")}</div>`;
  }

  // ---- "Add to box" celebration: button pop, sprinkles, dessert flies into the box
  const reduceMotion = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SPRINKLES = ["#d9466a", "#f7b733", "#8fb56b", "#5bc0eb", "#f28fb1", "#7b4b94"];

  function celebrateAdd(btn, d) {
    if (!btn || !btn.animate) return;
    // 1. the button squishes and says "Added"
    btn.animate([{ transform: "scale(1)" }, { transform: "scale(.85)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }],
      { duration: 420, easing: "cubic-bezier(.3,1.6,.5,1)" });
    if (!btn.dataset.label) btn.dataset.label = btn.textContent;
    btn.textContent = "Added ✓"; btn.classList.add("added");
    clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = btn.dataset.label; btn.classList.remove("added"); }, 1300);
    if (reduceMotion()) return;

    const b = btn.getBoundingClientRect();
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;

    // 2. sprinkles burst from the button
    for (let i = 0; i < 14; i++) {
      const s = document.createElement("span");
      s.className = "sprinkle";
      s.style.background = SPRINKLES[i % SPRINKLES.length];
      s.style.left = bx + "px"; s.style.top = by + "px";
      document.body.appendChild(s);
      const a = (Math.PI * 2 * i) / 14 + Math.random() * .4, dist = 40 + Math.random() * 40, rot = Math.random() * 360;
      s.animate([
        { transform: `translate(-50%,-50%) rotate(${rot}deg)`, opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(a) * dist}px), calc(-50% + ${Math.sin(a) * dist + 30}px)) rotate(${rot + 220}deg)`, opacity: 0 }
      ], { duration: 650 + Math.random() * 250, easing: "cubic-bezier(.2,.7,.4,1)" }).onfinish = () => s.remove();
    }

    // 3. the dessert flies in an arc to the box (floating button on phones, header link on PC)
    const card = btn.closest(".card");
    const src = (card && card.querySelector(".dv")) || btn;
    const r = src.getBoundingClientRect();
    // aim for "Your box" in the header (always on screen); the floating button is a fallback
    const nav = document.querySelector(".nav-cart"), fab = document.querySelector(".cart-fab");
    const onScreen = el => { if (!el || !el.getClientRects().length) return false; const q = el.getBoundingClientRect(); return q.bottom > 0 && q.top < innerHeight; };
    const target = onScreen(nav) ? nav : (fab && !fab.hidden && onScreen(fab) ? fab : null);
    if (!target) return;
    const t = target.getBoundingClientRect();
    const fly = document.createElement("div");
    fly.className = "fly-dessert";
    fly.innerHTML = d.image_url ? `<img src="${util.esc(d.image_url)}" alt="">` : util.esc(d.emoji || "🍰");
    const size = 64;
    const sx = r.left + r.width / 2 - size / 2, sy = Math.max(0, r.top + r.height / 2 - size / 2);
    const ex = t.left + t.width / 2 - size / 2, ey = t.top + t.height / 2 - size / 2;
    fly.style.left = sx + "px"; fly.style.top = sy + "px";
    document.body.appendChild(fly);
    const cx = (sx + ex) / 2, cy = Math.max(10, Math.min(sy, ey) - 80);   // arc control point, kept on screen
    const frames = [];
    for (let i = 0; i <= 12; i++) {
      const k = i / 12, x = (1 - k) ** 2 * sx + 2 * (1 - k) * k * cx + k * k * ex, y = (1 - k) ** 2 * sy + 2 * (1 - k) * k * cy + k * k * ey;
      const sc = k < .2 ? 1 + k * 1.5 : 1.3 - (k - .2) * 1.2;
      frames.push({ transform: `translate(${x - sx}px, ${y - sy}px) scale(${sc}) rotate(${k * 360}deg)`, opacity: k > .92 ? .2 : 1 });
    }
    fly.animate(frames, { duration: 850, easing: "cubic-bezier(.45,.05,.55,.95)" }).onfinish = () => {
      fly.remove();
      // 4. the box wiggles and the counter pops
      target.animate([{ transform: "scale(1) rotate(0)" }, { transform: "scale(1.18) rotate(-6deg)" }, { transform: "scale(.95) rotate(5deg)" }, { transform: "scale(1.05) rotate(-2deg)" }, { transform: "scale(1) rotate(0)" }],
        { duration: 550, easing: "ease-out" });
      document.querySelectorAll("[data-cart-count]").forEach(el => el.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.6)" }, { transform: "scale(1)" }], { duration: 400, easing: "cubic-bezier(.3,1.6,.5,1)" }));
    };
  }

  window.SN.cart = cart;
  window.SN.ui = { mountChrome, dessertVisual, celebrateAdd };
})();
