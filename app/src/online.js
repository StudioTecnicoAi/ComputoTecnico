// Versione online (app.studiotecnico.ai): i dati stanno nell'app Base44, per utente.
// Espone a app.jsx la stessa interfaccia «window.claude.use(...)» della versione artifact
// (db a collezioni, utente, download), tradotta sulle entità Base44:
//   …/archivio/computi        → Computo
//   …/archivio/prezzari       → Prezzario      (chiave = id del prezzario)
//   …/archivio/prezzari_parti → PrezzarioParte (chiave = id-000…)
import { createClient } from "@base44/sdk";
import * as LOC from "./locale.js";
import { avvolgi } from "./recordGrandi.js";

// eslint-disable-next-line no-undef
const APP_ID = typeof __CT_APP_ID__ !== "undefined" ? __CT_APP_ID__ : "";
const CHIAVE_TOKEN = "base44_access_token";

function leggiToken() {
  const q = new URLSearchParams(location.search);
  const t = q.get("access_token");
  if (t) {
    try { localStorage.setItem(CHIAVE_TOKEN, t); } catch {}
    q.delete("access_token");
    history.replaceState(null, "", location.pathname + (q.size ? "?" + q : "") + location.hash);
    return t;
  }
  try { return localStorage.getItem(CHIAVE_TOKEN); } catch { return null; }
}

export function accedi() {
  location.href = "/login?returnTo=" + encodeURIComponent(location.pathname);
}

const ENTITA = [
  [/\/archivio\/computi$/, "Computo", false],
  [/\/archivio\/prezzari$/, "Prezzario", true],
  [/\/archivio\/prezzari_parti$/, "PrezzarioParte", true],
];
const righe = (r) => (Array.isArray(r) ? r : r?.items ?? []);
const SISTEMA = new Set(["id", "created_date", "updated_date", "created_by", "created_by_id", "is_sample"]);
const pulito = (rec) => Object.fromEntries(Object.entries(rec ?? {}).filter(([k]) => !SISTEMA.has(k)));

// chi guarda una collezione (onSnapshot) si aggiorna anche dopo le scritture fatte da questa pagina,
// senza aspettare l'avviso in tempo reale del server
const osservatori = new Map();
const avvisa = (nome) => { for (const f of osservatori.get(nome) ?? []) f(); };

function collezione(b44, percorso) {
  const voce = ENTITA.find(([re]) => re.test(percorso));
  if (!voce) throw new Error("archivio sconosciuto: " + percorso);
  const [, nome, perChiave] = voce;
  // testi lunghi compressi o a pezzi (Base44 rifiuta i campi oltre ~20.000 caratteri): vedi recordGrandi.js
  const E = avvolgi(b44.entities[nome], b44.entities.Parte);
  const trova = async (id) => {
    if (!perChiave) return E.get(id).catch((e) => (e?.status === 404 ? null : Promise.reject(e)));
    return righe(await E.filter({ chiave: id }, "-updated_date", 1))[0] ?? null;
  };
  const tutti = async () => righe(await E.list("-updated_date", 500));
  return {
    onSnapshot(cb, errore) {
      let vivo = true, t = null;
      const aggiorna = async () => {
        clearTimeout(t);
        try {
          const rs = await tutti();
          if (vivo) cb({ docs: rs.map((r) => ({ id: perChiave ? r.chiave : r.id, data: () => pulito(r) })) });
        } catch (e) { if (vivo) errore?.(e); }
        // le modifiche fatte da altri dispositivi o dall'AI arrivano in tempo reale; il controllo periodico è una riserva
        if (vivo) t = setTimeout(aggiorna, 60000);
      };
      aggiorna();
      let off = null;
      const presto = () => { clearTimeout(t); t = setTimeout(aggiorna, 300); };
      try { off = E.subscribe(presto); } catch {}
      if (!osservatori.has(nome)) osservatori.set(nome, new Set());
      osservatori.get(nome).add(presto);
      return () => { vivo = false; clearTimeout(t); osservatori.get(nome)?.delete(presto); try { off?.(); } catch {} };
    },
    add: async (dati) => { const r = await E.create(nome === "Computo" ? { ...dati, ...(await campiSpazio()) } : dati); avvisa(nome); return { id: r.id }; },
    doc: (id) => ({
      get: async () => { const r = await trova(id); return { exists: !!r, data: () => (r ? pulito(r) : undefined) }; },
      set: async (dati) => {
        const r = await trova(id);
        const d = perChiave ? { ...dati, chiave: id } : dati;
        if (r) await E.update(r.id, d); else await E.create(d);
        avvisa(nome);
      },
      update: async (dati) => { const r = await trova(id); if (!r) throw Object.assign(new Error("non trovato"), { code: "not_found" }); await E.update(r.id, dati); avvisa(nome); },
      delete: async () => { const r = await trova(id); if (r) await E.delete(r.id); avvisa(nome); },
    }),
  };
}

