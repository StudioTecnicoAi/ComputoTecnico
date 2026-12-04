// Calcoli sul modello del disegno (senza interfaccia): usati dal pannello Disegno, dagli strumenti per l'AI
// e dal server online.
export const UNITA = { 0: ["senza unità", null], 1: ["pollici", 0.0254], 2: ["piedi", 0.3048], 4: ["mm", 0.001], 5: ["cm", 0.01], 6: ["m", 1], 14: ["dm", 0.1] };
export const SCELTE_UNITA = [["mm", 0.001], ["cm", 0.01], ["dm", 0.1], ["m", 1], ["pollici", 0.0254], ["piedi", 0.3048]];

export const lunghezzaPunti = (pt, chiuso) => {
  let L = 0;
  for (let i = 1; i < pt.length; i++) L += Math.hypot(pt[i][0] - pt[i - 1][0], pt[i][1] - pt[i - 1][1]);
  if (chiuso && pt.length > 2) L += Math.hypot(pt[0][0] - pt.at(-1)[0], pt[0][1] - pt.at(-1)[1]);
  return L;
};
export const areaPunti = (pt) => {
  let A = 0;
  for (let i = 0, j = pt.length - 1; i < pt.length; j = i++) A += (pt[j][0] + pt[i][0]) * (pt[j][1] - pt[i][1]);
  return Math.abs(A / 2);
};
// fattore metri per unità di disegno, dedotto se il file non lo dice
export function fattoreIniziale(m) {
  const u = UNITA[m.unita]?.[1];
  if (u) return u;
  const w = Math.max(m.ext[2] - m.ext[0], m.ext[3] - m.ext[1]);
  return w > 2000 ? 0.001 : w > 300 ? 0.01 : 1;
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
