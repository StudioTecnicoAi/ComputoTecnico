// Anteprima di stampa ed export: le pagine sono quelle del PDF vero (pdf.js), aggiornate a ogni modifica dell'aspetto.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { aspettoDi, unisciAspetto, CARATTERI_PDF, CARATTERI_EXCEL, MODELLI, modello, num } from "./esporta/modello.js";

// ---------- caricamento del pacchetto di export (2 MB, solo quando serve) ----------
let libP = null;
export function caricaLib() {
  if (window.CTEsporta) return Promise.resolve(window.CTEsporta);
  libP ??= new Promise((ok, ko) => {
    const s = document.createElement("script");
    s.src = "lib/esporta.js";
    s.onload = () => {
      const E = window.CTEsporta;
      if (!E) { libP = null; ko(new Error("pacchetto di export non valido")); return; }
      E.pdfjs.GlobalWorkerOptions.workerSrc = new URL("lib/pdf.worker.min.mjs", location.href).href;
      ok(E);
    };
    s.onerror = () => { libP = null; ko(new Error("non riesco a caricare il generatore di PDF ed Excel")); };
    document.head.appendChild(s);
  });
  return libP;
}

// ---------- preferenze dell'utente: aspetto predefinito e caratteri caricati ----------
const CHIAVE_PRED = "ct-aspetto-predefinito";
export function aspettoPredefinito() {
  try { return JSON.parse(localStorage.getItem(CHIAVE_PRED) || "null"); } catch { return null; }
}
function salvaPredefinito(a) {
  try { localStorage.setItem(CHIAVE_PRED, JSON.stringify(a)); return true; } catch { return false; }
}
function idb() {
  return new Promise((ok, ko) => {
    try {
      const r = indexedDB.open("computotecnico-caratteri", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("font");
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    } catch (e) { ko(e); }
  });
}
async function fontOp(modo, fn) {
  const db = await idb();
  return new Promise((ok, ko) => {
    const t = db.transaction("font", modo);
    const r = fn(t.objectStore("font"));
    t.oncomplete = () => ok(r?.result);
    t.onerror = () => ko(t.error);
  });
}
export const fontUtente = (nome) => fontOp("readonly", (s) => s.get(nome)).catch(() => null);
const elencoFontUtente = () => fontOp("readonly", (s) => s.getAllKeys()).catch(() => []);
const b64 = (buf) => {
  const u = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
};

// logo: ridotto a misura di stampa, PNG se ha trasparenza o è piccolo, altrimenti JPEG
async function preparaLogo(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("immagine non leggibile")); i.src = url; });
    const k = Math.min(1, 900 / img.naturalWidth, 360 / img.naturalHeight);
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = cv.getContext("2d");
    g.drawImage(img, 0, 0, cv.width, cv.height);
    const png = cv.toDataURL("image/png");
    if (png.length < 160000) return png;
    const g2 = document.createElement("canvas"); g2.width = cv.width; g2.height = cv.height;
    const x = g2.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(cv, 0, 0);
    return g2.toDataURL("image/jpeg", 0.86);
  } finally { URL.revokeObjectURL(url); }
}