// file compresso (gzip) dei disegni e dei prezzari: a volte il server lo serve già decompresso
// (Content-Encoding) e il browser lo apre da solo; si decomprime solo se serve
async function leggiJsonGz(r) {
  const u = new Uint8Array(await r.arrayBuffer());
  const gz = u[0] === 0x1f && u[1] === 0x8b;
  return JSON.parse(gz ? await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).text() : new TextDecoder().decode(u));
}

// Disegni aperti nel pannello Disegno: il modello già convertito (JSON compresso) va tra i file privati
// dell'utente, con un record Disegno (visibile solo a lui). Così si riapre con il computo e l'AI collegata
// lo può leggere dal server, che non sa convertire i DWG.
function disegni(b44) {
  return {
    upload: async (blob) => {
      const gz = await new Response(blob.stream().pipeThrough(new CompressionStream("gzip"))).blob();
      const { file_uri } = await b44.integrations.Core.UploadPrivateFile({ file: new File([gz], "disegno.json.gz", { type: "application/gzip" }) });
      const r = await b44.entities.Disegno.create({ file_uri, byte: gz.size, ...(await campiSpazio()) });
      return { id: r.id };
    },
    elimina: (id) => b44.entities.Disegno.delete(id).catch(() => {}),
    leggi: async (id) => {
      const r = await b44.entities.Disegno.get(id);
      const { signed_url } = await b44.integrations.Core.CreateFileSignedUrl({ file_uri: r.file_uri, expires_in: 300 });
      const f = await fetch(signed_url);
      if (!f.ok) throw new Error("disegno non raggiungibile");
      return leggiJsonGz(f);
    },
  };
}

// Installa window.claude prima che l'app parta. Senza accesso rimanda alla pagina di login.
export function installaOnline() {
  const token = leggiToken();
  if (!token) { accedi(); return false; }
  const b44 = createClient({ appId: APP_ID, token, serverUrl: "", requiresAuth: false });
  let io = null;
  const utente = () => (io ??= b44.auth.me().catch((e) => { if (e?.status === 401 || e?.status === 403) accedi(); throw e; }));
  window.ctOnline = { b44, utente, prendiComputo, esci: () => { try { localStorage.removeItem(CHIAVE_TOKEN); } catch {} b44.auth.logout("/"); } };
  window.claude = {
    use: async (nome) => {
      if (nome === "db") { await utente(); return { collection: (p) => collezione(b44, p) }; }
      if (nome === "user") return { id: async () => (await utente()).id };
      if (nome === "assets") return disegni(b44);
      if (nome === "downloads") return { save: async ({ filename, data }) => LOC.scarica(filename, data) };
      throw Object.assign(new Error("non disponibile online: " + nome), { code: "not_granted" });
    },
  };
  return true;
}

