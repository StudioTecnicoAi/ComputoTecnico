// Strumenti MCP della versione online: gli stessi del programma desktop, ma su computi salvati nell'account.
// Online non c'è «il computo aperto nella finestra»: ogni strumento riceve l'id del computo su cui lavorare.
// Chi usa questo modulo (il server dell'app) fornisce l'accesso ai dati dell'utente con `archivio`.
import * as K from "../calc.js";
import { REGOLE, riassunto, strumenti } from "../strumenti.js";

const VUOTO = () => ({ tipo: "estimativo", titolo_lavori: "LAVORI A MISURA", intestazione: { oggetto: "Nuovo computo", data: new Date().toLocaleDateString("it-IT") }, ordine_capitoli: [...K.CATEGORIE_PREDEFINITE], voci: [] });
const ID_COMPUTO = { computo: { type: "string", description: "Id del computo su cui lavorare (da elenca_computi)" } };

function conComputo(schema) {
  return { ...schema, properties: { ...ID_COMPUTO, ...(schema.properties ?? {}) }, required: ["computo", ...(schema.required ?? [])] };
}

const prezzariFinti = [];
// Gli strumenti di modifica (stessi nomi e parametri del programma desktop) con il parametro «computo» in più.
const BASE = strumenti(() => null, () => {}, () => {}, async () => null, prezzariFinti);

export const ISTRUZIONI = "Strumenti per i computi metrici dell'utente in ComputoTecnico online. Prima elenca_computi, poi leggi_computo sul computo scelto: contiene lo stato e le regole di lavoro. Ogni modifica si salva subito e compare nell'app aperta su qualsiasi dispositivo.";

export const ELENCO = [
  { name: "elenca_computi", description: "Elenca i computi dell'utente (id, oggetto, codice pratica, totale, ultima modifica), dal più recente.", inputSchema: { type: "object", properties: {} }, sola_lettura: true },
  { name: "crea_computo", description: "Crea un computo nuovo, vuoto, con le categorie predefinite. Restituisce il suo id.", inputSchema: { type: "object", properties: { oggetto: { type: "string" }, committente: { type: "string" }, comune: { type: "string" } }, required: ["oggetto"] } },
  { name: "leggi_computo", description: "Legge un computo: intestazione, elenchi, prezzari disponibili e riassunto di tutte le voci con id, quantità e importi. Contiene anche le regole di lavoro da seguire. Chiamalo prima di modificare.", inputSchema: conComputo({ type: "object", properties: {} }), sola_lettura: true },
  ...BASE.map((t) => ({ name: t.name, description: t.description, inputSchema: conComputo(t.inputSchema), sola_lettura: /^(leggi_|cerca_)/.test(t.name) })),
];

/**
 * Esegue uno strumento.
 * archivio: { elenco(), leggi(id) -> {c, nome}, salva(id, c), crea(c) -> id, prezzari() -> [{id,nome}], prezzario(id) -> dati }
 */
export async function esegui(nome, args = {}, archivio) {
  if (nome === "elenca_computi") return JSON.stringify(await archivio.elenco());
  if (nome === "crea_computo") {
    const c = VUOTO();
    c.intestazione = { ...c.intestazione, oggetto: String(args.oggetto || "Nuovo computo").slice(0, 300), ...(args.committente ? { committente: String(args.committente).slice(0, 200) } : {}), ...(args.comune ? { comune: String(args.comune).slice(0, 200) } : {}) };
    return JSON.stringify({ id: await archivio.crea(c), oggetto: c.intestazione.oggetto });
  }
  const id = String(args.computo ?? "");
  if (!id) throw new Error("manca il parametro «computo»: usa elenca_computi per trovare l'id");
  const doc = await archivio.leggi(id);
  if (!doc) throw new Error("computo " + id + " non trovato");
  let c = K.normalizza(doc.c);
  let cambiato = false;
  const prezzari = await archivio.prezzari();
  if (nome === "leggi_computo") return REGOLE + "\n\n" + riassunto(c, null, prezzari);
  const t = strumenti(() => c, (y) => { c = y; cambiato = true; }, () => {}, (pid) => archivio.prezzario(pid), prezzari).find((x) => x.name === nome);
  if (!t) throw new Error("strumento sconosciuto: " + nome);
  const { computo: _, ...resto } = args;
  const r = await t.execute(resto);
  if (cambiato) await archivio.salva(id, c);
  return typeof r === "string" ? r : JSON.stringify(r);
}

// dati da salvare nel record del computo (stessi campi della versione online dell'app)
export const recordComputo = (c, nome) => ({ json: JSON.stringify(c), totale: K.totale(K.calcola(c)), aggiornato: new Date().toISOString(), nome: nome || c.intestazione?.oggetto || "Computo" });
