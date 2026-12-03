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