// ---------- spazio unico dello studio (piano gestionale + quattro app) ----------
// Chi è in uno studio crea i computi nello spazio dello studio (li vedono i colleghi); un computo dello studio lo
// modifica una persona alla volta: chi salva lo «prende» per qualche minuto e, se lo tiene un collega, salva una copia.
let spazio = null;
const chiamaSpazio = async (metodo, corpo) => {
  const r = await fetch("/api/spazio", { method: metodo, headers: { Authorization: "Bearer " + leggiToken(), "X-App-Id": APP_ID, ...(corpo ? { "content-type": "application/json" } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.errore || "spazio dello studio non raggiungibile");
  return d;
};
export const campiSpazio = async () => ((spazio ??= chiamaSpazio("GET").catch(() => { spazio = null; return { campi: {} }; })), (await spazio).campi ?? {});
export const prendiComputo = (id) => chiamaSpazio("POST", { entita: "Computo", id }).catch(() => ({ libero: true }));

// Stato dell'abbonamento (prova di 14 giorni, poi mensile o annuale): lo calcola il server dell'app.
export async function statoAbbonamento() {
  const t = leggiToken();
  const r = await fetch("/api/abbonamento", { headers: { Authorization: "Bearer " + t, "X-App-Id": APP_ID } });
  if (r.status === 401) { accedi(); return null; }
  return r.ok ? r.json() : null;
}

// ---------- prezzari regionali condivisi (inclusi nella prova e nell'abbonamento) ----------
const api = async (percorso) => {
  const r = await fetch(percorso, { headers: { Authorization: "Bearer " + leggiToken(), "X-App-Id": APP_ID } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.errore || d.error || "richiesta non riuscita");
  return d;
};
export const elencoRegionali = () => api("/api/regionali");
export async function datiRegionale(id) {
  const { url } = await api("/api/regionali/" + encodeURIComponent(id));
  const r = await fetch(url);
  if (!r.ok) throw new Error("file del prezzario non raggiungibile");
  return leggiJsonGz(r);
}
export async function sonoAdmin() {
  try { return (await window.ctOnline?.utente())?.role === "admin"; } catch { return false; }
}
const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
const gzip = (obj) => new Response(new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream("gzip"))).blob();
// testi lunghi (dei nodi padre e delle singole voci) divisi per capitolo; l'indice tiene solo i titoli
function dividiPerCapitoli(d) {
  const capitoli = {};
  const parte = (k) => (capitoli[k] ??= { testi: {}, est: {} });
  const chiave = (padre, codice) => String(padre || codice || "").split(".")[0] || "_";
  const testiIndice = {};
  for (const [padre, [tit, testo]] of Object.entries(d.testi ?? {})) {
    testiIndice[padre] = [tit, ""];
    if (testo) parte(chiave(padre)).testi[padre] = [tit, testo];
  }
  const voci = d.voci.map((v) => {
    if (v[8]) parte(chiave(v[2], v[0])).est[v[0]] = v[8];
    return v[8] ? [...v.slice(0, 8), ""] : v;
  });
  return { indice: { ...d, testi: testiIndice, voci, a_indice: true }, capitoli };
}

// solo amministratori: pubblica un prezzario (già importato) per tutti gli abbonati
export async function pubblicaRegionale(d, { nome, regione, anno, atto }) {
  const b44 = window.ctOnline.b44;
  const gz = await new Response(new Blob([JSON.stringify(d)]).stream().pipeThrough(new CompressionStream("gzip"))).blob();
  const chiave = "reg-" + slug(nome);
  const { file_uri } = await b44.integrations.Core.UploadPrivateFile({ file: new File([gz], chiave + ".json.gz", { type: "application/gzip" }) });
  // per l'AI collegata (che lavora sul server): indice leggero senza testi lunghi + una parte per capitolo
  const { indice, capitoli } = dividiPerCapitoli(d);
  const carica = async (obj, nomeFile) => (await b44.integrations.Core.UploadPrivateFile({ file: new File([await gzip(obj)], nomeFile, { type: "application/gzip" }) })).file_uri;
  const indice_uri = await carica(indice, chiave + "-indice.json.gz");
  const mappa = {};
  for (const [k, parte] of Object.entries(capitoli)) mappa[k] = await carica(parte, chiave + "-" + slug(k) + ".json.gz");
  const dati = { chiave, nome, regione: regione || "", anno: String(anno || ""), atto: atto || "", voci: d.voci.length, file_uri, byte: gz.size, indice_uri, capitoli: JSON.stringify(mappa), pubblicato: true };
  const esistenti = await b44.entities.PrezzarioRegionale.filter({ chiave }, "-updated_date", 1);
  const e = (Array.isArray(esistenti) ? esistenti : esistenti?.items ?? [])[0];
  if (e) await b44.entities.PrezzarioRegionale.update(e.id, dati); else await b44.entities.PrezzarioRegionale.create(dati);
  return chiave;
}
export async function ritiraRegionale(chiave) {
  const b44 = window.ctOnline.b44;
  const r = await b44.entities.PrezzarioRegionale.filter({ chiave }, "-updated_date", 1);
  const e = (Array.isArray(r) ? r : r?.items ?? [])[0];
  if (e) await b44.entities.PrezzarioRegionale.delete(e.id);
}
