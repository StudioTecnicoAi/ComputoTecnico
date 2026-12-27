// COPIA di studiotecnico-comune/guida/TastoGuida.jsx (ComputoTecnico non include il sottomodulo comune/, privato): le modifiche si fanno lì e si ricopiano qui.
// Tasto «Guida» con il suo riquadro, uguale in tutte le app React StudioTecnico (desktop e online). Stile proprio
// (classi st-gui-*, colori StudioTecnico), così si mette in qualunque testata. Nessuna chiamata in rete: il testo
// della guida arriva dall'app (un file per app, formato in guida.js); il link al sito si apre nel browser.
// React arriva dall'app che lo include (esbuild lo risolve dai suoi node_modules).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { tipoBlocco, pezziTesto, cercaNellaGuida, capitoloPerPasso } from "./guida.js";

const CSS = `
.st-gui-tasto{font:inherit;font-size:13px;cursor:pointer;border:1px solid currentColor;border-radius:6px;background:transparent;color:inherit;padding:5px 10px;opacity:.9}
.st-gui-tasto:hover{opacity:1;border-color:#F28C28;color:#F28C28}
.st-gui-velo{position:fixed;inset:0;background:rgba(20,33,61,.55);display:flex;align-items:center;justify-content:center;z-index:2147483000;padding:16px}
.st-gui-box{outline:none;background:#fff;color:#14213D;width:min(1040px,100%);height:min(780px,100%);border-radius:10px;box-shadow:0 20px 50px rgba(0,0,0,.3);display:grid;grid-template-columns:260px 1fr;grid-template-rows:auto 1fr;overflow:hidden;font-family:"IBM Plex Sans",system-ui,sans-serif;font-size:14px;line-height:1.5;text-align:left}
.st-gui-testa{grid-column:1/3;display:flex;align-items:center;gap:12px;padding:12px 16px;background:#14213D;color:#fff}
.st-gui-testa h2{font-family:"Barlow Semi Condensed","IBM Plex Sans",sans-serif;font-weight:600;font-size:22px;margin:0;flex:1;color:#fff}
.st-gui-testa h2 small{font-family:"IBM Plex Sans",sans-serif;font-size:12px;font-weight:400;opacity:.75;margin-left:8px}
.st-gui-testa button{font:inherit;font-size:13px;cursor:pointer;border:1px solid rgba(255,255,255,.5);border-radius:6px;background:transparent;color:#fff;padding:5px 12px}
.st-gui-testa button:hover{border-color:#F28C28;color:#F28C28}
.st-gui-indice{border-right:1px solid #e3e7ee;background:#f6f8fb;overflow:auto;padding:12px 10px}
.st-gui-indice input{box-sizing:border-box;width:100%;font:inherit;font-size:13px;border:1px solid #cbd2dc;border-radius:6px;padding:6px 9px;margin-bottom:10px;color:#14213D;background:#fff}
.st-gui-indice input:focus{outline:2px solid #F28C28;outline-offset:1px}
.st-gui-indice ol{list-style:none;margin:0;padding:0}
.st-gui-indice li button{display:block;width:100%;text-align:left;font:inherit;font-size:13.5px;cursor:pointer;border:0;border-radius:6px;background:transparent;color:#14213D;padding:6px 8px}
.st-gui-indice li button:hover{background:#e9edf3}
.st-gui-indice li button[aria-current=true]{background:#14213D;color:#fff}
.st-gui-indice li small{display:block;font-size:12px;color:#6b7280;margin-top:2px}
.st-gui-indice li button[aria-current=true] small{color:#d5dbe6}
.st-gui-nessuno{font-size:13px;color:#6b7280;padding:4px 8px}
.st-gui-corpo{overflow:auto;padding:22px 28px 28px}
.st-gui-corpo h3{font-family:"Barlow Semi Condensed","IBM Plex Sans",sans-serif;font-weight:600;font-size:26px;margin:0 0 6px;color:#14213D}
.st-gui-corpo .st-gui-riass{color:#4a5568;margin:0 0 14px}
.st-gui-corpo h4{font-family:"Barlow Semi Condensed","IBM Plex Sans",sans-serif;font-weight:600;font-size:18px;margin:18px 0 6px;color:#14213D}
.st-gui-corpo p{margin:0 0 10px}
.st-gui-corpo ul,.st-gui-corpo ol{margin:0 0 12px;padding-left:22px}
.st-gui-corpo li{margin:3px 0}
.st-gui-corpo ol li::marker{color:#F28C28;font-weight:600}
.st-gui-nota{border-left:4px solid #F28C28;background:#fff6ec;padding:9px 12px;margin:0 0 12px;border-radius:0 6px 6px 0}
.st-gui-corpo table{border-collapse:collapse;margin:0 0 12px;font-size:13.5px}
.st-gui-corpo td{border-bottom:1px solid #e3e7ee;padding:5px 12px 5px 0;vertical-align:top}
.st-gui-corpo kbd{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:12px;border:1px solid #cbd2dc;border-bottom-width:2px;border-radius:4px;padding:1px 6px;background:#f6f8fb;white-space:nowrap}
.st-gui-codice{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:12.5px;line-height:1.5;background:#f6f8fb;border:1px solid #e3e7ee;border-radius:6px;padding:9px 12px;margin:0 0 12px;overflow:auto;white-space:pre}
.st-gui-piede{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:22px;padding-top:12px;border-top:1px solid #e3e7ee;font-size:12.5px;color:#6b7280}
.st-gui-piede a{color:#14213D}
.st-gui-piede button{font:inherit;font-size:13px;cursor:pointer;border:1px solid #cbd2dc;border-radius:6px;background:#fff;color:#14213D;padding:5px 12px}
@media (max-width:720px){.st-gui-box{grid-template-columns:1fr;grid-template-rows:auto auto 1fr}.st-gui-testa{grid-column:1}.st-gui-indice{max-height:30vh;border-right:0;border-bottom:1px solid #e3e7ee}}
`;
function stile() {
  if (typeof document === "undefined" || document.getElementById("st-gui-css")) return;
  const s = document.createElement("style");
  s.id = "st-gui-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

function Testo({ t }) {
  return pezziTesto(t).map((p, i) => (p.grassetto ? <b key={i}>{p.testo}</b> : <React.Fragment key={i}>{p.testo}</React.Fragment>));
}

/** Un blocco della guida (lo usa anche chi vuole mostrare un capitolo fuori dal riquadro). */
export function BloccoGuida({ b }) {
  switch (tipoBlocco(b)) {
    case "p": return <p><Testo t={b} /></p>;
    case "h": return <h4><Testo t={b.h} /></h4>;
    case "elenco": return <ul>{b.elenco.map((x, i) => <li key={i}><Testo t={x} /></li>)}</ul>;
    case "passi": return <ol>{b.passi.map((x, i) => <li key={i}><Testo t={x} /></li>)}</ol>;
    case "nota": return <div className="st-gui-nota"><Testo t={b.nota} /></div>;
    case "tasti": return <table><tbody>{b.tasti.map(([k, v], i) => <tr key={i}><td>{k.split(" / ").map((x, j) => <React.Fragment key={j}>{j ? " / " : ""}<kbd>{x}</kbd></React.Fragment>)}</td><td><Testo t={v} /></td></tr>)}</tbody></table>;
    case "codice": return <pre className="st-gui-codice">{b.codice}</pre>;
    default: return null; // le immagini le mostra solo il sito
  }
}

const dataIt = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso ?? "") ? iso.split("-").reverse().join("/") : "");

