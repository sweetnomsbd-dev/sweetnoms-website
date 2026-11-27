// 3D cake and cupcake that spin in the landing circle. Built from simple shapes with three.js.
// If WebGL isn't available the emoji cake stays as a fallback.
(function () {
  const box = document.querySelector(".hero-art");
  if (!box || !window.THREE) return;
  const T = window.THREE;
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return; }
  if (!renderer.getContext()) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.className = "hero-3d";
  canvas.setAttribute("aria-hidden", "true");
  box.appendChild(canvas);
  box.classList.add("has-3d");

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 4.6, 12.8);
  camera.lookAt(0, 0.85, 0);

  // soft, warm lighting
  scene.add(new T.HemisphereLight(0xfff4ee, 0xf3b6c4, 0.85));
  const key = new T.DirectionalLight(0xffffff, 0.9);
  key.position.set(4, 7, 5); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  scene.add(key);
  const rim = new T.DirectionalLight(0xffd1dc, 0.45); rim.position.set(-5, 3, -4); scene.add(rim);

  const mat = (color, rough = 0.6, extra = {}) => new T.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
  const mesh = (geo, m, shadows = true) => { const o = new T.Mesh(geo, m); o.castShadow = shadows; o.receiveShadow = true; return o; };

  const turntable = new T.Group();
  scene.add(turntable);

  // plate
  const plate = mesh(new T.CylinderGeometry(3.3, 3.1, 0.14, 64), mat(0xffffff, 0.35), false);
  plate.position.y = -0.07; turntable.add(plate);
  const plateRim = mesh(new T.TorusGeometry(3.25, 0.06, 12, 80), mat(0xf4c7d2, 0.4), false);
  plateRim.rotation.x = Math.PI / 2; plateRim.position.y = 0.01; turntable.add(plateRim);

  // ---------- layer cake
  const cake = new T.Group();
  cake.position.set(-1.0, 0, -0.35);
  turntable.add(cake);
  const sponge = mat(0xf6d7a8, 0.8), cream = mat(0xfff7f0, 0.45), pink = mat(0xf7a9bd, 0.5), choc = mat(0x6b3a22, 0.55);
  const L1 = mesh(new T.CylinderGeometry(1.45, 1.45, 0.7, 64), pink); L1.position.y = 0.35; cake.add(L1);
  const F1 = mesh(new T.CylinderGeometry(1.47, 1.47, 0.12, 64), cream); F1.position.y = 0.76; cake.add(F1);
  const L2 = mesh(new T.CylinderGeometry(1.45, 1.45, 0.62, 64), sponge); L2.position.y = 1.13; cake.add(L2);
  const top = mesh(new T.CylinderGeometry(1.5, 1.5, 0.16, 64), choc); top.position.y = 1.5; cake.add(top);
  // chocolate drips around the edge
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, len = 0.18 + ((i * 7) % 5) * 0.07;
    const drip = mesh(new T.CylinderGeometry(0.09, 0.09, len, 10), choc);
    drip.position.set(Math.cos(a) * 1.48, 1.44 - len / 2, Math.sin(a) * 1.48);
    cake.add(drip);
    const tip = mesh(new T.SphereGeometry(0.1, 10, 10), choc);
    tip.position.set(Math.cos(a) * 1.48, 1.44 - len, Math.sin(a) * 1.48); cake.add(tip);
  }
  // cream dollops and strawberries on top
  const berryMat = mat(0xe8344f, 0.35), leafMat = mat(0x5fae4e, 0.6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const d = mesh(new T.SphereGeometry(0.2, 16, 16), cream); d.scale.y = 0.8;
    d.position.set(Math.cos(a) * 1.15, 1.66, Math.sin(a) * 1.15); cake.add(d);
    if (i % 2 === 0) {
      const b = mesh(new T.SphereGeometry(0.17, 16, 16), berryMat); b.scale.y = 1.25;
      b.position.set(Math.cos(a) * 1.15, 1.9, Math.sin(a) * 1.15); cake.add(b);
      const leaf = mesh(new T.ConeGeometry(0.12, 0.08, 6), leafMat);
      leaf.position.set(Math.cos(a) * 1.15, 2.1, Math.sin(a) * 1.15); leaf.rotation.x = Math.PI; cake.add(leaf);
    }
  }
  // candles with glowing flames
  const flames = [];
  [[-0.35, 0.1, 0xf7a9bd], [0, -0.3, 0x9fd3f0], [0.38, 0.15, 0xffd36e]].forEach(([x, z, c]) => {
    const candle = mesh(new T.CylinderGeometry(0.07, 0.07, 0.7, 16), mat(c, 0.5)); candle.position.set(x, 1.93, z); cake.add(candle);
    const flame = new T.Mesh(new T.SphereGeometry(0.09, 12, 12), new T.MeshBasicMaterial({ color: 0xffb230 }));
    flame.scale.set(1, 1.8, 1); flame.position.set(x, 2.4, z); cake.add(flame); flames.push(flame);
  });

  // ---------- cupcake
  const cup = new T.Group();
  cup.position.set(1.75, 0, 0.9);
  turntable.add(cup);
  // pleated liner: a tapered cylinder with ridges pushed outwards
  const linerGeo = new T.CylinderGeometry(0.72, 0.52, 0.85, 48, 1, true);
  const pos = linerGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), a = Math.atan2(z, x), k = 1 + 0.05 * Math.cos(a * 24);
    pos.setX(i, x * k); pos.setZ(i, z * k);
  }
  linerGeo.computeVertexNormals();
  const liner = mesh(linerGeo, mat(0x8fd3e8, 0.55, { side: T.DoubleSide })); liner.position.y = 0.43; cup.add(liner);
  const base = mesh(new T.CircleGeometry(0.52, 32), mat(0x8fd3e8, 0.55)); base.rotation.x = -Math.PI / 2; base.position.y = 0.01; cup.add(base);
  const muffin = mesh(new T.SphereGeometry(0.74, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xd9a066, 0.85)); muffin.position.y = 0.84; cup.add(muffin);
  // swirled frosting: shrinking rings stacked up
  const frost = mat(0xffb3cf, 0.45);
  [[0.62, 0.2, 1.0], [0.5, 0.18, 1.25], [0.37, 0.16, 1.47], [0.22, 0.14, 1.64]].forEach(([r, t, y]) => {
    const ring = mesh(new T.TorusGeometry(r, t, 16, 40), frost); ring.rotation.x = Math.PI / 2; ring.position.y = y; cup.add(ring);
  });
  const peak = mesh(new T.ConeGeometry(0.16, 0.3, 24), frost); peak.position.y = 1.83; cup.add(peak);
  const cherry = mesh(new T.SphereGeometry(0.15, 20, 20), mat(0xd7263d, 0.25)); cherry.position.y = 2.02; cup.add(cherry);
  const stem = mesh(new T.CylinderGeometry(0.015, 0.015, 0.3, 6), mat(0x5c8a3a, 0.6)); stem.position.set(0.05, 2.25, 0); stem.rotation.z = -0.4; cup.add(stem);
  // sprinkles
  const sprinkleCols = [0xffffff, 0xffd36e, 0x9fd3f0, 0xb5e48c, 0xc77dff];
  for (let i = 0; i < 26; i++) {
    const s = mesh(new T.CylinderGeometry(0.018, 0.018, 0.09, 6), mat(sprinkleCols[i % 5], 0.4), false);
    const a = i * 2.4, ring = i % 3, r = [0.6, 0.47, 0.33][ring], y = [1.1, 1.36, 1.56][ring];
    s.position.set(Math.cos(a) * r, y, Math.sin(a) * r); s.rotation.set(a, a * 1.7, a * 0.6); cup.add(s);
  }

  // a little macaron for colour balance
  const mac = new T.Group(); mac.position.set(1.2, 0, -1.7); turntable.add(mac);
  const macMat = mat(0xc9b6ff, 0.6);
  const shellA = mesh(new T.CylinderGeometry(0.42, 0.4, 0.16, 32), macMat); shellA.position.y = 0.09; mac.add(shellA);
  const fill = mesh(new T.CylinderGeometry(0.36, 0.36, 0.1, 32), cream); fill.position.y = 0.22; mac.add(fill);
  const shellB = mesh(new T.CylinderGeometry(0.4, 0.42, 0.16, 32), macMat); shellB.position.y = 0.35; mac.add(shellB);

  // ---------- sizing, drag to spin, animation
  function resize() {
    const s = box.clientWidth;
    renderer.setSize(s, s, false);
    camera.aspect = 1; camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);

  let angle = 0.6, velocity = 0, dragging = false, lastX = 0, visible = true, last = performance.now();
  canvas.addEventListener("pointerdown", e => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; angle += dx * 0.012; velocity = dx * 0.012; });
  const stop = () => { dragging = false; };
  canvas.addEventListener("pointerup", stop); canvas.addEventListener("pointercancel", stop);
  if ("IntersectionObserver" in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(box);

  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) { last = now; return; }
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (!dragging) { velocity *= 0.94; angle += velocity + (reduce ? 0 : dt * 0.45); }
    turntable.rotation.y = angle;
    const t = now / 1000;
    if (!reduce) {
      turntable.position.y = Math.sin(t * 1.3) * 0.06;
      cup.rotation.y = -t * 0.8;                       // cupcake twirls on its own too
      mac.rotation.y = t * 1.2;
      flames.forEach((f, i) => { const k = 1 + Math.sin(t * 14 + i * 2) * 0.12; f.scale.set(1 / k, 1.8 * k, 1 / k); });
    }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
})();
