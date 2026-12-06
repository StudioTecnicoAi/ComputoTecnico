// Strumenti MCP della versione online: gli stessi del programma desktop, ma su computi salvati nell'account.
// Online non c'è «il computo aperto nella finestra»: ogni strumento riceve l'id del computo su cui lavorare.
// Chi usa questo modulo (il server dell'app) fornisce l'accesso ai dati dell'utente con `archivio`.
import * as K from "../calc.js";
import { REGOLE, riassunto, strumenti } from "../strumenti.js";
import { strumentiDisegno } from "../strumentiDisegno.js";
import { pngNota } from "../rasterNota.js";

const VUOTO = () => ({ tipo: "estimativo", titolo_lavori: "LAVORI A MISURA", intestazione: { oggetto: "Nuovo computo", data: new Date().toLocaleDateString("it-IT") }, ordine_capitoli: [...K.CATEGORIE_PREDEFINITE], voci: [] });
const ID_COMPUTO = { computo: { type: "string", description: "Id del computo su cui lavorare (da elenca_computi)" } };

function conComputo(schema) {
  return { ...schema, properties: { ...ID_COMPUTO, ...(schema.properties ?? {}) }, required: ["computo", ...(schema.required ?? [])] };
}

const prezzariFinti = [];
// Gli strumenti di modifica (stessi nomi e parametri del programma desktop) con il parametro «computo» in più.
const BASE = strumenti(() => null, () => {}, () => {}, async () => null, prezzariFinti);
// strumenti per misurare sul disegno: il modello del DWG, convertito nell'app, è salvato nell'account (entità Disegno)
const DISEGNO = strumentiDisegno({ getC: () => null, setC: () => {}, getModelli: () => ({}), avviso: () => {}, online: true });
const NOMI_DISEGNO = new Set(DISEGNO.map((t) => t.name));

export const ISTRUZIONI = "Strumenti per i computi metrici dell'utente in ComputoTecnico online. Prima elenca_computi, poi leggi_computo sul computo scelto: contiene lo stato e le regole di lavoro. Ogni modifica si salva subito e compare nell'app aperta su qualsiasi dispositivo.";

export const ELENCO = [
  { name: "elenca_computi", description: "Elenca i computi dell'utente (id, oggetto, codice pratica, totale, ultima modifica), dal più recente.", inputSchema: { type: "object", properties: {} }, sola_lettura: true },
  { name: "crea_computo", description: "Crea un computo nuovo, vuoto, con le categorie predefinite. Restituisce il suo id.", inputSchema: { type: "object", properties: { oggetto: { type: "string" }, committente: { type: "string" }, comune: { type: "string" } }, required: ["oggetto"] } },
  { name: "leggi_computo", description: "Legge un computo: intestazione, elenchi, prezzari disponibili e riassunto di tutte le voci con id, quantità e importi. Contiene anche le regole di lavoro da seguire. Chiamalo prima di modificare.", inputSchema: conComputo({ type: "object", properties: {} }), sola_lettura: true },
  ...[...BASE, ...DISEGNO].map((t) => ({ name: t.name, description: t.description, inputSchema: conComputo(t.inputSchema), sola_lettura: /^(leggi_|cerca_|misura_)/.test(t.name) })),
];

/**
 * Esegue uno strumento.
 * opzioni.immagini: il chiamante sa inoltrare immagini (server MCP nostro): leggi_note_disegno restituisce allora
 * { testo, immagini } con il PNG della zona di ogni nota; senza (connettore Base44, solo testo) resta una stringa.
 * archivio: { elenco(), leggi(id) -> {c, nome}, salva(id, c), crea(c) -> id, prezzari() -> [{id,nome}], prezzario(id) -> dati,
 *             disegno(asset) -> modello del disegno salvato dall'app }
 */
export async function esegui(nome, args = {}, archivio, opzioni = {}) {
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
  if (NOMI_DISEGNO.has(nome)) {
    const { computo: _, ...resto } = args;
    const ds = c.disegni ?? [];
    const d = resto.disegno ? ds.find((x) => x.id === resto.disegno || x.nome === resto.disegno) : ds[0];
    const modelli = {};
    if (d?.asset) modelli[d.id] = await archivio.disegno(d.asset).catch(() => null);
    // le note si leggono su tutti i disegni che ne hanno
    if (nome === "leggi_note_disegno" && !resto.disegno)
      for (const x of ds) if (x.asset && x.note?.length && !modelli[x.id]) modelli[x.id] = await archivio.disegno(x.asset).catch(() => null);
    const t = strumentiDisegno({ getC: () => c, setC: (y) => { c = y; cambiato = true; }, getModelli: () => modelli, avviso: () => {}, online: true, ...(opzioni.immagini ? { immagine: (m, f, n) => pngNota(m, f, n, { evidenzia: n.h ?? [] }) } : {}) }).find((x) => x.name === nome);
    const r = await t.execute(resto);
    if (cambiato) await archivio.salva(id, c);
    return r;
  }
  const t = strumenti(() => c, (y) => { c = y; cambiato = true; }, () => {}, (pid) => archivio.prezzario(pid), prezzari).find((x) => x.name === nome);
  if (!t) throw new Error("strumento sconosciuto: " + nome);
  const { computo: _, ...resto } = args;
  const r = await t.execute(resto);
  if (cambiato) await archivio.salva(id, c);
  return typeof r === "string" ? r : JSON.stringify(r);
}

// dati da salvare nel record del computo (stessi campi della versione online dell'app)
export const recordComputo = (c, nome) => ({ json: JSON.stringify(c), totale: K.totale(K.calcola(c)), aggiornato: new Date().toISOString(), nome: nome || c.intestazione?.oggetto || "Computo" });