// ---------- pagine del PDF ----------
function Pagine({ pdf, lib }) {
  const box = useRef(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!pdf || !lib) return;
    let vivo = true, doc = null;
    const el = box.current;
    (async () => {
      doc = await lib.pdfjs.getDocument({ data: new Uint8Array(pdf.dati.slice(0)) }).promise;
      if (!vivo) return;
      setN(doc.numPages);
      const largh = Math.min(el.clientWidth - 24, 900);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const tele = [];
      for (let p = 1; p <= doc.numPages; p++) {
        let cv = el.querySelector(`canvas[data-p="${p}"]`);
        if (!cv) { cv = document.createElement("canvas"); cv.dataset.p = p; cv.className = "pagina"; el.appendChild(cv); }
        tele.push(cv);
      }
      el.querySelectorAll("canvas.pagina").forEach((cv) => { if (+cv.dataset.p > doc.numPages) cv.remove(); });
      // le pagine si disegnano quando entrano in vista
      const disegna = async (cv) => {
        if (cv.dataset.fatto === pdf.id) return;
        cv.dataset.fatto = pdf.id;
        const pg = await doc.getPage(+cv.dataset.p);
        if (!vivo) return;
        const v0 = pg.getViewport({ scale: 1 });
        const vp = pg.getViewport({ scale: (largh / v0.width) * dpr });
        const off = document.createElement("canvas");
        off.width = vp.width; off.height = vp.height;
        await pg.render({ canvasContext: off.getContext("2d"), viewport: vp }).promise;
        if (!vivo) return;
        cv.width = vp.width; cv.height = vp.height;
        cv.style.width = largh + "px"; cv.style.aspectRatio = vp.width + " / " + vp.height;
        cv.getContext("2d").drawImage(off, 0, 0);
      };
      for (const cv of tele) { cv.style.width = largh + "px"; if (!cv.height || cv.height === 150) cv.style.aspectRatio = "210 / 297"; }
      const io = new IntersectionObserver((ee) => ee.forEach((e) => e.isIntersecting && disegna(e.target)), { root: el, rootMargin: "800px 0px" });
      tele.forEach((cv) => io.observe(cv));
      el._io?.disconnect();
      el._io = io;
    })().catch(() => {});
    return () => { vivo = false; doc?.destroy?.(); };
  }, [pdf, lib]);
  return <div className="ant-pagine" ref={box} aria-label={n ? n + " pagine" : "Anteprima"} />;
}

