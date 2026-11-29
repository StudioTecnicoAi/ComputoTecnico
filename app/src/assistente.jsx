// Assistente: chat con Claude che legge e modifica il computo attraverso funzioni della pagina
import React, { useEffect, useRef, useState } from "react";
import * as K from "./calc.js";
import { SCHEMA_ASPETTO, aspettoDi, unisciAspetto } from "./esporta/modello.js";
import { PREZZARI, caricaPrezzario, cerca as cercaPz, descrizioneCompleta, voceDaPrezzario } from "./prezzario.jsx";

const REGOLE = `Sei l'assistente di uno studio tecnico italiano dentro un editor di computi metrici estimativi.
Lavori sul computo che ti viene mostrato in ogni messaggio e lo modifichi SOLO con gli strumenti a disposizione.
Regole:
- Le voci hanno un id (es. v12) e un numero d'ordine; negli strumenti usa sempre l'id.
- Prima di cambiare una voce di cui conosci solo il riassunto, leggila con leggi_voce.
- Le quantità si ottengono dalle righe di misura (par.ug. × lung. × larg. × H/peso), oppure da qta scritta direttamente, oppure con "vedi" che richiama la quantità di un'altra voce. Puoi scrivere espressioni come "2,5+3,40".
- Le righe con collegamento DWG sono misure prese dal disegno: non modificarle né cancellarle se non te lo chiedono esplicitamente.
- Non inventare prezzi o codici di tariffa: se non li conosci lascia il prezzo vuoto e dillo.
- Categorie, super categorie, sottocategorie e imprese devono stare negli elenchi del computo: se serve un nome nuovo aggiungilo con gestisci_elenco.
- Per nuove lavorazioni cerca prima nei prezzari (cerca_prezzario: prezzari indicati nello stato del computo) e inserisci la voce con aggiungi_da_prezzario, che copia codice, descrizione, unità e prezzo ufficiali. Le voci con unità "%" sono sovrapprezzi da applicare ad altre voci, non voci a sé. Nel Veneto i capitoli AT, PR e RU sono al netto di spese generali e utile: dillo se li usi.
- Rispondi in italiano, breve, dicendo cosa hai cambiato (numero voce e tariffa). Se la richiesta è ambigua chiedi prima di modificare.`;

function riassunto(c, voceAttiva, prezzari = PREZZARI) {
  const rs = K.calcola(c);
  const tot = K.totale(rs);
  const righe = rs.map((r) =>
    [r.n + ". [" + r.v.id + "]", (r.v.supcat ? r.v.supcat + " > " : "") + r.cat + (r.subcat ? " > " + r.subcat : ""), r.v.tariffa || "-",
      (r.v.descrizione || "").replace(/\s+/g, " ").slice(0, 110), r.v.um || "-", "qta " + K.fmt(r.quantita), "prezzo " + (r.v.prezzo == null ? "n.p." : K.fmt(r.v.prezzo)),
      r.importo != null ? "importo " + K.fmt(r.importo) : "", r.v.impresa ? "impresa " + r.v.impresa : "", (r.v.misure ?? []).some((m) => m.dwg) ? "misure DWG" : ""].filter(Boolean).join(" | "));
  return [
    "COMPUTO: " + (c.intestazione?.oggetto || "senza titolo") + " · tipo " + (c.tipo ?? "estimativo") + " · totale € " + K.fmt(tot) + " · " + rs.length + " voci",
    "Super categorie: " + (K.lista(c, "sup").join(", ") || "nessuna"),
    "Categorie (in ordine): " + K.lista(c, "cat").join(", "),
    "Sottocategorie: " + (K.lista(c, "sub").join(", ") || "nessuna"),
    "Imprese: " + (K.lista(c, "imp").join(", ") || "nessuna"),
    "Prezzari disponibili: " + prezzari.map((x) => x.id + " = " + x.nome).join("; "),
    voceAttiva ? "Voce attiva (quella che l'utente ha selezionato, 'questa voce'): " + voceAttiva.id : "Nessuna voce attiva.",
    "VOCI:",
    ...righe,
  ].join("\n").slice(0, 200000);
}

