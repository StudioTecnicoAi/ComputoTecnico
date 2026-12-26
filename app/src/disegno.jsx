// Pannello disegno: visualizzatore DWG/DXF, strumenti di misura e inserimento nel computo
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Visore } from "./visore.js";
import { fmt, CAMPI, testoNumero, valido, problemaMisura } from "./calc.js";

export { UNITA, SCELTE_UNITA, lunghezzaPunti, areaPunti, fattoreIniziale, grezzoDa, applicaRegola } from "./misureDisegno.js";
import { UNITA, SCELTE_UNITA, stimaScala, lunghezzaPunti, areaPunti, fattoreIniziale, grezzoDa, applicaRegola, entiNelRiquadro, controllaScala, togliVertice, minimoPunti, arrotondaPunti, contorno } from "./misureDisegno.js";
const R4 = (v) => Math.round(v * 1e4) / 1e4;
const R3 = (v) => Math.round(v * 1000) / 1000;
const UM = { len: "m", area: "m²", n: "cad" };
const NOMI = { len: "Lunghezza", area: "Area", n: "Numero", linea: "Linea", pol: "Polilinea" };
const TIPI = { LINE: "linea", LWPOLYLINE: "polilinea", POLYLINE2D: "polilinea", POLYLINE3D: "polilinea 3D", CIRCLE: "cerchio", ARC: "arco", ELLIPSE: "ellisse", SPLINE: "spline", HATCH: "retino", SOLID: "solido", INSERT: "blocco", TEXT: "testo", MTEXT: "testo", DIMENSION: "quota", "3DFACE": "faccia 3D", LEADER: "direttrice" };