/**
 * Riquadro della guida da solo. guida: oggetto nel formato di guida.js; capitolo: id da aprire (o passo dell'app);
 * novita: true se l'app ha il riquadro delle novità (../novita/Novita.jsx), che si riapre da qui.
 */
export function RiquadroGuida({ guida, capitolo, passo, novita, chiudi }) {
  const [attivo, setAttivo] = useState(() => (guida.capitoli.some((c) => c.id === capitolo) ? capitolo : capitoloPerPasso(guida, passo)));
  const [cerca, setCerca] = useState("");
  const corpo = useRef(null);
  const campo = useRef(null);
  useEffect(() => { stile(); campo.current?.focus(); }, []);
  // i tasti restano nella guida: Canc, Ctrl+Z e gli altri comandi dell'app non devono toccare il lavoro dietro
  const tasto = (e) => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); chiudi?.(); } };
  useEffect(() => { corpo.current?.scrollTo?.(0, 0); }, [attivo]);
  const trovati = useMemo(() => (cerca.trim() ? cercaNellaGuida(guida, cerca) : null), [guida, cerca]);
  const voci = trovati ?? guida.capitoli.map((c) => ({ id: c.id, titolo: c.titolo }));
  const c = guida.capitoli.find((x) => x.id === attivo) ?? guida.capitoli[0];
  const i = guida.capitoli.indexOf(c);
  const dopo = guida.capitoli[i + 1];

  return (
    <div className="st-gui-velo" onKeyDown={tasto} onMouseDown={(e) => { if (e.target === e.currentTarget) chiudi?.(); }}>
      <div className="st-gui-box" tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="st-gui-titolo">
        <div className="st-gui-testa">
          <h2 id="st-gui-titolo">Guida di {guida.app}{guida.versione && <small>versione {guida.versione}</small>}</h2>
          {novita && <button type="button" onClick={() => { chiudi?.(); window.dispatchEvent(new Event("st-apri-novita")); }}>Novità</button>}
          <button type="button" onClick={() => chiudi?.()}>Chiudi</button>
        </div>
        <nav className="st-gui-indice" aria-label="Capitoli della guida">
          <input ref={campo} type="search" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca nella guida…" aria-label="Cerca nella guida" />
          {trovati && !trovati.length && <p className="st-gui-nessuno">Nessun capitolo con queste parole.</p>}
          <ol>
            {voci.map((v) => (
              <li key={v.id}>
                <button type="button" aria-current={v.id === c.id} onClick={() => setAttivo(v.id)}>
                  {v.titolo}{v.estratto && <small>{v.estratto}</small>}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <article className="st-gui-corpo" ref={corpo}>
          <h3>{c.titolo}</h3>
          {c.riassunto && <p className="st-gui-riass"><Testo t={c.riassunto} /></p>}
          {c.blocchi.map((b, k) => <BloccoGuida key={k} b={b} />)}
          <div className="st-gui-piede">
            <span>
              {guida.sito && <>La stessa guida, con le schermate, è su <a href={guida.sito} target="_blank" rel="noreferrer">{guida.sito.replace(/^https?:\/\//, "")}</a>. </>}
              {dataIt(guida.aggiornata) && <>Aggiornata al {dataIt(guida.aggiornata)}.</>}
            </span>
            {dopo && <button type="button" onClick={() => setAttivo(dopo.id)}>Avanti: {dopo.titolo} →</button>}
          </div>
        </article>
      </div>
    </div>
  );
}

/**
 * Tasto «Guida» per la testata. guida: oggetto nel formato di guida.js; passo: dove si trova l'utente nell'app
 * (si apre il capitolo con quel «passo»); className per usare lo stile dei pulsanti dell'app.
 */
export default function TastoGuida({ className, etichetta = "Guida", ...props }) {
  const [aperto, setAperto] = useState(false);
  useEffect(stile, []);
  useEffect(() => {
    // F1 apre la guida, come nei programmi desktop
    const f1 = (e) => { if (e.key === "F1") { e.preventDefault(); setAperto(true); } };
    // anche da fuori: menu Aiuto del programma desktop, link nell'app → window.dispatchEvent(new Event("st-apri-guida"));
    // con CustomEvent e detail.capitolo si apre quel capitolo
    const apri = (e) => setAperto(e.detail?.capitolo || true);
    window.addEventListener("keydown", f1);
    window.addEventListener("st-apri-guida", apri);
    return () => { window.removeEventListener("keydown", f1); window.removeEventListener("st-apri-guida", apri); };
  }, []);
  return (
    <>
      <button type="button" className={className || "st-gui-tasto"} title="Guida del programma (F1)" onClick={() => setAperto(true)}>{etichetta}</button>
      {aperto && <RiquadroGuida {...props} {...(typeof aperto === "string" ? { capitolo: aperto } : {})} chiudi={() => setAperto(false)} />}
    </>
  );
}
