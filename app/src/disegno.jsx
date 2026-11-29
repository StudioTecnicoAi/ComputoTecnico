// Pannello disegno: visualizzatore DWG/DXF, strumenti di misura e inserimento nel computo
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Visore } from "./visore.js";
import { fmt, CAMPI } from "./calc.js";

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
const R3 = (v) => Math.round(v * 1000) / 1000;
const UM = { len: "m", area: "m²", n: "cad" };
const NOMI = { len: "Lunghezza", area: "Area", n: "Numero" };
const TIPI = { LINE: "linea", LWPOLYLINE: "polilinea", POLYLINE2D: "polilinea", POLYLINE3D: "polilinea 3D", CIRCLE: "cerchio", ARC: "arco", ELLIPSE: "ellisse", SPLINE: "spline", HATCH: "retino", SOLID: "solido", INSERT: "blocco", TEXT: "testo", MTEXT: "testo", DIMENSION: "quota", "3DFACE": "faccia 3D", LEADER: "direttrice" };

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
  ["len", "Lunghezza", "Clic sui punti (con aggancio a estremi e punti medi; Alt per disattivarlo). Doppio clic o Invio per chiudere, Backspace toglie l'ultimo punto.", <Icona d="M3 15L9 6l4 6 4-8" />],
  ["area", "Area", "Clic sui vertici del poligono. Doppio clic o Invio per chiudere.", <Icona d="M4 15l2-10 9 2 1 8z" />],
  ["n", "Conteggio", "Clic su ogni elemento da contare. Invio per chiudere.", <Icona d="M6 6.5a1.6 1.6 0 110 .1M14 6.5a1.6 1.6 0 110 .1M10 13.5a1.6 1.6 0 110 .1" />],
  ["cal", "Calibra scala", "Clic su due punti di cui conosci la distanza reale, poi inseriscila.", <Icona d="M3 10h14M3 7v6M17 7v6M7 9v2M10 8.5v3M13 9v2" />],
];

