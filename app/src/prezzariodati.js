// Prezzari: caricamento, ricerca e conversione in voce di computo. Senza interfaccia: si usa anche sul server (MCP online).
import { fmt } from "./calc.js";

export const PREZZARI = [];
export const TIPI = [["lavorazione", "Lavorazioni"], ["materiale", "Materiali"], ["nolo", "Noli"], ["manodopera", "Manodopera"], ["sicurezza", "Sicurezza"], ["altro", "Altro"]];

export const corto = (c) => String(c).replace(/^(VEN26-|DEI-)/, "");
export const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, " ");

// ---------- caricamento ----------
const cache = {};
export function caricaPrezzario(id, sorgente) {
  if (!cache[id]) {
    cache[id] = (async () => {
      const d = await sorgente(id);
      return prepara(d);
    })().catch((e) => { delete cache[id]; throw e; });
  }
  return cache[id];
}
function prepara(d) {
  const nodi = new Map(d.nodi);
  const figli = new Map();
  const padre = (cod) => { const i = cod.lastIndexOf("."); return i < 0 ? "" : cod.slice(0, i); };
  const aggiungi = (p, x) => { let a = figli.get(p); if (!a) figli.set(p, (a = [])); a.push(x); };
  for (const [cod, , sopra] of d.nodi) { const p = sopra ?? padre(cod); aggiungi(nodi.has(p) ? p : "", { n: cod }); }
  const voci = d.voci.map((v, i) => ({ i, codice: v[0], breve: v[1], padre: v[2], um: v[3], prezzo: v[4], tipo: v[5], capitolo: v[6], sg: v[7], est: v[8] || "" }));
  for (const v of voci) aggiungi(nodi.has(v.padre) ? v.padre : padre(v.codice), { v: v.i });
  // testo per la ricerca: codice, breve, titolo del padre, capitolo; il testo lungo del padre si cerca a parte
  const idx = voci.map((v) => norm(v.codice + " " + v.breve + " " + (d.testi[v.padre]?.[0] ?? "") + " " + (nodi.get(v.padre) ?? "") + " " + v.capitolo));
  const idxEst = voci.map((v) => (v.est ? norm(v.est) : ""));
  const testiN = new Map(Object.entries(d.testi).map(([k, t]) => [k, norm(t[1])]));
  return { ...d, nodi, figli, vociArr: voci, idx, idxEst, testiN };
}
// Prezzari pubblicati «a indice» (online, per l'AI): i testi lunghi stanno in parti per capitolo
// e si caricano solo quando servono. Per gli altri prezzari non fa nulla.
export const chiaveCapitolo = (v) => String(v.padre || v.codice || "").split(".")[0] || "_";
export async function completaVoce(p, v) {
  if (typeof p.completa === "function") await p.completa(v);
}

export function descrizioneCompleta(p, v) {
  if (v.est) return v.est.trim();
  const [tit, testo] = p.testi[v.padre] ?? ["", ""];
  // i capitoli dei prezzari importati servono solo all'elenco; «VOCI» era il capitolo di comodo delle importazioni fino alla 0.1.12
  const nodo = p.nodi.get(v.padre) || "";
  const soloElenco = p.capitoli?.includes(v.padre) || (nodo === "VOCI" && /^C\d{3}$/.test(v.padre));
  const titolo = tit || (soloElenco ? "" : nodo);
  const parti = [];
  const nt = norm(testo);
  if (titolo && !nt.startsWith(norm(titolo).slice(0, 25))) parti.push(titolo);
  if (testo) parti.push(testo);
  const tutto = norm(parti.join(" "));
  if (v.breve && !tutto.includes(norm(v.breve))) parti.push((parti.length ? "– " : "") + v.breve);
  return parti.join("\n").replace(/[ \t]+/g, " ").trim() || v.breve;
}
export function cerca(p, q, { tipo, max = 150 } = {}) {
  const tok = norm(q).split(/\s+/).filter((t) => t.length > 0);
  if (!tok.length) return [];
  const out = [];
  for (let i = 0; i < p.vociArr.length; i++) {
    const v = p.vociArr[i];
    if (tipo && v.tipo !== tipo) continue;
    const s = p.idx[i];
    let ok = true, punti = 0;
    for (const t of tok) {
      if (s.includes(t)) { punti += 3; continue; }
      if (p.idxEst[i] && p.idxEst[i].includes(t)) { punti += 1; continue; }
      const tt = p.testiN.get(v.padre);
      if (tt && tt.includes(t)) { punti += 1; continue; }
      ok = false; break;
    }
    if (!ok) continue;
    if (norm(v.codice).startsWith(tok[0])) punti += 5;
    if (v.tipo === "lavorazione") punti += 1;
    out.push([punti, i]);
  }
  out.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  return out.slice(0, max).map(([, i]) => p.vociArr[i]);
}
// voce del computo pronta da inserire
export function voceDaPrezzario(p, v) {
  return {
    tariffa: v.codice,
    descrizione: descrizioneCompleta(p, v),
    um: v.um === "%" ? "" : v.um,
    prezzo: v.um === "%" ? null : v.prezzo,
    rif_prezzario: { id: p.id, nome: [p.ente, p.anno].filter(Boolean).join(" ") || p.nome || p.id, codice: v.codice },
  };
}

// ---------- pannello ----------
