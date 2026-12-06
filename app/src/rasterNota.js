// Immagine PNG della zona di una nota disegnata SENZA canvas: per il server online (Cloudflare Workers), dove non
// c'è un browser. Stessa inquadratura, colori e legenda di immagineZona.js (programma desktop): linee con
// antialiasing, retini e riempimenti semitrasparenti, testi con un carattere a tratto singolo, barra di scala.
// Il PNG si comprime con CompressionStream («deflate» = zlib), presente nei Workers, in Node e nei browser.
import { bbEnt } from "./misureDisegno.js";
import { zonaDellaNota } from "./immagineZona.js";
import { GLIFI } from "./fontHershey.js";

const SFONDO = [0x0f, 0x1a, 0x2e];
const ROSSO = [0xe0, 0x46, 0x2a];
const GIALLO = [0xff, 0xd4, 0x00];
const BIANCO = [0xff, 0xff, 0xff];

function rgb(c) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(c || ""));
  if (!m) return [0xe8, 0xe8, 0xe8];
  const n = parseInt(m[1], 16);
  const v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return v[0] + v[1] + v[2] === 0 ? [0xe8, 0xe8, 0xe8] : v; // nero su fondo scuro: grigio chiaro, come a schermo
}

class Tela {
  constructor(W, H) {
    this.W = W; this.H = H;
    this.px = new Uint8Array(W * H * 3);
    for (let i = 0; i < W * H; i++) this.px.set(SFONDO, i * 3);
  }
  punto(x, y, c, a) {
    if (x < 0 || y < 0 || x >= this.W || y >= this.H || a <= 0) return;
    const i = ((y | 0) * this.W + (x | 0)) * 3, p = this.px;
    if (a >= 1) { p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; return; }
    p[i] += (c[0] - p[i]) * a; p[i + 1] += (c[1] - p[i + 1]) * a; p[i + 2] += (c[2] - p[i + 2]) * a;
  }
  // linea con antialiasing (Xiaolin Wu); spessore > 1.5 con più linee affiancate
  linea(x0, y0, x1, y1, c, spessore = 1, alfa = 1) {
    if (![x0, y0, x1, y1].every(Number.isFinite)) return;
    if (spessore > 1.5) {
      const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
      const n = Math.round(spessore);
      for (let k = 0; k < n; k++) { const o = k - (n - 1) / 2; this.linea(x0 + nx * o, y0 + ny * o, x1 + nx * o, y1 + ny * o, c, 1, alfa); }
      return;
    }
    // ritaglio grossolano: fuori dall'immagine non si disegna
    if ((x0 < -2 && x1 < -2) || (y0 < -2 && y1 < -2) || (x0 > this.W + 2 && x1 > this.W + 2) || (y0 > this.H + 2 && y1 > this.H + 2)) return;
    const ripida = Math.abs(y1 - y0) > Math.abs(x1 - x0);
    if (ripida) { [x0, y0] = [y0, x0]; [x1, y1] = [y1, x1]; }
    if (x0 > x1) { [x0, x1] = [x1, x0]; [y0, y1] = [y1, y0]; }
    const dx = x1 - x0, g = dx ? (y1 - y0) / dx : 1;
    const lim = ripida ? this.H : this.W;
    const xa = Math.max(Math.round(x0), -1), xb = Math.min(Math.round(x1), lim + 1);
    let y = y0 + g * (xa - x0);
    for (let x = xa; x <= xb; x++, y += g) {
      const yi = Math.floor(y), f = y - yi;
      if (ripida) { this.punto(yi, x, c, (1 - f) * alfa); this.punto(yi + 1, x, c, f * alfa); }
      else { this.punto(x, yi, c, (1 - f) * alfa); this.punto(x, yi + 1, c, f * alfa); }
    }
  }
  // poligoni (anche con buchi) riempiti pari-dispari, semitrasparenti
  riempi(anelli, c, alfa) {
    let y0 = Infinity, y1 = -Infinity;
    for (const a of anelli) for (let i = 1; i < a.length; i += 2) { if (a[i] < y0) y0 = a[i]; if (a[i] > y1) y1 = a[i]; }
    y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(this.H - 1, Math.ceil(y1));
    const xs = [];
    for (let y = y0; y <= y1; y++) {
      const yc = y + 0.5;
      xs.length = 0;
      for (const a of anelli) {
        const n = a.length / 2;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const ay = a[2 * i + 1], by = a[2 * j + 1];
          if ((ay > yc) !== (by > yc)) xs.push(a[2 * i] + ((yc - ay) * (a[2 * j] - a[2 * i])) / (by - ay));
        }
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(0, Math.round(xs[k])), xb = Math.min(this.W - 1, Math.round(xs[k + 1]) - 1);
        for (let x = xa; x <= xb; x++) this.punto(x, y, c, alfa);
      }
    }
  }
  rettangolo(x, y, w, h, c, alfa) {
    for (let j = Math.max(0, Math.floor(y)); j < Math.min(this.H, Math.ceil(y + h)); j++)
      for (let i = Math.max(0, Math.floor(x)); i < Math.min(this.W, Math.ceil(x + w)); i++) this.punto(i, j, c, alfa);
  }
  // testo con il carattere a tratto singolo: (x, y) = punto di inserimento, h = altezza delle maiuscole in pixel
  testo(s, x, y, h, rot, al, va, c) {
    const k = h / 21;
    const righe = String(s).split("\n");
    const cos = Math.cos(-rot), sin = Math.sin(-rot);
    righe.forEach((riga, nr) => {
      const testo = riga.normalize("NFD").replace(/[̀-ͯ]/g, "");
      const larg = [...testo].reduce((L, ch) => L + 2 * (GLIFI[ch.charCodeAt(0) - 33]?.[0] ?? 4), 0) * k;
      let ox = al === 1 ? -larg / 2 : al === 2 ? -larg : 0;
      const oy = (va === "t" ? h : va === "m" ? h / 2 : 0) + nr * h * 1.5 - (va === "b" || !va ? (righe.length - 1) * h * 1.5 : 0);
      for (const ch of testo) {
        const g = GLIFI[ch.charCodeAt(0) - 33];
        if (!g) { ox += 8 * k; continue; }
        const [mezza, d] = g;
        for (const tratto of d.split("M").filter(Boolean)) {
          const pts = tratto.replace("L", " ").trim().split(/\s+/).map((p) => p.split(",").map(Number));
          for (let i = 1; i < pts.length; i++) {
            const tr = ([px, py]) => { const lx = ox + px * k, ly = oy + (py - 22) * k; return [x + lx * cos - ly * sin, y + lx * sin + ly * cos]; };
            const [a1, b1] = tr(pts[i - 1]), [a2, b2] = tr(pts[i]);
            this.linea(a1, b1, a2, b2, c, h > 28 ? 2 : 1);
          }
        }
        ox += 2 * mezza * k;
      }
    });
  }
}