export function PannelloDisegno({ c, voce, modelli, caricaModello, apriFile, lavoro, setDisegni, inserisci, ricollega, ricollegaRiga, annullaRicollega, evidReq, toast, aggiornaCollegate, puoAsset }) {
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
  const [finito, setFinito] = useState(null); // {k, pt}
  const [vis, setVis] = useState([]);
  const [layerAperti, setLayerAperti] = useState(false);
  const [coord, setCoord] = useState(null);
  const [cal, setCal] = useState(null); // {pt, valore}
  const [filtroL, setFiltroL] = useState("");
  const [errore, setErrore] = useState(null);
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
        setRegola(null);
        setSel((s) => (h == null ? (add ? s : []) : add ? (s.includes(h) ? s.filter((x) => x !== h) : [...s, h]) : [h]));
      },
      onBox: (hs, add) => { setRegola(null); setSel((s) => (add ? [...new Set([...s, ...hs])] : hs)); },
      onPunto: (p) => onPuntoRef.current(p),
      onFine: () => fineRef.current(),
      onMove: (p) => setCoord(p),
    });
    vRef.current = v;
    return () => v.distruggi();
  }, []);
  useEffect(() => {
    const v = vRef.current;
    v.setModello(m ?? null);
    setVis(m ? m.layers.map((l) => !l.off) : []);
    setSel([]); setAttivo(null); setFinito(null); setRegola(null);
  }, [m]);
  useEffect(() => vRef.current.setVis(vis), [vis]);
  useEffect(() => vRef.current.setSel(new Set(sel)), [sel]);
  useEffect(() => vRef.current.setStrumento(strumento), [strumento]);
  useEffect(() => vRef.current.setAttivo(attivo ? { ...attivo, fermo: false } : finito ? { pt: finito.pt, chiuso: finito.k === "area", conta: finito.k === "n", fermo: true } : cal ? { pt: cal.pt, fermo: cal.pt.length >= 2 } : null), [attivo, finito, cal]);

  // misure collegate della voce attiva sul disegno corrente
  const collegate = useMemo(() => {
    if (!voce || !dSel) return [];
    return (voce.misure ?? []).map((r, j) => ({ r, j })).filter(({ r }) => r.dwg?.d === dSel.id);
  }, [voce, dSel?.id]);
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
    setTimeout(() => v.zoomSu(v.bbDi(hs, d.pt)), 30);
  }, [mostra, m]);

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
    setAttivo((a) => ({ k: strumento, pt: [...(a?.k === strumento ? a.pt : []), p], chiuso: strumento === "area", conta: strumento === "n" }));
  };
  const fineRef = useRef();
  fineRef.current = () => {
    setAttivo((a) => {
      if (!a) return null;
      const minimo = a.k === "area" ? 3 : a.k === "len" ? 2 : 1;
      if (a.pt.length >= minimo) setFinito({ k: a.k, pt: a.pt });
      return null;
    });
  };
  useEffect(() => {
    const kd = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (!cvRef.current?.isConnected) return;
      if (e.key === "Escape") { setAttivo(null); setFinito(null); setCal(null); setSel([]); setMostra(null); }
      if (e.key === "Enter" && attivo) { e.preventDefault(); fineRef.current(); }
      if (e.key === "Backspace" && attivo) { e.preventDefault(); setAttivo((a) => (a && a.pt.length > 1 ? { ...a, pt: a.pt.slice(0, -1) } : null)); }
    };
    window.addEventListener("keydown", kd);
    return () => window.removeEventListener("keydown", kd);
  }, [attivo]);

  const scegliStrumento = (t) => {
    setStrumento(t);
    setAttivo(null);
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

  const cambiaFattore = (nf) => {
    if (!dSel || !(nf > 0)) return;
    setDisegni((ds) => ds.map((d) => (d.id === dSel.id ? { ...d, f: nf } : d)), dSel.id, nf);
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

  const sceltaUnita = SCELTE_UNITA.find(([, v]) => Math.abs(v - f) / v < 1e-9);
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
            </>
          )}
        </div>
        <div className="strumenti" role="toolbar" aria-label="Strumenti">
          {STRUMENTI.map(([k, nome, aiuto, ico]) => (
            <button key={k} className={"str" + (strumento === k ? " on" : "")} aria-pressed={strumento === k} title={nome + " — " + aiuto} onClick={() => scegliStrumento(k)} disabled={!m}>
              {ico}<span>{nome}</span>
            </button>
          ))}
          <button className="str" title="Mostra tutto il disegno" onClick={() => vRef.current.estensione()} disabled={!m}>
            <Icona d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" /><span>Tutto</span>
          </button>
          <button className={"str" + (layerAperti ? " on" : "")} onClick={() => setLayerAperti((x) => !x)} disabled={!m} aria-pressed={layerAperti}>
            <Icona d="M10 3l7 4-7 4-7-4zM3 11l7 4 7-4" /><span>Layer</span>
          </button>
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

      <div className="dwg-area">
        <canvas ref={cvRef} className="dwg-canvas" />
        {!dSel && (
          <div className="dwg-vuoto">
            <p><b>Nessun disegno associato a questo computo.</b></p>
            <p>Apri un file DWG (fino ad AutoCAD 2018 e successivi) o DXF: il disegno viene letto qui nel browser e resta collegato al computo.</p>
            <button className="btn pieno" onClick={() => fileRef.current.click()} disabled={!c || !!lavoro}>Apri DWG / DXF</button>
          </div>
        )}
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
              {attivo.k === "n" ? attivo.pt.length + " cad" : attivo.k === "area" ? fmt(areaPunti(attivo.pt) * f * f, 2) + " m²" : fmt(lunghezzaPunti(attivo.pt) * f, 2) + " m"}
            </span>
            <span className="aiuto">Invio o doppio clic per chiudere · Backspace annulla un punto · Esc esce</span>
            <button className="btn pieno" onClick={() => fineRef.current()}>Chiudi misura</button>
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
            {m.unita === 0 && <span className="avv-unita" title="Il DWG non dichiara le unità: controlla con una quota nota o usa Calibra scala">unità dedotte</span>}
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
              <span>Ricollega la riga «{ricollega.desc || "senza descrizione"}»: seleziona sul disegno gli elementi giusti (o misura a mano), poi conferma qui sotto.</span>
              <button className="btn" onClick={annullaRicollega}>Annulla</button>
            </div>
          )}
          {sorgente && <Inserimento ricollega={ricollega} ricollegaRiga={ricollegaRiga} key={(finito ? "m" + finito.pt.length + finito.k : "s") + sel.join(",").slice(0, 200)} sorgente={sorgente} riep={riep} sel={sel} regola={regola} f={f} m={m} dSel={dSel} voce={voce} inserisci={inserisci} annulla={() => { setFinito(null); setSel([]); setRegola(null); }} selLayer={selLayer} selBlocco={selBlocco} selStessoTipo={selStessoTipo} />}
          {!sorgente && strumento !== "cal" && (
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

function Inserimento({ ricollega, ricollegaRiga, sorgente, riep, sel, regola, f, m, dSel, voce, inserisci, annulla, selLayer, selBlocco, selStessoTipo }) {
  const man = sorgente.tipo === "man";
  const disponibili = man ? [sorgente.k] : [riep.len > 0 && "len", riep.nArea > 0 && "area", "n"].filter(Boolean);
  const pred = man ? sorgente.k : riep.blocchi.length && riep.blocchi.length === new Set(riep.es.map((e) => e.t)).size && riep.es.every((e) => e.blk) ? "n" : riep.nArea === riep.es.length && riep.nArea ? "area" : riep.len > 0 ? "len" : "n";
  const [k, setK] = useState(pred);
  const [perElem, setPerElem] = useState(false);
  const colPred = (kk) => (kk === "n" ? "par" : "lung");
  const [col, setCol] = useState(colPred(pred));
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
      if (t) base[kk] = /^-?\d+([.,]\d+)?$/.test(t) ? Number(t.replace(",", ".")) : t;
    }
    if (col !== "par" && base.par === undefined) base.par = 1;
    const riga = (d, raw, dwg) => ({ desc: d, ...base, [col]: conv(raw), dwg: { d: dSel.id, k, c: col, ...dwg } });
    const regolaOk = !man && !perElem && regola;
    let righe;
    if (ricollega) {
      const r = man ? riga(desc, grezzo, { pt: sorgente.pt.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]) }) : riga(desc, grezzo, { h: usate.map((e) => e.h), ...(regolaOk ? { regola } : {}) });
      ricollegaRiga(r);
      annulla();
      return;
    }
    if (man) righe = [riga(desc, grezzo, { pt: sorgente.pt.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]) })];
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
        {regola && !man && <span className="regola" title="Se carichi una nuova versione del disegno, la selezione viene rifatta con la stessa regola">regola: {regola.tipo === "blocco" ? "blocco " + regola.nome : "layer " + regola.layers.join(", ") + (regola.tipi ? " (stesso tipo)" : "")}</span>}
        {!man && (
          <span className="ins-simili">
            Seleziona simili:
            <button className="link" onClick={selLayer}>tutto il layer</button>
            <button className="link" onClick={selStessoTipo}>stesso layer e tipo</button>
            {riep.blocchi.length === 1 && <button className="link" onClick={selBlocco}>stesso blocco</button>}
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
            <input className="campo num" value={extra[kk]} placeholder={kk === "par" ? "1" : ""} onChange={(e) => setExtra({ ...extra, [kk]: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
          </label>
        ))}
        {!man && usate.length > 1 && !ricollega && (
          <label className="spunta">
            <input type="checkbox" checked={perElem} onChange={(e) => setPerElem(e.target.checked)} /> una riga per elemento
          </label>
        )}
        <div className="ins-azioni">
          <button className="btn pieno" disabled={!voce || (!man && !usate.length)} onClick={vai}>
            {ricollega ? `Ricollega la riga: ${fmt(valore, k === "n" ? 0 : 2)} ${UM[k]}` : voce ? `Inserisci ${fmt(valore, k === "n" ? 0 : 2)} ${UM[k]} nella voce ${voce._n}` : "Scegli prima una voce"}
          </button>
          <button className="btn" onClick={annulla}>Annulla</button>
        </div>
        {avvisoUm && <p className="aiuto err">La voce è in «{voce.um}»: controlla che la grandezza sia quella giusta (puoi aggiungere larg. o H per ottenere m² o m³).</p>}
      </div>
    </div>
  );
}