const num = (x) => {
  if (x == null || x === "") return undefined;
  if (typeof x === "number") return x;
  const t = String(x).trim();
  if (/^-?\d+([.,]\d+)?$/.test(t)) return Number(t.replace(",", "."));
  return t;
};
const pulisciRiga = (m, c) => {
  const r = {};
  if (m.desc) r.desc = String(m.desc);
  for (const k of ["par", "lung", "larg", "h", "qta"]) { const v = num(m[k]); if (v !== undefined) r[k] = v; }
  if (m.vedi && c.voci.some((v) => v.id === m.vedi)) r.vedi = m.vedi;
  if (r.qta !== undefined && !K.valido(r.qta)) delete r.qta;
  if (!Object.keys(r).length) r.par = 1;
  return r;
};

function strumenti(getC, setC, avviso, sorgente, prezzari) {
  const elencoPz = prezzari.map((x) => x.id + " (" + x.nome + ")").join(", ");
  const pz = async (id) => {
    const pid = prezzari.some((x) => x.id === id) ? id : prezzari[0]?.id;
    if (!pid) throw new Error("nessun prezzario importato: l'utente può importarne uno dalla finestra Prezzari");
    return caricaPrezzario(pid, sorgente);
  };
  const trova = (id) => {
    const c = getC();
    const i = c.voci.findIndex((v) => v.id === id);
    if (i < 0) throw new Error("voce " + id + " inesistente");
    return [c, i];
  };
  const numero = (c, id) => K.calcola(c).find((r) => r.v.id === id)?.n;
  const RIGA = { type: "object", properties: { desc: { type: "string" }, par: { type: ["number", "string"] }, lung: { type: ["number", "string"] }, larg: { type: ["number", "string"] }, h: { type: ["number", "string"] }, qta: { type: ["number", "string"], description: "quantità scritta direttamente (sostituisce il prodotto)" }, vedi: { type: "string", description: "id di una voce precedente di cui riprendere la quantità" } } };
  const CAMPI_V = { tariffa: { type: "string" }, descrizione: { type: "string" }, um: { type: "string" }, prezzo: { type: ["number", "null"] }, impresa: { type: "string" }, supcat: { type: "string" }, cat: { type: "string" }, subcat: { type: "string" } };
  const patchVoce = (inp, c) => {
    const p = {};
    for (const k of ["tariffa", "descrizione", "um", "impresa", "supcat", "cat", "subcat"]) if (inp[k] !== undefined) {
      const v = String(inp[k] ?? "").trim();
      p[k] = ["supcat", "cat", "subcat"].includes(k) ? v.toUpperCase() || undefined : v || (k === "impresa" ? undefined : "");
    }
    if (inp.prezzo !== undefined) p.prezzo = inp.prezzo === null || inp.prezzo === "" ? null : Number(String(inp.prezzo).replace(",", "."));
    for (const [k, t] of [["supcat", "sup"], ["cat", "cat"], ["subcat", "sub"], ["impresa", "imp"]]) if (p[k] && !K.lista(c, t).includes(p[k])) throw new Error(k + " «" + p[k] + "» non è negli elenchi: aggiungilo prima con gestisci_elenco");
    return p;
  };
  return [
    {
      name: "leggi_voce", description: "Legge per intero una voce: descrizione completa e righe di misura (numerate da 1).",
      inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      execute: ({ id }) => {
        const [c, i] = trova(String(id));
        const v = c.voci[i];
        const r = K.calcola(c)[i];
        return { n: r.n, ...v, misure: (v.misure ?? []).map((m, j) => ({ riga: j + 1, ...m, dwg: m.dwg ? "collegata al disegno" : undefined, quantita: r.righe[j]?.qta })), quantita: r.quantita, importo: r.importo };
      },
    },
    {
      name: "modifica_voce", description: "Cambia i campi di una voce (solo quelli passati). prezzo null = non prezzato.",
      inputSchema: { type: "object", properties: { id: { type: "string" }, ...CAMPI_V }, required: ["id"] },
      execute: (inp) => {
        const [c, i] = trova(String(inp.id));
        avviso("Modifico la voce " + numero(c, inp.id) + "…");
        const y = K.normalizza(K.setVoce(c, i, patchVoce(inp, c)));
        setC(y);
        return "ok, ora è la voce n. " + numero(y, inp.id);
      },
    },
    {
      name: "aggiungi_voce", description: "Crea una voce nuova nella categoria indicata, con eventuali righe di misura. Restituisce id e numero.",
      inputSchema: { type: "object", properties: { ...CAMPI_V, misure: { type: "array", items: RIGA } }, required: ["cat", "descrizione", "um"] },
      execute: (inp) => {
        const c = getC();
        const p = patchVoce(inp, c);
        if (!p.supcat) {
          const rif = c.voci.find((v) => (v.cat || "VARIE") === p.cat && v.supcat);
          const sl = K.lista(c, "sup");
          p.supcat = rif?.supcat || (sl.length === 1 ? sl[0] : undefined);
          if (!p.supcat) delete p.supcat;
        }
        avviso("Aggiungo una voce in " + p.cat + "…");
        const [y0, k] = K.nuovaVoce(c, { supcat: p.supcat, cat: p.cat, subcat: p.subcat });
        const id = y0.voci[k].id;
        const misure = Array.isArray(inp.misure) && inp.misure.length ? inp.misure.map((m) => pulisciRiga(m, y0)) : [{ desc: "", par: 1 }];
        const y = K.normalizza(K.setVoce(y0, k, { ...p, misure }));
        setC(y);
        return { id, n: numero(y, id) };
      },
    },
    {
      name: "elimina_voce", description: "Elimina una voce. Usalo solo se l'utente lo chiede.",
      inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      execute: ({ id }) => {
        const [c, i] = trova(String(id));
        avviso("Elimino la voce " + numero(c, id) + "…");
        setC(K.togliVoce(c, i));
        return "eliminata";
      },
    },
    {
      name: "aggiungi_misure", description: "Aggiunge righe di misura in fondo a una voce.",
      inputSchema: { type: "object", properties: { id: { type: "string" }, righe: { type: "array", items: RIGA } }, required: ["id", "righe"] },
      execute: ({ id, righe }) => {
        const [c, i] = trova(String(id));
        avviso("Aggiungo misure alla voce " + numero(c, id) + "…");
        const y = K.aggiungiMisure(c, i, (righe ?? []).map((m) => pulisciRiga(m, c)));
        setC(y);
        return "ok, quantità voce = " + K.fmt(K.calcola(y)[i].quantita);
      },
    },
    {
      name: "modifica_misura", description: "Cambia una riga di misura (riga numerata da 1). Passa solo i campi da cambiare; stringa vuota per svuotare un campo.",
      inputSchema: { type: "object", properties: { id: { type: "string" }, riga: { type: "number" }, ...RIGA.properties }, required: ["id", "riga"] },
      execute: (inp) => {
        const [c, i] = trova(String(inp.id));
        const j = Number(inp.riga) - 1;
        if (!c.voci[i].misure?.[j]) throw new Error("riga inesistente");
        if (c.voci[i].misure[j].dwg) throw new Error("riga collegata al disegno: modificala solo se l'utente lo chiede esplicitamente e avvisalo che il collegamento si scioglie (usa prima elimina_misura e poi aggiungi_misure)");
        const p = {};
        if (inp.desc !== undefined) p.desc = String(inp.desc);
        for (const k of ["par", "lung", "larg", "h", "qta"]) if (inp[k] !== undefined) p[k] = inp[k] === "" ? undefined : num(inp[k]);
        if (inp.vedi !== undefined) p.vedi = inp.vedi || undefined;
        const y = K.setMisura(c, i, j, p);
        setC(y);
        return "ok, quantità voce = " + K.fmt(K.calcola(y)[i].quantita);
      },
    },
    {
      name: "elimina_misura", description: "Elimina una riga di misura (numerata da 1).",
      inputSchema: { type: "object", properties: { id: { type: "string" }, riga: { type: "number" } }, required: ["id", "riga"] },
      execute: ({ id, riga }) => {
        const [c, i] = trova(String(id));
        if (!c.voci[i].misure?.[Number(riga) - 1]) throw new Error("riga inesistente");
        const y = K.togliMisura(c, i, Number(riga) - 1);
        setC(y);
        return "ok";
      },
    },
    {
      name: "cerca_prezzario", description: "Cerca voci nel prezzario per parole (tutte devono comparire). prezzario: uno degli id disponibili (predefinito il primo). tipo opzionale: lavorazione, materiale, nolo, manodopera, sicurezza.",
      inputSchema: { type: "object", properties: { testo: { type: "string" }, prezzario: { type: "string", description: "id del prezzario: " + elencoPz }, tipo: { type: "string" } }, required: ["testo"] },
      execute: async ({ testo, prezzario, tipo }) => {
        avviso("Cerco nel prezzario: " + testo + "…");
        const p = await pz(prezzario);
        const r = cercaPz(p, String(testo), { tipo: tipo || undefined, max: 15 });
        return r.length ? r.map((v) => ({ codice: v.codice, descrizione: v.breve, um: v.um, prezzo: v.prezzo, capitolo: v.capitolo, tipo: v.tipo })) : "nessun risultato: prova con meno parole o sinonimi";
      },
    },
    {
      name: "leggi_voce_prezzario", description: "Legge la descrizione completa di una voce di prezzario.",
      inputSchema: { type: "object", properties: { prezzario: { type: "string", description: "id del prezzario: " + elencoPz }, codice: { type: "string" } }, required: ["codice"] },
      execute: async ({ prezzario, codice }) => {
        const p = await pz(prezzario);
        const v = p.vociArr.find((x) => x.codice === codice);
        if (!v) throw new Error("codice non trovato");
        return { codice: v.codice, descrizione: descrizioneCompleta(p, v), um: v.um, prezzo: v.prezzo, tipo: v.tipo, capitolo: v.capitolo, comprende_spese_generali_e_utile: v.sg === 2 ? "da verificare nelle avvertenze del capitolo" : !!v.sg };
      },
    },
    {
      name: "aggiungi_da_prezzario", description: "Crea nel computo una voce copiata dal prezzario (codice, descrizione, um, prezzo), nella categoria indicata, con eventuali righe di misura. Restituisce id e numero.",
      inputSchema: { type: "object", properties: { prezzario: { type: "string", description: "id del prezzario: " + elencoPz }, codice: { type: "string" }, cat: { type: "string" }, supcat: { type: "string" }, subcat: { type: "string" }, misure: { type: "array", items: RIGA } }, required: ["codice", "cat"] },
      execute: async (inp) => {
        const p = await pz(inp.prezzario);
        const v = p.vociArr.find((x) => x.codice === inp.codice);
        if (!v) throw new Error("codice non trovato nel prezzario");
        if (v.um === "%") throw new Error("è un sovrapprezzo in percentuale, non una voce");
        const c = getC();
        const cat = String(inp.cat).trim().toUpperCase();
        if (!K.lista(c, "cat").includes(cat)) throw new Error("categoria «" + cat + "» non è negli elenchi: aggiungila prima con gestisci_elenco");
        let supcat = inp.supcat ? String(inp.supcat).toUpperCase() : undefined;
        if (!supcat) { const rif = c.voci.find((x) => (x.cat || "VARIE") === cat && x.supcat); const sl = K.lista(c, "sup"); supcat = rif?.supcat || (sl.length === 1 ? sl[0] : undefined); }
        avviso("Aggiungo " + v.codice + "…");
        const [y0, k] = K.nuovaVoce(c, { supcat, cat, subcat: inp.subcat ? String(inp.subcat).toUpperCase() : undefined });
        const id = y0.voci[k].id;
        const misure = Array.isArray(inp.misure) && inp.misure.length ? inp.misure.map((m) => pulisciRiga(m, y0)) : [{ desc: "", par: 1 }];
        const y = K.normalizza(K.setVoce(y0, k, { ...voceDaPrezzario(p, v), misure }));
        setC(y);
        return { id, n: numero(y, id), prezzo: v.prezzo, um: v.um };
      },
    },
    {
      name: "gestisci_elenco", description: "Aggiunge o rinomina un elemento degli elenchi del computo. tipo: sup (super categorie), cat (categorie), sub (sottocategorie), imp (imprese). Rinominare aggiorna tutte le voci.",
      inputSchema: { type: "object", properties: { tipo: { type: "string", enum: ["sup", "cat", "sub", "imp"] }, azione: { type: "string", enum: ["aggiungi", "rinomina"] }, nome: { type: "string" }, nuovo_nome: { type: "string" } }, required: ["tipo", "azione", "nome"] },
      execute: ({ tipo, azione, nome, nuovo_nome }) => {
        const c = getC();
        if (!["sup", "cat", "sub", "imp"].includes(tipo)) throw new Error("tipo non valido");
        const y = azione === "rinomina" ? K.rinominaInLista(c, tipo, String(nome), String(nuovo_nome ?? "")) : K.aggiungiALista(c, tipo, String(nome));
        setC(y);
        return "ok: " + K.lista(y, tipo).join(", ");
      },
    },
    {
      name: "imposta_aspetto", description: "Cambia l'aspetto del documento esportato (PDF ed Excel): colori, caratteri, corpo del testo, margini, orientamento, testi di intestazione e piè di pagina, sezioni da stampare. Passa solo i campi da cambiare. Il logo lo carica l'utente dall'Anteprima.",
      inputSchema: SCHEMA_ASPETTO,
      execute: (inp) => {
        const c = getC();
        avviso("Cambio l'aspetto del documento…");
        const nuovo = unisciAspetto(aspettoDi(c), inp);
        const y = { ...c, aspetto: { ...(c.aspetto ?? {}), ...Object.fromEntries(Object.keys(inp).concat(inp.modello ? ["colore_titoli", "colore_fasce", "colore_righe"] : []).map((k) => [k, nuovo[k]])) } };
        setC(y);
        const { logo, ...resto } = aspettoDi(y);
        return { ok: true, aspetto: { ...resto, logo: logo ? "presente" : "nessuno" } };
      },
    },
  ];
}

