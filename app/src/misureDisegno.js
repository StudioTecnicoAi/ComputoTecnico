// Calcoli sul modello del disegno (senza interfaccia): usati dal pannello Disegno, dagli strumenti per l'AI
// e dal server online.
export const UNITA = { 0: ["senza unità", null], 1: ["pollici", 0.0254], 2: ["piedi", 0.3048], 4: ["mm", 0.001], 5: ["cm", 0.01], 6: ["m", 1], 14: ["dm", 0.1] };
export const SCELTE_UNITA = [["mm", 0.001], ["cm", 0.01], ["dm", 0.1], ["m", 1], ["pollici", 0.0254], ["piedi", 0.3048]];

// Punti di una misura: [x, y] oppure [x, y, b], dove b è il «bulge» del lato che parte da quel vertice
// (come nelle polilinee DXF): 0 o assente = lato dritto, b = tan(angolo dell'arco / 4), positivo = arco
// in senso antiorario (cade a destra andando dal vertice al successivo).
const MAX_BULGE = 20;
// lunghezza di un lato con bulge b tra due punti
function lunghezzaLato(a, q, b) {
  const c = Math.hypot(q[0] - a[0], q[1] - a[1]);
  if (!b || !c) return c;
  const t = 4 * Math.atan(Math.abs(b)); // angolo al centro
  return (t * c) / (2 * Math.sin(t / 2));
}
// area (con segno) tra la corda e l'arco
function areaSegmento(a, q, b) {
  if (!b) return 0;
  const c = Math.hypot(q[0] - a[0], q[1] - a[1]);
  const t = 4 * Math.atan(Math.abs(b));
  const r = c / (2 * Math.sin(t / 2));
  return Math.sign(b) * ((t - Math.sin(t)) * r * r) / 2;
}
export const lunghezzaPunti = (pt, chiuso) => {
  let L = 0;
  for (let i = 1; i < pt.length; i++) L += lunghezzaLato(pt[i - 1], pt[i], pt[i - 1][2]);
  if (chiuso && pt.length > 2) L += lunghezzaLato(pt.at(-1), pt[0], pt.at(-1)[2]);
  return L;
};
export const areaPunti = (pt) => {
  let A = 0, S = 0;
  for (let i = 0, j = pt.length - 1; i < pt.length; j = i++) {
    A += (pt[j][0] + pt[i][0]) * (pt[i][1] - pt[j][1]);
    S += areaSegmento(pt[j], pt[i], pt[j][2]);
  }
  return Math.abs(A / 2 + S);
};
// punto a metà dell'arco (o del lato dritto)
export function medioLato(a, q, b) {
  const mx = (a[0] + q[0]) / 2, my = (a[1] + q[1]) / 2;
  if (!b) return [mx, my];
  return [mx + ((q[1] - a[1]) * b) / 2, my - ((q[0] - a[0]) * b) / 2];
}
// bulge dell'arco che passa per i due vertici con la freccia fino al punto p (proiettato sull'asse della corda)
export function bulgeDaPunto(a, q, p) {
  const dx = q[0] - a[0], dy = q[1] - a[1], c = Math.hypot(dx, dy);
  if (!c) return 0;
  const h = ((p[0] - (a[0] + q[0]) / 2) * dy - (p[1] - (a[1] + q[1]) / 2) * dx) / c; // freccia, positiva a destra
  const b = (2 * h) / c;
  return Math.abs(b) < 1e-4 ? 0 : Math.max(-MAX_BULGE, Math.min(MAX_BULGE, b));
}
// punti intermedi dell'arco da a a q (esclusi gli estremi), per disegnarlo
export function puntiArco(a, q, b, n) {
  if (!b) return [];
  const t = 4 * Math.atan(b); // con segno: positivo = antiorario
  const dx = q[0] - a[0], dy = q[1] - a[1], c = Math.hypot(dx, dy);
  if (!c) return [];
  const r = c / (2 * Math.sin(t / 2)); // con segno
  // centro: dal punto medio verso sinistra della corda di r·cos(t/2)
  const d = r * Math.cos(t / 2);
  const cx = (a[0] + q[0]) / 2 - (dy / c) * d, cy = (a[1] + q[1]) / 2 + (dx / c) * d;
  const a0 = Math.atan2(a[1] - cy, a[0] - cx);
  const R = Math.hypot(a[0] - cx, a[1] - cy);
  const k = n ?? Math.max(8, Math.min(64, Math.ceil(Math.abs(t) * 12)));
  const out = [];
  for (let i = 1; i < k; i++) { const u = a0 + (t * i) / k; out.push([cx + R * Math.cos(u), cy + R * Math.sin(u)]); }
  return out;
}
// contorno da disegnare: i vertici con i punti degli archi in mezzo
export function contorno(pt, chiuso) {
  const out = [];
  pt.forEach((p, i) => {
    out.push([p[0], p[1]]);
    const q = pt[i + 1] ?? (chiuso && pt.length > 2 ? pt[0] : null);
    if (q && p[2]) out.push(...puntiArco(p, q, p[2]));
  });
  return out;
}
// fattore metri per unità di disegno, dedotto se il file non lo dice
// Le unità dichiarate nel file (INSUNITS) spesso sono sbagliate: molti disegni italiani sono fatti in metri
// su modelli impostati in mm. Prima si guarda cosa dice il disegno stesso (stimaScala), poi il file,
// poi l'ingombro.
export function fattoreIniziale(m) {
  const s = stimaScala(m);
  if (s) return s.f;
  const u = UNITA[m.unita]?.[1];
  if (u) return u;
  const w = Math.max(m.ext[2] - m.ext[0], m.ext[3] - m.ext[1]);
  return w > 2000 ? 0.001 : w > 300 ? 0.01 : 1;
}

