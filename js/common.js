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

  function header(active) {
    const s = cfg.shop;
    return `
    ${store.mode === "demo" ? `<div class="demo-bar">Demo mode: orders are saved in this browser only. Add your Supabase keys in config.js to go live.</div>` : ""}
    <header class="site-header">
      <div class="wrap nav">
        <a class="brand" href="index.html" aria-label="${util.esc(s.name)} home">
          <span class="brand-mark">sn</span><span>${util.esc(s.name)}</span>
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
    const wa = s.whatsapp ? `<a href="https://wa.me/${util.esc(s.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>` : "";
    const ig = s.instagram ? `<a href="${util.esc(s.instagram)}" target="_blank" rel="noopener">Instagram</a>` : "";
    const fb = s.facebook ? `<a href="${util.esc(s.facebook)}" target="_blank" rel="noopener">Facebook</a>` : "";
    return `
    <footer class="site-footer">
      <div class="wrap foot">
        <div>
          <div class="brand"><span class="brand-mark">sn</span><span>${util.esc(s.name)}</span></div>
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

  window.SN.cart = cart;
  window.SN.ui = { mountChrome, dessertVisual };
})();