const ERRORI = {
  not_granted: "Non hai consentito all'app di usare Claude. Puoi cambiarlo dal menu Permessi dell'artifact.",
  rate_limited: "Hai raggiunto il limite d'uso di Claude per ora: riprova più tardi.",
  tools_unavailable: "In questa vista Claude non può modificare il computo.",
  prompt_too_large: "Il computo è troppo grande da mandare in una volta: chiedi su una parte (es. una categoria).",
  refused: "Claude non ha voluto rispondere a questa richiesta.",
  session_expired: "La sessione è scaduta: ricarica la pagina.",
  sampling_disabled: "Claude non è disponibile per questo account.",
};

export function Assistente({ c, voceAttiva, getC, setC, docId, sorgente, prezzari = PREZZARI }) {
  const [sample, setSample] = useState(undefined);
  const [msgs, setMsgs] = useState([]); // {role, content, nota?, errore?}
  const [testo, setTesto] = useState("");
  const [lavoro, setLavoro] = useState(null);
  const [complesso, setComplesso] = useState(false);
  const ctl = useRef(null);
  const fondo = useRef(null);
  const inputRef = useRef(null);
  const maxTools = useRef(32);
  const boxRef = useRef(null);
  const [focus, setFocus] = useState(false);
  const [aperto, setAperto] = useState(false);
  const leggi = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const scrivi = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const [ridotto, setRidottoS] = useState(() => leggi("cdwg-cmd-ridotto", false));
  const setRidotto = (v) => { setRidottoS(v); scrivi("cdwg-cmd-ridotto", v); };
  const [pos, setPos] = useState(() => leggi("cdwg-cmd-pos", null));
  const salvaPos = (p) => scrivi("cdwg-cmd-pos", p);
  const iniziaSpostamento = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const box = boxRef.current?.getBoundingClientRect();
    if (!box) return;
    const dx = e.clientX - box.left, dy = e.clientY - box.top;
    let ultimo = null;
    const mv = (ev) => {
      const x = Math.max(8, Math.min(window.innerWidth - box.width - 8, ev.clientX - dx));
      const y = Math.max(8, Math.min(window.innerHeight - 60, ev.clientY - dy));
      ultimo = { x, y };
      setPos(ultimo);
    };
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); if (ultimo) salvaPos(ultimo); };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };
  useEffect(() => {
    const kd = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setRidotto(false); setTimeout(() => inputRef.current?.focus(), 0); }
    };
    window.addEventListener("keydown", kd);
    return () => window.removeEventListener("keydown", kd);
  }, []);
  useEffect(() => {
    let vivo = true;
    (async () => {
      const s = await window.claude?.use("sample").catch(() => null);
      if (!vivo) return;
      if (!s) { setSample(null); return; }
      const lim = await s.limits().catch(() => null);
      if (lim?.tools) maxTools.current = lim.tools.maxCount || 32;
      setSample(lim?.tools ? () => s : null);
    })();
    return () => { vivo = false; };
  }, []);
  useEffect(() => { setMsgs([]); }, [docId]);
  useEffect(() => { fondo.current?.scrollIntoView({ block: "end" }); }, [msgs, lavoro]);

  const invia = async (t) => {
    const domanda = (t ?? testo).trim();
    if (!domanda || !sample || lavoro || !c) return;
    setTesto("");
    setAperto(true);
    if (inputRef.current) inputRef.current.style.height = "auto";
    const storia = msgs.filter((m) => !m.errore).slice(-12);
    const turni = [
      { role: "user", content: REGOLE },
      ...storia.map((m) => ({ role: m.role, content: m.content })),
      { role: "user", content: "Stato attuale del computo:\n" + riassunto(getC(), voceAttiva, prezzari) + "\n\nRichiesta dell'utente: " + domanda },
    ];
    setMsgs((m) => [...m, { role: "user", content: domanda }, { role: "assistant", content: "" }]);
    setLavoro("Sto pensando…");
    ctl.current = new AbortController();
    const avviso = (s) => setLavoro(s);
    try {
      const { text } = await sample(turni, {
        tools: strumenti(getC, setC, avviso, sorgente, prezzari).slice(0, maxTools.current),
        modelTier: complesso ? "complex" : "default",
        signal: ctl.current.signal,
        onText: ({ text }) => { setLavoro(null); setMsgs((m) => [...m.slice(0, -1), { role: "assistant", content: text }]); },
      });
      setMsgs((m) => [...m.slice(0, -1), { role: "assistant", content: text || "Fatto." }]);
    } catch (e) {
      const parziale = e?.text;
      setMsgs((m) => [...m.slice(0, -1), ...(parziale ? [{ role: "assistant", content: parziale }] : []), { role: "assistant", content: e?.code === "cancelled" ? "Interrotto." : ERRORI[e?.code] ?? "Non sono riuscito a completare la richiesta (" + (e?.code || e?.message || "errore") + ").", errore: true }]);
    } finally {
      setLavoro(null);
      ctl.current = null;
    }
  };

  // ---------- barra flottante ----------
  if (!sample) return null;
  const esempi = [
    voceAttiva ? "Controlla la voce attiva: l'unità di misura è coerente con le misure?" : "Elenca le voci senza prezzo",
    "Aggiungi in SOTTOFONDI E MASSETTI un massetto alleggerito sp. 8 cm in mq, con la quantità della voce dei pavimenti",
    "Sposta nella categoria INTONACI le voci di intonaco che sono altrove",
  ];
  const mostraStoria = aperto && (msgs.length > 0 || (focus && !testo));
  const stile = pos ? { left: pos.x, top: pos.y, bottom: "auto", transform: "none" } : undefined;
  if (ridotto) {
    return (
      <button className="cmd-pill" style={stile} onClick={() => { setRidotto(false); setTimeout(() => inputRef.current?.focus(), 0); }} title="Assistente Claude (Ctrl+K)">
        <Stella /> Chiedi a Claude{lavoro ? "…" : ""}
      </button>
    );
  }
  return (
    <div className={"cmd" + (focus || lavoro || mostraStoria ? " largo" : "")} style={stile} ref={boxRef}>
      {mostraStoria && (
        <div className="cmd-storia">
          <div className="cmd-testa">
            <b>Assistente Claude</b>
            <span className="spazio" />
            {msgs.length > 0 && <button type="button" className="link" onClick={() => setMsgs([])} disabled={!!lavoro}>Nuova conversazione</button>}
            <button type="button" className="x" title="Nascondi la conversazione" aria-label="Nascondi la conversazione" onMouseDown={(e) => e.preventDefault()} onClick={() => setAperto(false)}>▾</button>
          </div>
          <div className="cmd-msgs" aria-live="polite">
            {!msgs.length && (
              <div className="chat-vuoto">
                <p>Claude legge tutto il computo e può aggiungere, modificare e spostare voci e misure. Ogni modifica si annulla con ↶.</p>
                <div className="chat-esempi">{esempi.map((e) => <button key={e} className="btn" onMouseDown={(ev) => ev.preventDefault()} onClick={() => invia(e)}>{e}</button>)}</div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={"bolla " + m.role + (m.errore ? " err" : "")}>{m.content || (lavoro && i === msgs.length - 1 ? "" : "…")}</div>
            ))}
            <div ref={fondo} />
          </div>
        </div>
      )}
      {lavoro && <div className="cmd-lavoro"><span className="spin" aria-hidden="true" />{lavoro}<button className="link" onClick={() => ctl.current?.abort()}>Interrompi</button></div>}
      <form className="cmd-barra" onSubmit={(e) => { e.preventDefault(); invia(); }}>
        <span className="cmd-maniglia" title="Trascina per spostare la barra" onPointerDown={iniziaSpostamento} onDoubleClick={() => { setPos(null); salvaPos(null); }}><Stella /></span>
        <textarea ref={inputRef} className="cmd-input" rows={1} value={testo}
          placeholder={voceAttiva ? "Chiedi a Claude… (voce attiva: " + voceAttiva._n + ")" : "Chiedi a Claude di modificare il computo…"}
          onFocus={() => { setFocus(true); setAperto(true); }} onBlur={() => setFocus(false)}
          onChange={(e) => { setTesto(e.target.value); e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 140) + "px"; }}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); invia(); } if (e.key === "Escape") { e.currentTarget.blur(); setAperto(false); } }} />
        {msgs.length > 0 && !aperto && <button type="button" className="cmd-btn" title="Mostra la conversazione" onClick={() => setAperto(true)}>▴ {msgs.filter((m) => m.role === "assistant").length}</button>}
        <button type="button" className={"cmd-btn" + (complesso ? " on" : "")} aria-pressed={complesso} title="Ragionamento approfondito: modello più potente, più lento" onMouseDown={(e) => e.preventDefault()} onClick={() => setComplesso((x) => !x)}>Approfondito</button>
        <button className="btn pieno cmd-invia" type="submit" disabled={!testo.trim() || !!lavoro} onMouseDown={(e) => e.preventDefault()}>Invia</button>
        <button type="button" className="x" title="Riduci" aria-label="Riduci l'assistente" onClick={() => setRidotto(true)}>–</button>
      </form>
    </div>
  );
}

