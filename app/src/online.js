// Versione online (app.studiotecnico.ai): i dati stanno nell'app Base44, per utente.
// Espone a app.jsx la stessa interfaccia «window.claude.use(...)» della versione artifact
// (db a collezioni, utente, download), tradotta sulle entità Base44:
//   …/archivio/computi        → Computo
//   …/archivio/prezzari       → Prezzario      (chiave = id del prezzario)
//   …/archivio/prezzari_parti → PrezzarioParte (chiave = id-000…)
import { createClient } from "@base44/sdk";
import * as LOC from "./locale.js";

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

function collezione(b44, percorso) {
  const voce = ENTITA.find(([re]) => re.test(percorso));
  if (!voce) throw new Error("archivio sconosciuto: " + percorso);
  const [, nome, perChiave] = voce;
  const E = b44.entities[nome];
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
      try { off = E.subscribe(() => { clearTimeout(t); t = setTimeout(aggiorna, 300); }); } catch {}
      return () => { vivo = false; clearTimeout(t); try { off?.(); } catch {} };
    },
    add: async (dati) => ({ id: (await E.create(dati)).id }),
    doc: (id) => ({
      get: async () => { const r = await trova(id); return { exists: !!r, data: () => (r ? pulito(r) : undefined) }; },
      set: async (dati) => {
        const r = await trova(id);
        const d = perChiave ? { ...dati, chiave: id } : dati;
        if (r) await E.update(r.id, d); else await E.create(d);
      },
      update: async (dati) => { const r = await trova(id); if (!r) throw Object.assign(new Error("non trovato"), { code: "not_found" }); await E.update(r.id, dati); },
      delete: async () => { const r = await trova(id); if (r) await E.delete(r.id); },
    }),
  };
}

// Installa window.claude prima che l'app parta. Senza accesso rimanda alla pagina di login.
export function installaOnline() {
  const token = leggiToken();
  if (!token) { accedi(); return false; }
  const b44 = createClient({ appId: APP_ID, token, serverUrl: "", requiresAuth: false });
  let io = null;
  const utente = () => (io ??= b44.auth.me().catch((e) => { if (e?.status === 401 || e?.status === 403) accedi(); throw e; }));
  window.ctOnline = { b44, utente, esci: () => { try { localStorage.removeItem(CHIAVE_TOKEN); } catch {} b44.auth.logout("/"); } };
  window.claude = {
    use: async (nome) => {
      if (nome === "db") { await utente(); return { collection: (p) => collezione(b44, p) }; }
      if (nome === "user") return { id: async () => (await utente()).id };
      if (nome === "downloads") return { save: async ({ filename, data }) => LOC.scarica(filename, data) };
      throw Object.assign(new Error("non disponibile online: " + nome), { code: "not_granted" });
    },
  };
  return true;
}

// Stato dell'abbonamento (prova di 14 giorni, poi mensile o annuale): lo calcola il server dell'app.
export async function statoAbbonamento() {
  const t = leggiToken();
  const r = await fetch("/api/abbonamento", { headers: { Authorization: "Bearer " + t, "X-App-Id": APP_ID } });
  if (r.status === 401) { accedi(); return null; }
  return r.ok ? r.json() : null;
}