// ---------- vista dei fogli Excel (approssimata: colori, caratteri e righe come nel file) ----------
function FogliExcel({ c, a, fogli }) {
  const M = useMemo(() => modello(c), [c]);
  const righe = M.righe.filter((r) => a.misure || r.tipo !== "misura").slice(0, 160);
  const st = { fontFamily: `"${a.carattere_excel}", Calibri, Arial, sans-serif`, fontSize: Math.round(a.dimensione + 1.5) * 1.2 + "px" };
  const fasce = { sup: { background: a.colore_titoli, color: "#fff", fontWeight: 700 }, cat: { background: a.colore_fasce + "22", color: a.colore_titoli, fontWeight: 700 } };
  return (
    <div className="ant-excel">
      <div className="ant-fogli">{(fogli ?? ["Copertina", "Computo", "Riepilogo"]).map((f) => <span key={f} className={"ant-foglio" + (f === "Computo" ? " on" : "")}>{f}</span>)}</div>
      <div className="ant-griglia" style={st}>
        <table>
          <thead><tr style={{ background: a.colore_righe, color: a.colore_titoli }}>
            <th>N.</th><th>Tariffa</th><th>Designazione dei lavori</th>{a.misure && <><th>par.ug.</th><th>lung.</th><th>larg.</th><th>H/peso</th></>}<th>Quantità</th>{M.est && <><th>Prezzo €</th><th>Importo €</th></>}{M.qe && <th>Impresa</th>}
          </tr></thead>
          <tbody>
            {righe.map((r, k) => {
              const nc = 3 + (a.misure ? 4 : 0) + 1 + (M.est ? 2 : 0) + (M.qe ? 1 : 0);
              if (r.tipo === "sup" || r.tipo === "cat") return <tr key={k} style={fasce[r.tipo]}><td colSpan={nc}>{r.codice}&nbsp;&nbsp; {r.testo}</td></tr>;
              if (r.tipo === "sub") return <tr key={k}><td /><td /><td colSpan={nc - 2} style={{ fontStyle: "italic", fontWeight: 700, color: a.colore_fasce }}>{r.testo}</td></tr>;
              if (r.tipo === "voce") return <tr key={k}><td><b>{r.n}</b></td><td style={{ color: a.colore_fasce }}>{r.tariffa}</td><td className="des">{r.testo.length > 160 ? r.testo.slice(0, 160) + "…" : r.testo}</td>{a.misure && <><td /><td /><td /><td /></>}<td />{M.est && <><td /><td /></>}{M.qe && <td>{r.impresa}</td>}</tr>;
              if (r.tipo === "misura") return <tr key={k} className="mis"><td /><td /><td style={{ paddingLeft: 18 }}>{r.testo}</td><td>{r.testoDims.par}</td><td>{r.testoDims.lung}</td><td>{r.testoDims.larg}</td><td>{r.testoDims.h}</td><td>{num(r.qta)}</td>{M.est && <><td /><td /></>}{M.qe && <td />}</tr>;
              if (r.tipo === "sommano") return <tr key={k}><td /><td /><td style={{ textAlign: "right", fontWeight: 700 }}>SOMMANO {r.um}</td>{a.misure && <><td /><td /><td /><td /></>}<td className="n"><b>{num(r.qta)}</b></td>{M.est && <><td className="n">{r.np ? "n.p." : num(r.prezzo)}</td><td className="n"><b>{num(r.importo)}</b></td></>}{M.qe && <td />}</tr>;
              if ((r.tipo === "totcat" || r.tipo === "totsup") && M.est) return <tr key={k} style={{ color: a.colore_titoli, fontWeight: 700, borderTop: "1px solid " + a.colore_fasce }}><td colSpan={nc - 1 - (M.qe ? 1 : 0)} style={{ textAlign: "right" }}>{r.testo}</td><td className="n">{num(r.importo)}</td>{M.qe && <td />}</tr>;
              return null;
            })}
          </tbody>
        </table>
        {M.righe.length > righe.length && <p className="ant-nota">… l'anteprima mostra le prime righe: il file contiene tutto il computo.</p>}
      </div>
      <p className="ant-nota">Nell'Excel quantità, importi e totali sono formule: se cambi un prezzo o una misura, i totali si aggiornano. Quando riapri il file in ComputoTecnico, prezzi, misure e testi cambiati vengono riportati nel computo.</p>
    </div>
  );
}

// ---------- pannello ----------
export function Anteprima({ c, applica, chiudi, formatoIniziale = "pdf", scarica, toast }) {
  const [formato, setFormato] = useState(formatoIniziale);
  const [lib, setLib] = useState(null);
  const [errore, setErrore] = useState(null);
  const [pdf, setPdf] = useState(null);
  const [genero, setGenero] = useState(false);
  const [fogli, setFogli] = useState(null);
  const [fontU, setFontU] = useState([]);
  const [lato, setLato] = useState(() => window.innerWidth > 820);
  const pred = useMemo(() => aspettoPredefinito(), []);
  const a = useMemo(() => aspettoDi(c, pred), [c, pred]);
  const errori = useMemo(() => modello(c).errori, [c]);
  const cambia = (patch) => applica((x) => {
    const nuovo = unisciAspetto(aspettoDi(x, pred), patch);
    const chiavi = new Set([...Object.keys(x.aspetto ?? {}), ...Object.keys(patch), ...(patch.modello ? ["colore_titoli", "colore_fasce", "colore_righe"] : [])]);
    return { ...x, aspetto: Object.fromEntries([...chiavi].map((k) => [k, nuovo[k]])) };
  }, "aspetto" + Object.keys(patch).join());

  useEffect(() => { caricaLib().then(setLib, (e) => setErrore(e.message)); elencoFontUtente().then(setFontU); }, []);
  const gen = useRef(0);
  useEffect(() => {
    if (!lib) return;
    const id = ++gen.current;
    setGenero(true);
    const t = setTimeout(async () => {
      try {
        const r = await lib.generaPdf(c, a, { base: "", fontUtente, avviso: toast });
        if (id === gen.current) { setPdf({ id: String(id), dati: r.pdf, nome: r.nome, pagine: r.pagine }); setErrore(null); }
      } catch (e) { if (id === gen.current) setErrore("Anteprima non riuscita: " + (e?.message || e)); }
      finally { if (id === gen.current) setGenero(false); }
    }, pdf ? 450 : 0);
    return () => clearTimeout(t);
  }, [lib, c, a]);
  useEffect(() => {
    if (!lib || formato !== "excel" || fogli) return;
    lib.generaExcel(c, a).then((r) => setFogli(r.fogli)).catch(() => {});
  }, [lib, formato]);

  const scaricaPdf = async () => { if (pdf) await scarica(pdf.nome + ".pdf", new Blob([pdf.dati], { type: "application/pdf" })); };
  const scaricaExcel = async () => {
    if (!lib) return;
    try {
      const r = await lib.generaExcel(c, a);
      setFogli(r.fogli);
      await scarica(r.nome + ".xlsx", new Blob([r.xlsx], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    } catch (e) { toast("Excel non riuscito: " + (e?.message || e)); }
  };
  const caricaLogo = async (f) => {
    if (!f) return;
    try { cambia({ logo: await preparaLogo(f) }); } catch (e) { toast("Logo non caricato: " + e.message); }
  };
  const caricaFontPronto = async (f) => {
    if (!f) return;
    if (!/\.ttf$/i.test(f.name)) { toast("Serve un file .ttf (TrueType): i file .otf non sono supportati nel PDF"); return; }
    const nome = f.name.replace(/\.ttf$/i, "").replace(/[-_ ]?(regular|book|normal)$/i, "").slice(0, 40);
    const dati = b64(await f.arrayBuffer());
    try { await fontOp("readwrite", (s) => s.put({ normal: dati }, nome)); } catch { toast("Non riesco a salvare il carattere in questo browser"); return; }
    setFontU(await elencoFontUtente());
    cambia({ carattere: "utente:" + nome });
    toast("Carattere «" + nome + "» aggiunto: lo trovi anche nei prossimi computi");
  };

  const opzFont = (
    <>
      {CARATTERI_PDF.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
      {fontU.map((n) => <option key={n} value={"utente:" + n}>{n} (tuo)</option>)}
    </>
  );
  const sez = [["copertina", "Copertina"], ["misure", "Righe di misura"], ["riepilogo", "Riepilogo"], ["quadro_imprese", "Quadro per impresa"], ["sal", "SAL (l'ultimo)"]];
  return (
    <div className="anteprima" role="dialog" aria-label="Anteprima di stampa">
      <div className="ant-testa">
        <b className="ant-tit">Anteprima di stampa</b>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={formato === "pdf"} onClick={() => setFormato("pdf")}>PDF</button>
          <button role="tab" aria-selected={formato === "excel"} onClick={() => setFormato("excel")}>Excel</button>
        </div>
        <span className="ant-stato">{errore ? "" : !lib ? "Preparo il generatore…" : genero ? "Aggiorno…" : formato === "pdf" && pdf ? pdf.pagine + " pagine" : ""}</span>
        <span className="spazio" />
        <button className="btn ant-lato" onClick={() => setLato((x) => !x)} aria-pressed={!lato} title={lato ? "Nascondi il pannello dell'aspetto e mostra le pagine a tutta larghezza" : "Mostra di nuovo il pannello dell'aspetto"}>{lato ? "Schermo intero" : "Esci da schermo intero"}</button>
        {formato === "pdf" ? <button className="btn pieno" onClick={scaricaPdf} disabled={!pdf || genero}>Scarica PDF</button> : <button className="btn pieno" onClick={scaricaExcel} disabled={!lib}>Scarica Excel</button>}
        <button className="btn" onClick={chiudi}>Chiudi</button>
      </div>
      <div className={"ant-corpo" + (lato ? " con-lato" : "")}>
        {lato && (
          <aside className="ant-aspetto" aria-label="Aspetto del documento">
            <p className="ant-sez">Aspetto del documento</p>
            <p className="aiuto">Vale per PDF ed Excel e resta salvato nel computo. Puoi anche chiederlo all'assistente, per esempio «usa il blu e il carattere Barlow».</p>
            <div className="ant-modelli">
              {Object.entries(MODELLI).map(([k, m]) => (
                <button key={k} className={"ant-modello" + (a.modello === k ? " on" : "")} onClick={() => cambia({ modello: k })} title={m.nome}>
                  <span style={{ background: m.colore_titoli }} /><span style={{ background: m.colore_fasce }} /><span style={{ background: m.colore_righe }} />
                  <em>{m.nome}</em>
                </button>
              ))}
            </div>
            <div className="ant-colori">
              <label><input type="color" value={a.colore_titoli} onChange={(e) => cambia({ colore_titoli: e.target.value })} /> Titoli</label>
              <label><input type="color" value={a.colore_fasce} onChange={(e) => cambia({ colore_fasce: e.target.value })} /> Fasce</label>
              <label><input type="color" value={a.colore_righe} onChange={(e) => cambia({ colore_righe: e.target.value })} /> Righe</label>
            </div>
            <label className="spunta"><input type="checkbox" checked={a.righe_alternate} onChange={(e) => cambia({ righe_alternate: e.target.checked })} /> Voci a righe alternate</label>

            <p className="ant-sez">Caratteri</p>
            <label className="ant-campo">Testo PDF<select className="campo" value={a.carattere} onChange={(e) => cambia({ carattere: e.target.value })}>{opzFont}</select></label>
            <label className="ant-campo">Titoli PDF<select className="campo" value={a.carattere_titoli} onChange={(e) => cambia({ carattere_titoli: e.target.value })}>{opzFont}</select></label>
            <label className="ant-campo">Excel<select className="campo" value={a.carattere_excel} onChange={(e) => cambia({ carattere_excel: e.target.value })}>{CARATTERI_EXCEL.map((f) => <option key={f}>{f}</option>)}</select></label>
            <label className="ant-campo">Corpo<select className="campo" value={a.dimensione} onChange={(e) => cambia({ dimensione: Number(e.target.value) })}>{[7, 7.5, 8, 8.5, 9, 9.5, 10, 11].map((x) => <option key={x} value={x}>{String(x).replace(".", ",")} pt</option>)}</select></label>
            <label className="btn ant-file">Carica un tuo carattere (.ttf)<input type="file" accept=".ttf,font/ttf" onChange={(e) => { caricaFontPronto(e.target.files?.[0]); e.target.value = ""; }} /></label>

            <p className="ant-sez">Pagina</p>
            <label className="ant-campo">Orientamento<select className="campo" value={a.orientamento} onChange={(e) => cambia({ orientamento: e.target.value })}><option value="verticale">A4 verticale</option><option value="orizzontale">A4 orizzontale</option></select></label>
            <label className="ant-campo">Margini<select className="campo" value={a.margine} onChange={(e) => cambia({ margine: Number(e.target.value) })}>{[10, 12, 15, 18, 20, 25].map((x) => <option key={x} value={x}>{x} mm</option>)}</select></label>
            <div className="ant-logo">
              {a.logo ? <img src={a.logo} alt="Logo" /> : <span className="aiuto">Nessun logo</span>}
              <label className="btn ant-file">{a.logo ? "Cambia logo" : "Carica logo"}<input type="file" accept="image/png,image/jpeg" onChange={(e) => { caricaLogo(e.target.files?.[0]); e.target.value = ""; }} /></label>
              {a.logo && <button className="btn" onClick={() => cambia({ logo: null })}>Togli</button>}
            </div>
            {a.logo && <label className="spunta"><input type="checkbox" checked={a.logo_in_pagine} onChange={(e) => cambia({ logo_in_pagine: e.target.checked })} /> Logo piccolo su ogni pagina</label>}
            <label className="ant-campo col">Intestazione delle pagine<textarea className="campo" rows={2} value={a.intestazione} placeholder={"Studio Tecnico …\nVia …, Comune"} onChange={(e) => cambia({ intestazione: e.target.value })} /></label>
            <label className="ant-campo col">Piè di pagina<input className="campo" value={a.piede} placeholder="es. Elaborato E.01 – Computo metrico" onChange={(e) => cambia({ piede: e.target.value })} /></label>

            <p className="ant-sez">Cosa stampare</p>
            {sez.map(([k, t]) => <label key={k} className="spunta"><input type="checkbox" checked={!!a[k]} onChange={(e) => cambia({ [k]: e.target.checked })} /> {t}</label>)}

            <div className="ant-pred">
              <button className="btn" onClick={() => { toast(salvaPredefinito(a) ? "Salvato: i computi senza un aspetto proprio useranno questo" : "Non riesco a salvare in questo browser"); }}>Usa come predefinito</button>
              <button className="btn" onClick={() => applica((x) => { const y = { ...x }; delete y.aspetto; return y; }, "aspetto-reset")}>Ripristina</button>
            </div>
          </aside>
        )}
        <div className="ant-vista">
          {errori.length > 0 && (
            <p className="ant-errore" role="alert">
              {errori.length === 1 ? "Una riga di misura non si legge e non entra nel totale: " : errori.length + " righe di misura non si leggono e non entrano nel totale: "}
              {errori.slice(0, 3).map((e) => "voce " + e.n + ", riga " + e.riga + " (" + e.testo + ")").join("; ")}{errori.length > 3 ? "…" : "."} Correggile prima di consegnare il computo.
            </p>
          )}
          {errore && <p className="ant-errore">{errore}</p>}
          {formato === "pdf" ? <Pagine pdf={pdf} lib={lib} /> : <FogliExcel c={c} a={a} fogli={fogli} />}
        </div>
      </div>
    </div>
  );
}
