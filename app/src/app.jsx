import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as K from "./calc.js";
import { PannelloDisegno, fattoreIniziale, grezzoDa } from "./disegno.jsx";
import { immagineNota } from "./immagineZona.js";
import * as LOC from "./locale.js";
import { Assistente, strumentiMcp } from "./assistente.jsx";
import { strumentiDisegno } from "./strumentiDisegno.js";
import { Anteprima, caricaLib, aspettoPredefinito } from "./anteprima.jsx";
import { aspettoDi } from "./esporta/modello.js";
import { ElencoComputi } from "./elencoComputi.jsx";
import { GestionePrezzari } from "./importaPrezzario.jsx";
import { CollegaAI } from "./collegaAI.jsx";
import { aPezzi } from "./importa.js";
import { installaOnline, statoAbbonamento, elencoRegionali, datiRegionale, sonoAdmin, pubblicaRegionale, ritiraRegionale } from "./online.js";
import { PannelloPrezzario, PREZZARI } from "./prezzario.jsx";
import { FinestraStaccata } from "./finestraStaccata.jsx";
import { Introduzione, PASSI, computoDiEsempio, eEsempio, NOME_ESEMPIO, PIANTA_ESEMPIO } from "./introduzione.jsx";
import TastoSuggerimenti from "./suggerimenti/TastoSuggerimenti.jsx";
import TastoGuida from "./guida/TastoGuida.jsx";
import Novita from "./novita/Novita.jsx";
import { segnaVista } from "./novita/novita.js";
import NOVITA from "./novita.js";
import GUIDA_TUTTA from "./guida.js";