function Icona({ d, t }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="ico">
      {t ?? <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
const STRUMENTI = [
  ["sel", "Seleziona", "Clic su un elemento (Maiusc per aggiungere), trascina per selezionare un'area. Clic dentro una stanza o un retino prende l'area chiusa più piccola.", <Icona d="M4 3l11 6-5 1.5L8 16z" />],
  ["mano", "Sposta", "Trascina per spostare la vista (oppure tieni premuto Spazio, o usa il tasto centrale).", <Icona d="M7 9V4.5a1.2 1.2 0 012.4 0V9m0-1V3.5a1.2 1.2 0 012.4 0V9m0-.5V5a1.2 1.2 0 012.4 0v6c0 3-2 5.5-5 5.5S5 15 4 13l-1.2-2.6a1.2 1.2 0 012-1.2L7 11" />],
  ["len", "Lunghezza", "Clic sui punti (aggancio a estremi, intersezioni, punti medi e linee; Alt lo disattiva, Maiusc per l'orto). Tasto destro, doppio clic o Invio per chiudere, Backspace toglie l'ultimo punto. Poi trascina i vertici per correggere.", <Icona d="M3 15L9 6l4 6 4-8" />],
  ["area", "Area", "Clic sui vertici del poligono (Maiusc per l'orto). Tasto destro, doppio clic o Invio per chiudere. Poi trascina i vertici, trascina il «+» a metà lato per aggiungerne uno (tasto destro sul «+» per farne un arco), doppio clic o tasto destro su un vertice per toglierlo.", <Icona d="M4 15l2-10 9 2 1 8z" />],
  ["n", "Conteggio", "Clic su ogni elemento da contare. Tasto destro o Invio per chiudere. I punti si possono trascinare o togliere con doppio clic.", <Icona d="M6 6.5a1.6 1.6 0 110 .1M14 6.5a1.6 1.6 0 110 .1M10 13.5a1.6 1.6 0 110 .1" />],
  ["nota", "Nota", "Nota per l'AI: clic su un punto o un elemento, oppure trascina un riquadro su una zona (es. una facciata) e scrivi cosa fare. Poi in chat chiedi all'AI di guardare le note sul disegno.", <Icona d="M4 4h12v9H9l-4 3v-3H4z" />],
  ["linea", "Linea", "Disegna linee sul DWG: clic sui punti, ogni tratto è una linea (aggancio e Maiusc per l'orto come nelle misure). Tasto destro, Invio o Esc per finire. Le trovi nel DWG/DXF scaricato, sul layer COMPUTOTECNICO.", <Icona d="M4 16L16 4M4 16h.01M16 4h.01" />],
  ["pol", "Polilinea", "Disegna una polilinea: clic sui vertici, tasto destro, doppio clic o Invio per finire; finisci sul primo vertice per chiuderla. Poi con Seleziona la sposti vertice per vertice, ne fai archi (tasto destro sul «+») o la cancelli (Canc).", <Icona d="M3 15l4-9 5 6 5-8" />],
  ["cal", "Calibra scala", "Clic su due punti di cui conosci la distanza reale, poi inseriscila.", <Icona d="M3 10h14M3 7v6M17 7v6M7 9v2M10 8.5v3M13 9v2" />],
];

// la barra è divisa in gruppi: vista, misure (vanno nel computo), disegno (va nel DWG scaricato), note per l'AI
const GRUPPI = [["vista", "Vista", ["sel", "mano"]], ["misura", "Misura", ["len", "area", "n", "cal"]], ["disegno", "Disegno", ["linea", "pol"]], ["ai", "Note per l'AI", ["nota"]]];

const NESSUNA = [];
const LAYER_DEF = "COMPUTOTECNICO";
const ARANCIO = "#F28C28";

export function PannelloDisegno({ c, voce, modelli, caricaModello, apriFile, lavoro, setDisegni, inserisci, ricollega, ricollegaRiga, annullaRicollega, evidReq, toast, aggiornaCollegate, puoAsset, scaricaDisegno }) {
  const disegni = c?.disegni ?? [];
  const [selD, setSelD] = useState(() => disegni[0]?.id ?? null);
  const dSel = disegni.find((d) => d.id === selD) ?? disegni[0] ?? null;
  const m = dSel ? modelli[dSel.id] : null;
  const f = dSel?.f ?? (m ? fattoreIniziale(m) : 1);
  const cvRef = useRef(null);
  const vRef = useRef(null);
  const [strumento, setStrumento] = useState("sel");
  const [sel, setSel] = useState([]);
  const [regola, setRegola] = useState(null);
  const [attivo, setAttivo] = useState(null); // {pt, chiuso, conta, k}
  const [finito, setFinito] = useState(null); // {k, pt, id}: misura chiusa, con i vertici ancora modificabili
  const [vis, setVis] = useState([]);
  const [layerAperti, setLayerAperti] = useState(false);
  const [coord, setCoord] = useState(null);
  const [cal, setCal] = useState(null); // {pt, valore}
  const [filtroL, setFiltroL] = useState("");
  const [errore, setErrore] = useState(null);
  const [sopraFile, setSopraFile] = useState(false); // un file trascinato sta passando sopra il disegno
  const [bozza, setBozza] = useState(null); // nota in scrittura {x, y, riquadro?, h?, num?, testo}
  const [noteAperte, setNoteAperte] = useState(false);
  const [notaEvid, setNotaEvid] = useState(null);
  const note = dSel?.note ?? NESSUNA;
  // linee e polilinee disegnate qui, salvate nel computo con il disegno: {id, pt: [[x, y, bulge?]...], chiuso}
  const elementi = dSel?.elementi ?? NESSUNA;
  const [elSel, setElSel] = useState(null);
  const [elBozza, setElBozza] = useState(null); // vertici dell'elemento selezionato mentre li si trascina
  const bozzaRef = useRef(null);
  const elCorrente = elSel != null ? elementi.find((e) => e.id === elSel) ?? null : null;
  // layer su cui si disegna (salvato con il disegno): uno del DWG o uno nuovo, COMPUTOTECNICO se non scelto
  const layerCorrente = dSel?.layerDisegno || LAYER_DEF;
  const fileRef = useRef(null);
  const sostituisciRef = useRef(null);

  useEffect(() => {
    if (!dSel && disegni[0]) setSelD(disegni[0].id);
    if (dSel && dSel.id !== selD) setSelD(dSel.id);
  }, [disegni.length, dSel?.id]);
  useEffect(() => {
    if (dSel && !m) caricaModello(dSel).then((r) => setErrore(r === false ? dSel.id : null));
  }, [dSel?.id, !!m]);

  useEffect(() => {
    const v = new Visore(cvRef.current, {
      onClick: (h, add) => {
        setRegola(null); setElSel(null);
        setSel((s) => (h == null ? (add ? s : []) : add ? (s.includes(h) ? s.filter((x) => x !== h) : [...s, h]) : [h]));
      },
      onBox: (hs, add) => { setRegola(null); setElSel(null); setSel((s) => (add ? [...new Set([...s, ...hs])] : hs)); },
      onPunto: (p) => onPuntoRef.current(p),
      onFine: () => fineRef.current(),
      onMove: (p) => setCoord(p),
      onNota: (b) => setBozza({ ...b, testo: "" }),
      onClickNota: (num) => { setNoteAperte(true); setLayerAperti(false); setNotaEvid(num); },
      onVertici: (pt, fermo) => verticiRef.current(pt, fermo),
      onTogliVertice: (i, fermo) => togliVerticeRef.current(i, fermo),
      onFineModifica: () => fineModificaRef.current(),
      onClickElemento: (id) => { setSel([]); setRegola(null); setFinito(null); setElSel(id); },
    });
    vRef.current = v;
    return () => v.distruggi();
  }, []);
  useEffect(() => {
    const v = vRef.current;
    v.setModello(m ?? null);
    setVis(m ? m.layers.map((l) => !l.off) : []);
    setSel([]); setAttivo(null); setFinito(null); setRegola(null); setElSel(null);
  }, [m]);
  useEffect(() => { setElBozza(null); bozzaRef.current = null; }, [elSel]);
  // agli elementi su un layer del DWG si dà il colore del layer (e si nascondono con lui), agli altri l'arancione
  const layerIdx = useMemo(() => new Map((m?.layers ?? []).map((l, i) => [l.n.toUpperCase(), i])), [m]);
  useEffect(() => {
    const es = elementi.map((e) => {
      const i = layerIdx.get((e.layer || LAYER_DEF).toUpperCase());
      const c = i != null ? m.layers[i].c : ARANCIO;
      return { ...e, ...(e.id === elSel && elBozza ? { pt: elBozza } : {}), colore: !c || c === "#000000" ? "#e8e8e8" : c, nascosto: i != null && !vis[i] };
    });
    vRef.current.setElementi(es, elSel);
  }, [elementi, elSel, elBozza, layerIdx, vis]);
  useEffect(() => vRef.current.setVis(vis), [vis]);
  useEffect(() => vRef.current.setSel(new Set(sel)), [sel]);
  useEffect(() => vRef.current.setStrumento(strumento), [strumento]);
  useEffect(() => vRef.current.setNote(note, notaEvid), [note, notaEvid]);
  useEffect(() => vRef.current.setAttivo(attivo ? { ...attivo, fermo: false, modificabile: true } : finito ? { pt: finito.pt, chiuso: finito.k === "area", conta: finito.k === "n", fermo: true, modificabile: true } : elCorrente ? { pt: elBozza ?? elCorrente.pt, chiuso: elCorrente.chiuso, fermo: true, modificabile: true } : cal ? { pt: cal.pt, fermo: cal.pt.length >= 2 } : null), [attivo, finito, cal, elCorrente, elBozza]);
  // --- linee e polilinee disegnate: si salvano nel computo (Ctrl+Z le annulla)
  const cambiaElementi = (fn) => dSel && setDisegni((ds) => ds.map((d) => (d.id === dSel.id ? { ...d, elementi: fn(d.elementi ?? []) } : d)));
  const aggiungiElemento = (pt, chiuso) => cambiaElementi((es) => [...es, { id: "e" + (Math.max(0, ...es.map((e) => +String(e.id).slice(1) || 0)) + 1), pt: arrotondaPunti(pt), chiuso, layer: layerCorrente }]);
  const cambiaLayerElemento = (id, layer) => cambiaElementi((es) => es.map((e) => (e.id === id ? { ...e, layer } : e)));
  const cambiaLayerCorrente = (layer) => dSel && setDisegni((ds) => ds.map((d) => (d.id === dSel.id ? { ...d, layerDisegno: layer } : d)));
  // layer tra cui scegliere: quelli nuovi già usati qui, poi quelli del DWG
  const layerScelta = useMemo(() => {
    const delDwg = (m?.layers ?? []).filter((l) => l.usato || !l.off).map((l) => l.n).sort((a, z) => a.localeCompare(z, "it"));
    const nuovi = [...new Set([LAYER_DEF, layerCorrente, ...elementi.map((e) => e.layer || LAYER_DEF)])].filter((n) => !layerIdx.has(n.toUpperCase()));
    return { nuovi, delDwg };
  }, [m, elementi, layerCorrente, layerIdx]);
  const salvaElemento = (id, pt) => cambiaElementi((es) => es.map((e) => (e.id === id ? { ...e, pt: arrotondaPunti(pt) } : e)));
  const eliminaElemento = (id) => { cambiaElementi((es) => es.filter((e) => e.id !== id)); setElSel(null); };
  const verticiRef = useRef();
  verticiRef.current = (pt, fermo) => {
    if (!fermo) setAttivo((a) => (a ? { ...a, pt } : a));
    else if (finito) setFinito({ ...finito, pt });
    else if (elCorrente) { bozzaRef.current = pt; setElBozza(pt); }
  };
  const fineModificaRef = useRef();
  fineModificaRef.current = () => {
    if (elCorrente && bozzaRef.current) { salvaElemento(elCorrente.id, bozzaRef.current); bozzaRef.current = null; setElBozza(null); }
  };
  const togliVerticeRef = useRef();
  togliVerticeRef.current = (i, fermo) => {
    if (!fermo) { setAttivo((a) => (a && a.pt.length > 1 ? { ...a, pt: a.pt.filter((_, j) => j !== i) } : null)); return; }
    if (!finito && elCorrente) {
      const k = elCorrente.chiuso ? "area" : "len";
      if (elCorrente.pt.length <= minimoPunti(k)) { eliminaElemento(elCorrente.id); return; }
      salvaElemento(elCorrente.id, togliVertice(elCorrente.pt, i, k));
      return;
    }
    if (!finito) return;
    if (finito.pt.length <= minimoPunti(finito.k)) { toast(finito.k === "area" ? "Un'area ha almeno 3 vertici" : finito.k === "len" ? "Una lunghezza ha almeno 2 punti" : "Serve almeno un punto"); return; }
    setFinito({ ...finito, pt: togliVertice(finito.pt, i, finito.k) });
  };

  // misure collegate della voce attiva sul disegno corrente
  // cambia solo quando cambiano i collegamenti, non a ogni tasto scritto nella voce (eviterebbe di ridisegnare il disegno)
  const firmaColl = voce && dSel ? JSON.stringify((voce.misure ?? []).map((r) => (r.dwg?.d === dSel.id ? r.dwg : 0))) : "";
  const collegate = useMemo(() => {
    if (!voce || !dSel) return [];
    return (voce.misure ?? []).map((r, j) => ({ r, j })).filter(({ r }) => r.dwg?.d === dSel.id);
  }, [firmaColl, dSel?.id]);
  const [mostra, setMostra] = useState(null);
  useEffect(() => {
    if (!evidReq) return;
    if (evidReq.d !== dSel?.id) setSelD(evidReq.d);
    setMostra(evidReq);
  }, [evidReq]);
  useEffect(() => {
    const ev = collegate.map(({ r }) => ({ h: r.dwg.regola && m ? applicaRegola(m, r.dwg.regola) : r.dwg.h, pt: r.dwg.pt, chiuso: r.dwg.k === "area", conta: r.dwg.k === "n" && r.dwg.pt, colore: "#3fd0e0", spessore: 2 }));
    if (mostra && mostra.d === dSel?.id) {
      const d = mostra.dwg;
      const hs = d.regola && m ? applicaRegola(m, d.regola) : d.h;
      ev.push({ h: hs, pt: d.pt, chiuso: d.k === "area", conta: d.k === "n" && d.pt, colore: "#ff9a1f", spessore: 3.5 });
    }
    vRef.current.setEvid(ev);
  }, [collegate, mostra, m]);
  useEffect(() => {
    if (!mostra || !m || mostra.d !== dSel?.id) return;
    const d = mostra.dwg;
    const hs = d.regola ? applicaRegola(m, d.regola) : d.h;
    const v = vRef.current;
    setTimeout(() => v.zoomSu(v.bbDi(hs, d.pt && contorno(d.pt, d.k === "area"))), 30);
  }, [mostra, m]);
  // «Modifica sul disegno» di una riga misurata a mano: si riapre la sua forma con i vertici modificabili
  const formaDaModificare = ricollega?.dwg?.pt?.length ? ricollega.dwg : null;
  const chiaveRic = ricollega ? ricollega.vid + ":" + ricollega.j : "";
  useEffect(() => {
    const d = formaDaModificare;
    if (!d || !m || d.d !== dSel?.id) return;
    setStrumento(d.k); setAttivo(null); setSel([]); setMostra(null); setCal(null);
    setFinito({ k: d.k, pt: d.pt.map((p) => [...p]), id: Date.now() });
    const v = vRef.current;
    setTimeout(() => v.zoomSu(v.bbDi([], contorno(d.pt, d.k === "area"))), 30);
  }, [chiaveRic, m, dSel?.id]);

  const onPuntoRef = useRef();
  onPuntoRef.current = (p) => {
    if (strumento === "cal") {
      setCal((c) => {
        const pt = c && c.pt.length < 2 ? [...c.pt, p] : [p];
        return { pt, valore: c?.valore ?? "" };
      });
      return;
    }
    setFinito(null);
    // linea: ogni due punti un tratto, e si riparte dall'ultimo
    if (strumento === "linea") {
      if (attivo?.k === "linea" && attivo.pt.length) aggiungiElemento([attivo.pt.at(-1), p], false);
      setAttivo({ k: "linea", pt: [p], chiuso: false, conta: false });
      return;
    }
    setAttivo((a) => ({ k: strumento, pt: [...(a?.k === strumento ? a.pt : []), p], chiuso: strumento === "area", conta: strumento === "n" }));
  };
  const fineRef = useRef();
  fineRef.current = () => {
    if (attivo?.k === "linea") { setAttivo(null); return; }
    if (attivo?.k === "pol") {
      let pt = attivo.pt.filter((p, i) => i === 0 || p[0] !== attivo.pt[i - 1][0] || p[1] !== attivo.pt[i - 1][1]); // doppio clic: punti ripetuti
      // finita sul primo vertice: polilinea chiusa
      const chiusa = pt.length >= 4 && pt.at(-1)[0] === pt[0][0] && pt.at(-1)[1] === pt[0][1];
      if (chiusa) pt = pt.slice(0, -1);
      if (pt.length >= 2) aggiungiElemento(pt, chiusa);
      setAttivo(null);
      return;
    }
    setAttivo((a) => {
      if (!a) return null;
      const minimo = a.k === "area" ? 3 : a.k === "len" ? 2 : 1;
      if (a.pt.length >= minimo) setFinito({ k: a.k, pt: a.pt, id: Date.now() });
      return null;
    });
  };
  useEffect(() => {
    const kd = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (!cvRef.current?.isConnected) return;
      if (e.key === "Escape") {
        if (attivo?.k === "pol") { fineRef.current(); return; } // Esc finisce la polilinea senza perderla
        setBozza(null); setAttivo(null); setFinito(null); setCal(null); setSel([]); setMostra(null); setElSel(null);
      }
      if ((e.key === "Delete" || e.key === "Backspace") && !attivo && elSel != null && !e.defaultPrevented) { e.preventDefault(); eliminaElemento(elSel); return; }
      if (e.key === "Enter" && attivo) { e.preventDefault(); fineRef.current(); }
      if (e.key === "Backspace" && attivo) { e.preventDefault(); setAttivo((a) => (a && a.pt.length > 1 ? { ...a, pt: a.pt.slice(0, -1) } : null)); }
    };
    const win = cvRef.current?.ownerDocument?.defaultView || window; // anche nella finestra separata del disegno
    win.addEventListener("keydown", kd);
    return () => win.removeEventListener("keydown", kd);
  }, [attivo, elSel]);

  const scegliStrumento = (t) => {
    setStrumento(t);
    setAttivo(null);
    setElSel(null);
    if (t !== "cal") setCal(null);
  };

  // riepilogo selezione
  const idx = useMemo(() => (m ? new Map(m.ents.map((e) => [e.h, e])) : new Map()), [m]);
  const riep = useMemo(() => {
    const es = sel.map((h) => idx.get(h)).filter(Boolean);
    const len = es.reduce((a, e) => a + (e.len ?? 0), 0);
    const conArea = es.filter((e) => e.area != null);
    const area = conArea.reduce((a, e) => a + e.area, 0);
    const layers = [...new Set(es.map((e) => m.layers[e.l]?.n))];
    const blocchi = [...new Set(es.filter((e) => e.blk).map((e) => e.blk))];
    const tipi = {};
    es.forEach((e) => (tipi[TIPI[e.t] ?? e.t] = (tipi[TIPI[e.t] ?? e.t] || 0) + 1));
    const testi = es.filter((e) => e.tx?.length && !e.p.length).map((e) => e.tx[0].s);
    const quote = es.filter((e) => e.mis != null).map((e) => e.mis);
    return { es, len, area, nArea: conArea.length, layers, blocchi, tipi, testi, quote };
  }, [sel, idx]);

  const selLayer = () => {
    if (!m || !riep.layers.length) return;
    const r = { tipo: "layer", layers: riep.layers };
    setSel(applicaRegola(m, r)); setRegola(r);
  };
  const selBlocco = () => {
    if (!m || riep.blocchi.length !== 1) return;
    const r = { tipo: "blocco", nome: riep.blocchi[0] };
    setSel(applicaRegola(m, r)); setRegola(r);
  };
  const selStessoTipo = () => {
    if (!m || !riep.layers.length) return;
    const tipi = [...new Set(riep.es.map((e) => e.t))];
    const r = { tipo: "layer", layers: riep.layers, tipi };
    setSel(applicaRegola(m, r)); setRegola(r);
  };

  // scegliere l'unità (qui, nel piede o con la calibrazione) vale anche come conferma della scala chiesta all'apertura
  const cambiaFattore = (nf) => {
    if (!dSel || !(nf > 0)) return;
    setDisegni((ds) => ds.map((d) => (d.id === dSel.id ? { ...d, f: nf, scalaDaConfermare: undefined } : d)), dSel.id, nf);
  };
  const confermaCal = () => {
    if (!cal || cal.pt.length < 2) return;
    const reale = parseFloat(String(cal.valore).replace(",", "."));
    const raw = lunghezzaPunti(cal.pt);
    if (!(reale > 0) || !(raw > 0)) return;
    cambiaFattore(reale / raw);
    setCal(null);
    setStrumento("sel");
    toast(`Scala calibrata: 1 unità di disegno = ${fmt(reale / raw, 6)} m`);
  };

  // --- note per l'AI
  const contestoNota = (b) => {
    if (!m || !b) return "";
    if (b.riquadro) {
      const r = b.riquadro;
      const es = entiNelRiquadro(m, r);
      const cnt = {};
      es.forEach((e) => (cnt[m.layers[e.l]?.n] = (cnt[m.layers[e.l]?.n] || 0) + 1));
      const top = Object.entries(cnt).sort((a, z) => z[1] - a[1]).slice(0, 4).map(([l, k]) => l + " (" + k + ")").join(", ");
      return "Riquadro " + fmt((r[2] - r[0]) * f, 2) + " × " + fmt((r[3] - r[1]) * f, 2) + " m · " + es.length + (es.length === 1 ? " elemento dentro" : " elementi dentro") + (top ? " · layer " + top : "");
    }
    const es = (b.h ?? []).map((h) => idx.get(h)).filter(Boolean);
    if (es.length) return "Su " + (es.length > 1 ? es.length + " elementi: " : "") + es.slice(0, 3).map((e) => (TIPI[e.t] ?? e.t) + " · layer " + m.layers[e.l]?.n + (e.blk ? " · blocco " + e.blk : "")).join(" | ") + (es.length > 3 ? " …" : "");
    return "Punto x " + fmt(b.x, 2) + " · y " + fmt(b.y, 2);
  };
  const modificaNote = (fn) => setDisegni((ds) => ds.map((d) => (d.id === dSel.id ? { ...d, note: fn(d.note ?? []) } : d)));
  const salvaNota = () => {
    const t = bozza?.testo.trim();
    if (!t || !dSel) return;
    if (bozza.num != null) modificaNote((ns) => ns.map((n) => (n.num === bozza.num ? { ...n, testo: t } : n)));
    else {
      const num = Math.max(0, ...note.map((n) => n.num || 0)) + 1;
      const n = { num, testo: t, x: R4(bozza.x), y: R4(bozza.y), ...(bozza.riquadro ? { riquadro: bozza.riquadro.map(R4) } : {}), ...(bozza.h?.length ? { h: bozza.h.slice(0, 400) } : {}), stato: "aperta", quando: new Date().toISOString() };
      modificaNote((ns) => [...ns, n]);
      setNotaEvid(num);
      toast("Nota " + num + " salvata: chiedi all'AI di guardare le note sul disegno");
    }
    setBozza(null);
  };
  const notaSuSelezione = () => {
    if (!sel.length || !vRef.current) return;
    const bb = vRef.current.bbDi(sel);
    setBozza({ x: (bb[0] + bb[2]) / 2, y: bb[3], h: [...sel], testo: "" });
  };
  const vaiNota = (n) => {
    const v = vRef.current;
    setNotaEvid(n.num);
    if (n.riquadro) v.zoomSu(n.riquadro);
    else {
      const bb = v.bbDi(n.h, [[n.x, n.y]]);
      const k = Math.max(bb[2] - bb[0], bb[3] - bb[1], Math.hypot(m.ext[2] - m.ext[0], m.ext[3] - m.ext[1]) * 0.03);
      v.zoomSu([(bb[0] + bb[2]) / 2 - k, (bb[1] + bb[3]) / 2 - k, (bb[0] + bb[2]) / 2 + k, (bb[1] + bb[3]) / 2 + k]);
    }
  };
  const noteAperteN = note.filter((n) => n.stato !== "fatta").length;

  const sceltaUnita = SCELTE_UNITA.find(([, v]) => Math.abs(v - f) / v < 1e-9);
  // la scala in uso non torna con le quote o le superfici scritte nel disegno (es. file in metri dichiarato in mm)
  const scalaSospetta = useMemo(() => (m && sceltaUnita ? controllaScala(m, f) : null), [m, f, sceltaUnita]);
  const layersUsati = m ? m.layers.map((l, i) => ({ ...l, i })).filter((l) => l.usato) : [];
  const conteggioLayer = useMemo(() => {
    const c = {};
    m?.ents.forEach((e) => (c[e.l] = (c[e.l] || 0) + 1));
    return c;
  }, [m]);

  const sorgente = finito ? { tipo: "man", k: finito.k, pt: finito.pt } : sel.length ? { tipo: "sel" } : null;

  return (
    <section className="pannello-dwg" aria-label="Disegno">
      <div className="dwg-barra">
        <div className="dwg-file">
          {disegni.length > 0 && (
            <select className="campo stretto" value={dSel?.id ?? ""} onChange={(e) => { setSelD(e.target.value); setMostra(null); }} aria-label="Disegno">
              {disegni.map((d) => (
                <option key={d.id} value={d.id}>{d.nome}</option>
              ))}
            </select>
          )}
          <button className="btn" onClick={() => fileRef.current.click()} disabled={!c || !!lavoro}>
            {disegni.length ? "+ DWG" : "Apri DWG / DXF"}
          </button>
          <input ref={fileRef} type="file" hidden accept=".dwg,.dxf" onChange={(e) => { const fl = e.target.files?.[0]; e.target.value = ""; if (fl) apriFile(fl).then((id) => id && setSelD(id)); }} />
          {dSel && (
            <>
              <button className="btn" title="Carica una nuova versione dello stesso disegno: le misure collegate vengono ricalcolate" onClick={() => sostituisciRef.current.click()} disabled={!!lavoro}>Aggiorna versione</button>
              <input ref={sostituisciRef} type="file" hidden accept=".dwg,.dxf" onChange={(e) => { const fl = e.target.files?.[0]; e.target.value = ""; if (fl) apriFile(fl, dSel.id); }} />
              {scaricaDisegno && (
                <>
                  <button className="btn" title={"Scarica il disegno originale con " + (elementi.length ? elementi.length + (elementi.length === 1 ? " elemento disegnato" : " elementi disegnati") + " qui (layer COMPUTOTECNICO)" : "le linee che disegnerai qui (layer COMPUTOTECNICO)")} onClick={() => scaricaDisegno(dSel, "dwg")} disabled={!!lavoro}>Scarica DWG</button>
                  <button className="btn" title="Come «Scarica DWG», in formato DXF" onClick={() => scaricaDisegno(dSel, "dxf")} disabled={!!lavoro}>DXF</button>
                </>
              )}
            </>
          )}
        </div>
        <div className="strumenti" role="toolbar" aria-label="Strumenti">
          {GRUPPI.map(([g, titolo, chiavi]) => (
            <div key={g} className={"str-gruppo " + g} role="group" aria-label={titolo}>
              <span className="str-tit">{titolo}</span>
              <div className="str-btn">
                {chiavi.map((k) => {
                  const [, nome, aiuto, ico] = STRUMENTI.find((s) => s[0] === k);
                  return (
                    <button key={k} className={"str" + (strumento === k ? " on" : "")} aria-pressed={strumento === k} title={nome + " — " + aiuto} onClick={() => scegliStrumento(k)} disabled={!m}>
                      {ico}<span>{nome}</span>
                    </button>
                  );
                })}
                {g === "vista" && (
                  <>
                    <button className="str" title="Mostra tutto il disegno" onClick={() => vRef.current.estensione()} disabled={!m}>
                      <Icona d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" /><span>Tutto</span>
                    </button>
                    <button className={"str" + (layerAperti ? " on" : "")} onClick={() => { setLayerAperti((x) => !x); setNoteAperte(false); }} disabled={!m} aria-pressed={layerAperti}>
                      <Icona d="M10 3l7 4-7 4-7-4zM3 11l7 4 7-4" /><span>Layer</span>
                    </button>
                  </>
                )}
                {g === "ai" && (
                  <button className={"str" + (noteAperte ? " on" : "")} title="Le note per l'AI su questo disegno" onClick={() => { setNoteAperte((x) => !x); setLayerAperti(false); }} disabled={!m} aria-pressed={noteAperte}>
                    <Icona d="M5 3h10v14l-5-3-5 3z" /><span>Note{noteAperteN ? " (" + noteAperteN + ")" : ""}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {voce ? (
        <div className="voce-attiva">
          <span className="lbl">Inserisci in</span>
          <b className="mono">{voce._n}. {voce.tariffa || "—"}</b>
          <span className="va-des">{voce.descrizione?.slice(0, 120) || "voce senza descrizione"}</span>
          {voce.um && <span className="va-um">{voce.um}</span>}
        </div>
      ) : (
        <div className="voce-attiva vuota">Clicca una voce del computo per scegliere dove inserire le quantità misurate.</div>
      )}

      <div className={"dwg-area" + (sopraFile ? " file-sopra" : "")}
        onDragOver={(e) => { if (!c || lavoro || ![...(e.dataTransfer?.types ?? [])].includes("Files")) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; if (!sopraFile) setSopraFile(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSopraFile(false); }}
        onDrop={(e) => {
          if (!e.dataTransfer?.files?.length) return;
          e.preventDefault(); setSopraFile(false);
          const fl = [...e.dataTransfer.files].find((x) => /\.(dwg|dxf)$/i.test(x.name));
          if (!fl) { toast("Trascina qui un file DWG o DXF."); return; }
          apriFile(fl).then((id) => id && setSelD(id));
        }}>
        <canvas ref={cvRef} className="dwg-canvas" />
        {sopraFile && dSel && <div className="dwg-rilascia">Rilascia per aprire il disegno</div>}
        {!dSel && (
          <div className={"dwg-vuoto area-trascina" + (sopraFile ? " attiva" : "")}>
            <p><b>Nessun disegno associato a questo computo.</b></p>
            <p>Apri un file DWG (fino ad AutoCAD 2018 e successivi) o DXF, oppure trascinalo qui: il disegno viene letto sul tuo computer e resta collegato al computo.</p>
            <button className="btn pieno" onClick={() => fileRef.current.click()} disabled={!c || !!lavoro}>Apri DWG / DXF</button>
          </div>
        )}
        {dSel?.scalaDaConfermare && m && strumento !== "cal" && <ChiediScala key={dSel.id} d={dSel} m={m} f={f} conferma={cambiaFattore} calibra={() => { setStrumento("cal"); setCal(null); }} />}
        {dSel && !m && (
          <div className="dwg-vuoto">
            {errore === dSel.id ? (
              <>
                <p><b>{dSel.nome}</b> non è disponibile in questa sessione.</p>
                <p>Riaprilo con «Aggiorna versione»: le misure collegate restano valide.</p>
              </>
            ) : (
              <p>Carico {dSel.nome}…</p>
            )}
          </div>
        )}
        {m && layerAperti && (
          <div className="layer-pan">
            <div className="lp-testa">
              <input className="campo" placeholder="Filtra layer" value={filtroL} onChange={(e) => setFiltroL(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
              <button className="link" onClick={() => setVis(m.layers.map(() => true))}>tutti</button>
              <button className="link" onClick={() => setVis(m.layers.map(() => false))}>nessuno</button>
            </div>
            <div className="lp-lista">
              {layersUsati.filter((l) => l.n.toLowerCase().includes(filtroL.toLowerCase())).map((l) => (
                <div key={l.i} className="lp-riga">
                  <label>
                    <input type="checkbox" checked={!!vis[l.i]} onChange={() => setVis((v) => v.map((x, k) => (k === l.i ? !x : x)))} />
                    <span className="sw" style={{ background: l.c }} />
                    <span className="lp-nome">{l.n}</span>
                  </label>
                  <span className="lp-n">{conteggioLayer[l.i]}</span>
                  <button className="link" title="Mostra solo questo layer" onClick={() => setVis(m.layers.map((_, k) => k === l.i))}>solo</button>
                  <button className="link" title="Seleziona tutto il layer" onClick={() => { const r = { tipo: "layer", layers: [l.n] }; setStrumento("sel"); setSel(applicaRegola(m, r)); setRegola(r); }}>sel.</button>
                </div>
              ))}
            </div>
          </div>
        )}
        {m && noteAperte && (
          <div className="layer-pan note-pan">
            <div className="lp-testa">
              <b>Note per l'AI</b>
              <span className="spazio" />
              <button className="link" onClick={() => setNoteAperte(false)}>chiudi</button>
            </div>
            <div className="lp-lista">
              {!note.length && <p className="aiuto np-vuoto">Nessuna nota. Con lo strumento <b>Nota</b> clicca un punto o trascina un riquadro (es. su una facciata) e scrivi cosa fare, per esempio «cappotto su questa facciata, aperture a dedurre». Poi in chat: «guarda le note sul disegno».</p>}
              {[...note].sort((a, z) => a.num - z.num).map((n) => (
                <div key={n.num} className={"np-nota" + (n.stato === "fatta" ? " fatta" : "") + (notaEvid === n.num ? " evid" : "")} onClick={() => setNotaEvid(n.num)}>
                  <div className="np-testa">
                    <span className="np-pin">{n.num}</span>
                    <span className="np-info">{n.riquadro ? "riquadro" : "punto"}{n.quando ? " · " + new Date(n.quando).toLocaleDateString("it-IT") : ""}{n.stato === "fatta" ? " · fatta" : ""}</span>
                  </div>
                  <div className="np-t">{n.testo}</div>
                  {n.esito && <div className="np-esito">{n.esito}</div>}
                  <div className="np-azioni">
                    <button className="link" onClick={(e) => { e.stopPropagation(); vaiNota(n); }}>Vai</button>
                    <button className="link" onClick={(e) => { e.stopPropagation(); modificaNote((ns) => ns.map((x) => (x.num === n.num ? { ...x, stato: x.stato === "fatta" ? "aperta" : "fatta" } : x))); }}>{n.stato === "fatta" ? "Riapri" : "Fatta"}</button>
                    <button className="link" onClick={(e) => { e.stopPropagation(); setBozza({ ...n, testo: n.testo }); }}>Modifica</button>
                    <button className="link" onClick={(e) => { e.stopPropagation(); modificaNote((ns) => ns.filter((x) => x.num !== n.num)); }}>Elimina</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {bozza && (
          <div className="nota-dlg" role="dialog" aria-label="Nota per l'AI">
            <b>{bozza.num != null ? "Nota " + bozza.num : "Nota per l'AI"}</b>
            <span className="nd-ctx">{contestoNota(bozza)}</span>
            <textarea className="campo" autoFocus rows={3} value={bozza.testo} placeholder={bozza.riquadro ? "Es.: cappotto termico su questa facciata, aperture a dedurre" : "Es.: qui il pavimento è in gres, non in parquet"} onChange={(e) => setBozza({ ...bozza, testo: e.target.value })} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) salvaNota(); if (e.key === "Escape") setBozza(null); }} />
            <div className="nd-azioni">
              <button className="btn" onClick={() => setBozza(null)}>Annulla</button>
              <button className="btn pieno" onClick={salvaNota} disabled={!bozza.testo.trim()}>Salva nota</button>
            </div>
          </div>
        )}
        {m && (
          <div className="hud">
            {coord && <span className="mono">x {fmt(coord[0], 2)} · y {fmt(coord[1], 2)}</span>}
            <span>{m.ents.length} entità</span>
          </div>
        )}
        {attivo && (
          <div className="misura-viva">
            <b>{NOMI[attivo.k]}</b>{" "}
            <span className="mono">
              {attivo.k === "n" ? attivo.pt.length + " cad" : attivo.k === "area" ? fmt(areaPunti(coord ? [...attivo.pt, coord] : attivo.pt) * f * f, 2) + " m²" : fmt(lunghezzaPunti(coord ? [...attivo.pt, coord] : attivo.pt) * f, 2) + " m"}
            </span>
            {attivo.k !== "n" && coord && attivo.pt.length > 0 && <span className="mono tratto">tratto {fmt(Math.hypot(coord[0] - attivo.pt.at(-1)[0], coord[1] - attivo.pt.at(-1)[1]) * f, 2)} m</span>}
            <span className="aiuto">Tasto destro, Invio o doppio clic per chiudere · Backspace annulla un punto · Maiusc orto · Alt senza aggancio · Esc esce</span>
            <button className="btn pieno" onClick={() => fineRef.current()}>{attivo.k === "linea" || attivo.k === "pol" ? "Fine" : "Chiudi misura"}</button>
          </div>
        )}
      </div>

      {m && (
        <div className="dwg-piede">
          <div className="scala">
            <span className="lbl">Unità disegno</span>
            <select className="campo stretto" value={sceltaUnita ? sceltaUnita[0] : "x"} onChange={(e) => { const s = SCELTE_UNITA.find(([n]) => n === e.target.value); if (s) cambiaFattore(s[1]); }} aria-label="Unità del disegno">
              {SCELTE_UNITA.map(([n]) => <option key={n} value={n}>{n}</option>)}
              {!sceltaUnita && <option value="x">calibrata (1 u = {fmt(f, 5)} m)</option>}
            </select>
            {m.unita === 0 && !scalaSospetta && <span className="avv-unita" title="Il DWG non dichiara le unità: controlla con una quota nota o usa Calibra scala">unità dedotte</span>}
            {scalaSospetta && (
              <button className="avv-unita" title={"Secondo " + scalaSospetta.indizi + " il disegno è in " + scalaSospetta.unita_suggerita + ": con l'unità attuale le misure verrebbero sbagliate"} onClick={() => { cambiaFattore(scalaSospetta.metri_per_unita_suggeriti); toast("Unità del disegno: " + scalaSospetta.unita_suggerita); }}>
                sembra in {scalaSospetta.unita_suggerita}: usa {scalaSospetta.unita_suggerita}
              </button>
            )}
          </div>
          {strumento === "cal" && (
            <div className="cal">
              {(!cal || cal.pt.length < 2) && <span>Calibra: clic su {cal?.pt.length === 1 ? "secondo" : "primo"} punto di una distanza nota.</span>}
              {cal?.pt.length === 2 && (
                <>
                  <span>Distanza misurata <b className="mono">{fmt(lunghezzaPunti(cal.pt), 3)}</b> unità. Distanza reale</span>
                  <input className="campo num corto" autoFocus value={cal.valore} onChange={(e) => setCal({ ...cal, valore: e.target.value })} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") confermaCal(); }} placeholder="m" />
                  <span>m</span>
                  <button className="btn pieno" onClick={confermaCal}>Applica scala</button>
                </>
              )}
            </div>
          )}
          {ricollega && (
            <div className="cal ricollega-banner">
              {formaDaModificare ? (
                <span>Modifica la riga «{ricollega.desc || "senza descrizione"}»: trascina i vertici, trascina il «+» a metà lato per aggiungerne uno o tasto destro sul «+» per farne un arco, doppio clic su un vertice per toglierlo, poi conferma qui sotto.</span>
              ) : (
                <span>Ricollega la riga «{ricollega.desc || "senza descrizione"}»: seleziona sul disegno gli elementi giusti (o misura a mano), poi conferma qui sotto.</span>
              )}
              <button className="btn" onClick={annullaRicollega}>Annulla</button>
            </div>
          )}
          {sorgente && <Inserimento ricollega={ricollega} ricollegaRiga={ricollegaRiga} key={finito ? "m" + finito.id : "s" + sel.join(",").slice(0, 200)} colIniz={formaDaModificare && finito?.k === formaDaModificare.k ? formaDaModificare.c : null} modificaForma={!!formaDaModificare} sorgente={sorgente} riep={riep} sel={sel} regola={regola} f={f} m={m} dSel={dSel} voce={voce} inserisci={inserisci} annulla={() => { setFinito(null); setSel([]); setRegola(null); }} selLayer={selLayer} selBlocco={selBlocco} selStessoTipo={selStessoTipo} notaSu={notaSuSelezione} />}
          {!sorgente && !elCorrente && (strumento === "linea" || strumento === "pol") && (
            <div className="layer-dis">
              <span className="lbl">Disegna sul layer</span>
              <SceltaLayer valore={layerCorrente} onCambia={cambiaLayerCorrente} scelta={layerScelta} />
              <span className="aiuto">Un layer del DWG o uno nuovo: nel DWG/DXF scaricato gli elementi stanno lì.</span>
            </div>
          )}
          {!sorgente && elCorrente && (
            <div className="ins el-sel">
              <div className="ins-riep">
                <span><b>{elCorrente.chiuso ? "Polilinea chiusa" : elCorrente.pt.length === 2 && !elCorrente.pt[0][2] ? "Linea" : "Polilinea"}</b> · {elCorrente.pt.length} vertici</span>
                <span>L <b className="mono">{fmt(lunghezzaPunti(elBozza ?? elCorrente.pt, elCorrente.chiuso) * f, 2)}</b> m</span>
                {elCorrente.chiuso && <span>A <b className="mono">{fmt(areaPunti(elBozza ?? elCorrente.pt) * f * f, 2)}</b> m²</span>}
                <span className="layer-dis">layer <SceltaLayer valore={elCorrente.layer || LAYER_DEF} onCambia={(l) => cambiaLayerElemento(elCorrente.id, l)} scelta={layerScelta} /></span>
                <span className="ins-tipi">Trascina i vertici · «+» a metà lato aggiunge un vertice, tasto destro sul «+» fa un arco · doppio clic o tasto destro su un vertice lo toglie · Canc elimina</span>
              </div>
              <div className="ins-azioni">
                <button className="btn" onClick={() => { const k = elCorrente.chiuso ? "area" : "len"; setFinito({ k, pt: elCorrente.pt.map((p) => [...p]), id: Date.now() }); setElSel(null); setStrumento(k); }}>Usa come misura</button>
                <button className="btn" onClick={() => eliminaElemento(elCorrente.id)}>Elimina</button>
              </div>
            </div>
          )}
          {!sorgente && !elCorrente && strumento !== "cal" && (
            <p className="aiuto">
              {strumento === "sel" ? "Seleziona elementi del disegno per leggerne lunghezza, area e numero, poi inseriscili nella voce attiva." : STRUMENTI.find((s) => s[0] === strumento)?.[2]}
            </p>
          )}
          {collegate.length > 0 && (
            <p className="aiuto collegate">
              <span className="sw" style={{ background: "#3fd0e0" }} /> {collegate.length} {collegate.length === 1 ? "misura collegata" : "misure collegate"} della voce attiva su questo disegno.
              <button className="link" onClick={() => aggiornaCollegate(dSel.id)}>Ricalcola dal disegno</button>
            </p>
          )}
          {!puoAsset && <p className="aiuto">I disegni restano aperti solo in questa sessione: le misure collegate si salvano comunque nel computo.</p>}
        </div>
      )}
    </section>
  );
}

// scelta del layer: quelli nuovi (arancioni nel programma) e quelli del DWG, più «Nuovo layer…»
function SceltaLayer({ valore, onCambia, scelta }) {
  const [nuovo, setNuovo] = useState(null);
  if (nuovo != null) {
    const ok = () => { const n = nuovo.trim().replace(/[<>\/\\":;?*|=`]/g, ""); if (n) onCambia(n); setNuovo(null); };
    return (
      <span className="layer-nuovo">
        <input className="campo stretto" autoFocus value={nuovo} placeholder="Nome del layer" onChange={(e) => setNuovo(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") ok(); if (e.key === "Escape") setNuovo(null); }} />
        <button className="btn" onClick={ok} disabled={!nuovo.trim()}>OK</button>
        <button className="link" onClick={() => setNuovo(null)}>annulla</button>
      </span>
    );
  }
  return (
    <select className="campo stretto" value={valore} onChange={(e) => (e.target.value === "\u0000nuovo" ? setNuovo("") : onCambia(e.target.value))} aria-label="Layer">
      <optgroup label="Nuovi">
        {scelta.nuovi.map((n) => <option key={"n" + n} value={n}>{n}</option>)}
      </optgroup>
      {scelta.delDwg.length > 0 && (
        <optgroup label="Del disegno">
          {scelta.delDwg.map((n) => <option key={"d" + n} value={n}>{n}</option>)}
        </optgroup>
      )}
      <option value={"\u0000nuovo"}>Nuovo layer…</option>
    </select>
  );
}

// Appena aperto un DWG si chiede subito in che unità è disegnato (modificabile poi in «Unità disegno»):
// si propone quella dedotta dal disegno o dichiarata nel file e si mostra l'ingombro risultante, per controllo.
function ChiediScala({ d, m, f, conferma, calibra }) {
  const iniz = SCELTE_UNITA.find(([, v]) => Math.abs(v - f) / v < 1e-9)?.[0] ?? "m";
  const [u, setU] = useState(iniz);
  const fu = SCELTE_UNITA.find(([n]) => n === u)[1];
  const s = stimaScala(m);
  const dich = UNITA[m.unita];
  const motivo = s ? `Dalle ${s.fonte} scritte nel disegno sembra in ${s.unita}` + (dich?.[1] && dich[1] !== s.f ? ` (il file dichiara ${dich[0]})` : "") + "."
    : dich?.[1] ? `Il file dichiara ${dich[0]}: controlla, capita spesso che sia sbagliato.`
    : "Il file non dichiara le unità: le ho dedotte dalle dimensioni.";
  const w = (m.ext[2] - m.ext[0]) * fu, h = (m.ext[3] - m.ext[1]) * fu;
  return (
    <div className="chiedi-scala" role="dialog" aria-label="Scala del disegno" onKeyDown={(e) => e.stopPropagation()}>
      <b>Scala del disegno</b>
      <p>In che unità è disegnato <i>{d.nome}</i>? {motivo}</p>
      <div className="riga">
        <span>1 unità di disegno =</span>
        <select className="campo stretto" autoFocus value={u} onChange={(e) => setU(e.target.value)} aria-label="Unità del disegno">
          {SCELTE_UNITA.map(([n]) => <option key={n} value={n}>{n}</option>)}
        </select>
        <span className="aiuto">ingombro del disegno ≈ {fmt(w, w < 10 ? 2 : 1)} × {fmt(h, h < 10 ? 2 : 1)} m</span>
      </div>
      <div className="riga">
        <button className="btn pieno" onClick={() => conferma(fu)}>Conferma</button>
        <button className="btn" onClick={calibra} title="Clic su due punti di cui conosci la distanza reale">Calibra con una distanza nota</button>
      </div>
      <span className="aiuto">Puoi cambiarla dopo in basso, in «Unità disegno».</span>
    </div>
  );
}

function Inserimento({ ricollega, ricollegaRiga, colIniz, modificaForma, sorgente, riep, sel, regola, f, m, dSel, voce, inserisci, annulla, selLayer, selBlocco, selStessoTipo, notaSu }) {
  const man = sorgente.tipo === "man";
  const disponibili = man ? [sorgente.k] : [riep.len > 0 && "len", riep.nArea > 0 && "area", "n"].filter(Boolean);
  const pred = man ? sorgente.k : riep.blocchi.length && riep.blocchi.length === new Set(riep.es.map((e) => e.t)).size && riep.es.every((e) => e.blk) ? "n" : riep.nArea === riep.es.length && riep.nArea ? "area" : riep.len > 0 ? "len" : "n";
  const [k, setK] = useState(pred);
  const [perElem, setPerElem] = useState(false);
  const colPred = (kk) => (kk === "n" ? "par" : "lung");
  const [col, setCol] = useState(colIniz ?? colPred(pred));
  const [extra, setExtra] = useState({ par: "", lung: "", larg: "", h: "" });
  const descPred = () => {
    if (man) return (k === "len" ? "Lunghezza misurata" : k === "area" ? "Area misurata" : "Conteggio") + " su " + dSel.nome;
    if (k === "n" && riep.blocchi.length === 1) return "Blocco " + riep.blocchi[0] + (riep.layers.length === 1 ? " (" + riep.layers[0] + ")" : "");
    return (riep.layers.length <= 3 ? riep.layers.join(", ") : riep.layers.length + " layer") + " · " + riep.es.length + (riep.es.length === 1 ? " elemento" : " elementi");
  };
  const [desc, setDesc] = useState(descPred);
  const [descToccata, setDescToccata] = useState(false);
  useEffect(() => { if (!descToccata) setDesc(descPred()); }, [k]);
  const dim = k === "area" ? 2 : k === "len" ? 1 : 0;
  const conv = (raw) => (dim ? R3(raw * Math.pow(f, dim)) : raw);
  const grezzo = man ? (k === "area" ? areaPunti(sorgente.pt) : k === "n" ? sorgente.pt.length : lunghezzaPunti(sorgente.pt)) : k === "len" ? riep.len : k === "area" ? riep.area : riep.es.length;
  const valore = conv(grezzo);
  const usate = man ? [] : riep.es.filter((e) => (k === "len" ? e.len > 0 : k === "area" ? e.area != null : true));
  const umVoce = (voce?.um ?? "").toLowerCase();
  const avvisoUm = voce?.um && ((k === "area" && !/m(q|2|²)/.test(umVoce)) || (k === "len" && !/^m(l|\.|$)|ml/.test(umVoce) && !/m(q|c)/.test(umVoce)) || (k === "n" && /^m/.test(umVoce)));

  const vai = () => {
    if (!voce) return;
    const base = {};
    for (const [kk] of CAMPI) {
      const t = String(extra[kk] ?? "").trim();
      if (t) base[kk] = testoNumero(t);
    }
    if (col !== "par" && base.par === undefined) base.par = 1;
    const riga = (d, raw, dwg) => ({ desc: d, ...base, [col]: conv(raw), dwg: { d: dSel.id, k, c: col, ...dwg } });
    const regolaOk = !man && !perElem && regola;
    let righe;
    if (ricollega) {
      const r = man ? riga(desc, grezzo, { pt: arrotondaPunti(sorgente.pt) }) : riga(desc, grezzo, { h: usate.map((e) => e.h), ...(regolaOk ? { regola } : {}) });
      ricollegaRiga(r);
      annulla();
      return;
    }
    if (man) righe = [riga(desc, grezzo, { pt: arrotondaPunti(sorgente.pt) })];
    else if (perElem && usate.length > 1) {
      righe = usate.map((e, i) => riga(desc + " – " + (i + 1), k === "len" ? e.len : k === "area" ? e.area : 1, { h: [e.h] }));
    } else righe = [riga(desc, grezzo, { h: usate.map((e) => e.h), ...(regolaOk ? { regola } : {}) })];
    inserisci(righe);
    annulla();
  };

  return (
    <div className="ins">
      <div className="ins-riep">
        {!man && (
          <>
            <span><b>{riep.es.length}</b> {riep.es.length === 1 ? "elemento" : "elementi"}</span>
            {riep.len > 0 && <span>L <b className="mono">{fmt(riep.len * f, 2)}</b> m</span>}
            {riep.nArea > 0 && <span>A <b className="mono">{fmt(riep.area * f * f, 2)}</b> m²</span>}
            <span className="ins-tipi">{Object.entries(riep.tipi).map(([t, n]) => n + " " + t).join(" · ")}</span>
            {riep.layers.length > 0 && <span className="ins-tipi">layer {riep.layers.slice(0, 4).join(", ")}{riep.layers.length > 4 ? "…" : ""}</span>}
            {riep.testi.length > 0 && <span className="ins-tipi">«{riep.testi.slice(0, 2).join("», «")}»</span>}
            {riep.quote.length > 0 && <span className="ins-tipi">quota {riep.quote.map((q) => fmt(q, 2)).join(", ")}</span>}
          </>
        )}
        {man && <span><b>{NOMI[k]}</b> misurata · {sorgente.pt.length} punti</span>}
        {man && <span className="ins-tipi">{k === "n" ? "Trascina un punto per spostarlo, doppio clic per toglierlo" : "Trascina i vertici per correggere · «+» a metà lato aggiunge un vertice, tasto destro sul «+» lo trasforma in arco (trascina per curvarlo) · doppio clic, tasto destro o Canc toglie un vertice"}</span>}
        {regola && !man && <span className="regola" title="Se carichi una nuova versione del disegno, la selezione viene rifatta con la stessa regola">regola: {regola.tipo === "blocco" ? "blocco " + regola.nome : "layer " + regola.layers.join(", ") + (regola.tipi ? " (stesso tipo)" : "")}</span>}
        {!man && (
          <span className="ins-simili">
            Seleziona simili:
            <button className="link" onClick={selLayer}>tutto il layer</button>
            <button className="link" onClick={selStessoTipo}>stesso layer e tipo</button>
            {riep.blocchi.length === 1 && <button className="link" onClick={selBlocco}>stesso blocco</button>}
            <button className="link" onClick={notaSu}>Nota per l'AI su {riep.es.length === 1 ? "questo elemento" : "questi elementi"}</button>
          </span>
        )}
      </div>
      <div className="ins-form">
        <div className="seg" role="radiogroup" aria-label="Grandezza">
          {disponibili.map((kk) => (
            <button key={kk} role="radio" aria-checked={k === kk} className={k === kk ? "on" : ""} onClick={() => { setK(kk); setCol(colPred(kk)); }}>
              {NOMI[kk]} <span className="mono">{fmt(conv(man ? grezzo : kk === "len" ? riep.len : kk === "area" ? riep.area : riep.es.length), kk === "n" ? 0 : 2)}</span> {UM[kk]}
            </button>
          ))}
        </div>
        <label className="ins-desc">
          Descrizione riga
          <input className="campo" value={desc} onChange={(e) => { setDesc(e.target.value); setDescToccata(true); }} onKeyDown={(e) => e.stopPropagation()} />
        </label>
        <label>
          Colonna
          <select className="campo" value={col} onChange={(e) => setCol(e.target.value)}>
            {CAMPI.map(([kk, n]) => <option key={kk} value={kk}>{n}</option>)}
          </select>
        </label>
        {CAMPI.filter(([kk]) => kk !== col).map(([kk, n]) => (
          <label key={kk} className="corto">
            {n}
            <input className={"campo num" + (valido(extra[kk]) ? "" : " invalido")} title={problemaMisura(extra[kk]) ?? undefined} value={extra[kk]} placeholder={kk === "par" ? "1" : ""} onChange={(e) => setExtra({ ...extra, [kk]: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
          </label>
        ))}
        {!man && usate.length > 1 && !ricollega && (
          <label className="spunta">
            <input type="checkbox" checked={perElem} onChange={(e) => setPerElem(e.target.checked)} /> una riga per elemento
          </label>
        )}
        <div className="ins-azioni">
          <button className="btn pieno" disabled={!voce || (!man && !usate.length)} onClick={vai}>
            {ricollega ? `${modificaForma && man ? "Aggiorna" : "Ricollega"} la riga: ${fmt(valore, k === "n" ? 0 : 2)} ${UM[k]}` : voce ? `Inserisci ${fmt(valore, k === "n" ? 0 : 2)} ${UM[k]} nella voce ${voce._n}` : "Scegli prima una voce"}
          </button>
          <button className="btn" onClick={annulla}>Annulla</button>
        </div>
        {avvisoUm && <p className="aiuto err">La voce è in «{voce.um}»: controlla che la grandezza sia quella giusta (puoi aggiungere larg. o H per ottenere m² o m³).</p>}
      </div>
    </div>
  );
}
