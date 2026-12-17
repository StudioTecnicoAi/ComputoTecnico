// Visualizzatore 2D su canvas del modello compatto (vedi converti.js)
// Pan: trascina con tasto centrale/destro, oppure con lo strumento Mano o tenendo Spazio. Zoom: rotella.
// Misure: aggancio a estremi, intersezioni, punti medi, punto più vicino e vertici della misura (Alt lo
// disattiva), orto con Maiusc, tasto destro (o doppio clic, o Invio) per chiudere. I vertici della misura si trascinano; «+» a metà lato aggiunge un vertice,
// doppio clic, tasto destro o Canc lo toglie. Tasto destro sul «+» trasforma il lato in arco (e lo
// raddrizza); la maniglia di un arco, o il «+» trascinato con Ctrl, ne cambia la curvatura.
import { intersezioneSegmenti, piuVicinoSuSegmento, orto, medioLato, bulgeDaPunto, contorno } from "./misureDisegno.js";
const NOMI_AGGANCIO = { fine: "estremo", medio: "punto medio", inter: "intersezione", vicino: "sulla linea", vertice: "vertice misura" };
const dist2Seg = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay;
  const l = dx * dx + dy * dy;
  let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0;
  t = Math.max(0, Math.min(1, t));
  const x = ax + t * dx - px, y = ay + t * dy - py;
  return x * x + y * y;
};
const dentro = (x, y, v) => {
  let c = false;
  for (let i = 0, j = v.length - 2; i < v.length; j = i, i += 2) {
    const xi = v[i], yi = v[i + 1], xj = v[j], yj = v[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

export class Visore {
  constructor(canvas, cb) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d");
    this.cb = cb; // {onClick(handle|null, ev), onBox(handles, add), onPunto([x,y]), onFine(), onMove([x,y]|null), onVista()}
    this.m = null;
    this.vis = [];
    this.sel = new Set();
    this.evid = []; // [{h:[...], pt:[[x,y]..], chiuso, colore}]
    this.attivo = null; // punti in costruzione {pt, chiuso, conta}
    this.note = []; // note per l'AI: {num, x, y, riquadro?, stato}
    this.elementi = []; // linee e polilinee disegnate in ComputoTecnico: {id, pt, chiuso}
    this.elSel = null;
    this.notaEvid = null;
    this.strumento = "sel";
    this.s = 1; this.tx = 0; this.ty = 0;
    this.snap = null; this.cursore = null;
    this.spazio = false;
    this.box = null;
    this._raf = 0;
    // la finestra in cui sta il disegno: quella principale, o quella separata per il secondo schermo
    this.win = canvas.ownerDocument?.defaultView || window;
    this._ver = 0; // cambia quando cambia ciò che sta nell'immagine di base (modello, layer visibili)
    this._base = null; // immagine di base già disegnata: {cv, chiave, s, tx, ty, ...}
    this._mossa = 0; // ultimo zoom/spostamento: intanto si ingrandisce l'immagine di base, poi si ridisegna nitido
    this._on();
    // i caratteri arrivano dopo: ridisegna i testi con quelli giusti
    this.win.document.fonts?.ready?.then(() => { this._base = null; this.disegna(); });
  }
  distruggi() {
    this._off?.();
    this.win.cancelAnimationFrame(this._raf);
    clearTimeout(this._tNitido);
  }
  setModello(m) {
    this.m = m;
    this.vis = m ? m.layers.map((l) => !l.off) : [];
    if (m) this._prepara();
    this.estensione();
  }
  setVis(v) {
    // stessi layer visibili (es. subito dopo l'apertura): niente da ricostruire
    if (v.length === this.vis.length && v.every((x, i) => !x === !this.vis[i])) return;
    this.vis = v; this._gruppi(); this.disegna();
  }
  setSel(s) { this.sel = s; this.disegna(); }
  setEvid(e) { this.evid = e || []; this.disegna(); }
  setAttivo(a) { this.attivo = a; this.disegna(); }
  setNote(n, evid) { this.note = n || []; this.notaEvid = evid ?? null; this.disegna(); }
  setElementi(el, sel) { this.elementi = el || []; this.elSel = sel ?? null; this.disegna(); }
  // id dell'elemento disegnato sotto il punto dello schermo (il più vicino entro 6 px)
  elementoSotto(px, py) {
    const [x, y] = this.aMondo(px, py);
    const tol = 6 / this.s;
    let best = null, bd = tol * tol;
    for (const el of this.elementi) {
      if (el.nascosto) continue;
      const c = contorno(el.pt, el.chiuso);
      const n = el.chiuso ? c.length : c.length - 1;
      for (let i = 0; i < n; i++) {
        const a = c[i], b = c[(i + 1) % c.length];
        const d = dist2Seg(x, y, a[0], a[1], b[0], b[1]);
        if (d < bd) { bd = d; best = el.id; }
      }
    }
    return best;
  }
  // numero della nota il cui segnaposto è sotto il punto dello schermo
  notaSotto(px, py) {
    for (const n of [...this.note].reverse()) {
      const [a, b] = this.aSchermo(n.x, n.y);
      if (Math.hypot(px - a, py - (b - 14)) < 13) return n.num;
    }
    return null;
  }
  setStrumento(t) { this.strumento = t; this.cv.style.cursor = t === "mano" ? "grab" : "crosshair"; this.disegna(); }

  _prepara() {
    const m = this.m;
    const [x0, y0, x1, y1] = this._estUtile();
    this.ox = (x0 + x1) / 2; this.oy = (y0 + y1) / 2;
    this.byH = new Map();
    const diag = Math.hypot(x1 - x0, y1 - y0) || 1;
    this.cella = diag / 160;
    this.griglia = new Map();
    const cella = this.cella;
    const key = (i, j) => i * 73856093 + j * 19349663;
    m.ents.forEach((e, idx) => {
      this.byH.set(e.h, idx);
      let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
      const lim = (x, y) => { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; };
      for (const p of e.p) {
        const v = p.v;
        for (let i = 0; i < v.length; i += 2) lim(v[i], v[i + 1]);
        const n = v.length;
        const segs = p.z ? n / 2 : n / 2 - 1;
        for (let s = 0; s < segs; s++) {
          const ax = v[2 * s], ay = v[2 * s + 1], b = (2 * s + 2) % n, bx = v[b], by = v[b + 1];
          const i0 = Math.floor(Math.min(ax, bx) / cella), i1 = Math.floor(Math.max(ax, bx) / cella);
          const j0 = Math.floor(Math.min(ay, by) / cella), j1 = Math.floor(Math.max(ay, by) / cella);
          if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) continue; // segmenti enormi: solo bbox
          for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            const k = key(i, j);
            let a = this.griglia.get(k);
            if (!a) this.griglia.set(k, (a = []));
            a.push(idx, ax, ay, bx, by);
          }
        }
      }
      for (const t of e.tx ?? []) lim(t.x, t.y);
      e._bb = [bx0, by0, bx1, by1];
    });
    this._key = key;
    this._gruppi();
  }
  // estensione che ignora entità isolate lontanissime (frequenti nei DWG reali)
  _estUtile() {
    const m = this.m;
    if (!m.ents.length) return m.ext;
    if (this._estM === m) return this._est;
    // campione di punti in array numerici (ordinamento veloce, niente oggetti da raccogliere)
    let n = 0;
    for (const e of m.ents) { const v = e.p[0]?.v; n += v ? Math.ceil(v.length / Math.max(2, (v.length >> 3) & ~1)) : 1; }
    const xs = new Float64Array(n), ys = new Float64Array(n);
    let k = 0;
    for (const e of m.ents) {
      const v = e.p[0]?.v;
      if (v) for (let i = 0; i < v.length; i += Math.max(2, (v.length >> 3) & ~1)) { xs[k] = v[i]; ys[k++] = v[i + 1]; }
      else if (e.tx?.[0]) { xs[k] = e.tx[0].x; ys[k++] = e.tx[0].y; }
    }
    if (k < 20) return m.ext;
    xs.subarray(0, k).sort(); ys.subarray(0, k).sort();
    const q = (a, p) => a[Math.min(k - 1, Math.max(0, Math.floor(p * k)))];
    let x0 = q(xs, 0.01), x1 = q(xs, 0.99), y0 = q(ys, 0.01), y1 = q(ys, 0.99);
    const mx = (x1 - x0) * 0.08 || 1, my = (y1 - y0) * 0.08 || 1;
    this._estM = m;
    return (this._est = [Math.max(m.ext[0], x0 - mx), Math.max(m.ext[1], y0 - my), Math.min(m.ext[2], x1 + mx), Math.min(m.ext[3], y1 + my)]);
  }
  _gruppi() {
    this._ver++;
    const m = this.m;
    if (!m) return;
    const g = new Map();
    const ox = this.ox, oy = this.oy;
    const get = (col, tipo) => {
      const k = col + "|" + tipo;
      let a = g.get(k);
      if (!a) g.set(k, (a = { col, tipo, path: new Path2D() }));
      return a.path;
    };
    for (const e of m.ents) {
      if (!this.vis[e.l]) continue;
      const base = e.c || m.layers[e.l]?.c || "#ffffff";
      for (const p of e.p) {
        const col = p.c || base;
        const tipo = p.f ? (e.ht === 2 ? "retino" : "pieno") : "linea";
        const path = get(col, tipo);
        const v = p.v;
        path.moveTo(v[0] - ox, v[1] - oy);
        for (let i = 2; i < v.length; i += 2) path.lineTo(v[i] - ox, v[i + 1] - oy);
        if (p.z) path.closePath();
      }
    }
    this.gr = [...g.values()].sort((a, b) => (a.tipo === "linea") - (b.tipo === "linea"));
  }
  estensione() {
    const r = this.cv.getBoundingClientRect();
    this.W = r.width; this.H = r.height;
    if (!this.m) { this.disegna(); return; }
    const [x0, y0, x1, y1] = this._estUtile();
    const w = x1 - x0 || 1, h = y1 - y0 || 1;
    this.s = Math.min((this.W * 0.92) / w, (this.H * 0.92) / h);
    this.tx = this.W / 2 - ((x0 + x1) / 2 - this.ox) * this.s;
    this.ty = this.H / 2 + ((y0 + y1) / 2 - this.oy) * this.s;
    this.disegna();
  }
  zoomSu(bb) {
    if (!bb || !isFinite(bb[0])) return;
    const [x0, y0, x1, y1] = bb;
    const w = Math.max(x1 - x0, 1e-6), h = Math.max(y1 - y0, 1e-6);
    let s = Math.min((this.W * 0.6) / w, (this.H * 0.6) / h);
    const max = this.s * 400;
    if (s > max) s = max;
    this.s = s;
    this.tx = this.W / 2 - ((x0 + x1) / 2 - this.ox) * s;
    this.ty = this.H / 2 + ((y0 + y1) / 2 - this.oy) * s;
    this.disegna();
  }
  bbDi(handles, pts) {
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const h of handles ?? []) {
      const i = this.byH?.get(h);
      if (i == null) continue;
      const e = this.m.ents[i]._bb;
      b = [Math.min(b[0], e[0]), Math.min(b[1], e[1]), Math.max(b[2], e[2]), Math.max(b[3], e[3])];
    }
    for (const [x, y] of pts ?? []) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
    return b;
  }
  aMondo(px, py) { return [(px - this.tx) / this.s + this.ox, -(py - this.ty) / this.s + this.oy]; }
  aSchermo(x, y) { return [(x - this.ox) * this.s + this.tx, -(y - this.oy) * this.s + this.ty]; }

  colpisci(px, py) {
    if (!this.m) return null;
    const [x, y] = this.aMondo(px, py);
    const tol = 6 / this.s;
    const c = this.cella;
    let best = null, bd = tol * tol;
    const i0 = Math.floor((x - tol) / c), i1 = Math.floor((x + tol) / c), j0 = Math.floor((y - tol) / c), j1 = Math.floor((y + tol) / c);
    if ((i1 - i0) * (j1 - j0) < 2500)
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const a = this.griglia.get(this._key(i, j));
        if (!a) continue;
        for (let k = 0; k < a.length; k += 5) {
          const e = this.m.ents[a[k]];
          if (!this.vis[e.l]) continue;
          const d = dist2Seg(x, y, a[k + 1], a[k + 2], a[k + 3], a[k + 4]);
          if (d < bd) { bd = d; best = a[k]; }
        }
      }
    if (best == null) {
      // testi
      for (let k = 0; k < this.m.ents.length; k++) {
        const e = this.m.ents[k];
        if (!e.tx || !this.vis[e.l] || e.t === "INSERT") continue;
        const b = e._bb;
        const t = e.tx[0];
        if (Math.abs(x - t.x) < t.h * Math.max(1, t.s.length * 0.6) && Math.abs(y - t.y) < t.h * 1.2) { best = k; break; }
        void b;
      }
    }
    if (best == null) {
      // la più piccola area chiusa che contiene il punto (stanze, retini)
      let ba = Infinity;
      this.m.ents.forEach((e, k) => {
        if (e.area == null || !this.vis[e.l]) return;
        const b = e._bb;
        if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) return;
        if (e.area >= ba) return;
        if (e.p.some((p) => p.z && dentro(x, y, p.v))) { ba = e.area; best = k; }
      });
    }
    return best == null ? null : this.m.ents[best].h;
  }
  agganci(px, py) {
    if (!this.m) return null;
    const [x, y] = this.aMondo(px, py);
    const tol = 10 / this.s;
    const c = this.cella;
    let best = null, bd = tol * tol;
    const i0 = Math.floor((x - tol) / c), i1 = Math.floor((x + tol) / c), j0 = Math.floor((y - tol) / c), j1 = Math.floor((y + tol) / c);
    const prova = (qx, qy, tipo) => { const d = (qx - x) ** 2 + (qy - y) ** 2; if (d < bd) { bd = d; best = { p: [qx, qy], tipo }; } };
    // vertici della misura in corso o in modifica (per chiudere sul primo punto o allinearsi)
    const pt = this.attivo?.pt ?? [];
    pt.forEach(([qx, qy], i) => { if (i !== this.trascina?.i) prova(qx, qy, "vertice"); });
    if ((i1 - i0) * (j1 - j0) > 2500) return best;
    // segmenti visibili vicini al cursore (la griglia ripete lo stesso segmento in più celle)
    const segs = [];
    const visti = new Set();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = this.griglia.get(this._key(i, j));
      if (!a) continue;
      for (let k = 0; k < a.length; k += 5) {
        if (!this.vis[this.m.ents[a[k]].l]) continue;
        const ch = a[k + 1] + "," + a[k + 2] + "," + a[k + 3] + "," + a[k + 4];
        if (visti.has(ch)) continue;
        visti.add(ch);
        segs.push(a[k + 1], a[k + 2], a[k + 3], a[k + 4]);
      }
    }
    // linee e polilinee disegnate qui: vertici come estremi, lati dritti per intersezioni, punti medi e linea
    for (const el of this.elementi) {
      if (el.nascosto || (el.id === this.elSel && this.attivo?.fermo)) continue; // spento, o già tra i vertici della misura
      const n = el.pt.length, lati = el.chiuso && n > 2 ? n : n - 1;
      el.pt.forEach(([qx, qy]) => prova(qx, qy, "fine"));
      for (let i = 0; i < lati; i++) {
        const a = el.pt[i], b = el.pt[(i + 1) % n];
        if (a[2]) continue;
        if (Math.max(a[0], b[0]) < x - tol || Math.min(a[0], b[0]) > x + tol || Math.max(a[1], b[1]) < y - tol || Math.min(a[1], b[1]) > y + tol) continue;
        segs.push(a[0], a[1], b[0], b[1]);
      }
    }
    for (let k = 0; k < segs.length; k += 4) { prova(segs[k], segs[k + 1], "fine"); prova(segs[k + 2], segs[k + 3], "fine"); }
    if (best) return best;
    // intersezioni tra linee (fino a 150 segmenti vicini: oltre è un retino fitto, non serve)
    const n = Math.min(segs.length, 600);
    for (let a = 0; a < n; a += 4) for (let b = a + 4; b < n; b += 4) {
      const q = intersezioneSegmenti(segs[a], segs[a + 1], segs[a + 2], segs[a + 3], segs[b], segs[b + 1], segs[b + 2], segs[b + 3]);
      if (q) prova(q[0], q[1], "inter");
    }
    if (best) return best;
    bd = (tol * 0.6) ** 2;
    for (let k = 0; k < segs.length; k += 4) prova((segs[k] + segs[k + 2]) / 2, (segs[k + 1] + segs[k + 3]) / 2, "medio");
    if (best) return best;
    bd = (tol * 0.5) ** 2;
    for (let k = 0; k < segs.length; k += 4) { const q = piuVicinoSuSegmento(x, y, segs[k], segs[k + 1], segs[k + 2], segs[k + 3]); prova(q[0], q[1], "vicino"); }
    return best;
  }
  // punto da usare sotto il cursore: aggancio (Alt lo toglie) e orto (Maiusc) rispetto al punto precedente
  _punto(px, py, e) {
    const sn = e.altKey ? null : this.agganci(px, py);
    let p = sn ? sn.p : this.aMondo(px, py);
    const rif = this._rifOrto();
    const o = !!(e.shiftKey && rif);
    if (o) p = orto(rif, p);
    return { p, snap: sn, orto: o };
  }
  // punto di riferimento per l'orto: l'ultimo punto della misura in corso, o il vertice prima di quello trascinato
  _rifOrto() {
    const a = this.attivo;
    if (!a?.pt?.length || a.conta) return null;
    if (this.trascina) {
      if (this.trascina.arco != null) return null;
      const i = this.trascina.i;
      if (i > 0) return a.pt[i - 1];
      return a.chiuso && a.pt.length > 2 ? a.pt.at(-1) : a.pt[1] ?? null;
    }
    return a.fermo ? null : a.pt.at(-1);
  }
  // lato i: da dritto ad arco (un quarto di cerchio verso l'esterno della figura) o di nuovo dritto
  _arcoLato(i) {
    const a = this.attivo;
    if (!a?.pt?.[i]) return;
    const pt = a.pt.slice();
    const p = pt[i];
    if (p[2]) pt[i] = [p[0], p[1]];
    else {
      let A = 0;
      for (let k = 0, j = pt.length - 1; k < pt.length; j = k++) A += (pt[j][0] + pt[k][0]) * (pt[k][1] - pt[j][1]);
      pt[i] = [p[0], p[1], (a.chiuso && A < 0 ? -1 : 1) * Math.tan(Math.PI / 8)];
    }
    this.attivo = { ...a, pt };
    this.cb.onVertici?.(pt, !!a.fermo);
    this.cb.onFineModifica?.();
    this.disegna();
  }
  // indice del vertice della misura modificabile sotto il punto dello schermo
  verticeSotto(px, py) {
    const a = this.attivo;
    if (!a?.modificabile) return null;
    let best = null, bd = 9 * 9;
    a.pt.forEach(([x, y], i) => { const [sx, sy] = this.aSchermo(x, y); const d = (sx - px) ** 2 + (sy - py) ** 2; if (d < bd) { bd = d; best = i; } });
    return best;
  }
  // lati della misura chiusa: indice del lato il cui «+» a metà è sotto il punto dello schermo
  medioSotto(px, py) {
    const a = this.attivo;
    if (!a?.modificabile || !a.fermo || a.conta) return null;
    const n = a.pt.length, lati = a.chiuso && n > 2 ? n : n - 1;
    for (let i = 0; i < lati; i++) {
      const p = a.pt[i], q = a.pt[(i + 1) % n];
      const [sx, sy] = this.aSchermo(...medioLato(p, q, p[2]));
      const [ax, ay] = this.aSchermo(p[0], p[1]), [bx, by] = this.aSchermo(q[0], q[1]);
      if (Math.hypot(bx - ax, by - ay) < 28) continue; // lato troppo corto sullo schermo: niente «+»
      if ((sx - px) ** 2 + (sy - py) ** 2 < 8 * 8) return i;
    }
    return null;
  }
  nelRiquadro(a, b, interseca) {
    const [x0, y0] = this.aMondo(Math.min(a[0], b[0]), Math.max(a[1], b[1]));
    const [x1, y1] = this.aMondo(Math.max(a[0], b[0]), Math.min(a[1], b[1]));
    const out = [];
    for (const e of this.m.ents) {
      if (!this.vis[e.l]) continue;
      const bb = e._bb;
      const tutto = bb[0] >= x0 && bb[2] <= x1 && bb[1] >= y0 && bb[3] <= y1;
      const tocca = !(bb[2] < x0 || bb[0] > x1 || bb[3] < y0 || bb[1] > y1);
      if (interseca ? tocca : tutto) out.push(e.h);
    }
    return out;
  }

  // disegno completo (linee, campiture, testi) nell'immagine di base, fuori dallo schermo
  _disegnaBase(chiave, dpr) {
    const b = this._base?.cv?.width === this.cv.width && this._base?.cv?.height === this.cv.height ? this._base.cv : document.createElement("canvas");
    b.width = this.cv.width; b.height = this.cv.height;
    const ctx = b.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0F1A2E";
    ctx.fillRect(0, 0, this.W, this.H);
    const m = this.m;
    const s = this.s;
    const mondo = () => ctx.setTransform(dpr * s, 0, 0, -dpr * s, dpr * this.tx, dpr * this.ty);
    mondo();
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    for (const g of this.gr) {
      if (g.tipo === "linea") {
        ctx.strokeStyle = g.col === "#000000" ? "#e8e8e8" : g.col;
        ctx.lineWidth = 1 / s;
        ctx.stroke(g.path);
      } else {
        ctx.fillStyle = g.col === "#000000" ? "#e8e8e8" : g.col;
        ctx.globalAlpha = g.tipo === "retino" ? 0.13 : 0.45;
        ctx.fill(g.path, "evenodd");
        ctx.globalAlpha = 1;
      }
    }
    // testi
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textBaseline = "alphabetic";
    for (const e of m.ents) {
      if (!e.tx || !this.vis[e.l]) continue;
      const bb = e._bb;
      const [sx0, sy0] = this.aSchermo(bb[0], bb[3]);
      const [sx1, sy1] = this.aSchermo(bb[2], bb[1]);
      if (sx1 < -200 || sx0 > this.W + 200 || sy1 < -200 || sy0 > this.H + 200) continue;
      for (const t of e.tx) {
        const px = t.h * s;
        if (px < 3) continue;
        const [x, y] = this.aSchermo(t.x, t.y);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-t.r);
        ctx.fillStyle = t.c || e.c || m.layers[e.l]?.c || "#fff";
        ctx.font = `${px}px Archivo, Arial, sans-serif`;
        ctx.textAlign = t.al === 1 ? "center" : t.al === 2 ? "right" : "left";
        const righe = t.s.split("\n");
        const off = t.va === "t" ? px : t.va === "m" ? px / 2 - ((righe.length - 1) * px * 1.3) / 2 : -((righe.length - 1) * px * 1.3);
        righe.forEach((rg, i) => ctx.fillText(rg, 0, off + i * px * 1.3));
        ctx.restore();
      }
    }
    this._base = { cv: b, chiave, ver: this._ver, s: this.s, tx: this.tx, ty: this.ty, W: this.W, H: this.H, dpr };
  }
  disegna() {
    this.win.cancelAnimationFrame(this._raf);
    this._raf = this.win.requestAnimationFrame(() => this._disegna());
  }
  _disegna() {
    const cv = this.cv, ctx = this.ctx;
    const dpr = this.win.devicePixelRatio || 1;
    const r = cv.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return; // tela nascosta o non ancora impaginata (es. finestra separata appena aperta)
    this.W = r.width; this.H = r.height;
    if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) {
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    }
    const m = this.m;
    const s = this.s;
    if (!m) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#0F1A2E";
      ctx.fillRect(0, 0, this.W, this.H);
      return;
    }
    // l'immagine di base si ridisegna solo se cambiano vista, dimensioni o layer: selezione, cursore,
    // note e misure si disegnano sopra. Durante zoom e spostamenti si ingrandisce quella esistente.
    const chiave = [s, this.tx, this.ty, cv.width, cv.height, this._ver].join(",");
    const b = this._base;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (b?.chiave === chiave) ctx.drawImage(b.cv, 0, 0);
    else if (b && b.ver === this._ver && b.cv.width === cv.width && b.cv.height === cv.height && performance.now() - this._mossa < 160 && s / b.s < 3 && s / b.s > 1 / 3) {
      ctx.fillStyle = "#0F1A2E";
      ctx.fillRect(0, 0, cv.width, cv.height);
      const k = s / b.s;
      ctx.setTransform(k, 0, 0, k, dpr * (this.tx - k * b.tx), dpr * (this.ty - k * b.ty));
      ctx.drawImage(b.cv, 0, 0);
      clearTimeout(this._tNitido);
      this._tNitido = setTimeout(() => this.disegna(), 180);
    } else {
      this._disegnaBase(chiave, dpr);
      ctx.drawImage(this._base.cv, 0, 0);
    }
    const mondo = () => ctx.setTransform(dpr * s, 0, 0, -dpr * s, dpr * this.tx, dpr * this.ty);
    // evidenziazioni (misure collegate)
    const traccia = (handles, col, w, fill) => {
      mondo();
      ctx.strokeStyle = col; ctx.lineWidth = w / s;
      for (const h of handles) {
        const i = this.byH.get(h);
        if (i == null) continue;
        const e = m.ents[i];
        for (const p of e.p) {
          const v = p.v;
          ctx.beginPath();
          ctx.moveTo(v[0] - this.ox, v[1] - this.oy);
          for (let k = 2; k < v.length; k += 2) ctx.lineTo(v[k] - this.ox, v[k + 1] - this.oy);
          if (p.z) ctx.closePath();
          if (fill && (p.z || e.area != null)) { ctx.fillStyle = col; ctx.globalAlpha = 0.18; ctx.fill(); ctx.globalAlpha = 1; }
          ctx.stroke();
        }
        if (e.tx && !e.p.length) {
          const [x, y] = this.aSchermo(e.tx[0].x, e.tx[0].y);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.strokeRect(x - 4, y - 4, 8, 8);
          mondo();
        }
      }
    };
    const puntiDi = (pt, chiuso, conta, col, w) => {
      if (!pt?.length) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = w;
      if (conta) {
        pt.forEach(([x, y], i) => {
          const [a, b] = this.aSchermo(x, y);
          ctx.beginPath(); ctx.arc(a, b, 7, 0, Math.PI * 2); ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke();
          ctx.font = "600 10px 'IBM Plex Mono', monospace"; ctx.textAlign = "center"; ctx.fillText(String(i + 1), a, b - 10);
        });
        return;
      }
      ctx.beginPath();
      contorno(pt, chiuso).forEach(([x, y], i) => { const [a, b] = this.aSchermo(x, y); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); });
      if (chiuso) { ctx.closePath(); ctx.globalAlpha = 0.18; ctx.fill(); ctx.globalAlpha = 1; }
      ctx.stroke();
      pt.forEach(([x, y]) => { const [a, b] = this.aSchermo(x, y); ctx.fillRect(a - 2.5, b - 2.5, 5, 5); });
    };
    for (const ev of this.evid) {
      if (ev.h?.length) traccia(ev.h, ev.colore, ev.spessore ?? 2.5, true);
      puntiDi(ev.pt, ev.chiuso, ev.conta, ev.colore, ev.spessore ?? 2);
    }
    // linee e polilinee disegnate qui (arancione; quella selezionata più spessa)
    if (this.elementi.length) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      for (const el of this.elementi) {
        const sel = el.id === this.elSel;
        if (el.nascosto || (sel && this.attivo?.fermo)) continue; // layer spento, o la disegna la modifica con le maniglie
        ctx.strokeStyle = el.colore || "#F28C28"; ctx.lineWidth = sel ? 3 : 1.6;
        ctx.beginPath();
        contorno(el.pt, el.chiuso).forEach(([x, y], i) => { const [a, b] = this.aSchermo(x, y); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); });
        if (el.chiuso) ctx.closePath();
        ctx.stroke();
      }
    }
    if (this.sel.size) traccia([...this.sel], "#ffd400", 3, true);
    // note per l'AI: riquadro tratteggiato e segnaposto numerato (rosso aperta, verde fatta)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const n of this.note) {
      const fatta = n.stato === "fatta", ev = this.notaEvid === n.num;
      const col = fatta ? "#5b9f5b" : "#e0462a";
      if (n.riquadro) {
        const [a1, b1] = this.aSchermo(n.riquadro[0], n.riquadro[3]);
        const [a2, b2] = this.aSchermo(n.riquadro[2], n.riquadro[1]);
        ctx.save();
        ctx.setLineDash([8, 5]); ctx.lineWidth = ev ? 3 : 2; ctx.strokeStyle = col;
        ctx.fillStyle = fatta ? "rgba(91,159,91,.07)" : "rgba(224,70,42,.09)";
        ctx.fillRect(a1, b1, a2 - a1, b2 - b1); ctx.strokeRect(a1, b1, a2 - a1, b2 - b1);
        ctx.restore();
      }
      const [X, Y] = this.aSchermo(n.x, n.y);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(X, Y - 14, ev ? 13 : 11, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(X - 5, Y - 6); ctx.lineTo(X, Y); ctx.lineTo(X + 5, Y - 6); ctx.fill();
      if (ev) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y - 14, 13, 0, Math.PI * 2); ctx.stroke(); }
      ctx.fillStyle = "#fff"; ctx.font = "700 11px 'IBM Plex Sans', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(n.num), X, Y - 14);
      ctx.textBaseline = "alphabetic";
    }
    // misura in corso
    if (this.attivo) {
      const a = this.attivo;
      const pt = [...a.pt];
      if (this.punto && !a.conta && !a.fermo && !this.trascina) pt.push(this.punto);
      puntiDi(pt, a.chiuso && pt.length > 2, a.conta, "#ff4fd8", 2);
      // maniglie: vertici da trascinare e «+» a metà dei lati
      if (a.modificabile && a.fermo) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const n = a.pt.length, lati = a.conta ? 0 : a.chiuso && n > 2 ? n : n - 1;
        for (let i = 0; i < lati; i++) {
          const p = a.pt[i], q = a.pt[(i + 1) % n];
          const [ax, ay] = this.aSchermo(p[0], p[1]), [bx, by] = this.aSchermo(q[0], q[1]);
          if (Math.hypot(bx - ax, by - ay) < 28) continue;
          const [mx, my] = this.aSchermo(...medioLato(p, q, p[2])), ev = this.sotto?.medio === i || this.trascina?.arco === i;
          ctx.fillStyle = ev ? "#ff4fd8" : "#0F1A2E"; ctx.strokeStyle = "#ff4fd8"; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(mx, my, ev ? 6 : 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = ev ? "#fff" : "#ff4fd8"; ctx.beginPath();
          if (p[2]) ctx.arc(mx, my + 3, 3.5, Math.PI * 1.15, Math.PI * 1.85); // lato ad arco: maniglia della curvatura
          else { ctx.moveTo(mx - 3, my); ctx.lineTo(mx + 3, my); ctx.moveTo(mx, my - 3); ctx.lineTo(mx, my + 3); }
          ctx.stroke();
        }
        a.pt.forEach(([x, y], i) => {
          const [sx, sy] = this.aSchermo(x, y), ev = this.sotto?.vertice === i || this.trascina?.i === i;
          const r = ev ? 6 : 4.5;
          ctx.fillStyle = ev ? "#ff4fd8" : "#fff"; ctx.strokeStyle = "#ff4fd8"; ctx.lineWidth = 1.6;
          ctx.fillRect(sx - r, sy - r, 2 * r, 2 * r); ctx.strokeRect(sx - r, sy - r, 2 * r, 2 * r);
        });
      }
    }
    // aggancio (con il nome) e orto
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.snap && this.strumento !== "sel" && this.strumento !== "mano") {
      const [a, b] = this.aSchermo(...this.snap.p);
      ctx.strokeStyle = "#5dff7a"; ctx.lineWidth = 1.6;
      const t = this.snap.tipo;
      ctx.beginPath();
      if (t === "fine" || t === "vertice") ctx.rect(a - 6, b - 6, 12, 12);
      else if (t === "inter") { ctx.moveTo(a - 6, b - 6); ctx.lineTo(a + 6, b + 6); ctx.moveTo(a + 6, b - 6); ctx.lineTo(a - 6, b + 6); }
      else if (t === "vicino") { ctx.moveTo(a - 6, b - 6); ctx.lineTo(a + 6, b - 6); ctx.lineTo(a - 6, b + 6); ctx.lineTo(a + 6, b + 6); ctx.closePath(); }
      else { ctx.moveTo(a, b - 7); ctx.lineTo(a + 7, b + 6); ctx.lineTo(a - 7, b + 6); ctx.closePath(); }
      ctx.stroke();
    }
    if ((this.snap || this.orto) && this.punto && this.strumento !== "sel" && this.strumento !== "mano") {
      const [a, b] = this.aSchermo(...this.punto);
      const testo = [this.snap && NOMI_AGGANCIO[this.snap.tipo], this.orto && "orto"].filter(Boolean).join(" · ");
      ctx.font = "600 10.5px 'IBM Plex Sans', sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      const w = ctx.measureText(testo).width + 8;
      ctx.fillStyle = "rgba(15,26,46,.85)"; ctx.fillRect(a + 10, b + 9, w, 16);
      ctx.fillStyle = "#5dff7a"; ctx.fillText(testo, a + 14, b + 17);
      ctx.textBaseline = "alphabetic";
    }
    if (this.box && this.strumento === "nota") {
      const [a, b] = this.box;
      ctx.save(); ctx.setLineDash([8, 5]); ctx.lineWidth = 2; ctx.strokeStyle = "#e0462a"; ctx.fillStyle = "rgba(224,70,42,.09)";
      ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      ctx.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      ctx.restore();
    } else if (this.box) {
      const [a, b] = this.box;
      const cross = b[0] < a[0];
      ctx.strokeStyle = cross ? "#5dff7a" : "#5ab4ff";
      ctx.fillStyle = cross ? "rgba(93,255,122,.08)" : "rgba(90,180,255,.08)";
      ctx.setLineDash(cross ? [5, 4] : []);
      ctx.lineWidth = 1;
      ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      ctx.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      ctx.setLineDash([]);
    }
  }

  _on() {
    const cv = this.cv;
    let giu = null, pan = null, mosso = false;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const puntatori = new Map();
    let pinch = null;
    const down = (e) => {
      cv.setPointerCapture(e.pointerId);
      puntatori.set(e.pointerId, pos(e));
      if (puntatori.size === 2) {
        const [a, b] = [...puntatori.values()];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: this.s, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], tx: this.tx, ty: this.ty };
        giu = null; pan = null; this.box = null;
        return;
      }
      const p = pos(e);
      mosso = false;
      // maniglie della misura: tasto destro su un vertice lo toglie, il sinistro può trascinarlo
      // durante il disegno il tasto destro chiude la misura (se lo si trascina, sposta la vista come sempre)
      const disegnando = this.attivo?.modificabile && !this.attivo.fermo && this.attivo.pt.length > 0;
      if (this.strumento !== "mano" && !this.spazio && this.attivo?.modificabile && !(disegnando && e.button === 2)) {
        const vi = this.verticeSotto(...p);
        if (e.button === 2 && vi != null) { this.cb.onTogliVertice?.(vi, !!this.attivo.fermo); e.preventDefault(); return; }
        const mi = vi == null ? this.medioSotto(...p) : null;
        // tasto destro sul «+»: lato ad arco (verso l'esterno della figura), di nuovo per raddrizzarlo
        if (e.button === 2 && mi != null) { this._arcoLato(mi); e.preventDefault(); return; }
        if (e.button === 0 && (vi != null || mi != null)) { giu = { p, vertice: vi, medio: mi, curva: mi != null && (!!this.attivo.pt[mi][2] || e.ctrlKey || e.metaKey) }; return; }
      }
      if (e.button === 1 || e.button === 2 || this.strumento === "mano" || this.spazio || (e.pointerType === "touch" && this.strumento === "sel")) {
        pan = { p, tx: this.tx, ty: this.ty, chiudi: disegnando && e.button === 2 };
        cv.style.cursor = "grabbing";
        e.preventDefault();
        if (e.pointerType !== "touch") return;
      }
      giu = { p, shift: e.shiftKey || e.ctrlKey || e.metaKey, touch: e.pointerType === "touch" };
    };
    const move = (e) => {
      const p = pos(e);
      if (puntatori.has(e.pointerId)) puntatori.set(e.pointerId, p);
      if (pinch && puntatori.size === 2) {
        const [a, b] = [...puntatori.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const k = d / pinch.d;
        const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        this.s = pinch.s * k;
        this.tx = c[0] - (pinch.c[0] - pinch.tx) * k;
        this.ty = c[1] - (pinch.c[1] - pinch.ty) * k;
        this._mossa = performance.now();
        this.disegna();
        return;
      }
      if (giu && (giu.vertice != null || giu.medio != null) && this.attivo) {
        if (!this.trascina && Math.hypot(p[0] - giu.p[0], p[1] - giu.p[1]) > 3) {
          mosso = true;
          let pt = this.attivo.pt, i = giu.vertice;
          if (giu.curva) this.trascina = { arco: giu.medio };
          else {
            if (i == null) { i = giu.medio + 1; pt = [...pt.slice(0, i), [pt[giu.medio][0], pt[giu.medio][1]], ...pt.slice(i)]; }
            this.attivo = { ...this.attivo, pt };
            this.trascina = { i };
          }
        }
        if (this.trascina) {
          const r = this._punto(...p, e);
          this.snap = r.snap; this.orto = r.orto; this.punto = r.p; this.cursore = this.aMondo(...p);
          const pt = this.attivo.pt.slice();
          const t = this.trascina;
          if (t.arco != null) {
            const a = pt[t.arco], q = pt[(t.arco + 1) % pt.length];
            const b = bulgeDaPunto(a, q, r.p);
            pt[t.arco] = b ? [a[0], a[1], b] : [a[0], a[1]];
          } else pt[t.i] = pt[t.i][2] ? [r.p[0], r.p[1], pt[t.i][2]] : r.p;
          this.attivo = { ...this.attivo, pt };
          this.cb.onVertici?.(pt, !!this.attivo.fermo);
          this.cb.onMove?.(r.p);
          this.disegna();
          return;
        }
      }
      if (pan) {
        if (Math.hypot(p[0] - pan.p[0], p[1] - pan.p[1]) > 3) mosso = true;
        this.tx = pan.tx + p[0] - pan.p[0]; this.ty = pan.ty + p[1] - pan.p[1];
        this._mossa = performance.now();
        this.disegna();
        return;
      }
      this.cursore = this.aMondo(...p);
      if (this.strumento !== "sel" && this.strumento !== "mano") {
        const r = this._punto(...p, e);
        this.snap = r.snap; this.orto = r.orto; this.punto = r.p;
      } else { this.snap = null; this.orto = false; this.punto = null; }
      // maniglia sotto il cursore (evidenziata, con il cursore adatto)
      const vi = this.verticeSotto(...p), mi = vi == null ? this.medioSotto(...p) : null;
      const sotto = vi != null ? { vertice: vi } : mi != null ? { medio: mi } : null;
      if (JSON.stringify(sotto) !== JSON.stringify(this.sotto)) {
        this.sotto = sotto;
        if (!this.spazio && this.strumento !== "mano") this.cv.style.cursor = vi != null ? "move" : mi != null ? "copy" : "crosshair";
      }
      if (giu && (this.strumento === "sel" || this.strumento === "nota")) {
        if (Math.hypot(p[0] - giu.p[0], p[1] - giu.p[1]) > 5) {
          mosso = true;
          // nel riquadro di una nota gli angoli si agganciano ai vertici del disegno
          const ag = (q) => { if (this.strumento !== "nota" || e.altKey) return q; const sn = this.agganci(...q); return sn ? this.aSchermo(...sn.p) : q; };
          this.box = [giu.pa ?? (giu.pa = ag(giu.p)), ag(p)];
        }
      }
      this.cb.onMove?.(this.punto ?? this.cursore);
      this.disegna();
    };
    const up = (e) => {
      puntatori.delete(e.pointerId);
      if (pinch) { if (puntatori.size < 2) pinch = null; giu = null; pan = null; return; }
      const p = pos(e);
      if (pan) {
        const chiudi = pan.chiudi && !mosso;
        pan = null;
        cv.style.cursor = this.strumento === "mano" ? "grab" : "crosshair";
        if (chiudi) { giu = null; this.cb.onFine?.(); return; }
        if (mosso || e.pointerType !== "touch") { giu = null; this.cb.onVista?.(); return; }
      }
      if (!giu) return;
      const g = giu; giu = null;
      if (this.trascina) { this.trascina = null; this.snap = null; this.orto = false; this.disegna(); this.cb.onFineModifica?.(); return; }
      // clic su una maniglia senza trascinare: sulla misura chiusa non fa nulla, durante il disegno aggiunge il punto
      if ((g.vertice != null || g.medio != null) && this.attivo?.fermo) return;
      if (this.box && this.strumento === "nota") {
        const [a, b] = this.box;
        this.box = null;
        const [x0, y0] = this.aMondo(Math.min(a[0], b[0]), Math.max(a[1], b[1]));
        const [x1, y1] = this.aMondo(Math.max(a[0], b[0]), Math.min(a[1], b[1]));
        this.cb.onNota?.({ x: x0, y: y1, riquadro: [x0, y0, x1, y1] });
        this.disegna();
        return;
      }
      if (this.box) {
        const [a, b] = this.box;
        this.box = null;
        this.cb.onBox?.(this.nelRiquadro(a, b, b[0] < a[0]), g.shift);
        this.disegna();
        return;
      }
      if (mosso) return;
      const ns = this.notaSotto(...p);
      if (ns != null && this.strumento !== "mano") { this.cb.onClickNota?.(ns); return; }
      if (this.strumento === "nota") {
        const h = this.colpisci(...p);
        const sn = e.altKey ? null : this.agganci(...p);
        const [x, y] = sn ? sn.p : this.aMondo(...p);
        this.cb.onNota?.({ x, y, h: h != null ? [h] : [] });
      } else if (this.strumento === "sel") {
        // prima le linee disegnate qui, poi il disegno
        const el = g.shift ? null : this.elementoSotto(...p);
        if (el != null) this.cb.onClickElemento?.(el);
        else this.cb.onClick?.(this.colpisci(...p), g.shift);
      }
      else if (this.strumento !== "mano") {
        this.cb.onPunto?.(this._punto(...p, e).p);
      }
    };
    const wheel = (e) => {
      e.preventDefault();
      const p = pos(e);
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.5 && e.deltaMode === 0 && Math.abs(e.deltaY) < 40 && Math.abs(e.deltaX) > 0) {
        this.tx -= e.deltaX; this.ty -= e.deltaY; this._mossa = performance.now(); this.disegna(); return;
      }
      const k = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.01 : 0.0015));
      this.tx = p[0] - (p[0] - this.tx) * k;
      this.ty = p[1] - (p[1] - this.ty) * k;
      this.s *= k;
      this._mossa = performance.now();
      this.disegna();
    };
    const dbl = (e) => {
      if (this.strumento === "mano" || this.strumento === "nota") return;
      // doppio clic su un vertice della misura chiusa (o dell'elemento selezionato): lo toglie
      const vi = this.attivo?.fermo ? this.verticeSotto(...pos(e)) : null;
      if (vi != null) { e.preventDefault(); this.cb.onTogliVertice?.(vi, true); return; }
      if (this.strumento === "sel") return;
      e.preventDefault();
      this.cb.onFine?.();
    };
    const leave = () => { this.cursore = null; this.snap = null; this.punto = null; this.orto = false; this.sotto = null; this.cb.onMove?.(null); this.disegna(); };
    const kd = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.code === "Space" && this._sopra) { this.spazio = true; e.preventDefault(); }
      // Canc sul vertice sotto il cursore lo toglie
      if (e.key === "Delete" && this._sopra && this.sotto?.vertice != null && this.attivo?.modificabile) { e.preventDefault(); this.cb.onTogliVertice?.(this.sotto.vertice, !!this.attivo.fermo); }
    };
    const ku = (e) => { if (e.code === "Space") this.spazio = false; };
    const enter = () => (this._sopra = true);
    const ctxm = (e) => e.preventDefault();
    const W = this.win;
    const ro = new W.ResizeObserver(() => {
      const r = cv.getBoundingClientRect();
      if ((!this.W || !this.H) && r.width && r.height && this.m) { this.W = r.width; this.H = r.height; this.estensione(); }
      else this.disegna();
    });
    ro.observe(cv);
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);
    cv.addEventListener("wheel", wheel, { passive: false });
    cv.addEventListener("dblclick", dbl);
    cv.addEventListener("pointerleave", (e) => { this._sopra = false; leave(e); });
    cv.addEventListener("pointerenter", enter);
    cv.addEventListener("contextmenu", ctxm);
    W.addEventListener("keydown", kd);
    W.addEventListener("keyup", ku);
    this._off = () => {
      ro.disconnect();
      W.removeEventListener("keydown", kd);
      W.removeEventListener("keyup", ku);
    };
  }
}
