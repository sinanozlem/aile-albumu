"use strict";
// Baskı kitabı: 210 x 210 mm. bleed=3 ise matbaa dosyası (taşma payı), 0 ise tam ölçü.
// Yazı ve zeminler CMYK, fotoğraflar sRGB JPEG'dir. Hiçbir fotoğraf kırpılmaz (kapaktaki daire hariç).
window.Kitap = (() => {
  const LC = document.documentElement.lang, ROOT = LC === "tr" ? "" : "../";
  const MM = 72 / 25.4, W = 210, L = PDFLib;
  const C = {
    sari: { bg: [0, .18, .75, 0], act: [.85, .95, 0, .1], ink: [.85, .85, .2, .45] },
    mavi: { bg: [.32, .06, 0, 0], act: [.9, .62, .12, .05], ink: [.95, .7, .3, .45] },
    pembe: { bg: [0, .28, .08, 0], act: [.2, .92, .35, .1], ink: [.4, .95, .45, .5] },
    yesil: { bg: [.28, 0, .38, 0], act: [.82, .35, .75, .22], ink: [.85, .45, .75, .5] }
  };
  const RED = [0, .8, .8, 0], STAR = "M0-32 9-12 31-9 15 6 19 28 0 17-19 28-15 6-31-9-9-12z", HEART = "M0 26C-44-4-24-34 0-16 24-34 44-4 0 26z";
  const TOY = {
    sari: [["M10-28a30 30 0 1 0 14 46A25 25 0 0 1 10-28z", "act"], [STAR, "red"]],
    mavi: [["M-26 14a14 14 0 0 1 2-27 20 20 0 0 1 37-5 16 16 0 0 1 14 32z", "white"], ["M3-28 26 4H3zM-3-20-20 4h17zM-30 9h60l-10 18h-40z", "red"]],
    pembe: [["M0-30a13 13 0 0 1 13 14 13 13 0 0 1 8 23 13 13 0 0 1-21 12 13 13 0 0 1-21-12 13 13 0 0 1 8-23A13 13 0 0 1 0-30z", "act"], [HEART, "red"]],
    yesil: [["M0-30C34-14 26 22 0 30-26 22-34-14 0-30z", "act"], ["M0-14C24-28 34 0 22 18 12 32 6 26 0 26s-12 6-22-8C-34 0-24-28 0-14z", "red"]]
  };
  let fonts;
  const file = async n => { const r = await fetch(ROOT + "kitap/" + n); if (!r.ok) throw new Error("yazı tipi"); return r.arrayBuffer() };

  async function build(o) {
    fonts ??= await Promise.all(["lora.ttf", "lora-i.ttf", "baloo.ttf"].map(file)).catch(e => { fonts = null; throw e });
    const { S, opt, T } = o, B = o.bleed, th = C[S.theme] || C.sari, cm = a => L.cmyk(...a), K = L.cmyk(0, 0, 0, 1), GR = L.cmyk(0, 0, 0, .6), WH = L.cmyk(0, 0, 0, 0);
    let low = 0;
    const mk = async () => {
      const d = await L.PDFDocument.create(); d.registerFontkit(fontkit);
      const f = {}; for (const [i, k] of ["r", "i", "b"].entries()) { f[k] = await d.embedFont(fonts[i], { subset: false }); f[k].cs = new Set(f[k].getCharacterSet()) }
      d.setTitle(opt.title); d.setCreator("pranatalents.com"); d.setLanguage(LC); return { d, f }
    };
    const safe = (f, s) => [...String(s ?? "").normalize("NFC").replace(/\t/g, " ")].filter(c => f.cs.has(c.codePointAt(0))).join("");
    const wid = (f, s, z) => { const m = f.wc ??= new Map; let w = m.get(s); if (w === undefined) m.set(s, w = f.widthOfTextAtSize(s, 100)); return w * z / 100 / MM };
    const wrap = (f, s, z, w) => {
      const out = []; for (const par of String(s ?? "").replace(/\r/g, "").split("\n")) {
        let line = ""; for (let t of safe(f, par).split(/ +/)) {
          while (wid(f, t, z) > w) { let n = t.length; while (n > 1 && wid(f, t.slice(0, n), z) > w) n--; if (line) { out.push(line); line = "" } out.push(t.slice(0, n)); t = t.slice(n) }
          const x = line ? line + " " + t : t; if (wid(f, x, z) > w) { out.push(line); line = t } else line = x
        } out.push(line)
      } while (out.length > 1 && !out.at(-1)) out.pop(); return out
    };
    // Sayfa sarmalayıcı: mm, sol üst köşe kesim çizgisinde
    const page = (c, w = W) => {
      const p = c.d.addPage([(w + 2 * B) * MM, (W + 2 * B) * MM]); if (B) { p.setTrimBox(B * MM, B * MM, w * MM, W * MM); p.setBleedBox(0, 0, (w + 2 * B) * MM, (W + 2 * B) * MM) }
      const X = x => (x + B) * MM, Y = y => (W + B - y) * MM;
      const g = {
        p, X, Y,
        rect: (x, y, w2, h, col) => p.drawRectangle({ x: X(x), y: Y(y + h), width: w2 * MM, height: h * MM, color: col }),
        fill: col => g.rect(-B, -B, w + 2 * B, W + 2 * B, col),
        text: (s, x, y, z, f, col = K, al = "l", mw = 0) => { s = safe(f, s); if (!s) return; const q = wid(f, s, z); p.drawText(s, { x: X(al === "c" ? x + (mw - q) / 2 : al === "r" ? x - q : x), y: Y(y), size: z, font: f, color: col }) },
        lines: (a, x, y, z, lh, f, col, al, mw) => { a.forEach((s, i) => g.text(s, x, y + i * lh, z, f, col, al, mw)); return y + a.length * lh },
        line: (x1, y1, x2, y2, t, col) => p.drawLine({ start: { x: X(x1), y: Y(y1) }, end: { x: X(x2), y: Y(y2) }, thickness: t, color: col }),
        svg: (d2, x, y, s, col) => p.drawSvgPath(d2, { x: X(x), y: Y(y), scale: s * MM, color: col }),
        img: (im, x, y, w2, h) => p.drawImage(im, { x: X(x), y: Y(y + h), width: w2 * MM, height: h * MM })
      }; return g
    };
    const color = k => k === "act" ? cm(th.act) : k === "red" ? cm(RED) : WH;
    const wm = (c, g) => { if (o.preview) for (const y of [70, 160]) g.p.drawText("PRÉVIA", { x: g.X(38), y: g.Y(y + 20), size: 62, font: c.f.b, color: L.cmyk(0, 0, 0, .55), opacity: .22, rotate: L.degrees(18) }) };

    // Görseller: yerleşeceği boyuta göre 300 dpi'a indirilir, asla büyütülmez
    const ratio = new Map, ratioOf = async id => { if (!ratio.has(id)) { const b = await createImageBitmap(await o.thumb(id)); ratio.set(id, b.width / b.height); b.close() } return ratio.get(id) };
    const blobImg = async (c, b, wmm) => { const m = await createImageBitmap(b), need = Math.round(wmm / 25.4 * (o.preview ? 100 : 300)); if (!o.preview && m.width < need / 2) low++; const r = Math.min(1, need / m.width), cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(m.width * r)); cv.height = Math.max(1, Math.round(m.height * r)); const x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); x.imageSmoothingQuality = "high"; x.drawImage(m, 0, 0, cv.width, cv.height); m.close(); const j = await new Promise(r2 => cv.toBlob(r2, "image/jpeg", o.preview ? .75 : .92)); cv.width = cv.height = 0; return c.d.embedJpg(await j.arrayBuffer()) };
    const pic = async (c, id, wmm) => blobImg(c, await (o.preview ? o.thumb(id) : o.full(id)), wmm);
    const fit = (r, w, h) => r > w / h ? [w, w / r] : [h * r, h];
    const nap = () => new Promise(r => setTimeout(r));

    // ---- Kapaktaki dönence ve fotoğraf dairesi
    const front = async (k, q, x0) => {
      const ink = cm(th.ink), cx = x0 + 105, [a, b] = TOY[S.theme] || TOY.sari; q.line(cx, -B, cx, 40, 1.6, ink); q.p.drawSvgPath("M-58 0Q0-23 58 0", { x: q.X(cx), y: q.Y(27), scale: MM, borderColor: ink, borderWidth: 1.6 / MM }); q.line(cx - 58, 27, cx - 58, 50, 1.6, ink); q.line(cx + 58, 27, cx + 58, 58, 1.6, ink); q.svg(a[0], cx - 58, 62, .42, color(a[1])); q.svg(b[0], cx + 58, 70, .4, color(b[1]));
      const cy = 82, r = 38; q.p.drawCircle({ x: q.X(cx), y: q.Y(cy), size: (r + 3) * MM, color: WH });
      if (opt.cover) { const m = r * MM, X = q.X(cx), Y = q.Y(cy), z = .5523 * m, R = await ratioOf(opt.cover.id), w = 2 * r * opt.cover.z * Math.max(1, R), h = 2 * r * opt.cover.z * Math.max(1, 1 / R), lx = Math.min(cx - r, Math.max(cx + r - w, cx - w * opt.cover.x)), ty = Math.min(cy - r, Math.max(cy + r - h, cy - h * opt.cover.y)); q.p.pushOperators(L.pushGraphicsState(), L.moveTo(X + m, Y), L.appendBezierCurve(X + m, Y + z, X + z, Y + m, X, Y + m), L.appendBezierCurve(X - z, Y + m, X - m, Y + z, X - m, Y), L.appendBezierCurve(X - m, Y - z, X - z, Y - m, X, Y - m), L.appendBezierCurve(X + z, Y - m, X + m, Y - z, X + m, Y), L.closePath(), L.clip(), L.endPath()); q.img(await pic(k, opt.cover.id, w), lx, ty, w, h); q.p.pushOperators(L.popGraphicsState()) } else q.p.drawCircle({ x: q.X(cx), y: q.Y(cy), size: r * MM, color: cm(th.act) });
      let z = 44; while (z > 20 && wrap(k.f.b, opt.title, z, 176).length > 1) z -= 2; const ls = wrap(k.f.b, opt.title, z, 176).slice(0, 3); const e = q.lines(ls, x0 + 17, 146, z, z * .42, k.f.b, ink, "c", 176); if (opt.to) q.lines(wrap(k.f.i, `Para ${opt.to}`, 16, 160).slice(0, 2), x0 + 25, Math.max(e + 2, 164), 16, 8, k.f.i, ink, "c", 160)
    };
    // ---- Duvar takvimi: A4 yatay, kapak ve 12 ay. Üst 12 mm tel cilt için boş
    if (o.cal) {
      const c = await mk(), F = c.f, H = 297, { start, ids, marks } = o.cal, pages = [], q0 = page(c, H); q0.fill(cm(th.bg)); await front(c, q0, 43.5); pages.push(q0);
      const DAY = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"], x0 = 162, cw = 123 / 7, LG = L.cmyk(0, 0, 0, .22);
      for (let m = 0; m < 12; m++) {
        o.step(`Preparando o calendário: ${m + 1} / 12`); await nap(); const g = page(c, H), y = start[0] + Math.floor((start[1] + m) / 12), mo = (start[1] + m) % 12, p = S.photos.find(x => x.id === ids[m]); pages.push(g);
        g.rect(-B, -B, 150 + B, W + 2 * B, cm(th.bg)); if (p) { const r = await ratioOf(p.id), [w, h] = fit(r, 122, 150), t = wrap(F.r, p.text, 11, 122).slice(0, 2), s = [p.place, T.fmt(p.date)].filter(Boolean).join(", "), all = h + (p.text ? t.length * 5.4 : 0) + 10, py = Math.max(16, (W - all) / 2), px = 14 + (122 - w) / 2; g.rect(px - 3, py - 3, w + 6, h + 6, WH); g.img(await pic(c, p.id, w), px, py, w, h); let e = py + h + 11; if (p.text) e = g.lines(t, 14, e, 11, 5.4, F.r, cm(th.ink), "c", 122); if (s) g.lines(wrap(F.i, s, 9, 122).slice(0, 2), 14, e, 9, 4.5, F.i, cm(th.ink), "c", 122) }
        const name = new Date(y, mo, 1).toLocaleDateString(LC, { month: "long" }); g.text(name, x0, 34, 40, F.b, cm(th.act)); g.text(String(y), x0 + 123, 34, 20, F.b, cm(th.ink), "r"); DAY.forEach((d, i) => g.text(d, x0 + i * cw + 1, 47, 9.5, F.b, i > 4 ? cm(RED) : cm(th.ink)));
        const first = (new Date(y, mo, 1).getDay() + 6) % 7, n = new Date(y, mo + 1, 0).getDate(), rows = Math.ceil((first + n) / 7), rh = 150 / rows, z = rows > 5 ? 6.8 : 7.6, lh = z * .4;
        for (let d = 1; d <= n; d++) { const i = first + d - 1, cx = x0 + (i % 7) * cw, cy = 50 + Math.floor(i / 7) * rh, k = `${y}-${String(mo + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`, ev = marks.filter(e => e.d === k), red = i % 7 === 6 || i % 7 === 5 || ev.some(e => e.off); if (ev.some(e => !e.off)) g.rect(cx, cy, cw - 1.2, rh - 1.2, cm(th.bg)); g.line(cx, cy, cx + cw - 1.2, cy, .5, LG); g.text(String(d), cx + 1, cy + 6.6, 15, F.b, red ? cm(RED) : cm(th.ink)); const l = ev.flatMap(e => wrap(F.r, e.t, z, cw - 2.2)), room = Math.floor((rh - 9) / lh); g.lines(l.slice(0, room), cx + 1, cy + 10.4, z, lh, F.r, cm(th.ink)) }
      }
      pages.forEach(g => wm(c, g)); return { inner: await c.d.save(), pages: 13, low }
    }

    // ---- İç sayfalar
    const c = await mk(), F = c.f, pages = []; let g, y = 0, sec = null; const toc = [];
    const left = () => pages.length % 2 ? 20 : 14, TW = W - 34, BOT = 188; // tek sayfa sağda: cilt payı solda
    const add = (num = true) => { g = page(c); g.num = num; pages.push(g); y = 24; return g };
    const need = h => { if (!g || !g.flow || y + h > BOT) { add(); g.flow = true } };
    const para = (s, z = 11, lh = 6, f = F.r, col = K) => { for (const l of wrap(f, s, z, TW)) { need(lh); if (l) g.text(l, left(), y + 4, z, f, col); y += l ? lh : lh * .6 } };
    const h2 = s => { const a = wrap(F.b, s, 27, TW); need(a.length * 12 + 24); if (y > 24) y += 6; g.lines(a, left(), y + 7, 27, 12, F.b, cm(th.act)); y += a.length * 12 + 5 };
    const opener = (t, s) => { if (pages.length % 2) { add(false) } add(false); g.fill(cm(th.bg)); const [a, b] = TOY[S.theme] || TOY.sari; g.svg(a[0], 82, 62, .58, color(a[1])); g.svg(b[0], 130, 68, .52, color(b[1])); const ls = wrap(F.b, t, 42, 160); const e = g.lines(ls, 25, 118, 42, 17, F.b, cm(th.ink), "c", 160); if (s) g.lines(wrap(F.i, s, 13, 130), 40, e, 15, 8, F.i, cm(th.ink), "c", 130); toc.push([t, pages.length]); g = null };
    const note = async (n, title) => {
      need(34); if (title) { const a = wrap(F.b, title, 19, TW); g.lines(a, left(), y + 5, 19, 9, F.b, cm(th.ink)); y += a.length * 9 }
      g.text([n.from, T.fmt(n.date), T.age(S.child.birth, n.date)].filter(Boolean).join(", "), left(), y + 4, 10, F.i, GR); y += 9; if (n.text) { const m = n.text.length; m < 180 ? para(n.text, 17, 9.4) : m < 600 ? para(n.text, 13.5, 7.8) : para(n.text, 11.5, 6.6) }
      const ph = n.photo && S.photos.find(p => p.id === n.photo && p.kind !== "video"); if (ph) { const [w, h] = fit(await ratioOf(ph.id), 150, 112); if (y + h + 6 > BOT) { add(); g.flow = true } y += 3; g.img(await pic(c, ph.id, w), left() + (TW - w) / 2, y, w, h); y += h + 4 }
      for (const x of n.scans || []) {
        if (x.mime === "application/pdf") { try { const src = await L.PDFDocument.load(await (await o.full(x.id)).arrayBuffer()), em = await c.d.embedPdf(src, src.getPageIndices().slice(0, 20)); for (const e of em) { add(); const [w, h] = fit(e.width / e.height, TW, 170); g.p.drawPage(e, { x: g.X(left() + (TW - w) / 2), y: g.Y(18 + h), width: w * MM, height: h * MM }) } } catch { o.warn("Uma carta em PDF não pôde ser adicionada ao livro.") } }
        else { add(); const [w, h] = fit(await ratioOf(x.id), TW, 170); g.img(await pic(c, x.id, w), left() + (TW - w) / 2, 18, w, h); if (n.from) g.text(n.from, left(), 194, 9.5, F.i, GR, "c", TW) } g = null
      } y += 9
    };
    const p4 = p => (p.place || "").split(", ").at(-1); // dörtlü sayfada yer dar
    const cap = p => [p.text, [p.place, p.date && T.fmt(p.date) + ", " + T.age(S.child.birth, p.date), p.by && "Adicionado por: " + p.by].filter(Boolean).join(". ")];
    // 1. sayfa: iç kapak, 2: boş, 3: önsöz, 4: boş/devam, içindekiler
    add(false); g.lines(wrap(F.b, opt.title, 34, 160), 25, 88, 34, 14, F.b, cm(th.act), "c", 160); if (opt.to) g.lines(wrap(F.i, `Para ${opt.to}`, 15, 150), 30, 128, 15, 8, F.i, K, "c", 150); add(false);
    if (opt.msg) { g = null; h2("Prefácio"); para(opt.msg, 14, 8, F.r); if (opt.sign) { y += 5; need(8); g.text(opt.sign, left(), y + 4, 13, F.i) } if (pages.length % 2) add(false) }
    const tocPage = add(false); add(false); g = null;
    const has = k => opt.sec.has(k), who = n => opt.who.has(n.from || ""), by = (a, b) => (a.date || "9").localeCompare(b.date || "9"), N = t => S.notes.filter(n => n.type === t && who(n)).sort(by);
    if (has("oyku") && N("oyku").length) { opener("Nossa história", "Antes de você chegar e o dia em que chegou"); for (const [k, t] of o.CH) { const l = N("oyku").filter(n => n.chap === k); if (!l.length) continue; g = null; h2(t); for (const n of l) await note(n, n.title) } }
    if (has("ilk") && N("ilk").length) { opener("Primeiras vezes", "O que só acontece uma vez"); for (const n of N("ilk")) await note(n, n.title) }
    // Anısıyla birlikte basılan görsel fotoğraf bölümünde tekrar basılmaz
    const told = new Set(["oyku", "ilk", "not"].filter(has).flatMap(N).flatMap(n => (n.scans || []).map(x => x.id)));
    const ph = S.photos.filter(p => p.kind !== "video" && (!opt.fav || p.fav) && !told.has(p.id) && (!p.by || opt.who.has(p.by))).sort(by), dated = ph.filter(p => p.date);
    if (has("foto") && ph.length) {
      opener("Fotos", dated.length ? `de ${T.fmt(dated[0].date)} a ${T.fmt(dated.at(-1).date)}` : ""); let i = 0;
      while (i < ph.length) {
        o.step(`Colocando as fotos: ${i + 1} / ${ph.length}`); await nap(); const p = ph[i], q = ph[i + 1], solo = x => x.fav || (x.text || "").length > 90; let four = ph.slice(i, i + 4);
        if (four.length === 4 && four.every(x => !solo(x) && !x.text)) { add(); const x0 = left(); for (const [j, x] of four.entries()) { const [w, h] = fit(await ratioOf(x.id), 85, 78), cx = x0 + (j % 2) * 91, cy = 14 + (j > 1 ? 90 : 0); g.img(await pic(c, x.id, w), cx + (85 - w) / 2, cy + (78 - h) / 2, w, h); g.text([p4(x), T.fmt(x.date), x.by].filter(Boolean).join(", "), cx, cy + 83, 8.5, F.i, GR, "c", 85) } i += 4 }
        else if (!solo(p) && q && !solo(q)) { add(); const r1 = await ratioOf(p.id), r2 = await ratioOf(q.id), x0 = left(); if (r1 < 1 && r2 < 1) { for (const [j, x] of [p, q].entries()) { const [w, h] = fit(await ratioOf(x.id), 85, 140), cx = x0 + j * 91; g.img(await pic(c, x.id, w), cx + (85 - w) / 2, 24 + (140 - h) / 2, w, h); const e = x.text ? g.lines(wrap(F.r, x.text, 10.5, 85), cx, 171, 10.5, 5, F.r, K, "c", 85) : 171; g.text(cap(x)[1], cx, e, 8.5, F.i, GR, "c", 85) } } else if (r1 < 1.25 && r2 < 1.25) for (const [j, x] of [p, q].entries()) { const [w, h] = fit(await ratioOf(x.id), 106, 86), cy = 12 + j * 91, sx = j ? x0 : x0 + w + 8, sw = TW - w - 8; g.img(await pic(c, x.id, w), j ? x0 + TW - w : x0, cy, w, h); const a = wrap(F.r, x.text, 13, sw), al = j ? "r" : "l", ax = j ? sx + sw : sx, ty = cy + h - 4 - a.length * 6.6; if (x.text) g.lines(a, ax, ty, 13, 6.6, F.r, K, al); g.lines(wrap(F.i, cap(x)[1], 9, sw), ax, cy + h - 3, 9, 4.5, F.i, GR, al) } else for (const [j, x] of [p, q].entries()) { const [w, h] = fit(await ratioOf(x.id), TW, 72), cy = 12 + j * 91; g.img(await pic(c, x.id, w), x0 + (TW - w) / 2, cy, w, h); const e = x.text ? g.lines(wrap(F.r, x.text, 10.5, TW), x0, cy + 77.5, 10.5, 5, F.r, K, "c", TW) : cy + 77.5; g.text(cap(x)[1], x0, e, 8.5, F.i, GR, "c", TW) } i += 2 }
        else { const r = await ratioOf(p.id), full = r >= 1.25; add(); let w, h, e; if (full) { w = W + 2 * B; h = w / r; g.img(await pic(c, p.id, w), -B, -B, w, h); e = h - B + 9 } else { [w, h] = fit(r, TW, 148); g.img(await pic(c, p.id, w), left() + (TW - w) / 2, 16, w, h); e = 16 + h + 9 } if (p.text) { const a = wrap(F.r, p.text, 12, TW); e = g.lines(a.slice(0, 5), left(), e, 12, 6, F.r, K, "c", TW) } g.text(cap(p)[1], left(), e, 9, F.i, GR, "c", TW); i++ }
      } g = null
    }
    if (has("not") && N("not").length) { opener("Dia a dia", "O que ficou dos dias comuns"); for (const n of N("not")) await note(n) }
    if (has("mektup") && N("mektup").length) { opener("Cartas", "Para ler quando você crescer"); for (const n of N("mektup")) { g = null; await note(n, n.title) } }
    const gz = S.photos.filter(p => p.lat != null && (!p.by || opt.who.has(p.by)));
    if (has("gezi") && gz.length && o.H) {
      const w = await o.H.world().catch(() => null); if (!w) o.warn("Não foi possível preparar a página do mapa."); else {
        const MH = 118, first = p => p.l.map(x => x.date).filter(Boolean).sort()[0] || "9", all = o.H.group(w, gz), pts = (all.length > 20 ? o.H.group(w, gz, 2) : all).sort((a, b) => first(a).localeCompare(first(b))); opener("Os lugares por onde você passou", pts.length > 1 ? `Juntos em ${pts.length} lugares diferentes` : "");
        add(); const X0 = -B, WW = W + 2 * B, HH = MH + B; let [cx, cy, s] = o.H.frame(w, pts, WW / HH, 1100); cx = Math.max(s / 2, Math.min(w.w - s / 2, cx)); const k = WW / s, vh = HH / k; cy = vh >= w.h ? w.h / 2 : Math.max(vh / 2, Math.min(w.h - vh / 2, cy)); const ox = X0 + WW / 2 - cx * k, oy = -B + HH / 2 - cy * k;
        g.rect(X0, -B, WW, HH, cm([.14, .03, 0, 0])); g.p.pushOperators(L.pushGraphicsState(), L.rectangle(g.X(X0), g.Y(MH), WW * MM, HH * MM), L.clip(), L.endPath());
        for (const q of w.c) if (q.b[2] > cx - s / 2 && q.b[0] < cx + s / 2 && q.b[3] > cy - vh / 2 && q.b[1] < cy + vh / 2) g.p.drawSvgPath(q.d, { x: g.X(ox), y: g.Y(oy), scale: k * MM, color: cm([0, .02, .08, .02]), borderColor: cm([.1, .06, .02, .22]), borderWidth: .35 / (k * MM) });
        g.p.pushOperators(L.popGraphicsState());
        const dot = (i, x, y2, d, z) => { const t = String(i + 1); g.p.drawCircle({ x: g.X(x), y: g.Y(y2), size: d * MM, color: cm(RED), borderColor: WH, borderWidth: 1 }); g.text(t, x - 5, y2 + 1.1, t.length > 2 ? 6.5 : z, F.b, WH, "c", 10) };
        pts.forEach((p, i) => dot(i, ox + p.x * k, oy + p.y * k, 3.1, 9));
        y = MH + 12; g.flow = true; const month = d => new Date(d + "T12:00").toLocaleDateString(LC, { month: "long", year: "numeric" });
        pts.forEach((p, i) => { need(8.5); const d = p.l.map(x => x.date).filter(Boolean).sort(), m = [...new Set([d[0], d.at(-1)].filter(Boolean).map(month))].join(" - "), mw = wid(F.i, m, 10); dot(i, left() + 3, y + 2.6, 2.8, 8.5); g.text(wrap(F.r, p.name, 12, TW - mw - 14)[0], left() + 9, y + 4, 12, F.r); g.text(m, left() + TW, y + 4, 10, F.i, GR, "r"); y += 8.5 }); g = null
      }
    }
    if (has("buyume") && S.growth.length) { opener("Como você cresceu", ""); need(20); const l = [...S.growth].sort(by), col = [0, 58, 100, 140]; const row = (a, f, k) => { need(13); a.forEach((s, i) => g.text(s, left() + col[i], y + 5, 12.5, f, k)); y += 9; g.line(left(), y, left() + TW, y, .4, L.cmyk(0, 0, 0, .25)); y += 3 }; row(["Data", "Peso", "Altura", "Idade"], F.b, cm(th.act)); for (const r of l) row([T.fmt(r.date), r.kg ? r.kg.toLocaleString(LC) + " kg" : "", r.cm ? r.cm.toLocaleString(LC) + " cm" : "", T.age(S.child.birth, r.date)], F.r, K) }
    // Kapanış, sonra 4'ün katına ve en az 24'e tamamlanır: boş kalan sayfalar elle yazmak için
    const names = [...new Set([...N("oyku"), ...N("mektup")].filter(n => has(n.type)).map(n => n.from).filter(Boolean))];
    while (pages.length < 23 || (pages.length + 1) % 4) { add(false); g.text("Aqui é a sua vez de escrever", 14, 26, 14, F.b, cm(th.act), "c", 182); for (let q = 42; q < 190; q += 11) g.line(20, q, 190, q, .4, L.cmyk(0, 0, 0, .3)) }
    add(false); if (names.length) { g.text("Escreveram este livro juntos", 25, 84, 15, F.b, cm(th.act), "c", 160); g.lines(wrap(F.r, names.join(", "), 12, 140), 35, 94, 12, 7, F.r, K, "c", 140) } g.text(T.fmt(T.today()), 25, 186, 9, F.i, GR, "c", 160);
    tocPage.text("Sumário", 20, 34, 24, F.b, cm(th.act)); toc.forEach(([t, n], i) => { tocPage.text(t, 20, 52 + i * 11, 13, F.r); tocPage.text(String(n), 190, 52 + i * 11, 13, F.r, K, "r") });
    pages.forEach((q, i) => { if (q.num) q.text(String(i + 1), i % 2 ? 14 : 196, 201, 9, F.r, GR, i % 2 ? "l" : "r"); wm(c, q) });

    // ---- Kapak
    const back = (k, q) => { const [a, b] = TOY[S.theme] || TOY.sari; q.svg(a[0], 94, 100, .34, color(a[1])); q.svg(b[0], 118, 103, .3, color(b[1])) };
    const n = pages.length, res = { pages: n, low: 0, spine: 0 };
    if (o.one) { // tek dosya: ön kapak + iç sayfalar + arka kapak
      const d0 = c.d, q1 = page(c), q2 = page(c); q1.fill(cm(th.bg)); await front(c, q1, 0); wm(c, q1); q2.fill(cm(th.bg)); back(c, q2); const p1 = d0.getPage(n); d0.removePage(n); d0.insertPage(0, p1); res.inner = await d0.save()
    } else {
      res.inner = await c.d.save(); const k = await mk(), sp = opt.spine || 0; if (sp) { const q = page(k, 2 * W + sp); q.fill(cm(th.bg)); back(k, q); await front(k, q, W + sp); if (sp >= 6) { const t = safe(k.f.b, opt.title), z = Math.min(12, sp * 1.8); q.p.drawText(t, { x: q.X(W + sp / 2) - z * .32, y: q.Y(105 - wid(k.f.b, t, z) / 2), size: z, font: k.f.b, color: cm(th.ink), rotate: L.degrees(-90) }) } } else { const q = page(k); q.fill(cm(th.bg)); await front(k, q, 0); const q2 = page(k); q2.fill(cm(th.bg)); back(k, q2) } res.cover = await k.d.save()
    }
    res.low = low; return res
  }
  return { build, cal: true }
})();