// metri per unità dedotti dal contenuto del disegno:
// - quote con il valore scritto in metri con decimali (es. «4.85»): valore / misura grezza della quota;
// - superfici scritte dentro una figura chiusa (es. «CAMERA 15.37 mq»): √(mq / area grezza).
// Ogni indizio vota la scala standard più vicina (mm, cm, dm, m, pollici, piedi); serve una maggioranza chiara.
// Restituisce { f, unita, voti, indizi, fonte } oppure null se il disegno non dice abbastanza.
const SCALE_STD = [[0.001, "mm"], [0.01, "cm"], [0.1, "dm"], [1, "m"], [0.0254, "pollici"], [0.3048, "piedi"]];
const pulisciTesto = (s) => String(s ?? "").replace(/\\[A-Za-z][^;\\]*;/g, " ").replace(/\\P/g, " ").replace(/[{}]/g, "").replace(/%%[A-Za-z]/g, "").replace(/\s+/g, " ").trim();
const numeroIt = (s) => parseFloat(String(s).replace(",", "."));
function vota(voti, r, fonte) {
  if (!(r > 0) || !isFinite(r)) return;
  let best = null, err = Infinity;
  for (const [f, n] of SCALE_STD) { const e = Math.abs(Math.log(r / f)); if (e < err) { err = e; best = [f, n]; } }
  if (err > Math.log(1.08)) return; // più dell'8% di scarto: indizio non affidabile (testo sbagliato, quota modificata)
  const k = best[1];
  const v = voti.get(k) ?? { f: best[0], unita: k, n: 0, fonti: new Set() };
  v.n++; v.fonti.add(fonte);
  voti.set(k, v);
}
const cacheScala = new WeakMap();
export function stimaScala(m) {
  if (!m?.ents?.length) return null;
  if (!cacheScala.has(m)) cacheScala.set(m, calcolaScala(m));
  return cacheScala.get(m);
}
function calcolaScala(m) {
  const voti = new Map();
  let indizi = 0;
  // quote: il testo scritto (dal blocco della quota) contro la misura grezza
  for (const e of m.ents) {
    if (e.t !== "DIMENSION" || !(e.mis > 0) || !e.tx?.length) continue;
    const s = pulisciTesto(e.tx.map((t) => t.s).join(" "));
    const mt = s.match(/^[^\d]*?(\d{1,3}[.,]\d{1,3})(?!\d)/); // solo valori con decimali: in metri (es. 4.85, 0,90)
    if (!mt) continue;
    const v = numeroIt(mt[1]);
    if (!(v > 0) || v > 500) continue;
    indizi++;
    vota(voti, v / e.mis, "quote");
    if (indizi > 400) break;
  }
  // superfici scritte dentro una figura chiusa
  let nSup = 0;
  for (const e of m.ents) {
    if (nSup > 60) break;
    for (const t of e.tx ?? []) {
      const s = pulisciTesto(t.s);
      const mt = s.match(/(\d+(?:[.,]\d+)?)\s*(mq|m2|m²)\b/i);
      if (!mt) continue;
      const v = numeroIt(mt[1]);
      if (!(v > 0.5) || v > 100000) continue;
      const fig = figuraSotto(m, t.x, t.y);
      if (!fig?.area) continue;
      nSup++; indizi++;
      vota(voti, Math.sqrt(v / fig.area), "superfici");
    }
  }
  const tot = [...voti.values()].reduce((a, v) => a + v.n, 0);
  if (tot < 3) return null;
  const top = [...voti.values()].sort((a, b) => b.n - a.n)[0];
  if (top.n < tot * 0.6) return null;
  return { f: top.f, unita: top.unita, voti: top.n, indizi, fonte: [...top.fonti].join(" e ") };
}
// avviso se la scala in uso non torna con quello che dice il disegno (per l'AI e il pannello)
export function controllaScala(m, f) {
  const s = stimaScala(m);
  if (!s || Math.abs(Math.log(f / s.f)) < Math.log(1.08)) return null;
  return { metri_per_unita_suggeriti: s.f, unita_suggerita: s.unita, indizi: s.voti + " " + s.fonte + " del disegno" };
}
// valore grezzo (unità disegno) di una misura collegata, ricalcolato sul modello
export function grezzoDa(m, dwg) {
  if (dwg.pt) return dwg.k === "area" ? areaPunti(dwg.pt) : dwg.k === "n" ? dwg.pt.length : lunghezzaPunti(dwg.pt, false);
  let hs = dwg.h ?? [];
  if (dwg.regola && m) hs = applicaRegola(m, dwg.regola);
  if (!m) return null;
  const idx = new Map(m.ents.map((e) => [e.h, e]));
  let v = 0, trovati = 0;
  for (const h of hs) {
    const e = idx.get(h);
    if (!e) continue;
    trovati++;
    v += dwg.k === "len" ? e.len ?? 0 : dwg.k === "area" ? e.area ?? 0 : 1;
  }
  return { v, trovati, hs };
}
export function applicaRegola(m, r) {
  if (r.tipo === "blocco") return m.ents.filter((e) => e.blk === r.nome && (!r.layer || m.layers[e.l]?.n === r.layer)).map((e) => e.h);
  if (r.tipo === "layer") {
    const ls = new Set(r.layers);
    return m.ents.filter((e) => ls.has(m.layers[e.l]?.n) && (!r.tipi || r.tipi.includes(e.t))).map((e) => e.h);
  }
  return [];
}