// --- PNG
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function blocco(tipo, dati) {
  const b = new Uint8Array(12 + dati.length), v = new DataView(b.buffer);
  v.setUint32(0, dati.length);
  for (let i = 0; i < 4; i++) b[4 + i] = tipo.charCodeAt(i);
  b.set(dati, 8);
  v.setUint32(8 + dati.length, crc32(b.subarray(4, 8 + dati.length)));
  return b;
}
async function zlib(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function png(t) {
  const { W, H, px } = t;
  const grezzo = new Uint8Array((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) { grezzo[y * (W * 3 + 1)] = 0; grezzo.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (W * 3 + 1) + 1); }
  const ihdr = new Uint8Array(13), v = new DataView(ihdr.buffer);
  v.setUint32(0, W); v.setUint32(4, H); ihdr[8] = 8; ihdr[9] = 2; // 8 bit, RGB
  const parti = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), blocco("IHDR", ihdr), blocco("IDAT", await zlib(grezzo)), blocco("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parti.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parti) { out.set(p, o); o += p.length; }
  return out;
}
function base64(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

function barraScala(t, s, f) {
  const metriImg = (t.W / s) * f;
  const base = Math.pow(10, Math.floor(Math.log10(metriImg / 5)));
  let L = base;
  for (const k of [2, 5, 10]) if (base * k <= metriImg / 4) L = base * k;
  const px = (L / f) * s, x = 16, y = t.H - 18;
  t.rettangolo(x - 8, y - 22, px + 80, 32, SFONDO, 0.85);
  t.linea(x, y - 6, x, y, BIANCO, 2); t.linea(x, y, x + px, y, BIANCO, 2); t.linea(x + px, y, x + px, y - 6, BIANCO, 2);
  t.testo((L >= 1 ? String(L) : L.toFixed(2).replace(".", ",")) + " m", x + px + 8, y, 12, 0, 0, "b", BIANCO);
}

/**
 * m: modello del disegno; f: metri per unità; n: nota; lato: pixel del lato lungo.
 * Restituisce il PNG in base64 (senza «data:»), o null.
 */
export async function pngNota(m, f, n, { lato = 1000, evidenzia = [] } = {}) {
  if (!m?.ents?.length || !(f > 0)) return null;
  const [x0, y0, x1, y1] = zonaDellaNota(m, f, n);
  const w = x1 - x0, h = y1 - y0;
  if (!(w > 0) || !(h > 0)) return null;
  const s = lato / Math.max(w, h);
  const W = Math.max(200, Math.round(w * s)), H = Math.max(200, Math.round(h * s));
  const t = new Tela(W, H);
  const aS = (x, y) => [(x - x0) * s, (y1 - y) * s];
  const vis = m.layers.map((l) => !l.off);
  const dentroZona = (b) => b && b[2] >= x0 && b[0] <= x1 && b[3] >= y0 && b[1] <= y1;
  const es = m.ents.filter((e) => vis[e.l] && dentroZona(bbEnt(e)));
  const colore = (e, p) => rgb(p?.c || e.c || m.layers[e.l]?.c);
  // riempimenti, poi linee, poi testi (come a schermo)
  for (const e of es) {
    const pieni = (e.p ?? []).filter((p) => p.f && p.v.length >= 6);
    if (!pieni.length) continue;
    const anelli = pieni.map((p) => { const a = new Array(p.v.length); for (let i = 0; i < p.v.length; i += 2) { const [q, r] = aS(p.v[i], p.v[i + 1]); a[i] = q; a[i + 1] = r; } return a; });
    t.riempi(anelli, colore(e, pieni[0]), e.ht === 2 ? 0.13 : 0.45);
  }
  for (const e of es) for (const p of e.p ?? []) {
    if (p.f) continue;
    const v = p.v, c = colore(e, p);
    let [pa, pb] = aS(v[0], v[1]);
    for (let i = 2; i < v.length; i += 2) { const [q, r] = aS(v[i], v[i + 1]); t.linea(pa, pb, q, r, c); pa = q; pb = r; }
    if (p.z && v.length >= 6) { const [q, r] = aS(v[0], v[1]); t.linea(pa, pb, q, r, c); }
  }
  for (const e of es) for (const tx of e.tx ?? []) {
    const hp = (tx.h ?? 0) * s;
    if (hp < 6) continue;
    const [x, y] = aS(tx.x, tx.y);
    t.testo(String(tx.s ?? "").replace(/\\[A-Za-z][^;\\]*;/g, "").replace(/[{}]/g, ""), x, y, Math.min(hp, 60), tx.r ?? 0, tx.al, tx.va, rgb(tx.c || e.c || m.layers[e.l]?.c));
  }
  // elementi indicati dalla nota in giallo
  if (evidenzia.length) {
    const sel = new Set(evidenzia.map(String));
    for (const e of es) if (sel.has(String(e.h))) for (const p of e.p ?? []) {
      const v = p.v;
      for (let i = 2; i < v.length; i += 2) { const [a, b] = aS(v[i - 2], v[i - 1]), [q, r] = aS(v[i], v[i + 1]); t.linea(a, b, q, r, GIALLO, 3); }
    }
  }
  // la nota
  if (n.riquadro) {
    const [a1, b1] = aS(n.riquadro[0], n.riquadro[3]), [a2, b2] = aS(n.riquadro[2], n.riquadro[1]);
    const tratteggio = (xa, ya, xb, yb) => {
      const L = Math.hypot(xb - xa, yb - ya), passi = Math.max(1, Math.floor(L / 16));
      for (let i = 0; i < passi; i++) { const u = i / passi, v = Math.min(1, (i + 0.62) / passi); t.linea(xa + (xb - xa) * u, ya + (yb - ya) * u, xa + (xb - xa) * v, ya + (yb - ya) * v, ROSSO, 3); }
    };
    tratteggio(a1, b1, a2, b1); tratteggio(a2, b1, a2, b2); tratteggio(a2, b2, a1, b2); tratteggio(a1, b2, a1, b1);
  } else {
    const [X, Y] = aS(n.x, n.y);
    for (let r = 0; r <= 12; r += 0.5) for (let a = 0; a < 360; a += 3) t.punto(Math.round(X + r * Math.cos((a * Math.PI) / 180)), Math.round(Y - 16 + r * Math.sin((a * Math.PI) / 180)), ROSSO, 1);
    t.riempi([[X - 6, Y - 7, X + 6, Y - 7, X, Y]], ROSSO, 1);
    t.testo(String(n.num), X, Y - 10, 11, 0, 1, "b", BIANCO);
  }
  barraScala(t, s, f);
  return base64(await png(t));
}
