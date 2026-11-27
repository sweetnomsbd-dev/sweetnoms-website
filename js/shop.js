// Showcase page: menu, categories, add to box, Instagram feed.
(function () {
  const { store, util, cart, ui, cfg } = window.SN;
  ui.mountChrome("menu");
  document.getElementById("tagline").textContent = cfg.shop.tagline + ". Choose your treats, tell us where to bring them, and pay cash when they arrive.";

  let desserts = [];
  let cat = "All";

  function card(d) {
    return `
      <article class="card">
        <div class="card-media">${ui.dessertVisual(d)}${d.is_featured ? `<span class="tag">Favourite</span>` : ""}</div>
        <div class="card-body">
          <h3>${util.esc(d.name)}</h3>
          <p>${util.esc(d.description)}</p>
          <div class="card-foot">
            <div class="price">${util.taka(d.price)} <small>/ ${util.esc(d.unit)}</small></div>
            <button class="btn small" data-add="${util.esc(d.id)}">Add to box</button>
          </div>
        </div>
      </article>`;
  }

  function render() {
    const cats = ["All", ...new Set(desserts.map(d => d.category))];
    document.getElementById("cats").innerHTML = cats.map(c =>
      `<button class="chip ${c === cat ? "on" : ""}" data-cat="${util.esc(c)}">${util.esc(c)}</button>`).join("");
    const shown = cat === "All" ? desserts : desserts.filter(d => d.category === cat);
    document.getElementById("all").innerHTML = shown.length ? shown.map(card).join("") : `<div class="empty">No desserts here yet. Check back soon!</div>`;
    const feat = desserts.filter(d => d.is_featured);
    document.getElementById("featured-wrap").hidden = feat.length === 0;
    document.getElementById("featured").innerHTML = feat.map(card).join("");
    carousel.update();
  }

  document.addEventListener("click", e => {
    const c = e.target.closest("[data-cat]");
    if (c) { cat = c.dataset.cat; render(); return; }
    const a = e.target.closest("[data-add]");
    if (a) {
      const d = desserts.find(x => String(x.id) === a.dataset.add);
      if (d) { cart.add(d); util.toast(`${d.name} added to your box`); }
    }
  });

  // ---- favourites carousel: slides by itself, pauses while the customer is using it
  const carousel = (() => {
    const track = document.getElementById("featured");
    const nav = document.getElementById("car-nav");
    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timer = null, paused = false;
    const step = () => { const c = track.querySelector(".card"); return c ? c.getBoundingClientRect().width + 20 : track.clientWidth; };
    const overflowing = () => track.scrollWidth > track.clientWidth + 4;
    const atEnd = () => track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    function go(dir) {
      if (dir > 0 && atEnd()) track.scrollTo({ left: 0 });
      else if (dir < 0 && track.scrollLeft <= 4) track.scrollTo({ left: track.scrollWidth });
      else track.scrollBy({ left: dir * step() });
    }
    function restart() {
      clearInterval(timer); timer = null;
      if (!reduce && overflowing()) timer = setInterval(() => { if (!paused && !document.hidden) go(1); }, 3500);
    }
    function update() { nav.hidden = !overflowing(); restart(); }
    document.getElementById("car-prev").addEventListener("click", () => { go(-1); restart(); });
    document.getElementById("car-next").addEventListener("click", () => { go(1); restart(); });
    ["mouseenter", "focusin", "touchstart"].forEach(ev => track.addEventListener(ev, () => { paused = true; }, { passive: true }));
    ["mouseleave", "focusout"].forEach(ev => track.addEventListener(ev, () => { paused = false; }));
    track.addEventListener("touchend", () => setTimeout(() => { paused = false; }, 4000), { passive: true });
    track.addEventListener("keydown", e => { if (e.key === "ArrowRight") { e.preventDefault(); go(1); } if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); } });
    window.addEventListener("resize", update);
    return { update };
  })();

  store.listDesserts().then(list => { desserts = list; render(); })
    .catch(err => { document.getElementById("all").innerHTML = `<div class="empty">Could not load desserts. ${util.esc(err.message)}</div>`; });

  // ---- Instagram
  const igUrl = cfg.shop.instagram;
  const handle = (igUrl.match(/instagram\.com\/([^/?#]+)/) || [])[1];
  document.getElementById("ig-link").href = igUrl;
  if (handle) document.getElementById("ig-name").textContent = "@" + handle;
  const feed = document.getElementById("ig-feed");
  const f = cfg.instagramFeed || {};
  const id = String(f.id || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (f.provider === "behold" && id) {
    const s = document.createElement("script"); s.type = "module"; s.src = "https://w.behold.so/widget.js";
    document.head.appendChild(s);
    const w = document.createElement("behold-widget"); w.setAttribute("feed-id", id); feed.appendChild(w);
  } else if (f.provider === "lightwidget" && id) {
    const s = document.createElement("script"); s.src = "https://cdn.lightwidget.com/widgets/lightwidget.js";
    document.head.appendChild(s);
    feed.innerHTML = `<iframe src="https://cdn.lightwidget.com/widgets/${id}.html" scrolling="no" allowtransparency="true" class="lightwidget-widget" title="Instagram feed"></iframe>`;
  } else {
    feed.innerHTML = `<p class="muted" style="margin:0">See our latest bakes on Instagram.</p>`;
  }
})();