// da dove arrivano i dati dei prezzari: file pubblicati accanto alla pagina, archivio personale (prezzari privati) o file locale
const archivioPriv = { db: null, uid: null };
async function gunzipB64(b64) {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}
const sorgentePrezzari = async (id, meta) => {
  if (ONLINE && String(id).startsWith("reg-")) return datiRegionale(id);
  if (DESKTOP && String(id).startsWith("reg-")) {
    const r = await window.ctDesktop.account.regionale(id);
    if (!r.ok) throw new Error(r.errore);
    return r.dati;
  }
  if (DESKTOP) return window.ctDesktop.prezzari.leggi(id);
  if (LOCALE) return JSON.parse(new TextDecoder().decode(await LOC.payload("prezzario-" + id)));
  if (PREZZARI.some((x) => x.id === id)) {
    const r = await fetch("prezzari/" + id + ".json");
    if (!r.ok) throw new Error("file del prezzario non trovato");
    return r.json();
  }
  const { db, uid } = archivioPriv;
  if (!db || !uid) throw new Error("archivio personale non disponibile");
  const base = "data/users/" + uid + "/archivio/";
  const m = meta ?? (await db.collection(base + "prezzari").doc(id).get()).data();
  if (!m) throw new Error("prezzario privato non trovato");
  let b64 = "";
  for (let i = 0; i < m.parti; i++) {
    const d = (await db.collection(base + "prezzari_parti").doc(id + "-" + String(i).padStart(3, "0")).get()).data();
    if (!d?.s) throw new Error("parte " + i + " mancante");
    b64 += d.s;
  }
  return JSON.parse(await gunzipB64(b64));
};
const mb = (n) => (n / 1048576).toLocaleString("it-IT", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
function BarraAggiornamento({ a, chiudi }) {
  const pct = a.totale ? Math.min(100, Math.round((a.fatto / a.totale) * 100)) : null;
  const testo = {
    scarico: "Scarico ComputoTecnico " + (a.versione ?? "") + "…" + (pct != null ? " " + pct + "% (" + mb(a.fatto) + " di " + mb(a.totale) + " MB)" : a.fatto ? " " + mb(a.fatto) + " MB" : ""),
    installo: "Scaricato. Ora il programma si chiude, si aggiorna e si riapre da solo: ci vuole circa mezzo minuto, non riaprirlo nel frattempo.",
    riavvio: "Scaricato. Il programma si riavvia con la versione " + (a.versione ?? "") + "…",
    annullato: "Aggiornamento annullato perché hai scelto di non chiudere il programma. Salva il computo e riprova con Verifica aggiornamenti.",
  }[a.fase] ?? "";
  return (
    <div className={"agg-barra agg-" + a.fase} role="status" aria-live="polite">
      <span className="agg-testo">{testo}</span>
      {a.fase === "scarico" && <span className="agg-traccia" aria-hidden="true"><span className={"agg-pieno" + (pct == null ? " indefinito" : "")} style={pct != null ? { width: pct + "%" } : undefined} /></span>}
      {a.fase === "annullato" && <button className="btn" onClick={chiudi}>Chiudi</button>}
    </div>
  );
}

function usePrezzari() {
  const [privati, setPrivati] = useState([]);
  // online: prezzari regionali condivisi, inclusi nella prova e nell'abbonamento
  const [regionali, setRegionali] = useState([]);
  const aggiornaRegionali = useCallback(() => {
    const nomina = (l) => setRegionali(l.map((x) => ({ ...x, nome: x.nome + " · regionale" })));
    if (ONLINE) return elencoRegionali().then(nomina, () => {});
    // desktop: i prezzari regionali dell'abbonamento, se il programma è collegato all'account
    if (DESKTOP && window.ctDesktop?.account) return window.ctDesktop.account.regionali().then((r) => (r.ok && Array.isArray(r.dati) ? nomina(r.dati) : setRegionali([])), () => {});
    return Promise.resolve();
  }, []);
  useEffect(() => { aggiornaRegionali(); }, []);
  useEffect(() => {
    if (DESKTOP) {
      const D = window.ctDesktop.prezzari;
      const aggiorna = () => D.elenco().then(setPrivati, () => {});
      aggiorna();
      return D.onCambio(aggiorna);
    }
    if (LOCALE) {
      try { const el = document.getElementById("prezzari-privati"); if (el) setPrivati(JSON.parse(el.textContent).map((x) => ({ ...x, nome: x.nome + " (privato)" }))); } catch {}
      return;
    }
    let off, t;
    const prova = () => {
      const { db, uid } = archivioPriv;
      if (!db || !uid) { t = setTimeout(prova, 500); return; }
      off = db.collection("data/users/" + uid + "/archivio/prezzari").onSnapshot(
        (snap) => setPrivati(snap.docs.map((d) => ({ id: d.id, nome: d.data().nome || d.id, voci: d.data().voci, parti: d.data().parti }))),
        () => {},
      );
    };
    prova();
    return () => { clearTimeout(t); off?.(); };
  }, []);
  const lista = useMemo(() => [...PREZZARI, ...privati, ...regionali], [privati, regionali]);
  const salva = async (d) => {
    if (DESKTOP) return window.ctDesktop.prezzari.salva(d);
    const { db, uid } = archivioPriv;
    if (!db || !uid) throw new Error("archivio personale non disponibile in questa vista");
    const base = "data/users/" + uid + "/archivio/";
    const parti = await aPezzi(d);
    for (let i = 0; i < parti.length; i++) await db.collection(base + "prezzari_parti").doc(d.id + "-" + String(i).padStart(3, "0")).set({ s: parti[i], i });
    await db.collection(base + "prezzari").doc(d.id).set({ nome: d.nome, ente: d.ente ?? "", parti: parti.length, voci: d.voci.length, formato: "gzip-base64", caricato: new Date().toISOString() });
  };
  const elimina = async (id) => {
    if (DESKTOP) return window.ctDesktop.prezzari.elimina(id);
    const { db, uid } = archivioPriv;
    if (!db || !uid) return;
    const base = "data/users/" + uid + "/archivio/";
    const m = privati.find((x) => x.id === id);
    await db.collection(base + "prezzari").doc(id).delete();
    for (let i = 0; i < (m?.parti ?? 0); i++) await db.collection(base + "prezzari_parti").doc(id + "-" + String(i).padStart(3, "0")).delete().catch(() => {});
  };
  return { lista, salva: LOCALE && !DESKTOP ? null : salva, elimina: LOCALE && !DESKTOP ? null : elimina, aggiornaRegionali };
}

// eslint-disable-next-line no-undef
const LOCALE = typeof __LOCALE__ !== "undefined" && __LOCALE__;
// app desktop (Electron): file sul disco, prezzari importati, collegamento MCP
const DESKTOP = typeof window !== "undefined" && !!window.ctDesktop;
const FILE = LOCALE || DESKTOP;
// versione online (app.studiotecnico.ai): dati nell'account dell'utente, AI collegata dal server MCP dell'app
// eslint-disable-next-line no-undef
const ONLINE = typeof __ONLINE__ !== "undefined" && __ONLINE__;
// pagina iniziale «I miei computi»: programma desktop e versione online
const CON_HOME = DESKTOP || ONLINE;
// guida d'uso (tasto «Guida», F1, menu Aiuto): nella versione online niente capitoli solo per il programma desktop
const GUIDA = { ...GUIDA_TUTTA, capitoli: GUIDA_TUTTA.capitoli.filter((c) => !c.solo || c.solo === (ONLINE ? "online" : "desktop")) };
// eslint-disable-next-line no-undef
const VERSIONE = typeof __VERSIONE__ !== "undefined" ? __VERSIONE__ : "";
// accesso dell'account nella versione online (stessa chiave di online.js): l'email del suggerimento diventa verificata
const tokenOnline = () => { if (!ONLINE) return undefined; try { return localStorage.getItem("base44_access_token") || undefined; } catch { return undefined; } };

const { fmt, CAMPI } = K;
const LIMITE_FREE = 5; // computi salvati nel piano gratuito del desktop
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

// ---------- dati: elenco computi nel db ----------
function useComputi() {
  if (FILE) return { stato: "locale", lista: [], dbRef: { current: null } };
  const [stato, setStato] = useState("attesa");
  const [lista, setLista] = useState([]);
  const dbRef = useRef(null);
  useEffect(() => {
    let off;
    const t = setTimeout(() => setStato((s) => (s === "attesa" ? "nodb" : s)), 10000);
    (async () => {
      const db = await window.claude?.use("db").catch(() => null);
      if (!db) { clearTimeout(t); setStato("nodb"); return; }
      // ogni persona ha il proprio archivio privato: nessun altro (nemmeno il proprietario dell'app) lo vede
      const user = await window.claude?.use("user").catch(() => null);
      const uid = await user?.id?.().catch(() => null);
      if (!uid) { clearTimeout(t); setStato("anonimo"); return; }
      const col = db.collection("data/users/" + uid + "/archivio/computi");
      archivioPriv.db = db; archivioPriv.uid = uid;
      dbRef.current = { col };
      off = col.onSnapshot(
        (snap) => {
          clearTimeout(t);
          const c = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          c.sort((a, b) => (b.aggiornato ?? "").localeCompare(a.aggiornato ?? ""));
          setLista(c); setStato("ok");
        },
        () => { clearTimeout(t); setStato("errore"); },
      );
    })();
    return () => { clearTimeout(t); off?.(); };
  }, []);
  return { stato, lista, dbRef };
}

// nome della copia di un computo dello studio salvata da chi è arrivato per secondo (come nel server)
const copiaDi = (nome, chi) => `${String(nome || "Computo").replace(/ \(copia di [^)]*\)$/, "")} (copia di ${String(chi || "").trim() || "un collega"})`;

// ---------- storia annulla/ripeti ----------
function useStoria() {
  const [s, set] = useState(null);
  const carica = useCallback((c) => set(c ? { c, past: [], future: [], t: 0 } : null), []);
  const applica = useCallback((fn, chiave) => set((u) => {
    if (!u) return u;
    const c = fn(u.c);
    if (c === u.c) return u;
    const ora = Date.now();
    const unisci = chiave && u.chiave === chiave && ora - u.t < 1500 && u.past.length;
    return { c, past: unisci ? u.past : [...u.past.slice(-99), u.c], future: [], chiave, t: ora };
  }), []);
  const annulla = useCallback(() => set((u) => (u && u.past.length ? { c: u.past.at(-1), past: u.past.slice(0, -1), future: [u.c, ...u.future], t: 0 } : u)), []);
  const ripeti = useCallback(() => set((u) => (u && u.future.length ? { c: u.future[0], past: [...u.past, u.c], future: u.future.slice(1), t: 0 } : u)), []);
  return { s, carica, applica, annulla, ripeti };
}

// ---------- campi ----------
// valido: esito sul valore del computo; controlla: esito sul testo che si sta scrivendo
function Campo({ valore, onCambia, classe, valido = true, controlla, placeholder, lista, area, id, label }) {
  const [v, setV] = useState(valore);
  const foc = useRef(false);
  useEffect(() => { if (!foc.current) setV(valore); }, [valore]);
  const p = {
    id, value: v, placeholder, list: lista, "aria-label": label,
    className: "campo " + (classe ?? "") + (valido && (!controlla || controlla(v ?? "")) ? "" : " invalido"),
    onFocus: () => (foc.current = true),
    onBlur: () => { foc.current = false; setV(valore); },
    onChange: (e) => { setV(e.target.value); onCambia(e.target.value); },
    onKeyDown: (e) => e.stopPropagation(),
  };
  return area ? <textarea rows={4} {...p} /> : <input type="text" autoComplete="off" {...p} />;
}
const Chev = ({ open }) => (
  <svg className={"chev" + (open ? " open" : "")} viewBox="0 0 16 16" aria-hidden="true">
    <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const IcoDwg = () => (
  <svg viewBox="0 0 16 16" className="ico-dwg" aria-hidden="true"><path d="M2 13 6 4l4 6 2-3 2 6z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
);

// ---------- misure ----------
function TabellaMisure({ r, ctx }) {
  const { modifica, c, applica, vociPrima, mostraDwg, disegni } = ctx;
  const i = r.idx;
  const k = ctx.salVista;                 // indice del SAL mostrato (null = nessuno)
  const salTesta = k != null && <th colSpan={5} className="sal-th">SAL {String(k + 1).padStart(2, "0")}{c.sal?.[k]?.data ? " · " + c.sal[k].data : ""}</th>;
  const salSotto = k != null && CAMPI.map(([kk, n]) => <th key={"s" + kk} className="sal-c">{n}</th>).concat(<th key="sq" className="sal-c">Q.tà</th>);
  const misure = r.v.misure ?? [];
  const dn = (id) => disegni.find((d) => d.id === id)?.nome ?? "disegno";
  if (!modifica) {
    if (k == null && (!r.righe.length || r.righe.every((f) => f.qta === null && !f.desc))) return null;
    return (
      <div className="misure">
        <div className="mis-scroll">
          <table>
            <thead>
              {k != null && <tr><th colSpan={6} />{salTesta}</tr>}
              <tr><th className="l">Designazione misure</th>{CAMPI.map(([k, n]) => <th key={k}>{n}</th>)}<th>Quantità</th>{salSotto}</tr>
            </thead>
            <tbody>
              {r.righe.map((f, j) => (
                <tr key={j} className={f.qta < 0 ? "neg" : ""}>
                  <td className="l">
                    {f.dwg && <button className="chip-dwg" title={"Mostra su " + dn(f.dwg.d)} onClick={() => mostraDwg(f.dwg, r.v.id)}><IcoDwg />DWG</button>}
                    {f.vediN && <span className="vedi">Vedi voce n° {f.vediN}</span>}
                    {f.vediErr && <span className="err">rimando non valido </span>}
                    {f.desc}
                    {f.errori && <div className="misura-err">{Object.values(f.errori).join("; ")}. La riga non entra nel totale.</div>}
                  </td>
                  {CAMPI.map(([k]) => <td key={k}>{f.vals[k] !== undefined && <>{fmt(f.vals[k])}{f.formule[k] && <div className="formula">{f.formule[k]}</div>}</>}</td>)}
                  <td className="q">{fmt(f.qta)}</td>
                  {k != null && CAMPI.map(([kk]) => <td key={"s" + kk} className="sal-c">{misure[j]?.sal?.[k]?.[kk] != null ? (K.valido(misure[j].sal[k][kk]) ? fmt(K.leggiValore(misure[j].sal[k][kk])[0]) : <span className="err">{misure[j].sal[k][kk]}</span>) : ""}</td>)}
                  {k != null && <td className="q sal-c">{fmt(K.qtaSal(misure[j] ?? {}, k))}</td>}
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td className="l" colSpan={5}>SOMMANO {r.v.um}</td><td className="q">{fmt(r.quantita)}</td>{k != null && <><td colSpan={4} className="sal-c sal-tot">eseguito</td><td className="q sal-c">{fmt(r.salQ[k])}</td></>}</tr></tfoot>
          </table>
        </div>
      </div>
    );
  }
  const prima = vociPrima(i);
  return (
    <div className="misure">
      <div className="mis-scroll">
        <table className="mis-ed">
          <thead>
            {k != null && <tr><th colSpan={7} /><th />{salTesta}<th /></tr>}
            <tr><th className="l">Designazione misure</th><th className="l">Vedi voce</th>{CAMPI.map(([k, n]) => <th key={k}>{n}</th>)}<th>Quantità</th>{k != null && <th className="sal-c" title="Copia le misure del computo nel SAL" />}{salSotto}<th /></tr>
          </thead>
          <tbody>
            {misure.map((g, j) => {
              const f = r.righe[j] ?? { vals: {}, qta: null };
              return (
                <React.Fragment key={j}>
                <tr>
                  <td className="l">
                    <div className="desc-dwg">
                      {g.dwg && <button className={"chip-dwg" + (g.dwg.perso ? " perso" : "")} title={(g.dwg.perso ? g.dwg.perso + " elementi non si trovano più nel disegno: il valore è quello dell'ultimo calcolo riuscito. " : "") + "Mostra su " + dn(g.dwg.d) + (g.dwg.regola ? " · regola " + (g.dwg.regola.tipo === "blocco" ? "blocco " + g.dwg.regola.nome : "layer " + g.dwg.regola.layers.join(", ")) : "")} onClick={() => mostraDwg(g.dwg, r.v.id)}><IcoDwg />{g.dwg.perso ? "DWG ⚠" : "DWG"}</button>}
                      {g.dwg?.pt?.length > 0 && <button className="chip-dwg modifica" title="Modifica la forma sul disegno: sposta, aggiungi o togli vertici e la quantità si aggiorna" aria-label="Modifica sul disegno" onClick={() => ctx.avviaRicollega(r.v.id, j, g.dwg.d)}>✎</button>}
                      <Campo valore={g.desc ?? ""} label="Designazione" onCambia={(t) => applica((x) => K.setMisura(x, i, j, { desc: t }), "md" + i + j)} />
                    </div>
                    {g.dwg?.perso > 0 && (
                      <div className="perso-azioni">
                        <span>{g.dwg.perso === 1 ? "1 elemento non trovato" : g.dwg.perso + " elementi non trovati"} nel disegno</span>
                        <button className="link" onClick={() => ctx.avviaRicollega(r.v.id, j, g.dwg.d)}>Ricollega</button>
                        <button className="link" onClick={() => applica((x) => K.setMisura(x, i, j, { dwg: undefined }))}>Sciogli collegamento</button>
                      </div>
                    )}
                    {ctx.ricollega?.vid === r.v.id && ctx.ricollega?.j === j && <div className="perso-azioni ricollega">{g.dwg?.pt?.length ? "Correggi la forma sul disegno, poi conferma con «Aggiorna la riga»…" : "Seleziona sul disegno gli elementi da collegare a questa riga…"}</div>}
                  </td>
                  <td className="l">
                    <SelVedi valore={g.vedi ?? ""} prima={prima} onCambia={(v) => applica((x) => K.setMisura(x, i, j, { vedi: v || undefined }))} />
                  </td>
                  {CAMPI.map(([k]) => {
                    const val = g[k];
                    return (
                      <td key={k}>
                        <Campo classe={"num" + (g.dwg?.c === k ? " da-dwg" : "")} label={k} valore={K.mostraNum(val)} valido={K.valido(val)}
                          onCambia={(t) => applica((x) => K.setMisura(x, i, j, { [k]: K.testoNumero(t), ...(g.dwg?.c === k ? { dwg: undefined } : {}) }), "m" + k + i + j)} />
                      </td>
                    );
                  })}
                  <td className="q">{fmt(f.qta)}</td>
                  {k != null && (
                    <td className="sal-c"><button className="x sal-copia" title="Riga eseguita per intero: copia le misure del computo nel SAL" aria-label="Copia nel SAL" onClick={() => applica((x) => K.setSalRiga(x, i, j, k, { par: undefined, lung: undefined, larg: undefined, h: undefined, ...K.copiaDimsRiga(g) }))}>→</button></td>
                  )}
                  {k != null && CAMPI.map(([kk]) => {
                    const val = g.sal?.[k]?.[kk];
                    return (
                      <td key={"s" + kk} className="sal-c">
                        <Campo classe="num" label={"SAL " + kk} valore={K.mostraNum(val)} valido={K.valido(val)} onCambia={(t) => applica((x) => K.setSalRiga(x, i, j, k, { [kk]: K.testoNumero(t) }), "s" + kk + i + j + k)} />
                      </td>
                    );
                  })}
                  {k != null && <td className="q sal-c">{fmt(K.qtaSal(g, k))}</td>}
                  <td>
                    <button className="x" title="Elimina riga" aria-label="Elimina riga" onClick={() => applica((x) => K.togliMisura(x, i, j))}>×</button>
                  </td>
                </tr>
                {f.errori && <tr className="riga-err"><td className="l" colSpan={k != null ? 14 : 8}><div className="misura-err" role="status">{Object.values(f.errori).join("; ")}. La riga non entra nel totale.</div></td></tr>}
                </React.Fragment>
              );
            })}
          </tbody>
          <tfoot><tr><td className="l" colSpan={6}>SOMMANO {r.v.um}</td><td className="q">{fmt(r.quantita)}</td>{k != null && <><td className="sal-c" /><td colSpan={4} className="sal-c sal-tot">eseguito</td><td className="q sal-c">{fmt(r.salQ[k])}</td></>}<td /></tr></tfoot>
        </table>
      </div>
      <button className="link" onClick={() => applica((x) => K.aggiungiMisura(x, i))}>+ riga di misura</button>
      {k != null && (
        <span className="sal-azioni">
          <button className="link" onClick={() => applica((x) => K.salVoceCompleta(x, i, k, true))}>SAL {String(k + 1).padStart(2, "0")}: voce eseguita per intero</button>
          <button className="link" onClick={() => applica((x) => K.salVoceCompleta(x, i, k, false))}>azzera SAL</button>
        </span>
      )}
      <span className="aiuto"> · le righe con <IcoDwg /> sono collegate al disegno: modificando a mano il valore il collegamento si scioglie.</span>
    </div>
  );
}

function Scelta({ valore, opzioni, vuoto, onCambia }) {
  const ops = valore && !opzioni.includes(valore) ? [valore, ...opzioni] : opzioni;
  return (
    <select className="campo" value={valore ?? ""} onChange={(e) => onCambia(e.target.value || undefined)}>
      <option value="">{vuoto}</option>
      {ops.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

// ---------- dati di copertina e impostazioni di stampa ----------
function DatiComputo({ c, applica, chiudi, codicePratica, setCodicePratica }) {
  const i = c.intestazione ?? {};
  const setI = (k, v) => applica((x) => ({ ...x, intestazione: { ...(x.intestazione ?? {}), [k]: v || undefined } }), "int" + k);
  const setC = (k, v) => applica((x) => { const y = { ...x, [k]: v }; if (v === undefined || v === "") delete y[k]; return y; }, "c" + k);
  const haImprese = (c.imprese?.length ?? 0) > 0 || c.voci.some((v) => v.impresa);
  const qe = c.quadro_economico ?? (haImprese || /QUADRO ECONOMICO/i.test(i.titolo ?? ""));
  const nSup = new Set(c.voci.map((v) => v.supcat || "LAVORI")).size;
  const riep = c.riepilogo ?? (nSup > 1 ? ["supercategorie"] : ["categorie"]);
  const togRiep = (k) => setC("riepilogo", riep.includes(k) ? riep.filter((x) => x !== k) : ["supercategorie", "categorie"].filter((x) => x === k || riep.includes(x)));
  const campo = (lab, k, ph) => <label>{lab}<Campo valore={i[k] ?? ""} placeholder={ph} onCambia={(t) => setI(k, t)} /></label>;
  return (
    <div className="gestione-liste dati-computo">
      <div className="gl-testa">
        <b>Intestazione e documento</b>
        <span className="aiuto">Le informazioni iniziali del computo: vanno in copertina e nelle intestazioni di PDF ed Excel.</span>
        <span className="spazio" />
        {chiudi && <button className="btn" onClick={chiudi}>Chiudi</button>}
      </div>
      <div className="dc-griglia">
        <label>Titolo del documento
          <Campo valore={i.titolo ?? ""} lista="dl-titoli" placeholder={qe ? "QUADRO ECONOMICO" : "COMPUTO METRICO ESTIMATIVO"} onCambia={(t) => setI("titolo", t.toUpperCase())} />
        </label>
        {campo("Oggetto", "oggetto", "Opere edili …")}
        {campo("Committente", "committente", "Nome e cognome / società")}
        {campo("Comune", "comune", "Comune di …")}
        {campo("Provincia", "provincia", "Provincia di …")}
        {campo("Data", "data", new Date().toLocaleDateString("it-IT"))}
        {campo("Tecnico (sotto la firma)", "tecnico", "Ing. …")}
        {campo("Testo della firma", "firma_cover", "IL TECNICO")}
        <label>Codice pratica<Campo valore={codicePratica ?? ""} placeholder="23-18" onCambia={(t) => setCodicePratica(t)} /></label>
        <label>Nome dei file esportati<Campo valore={c.nome_file ?? ""} placeholder="come l'oggetto" onCambia={(t) => setC("nome_file", t)} /></label>
        <label>Titolo dei lavori<Campo valore={c.titolo_lavori ?? ""} placeholder="LAVORI A MISURA" onCambia={(t) => setC("titolo_lavori", t.toUpperCase())} /></label>
      </div>
      <datalist id="dl-titoli"><option value="COMPUTO METRICO ESTIMATIVO" /><option value="COMPUTO METRICO" /><option value="QUADRO ECONOMICO" /><option value="STIMA DEI LAVORI" /></datalist>
      <div className="dc-opzioni">
        <label className="spunta"><input type="checkbox" checked={qe} onChange={(e) => setC("quadro_economico", e.target.checked)} /> Quadro economico: colonna IMPRESA nei capitoli Excel e foglio «Quadro Economico» per impresa</label>
        <label className="stato">Tipo
          <select className="campo stretto" value={c.tipo ?? "estimativo"} onChange={(e) => setC("tipo", e.target.value)}>
            <option value="estimativo">estimativo (con prezzi)</option><option value="metrico">metrico (solo quantità)</option>
          </select>
        </label>
        <label className="stato">Fogli Excel per
          <select className="campo stretto" value={c.fogli_excel ?? "supercategoria"} onChange={(e) => setC("fogli_excel", e.target.value)}>
            <option value="categoria">categoria</option><option value="supercategoria">super categoria</option>
          </select>
        </label>
        <label className="stato">PDF: nuova pagina a ogni
          <select className="campo stretto" value={c.nuova_pagina ?? "nessuna"} onChange={(e) => setC("nuova_pagina", e.target.value)}>
            <option value="nessuna">— (continuo)</option><option value="supercategoria">super categoria</option><option value="categoria">categoria</option>
          </select>
        </label>
        <span className="stato">Riepiloghi PDF:
          <label className="spunta"><input type="checkbox" checked={riep.includes("supercategorie")} onChange={() => togRiep("supercategorie")} /> super categorie</label>
          <label className="spunta"><input type="checkbox" checked={riep.includes("categorie")} onChange={() => togRiep("categorie")} /> categorie</label>
        </span>
      </div>
    </div>
  );
}

function RigaLista({ tipo, nome, uso, c, applica, indice, drag }) {
  const [t, setT] = useState(nome);
  useEffect(() => setT(nome), [nome]);
  const att = tipo === "imp" ? ((c.imprese ?? []).find((x) => (typeof x === "string" ? x : x.nome) === nome)?.attivita ?? "") : null;
  const conferma = () => { if (t.trim() && t.trim() !== nome) applica((x) => K.rinominaInLista(x, tipo, nome, t)); else setT(nome); };
  const sopra = drag.stato?.tipo === tipo && drag.stato.su === indice && drag.stato.da !== indice;
  return (
    <div className={"gl-riga" + (sopra ? (drag.stato.da < indice ? " drop-sotto" : " drop-sopra") : "") + (drag.stato?.tipo === tipo && drag.stato.da === indice ? " trascinata" : "")}
      onDragOver={(e) => { if (drag.stato?.tipo !== tipo) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (drag.stato.su !== indice) drag.setStato({ ...drag.stato, su: indice }); }}
      onDrop={(e) => { if (drag.stato?.tipo !== tipo) return; e.preventDefault(); drag.lascia(indice); }}>
      <span className="gl-maniglia" draggable title="Trascina per cambiare l'ordine" aria-label={"Sposta " + nome}
        onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", nome); drag.setStato({ tipo, nome, da: indice, su: indice }); }}
        onDragEnd={() => drag.setStato(null)}>⠿</span>
      <input className="campo" value={t} aria-label="Nome" onChange={(e) => setT(e.target.value)} onBlur={conferma} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setT(nome); }} />
      {tipo === "imp" && <Campo valore={att} placeholder="attività" label="Attività" onCambia={(a) => applica((x) => K.attivitaImpresa(x, nome, a), "att" + nome)} />}
      <span className="gl-uso" title="Voci che la usano">{uso || ""}</span>
      <button className="x" title={uso ? "Usata in " + uso + " voci: non si può eliminare" : "Elimina"} disabled={!!uso} onClick={() => applica((x) => K.togliDaLista(x, tipo, nome))}>×</button>
    </div>
  );
}
function GestioneListe({ c, applica, chiudi }) {
  const [nuovi, setNuovi] = useState({ sup: "", cat: "", sub: "", imp: "" });
  const [stato, setStato] = useState(null); // trascinamento in corso: { tipo, nome, da, su }
  // rilasciata sulla riga «a»: sposta l'elemento di tante posizioni quante servono
  const lascia = (a) => {
    const d = stato;
    setStato(null);
    if (!d || d.da === a) return;
    const dir = a > d.da ? 1 : -1;
    applica((x) => { let y = x; for (let k = 0; k < Math.abs(a - d.da); k++) y = K.spostaInLista(y, d.tipo, d.nome, dir); return y; });
  };
  const drag = { stato, setStato, lascia };
  const colonna = (tipo, titolo) => {
    const l = K.lista(c, tipo);
    const add = () => { applica((x) => K.aggiungiALista(x, tipo, nuovi[tipo])); setNuovi({ ...nuovi, [tipo]: "" }); };
    return (
      <div key={tipo} className={"gl-col" + (tipo === "imp" ? " gl-imp" : "")}>
        {tipo !== "imp" && <h4>{titolo} <small>{l.length}</small></h4>}
        <div className="gl-lista">
          {!l.length && <p className="aiuto">Nessuna{tipo === "imp" ? " impresa: aggiungila se il computo è diviso tra più imprese" : ": le voci restano senza questo livello"}.</p>}
          {l.map((n, k) => <RigaLista key={n} tipo={tipo} nome={n} uso={K.usoDi(c, tipo, n)} c={c} applica={applica} indice={k} drag={drag} />)}
        </div>
        <div className="gl-add">
          <input className="campo" placeholder={tipo === "imp" ? "Nuova impresa" : "Aggiungi…"} value={nuovi[tipo]} onChange={(e) => setNuovi({ ...nuovi, [tipo]: e.target.value })} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") add(); }} />
          <button className="btn" onClick={add} disabled={!nuovi[tipo].trim()}>+</button>
        </div>
      </div>
    );
  };
  return (
    <>
      <div className="gestione-liste">
        <div className="gl-testa">
          <b>Super categorie e categorie</b>
          <span className="aiuto">Prepara qui i capitoli prima di inserire le voci. Trascina ⠿ per cambiare l'ordine, che è l'ordine dei capitoli nel computo e nell'Excel; rinominare aggiorna tutte le voci.</span>
          <span className="spazio" />
          {chiudi && <button className="btn" onClick={chiudi}>Chiudi</button>}
        </div>
        <div className="gl-colonne">
          {[["sup", "Super categorie"], ["cat", "Categorie"], ["sub", "Sottocategorie"]].map(([t, n]) => colonna(t, n))}
        </div>
      </div>
      <div className="gestione-liste">
        <div className="gl-testa">
          <b>Imprese</b>
          <span className="aiuto">Le imprese a cui sono affidate le lavorazioni, con la loro attività: servono per il quadro economico per impresa.</span>
        </div>
        {colonna("imp", "Imprese")}
      </div>
    </>
  );
}

function EditorVoce({ r, ctx }) {
  const { applica, nomi, est } = ctx;
  const i = r.idx, v = r.v;
  const set = (p, k) => applica((x) => K.setVoce(x, i, p), k);
  const setNorm = (p) => applica((x) => K.normalizza(K.setVoce(x, i, p)));
  const [conf, setConf] = useState(false);
  return (
    <div className="editor">
      <div className="ed-griglia">
        <label>Tariffa<Campo valore={v.tariffa ?? ""} onCambia={(t) => set({ tariffa: t }, "t" + i)} classe="mono" /></label>
        <label>U.M.<Campo valore={v.um ?? ""} lista="dl-um" onCambia={(t) => set({ um: t }, "u" + i)} /></label>
        {est && <label>Prezzo €<Campo classe="num" valore={v.prezzo == null ? "" : fmt(v.prezzo)} controlla={(t) => !Number.isNaN(K.leggiPrezzo(t))} onCambia={(t) => { const p = K.leggiPrezzo(t) ?? null; if (!Number.isNaN(p)) set({ prezzo: p }, "p" + i); }} /></label>}
        <label>Impresa<Scelta valore={v.impresa} opzioni={ctx.liste.imp} vuoto="— nessuna —" onCambia={(t) => set({ impresa: t })} /></label>
      </div>
      <div className="ed-griglia tre">
        <label>Super categoria<Scelta valore={v.supcat} opzioni={ctx.liste.sup} vuoto="— nessuna —" onCambia={(t) => setNorm({ supcat: t })} /></label>
        <label>Categoria<Scelta valore={v.cat} opzioni={ctx.liste.cat} vuoto="VARIE" onCambia={(t) => setNorm({ cat: t })} /></label>
        <label>Sottocategoria<Scelta valore={v.subcat} opzioni={ctx.liste.sub} vuoto="— nessuna —" onCambia={(t) => setNorm({ subcat: t })} /></label>
      </div>
      <p className="aiuto">Gli elenchi di categorie e imprese si modificano nella scheda «Dati computo».</p>
      <label>Descrizione<Campo area valore={v.descrizione ?? ""} onCambia={(t) => set({ descrizione: t }, "d" + i)} /></label>
      <div className="ed-azioni">
        <button className="btn" onClick={() => applica((x) => K.spostaVoce(x, i, -1))}>↑ Su</button>
        <button className="btn" onClick={() => applica((x) => K.spostaVoce(x, i, 1))}>↓ Giù</button>
        <button className="btn" onClick={() => { let id; applica((x) => { const [n, k] = K.duplicaVoce(x, i); id = n.voci[k].id; return n; }); setTimeout(() => id && ctx.apriVoce(id, true), 0); }}>Duplica</button>
        <span className="spazio" />
        {!conf ? <button className="btn rosso" onClick={() => setConf(true)}>Elimina voce</button> : (
          <span className="conferma">Eliminare la voce {r.n}? <button className="btn pieno-r" onClick={() => applica((x) => K.togliVoce(x, i))}>Elimina</button><button className="btn" onClick={() => setConf(false)}>No</button></span>
        )}
      </div>
    </div>
  );
}

// «Vedi voce»: l'elenco delle voci precedenti si costruisce solo quando si apre il menu
// (in un computo lungo sono migliaia di opzioni per ogni riga di misura)
function SelVedi({ valore, prima, onCambia }) {
  const [tutte, setTutte] = useState(false);
  const scelta = prima.find((p) => p.v.id === valore);
  return (
    <select className="campo vedi-sel" value={valore} onChange={(e) => onCambia(e.target.value)} onPointerDown={() => setTutte(true)} onFocus={() => setTutte(true)} onKeyDown={() => setTutte(true)} aria-label="Vedi voce">
      <option value="">—</option>
      {tutte ? prima.map((p) => <option key={p.v.id} value={p.v.id}>{p.n}. {p.v.tariffa}</option>) : valore && <option value={valore}>{scelta ? scelta.n + ". " + scelta.v.tariffa : valore}</option>}
    </select>
  );
}

function Voce({ r, ctx }) {
  const aperta = ctx.aperte.has(r.v.id);
  const attiva = ctx.attiva === r.v.id;
  const nDwg = (r.v.misure ?? []).filter((m) => m.dwg).length;
  return (
    <div className={"voce" + (aperta ? " aperta" : "") + (attiva ? " attiva" : "") + (ctx.drag?.id === r.v.id ? " trascinata" : "") + (ctx.drag?.over === "v:" + r.v.id ? " sopra" : "")} data-drop={"v:" + r.v.id}>
      <div className="voce-head" role="button" tabIndex={0} aria-expanded={aperta}
        onClick={() => ctx.clicVoce(r.v.id)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ctx.clicVoce(r.v.id); } }}>
        <span className="c-num">
          <span className="nn">
            {ctx.modifica && !ctx.cercando && (
              <span className="maniglia" title="Trascina per spostare la voce" aria-label="Trascina per spostare" onPointerDown={(e) => ctx.iniziaDrag(e, r.v.id, r.n + ". " + (r.v.tariffa || "") + " " + (r.v.descrizione || "").slice(0, 80))} onClick={(e) => e.stopPropagation()}>
                <svg viewBox="0 0 10 16" aria-hidden="true"><g fill="currentColor">{[3, 8, 13].map((y) => <React.Fragment key={y}><circle cx="2.5" cy={y} r="1.4" /><circle cx="7.5" cy={y} r="1.4" /></React.Fragment>)}</g></svg>
              </span>
            )}
            {r.n}
          </span>
          <span className="tar">{r.v.tariffa}</span>
        </span>
        <span className="c-des">
          <span className="des">{r.v.descrizione || <em className="np">senza descrizione</em>}</span>
          <span className="imp">{r.v.impresa}{nDwg > 0 && <span className="tag-dwg"><IcoDwg /> {nDwg}</span>}{r.errori > 0 && <span className="tag-err" title="Apri la voce e correggi le misure in rosso: finché non si leggono restano fuori dal totale">{r.errori === 1 ? "1 misura da correggere" : r.errori + " misure da correggere"}</span>}{attiva && <span className="tag-att">voce attiva</span>}
            {ctx.modifica && (
              <button className={"btn-edita" + (ctx.editor.has(r.v.id) ? " on" : "")} aria-pressed={ctx.editor.has(r.v.id)}
                title="Mostra e modifica tariffa, prezzo, categorie e descrizione"
                onClick={(e) => { e.stopPropagation(); ctx.toggleEditor(r.v.id); }}>
                ✎ {ctx.editor.has(r.v.id) ? "Chiudi" : "Edita voce"}
              </button>
            )}
          </span>
        </span>
        <span className="c-q">{fmt(r.quantita)} <small>{r.v.um}</small>
          {ctx.salVista != null && r.quantita > 0 && (
            <span className="sal-voce" title={"Eseguito al SAL " + String(ctx.salVista + 1).padStart(2, "0") + ": " + fmt(r.salQ[ctx.salVista]) + " " + (r.v.um || "")}>
              <span className="sal-bar"><span style={{ width: Math.min(100, (100 * r.salQ[ctx.salVista]) / r.quantita) + "%" }} className={r.salQ[ctx.salVista] > r.quantita + 0.005 ? "oltre" : ""} /></span>
              {fmt((100 * r.salQ[ctx.salVista]) / r.quantita, 0)}%
            </span>
          )}
        </span>
        {ctx.est && <span className="c-p">{r.v.prezzo != null ? fmt(r.v.prezzo) : <em className="np">n.p.</em>}</span>}
        {ctx.est && <span className="c-i">{fmt(r.importo)}</span>}
      </div>
      {aperta && (
        <>
          {ctx.modifica && ctx.editor.has(r.v.id) && <EditorVoce r={r} ctx={ctx} />}
          <TabellaMisure r={r} ctx={ctx} />
        </>
      )}
    </div>
  );
}

function Gruppo({ g, liv, path, ctx }) {
  const k = path.join("/");
  const chiuso = ctx.chiusi.has(k);
  const [rin, setRin] = useState(null);
  const n = (gg) => gg.voci.length + gg.figli.reduce((a, f) => a + n(f), 0);
  return (
    <div className={"gruppo liv" + liv} id={"cap-" + k.replace(/[^A-Za-z0-9]+/g, "-")}>
      <div className={"g-head" + (ctx.drag?.over === "g:" + k ? " sopra" : "")} data-drop={"g:" + JSON.stringify(path)} role="button" tabIndex={0} onClick={() => ctx.toggleChiuso(k)} onKeyDown={(e) => { if (e.key === "Enter") ctx.toggleChiuso(k); }}>
        <Chev open={!chiuso} />
        <span className="g-nome">
          {rin !== null ? (
            <span onClick={(e) => e.stopPropagation()}>
              <input className="campo" autoFocus value={rin} onChange={(e) => setRin(e.target.value)}
                onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") { ctx.applica((x) => K.rinominaGruppo(x, path, rin)); setRin(null); } if (e.key === "Escape") setRin(null); }}
                onBlur={() => { ctx.applica((x) => K.rinominaGruppo(x, path, rin)); setRin(null); }} />
            </span>
          ) : (
            <>
              <span className="g-tag">{liv === 0 ? "S" : liv === 1 ? "C" : "Sc"}{g.num} </span>
              {g.nome}
            </>
          )}
        </span>
        {ctx.modifica ? (
          <span className="g-azioni" onClick={(e) => e.stopPropagation()}>
            <button title="Sposta su" onClick={() => ctx.applica((x) => K.spostaGruppo(x, path, -1))}>↑</button>
            <button title="Sposta giù" onClick={() => ctx.applica((x) => K.spostaGruppo(x, path, 1))}>↓</button>
            <button onClick={() => setRin(g.nome)}>Rinomina</button>
            {liv > 0 && <button onClick={() => ctx.nuovaVoce({ supcat: path[0], cat: path[1], subcat: path[2] })}>+ voce</button>}
          </span>
        ) : (
          <span className="g-n">{n(g)} voci</span>
        )}
        {ctx.est && <span className="g-tot">{fmt(g.tot)}</span>}
      </div>
      {!chiuso && (
        <>
          {g.voci.map((r) => <Voce key={r.v.id} r={r} ctx={ctx} />)}
          {g.figli.map((f) => <Gruppo key={f.nome} g={f} liv={liv + 1} path={[...path, f.nome]} ctx={ctx} />)}
        </>
      )}
    </div>
  );
}

const r2 = (x) => Math.round(x * 100) / 100;
function Marchio() {
  return (
    <svg className="marchio-segno" viewBox="0 0 26 26" aria-hidden="true">
      <rect x="1" y="1" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M1 9h24M1 17h24M9 1v24" stroke="currentColor" strokeWidth="1.4" />
      <rect x="11" y="11" width="12" height="4" fill="currentColor" />
    </svg>
  );
}
// indice laterale dei capitoli: importo e avanzamento del SAL scelto; clic = va al capitolo
function IndiceCapitoli({ alb, rs, salK, tot, onVai }) {
  const voci = [];
  for (const s of alb) for (const c of s.figli) voci.push({ chiave: s.nome + "/" + c.nome, nome: c.nome, tot: c.tot, sup: alb.length > 1 ? s.nome : null });
  const ese = {};
  if (salK != null) for (const r of rs) { const k = r.supcat + "/" + r.cat; ese[k] = (ese[k] ?? 0) + (r.salI[salK] ?? 0); }
  const eseTot = salK != null ? rs.reduce((a, r) => a + (r.salI[salK] ?? 0), 0) : 0;
  let supPrec = null;
  return (
    <nav className="indice" aria-label="Capitoli">
      <p className="indice-tit">Capitoli</p>
      <div className="indice-lista">
        {voci.map((v) => {
          const pc = salK != null && v.tot > 0 ? Math.min(100, (100 * (ese[v.chiave] ?? 0)) / v.tot) : null;
          const testaSup = v.sup && v.sup !== supPrec ? (supPrec = v.sup) : null;
          return (
            <React.Fragment key={v.chiave}>
              {testaSup && <span className="indice-sup">{testaSup}</span>}
              <button className={"indice-voce" + (v.tot ? "" : " vuota")} onClick={() => onVai(v.chiave)}>
                <span className="iv-nome">{v.nome}</span>
                <span className="iv-tot">{v.tot ? fmt(v.tot, 0) : "—"}</span>
                {pc != null && <span className="iv-bar"><span style={{ width: pc + "%" }} className={(ese[v.chiave] ?? 0) > v.tot + 0.005 ? "oltre" : ""} /></span>}
              </button>
            </React.Fragment>
          );
        })}
      </div>
      <div className="indice-tot">
        <span className="lbl">Totale lavori</span>
        <span className="it-num">€ {fmt(tot)}</span>
        {salK != null && <span className="it-sal">eseguito al SAL {String(salK + 1).padStart(2, "0")} · {tot ? fmt((100 * eseTot) / tot, 0) : 0}%</span>}
      </div>
    </nav>
  );
}

function Riepilogo({ righe, sal }) {
  const tot = r2(righe.reduce((a, r) => a + r.tot, 0));
  const ese = r2(righe.reduce((a, r) => a + (r.ese ?? 0), 0));
  const Barra = ({ tot: t, ese: e }) => {
    const pc = t > 0 ? (100 * e) / t : e > 0 ? 100 : 0;
    return (
      <span className="avanz" title={fmt(pc, 1) + "% eseguito"}>
        <span className="sal-bar"><span style={{ width: Math.min(100, pc) + "%" }} className={e > t + 0.005 ? "oltre" : ""} /></span>
        <span className="avanz-pc">{t > 0 || e > 0 ? fmt(pc, 0) + "%" : ""}</span>
      </span>
    );
  };
  const esito = (t, e) => { const d = r2(t - e); return <span className={"q-sforo" + (d < 0 ? " neg" : d > 0 ? " pos" : "")}>{fmt(d)}</span>; };
  return (
    <div className={"barre" + (sal ? " con-sal" : "")}>
      {sal && (
        <div className="barra intest-q">
          <span className="b-num" /><span className="b-nome" /><span className="b-tot">Da computo</span>
          <span className="b-tot">Eseguito</span><span className="b-tot">Rimanente</span><span className="b-tot" title="Da computo meno eseguito: positivo = risparmio, negativo = sforo">Risparmio / sforo</span><span>Avanzamento</span>
        </div>
      )}
      {righe.map((r, i) => (
        <div key={i} className={"barra" + (r.tot || r.ese ? "" : " vuota")}>
          <span className="b-num">{i + 1}</span>
          <span className="b-nome">{r.nome}</span>
          <span className="b-tot">{fmt(r.tot)}</span>
          {sal && <><span className="b-tot">{fmt(r.ese)}</span><span className="b-tot">{fmt(Math.max(0, r2(r.tot - r.ese)))}</span><span className="b-tot">{esito(r.tot, r.ese)}</span><Barra tot={r.tot} ese={r.ese} /></>}
        </div>
      ))}
      {sal && (
        <div className="barra tot-q">
          <span className="b-num" /><span className="b-nome">TOTALE</span><span className="b-tot">{fmt(tot)}</span>
          <span className="b-tot">{fmt(ese)}</span><span className="b-tot">{fmt(Math.max(0, r2(tot - ese)))}</span><span className="b-tot">{esito(tot, ese)}</span><Barra tot={tot} ese={ese} />
        </div>
      )}
    </div>
  );
}
function GestioneSal({ c, applica, salVista, setSalVista, modifica }) {
  const [conf, setConf] = useState(false);
  const n = c.sal?.length ?? 0;
  return (
    <div className="sal-pannello">
      <span className="lbl">SAL</span>
      {n === 0 && <span className="aiuto">Nessun SAL. Con «+ Nuovo SAL» inserisci per ogni voce le quantità eseguite (progressive), come nelle colonne SAL dell'Excel.</span>}
      {(c.sal ?? []).map((x, k) => (
        <span key={k} className={"sal-chip" + (salVista === k ? " on" : "")}>
          <button onClick={() => setSalVista(salVista === k ? null : k)} aria-pressed={salVista === k}>SAL {String(k + 1).padStart(2, "0")}</button>
          {modifica ? <Campo classe="sal-data" valore={x.data ?? ""} placeholder="data" label={"Data SAL " + (k + 1)} onCambia={(t) => applica((y) => ({ ...y, sal: y.sal.map((z, h) => (h === k ? { ...z, data: t } : z)) }), "sd" + k)} /> : x.data && <small>{x.data}</small>}
        </span>
      ))}
      {modifica && <button className="btn" onClick={() => { applica((y) => K.nuovoSal(y, new Date().toLocaleDateString("it-IT"))); setSalVista(n); }}>+ Nuovo SAL</button>}
      {modifica && n > 0 && (!conf ? <button className="link rosso-t" onClick={() => setConf(true)}>elimina SAL {String(n).padStart(2, "0")}</button> : (
        <span className="conferma">Eliminare il SAL {String(n).padStart(2, "0")} con tutte le sue quantità? <button className="btn pieno-r" onClick={() => { applica((y) => K.togliUltimoSal(y)); setSalVista(n > 1 ? n - 2 : null); setConf(false); }}>Elimina</button><button className="btn" onClick={() => setConf(false)}>No</button></span>
      ))}
    </div>
  );
}
function Quadro({ c, rs, salVista, setSalVista, applica, modifica }) {
  const tot = K.totale(rs);
  const k = salVista;
  const sal = k != null;
  const somma = (chiave) => {
    const m = new Map();
    for (const r of rs) {
      const nm = chiave(r);
      const o = m.get(nm) ?? { nome: nm, tot: 0, ese: 0 };
      o.tot = r2(o.tot + (r.importo ?? 0));
      if (sal) o.ese = r2(o.ese + (r.salI[k] ?? 0));
      m.set(nm, o);
    }
    return m;
  };
  const imp = [...somma((r) => r.v.impresa || "NON ASSEGNATE").values()];
  const sup = [...somma((r) => r.supcat).values()];
  const mc = somma((r) => r.cat);
  const cats = [...new Set([...rs.map((r) => r.cat), ...(c.ordine_capitoli ?? [])])].map((n) => mc.get(n) ?? { nome: n, tot: 0, ese: 0 });
  const np = rs.filter((r) => r.v.prezzo == null && r.quantita).length;
  const errori = rs.reduce((a, r) => a + r.errori, 0);
  const conDwg = rs.filter((r) => (r.v.misure ?? []).some((m) => m.dwg)).length;
  const eseTot = sal ? r2(rs.reduce((a, r) => a + (r.salI[k] ?? 0), 0)) : 0;
  return (
    <div className="quadro">
      <div className="qe-tot">
        <div><span className="lbl">Totale lavori</span><span className="mid">€ {fmt(tot)}</span></div>
        {sal && <div><span className="lbl">Eseguito al SAL {String(k + 1).padStart(2, "0")}</span><span className="mid">€ {fmt(eseTot)} <small>{tot ? fmt((100 * eseTot) / tot, 1) + "%" : ""}</small></span></div>}
        <div><span className="lbl">Voci</span><span className="mid">{rs.length}</span></div>
        <div><span className="lbl">Voci senza prezzo</span><span className={"mid" + (np ? " warn" : "")}>{np}</span></div>
        {errori > 0 && <div><span className="lbl">Righe con misure da correggere</span><span className="mid warn">{errori}</span></div>}
        <div><span className="lbl">Voci misurate da disegno</span><span className="mid">{conDwg}</span></div>
      </div>
      <GestioneSal c={c} applica={applica} salVista={salVista} setSalVista={setSalVista} modifica={modifica} />
      <h3>Riepilogo per impresa</h3>
      <Riepilogo righe={imp} sal={sal} />
      <h3>Riepilogo super categorie</h3>
      <Riepilogo righe={sup} sal={sal} />
      <h3>Riepilogo categorie</h3>
      <Riepilogo righe={cats} sal={sal} />
      <p className="nota">Importi calcolati come nel generatore PriMus (parziali arrotondati a 2 decimali).{sal ? " Eseguito = quantità progressive del SAL × prezzo; risparmio/sforo = da computo meno eseguito." : ""}</p>
    </div>
  );
}

// ---------- worker ----------
function useWorker(url, opzioni) {
  // url: percorso del worker, oppure funzione asincrona che crea il Worker (versione locale)
  const ref = useRef(null);
  const attese = useRef(new Map());
  const [stato, setStato] = useState(null);
  const chiama = useCallback(async (msg, trasferisci, etichette) => {
    if (!ref.current) {
      try {
        setStato(etichette?.avvio ?? "Avvio…");
        const w = typeof url === "function" ? await url() : new Worker(url, opzioni);
        w.onmessage = (e) => {
          const d = e.data;
          if (d.stato) { setStato((etichette?.[d.stato] ?? "Lavoro…") + (d.pct != null ? " " + d.pct + "%" : "")); return; }
          attese.current.get(d.id)?.(d);
          attese.current.delete(d.id);
          // il worker chiede di essere ricreato (es. lettore DWG da ripetere con quello di riserva)
          if (d.riavvia) { w.terminate(); if (ref.current === w) ref.current = null; }
        };
        w.onerror = (e) => {
          attese.current.forEach((f) => f({ ok: false, errore: "il lettore non si è avviato in questo browser" + (e?.message ? " (" + e.message + ")" : "") }));
          attese.current.clear();
          ref.current = null;
          setStato(null);
        };
        ref.current = w;
      } catch (e) {
        setStato(null);
        return { ok: false, errore: "worker non disponibile" + (e?.message ? " (" + e.message + ")" : "") };
      }
    }
    setStato(etichette?.avvio ?? "Avvio…");
    const id = Date.now() + Math.random();
    const r = await new Promise((res) => { attese.current.set(id, res); ref.current.postMessage({ id, ...msg }, trasferisci ?? []); });
    setStato(null);
    return r;
  }, [url]);
  return [chiama, stato];
}

// impronta del testo del computo (cyrb53): uguale a quella che calcola il server, per capire se è cambiato altrove
function impronta(t) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < t.length; i++) { const ch = t.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const VUOTO = () => ({ tipo: "estimativo", titolo_lavori: "LAVORI A MISURA", intestazione: { oggetto: "Nuovo computo", data: new Date().toLocaleDateString("it-IT") }, imprese: [], voci: [], ordine_capitoli: [...K.CATEGORIE_PREDEFINITE], supercategorie: [], sottocategorie: [], fogli_excel: "categoria" });

function App() {
  const { stato, lista, dbRef } = useComputi();
  const [selId, setSelId] = useState(() => ls.get("cdwg-sel"));
  const [locale, setLocale] = useState(null);
  const [tab, setTab] = useState("computo");
  const [chiusi, setChiusi] = useState(new Set());
  const [aperte, setAperte] = useState(new Set());
  const [attiva, setAttiva] = useState(null);
  const [cerca, setCerca] = useState("");
  const [msg, setMsg] = useState("");
  // il computo è sempre modificabile (niente più interruttore «Modifica»)
  const modifica = true;
  const [pendente, setPendente] = useState(null);
  const [salvo, setSalvo] = useState(false);
  const [ultimoAuto, setUltimoAuto] = useState(null);
  const [vista, setVista] = useState(() => ls.get("cdwg-vista") || "entrambi");
  const [modelli, setModelli] = useState({});
  const [evidReq, setEvidReq] = useState(null);
  const assetsRef = useRef(undefined);
  const [puoAsset, setPuoAsset] = useState(true);
  const { s, carica, applica, annulla, ripeti } = useStoria();

  const doc = locale ?? lista.find((d) => d.id === selId) ?? lista[0] ?? null;
  const base = useMemo(() => { try { return doc ? K.normalizza(JSON.parse(doc.json)) : null; } catch { return null; } }, [doc?.id, doc?.json]);
  const baseJ = useMemo(() => (base ? JSON.stringify(base) : ""), [base]);
  const c = s?.c ?? base;
  const sporco = !!s && JSON.stringify(s.c) !== baseJ;
  const ultimo = useRef("");
  const bozzaRef = useRef(null); // bozza da rimettere sopra il documento { per, c }: vale solo per quello, mai per il computo aperto dopo
  const ultimoJ = useRef("");
  useEffect(() => {
    const k = (doc?.id ?? "") + "|" + baseJ.length + "|" + (doc?.aggiornato ?? "");
    if (k === ultimo.current) return;
    const nuovoDoc = !ultimo.current.startsWith((doc?.id ?? "") + "|");
    ultimo.current = k;
    const cur = s ? JSON.stringify(s.c) : "";
    const pulito = !s || cur === ultimoJ.current;
    if (nuovoDoc || (pulito && cur !== baseJ)) {
      carica(base);
      const b = bozzaRef.current;
      bozzaRef.current = null;
      if (b && b.per === doc?.aggiornato) applica(() => b.c);
    }
    ultimoJ.current = baseJ;
    // «aggiornato» serve quando il documento nuovo ha lo stesso testo di quello aperto (bozza di un computo mai salvato)
  }, [doc?.id, baseJ, doc?.aggiornato]);

  const toast = useCallback((t) => setMsg(t), []);
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(""), 4500); return () => clearTimeout(t); } }, [msg]);

  const rs = useMemo(() => (c ? K.calcola(c) : []), [c]);
  const filtrate = useMemo(() => {
    const q = cerca.trim().toLowerCase();
    return q ? rs.filter((r) => [r.v.tariffa, r.v.descrizione, r.cat, r.v.impresa].some((x) => (x ?? "").toLowerCase().includes(q))) : rs;
  }, [rs, cerca]);
  const alb = useMemo(() => K.albero(filtrate), [filtrate]);
  const est = (c?.tipo ?? "estimativo") !== "metrico";
  const tot = K.totale(rs);
  const nomi = useMemo(() => {
    const u = (a) => [...new Set(a.filter(Boolean))];
    return {
      sup: u(rs.map((r) => r.v.supcat)), cat: u([...rs.map((r) => r.v.cat), ...(c?.ordine_capitoli ?? [])]), sub: u(rs.map((r) => r.v.subcat)),
      imp: (c?.imprese ?? []).map((x) => (typeof x === "string" ? x : x.nome)),
      um: u(["mq", "mc", "m", "ml", "kg", "cad", "a corpo", "ore", ...rs.map((r) => r.v.um)]),
    };
  }, [rs, c]);

  const voceAttiva = useMemo(() => {
    const r = rs.find((x) => x.v.id === attiva);
    return r ? { ...r.v, _n: r.n, _idx: r.idx } : null;
  }, [rs, attiva]);

  const scegli = (id) => {
    setLocale(null); setSelId(id); ls.set("cdwg-sel", id);
    setAperte(new Set()); setAttiva(null); setPendente(null); setEvidReq(null); ultimo.current = "";
  };
  const cambia = (id) => (sporco && id !== doc?.id ? setPendente(() => () => scegli(id)) : scegli(id));
  const seSalvato = (fn) => (sporco ? setPendente(() => fn) : fn());

  // ---- versione locale: progetto su file + bozza automatica nel browser
  const handleRef = useRef(null);
  // desktop: computo dell'account aperto ({ id, aggiornato, nome }), in alternativa al file sul disco
  const [conto, setConto] = useState(null);
  const contoRef = useRef(null);
  contoRef.current = conto;
  // un salvataggio alla volta: Ctrl+S durante il salvataggio automatico aspetta che finisca
  const codaSalva = useRef(Promise.resolve());
  const ricordaConto = (k) => { contoRef.current = k; setConto(k); };
  const [conflitto, setConflitto] = useState(false); // salvataggio automatico in pausa (modificato altrove)
  const [bozza, setBozza] = useState(null);
  const inIntro = useRef(false); // introduzione in corso nel programma: il computo di esempio non diventa la bozza da riprendere
  const riprendiBozza = () => {
    const b = bozza;
    setBozza(null);
    ultimo.current = "";
    setModelli(b.modelli ?? {});
    setFileNome(b.fileNome ?? null);
    handleRef.current = null; setConto(null);
    const aggiornato = "b" + Date.now();
    bozzaRef.current = b.base && b.base !== b.json ? { per: aggiornato, c: JSON.parse(b.json) } : null;
    setLocale({ id: "locale", nome: b.nome || "Computo", json: b.base ?? b.json, aggiornato });
  };
  const apriInput = useRef(null);
  const [fileNome, setFileNome] = useState(null);
  const modelliUsati = (x) => Object.fromEntries((x.disegni ?? []).filter((d) => modelli[d.id]).map((d) => [d.id, modelli[d.id]]));
  const salvaLocale = async (conNome, auto) => {
    if (DESKTOP && (conNome || !handleRef.current) && !(await puoSalvareNuovo())) { setLimiteFree(true); return false; }
    setSalvo(true);
    try {
      const nome = fileNome || ((c.nome_file || c.intestazione?.oggetto || "computo").replace(/[\\/:*?"<>|]+/g, " ").trim() + ".computo.json");
      const testo = JSON.stringify({ ...c, _disegni_dati: modelliUsati(c) });
      const r = await LOC.salvaSuFile(nome, testo, handleRef.current, conNome);
      if (!r.ok) return false;
      handleRef.current = r.handle; setConto(null); // «Salva con nome» di un computo dell'account: ora è un file
      setFileNome(r.nome);
      registraFile(r.handle, c);
      setLocale((d) => ({ ...(d ?? {}), id: "locale", nome: c.intestazione?.oggetto || r.nome, json: JSON.stringify(c), aggiornato: new Date().toISOString() }));
      if (auto) setUltimoAuto(new Date());
      else toast(r.scaricato ? "Scaricato " + r.nome + " (nella cartella Download)" : "Salvato " + r.nome);
      return true;
    } finally { setSalvo(false); }
  };
  useEffect(() => {
    if (!FILE) return;
    let vivo = true;
    LOC.bozzaLeggi().then((b) => {
      if (!vivo) return;
      setLocale({ id: "locale", nome: "Nuovo computo", json: JSON.stringify(VUOTO()), aggiornato: "n" });
      if (b?.json) setBozza(b);
    });
    return () => { vivo = false; };
  }, []);
  useEffect(() => {
    if (!FILE || !c || (bozza && !sporco) || inIntro.current) return;
    const t = setTimeout(() => LOC.bozzaScrivi({ json: JSON.stringify(c), base: doc?.json, nome: doc?.nome, fileNome, modelli: modelliUsati(c) }), 1200);
    return () => clearTimeout(t);
  }, [c, modelli, fileNome, doc?.json]);

  // disegni appena caricati nell'account: si segna il loro id nel computo aperto, senza toccare il resto
  const segnaAsset = (x) => applica((y) => ({ ...y, disegni: (y.disegni ?? []).map((g) => { const a = !g.asset && x.disegni?.find((d) => d.id === g.id)?.asset; return a ? { ...g, asset: a } : g; }) }));
  const salvaConto = async (auto, sovrascrivi, copia) => {
    const k = contoRef.current;
    setSalvo(true);
    if (!k) {
      // computo nuovo: si crea nell'account (con i disegni aperti) e da qui in poi si salva lì
      try {
        let x = c;
        for (const d of x.disegni ?? []) {
          if (d.asset || !modelli[d.id]) continue;
          const r = await window.ctDesktop.account.caricaDisegno(modelli[d.id]);
          if (r.ok) x = { ...x, disegni: x.disegni.map((g) => (g.id === d.id ? { ...g, asset: r.dati } : g)) };
        }
        if (x !== c) segnaAsset(x); // subito: se il salvataggio poi non riesce, al tentativo dopo non si ricaricano
        const r = await chiediConto("POST", "/api/desktop/computi", { computo: x, totale: K.totale(K.calcola(x)) });
        const nome = x.intestazione?.oggetto || "Computo";
        ricordaConto({ id: r.id, aggiornato: r.aggiornato, nome, impronta: impronta(JSON.stringify(x)) }); setConflitto(false);
        setFileNome(nome);
        if (x !== c) applica(() => x);
        setLocale((d) => ({ ...(d ?? {}), id: "locale", nome, json: JSON.stringify(x), aggiornato: new Date().toISOString() }));
        toast("Salvato nel tuo account: lo trovi in I miei computi e online");
        return true;
      } catch (e) { toast("Salvataggio nell'account non riuscito: " + e.message); return false; }
      finally { setSalvo(false); }
    }
    try {
      // i disegni aperti nel programma e non ancora nell'account si caricano prima del computo
      let x = c;
      for (const d of x.disegni ?? []) {
        if (d.asset || !modelli[d.id]) continue;
        const r = await window.ctDesktop.account.caricaDisegno(modelli[d.id]);
        if (r.ok) x = { ...x, disegni: x.disegni.map((g) => (g.id === d.id ? { ...g, asset: r.dati } : g)) };
      }
      if (x !== c) segnaAsset(x); // subito: se il salvataggio poi non riesce, al tentativo dopo non si ricaricano
      const r = await chiediConto("PUT", "/api/desktop/computi/" + k.id, { computo: x, totale: K.totale(K.calcola(x)), aggiornato: k.aggiornato, impronta: k.impronta, sovrascrivi: !!sovrascrivi, copia: !!copia });
      // computo dello studio cambiato da un collega: la mia versione è diventata un computo nuovo, si continua su quello
      if (r.copia) {
        x = { ...x, intestazione: { ...x.intestazione, oggetto: r.nome } };
        ricordaConto({ ...k, id: r.id, nome: r.nome, aggiornato: r.aggiornato, impronta: impronta(JSON.stringify(x)) });
        setConflitto(false);
        applica(() => x);
        toast("Salvato come copia nell'account: «" + r.nome + "». L'originale resta come l'ha lasciato il collega.");
        return true;
      }
      ricordaConto({ ...k, aggiornato: r.aggiornato, impronta: impronta(JSON.stringify(x)) });
      setConflitto(false);
      if (x !== c) applica(() => x);
      setLocale((d) => ({ ...(d ?? {}), id: "locale", nome: x.intestazione?.oggetto || k.nome, json: JSON.stringify(x), aggiornato: new Date().toISOString() }));
      if (auto) setUltimoAuto(new Date()); else toast("Salvato nel tuo account");
      return true;
    } catch (e) {
      if (e.codice === 409 && e.studio) {
        if (auto) { setConflitto(true); toast("Un collega ha modificato questo computo dello studio: il salvataggio automatico è in pausa. Premi Salva per salvare la tua versione come copia."); return false; }
        if (confirm("Un collega ha modificato questo computo dello studio dopo che l'hai aperto qui, e il suo lavoro non si sovrascrive.\n\nOK: salva la tua versione come copia nell'account (computo nuovo «… (copia di …)»).\nAnnulla: non salvare (puoi tenerne una copia sul computer con «Salva con nome»).")) return salvaConto(false, false, true);
        return false;
      }
      if (e.codice === 409) {
        if (auto) { setConflitto(true); toast("Questo computo è stato modificato altrove (app online o AI): il salvataggio automatico è in pausa. Premi Salva per decidere."); return false; }
        if (confirm("Questo computo è stato modificato altrove (app online o AI) dopo che l'hai aperto qui.\n\nOK: sovrascrivi con la versione che vedi in questo programma.\nAnnulla: non salvare (puoi tenerne una copia sul computer con «Salva con nome»).")) return salvaConto(false, true);
        return false;
      }
      if (auto) setConflitto(true);
      toast("Salvataggio nell'account non riuscito: " + e.message);
      return false;
    } finally { setSalvo(false); }
  };
  const salva = (conNome, auto) => {
    const p = codaSalva.current.then(() => salvaOra(conNome, auto));
    codaSalva.current = p.catch(() => {});
    return p;
  };
  const salvaOra = async (conNome, auto) => {
    if (!c) return false;
    if (FILE && conNome !== true && (contoRef.current || (!handleRef.current && !auto && nelConto()))) return salvaConto(auto);
    if (FILE) return salvaLocale(conNome === true, auto);
    const db = dbRef.current;
    if (!db) { toast("Salvataggio non disponibile qui: usa Esporta JSON."); return false; }
    setSalvo(true);
    try {
      const dati = { ...(c.codice_pratica !== undefined ? { codice_pratica: c.codice_pratica } : {}), json: JSON.stringify(c), totale: K.totale(K.calcola(c)), aggiornato: new Date().toISOString(), nome: doc?.nome && doc.id !== "locale" ? doc.nome : c.intestazione?.oggetto || "Computo" };
      if (!doc || doc.id === "locale") {
        const r = await db.col.add({ ...dati, codice_pratica: c.codice_pratica ?? "" });
        setLocale(null); setSelId(r.id); ls.set("cdwg-sel", r.id);
      } else {
        // online, computo dello studio: se un collega lo sta modificando non si sovrascrive, si salva una copia
        const uso = await window.ctOnline?.prendiComputo?.(doc.id);
        if (uso && !uso.libero) {
          const nome = copiaDi(dati.nome, (await window.ctOnline.utente().catch(() => null))?.full_name);
          const x = { ...c, intestazione: { ...c.intestazione, oggetto: nome } };
          const r = await db.col.add({ ...dati, nome, json: JSON.stringify(x), codice_pratica: c.codice_pratica ?? "" });
          setSelId(r.id); ls.set("cdwg-sel", r.id);
          toast(`${uso.chi} sta modificando questo computo dello studio: la tua versione è salvata come copia, «${nome}».`);
          return true;
        }
        await db.col.doc(doc.id).update(dati);
      }
      if (auto) setUltimoAuto(new Date()); else toast("Salvato");
      return true;
    } catch (e) {
      toast(["permission_denied", "not_granted", "invalid_argument"].includes(e?.code) ? "Non puoi salvare: con l'accesso in sola lettura i computi non si salvano. Chiedi al proprietario l'accesso come Contributore, oppure usa Esporta JSON." : "Salvataggio non riuscito: riprova.");
      return false;
    } finally { setSalvo(false); }
  };

  // ---- export: anteprima di stampa con PDF ed Excel generati nel browser
  const [anteprima, setAnteprima] = useState(null); // "pdf" | "excel"
  const scarica = async (nome, blob) => {
    const dl = FILE ? { save: async ({ filename, data }) => LOC.scarica(filename, data) } : await window.claude?.use("downloads").catch(() => null);
    if (!dl) { toast("Download non disponibile in questa vista."); return false; }
    try { await dl.save({ filename: nome, data: blob }); toast("Salvato " + nome); return true; }
    catch (e) { toast(e?.code === "declined" ? "Download annullato" : "Download non riuscito (" + (e?.code || e?.message || "errore") + ")"); return false; }
  };
  const esporta = async (tipo) => {
    if (!c) return;
    if (tipo === "json") { await scarica((c.nome_file || doc?.nome || "computo") + ".json", new Blob([JSON.stringify(c, null, 2)], { type: "application/json" })); return; }
    setAnteprima(tipo);
  };
  const [leggoXls, setLeggoXls] = useState(null);
  const [daXls, setDaXls] = useState(null); // modifiche fatte in Excel riportate all'apertura { per: documento, modifiche, ignorate, originale }
  const apriComputo = async (file, handle) => {
    if (!file) return;
    if (FILE) { setConto(null); setBozza(null); handleRef.current = /\.json$/i.test(file.name) ? handle ?? null : null; setFileNome(/\.json$/i.test(file.name) ? file.name : null); setAttiva(null); setAperte(new Set()); }
    if (/\.xls[xm]$/i.test(file.name)) {
      let v;
      setLeggoXls("Leggo l'Excel…");
      try { v = await (await caricaLib()).leggiExcel(await file.arrayBuffer()); }
      catch (e) { toast("Non riesco a leggere l'Excel: " + (e?.message || e)); return; }
      finally { setLeggoXls(null); }
      const { computo, ...esito } = v;
      const r = { json: JSON.stringify(computo) };
      const aggiornato = new Date().toISOString();
      setDaXls(esito.modifiche.length || esito.ignorate.length ? { ...esito, per: aggiornato } : null);
      ultimo.current = "";
      setLocale({ id: "locale", nome: computo.intestazione?.oggetto || file.name, json: r.json, aggiornato });
      if (FILE) setModelli({});
      toast("Aperto " + file.name + " (" + computo.voci.length + " voci)" + (FILE ? "" : ": con Salva entra nell'elenco"));
      return;
    }
    try {
      const v = JSON.parse(await file.text());
      if (!Array.isArray(v.voci)) throw new Error();
      const dati = v._disegni_dati;
      delete v._disegni_dati;
      if (FILE) setModelli(dati ?? {});
      else if (dati) setModelli((x) => ({ ...x, ...dati }));
      ultimo.current = "";
      setLocale({ id: "locale", nome: v.intestazione?.oggetto || file.name, json: JSON.stringify(v), aggiornato: new Date().toISOString() });
      toast("Aperto " + file.name + (FILE ? "" : ": con Salva entra nell'elenco"));
      if (FILE) registraFile(handleRef.current, v);
    } catch { toast("Il file non è un computo JSON valido (manca l'elenco «voci»)."); }
  };
  // mette a schermo un computo che non sta in nessun file né nell'account (introduzione del programma); la bozza resta da riprendere
  const apriSenzaFile = (x) => {
    ultimo.current = "";
    setConto(null); setConflitto(false); handleRef.current = null; setFileNome(null); setModelli({}); setAttiva(null); setAperte(new Set());
    setLocale({ id: "locale", nome: x.intestazione?.oggetto || "Nuovo computo", json: JSON.stringify(x), aggiornato: new Date().toISOString() });
  };
  const nuovoComputo = (iniziale = VUOTO()) => {
    ultimo.current = "";
    if (FILE) { setConto(null); setBozza(null); handleRef.current = null; setFileNome(null); setModelli({}); setAttiva(null); setAperte(new Set()); }
    setLocale({ id: "locale", nome: iniziale.intestazione?.oggetto || "Nuovo computo", json: JSON.stringify(iniziale), aggiornato: new Date().toISOString() });
    setTab("dati"); // si comincia dalle informazioni iniziali
  };

  // ---- pagina iniziale «I miei computi» (programma desktop e versione online)
  const [home, setHome] = useState(CON_HOME);
  const [recenti, setRecenti] = useState(null); // desktop: file aperti o salvati di recente
  const aggiornaRecenti = useCallback(() => { if (DESKTOP) window.ctDesktop.computi.elenco().then(setRecenti, () => setRecenti([])); }, []);
  useEffect(() => { if (home) aggiornaRecenti(); }, [home]);
  function registraFile(percorso, x) {
    if (!DESKTOP || typeof percorso !== "string") return;
    let totale = 0;
    try { totale = K.totale(K.calcola(K.normalizza(x))); } catch {}
    window.ctDesktop.computi.registra({ percorso, oggetto: x?.intestazione?.oggetto, committente: x?.intestazione?.committente, codice_pratica: x?.codice_pratica, totale, voci: x?.voci?.length }).catch(() => {});
  }
  // chiude il computo (chiedendo prima di salvare le modifiche) e torna all'elenco
  const chiudi = () => seSalvato(() => { carica(base); setAttiva(null); setAperte(new Set()); setConto(null); setConflitto(false); setHome(true); });

  // ---- desktop: avanzamento dell'aggiornamento del programma (barra in basso)
  const [agg, setAgg] = useState(null);
  useEffect(() => (DESKTOP && window.ctDesktop?.onAggiornamento ? window.ctDesktop.onAggiornamento((x) => setAgg(x?.fase === "fine" ? null : x)) : undefined), []);

  // ---- desktop: account di app.studiotecnico.ai (facoltativo)
  const [account, setAccount] = useState({ stato: DESKTOP ? "carico" : "no" });
  // con l'account collegato e la prova o l'abbonamento attivi, «Salva» di un computo nuovo lo mette nell'account
  const nelConto = () => DESKTOP && account.stato === "ok" && !!account.attivo;
  // piano gratuito del desktop (senza abbonamento attivo): al massimo LIMITE_FREE computi salvati su questo computer.
  // L'abbonamento si legge dall'account collegato; senza rete vale l'ultimo stato noto, per 30 giorni.
  useEffect(() => { if (account.stato === "ok") ls.set("ct-abbonato", account.attivo ? String(Date.now()) : ""); }, [account.stato, account.attivo]);
  const abbonato = () => {
    if (account.stato === "ok") return !!account.attivo;
    if (account.stato === "no") return false;
    const t = +(ls.get("ct-abbonato") || 0);
    return t > 0 && Date.now() - t < 30 * 864e5;
  };
  const [limiteFree, setLimiteFree] = useState(false);
  // un computo nuovo su file si può salvare se ci sono meno di LIMITE_FREE computi nell'elenco (file ancora presenti)
  const puoSalvareNuovo = async () => {
    if (!DESKTOP || abbonato()) return true;
    const l = await window.ctDesktop.computi.elenco().catch(() => []);
    return l.filter((x) => x.esiste).length < LIMITE_FREE;
  };
  // le date dell'account arrivano in UTC senza fuso: senza «Z» verrebbero lette come ora locale
  const utc = (d) => (d && !/(Z|[+-]\d\d:?\d\d)$/i.test(d) ? d + "Z" : d);
  const chiediConto = async (metodo, percorso, corpo) => {
    const r = await window.ctDesktop.account.richiesta(metodo, percorso, corpo);
    if (!r.ok) {
      if (r.codice === "accesso") setAccount({ stato: "no" });
      throw Object.assign(new Error(r.errore), { codice: r.codice, aggiornato: r.aggiornato, studio: !!r.studio });
    }
    return r.dati;
  };
  const aggiornaAccount = useCallback(async () => {
    if (!DESKTOP || !window.ctDesktop?.account) return;
    const s0 = await window.ctDesktop.account.stato();
    if (!s0.ok || !s0.dati.collegato) { setAccount((a) => ({ stato: "no", inAccesso: a.inAccesso })); return; }
    setAccount((a) => (a.stato === "ok" ? a : { stato: "carico" }));
    try {
      const d = await chiediConto("GET", "/api/desktop/computi");
      setAccount({ stato: "ok", utente: d.utente, attivo: d.attivo, computi: d.computi });
    } catch (e) { if (e.codice !== "accesso") setAccount({ stato: "errore", errore: e.message }); }
  }, []);
  useEffect(() => { if (home) aggiornaAccount(); }, [home]);
  const accediAccount = async () => {
    setAccount((a) => ({ ...a, inAccesso: true }));
    toast("Si è aperta la pagina dell'account nel browser: accedi e premi «Collega il programma».");
    const r = await window.ctDesktop.account.accedi();
    setAccount((a) => ({ ...a, inAccesso: false }));
    if (!r.ok) { toast("Accesso non riuscito: " + r.errore); return; }
    toast("Account collegato");
    aggiornaAccount(); PZ.aggiornaRegionali();
  };
  const esciAccount = async () => {
    if (!confirm("Scollegare il programma dal tuo account?\nI computi restano nell'account: li ritrovi online o ricollegandoti.")) return;
    await window.ctDesktop.account.esci();
    setAccount({ stato: "no" }); PZ.aggiornaRegionali();
  };
  const apriDaConto = async (id) => {
    const r = await chiediConto("GET", "/api/desktop/computi/" + encodeURIComponent(id));
    const v = JSON.parse(r.json);
    if (!Array.isArray(v.voci)) throw new Error("il computo dell'account non è valido (manca l'elenco «voci»)");
    delete v._disegni_dati;
    setBozza(null); handleRef.current = null; setAttiva(null); setAperte(new Set()); setModelli({});
    ricordaConto({ id: r.id, aggiornato: r.aggiornato, nome: r.nome, impronta: impronta(r.json) }); setConflitto(false);
    setFileNome(r.nome);
    ultimo.current = "";
    setLocale({ id: "locale", nome: v.intestazione?.oggetto || r.nome, json: JSON.stringify(v), aggiornato: new Date().toISOString() });
    setTab("computo"); setHome(false);
    return r;
  };
  // invito a collegare l'account nel pannello Prezzario (solo desktop, solo se non ci sono già regionali)
  const invitoAccount = DESKTOP && window.ctDesktop?.account && account.stato !== "carico" ? { stato: account.stato, inAccesso: account.inAccesso, accedi: accediAccount } : null;
  const vociConto = useMemo(() => (account.computi ?? []).map((x) => ({ chiave: "account:" + x.id, id: x.id, titolo: x.nome, committente: x.committente, codice: x.codice_pratica, totale: x.totale, quando: utc(x.aggiornato) })), [account.computi]);
  const jsonConto = async (v) => (await chiediConto("GET", "/api/desktop/computi/" + encodeURIComponent(v.id))).json;
  const azioniConto = {
    apri: async (v) => { try { await apriDaConto(v.id); } catch (e) { toast("Non riesco ad aprirlo: " + e.message); aggiornaAccount(); } },
    json: async (v) => {
      try { await scarica(nomeDi(v, null) + ".computo.json", new Blob([JSON.stringify(JSON.parse(await jsonConto(v)), null, 2)], { type: "application/json" })); }
      catch (e) { toast("Scaricamento non riuscito: " + e.message); }
    },
    excel: async (v) => {
      try {
        const cx = K.normalizza(JSON.parse(await jsonConto(v)));
        const lib = await caricaLib();
        const r = await lib.generaExcel(cx, aspettoDi(cx, aspettoPredefinito()));
        await scarica(r.nome + ".xlsx", new Blob([r.xlsx], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      } catch (e) { toast("Excel non riuscito: " + (e?.message || e)); }
    },
    elimina: async (v) => {
      if (!confirm(`Eliminare dal tuo account il computo «${v.titolo}»?\nNon si può annullare: se vuoi tenerne una copia, scaricalo prima.`)) return;
      try { await chiediConto("DELETE", "/api/desktop/computi/" + encodeURIComponent(v.id)); toast("Computo eliminato dall'account"); }
      catch (e) { toast("Eliminazione non riuscita: " + e.message); }
      aggiornaAccount();
    },
  };
  // copia nell'account di un computo che sta sul computer (con i disegni salvati nel file)
  const copiaNelConto = async (v) => {
    try {
      const x = JSON.parse(await testoDi(v));
      const dati = x._disegni_dati ?? {};
      delete x._disegni_dati;
      for (const d of x.disegni ?? []) {
        if (!dati[d.id]) continue;
        const r = await window.ctDesktop.account.caricaDisegno(dati[d.id]);
        if (r.ok) d.asset = r.dati;
      }
      await chiediConto("POST", "/api/desktop/computi", { computo: x, totale: K.totale(K.calcola(K.normalizza(x))) });
      toast("Copiato nel tuo account: lo trovi anche online");
      aggiornaAccount();
    } catch (e) { toast("Copia non riuscita: " + e.message); }
  };
  const entra = (fn) => async (...a) => { await fn(...a); setHome(false); };
  const vociHome = useMemo(() => (DESKTOP
    ? (recenti ?? []).map((x) => ({ chiave: x.percorso, percorso: x.percorso, titolo: x.oggetto || x.nome, committente: x.committente, codice: x.codice_pratica, totale: x.totale, quando: x.modificato || x.aperto, nota: x.percorso, mancante: !x.esiste }))
    : lista.map((d) => ({ chiave: d.id, id: d.id, esempio: eEsempio(d.json), titolo: d.nome, committente: committenteDi(d.json), codice: d.codice_pratica, totale: d.totale, quando: d.aggiornato, json: d.json }))), [recenti, lista]);
  function committenteDi(json) { try { return JSON.parse(json)?.intestazione?.committente || ""; } catch { return ""; } }
  const testoDi = async (v) => (DESKTOP ? new TextDecoder().decode((await window.ctDesktop.computi.leggi(v.percorso)).dati) : v.json);
  const nomeDi = (v, x) => (x?.nome_file || v.titolo || "computo").replace(/[\\/:*?"<>|]+/g, " ").trim();
  const azioniHome = {
    apri: async (v) => {
      setTab("computo");
      if (!DESKTOP) { scegli(v.id); setHome(false); return; }
      try {
        const r = await window.ctDesktop.computi.leggi(v.percorso);
        await apriComputo(new File([r.dati], r.nome), v.percorso);
        setHome(false);
      } catch { toast("Non riesco ad aprire " + v.percorso); aggiornaRecenti(); }
    },
    json: async (v) => {
      try {
        const t = await testoDi(v);
        if (DESKTOP) await scarica(v.percorso.split(/[\\/]/).pop(), new Blob([t], { type: "application/json" }));
        else await scarica(nomeDi(v, null) + ".json", new Blob([JSON.stringify(JSON.parse(t), null, 2)], { type: "application/json" }));
      } catch (e) { toast("Scaricamento non riuscito: " + (e?.message || e)); }
    },
    excel: async (v) => {
      try {
        const x = JSON.parse(await testoDi(v));
        delete x._disegni_dati;
        const cx = K.normalizza(x);
        const lib = await caricaLib();
        const r = await lib.generaExcel(cx, aspettoDi(cx, aspettoPredefinito()));
        await scarica(r.nome + ".xlsx", new Blob([r.xlsx], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      } catch (e) { toast("Excel non riuscito: " + (e?.message || e)); }
    },
    elimina: async (v) => {
      if (DESKTOP) {
        try {
          if (v.mancante) await window.ctDesktop.computi.togli(v.percorso);
          else {
            if (!confirm(`Spostare nel cestino il file «${v.titolo}»?\n${v.percorso}\n\nPotrai recuperarlo dal cestino del computer.`)) return;
            await window.ctDesktop.computi.cestina(v.percorso);
            if (handleRef.current === v.percorso) { handleRef.current = null; setFileNome(null); }
            toast("File spostato nel cestino");
          }
        } catch (e) { toast("Non riesco a eliminarlo: " + (e?.message || e)); }
        aggiornaRecenti();
        return;
      }
      if (!confirm(`Eliminare il computo «${v.titolo}»?\nNon si può annullare: se vuoi tenerne una copia, scaricalo prima.`)) return;
      try {
        // online: con il computo se ne vanno anche i suoi disegni salvati nell'account
        const a = await getAssets();
        if (a?.elimina) {
          try {
            const d = await dbRef.current?.col.doc(v.id).get();
            const x = d?.exists ? JSON.parse(d.data().json ?? "{}") : {};
            for (const g of x.disegni ?? []) if (g.asset) a.elimina(g.asset);
          } catch {}
        }
        await dbRef.current?.col.doc(v.id).delete();
        if (selId === v.id) { setSelId(null); ls.set("cdwg-sel", ""); }
        toast("Computo eliminato");
      } catch { toast("Eliminazione non riuscita: riprova."); }
    },
    mostra: DESKTOP ? (v) => window.ctDesktop.apriCartella(v.percorso) : undefined,
    copiaNelConto: DESKTOP && account.stato === "ok" && account.attivo ? copiaNelConto : undefined,
  };

  // ---- disegni
  const [dwg, dwgStato] = useWorker(LOCALE ? LOC.creaWorkerDwg : "dwg/worker.js", { type: "module" });
  const DWL = { avvio: "Avvio il lettore DWG…", leggo: "Leggo il disegno…", preparo: "Preparo il disegno…" };
  const [dwgScrivi] = useWorker("dwg/scrivi.js", { type: "module" });
  // file DWG/DXF originali aperti in questa sessione (servono per scaricarli con gli elementi disegnati)
  const originaliRef = useRef({});
  const getAssets = async () => {
    if (FILE) return null;
    if (assetsRef.current !== undefined) return assetsRef.current;
    const a = await window.claude?.use("assets").catch(() => null);
    assetsRef.current = a ?? null;
    setPuoAsset(!!a);
    return assetsRef.current;
  };
  useEffect(() => { getAssets(); }, []);
  const modelliRef = useRef({});
  modelliRef.current = modelli;
  const caricaModello = useCallback(async (d) => {
    if (modelliRef.current[d.id]) return true;
    if (!d.asset) return false;
    try {
      const a = await getAssets();
      let m;
      if (DESKTOP && window.ctDesktop?.account) {
        const r = await window.ctDesktop.account.disegno(d.asset);
        if (!r.ok) throw new Error(r.errore);
        m = r.dati;
      } else if (a?.leggi) m = await a.leggi(d.asset);
      else {
        const r = await fetch("/_blob/" + d.asset);
        if (!r.ok) throw new Error();
        m = await r.json();
      }
      if (!Array.isArray(m.ents)) throw new Error();
      setModelli((x) => ({ ...x, [d.id]: m }));
      return true;
    } catch { return false; }
  }, []);

  const ricalcola = (x, dId, m, fNuovo) => {
    const d = (x.disegni ?? []).find((q) => q.id === dId);
    if (!d) return [x, 0, 0];
    const f = fNuovo ?? d.f ?? (m ? fattoreIniziale(m) : 1);
    let n = 0, persi = 0;
    const voci = x.voci.map((v) => {
      if (!(v.misure ?? []).some((r) => r.dwg?.d === dId)) return v;
      const misure = v.misure.map((r) => {
        if (r.dwg?.d !== dId) return r;
        const g = grezzoDa(m, r.dwg);
        if (g == null) return r;
        const raw = typeof g === "number" ? g : g.v;
        const mancanti = typeof g === "object" && !r.dwg.regola ? (r.dwg.h?.length ?? 0) - g.trovati : 0;
        if (mancanti > 0) {
          // elementi spariti dal disegno: si tiene l'ultimo valore e si segnala la riga
          persi++;
          if (r.dwg.perso === mancanti) return r;
          n++;
          return { ...r, dwg: { ...r.dwg, perso: mancanti } };
        }
        const dim = r.dwg.k === "area" ? 2 : r.dwg.k === "len" ? 1 : 0;
        const val = dim ? Math.round(raw * Math.pow(f, dim) * 1000) / 1000 : raw;
        let dwgN = typeof g === "object" && r.dwg.regola ? { ...r.dwg, h: g.hs } : r.dwg;
        if (dwgN.perso) { dwgN = { ...dwgN }; delete dwgN.perso; }
        if (r[r.dwg.c] === val && dwgN === r.dwg) return r;
        n++;
        return { ...r, [r.dwg.c]: val, dwg: dwgN };
      });
      return { ...v, misure };
    });
    return [{ ...x, voci }, n, persi];
  };
  const aggiornaCollegate = (dId, m = modelliRef.current[dId], fNuovo) => {
    if (!c) return;
    const [y, n, p] = ricalcola(c, dId, m, fNuovo);
    if (n) applica(() => y);
    toast((n ? `Aggiornate ${n} misure collegate` : "Le misure collegate sono già aggiornate") + (p ? ` · ${p} ${p === 1 ? "riga ha" : "righe hanno"} elementi non più presenti nel disegno: le trovi segnate «DWG ⚠» con il valore precedente` : ""));
  };
  const setDisegni = (fn, dId, fNuovo) => {
    applica((x) => {
      const y = { ...x, disegni: fn(x.disegni ?? []) };
      return dId ? ricalcola(y, dId, modelliRef.current[dId], fNuovo)[0] : y;
    });
  };

  const apriDisegno = async (file, sostituisci) => {
    if (!c) return null;
    if (file.size > 150 * 1024 * 1024) { toast("Il file supera 150 MB."); return null; }
    const buf = await file.arrayBuffer();
    const copia = buf.slice(0); // il buffer passa al worker: se ne tiene una copia per «Scarica DWG/DXF»
    let r = await dwg({ nome: file.name, dati: buf }, [buf], DWL);
    // il lettore principale (acadrust) non ha aperto il file: riprova con quello di riserva (libredwg)
    if (r.riprova) r = await dwg({ nome: file.name, dati: r.dati, lettore: "libredwg" }, [r.dati], { ...DWL, avvio: "Provo con il lettore di riserva…" });
    if (!r.ok) { toast("Non riesco a leggere " + file.name + ": " + r.errore); return null; }
    const m = r.modello;
    const ids = (c.disegni ?? []).map((d) => +String(d.id).replace(/\D/g, "") || 0);
    const id = sostituisci ?? "d" + (Math.max(0, ...ids) + 1);
    setModelli((x) => ({ ...x, [id]: m }));
    originaliRef.current[id] = { nome: file.name, dati: copia };
    const vecchio = (c.disegni ?? []).find((d) => d.id === id);
    const voce = { ...(vecchio ?? {}), id, nome: file.name, caricato: new Date().toISOString(), unita: m.unita };
    if (!vecchio?.f) { voce.f = fattoreIniziale(m); voce.scalaDaConfermare = true; } // il pannello Disegno chiede subito l'unità
    applica((x) => {
      const ds = x.disegni ?? [];
      const y = { ...x, disegni: ds.some((d) => d.id === id) ? ds.map((d) => (d.id === id ? voce : d)) : [...ds, voce] };
      return sostituisci ? ricalcola(y, id, m)[0] : y;
    });
    const persiN = sostituisci ? ricalcola({ ...c, disegni: (c.disegni ?? []).map((d) => (d.id === id ? voce : d)) }, id, m)[2] : 0;
    toast(`${file.name}: ${m.ents.length} entità, ${m.layers.filter((l) => l.usato).length} layer` + (sostituisci ? " · misure collegate ricalcolate" + (persiN ? ` · ${persiN} ${persiN === 1 ? "riga ha" : "righe hanno"} elementi non più presenti (segnate «DWG ⚠»)` : "") : ""));
    // salva il disegno convertito tra i file dell'artifact, per riaprirlo con il computo
    const a = await getAssets();
    if (a) {
      try {
        const blob = new Blob([JSON.stringify(m)], { type: "application/json" });
        if (blob.size > 19.5 * 1024 * 1024) throw new Error("troppo grande");
        const up = await a.upload(blob, { type: "application/json" });
        applica((x) => ({ ...x, disegni: (x.disegni ?? []).map((d) => (d.id === id ? { ...d, asset: up.id } : d)) }));
        // online: la versione sostituita non serve più, si toglie dall'account
        if (vecchio?.asset && vecchio.asset !== up.id) a.elimina?.(vecchio.asset);
      } catch (e) {
        toast("Disegno aperto, ma non salvato con il computo (" + (e?.code || e?.message || "errore") + "): andrà riaperto la prossima volta.");
      }
    }
    return id;
  };

  // «Scarica DWG/DXF»: il file originale con le linee e polilinee disegnate qui, ognuna sul suo layer
  // (COMPUTOTECNICO se non scelto; i layer nuovi si creano arancioni).
  // Se il file non è stato aperto in questa sessione lo si chiede all'utente (nel computo c'è solo il disegno convertito).
  const chiediOriginale = (d) => new Promise((res) => {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".dwg,.dxf";
    inp.onchange = async () => { const fl = inp.files?.[0]; res(fl ? { nome: fl.name, dati: await fl.arrayBuffer() } : null); };
    inp.oncancel = () => res(null);
    toast("Scegli il file originale «" + d.nome + "»: il computo contiene solo il disegno convertito.");
    inp.click();
  });
  const scaricaDisegno = async (d, formato) => {
    let o = originaliRef.current[d.id];
    if (!o) {
      o = await chiediOriginale(d);
      if (!o) return;
      originaliRef.current[d.id] = o;
    }
    const geo = [], layers = [];
    for (const e of d.elementi ?? []) {
      if (e.pt.length < 2) continue;
      const l = (e.layer || "COMPUTOTECNICO").replace(/\n/g, " ");
      if (!layers.includes(l)) layers.push(l);
      geo.push(e.chiuso ? 1 : 0, layers.indexOf(l), e.pt.length);
      for (const p of e.pt) geo.push(p[0], p[1], p[2] || 0);
    }
    const dati = o.dati.slice(0);
    const r = await dwgScrivi({ dati, geo, layers: layers.join("\n"), colore: 30, formato }, [dati], { avvio: "Preparo il " + formato.toUpperCase() + "…", scrivo: "Scrivo il " + formato.toUpperCase() + "…" });
    if (!r.ok) { toast("Non riesco a scrivere il " + formato.toUpperCase() + ": " + r.errore + (formato === "dwg" ? " · prova con il DXF" : "")); return; }
    const base = d.nome.replace(/\.(dwg|dxf)$/i, "");
    await scarica(base + "-computotecnico." + formato, new Blob([r.dati], { type: formato === "dwg" ? "application/acad" : "application/dxf" }));
  };

  // computi sul disco per l'AI collegata (solo desktop): elenco, apertura e creazione, anche dalla pagina iniziale
  const computiAiRef = useRef(null);
  computiAiRef.current = {
    elenco: async () => {
      const l = await window.ctDesktop.computi.elenco();
      const conti = account.stato === "ok" ? account.computi.map((x) => ({ percorso: "account:" + x.id, oggetto: x.nome, committente: x.committente, codice_pratica: x.codice_pratica, totale: x.totale, ultima_modifica: utc(x.aggiornato), nel_tuo_account: true, ...(conto?.id === x.id && !home ? { aperto_ora: true } : {}) })) : [];
      return [...conti, ...l.map((x) => ({ percorso: x.percorso, oggetto: x.oggetto || x.nome, committente: x.committente || undefined, codice_pratica: x.codice_pratica || undefined, totale: x.totale, ultima_apertura: x.modificato || x.aperto, ...(x.esiste ? {} : { file_mancante: true }), ...(handleRef.current === x.percorso && !home ? { aperto_ora: true } : {}) }))];
    },
    apri: async (percorso) => {
      if (!home && sporco) throw new Error("il computo aperto ha modifiche non salvate: chiedi all'utente di salvarlo (o di chiuderlo) prima di aprirne un altro");
      if (percorso.startsWith("account:")) {
        const r = await apriDaConto(percorso.slice(8));
        return { aperto: r.nome, nel_tuo_account: true, nota: "le modifiche si salvano da sole nell'account" };
      }
      const l = await window.ctDesktop.computi.elenco();
      const v = l.find((x) => x.percorso === percorso);
      if (!v) throw new Error("questo file non è nell'elenco dei computi del programma: usa elenca_computi, oppure chiedi all'utente di aprirlo con «Apri un file…»");
      if (!v.esiste) throw new Error("il file non si trova più in " + percorso);
      const r = await window.ctDesktop.computi.leggi(percorso);
      await apriComputo(new File([r.dati], r.nome), percorso);
      setTab("computo"); setHome(false);
      return { aperto: v.oggetto || v.nome, percorso };
    },
    crea: ({ oggetto, committente, comune }) => {
      if (!home && sporco) throw new Error("il computo aperto ha modifiche non salvate: chiedi all'utente di salvarlo (o di chiuderlo) prima di crearne uno nuovo");
      const x = VUOTO();
      x.intestazione = { ...x.intestazione, oggetto: String(oggetto || "Nuovo computo").slice(0, 300), ...(committente ? { committente: String(committente).slice(0, 200) } : {}), ...(comune ? { comune: String(comune).slice(0, 200) } : {}) };
      nuovoComputo(x); setTab("computo"); setHome(false);
      return { creato: x.intestazione.oggetto, nota: nelConto() ? "il computo è aperto nel programma ma non ancora salvato: alla fine ricorda all'utente di premere Salva (va nel suo account)" : "il computo è aperto nel programma ma non ancora salvato su file: alla fine ricorda all'utente di salvarlo (Salva con nome)" };
    },
  };

  // apertura di un DWG/DXF dal disco su richiesta dell'AI collegata (solo desktop)
  const apriDaPercorsoRef = useRef(null);
  apriDaPercorsoRef.current = async (percorso, sostituisci) => {
    const r = await window.ctDesktop.leggiDisegno(percorso);
    if (!r.dati) return r;
    const id = await apriDisegno(new File([r.dati], r.nome), sostituisci);
    if (!id) throw new Error("non riesco a leggere il disegno " + r.nome);
    setPannello("disegno");
    if (vista === "computo") setVista("entrambi");
    return { id };
  };

  const [ricollega, setRicollega] = useState(null);
  const avviaRicollega = (vid, j, d) => {
    setRicollega({ vid, j, d });
    setPannello("disegno");
    setAttiva(vid);
    if (vista === "computo") setVista("entrambi");
    setEvidReq({ d, dwg: c.voci.find((v) => v.id === vid)?.misure?.[j]?.dwg, t: Date.now() });
  };
  const ricollegaRiga = (riga) => {
    const r = ricollega && rs.find((x) => x.v.id === ricollega.vid);
    if (!r) return;
    const vecchia = r.v.misure?.[ricollega.j];
    const patch = { [riga.dwg.c]: riga[riga.dwg.c], dwg: riga.dwg };
    if (vecchia?.dwg?.c && vecchia.dwg.c !== riga.dwg.c) patch[vecchia.dwg.c] = undefined;
    applica((x) => K.setMisura(x, r.idx, ricollega.j, patch));
    setRicollega(null);
    toast(vecchia?.dwg?.pt && riga.dwg.pt ? "Riga aggiornata dal disegno" : "Riga ricollegata al disegno");
  };
  const inserisci = (righe) => {
    const r = rs.find((x) => x.v.id === attiva);
    if (!r) return;
    applica((x) => K.aggiungiMisure(x, r.idx, righe));
    setAperte((a) => new Set([...a, r.v.id]));
    toast(`Inserite ${righe.length} ${righe.length === 1 ? "riga" : "righe"} nella voce ${r.n}`);
  };
  const mostraDwg = (d, vid) => {
    if (vid) setAttiva(vid);
    setPannello("disegno");
    if (vista === "computo") setVista("entrambi");
    setEvidReq({ d: d.d, dwg: d, t: Date.now() });
  };

  // scorciatoie
  useEffect(() => {
    const kd = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (home) return; // nell'elenco dei computi non c'è un computo aperto su cui agire
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? ripeti() : annulla(); }
      if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); ripeti(); }
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); salva(); }
    };
    window.addEventListener("keydown", kd);
    return () => window.removeEventListener("keydown", kd);
  });
  useEffect(() => ls.set("cdwg-vista", vista), [vista]);

  const toggleChiuso = (k) => setChiusi((x) => { const y = new Set(x); y.has(k) ? y.delete(k) : y.add(k); return y; });
  const apriVoce = (id, on) => setAperte((x) => { const y = new Set(x); (on ?? !y.has(id)) ? y.add(id) : y.delete(id); return y; });
  const clicVoce = (id) => {
    if (attiva !== id) { setAttiva(id); apriVoce(id, true); } else apriVoce(id);
  };
  const nuovaVoce = (pos) => {
    const id = c ? K.nuovoId(c) : null;
    applica((x) => K.normalizza(K.nuovaVoce(x, pos)[0]));
    setTimeout(() => { if (id) { apriVoce(id, true); setAttiva(id); toggleEditor(id, true); } }, 0);
  };
  const nuovoCapitolo = () => {
    const sup = rs.length ? rs.at(-1).supcat : "LAVORI";
    let z = 1;
    while (nomi.cat.includes("NUOVO CAPITOLO" + (z > 1 ? " " + z : ""))) z++;
    nuovaVoce({ supcat: sup, cat: "NUOVO CAPITOLO" + (z > 1 ? " " + z : "") });
  };
  const liste = useMemo(() => (c ? { sup: K.lista(c, "sup"), cat: K.lista(c, "cat"), sub: K.lista(c, "sub"), imp: K.lista(c, "imp") } : { sup: [], cat: [], sub: [], imp: [] }), [c]);
  const [catNuova, setCatNuova] = useState("");
  const [salVista, setSalVista] = useState(null);
  const [editor, setEditor] = useState(new Set());
  const toggleEditor = (id, on) => {
    setEditor((x) => { const y = new Set(x); (on ?? !y.has(id)) ? y.add(id) : y.delete(id); return y; });
    setAperte((a) => new Set([...a, id]));
  };
  const nSal = c?.sal?.length ?? 0;
  const salK = salVista != null && salVista < nSal ? salVista : null;
  const catScelta = catNuova && liste.cat.includes(catNuova) ? catNuova : voceAttiva?.cat || liste.cat[0] || "VARIE";
  const aggiungiVoce = () => {
    const rif = voceAttiva && (voceAttiva.cat || "VARIE") === catScelta ? voceAttiva : rs.find((r) => r.cat === catScelta)?.v;
    nuovaVoce({ supcat: rif?.supcat || (liste.sup.length === 1 ? liste.sup[0] : undefined), cat: catScelta, subcat: rif ? rif.subcat || "" : undefined });
  };
  const PZ = usePrezzari();
  // prezzari regionali dell'abbonamento: si caricano appena l'account risulta collegato (anche all'avvio)
  useEffect(() => { if (DESKTOP && account.stato !== "carico") PZ.aggiornaRegionali(); }, [account.stato]);
  const prezzari = PZ.lista;
  const [gestPz, setGestPz] = useState(false);
  const [collega, setCollega] = useState(false);
  const [aiAttiva, setAiAttiva] = useState(false);
  useEffect(() => (DESKTOP ? window.ctDesktop.mcp.onAttivita(() => setAiAttiva(true)) : undefined), []);
  // online l'AI lavora sul server: la pagina chiede se l'utente ha collegato un'AI e quando l'ha usata l'ultima volta
  const [aiUltimo, setAiUltimo] = useState(null);
  const [aiCollegata, setAiCollegata] = useState(null); // { quando, client }
  const leggiAiRef = useRef(() => {});
  useEffect(() => {
    if (!ONLINE) return undefined;
    let vivo = true;
    const leggi = () => statoAbbonamento().then((st) => { if (vivo && st) { setAiUltimo(st.ai_ultimo || null); setAiCollegata(st.ai_collegata ? { quando: st.ai_collegata, client: st.ai_client } : null); } }, () => {});
    leggiAiRef.current = leggi;
    leggi();
    const t = setInterval(leggi, 60000);
    const vis = () => { if (document.visibilityState === "visible") leggi(); };
    document.addEventListener("visibilitychange", vis);
    return () => { vivo = false; clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, []);
  // un computo cambiato da un altro dispositivo o dall'AI: ricontrolla subito
  useEffect(() => { if (ONLINE) leggiAiRef.current(); }, [lista]);
  // verde da quando l'utente ha collegato il connettore (o l'AI l'ha usato almeno una volta) e resta verde
  const aiOnline = ONLINE && !!(aiCollegata || aiUltimo);
  const quando = (iso) => new Date(iso).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const aiTitolo = ONLINE
    ? (aiOnline
      ? ["AI collegata" + (aiCollegata?.client ? " (" + aiCollegata.client + ")" : ""), aiUltimo ? "ultimo uso: " + quando(aiUltimo) : "non l'ha ancora usata"].join(" · ")
      : "Nessuna AI collegata: apri la pagina per collegarla")
    : undefined;
  const cRef = useRef(null);
  cRef.current = home ? null : c; // sulla pagina iniziale per l'AI non c'è un computo aperto
  const getC = useCallback(() => cRef.current, []);
  const setC = useCallback((y) => { cRef.current = y; applica(() => y); }, []);
  // app desktop: le AI collegate via MCP usano gli stessi strumenti dell'assistente, sul computo aperto
  const voceRef = useRef(null);
  voceRef.current = voceAttiva;
  useEffect(() => {
    if (!DESKTOP) return;
    const avviso = (t) => toast("AI collegata: " + t);
    const computi = [
      { name: "elenca_computi", description: "Elenca i computi che l'utente ha aperto o salvato con il programma (percorso del file, oggetto, committente, totale) e, se ha collegato il suo account studiotecnico.ai, anche quelli dell'account (percorso «account:…», nel_tuo_account), indicando quello aperto ora.", inputSchema: { type: "object", properties: {} }, execute: async () => JSON.stringify(await computiAiRef.current.elenco()) },
      { name: "apri_computo", description: "Apre nel programma un computo dell'elenco (percorso da elenca_computi). Serve quando nel programma non c'è un computo aperto o l'utente vuole lavorare su un altro.", inputSchema: { type: "object", properties: { percorso: { type: "string" } }, required: ["percorso"] }, execute: async ({ percorso }) => JSON.stringify(await computiAiRef.current.apri(String(percorso))) },
      { name: "crea_computo", description: "Crea e apre nel programma un computo nuovo, vuoto, con le categorie predefinite. Poi l'utente lo salva su file.", inputSchema: { type: "object", properties: { oggetto: { type: "string" }, committente: { type: "string" }, comune: { type: "string" } }, required: ["oggetto"] }, execute: async (a) => JSON.stringify(computiAiRef.current.crea(a)) },
    ];
    const tools = [
      ...computi,
      ...strumentiMcp({ getC, setC, avviso, sorgente: sorgentePrezzari, prezzari, voceAttiva: () => voceRef.current }),
      ...strumentiDisegno({ getC, setC, avviso, getModelli: () => modelliRef.current, apri: (p, sost) => apriDaPercorsoRef.current(p, sost), immagine: (m, f, n) => immagineNota(m, f, n, { evidenzia: n.h ?? [] }) }),
    ];
    // la descrizione dice che è il programma sul computer, per distinguerlo dal connettore della versione online
    window.ctDesktop.mcp.registra(tools.map(({ name, description, inputSchema }) => ({ name, description: "[ComputoTecnico desktop, programma aperto su questo computer] " + description, inputSchema })));
    return window.ctDesktop.mcp.onChiamata(async ({ nome, args }) => {
      const t = tools.find((x) => x.name === nome);
      if (!t) throw new Error("strumento sconosciuto: " + nome);
      const r = await t.execute(args ?? {});
      // { testo, immagini:[{dati, mime}] }: il server MCP le manda all'AI come immagini
      if (r && typeof r === "object" && typeof r.testo === "string") return { testo: r.testo, immagini: r.immagini ?? [] };
      return typeof r === "string" ? r : JSON.stringify(r);
    });
  }, [prezzari]);
  const [pannello, setPannello] = useState("disegno");
  // disegno e prezzario in una finestra separata (per il secondo schermo): la finestra principale mostra solo il computo
  const [staccato, setStaccato] = useState(false);
  const vistaEff = staccato ? "computo" : vista;
  const corpoRef = useRef(null);
  const [quotaDestra, setQuotaDestra] = useState(() => { const v = Number(ls.get("cdwg-quota")); return v >= 20 && v <= 80 ? v : 53.5; });
  const salvaQuota = (v) => { const q = Math.max(20, Math.min(80, v)); setQuotaDestra(q); ls.set("cdwg-quota", String(q)); };
  const iniziaDivisore = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const r = corpoRef.current.getBoundingClientRect();
    document.body.classList.add("ridimensiono");
    const mv = (ev) => salvaQuota(((r.right - ev.clientX) / r.width) * 100);
    const up = () => { document.body.classList.remove("ridimensiono"); window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };
  const [drag, setDrag] = useState(null); // {id, over, x, y, etichetta}
  const dragRef = useRef(null);
  const iniziaDrag = (e, id, etichetta) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX, y0 = e.clientY;
    let attivo = false, over = null, raf = 0;
    const scroller = document.querySelector(".col-computo");
    const trova = (x, y) => {
      const el = document.elementFromPoint(x, y)?.closest("[data-drop]");
      return el ? el.getAttribute("data-drop") : null;
    };
    const move = (ev) => {
      if (!attivo && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      attivo = true;
      over = trova(ev.clientX, ev.clientY);
      if (over === "v:" + id) over = null;
      if (over && typeof id === "object" && !over.startsWith("v:") && !over.startsWith("g:")) over = null;
      setDrag({ id, over: over && over.startsWith("g:") ? "g:" + JSON.parse(over.slice(2)).join("/") : over, x: ev.clientX, y: ev.clientY, etichetta });
      dragRef.current = over;
      cancelAnimationFrame(raf);
      const r = scroller?.getBoundingClientRect();
      if (r && window.innerWidth > 820) {
        const v = ev.clientY < r.top + 60 ? -14 : ev.clientY > r.bottom - 60 ? 14 : 0;
        if (v) { const giro = () => { scroller.scrollBy(0, v); raf = requestAnimationFrame(giro); }; raf = requestAnimationFrame(giro); }
      } else {
        const v = ev.clientY < 60 ? -14 : ev.clientY > window.innerHeight - 60 ? 14 : 0;
        if (v) window.scrollBy(0, v);
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      cancelAnimationFrame(raf);
      setDrag(null);
      const o = dragRef.current;
      dragRef.current = null;
      if (!attivo || !o) return;
      if (typeof id === "object") { inserisciDaPrezzario(id, o); return; }
      if (o.startsWith("v:")) applica((x) => K.spostaVoceA(x, id, { tipo: "voce", id: o.slice(2) }));
      else {
        const p = JSON.parse(o.slice(2));
        applica((x) => K.spostaVoceA(x, id, { tipo: "gruppo", p: { supcat: p[0], cat: p[1], subcat: p[2] } }));
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  // ---- prezzario
  const creaVoce = (x, pos, campi) => {
    const [y0, k] = K.nuovaVoce(x, pos);
    const nid = y0.voci[k].id;
    return [K.setVoce(y0, k, { ...campi, misure: [{ desc: "", par: 1 }] }), nid];
  };
  const dopoInserimento = (nid, campi) => {
    setTimeout(() => { setAperte((a) => new Set([...a, nid])); setAttiva(nid); }, 0);
    toast("Aggiunta " + campi.tariffa + " dal prezzario " + campi.rif_prezzario.nome);
  };
  const posPerCat = (x, cat) => {
    const rif = x.voci.find((v) => (v.cat || "VARIE") === cat && v.supcat);
    const sl = K.lista(x, "sup");
    return { supcat: rif?.supcat || (sl.length === 1 ? sl[0] : undefined), cat };
  };
  const aggiungiDaPrezzario = (campi, cat) => {
    if (!c) return;
    const [y, nid] = creaVoce(c, posPerCat(c, cat), campi);
    setC(K.normalizza(y));
    dopoInserimento(nid, campi);
  };
  const inserisciDaPrezzario = (campi, dest) => {
    const x = cRef.current;
    if (!x) return;
    let y, nid;
    if (dest.startsWith("v:")) {
      const t = x.voci.find((v) => v.id === dest.slice(2));
      if (!t) return;
      [y, nid] = creaVoce(x, { supcat: t.supcat, cat: t.cat || "VARIE", subcat: t.subcat || "" }, campi);
      y = K.spostaVoceA(y, nid, { tipo: "voce", id: t.id });
    } else {
      const pth = JSON.parse(dest.slice(2));
      const sup = pth[0] === "LAVORI" && !x.voci.some((v) => v.supcat === "LAVORI") ? undefined : pth[0];
      [y, nid] = creaVoce(x, pth.length > 1 ? { supcat: sup, cat: pth[1], subcat: pth[2] } : { ...posPerCat(x, catScelta), supcat: sup }, campi);
      y = K.normalizza(y);
    }
    setC(y);
    dopoInserimento(nid, campi);
  };
  const applicaAttiva = (campi) => {
    const r = rs.find((x) => x.v.id === attiva);
    if (!r) return;
    applica((x) => K.setVoce(x, r.idx, campi));
    toast("Voce " + r.n + " aggiornata con " + campi.tariffa);
  };
  const vaiACapitolo = (chiave) => {
    const k = chiave;
    setChiusi((x) => { const y = new Set(x); y.delete(k); y.delete(k.split("/")[0]); return y; });
    setTimeout(() => document.getElementById("cap-" + k.replace(/[^A-Za-z0-9]+/g, "-"))?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  };
  const vociPrima = useCallback((i) => rs.slice(0, i), [rs]);
  const ctx = c ? { modifica, est, c, applica, aperte, chiusi, toggleChiuso, clicVoce, apriVoce, attiva, nomi, vociPrima, nuovaVoce, mostraDwg, disegni: c.disegni ?? [], liste, avviaRicollega, ricollega, drag, iniziaDrag, cercando: !!cerca.trim(), salVista: salK, editor, toggleEditor } : null;
  const lavoro = leggoXls || dwgStato;
  const daSalvare = FILE ? sporco || !fileNome : sporco || doc?.id === "locale";
  // il programma desktop lo legge prima di chiudersi (avviso per le modifiche non salvate)
  if (DESKTOP) window.__ctDaSalvare = !home && !!c && sporco && !inIntro.current;
  // salvataggio automatico: online sui computi già in archivio, in locale sul file già salvato una volta
  const puoAuto = FILE ? (!!handleRef.current || (!!conto && !conflitto)) : !!doc && doc.id !== "locale" && !!dbRef.current;
  useEffect(() => {
    if (!sporco || salvo || !puoAuto || pendente) return;
    const t = setTimeout(() => salva(false, true), 2500);
    return () => clearTimeout(t);
  }, [c, sporco, salvo, puoAuto, pendente]);

  // ---- introduzione guidata con un computo di esempio (primo avvio senza computi, o «Rivedi l'introduzione»)
  const [intro, setIntro] = useState(null);
  const vistaPrima = useRef(null);
  const piantaAperta = useRef(false);
  const chiaveIntro = () => "ct-intro-" + (DESKTOP ? "programma" : archivioPriv.uid || "");
  const esempioAperto = useRef(false); // programma: il computo di esempio è quello a schermo
  const idEsempio = () => lista.find((d) => eEsempio(d.json))?.id;
  async function avviaIntroduzione() {
    ls.set(chiaveIntro(), "fatta"); // una volta sola: chi la salta o toglie l'esempio non la rivede da sé
    if (DESKTOP) { inIntro.current = true; esempioAperto.current = false; }
    else if (!idEsempio()) {
      const x = computoDiEsempio();
      try {
        await dbRef.current.col.add({ nome: NOME_ESEMPIO, json: JSON.stringify(x), totale: K.totale(K.calcola(K.normalizza(x))), aggiornato: new Date().toISOString(), codice_pratica: "" });
      } catch { toast("Non riesco a creare il computo di esempio: riprova da «Rivedi l'introduzione»."); return; }
    }
    vistaPrima.current = vista; piantaAperta.current = false;
    setStaccato(false); setHome(true); setIntro(0);
  }
  useEffect(() => {
    if (intro != null) return;
    const primo = ONLINE ? stato === "ok" && !lista.length
      // programma: nessun computo sul computer, nell'account o rimasto da salvare (account.stato «carico»: ancora non si sa)
      : DESKTOP && home && !!locale && !bozza && recenti?.length === 0 && account.stato !== "carico" && !account.computi?.length;
    if (!primo || ls.get(chiaveIntro())) return;
    segnaVista("ComputoTecnico", VERSIONE); // a chi comincia ora le novità non servono
    avviaIntroduzione();
  }, [stato, lista.length, recenti, account.stato, !!locale]);
  // apre la parte del programma che il passaggio spiega
  const preparaIntro = (p) => {
    const stretto = matchMedia("(max-width:820px)").matches;
    if (p.dove === "home") { setHome(true); return; }
    if (DESKTOP) {
      if (!esempioAperto.current) { esempioAperto.current = true; const { esempio, ...x } = computoDiEsempio(); apriSenzaFile(x); }
      setHome(false);
    } else {
      const id = idEsempio();
      if (id && (home || doc?.id !== id)) { if (doc?.id !== id) scegli(id); setHome(false); }
    }
    setTab("computo");
    if (p.dove === "computo") { setVista(stretto ? "computo" : "entrambi"); return; }
    setVista(stretto ? "disegno" : "entrambi");
    setPannello(p.dove);
    // la pianta di esempio si apre una volta, se il computo non ha ancora disegni (la scala è già giusta: metri)
    if (p.dove === "disegno" && c && !(c.disegni ?? []).length && !piantaAperta.current) {
      piantaAperta.current = true;
      fetch(PIANTA_ESEMPIO).then((r) => (r.ok ? r.blob() : Promise.reject()))
        .then((b) => apriDisegno(new File([b], "pianta-esempio.dxf")))
        .then((did) => did && applica((x) => ({ ...x, disegni: (x.disegni ?? []).map((d) => (d.id === did ? { ...d, scalaDaConfermare: false } : d)) })))
        .catch(() => {});
    }
  };
  async function fineIntroduzione(togli) {
    setIntro(null);
    if (vistaPrima.current) setVista(vistaPrima.current);
    if (DESKTOP) {
      inIntro.current = false;
      // «Salta» a metà: l'esempio si toglie, perché nel programma non è salvato da nessuna parte
      if (!togli && intro === PASSI.length - 1) { toast("Il computo di esempio è aperto ma non salvato: con «Salva» lo tieni, con «Chiudi» torni a «I miei computi»."); return; }
      if (esempioAperto.current) apriSenzaFile(VUOTO());
      setHome(true);
      if (togli) toast("Computo di esempio tolto. Crea il tuo con «Nuovo computo».");
      return;
    }
    if (!togli) { toast("Il computo di esempio resta: lo togli quando vuoi da «I miei computi» con «Elimina»."); return; }
    const id = idEsempio();
    setHome(true);
    if (!id) return;
    try {
      const a = await getAssets();
      const d = await dbRef.current.col.doc(id).get();
      const x = d?.exists ? JSON.parse(d.data().json ?? "{}") : {};
      for (const g of x.disegni ?? []) if (g.asset) a?.elimina?.(g.asset);
      await dbRef.current.col.doc(id).delete();
      if (selId === id) { setSelId(null); ls.set("cdwg-sel", ""); }
      toast("Computo di esempio tolto. Crea il tuo con «Nuovo computo».");
    } catch { toast("Non riesco a togliere il computo di esempio: eliminalo da «I miei computi»."); }
  }

  return (
    <div className={"app vista-" + vistaEff + (FILE ? "" : " con-cmd")}>
      <header className={"testata" + (home ? " in-home" : "")}>
        <div className="marchio"><Marchio /><span>Computo<span className="piu">Tecnico</span></span></div>
        {home ? (
          <>
            <input ref={apriInput} type="file" hidden accept=".json,.xlsm,.xlsx,application/json" onChange={(e) => { entra(apriComputo)(e.target.files?.[0]); e.target.value = ""; }} />
            {DESKTOP && <button className="btn btn-ai" onClick={() => setCollega(true)}><span className={"pallino" + (aiAttiva ? " on" : "")} aria-hidden="true" />Collega AI</button>}
            {ONLINE && <a className="btn btn-ai" href="/collega" title={aiTitolo}><span className={"pallino" + (aiOnline ? " on" : "")} aria-hidden="true" />{aiOnline ? "AI collegata" : "Collega AI"}</a>}
            {ONLINE && <a className="btn" href="/account">Account</a>}
          </>
        ) : FILE ? (
          <>
            {CON_HOME && <button className="btn" onClick={chiudi} title="Chiudi il computo e torna a I miei computi">Chiudi</button>}
            <span className="file-locale" title={fileNome ? "File progetto: " + fileNome : "Progetto non ancora salvato su file"}>
              <span className="lbl">{DESKTOP ? (conto ? "Account" : fileNome ? "File" : "Nuovo") : "Locale"}</span> {fileNome || "computo non salvato"}{sporco ? " •" : ""}
            </span>
            {!CON_HOME && <button className="btn" onClick={() => seSalvato(nuovoComputo)}>Nuovo</button>}
            {!CON_HOME && <button className="btn" onClick={() => seSalvato(async () => { const r = await LOC.apriConPicker(); if (r?.file) apriComputo(r.file, r.handle); else if (!r) apriInput.current?.click(); })}>Apri…</button>}
            <input ref={apriInput} type="file" hidden accept=".json,.xlsm,.xlsx,application/json" onChange={(e) => { apriComputo(e.target.files?.[0]); e.target.value = ""; }} />
            <button className="btn" onClick={() => salva(true)} disabled={!c || salvo} title={DESKTOP ? "Salva una copia in un file sul computer" : undefined}>{DESKTOP && account.stato === "ok" ? "Salva sul computer…" : "Salva con nome…"}</button>
            {DESKTOP && <button className="btn btn-ai" onClick={() => setCollega(true)}><span className={"pallino" + (aiAttiva ? " on" : "")} aria-hidden="true" />Collega AI</button>}
          </>
        ) : (
          <>
        {CON_HOME && <button className="btn" onClick={chiudi} title="Chiudi il computo e torna a I miei computi">Chiudi</button>}
        {CON_HOME ? (
          <span className="file-locale" title={doc?.nome}><span className="lbl">Computo</span> {(c?.codice_pratica ? c.codice_pratica + " · " : "") + (doc?.id === "locale" ? (doc?.nome || "Nuovo computo") + " (non salvato)" : doc?.nome || "")}{sporco ? " •" : ""}</span>
        ) : (
        <select className="campo sel-computo" value={doc?.id ?? ""} onChange={(e) => cambia(e.target.value)} aria-label="Computo">
          {stato === "attesa" && <option value="">Carico i computi…</option>}
          {locale && <option value="locale">{locale.nome} (non salvato)</option>}
          {lista.map((d) => <option key={d.id} value={d.id}>{(d.codice_pratica ? d.codice_pratica + " · " : "") + d.nome}</option>)}
          {stato !== "attesa" && !lista.length && !locale && <option value="">Nessun computo salvato</option>}
        </select>
        )}
        {!CON_HOME && <button className="btn" onClick={nuovoComputo}>Nuovo</button>}
        {!CON_HOME && <label className="btn file-btn">Apri JSON / Excel<input type="file" accept=".json,.xlsm,.xlsx,application/json" onChange={(e) => { apriComputo(e.target.files?.[0]); e.target.value = ""; }} /></label>}
        {ONLINE && <a className="btn btn-ai" href="/collega" title={aiTitolo}><span className={"pallino" + (aiOnline ? " on" : "")} aria-hidden="true" />{aiOnline ? "AI collegata" : "Collega AI"}</a>}
        {ONLINE && <a className="btn" href="/account">Account</a>}
          </>
        )}
        <span className="spazio" />
        <TastoGuida className="btn" guida={GUIDA} novita={CON_HOME} />
        <TastoSuggerimenti className="btn" app="ComputoTecnico" versione={VERSIONE} piattaforma={ONLINE ? "online" : "desktop"}
          email={DESKTOP && account.stato === "ok" ? account.utente?.email : undefined} token={tokenOnline()} />
        {DESKTOP && window.ctDesktop?.account && account.stato === "ok" && (
          <span className="utente-barra">
            <a href="https://app.studiotecnico.ai/account" target="_blank" rel="noreferrer" title={"Impostazioni dell'account " + (account.utente?.email ?? "") + " (si apre nel browser)"}>{account.utente?.nome || account.utente?.email}</a>
            <button className="btn" onClick={esciAccount}>Esci</button>
          </span>
        )}
        {DESKTOP && window.ctDesktop?.account && account.stato === "no" && (
          <span className="utente-barra"><button className="btn" onClick={accediAccount} disabled={account.inAccesso}>{account.inAccesso ? "Accesso nel browser…" : "Accedi"}</button></span>
        )}
        {!home && !staccato && <div className="tabs" role="tablist" aria-label="Vista">
          {[["computo", "Computo"], ["entrambi", "Computo + disegno/prezzario"], ["disegno", "Disegno/prezzario"]].map(([k, n]) => (
            <button key={k} role="tab" aria-selected={vista === k} onClick={() => setVista(k)}>{n}</button>
          ))}
        </div>}
        {!home && staccato && <button className="btn" onClick={() => setStaccato(false)} title="Chiude la finestra separata e rimette disegno e prezzario accanto al computo">Riporta qui disegno e prezzario</button>}
      </header>

      {agg && <BarraAggiornamento a={agg} chiudi={() => setAgg(null)} />}
      {FILE && bozza && intro == null && (
        <div className="avviso bozza">
          <span>C'è un lavoro dell'ultima sessione{bozza.fileNome ? " (" + bozza.fileNome + ")" : bozza.nome ? " (" + bozza.nome + ")" : ""} {DESKTOP ? " non salvato." : " rimasto nel browser."}</span>
          <button className="btn pieno" onClick={() => { riprendiBozza(); setHome(false); }}>Riprendi</button>
          <button className="btn" onClick={() => setBozza(null)}>Inizia da vuoto</button>
        </div>
      )}
      {daXls && daXls.per === doc?.aggiornato && !home && (
        <div className="avviso da-xls" role="status">
          <div className="da-xls-testo">
            {daXls.modifiche.length > 0 && <><b>{daXls.modifiche.length === 1 ? "Una modifica fatta in Excel è stata riportata nel computo" : daXls.modifiche.length + " modifiche fatte in Excel sono state riportate nel computo"}</b><ul>{daXls.modifiche.map((x, k) => <li key={k}>{x}</li>)}</ul></>}
            {daXls.ignorate.length > 0 && <><b className="err">Da controllare, non riportato</b><ul>{daXls.ignorate.map((x, k) => <li key={k}>{x}</li>)}</ul></>}
          </div>
          <button className="btn pieno" onClick={() => setDaXls(null)}>Va bene</button>
          {daXls.modifiche.length > 0 && <button className="btn" onClick={() => { applica(() => K.normalizza(daXls.originale)); setDaXls(null); }}>Ignora le modifiche</button>}
        </div>
      )}
      {pendente && (
        <div className="avviso">
          <span>Hai modifiche non salvate in questo computo.</span>
          <button className="btn pieno" onClick={async () => { if (await salva()) { const f = pendente; setPendente(null); f(); } }}>Salva e continua</button>
          <button className="btn rosso" onClick={() => { const f = pendente; setPendente(null); f(); }}>Scarta modifiche</button>
          <button className="btn" onClick={() => setPendente(null)}>Annulla</button>
        </div>
      )}

      {limiteFree && (
        <div className="modale-sfondo" onClick={() => setLimiteFree(false)}>
          <div className="modale limite-free" role="dialog" aria-label="Limite del piano gratuito" onClick={(e) => e.stopPropagation()}>
            <h2>Hai già {LIMITE_FREE} computi salvati</h2>
            <p>Il piano gratuito permette fino a {LIMITE_FREE} computi salvati su questo computer. Puoi continuare a lavorare su quelli che hai, oppure eliminare da «I miei computi» quelli che non ti servono più.</p>
            <p>Con l'abbonamento (piani e prezzi su studiotecnico.ai/prezzi) i computi sono illimitati e sincronizzati con l'account, e hai i prezzari regionali già pronti, l'assistenza e le novità in anteprima.</p>
            <div className="modale-azioni">
              <a className="btn pieno" href="https://app.studiotecnico.ai/account" target="_blank" rel="noreferrer">Scopri l'abbonamento</a>
              {DESKTOP && window.ctDesktop?.account && account.stato === "no" && <button className="btn" onClick={() => { setLimiteFree(false); accediAccount(); }}>Ho già un account: accedi</button>}
              <button className="btn" onClick={() => setLimiteFree(false)}>Chiudi</button>
            </div>
          </div>
        </div>
      )}
      {home ? (
        <ElencoComputi
          voci={vociHome}
          caricamento={DESKTOP ? recenti === null : stato === "attesa"}
          desktop={DESKTOP}
          azioni={azioniHome}
          intro={(DESKTOP || (ONLINE && stato === "ok")) && intro == null ? avviaIntroduzione : null}
          piano={DESKTOP && !abbonato() && recenti ? { usati: recenti.filter((x) => x.esiste).length, max: LIMITE_FREE } : null}
          account={DESKTOP && window.ctDesktop?.account ? { ...account, voci: vociConto, accedi: accediAccount, esci: esciAccount, aggiorna: aggiornaAccount, azioni: azioniConto } : null}
          nuovo={() => { nuovoComputo(); setHome(false); }}
          importa={DESKTOP
            ? <button className="btn" onClick={async () => { const r = await LOC.apriConPicker(); if (r?.file) entra(apriComputo)(r.file, r.handle); }}>Apri un file…</button>
            : <label className="btn file-btn">Importa JSON / Excel<input type="file" accept=".json,.xlsm,.xlsx,application/json" onChange={(e) => { entra(apriComputo)(e.target.files?.[0]); e.target.value = ""; }} /></label>}
        />
      ) : (
      <div className="corpo" ref={corpoRef} style={vistaEff === "entrambi" ? { gridTemplateColumns: `minmax(0,${100 - quotaDestra}fr) 8px minmax(0,${quotaDestra}fr)` } : undefined}>
        <main className="col-computo">
          {!c ? (
            <div className="vuoto-main">
              <h1>Computi con misure da disegno</h1>
              {stato === "attesa" ? <p>Carico i computi…</p> : stato === "anonimo" ? <p>Accedi a claude.ai per avere il tuo archivio personale dei computi. Intanto puoi aprire un file JSON o Excel, o crearne uno nuovo, ed esportarlo.</p> : stato === "nodb" ? <p>L'archivio dei computi non è disponibile in questa vista: puoi comunque aprire un file JSON o Excel, oppure crearne uno nuovo.</p> : <p>Il tuo archivio è vuoto. I computi che salvi qui sono visibili solo a te. Crea un computo nuovo o apri un file JSON / Excel.</p>}
              <button className="btn pieno" onClick={() => nuovoComputo()}>Nuovo computo</button>
            </div>
          ) : (
            <div className={"area-computo" + (tab === "computo" ? " con-indice" : "")}>
              {tab === "computo" && <IndiceCapitoli alb={alb} rs={rs} salK={salK} tot={tot} onVai={vaiACapitolo} />}
              <div className="contenuto-computo">
              <div className="testa">
                <div className="t-sx">
                  <div className="eyebrow">{c.titolo_lavori || "COMPUTO METRICO" + (est ? " ESTIMATIVO" : "")}{c.codice_pratica || doc?.codice_pratica ? " · " + (c.codice_pratica || doc.codice_pratica) : ""}</div>
                  {modifica ? (
                    <h1><Campo valore={c.intestazione?.oggetto ?? ""} label="Oggetto" onCambia={(t) => applica((x) => ({ ...x, intestazione: { ...(x.intestazione ?? {}), oggetto: t } }), "ogg")} /></h1>
                  ) : (
                    <h1>{c.intestazione?.oggetto || doc?.nome}</h1>
                  )}
                  <p className="sub">{[c.intestazione?.committente, c.intestazione?.comune, c.intestazione?.data].filter((x) => x && !/\.{3}/.test(x)).join(" · ")}</p>
                </div>
                {est && <div className="t-tot"><span className="lbl">Totale</span><span className="big">€ {fmt(tot)}</span></div>}
              </div>
              <div className="barra-strumenti">
                <div className="tabs" role="tablist">
                  <button role="tab" aria-selected={tab === "dati"} onClick={() => setTab("dati")}>Dati computo</button>
                  <button role="tab" aria-selected={tab === "computo"} onClick={() => setTab("computo")}>Voci</button>
                  <button role="tab" aria-selected={tab === "quadro"} onClick={() => setTab("quadro")}>Quadro</button>
                </div>
                {tab === "computo" && <input className="cerca" type="search" placeholder="Cerca tariffa, descrizione, capitolo…" value={cerca} onChange={(e) => setCerca(e.target.value)} />}
                {tab === "computo" && nSal > 0 && (
                  <label className="stato sal-sel">SAL
                    <select className="campo stretto" value={salK ?? ""} onChange={(e) => setSalVista(e.target.value === "" ? null : Number(e.target.value))}>
                      <option value="">—</option>
                      {c.sal.map((x, k) => <option key={k} value={k}>SAL {String(k + 1).padStart(2, "0")}{x.data ? " · " + x.data : ""}</option>)}
                    </select>
                  </label>
                )}
                {tab === "computo" && (
                  <span className="espandi">
                    <button className="btn" title="Apri tutte le voci con le misure" onClick={() => { setChiusi(new Set()); setAperte(new Set(rs.map((r) => r.v.id))); }}>Espandi tutto</button>
                    <button className="btn" title="Chiudi tutte le voci" onClick={() => setAperte(new Set())}>Riduci tutto</button>
                  </span>
                )}
                <button className="btn" onClick={annulla} disabled={!s?.past.length} title="Annulla (Ctrl+Z)">↶</button>
                <button className="btn" onClick={ripeti} disabled={!s?.future.length} title="Ripeti (Ctrl+Y)">↷</button>
                <span className="salva-box">
                  <button className={"btn" + (daSalvare ? " pieno" : "")} onClick={() => salva()} disabled={salvo || !daSalvare} title="Salva (Ctrl+S)">{salvo ? "Salvo…" : daSalvare ? "Salva" : "Salvato"}</button>
                  <span className={"salva-stato" + (sporco && !puoAuto ? " sporco" : "")}>{sporco ? (puoAuto ? "salvataggio automatico…" : "modifiche non salvate") : ultimoAuto ? "salvato alle " + ultimoAuto.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : ""}</span>
                </span>
                <span className="export">
                  <span className="lbl">Esporta</span>
                  <button className="btn" onClick={() => esporta("excel")}>Excel</button>
                  <button className="btn" onClick={() => esporta("pdf")}>PDF</button>
                  <button className="btn" onClick={() => esporta("json")}>JSON</button>
                </span>
              </div>
              {tab === "dati" ? (
                <div className="scheda-dati">
                  <DatiComputo c={c} applica={applica} codicePratica={c.codice_pratica ?? doc?.codice_pratica} setCodicePratica={(t) => applica((x) => ({ ...x, codice_pratica: t }), "cp")} />
                  <GestioneListe c={c} applica={applica} />
                  <p className="suggerimento">Quando i dati sono pronti passa a <button className="link" onClick={() => setTab("computo")}>Voci</button> per inserire le lavorazioni.</p>
                </div>
              ) : tab === "quadro" ? <Quadro c={c} rs={rs} salVista={salK} setSalVista={setSalVista} applica={applica} modifica={modifica} /> : (
                <>
                  {modifica && (
                    <div className="barra-modifica">
                      <button className="btn pieno" onClick={aggiungiVoce}>+ Nuova voce</button>
                      <label className="stato">in
                        <select className="campo stretto sel-cat" value={catScelta} onChange={(e) => setCatNuova(e.target.value)} aria-label="Categoria della nuova voce">
                          {[...new Set([...liste.cat, catScelta])].map((x) => <option key={x} value={x}>{x}</option>)}
                        </select>
                      </label>
                      <button className="btn" onClick={() => setTab("dati")} title="Modifica gli elenchi nella scheda Dati computo">Categorie e imprese</button>
                    </div>
                  )}
                  <p className="suggerimento">Clicca una voce per aprirla e renderla <b>attiva</b>: le quantità misurate sul disegno vanno in quella voce.</p>
                  <div className={"tabella" + (est ? "" : " metrico")}>
                    <div className="intest"><span>N. / Tariffa</span><span>Designazione</span><span className="c-q">Quantità</span>{est && <span className="c-p">Prezzo</span>}{est && <span className="c-i">Importo</span>}</div>
                    {alb.map((g) => <Gruppo key={g.nome} g={g} liv={0} path={[g.nome]} ctx={ctx} />)}
                    {!rs.length && <p className="vuoto">Il computo è vuoto. Usa «+ Nuova voce» per aggiungere la prima voce.</p>}
                    {est && <div className="chiusura"><span>TOTALE</span><b>€ {fmt(tot)}</b></div>}
                  </div>
                </>
              )}
              <datalist id="dl-um">{nomi.um.map((x) => <option key={x} value={x} />)}</datalist>
              <datalist id="dl-sup">{nomi.sup.map((x) => <option key={x} value={x} />)}</datalist>
              <datalist id="dl-cat">{nomi.cat.map((x) => <option key={x} value={x} />)}</datalist>
              <datalist id="dl-sub">{nomi.sub.map((x) => <option key={x} value={x} />)}</datalist>
              <datalist id="dl-imp">{nomi.imp.map((x) => <option key={x} value={x} />)}</datalist>
              </div>
            </div>
          )}
        </main>
        {vistaEff === "entrambi" && (
          <div className="divisore" role="separator" aria-orientation="vertical" aria-label="Allarga o restringi il pannello" aria-valuenow={Math.round(quotaDestra)} aria-valuemin={20} aria-valuemax={80} tabIndex={0}
            title="Trascina per allargare o restringere (doppio clic: metà e metà)"
            onPointerDown={iniziaDivisore} onDoubleClick={() => salvaQuota(50)}
            onKeyDown={(e) => { if (e.key === "ArrowLeft") salvaQuota(quotaDestra + 3); if (e.key === "ArrowRight") salvaQuota(quotaDestra - 3); }}>
            <span />
          </div>
        )}
        {(() => {
          const pannelloDestro = (
        <aside className="col-disegno">
          <div className="tabs-riga">
          <div className="tabs tabs-destra" role="tablist" aria-label="Pannello">
            <button role="tab" aria-selected={pannello === "disegno"} onClick={() => setPannello("disegno")}>Disegno</button>
            <button role="tab" aria-selected={pannello === "prezzario"} onClick={() => setPannello("prezzario")}>Prezzario</button>
          </div>
          {staccato ? (
            <button className="btn stacca" onClick={() => setStaccato(false)} title="Chiude questa finestra e rimette disegno e prezzario accanto al computo">Riporta nella finestra principale</button>
          ) : (
            <button className="btn stacca" onClick={() => setStaccato(true)} title="Apre disegno e prezzario in una finestra separata: con due schermi tieni il computo su uno e il disegno sull'altro">
              <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="2.5" y="5.5" width="10" height="10" rx="1" /><path d="M8 2.5h9.5V12M17.5 2.5l-7 7" /></svg>
              Finestra separata
            </button>
          )}
          </div>
          {pannello === "prezzario" && <PannelloPrezzario prezzari={prezzari} sorgente={sorgentePrezzari} voceAttiva={voceAttiva} catScelta={catScelta} liste={liste} aggiungi={aggiungiDaPrezzario} applicaAttiva={applicaAttiva} iniziaDrag={staccato ? null : iniziaDrag} onGestisci={PZ.salva ? () => setGestPz(true) : null} account={invitoAccount} />}
          <div className="destra-corpo" hidden={pannello !== "disegno"}>
          <PannelloDisegno key={doc?.id ?? "x"} c={c} voce={voceAttiva} modelli={modelli} caricaModello={caricaModello} apriFile={apriDisegno} lavoro={lavoro}
            setDisegni={setDisegni} inserisci={inserisci} ricollega={ricollega && ricollega.vid === attiva ? { ...ricollega, desc: voceAttiva?.misure?.[ricollega.j]?.desc, dwg: voceAttiva?.misure?.[ricollega.j]?.dwg } : null} ricollegaRiga={ricollegaRiga} annullaRicollega={() => setRicollega(null)} evidReq={evidReq} toast={toast} aggiornaCollegate={aggiornaCollegate} puoAsset={FILE || puoAsset} scaricaDisegno={LOCALE ? null : scaricaDisegno} />
          </div>
        </aside>
          );
          if (!staccato) return pannelloDestro;
          return (
            <FinestraStaccata titolo={(c?.intestazione?.oggetto || "Computo") + " · Disegno e prezzario · ComputoTecnico"} onChiudi={() => setStaccato(false)}
              onBloccata={() => toast("Il browser ha bloccato la finestra: consenti i popup per questo sito e riprova.")}>
              <div className="app vista-disegno finestra-staccata">
                <div className="corpo">{pannelloDestro}</div>
                {(msg || lavoro) && <div className={"toast" + (lavoro ? " lavoro" : "")} role="status">{lavoro && <span className="spin" aria-hidden="true" />}{lavoro || msg}</div>}
              </div>
            </FinestraStaccata>
          );
        })()}
      </div>
      )}
      {ONLINE && <AvvisoAbbonamento />}
      {intro != null && <Introduzione passo={intro} vai={setIntro} fine={fineIntroduzione} prepara={preparaIntro} desktop={DESKTOP} />}
      {CON_HOME && <Novita app="ComputoTecnico" versione={VERSIONE} novita={NOVITA} piattaforma={ONLINE ? "online" : "desktop"}
        pronto={home && intro == null && !bozza && (DESKTOP ? recenti !== null && account.stato !== "carico" : stato === "ok")} />}
      {!FILE && !ONLINE && c && <Assistente c={c} voceAttiva={voceAttiva} getC={getC} setC={setC} docId={doc?.id} sorgente={sorgentePrezzari} prezzari={prezzari} />}
      {drag?.x != null && <div className="fantasma" style={{ left: drag.x + 12, top: drag.y + 8 }}>{drag.etichetta}</div>}
      {collega && <CollegaAI chiudi={() => setCollega(false)} toast={toast} />}
      {gestPz && <GestionePrezzari prezzari={prezzari} salva={PZ.salva} elimina={PZ.elimina} chiudi={() => setGestPz(false)} toast={toast} account={invitoAccount}
        online={ONLINE ? { sonoAdmin, pubblica: async (p, meta) => { await pubblicaRegionale(await sorgentePrezzari(p.id), meta); await PZ.aggiornaRegionali(); }, ritira: async (id) => { await ritiraRegionale(id); await PZ.aggiornaRegionali(); } } : null} />}
      {anteprima && c && <Anteprima c={c} applica={applica} chiudi={() => setAnteprima(null)} formatoIniziale={anteprima} scarica={scarica} toast={toast} />}
      {(msg || lavoro) && (
        <div className={"toast" + (lavoro ? " lavoro" : "")} role="status">
          {lavoro && <span className="spin" aria-hidden="true" />}
          {lavoro || msg}
        </div>
      )}
    </div>
  );
}

// avviso della prova gratuita o dell'abbonamento scaduto (solo online)
function AvvisoAbbonamento() {
  const [st, setSt] = useState(null);
  useEffect(() => { statoAbbonamento().then(setSt, () => {}); }, []);
  if (!st || (st.stato === "attivo" && !st.in_prova)) return null;
  const scaduto = st.stato !== "attivo";
  if (!scaduto && st.giorni_rimasti > 5) return null;
  return (
    <div className={"avviso-abb" + (scaduto ? " scaduto" : "")} role="status">
      <span>{scaduto ? "La prova gratuita è finita: i computi restano tuoi e consultabili, per modificarli e usare l'AI serve l'abbonamento." : "Prova gratuita: " + st.giorni_rimasti + (st.giorni_rimasti === 1 ? " giorno rimasto." : " giorni rimasti.")}</span>
      <a className="btn pieno" href="/account">{scaduto ? "Attiva l'abbonamento" : "Scegli il piano"}</a>
    </div>
  );
}

if (!ONLINE || installaOnline()) createRoot(document.getElementById("root")).render(<App />);
