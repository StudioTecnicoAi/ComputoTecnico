// Importazione dei prezzari nel formato interno dell'app.
// Formato: { id, nome, ente, anno, fonte, note, nodi: [[codice, titolo]], testi: { codicePadre: [titolo, testo] },
//            voci: [[codice, breve, padre, um, prezzo, tipo, capitolo, sg, estesa]] }
// sg: 1 = prezzo comprensivo di spese generali e utile, 0 = al netto, 2 = vedi avvertenze del prezzario
import { caricaLib } from "./anteprima.jsx";

const pulisci = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const testoLungo = (s) => String(s ?? "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
export const idDa = (s) => (pulisci(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "prezzario") + "-" + Date.now().toString(36).slice(-4);
const numero = (x) => {
  if (typeof x === "number") return x;
  const t = String(x ?? "").replace(/€|\s/g, "");
  if (!t) return NaN;
  // 1.234,56 · 1234,56 · 1234.56
  return Number(/,\d{1,4}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, ""));
};

// ---------- riconoscimento del tipo di file ----------
export function tipoFile(nome) {
  if (/\.(db|sqlite|sqlite3)$/i.test(nome)) return "sqlite";
  if (/\.xml$/i.test(nome)) return "xml";
  if (/\.(xlsx|xlsm)$/i.test(nome)) return "excel";
  if (/\.(csv|txt)$/i.test(nome)) return "csv";
  if (/\.json$/i.test(nome)) return "json";
  return null;
}

// ---------- SQLite (schema: prezzario, nodo, voce) ----------
export async function leggiSqlite(buf) {
  const E = await caricaLib();
  const SQL = await E.sqlite();
  const db = new SQL.Database(new Uint8Array(buf));
  try {
    const tabelle = new Set(db.exec("select name from sqlite_master where type='table'")[0]?.values.map((r) => r[0]) ?? []);
    if (!tabelle.has("voce") || !tabelle.has("prezzario")) throw new Error("il database non ha le tabelle «prezzario» e «voce» previste");
    const righe = (sql, p = []) => {
      const st = db.prepare(sql); st.bind(p);
      const out = []; while (st.step()) out.push(st.getAsObject()); st.free();
      return out;
    };
    return righe("select * from prezzario order by id").map((pz) => {
      const nodi = tabelle.has("nodo") ? righe("select codice, titolo from nodo where prezzario_id = ? order by codice", [pz.id]).map((n) => [n.codice, n.titolo]) : [];
      const testi = {};
      const voci = righe("select * from voce where prezzario_id = ? order by id", [pz.id]).map((v) => {
        if (v.voce_codice && !testi[v.voce_codice] && (v.voce_titolo || v.voce_testo)) testi[v.voce_codice] = [v.voce_titolo ?? "", v.voce_testo ?? ""];
        const sg = v.comprende_sg_utile == null ? 1 : Number(v.comprende_sg_utile);
        return [v.codice, pulisci(v.descr_breve), v.voce_codice ?? "", v.um ?? "", Number(v.prezzo) || 0, v.tipo || "lavorazione", v.capitolo ?? "", sg, ""];
      });
      return { nome: [pz.ente, pz.anno].filter(Boolean).join(" "), ente: pz.ente ?? "", anno: pz.anno ?? "", fonte: pz.fonte ?? "", note: pz.note ?? "", nodi, testi, voci };
    });
  } finally { db.close(); }
}

// ---------- XML in formato DEI (elementi con attributi tipo="Voce", tariffa, um, prezzo) ----------
export function leggiXmlDei(testo, { sgAltri = 0 } = {}) {
  const doc = new DOMParser().parseFromString(testo, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("XML non valido");
  const r = doc.documentElement;
  const TIPO = { "Opere Compiute": "lavorazione", Materiali: "materiale", Noli: "nolo", Manodopera: "manodopera" };
  const sup = new Map(), sub = new Map(), nodi = [], voci = [];
  const figlio = (el, n) => pulisci(el.getElementsByTagName(n)[0]?.textContent ?? "");
  for (const v of r.children) {
    if (v.getAttribute("tipo") !== "Voce") continue;
    const S = figlio(v, "SuperCapitolo") || "ALTRO", B = figlio(v, "SottoCapitolo") || S;
    if (!sup.has(S)) { sup.set(S, String(sup.size + 1).padStart(2, "0")); nodi.push([sup.get(S), S]); }
    const k = S + "\u0000" + B;
    if (!sub.has(k)) { const n = [...sub.keys()].filter((x) => x.startsWith(S + "\u0000")).length + 1; sub.set(k, sup.get(S) + "." + String(n).padStart(3, "0")); nodi.push([sub.get(k), B]); }
    const cap = figlio(v, "Capitolo");
    const est = testoLungo(v.getElementsByTagName("DescrizioneEstesa")[0]?.textContent ?? "");
    voci.push([pulisci(v.getAttribute("tariffa")), figlio(v, "DescrizioneBreve"), sub.get(k), pulisci(v.getAttribute("um")), numero(v.getAttribute("prezzo")) || 0, TIPO[cap] ?? "altro", S, cap === "Opere Compiute" ? 1 : sgAltri, est]);
  }
  if (!voci.length) throw new Error("nessuna voce trovata: l'XML non sembra un prezzario DEI");
  const titolo = r.getAttribute("titolo") || "Prezzario DEI";
  return [{ nome: titolo, ente: titolo, anno: "", fonte: "", note: "", nodi, testi: {}, voci }];
}

// ---------- tabelle (Excel, CSV) ----------
export async function leggiTabelle(buf, nome) {
  if (tipoFile(nome) === "csv") {
    let t = new TextDecoder("utf-8").decode(buf);
    if (t.includes("�")) t = new TextDecoder("windows-1252").decode(buf);
    return [{ nome: "CSV", righe: csv(t) }];
  }
  const E = await caricaLib();
  return E.leggiFogli(buf);
}
function csv(t) {
  const prima = t.split(/\r?\n/, 1)[0];
  const sep = [";", "\t", ","].map((s) => [s, prima.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const out = []; let riga = [], campo = "", virg = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (virg) { if (ch === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else virg = false; } else campo += ch; continue; }
    if (ch === '"') virg = true;
    else if (ch === sep) { riga.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; riga.push(campo); out.push(riga); riga = []; campo = ""; }
    else campo += ch;
  }
  if (campo || riga.length) { riga.push(campo); out.push(riga); }
  return out.filter((r) => r.some((x) => String(x).trim()));
}

export const CAMPI_TABELLA = [
  ["codice", "Codice / tariffa", true, /^(cod|codice|tariffa|articolo|art\.?|voce|n\.? ?art)/i],
  ["breve", "Descrizione", true, /^(descr|designazione|declaratoria|denominazione|oggetto)/i],
  ["estesa", "Descrizione estesa (facoltativa)", false, /(estesa|completa|lunga|testo)/i],
  ["um", "Unità di misura", true, /^(u\.? ?m|unit|um\b|misura)/i],
  ["prezzo", "Prezzo", true, /^(prezzo|importo|euro|€|costo|valore)/i],
  ["capitolo", "Capitolo (facoltativo)", false, /^(cap|capitolo|categoria|sezione|gruppo|famiglia)/i],
];

// trova la riga d'intestazione e propone le colonne
export function proponiColonne(righe) {
  let hr = 0, meglio = -1;
  for (let i = 0; i < Math.min(30, righe.length); i++) {
    const n = CAMPI_TABELLA.filter(([, , , re]) => righe[i].some((x) => re.test(pulisci(x)))).length;
    if (n > meglio) { meglio = n; hr = i; }
  }
  const h = righe[hr] ?? [];
  const map = {};
  for (const [k, , , re] of CAMPI_TABELLA) {
    const j = h.findIndex((x, jj) => re.test(pulisci(x)) && !Object.values(map).includes(jj) && !(k === "breve" && /(estesa|completa|lunga)/i.test(x)));
    if (j >= 0) map[k] = j;
  }
  return { rigaIntestazione: meglio > 0 ? hr : -1, colonne: map };
}

export function daTabella(righe, { rigaIntestazione, colonne, nome, sg = 1 }) {
  const nodi = [], capi = new Map(), voci = [];
  for (let i = rigaIntestazione + 1; i < righe.length; i++) {
    const r = righe[i];
    const g = (k) => (colonne[k] == null ? "" : r[colonne[k]]);
    const codice = pulisci(g("codice"));
    const prezzo = numero(g("prezzo"));
    const breve = pulisci(g("breve"));
    if (!codice || !breve || isNaN(prezzo)) continue;
    const cap = pulisci(g("capitolo")) || "VOCI";
    if (!capi.has(cap)) { capi.set(cap, "C" + String(capi.size + 1).padStart(3, "0")); nodi.push([capi.get(cap), cap]); }
    voci.push([codice, breve.length > 220 ? breve.slice(0, 217) + "…" : breve, capi.get(cap), pulisci(g("um")), prezzo, "lavorazione", cap, sg, testoLungo(g("estesa")) || (breve.length > 220 ? breve : "")]);
  }
  if (!voci.length) throw new Error("nessuna voce letta: controlla le colonne scelte (servono codice, descrizione, unità di misura e prezzo)");
  return { nome, ente: nome, anno: "", fonte: "", note: sg ? "" : "Prezzi al netto di spese generali e utile", nodi, testi: {}, voci };
}

export function controllaJson(d) {
  if (!Array.isArray(d?.voci) || !Array.isArray(d?.nodi)) throw new Error("il JSON non è un prezzario di ComputoTecnico");
  return [{ ...d, testi: d.testi ?? {} }];
}

// ---------- per l'archivio online: gzip + base64 a pezzi da 240 kB ----------
export async function aPezzi(d) {
  const s = new Blob([JSON.stringify(d)]).stream().pipeThrough(new CompressionStream("gzip"));
  const u = new Uint8Array(await new Response(s).arrayBuffer());
  let b = "";
  for (let i = 0; i < u.length; i += 0x8000) b += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  const z = btoa(b), N = 240000, parti = [];
  for (let i = 0; i < z.length; i += N) parti.push(z.slice(i, i + N));
  return parti;
}