// --- note sul disegno (per l'AI): {num, testo, x, y, riquadro?:[x0,y0,x1,y1], h?:[handle], stato:"aperta"|"fatta", quando, esito?}
export function bbEnt(e) {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of e.p ?? []) for (let i = 0; i < p.v.length; i += 2) {
    const x = p.v[i], y = p.v[i + 1];
    if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
  }
  for (const t of e.tx ?? []) { b = [Math.min(b[0], t.x), Math.min(b[1], t.y), Math.max(b[2], t.x), Math.max(b[3], t.y)]; }
  return isFinite(b[0]) ? b : null;
}
// elementi interamente dentro il riquadro (con una piccola tolleranza: le linee sul bordo contano)
export function entiNelRiquadro(m, r) {
  const t = Math.max(r[2] - r[0], r[3] - r[1]) * 0.003;
  return m.ents.filter((e) => {
    const b = bbEnt(e);
    return b && b[0] >= r[0] - t && b[2] <= r[2] + t && b[1] >= r[1] - t && b[3] <= r[3] + t;
  });
}
// elementi a cui si riferisce una nota: quelli indicati, oppure quelli nel riquadro
export function entiDellaNota(m, n) {
  if (n.riquadro) return entiNelRiquadro(m, n.riquadro);
  if (n.h?.length) { const s = new Set(n.h.map(String)); return m.ents.filter((e) => s.has(String(e.h))); }
  return [];
}
// la figura chiusa più piccola che contiene il punto (es. il locale in cui è stata messa la nota)
export function figuraSotto(m, x, y) {
  let best = null, ba = Infinity;
  for (const e of m.ents) {
    if (e.area == null || e.area >= ba || !e.area) continue;
    const b = bbEnt(e);
    if (!b || x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
    if (e.p.some((p) => p.z && dentroV(x, y, p.v))) { ba = e.area; best = e; }
  }
  return best;
}
function dentroV(x, y, v) {
  let ok = false;
  const n = v.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = v[2 * i], yi = v[2 * i + 1], xj = v[2 * j], yj = v[2 * j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ok = !ok;
  }
  return ok;
}
// vertici del riquadro di una nota, come misura «a mano» collegata al disegno
export const angoliRiquadro = (r) => [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];

// --- geometria per gli strumenti di disegno (aggancio, orto, modifica dei vertici)
// punto d'incontro di due segmenti [ax,ay]-[bx,by] e [cx,cy]-[dx,dy], o null se non si toccano
export function intersezioneSegmenti(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12 * (Math.hypot(rx, ry) * Math.hypot(sx, sy) || 1)) return null; // paralleli
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  const e = 1e-9;
  if (t < -e || t > 1 + e || u < -e || u > 1 + e) return null;
  return [ax + t * rx, ay + t * ry];
}
// punto del segmento più vicino a [px,py]
export function piuVicinoSuSegmento(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return [ax + t * dx, ay + t * dy];
}
// orto: tratto da rif a p reso orizzontale o verticale (la direzione più vicina)
export const orto = (rif, p) => (Math.abs(p[0] - rif[0]) >= Math.abs(p[1] - rif[1]) ? [p[0], rif[1]] : [rif[0], p[1]]);
// minimo di punti perché la misura abbia senso
export const minimoPunti = (k) => (k === "area" ? 3 : k === "len" ? 2 : 1);
// toglie il vertice i se restano abbastanza punti; altrimenti restituisce i punti com'erano
// il lato che si forma unendo i due vicini torna dritto
export const togliVertice = (pt, i, k) => {
  if (!(pt.length > minimoPunti(k) && i >= 0 && i < pt.length)) return pt;
  const prima = (i - 1 + pt.length) % pt.length;
  return pt.filter((_, j) => j !== i).map((p) => (p === pt[prima] && p[2] ? [p[0], p[1]] : p));
};
// arrotonda i punti per salvarli nel computo, tenendo il bulge degli archi
export const arrotondaPunti = (pt) => pt.map(([x, y, b]) => (b ? [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4, Math.round(b * 1e6) / 1e6] : [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]));
