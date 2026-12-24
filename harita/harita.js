"use strict";
// Fotoğraf yerleri: dosyadan tarih ve konum okuma, yer adı bulma, dünya haritası.
// Hiçbir konum dışarıya sorulmaz: yer adları ve harita bu klasördeki dosyalardan gelir.
window.Harita = (() => {
  const get = (n, t) => fetch("harita/" + n).then(r => { if (!r.ok) throw new Error("harita"); return r[t]() });
  const once = f => { let p; return () => p ??= f().catch(e => { p = null; throw e }) };

  // ---- Dosyadan okuma. Dönüş: {date, lat, lon}, bulunmayan alan yoktur.
  const pad = n => String(n).padStart(2, "0");
  const geo = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (Math.abs(lat) > .01 || Math.abs(lon) > .01) ? { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 } : {};
  function tiff(v, t) { // t: TIFF başlığının yeri
    const le = v.getUint16(t) === 0x4949, u2 = i => v.getUint16(i, le), u4 = i => v.getUint32(i, le), out = {};
    const ifd = at => { const m = new Map; if (!at) return m; const n = u2(t + at); for (let i = 0; i < n && i < 200; i++) { const e = t + at + 2 + i * 12; m.set(u2(e), e) } return m };
    const text = e => { const n = u4(e + 4), a = n > 4 ? t + u4(e + 8) : e + 8; let s = ""; for (let i = 0; i < n && i < 40; i++) s += String.fromCharCode(v.getUint8(a + i)); return s };
    const deg = e => { const a = t + u4(e + 8); let r = 0; for (let i = 0; i < 3; i++) { const d = u4(a + i * 8 + 4); r += (d ? u4(a + i * 8) / d : i ? 0 : NaN) / 60 ** i } return r };
    const root = ifd(u4(t + 4)), ex = root.has(0x8769) ? ifd(u4(root.get(0x8769) + 8)) : new Map, gp = root.has(0x8825) ? ifd(u4(root.get(0x8825) + 8)) : new Map;
    const d = ex.get(0x9003) || ex.get(0x9004), m = d && /^(\d{4}):(\d\d):(\d\d)/.exec(text(d)); if (m) out.date = m.slice(1).join("-");
    try { if (gp.has(2) && gp.has(4)) Object.assign(out, geo(deg(gp.get(2)) * (/^S/i.test(gp.has(1) ? text(gp.get(1)) : "") ? -1 : 1), deg(gp.get(4)) * (/^W/i.test(gp.has(3) ? text(gp.get(3)) : "") ? -1 : 1))) } catch { }
    return out;
  }
  async function image(f) {
    const v = new DataView(await f.slice(0, 1 << 19).arrayBuffer());
    for (let i = 0; i < v.byteLength - 20; i++) { // JPEG ve HEIC "Exif\0\0", PNG "eXIf"
      const w = v.getUint32(i), t = w === 0x45786966 && v.getUint16(i + 4) === 0 ? i + 6 : w === 0x65584966 ? i + 4 : 0;
      if (t && [0x49492a00, 0x4d4d002a].includes(v.getUint32(t))) return tiff(v, t);
    } return {};
  }
  async function video(f) { // mp4 ve mov: moov kutusu başta veya sonda olabilir
    for (let p = 0, k = 0; p + 16 <= f.size && k < 200; k++) {
      const h = new DataView(await f.slice(p, p + 16).arrayBuffer()); let n = h.getUint32(0); if (n === 1) n = h.getUint32(8) * 2 ** 32 + h.getUint32(12); if (n === 0) n = f.size - p; if (n < 8) return {};
      if (h.getUint32(4) !== 0x6d6f6f76) { p += n; continue }
      const b = await f.slice(p, p + Math.min(n, 2e7)).arrayBuffer(), v = new DataView(b), s = new TextDecoder("latin1").decode(b), out = {}, i = s.indexOf("mvhd");
      if (i > 0) { const q = v.getUint8(i + 4) ? v.getUint32(i + 8) * 2 ** 32 + v.getUint32(i + 12) : v.getUint32(i + 8), d = new Date((q - 2082844800) * 1e3); if (d.getFullYear() > 1990) out.date = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) }
      const m = /([+-]\d{2}\.\d{2,8})([+-]\d{3}\.\d{2,8})(?:[+-][\d.]+)?(?:CRS[\w]*)?\//.exec(s); if (m) Object.assign(out, geo(+m[1], +m[2])); return out;
    } return {};
  }
  const read = async f => { try { return await (f.type.startsWith("video/") ? video(f) : image(f)) } catch { return {} } };

  // ---- Yer adları
  let names; const country = c => ({ US: "ABD" })[c] || (names ??= new Intl.DisplayNames(["tr"], { type: "region" })).of(c) || c;
  const fold = s => s.toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const label = p => p.cc === "TR" ? p.n === p.il ? p.n : p.n + ", " + p.il : p.n + ", " + country(p.cc);
  const places = once(async () => {
    const out = []; let il = [], cc = "";
    for (const l of (await get("yerler.txt", "text")).split("\n")) { if (l[0] === "#") il = l.slice(1).split(";"); else if (l[0] === ">") cc = l.slice(1); else if (l) { const a = l.split(";"); out.push({ n: a[0], lat: a[1] / 100, lon: a[2] / 100, r: +a[3], cc, il: il[a[4]] || "" }) } } return out;
  });
  const near = async (lat, lon) => { // büyük şehirler yurt dışında biraz öne alınır: Trastevere değil Roma
    const c = Math.cos(lat * Math.PI / 180); let b = null, bs = 1e9, bd = 0;
    for (const p of await places()) { const y = (p.lat - lat) * 111; if (y > 150 || y < -150) continue; const x = ((p.lon - lon + 540) % 360 - 180) * 111 * c, d = Math.hypot(x, y), s = d / (p.cc === "TR" ? 1 + p.r * .12 : 1.6 ** p.r); if (d < 150 && s < bs) { bs = s; b = p; bd = d } }
    return b && { ...b, label: label(b), km: bd };
  };
  const search = async q => {
    q = fold(q); if (q.length < 2) return []; const best = new Map;
    for (const p of await places()) { p.f ??= fold(p.n); if (!(p.f.startsWith(q) || q.startsWith(p.f + " ") && fold(label(p)).startsWith(q))) continue; const s = (p.f === q ? 20 : 0) + (p.cc === "TR" ? 4 : 0) + p.r, l = label(p), o = best.get(l); if (!o || o.s < s) best.set(l, { label: l, lat: p.lat, lon: p.lon, s }) }
    return [...best.values()].sort((a, b) => b.s - a.s).slice(0, 6);
  };

  // ---- Dünya haritası
  const world = once(async () => { const w = await get("dunya.json", "json"); w.c = w.c.map(([cc, d]) => { let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, x = 0, y = 0; for (const s of d.split("z")) { if (!s) continue; const n = s.match(/-?\d+/g).map(Number); x = n[0]; y = n[1]; for (let i = 2; ; i += 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (i >= n.length) break; x += n[i]; y += n[i + 1] } } return { cc, d, b: [x0, y0, x1, y1] } }); return w });
  const xy = (w, lat, lon) => { lat = Math.max(-58, Math.min(84, lat)); return [(lon + 180) / 360 * w.w, (2.3034 - 1.25 * Math.log(Math.tan(Math.PI / 4 + .4 * lat * Math.PI / 180))) * w.w / 2 / Math.PI] };
  // Aynı adlı veya birbirine çok yakın fotoğraflar tek yer sayılır
  const group = (w, photos) => { const m = new Map; for (const p of photos) { if (p.lat == null) continue; const k = p.place || p.lat.toFixed(1) + "," + p.lon.toFixed(1); m.has(k) ? m.get(k).l.push(p) : m.set(k, { k, name: p.place || "Adsız yer", l: [p] }) } for (const g of m.values()) { g.lat = g.l.reduce((s, p) => s + p.lat, 0) / g.l.length; g.lon = g.l.reduce((s, p) => s + p.lon, 0) / g.l.length;[g.x, g.y] = xy(w, g.lat, g.lon) } return [...m.values()] };
  // Noktaları saran çerçeve; tek yer varsa çevresi de görünsün
  const frame = (w, pts, r, min = 700) => { if (!pts.length) return [w.w / 2, w.h / 2, w.w]; const a = pts.map(p => p.x), b = pts.map(p => p.y), x0 = Math.min(...a), x1 = Math.max(...a), y0 = Math.min(...b), y1 = Math.max(...b); return [(x0 + x1) / 2, (y0 + y1) / 2, Math.min(w.w, Math.max(min, (x1 - x0) * 1.35, (y1 - y0) * 1.45 * r))] };

  // Kutunun içine çizer. at: {x,y,s} s = görünen genişlik (harita birimi)
  async function mount(el, photos, { open, img, at }) {
    const w = await world(), pts = group(w, photos), seen = new Set; for (const p of pts) seen.add((await near(p.lat, p.lon).catch(() => null))?.cc);
    if (!el.isConnected) return pts; const cv = el.querySelector("canvas"), box = el.querySelector(".pins"), paths = w.c.map(c => ({ ...c, p: new Path2D(c.d), on: !!c.cc && seen.has(c.cc) }));
    let W = 0, H = 0, key = "", raf = 0; const v = at || (() => { const [x, y, s] = frame(w, pts, el.clientWidth / el.clientHeight); return { x, y, s } })();
    const fix = () => { v.s = Math.min(w.w, Math.max(60, v.s)); const h = v.s * H / W; v.x = Math.max(v.s / 2, Math.min(w.w - v.s / 2, v.x)); v.y = h >= w.h ? w.h / 2 : Math.max(h / 2, Math.min(w.h - h / 2, v.y)) };
    const paint = () => {
      raf = 0; if (!W || !el.isConnected) return; fix(); const k = W / v.s, ox = W / 2 - v.x * k, oy = H / 2 - v.y * k, q = Math.min(2, devicePixelRatio || 1), c = cv.getContext("2d"), col = getComputedStyle(el), g = n => col.getPropertyValue(n).trim();
      if (cv.width !== Math.round(W * q)) { cv.width = Math.round(W * q); cv.height = Math.round(H * q) }
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.setTransform(k * q, 0, 0, k * q, ox * q, oy * q); c.lineWidth = .8 / k; c.lineJoin = "round"; c.strokeStyle = col.backgroundColor;
      const x0 = v.x - v.s / 2, x1 = v.x + v.s / 2, hh = H / k / 2; for (const p of paths) { if (p.b[0] > x1 || p.b[2] < x0 || p.b[1] > v.y + hh || p.b[3] < v.y - hh) continue; c.fillStyle = p.on ? col.outlineColor : col.color; c.fill(p.p); c.stroke(p.p) }
      const cl = []; for (const p of pts) { const X = p.x * k + ox, Y = p.y * k + oy, o = cl.find(a => Math.hypot(a.X - X, a.Y - Y) < 48); o ? o.g.push(p) : cl.push({ X, Y, g: [p] }) }
      const nk = cl.map(a => a.g.map(p => p.k).join("|")).join("#"); if (nk !== key) { key = nk; box.replaceChildren(...cl.map(a => { const b = document.createElement("button"), l = a.g.flatMap(p => p.l), i = document.createElement("img"); b.type = "button"; b.className = "pin"; b.setAttribute("aria-label", a.g.map(p => p.name).slice(0, 4).join(", ") + ", " + l.length + " anı"); i.alt = ""; i.draggable = false; b.append(i); if (l.length > 1) { const s = document.createElement("span"); s.textContent = l.length; b.append(s) } b.onclick = () => { const [x, y, s] = frame(w, a.g, W / H, 60); a.g.length > 1 && s < v.s * .8 && v.s > 60 ? (Object.assign(v, { x, y, s }), draw()) : open(l, a.g) }; img(i, l[0].id); return b })) }
      cl.forEach((a, i) => { box.children[i].style.translate = `${a.X - 26}px ${a.Y - 58}px`; box.children[i].style.visibility = a.X < -30 || a.X > W + 30 || a.Y < 0 || a.Y > H + 60 ? "hidden" : "" });
    };
    const draw = () => raf ||= requestAnimationFrame(paint), zoom = (f, px = W / 2, py = H / 2) => { const k = v.s / W, s = Math.min(w.w, Math.max(60, v.s * f)); v.x += (px - W / 2) * (k - s / W); v.y += (py - H / 2) * (k - s / W); v.s = s; draw() };
    const ptr = new Map; let moved = false;
    el.addEventListener("pointerdown", e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = false });
    el.addEventListener("pointermove", e => {
      const o = ptr.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; if (!moved && Math.hypot(dx, dy) < 6) return; if (!moved) { moved = true; try { el.setPointerCapture(e.pointerId) } catch { } }
      const k = v.s / W; if (ptr.size === 1) { v.x -= dx * k; v.y -= dy * k } else { const [a, b] = [...ptr.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); o[0] = e.clientX; o[1] = e.clientY; const d1 = Math.hypot(a[0] - b[0], a[1] - b[1]), r = el.getBoundingClientRect(); v.x -= dx / 2 * k; v.y -= dy / 2 * k; if (d1 > 10) zoom(d0 / d1, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top) }
      o[0] = e.clientX; o[1] = e.clientY; draw()
    });
    for (const n of ["pointerup", "pointercancel"]) el.addEventListener(n, e => ptr.delete(e.pointerId));
    el.addEventListener("pointerleave", e => { if (!moved) ptr.delete(e.pointerId) });
    el.addEventListener("click", e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false } }, true);
    el.addEventListener("dblclick", e => { if (e.target.closest("button")) return; const r = el.getBoundingClientRect(); zoom(.5, e.clientX - r.left, e.clientY - r.top) });
    el.addEventListener("wheel", e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = el.getBoundingClientRect(); zoom(Math.exp(e.deltaY * .01), e.clientX - r.left, e.clientY - r.top) }, { passive: false });
    el.parentElement.querySelectorAll("[data-z]").forEach(b => b.onclick = () => { if (b.dataset.z !== "0") return zoom(+b.dataset.z); const [x, y, s] = frame(w, pts, W / H); Object.assign(v, { x, y, s }); draw() });
    new ResizeObserver(() => { const a = el.clientWidth, b = el.clientHeight; if (a && (a !== W || b !== H)) { W = a; H = b; draw() } }).observe(el);
    matchMedia("(prefers-color-scheme:dark)").addEventListener("change", draw); el.view = v; return pts;
  }
  return { read, near, search, fold, country, world, group, frame, mount };
})();
