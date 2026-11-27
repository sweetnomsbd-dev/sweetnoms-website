// Showcase page: menu, categories, add to box, Instagram feed.
(function () {
  const { store, util, cart, ui, cfg } = window.SN;
  ui.mountChrome("menu");
  document.getElementById("tagline").textContent = cfg.shop.tagline + ". Choose your treats, tell us where to bring them, and pay cash when they arrive.";

  let desserts = [];
  let cat = "All";

  function card(d) {
    return `
      <article class="card" data-id="${util.esc(d.id)}">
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

  const reduceMotion = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EASE = "cubic-bezier(.2,.8,.2,1)";

  // first load: build chips, grid and favourites
  function render() {
    const cats = ["All", ...new Set(desserts.map(d => d.category))];
    document.getElementById("cats").innerHTML = `<span class="chip-pill" aria-hidden="true"></span>` + cats.map(c =>
      `<button class="chip ${c === cat ? "on" : ""}" data-cat="${util.esc(c)}" aria-pressed="${c === cat}">${util.esc(c)}</button>`).join("");
    movePill(false);
    renderGrid(false);
    const feat = desserts.filter(d => d.is_featured);
    document.getElementById("featured-wrap").hidden = feat.length === 0;
    document.getElementById("featured").innerHTML = feat.map(card).join("");
    carousel.update();
  }

  // the dark highlight slides from the old chip to the new one
  function movePill(animate) {
    const wrap = document.getElementById("cats"), pill = wrap.querySelector(".chip-pill"), on = wrap.querySelector(".chip.on");
    if (!pill || !on) return;
    pill.style.transition = animate && !reduceMotion() ? "" : "none";
    pill.style.width = on.offsetWidth + "px"; pill.style.height = on.offsetHeight + "px";
    pill.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
    if (!animate) { void pill.offsetWidth; pill.style.transition = ""; }
  }
  window.addEventListener("resize", () => movePill(false));

  // cards that leave fade out, cards that stay glide to their new spot, new cards pop in one by one
  let gridRun = 0;
  function renderGrid(animate) {
    const grid = document.getElementById("all");
    const shown = cat === "All" ? desserts : desserts.filter(d => d.category === cat);
    const html = shown.length ? shown.map(card).join("") : `<div class="empty">No desserts here yet. Check back soon!</div>`;
    if (!animate || reduceMotion() || !grid.animate) { grid.innerHTML = html; return; }

    const run = ++gridRun;
    const before = new Map();
    grid.querySelectorAll(".card[data-id]").forEach(c => before.set(c.dataset.id, c.getBoundingClientRect()));
    const keep = new Set(shown.map(d => String(d.id)));
    const leaving = [...grid.querySelectorAll(".card[data-id]")].filter(c => !keep.has(c.dataset.id));
    grid.style.minHeight = grid.offsetHeight + "px";   // no page jump while swapping

    Promise.all(leaving.map(c => c.animate(
      [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.9) translateY(8px)" }],
      { duration: 180, easing: "ease-in", fill: "forwards" }).finished.catch(() => {})))
    .then(() => {
      if (run !== gridRun) return;   // a newer filter click took over
      grid.innerHTML = html;
      let n = 0;
      grid.querySelectorAll(".card[data-id]").forEach(c => {
        const was = before.get(c.dataset.id), now = c.getBoundingClientRect();
        if (was && keep.has(c.dataset.id) && !leaving.some(l => l.dataset.id === c.dataset.id)) {
          c.animate([{ transform: `translate(${was.left - now.left}px, ${was.top - now.top}px)` }, { transform: "none" }],
            { duration: 420, easing: EASE });
        } else {
          c.animate([{ opacity: 0, transform: "translateY(24px) scale(.94)" }, { opacity: 1, transform: "none" }],
            { duration: 420, delay: Math.min(n++, 8) * 55, easing: EASE, fill: "backwards" });
        }
      });
      // smoothly grow or shrink the section to the new content height
      const from = grid.style.minHeight;
      grid.style.minHeight = "";
      const to = grid.offsetHeight + "px";
      grid.animate([{ height: from }, { height: to }], { duration: 320, easing: EASE });
    });
  }

  function chooseCategory(c) {
    if (c === cat) return;
    cat = c;
    document.querySelectorAll("#cats .chip").forEach(b => { const on = b.dataset.cat === cat; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    movePill(true);
    renderGrid(true);
  }

  document.addEventListener("click", e => {
    const c = e.target.closest("[data-cat]");
    if (c) { chooseCategory(c.dataset.cat); return; }
    const a = e.target.closest("[data-add]");
    if (a) {
      const d = desserts.find(x => String(x.id) === a.dataset.add);
      if (d) { cart.add(d); ui.celebrateAdd(a, d); }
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