function Stella() {
  return <svg viewBox="0 0 20 20" className="stella" aria-hidden="true"><path d="M10 2.5l1.6 4.6 4.9.1-3.9 2.9 1.4 4.7L10 12l-4 2.8 1.4-4.7-3.9-2.9 4.9-.1z" fill="currentColor" /></svg>;
}

// ---------- strumenti per le AI esterne collegate via MCP (app desktop) ----------
// Stessi strumenti dell'assistente interno, più la lettura del computo aperto e delle istruzioni.
export function strumentiMcp({ getC, setC, avviso, sorgente, prezzari, voceAttiva }) {
  const senza = (fn) => (inp) => {
    if (!getC()) throw new Error("in ComputoTecnico non c'è nessun computo aperto: chiedi all'utente di aprirne o crearne uno");
    return fn(inp);
  };
  const base = strumenti(getC, setC, avviso, sorgente, prezzari).map((t) => ({ ...t, execute: senza(t.execute) }));
  return [
    {
      name: "leggi_computo",
      description: "Legge il computo aperto in ComputoTecnico: intestazione, elenchi, prezzari disponibili, voce selezionata e riassunto di tutte le voci con id, quantità e importi. Chiamalo per primo. Contiene anche le regole di lavoro da seguire.",
      inputSchema: { type: "object", properties: {} },
      execute: senza(() => REGOLE + "\n\n" + riassunto(getC(), voceAttiva(), prezzari)),
    },
    ...base,
  ];
}
