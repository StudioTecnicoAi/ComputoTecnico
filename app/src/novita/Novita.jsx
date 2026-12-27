// COPIA di studiotecnico-comune/novita/Novita.jsx (ComputoTecnico non include il sottomodulo comune/, privato): le modifiche si fanno lì e si ricopiano qui.
// Riquadro «Novità»: compare una volta sola dopo un aggiornamento, uguale in tutte le app StudioTecnico (desktop e online).
// Si riapre dalla guida (tasto «Novità» in alto) o con window.dispatchEvent(new Event("st-apri-novita")).
// Stile proprio (classi st-nov-*). Nessuna chiamata in rete: il testo arriva dall'app (formato in novita.js).
import React, { useEffect, useRef, useState } from "react";
import { novitaPer, novitaDaMostrare, leggiVista, segnaVista } from "./novita.js";

const CSS = `
.st-nov-velo{position:fixed;inset:0;background:rgba(20,33,61,.55);display:flex;align-items:center;justify-content:center;z-index:2147482000;padding:16px}
.st-nov-box{box-sizing:border-box;background:#fff;color:#14213D;width:min(600px,100%);max-height:100%;border-radius:10px;box-shadow:0 20px 50px rgba(0,0,0,.3);display:flex;flex-direction:column;overflow:hidden;font-family:"IBM Plex Sans",system-ui,sans-serif;font-size:15px;line-height:1.5;text-align:left}
.st-nov-testa{padding:16px 24px;background:#14213D;color:#fff}
.st-nov-testa h2{font-family:"Barlow Semi Condensed","IBM Plex Sans",sans-serif;font-weight:600;font-size:24px;line-height:1.2;margin:0;color:#fff}
.st-nov-corpo{overflow:auto;padding:4px 24px 8px;outline:none}
.st-nov-versione{font-size:13px;color:#5b6475;margin:16px 0 0;font-weight:400}
.st-nov-corpo ul{list-style:none;margin:0;padding:0}
.st-nov-corpo li{padding:12px 0;border-bottom:1px solid #e3e7ee}
.st-nov-corpo section:last-child li:last-child{border-bottom:0}
.st-nov-corpo h3{font-family:"Barlow Semi Condensed","IBM Plex Sans",sans-serif;font-weight:600;font-size:18px;line-height:1.3;margin:0 0 2px;color:#14213D}
.st-nov-corpo li p{margin:0;color:#33405a}
.st-nov-guida{font:inherit;font-size:14px;cursor:pointer;border:0;background:none;color:#14213D;text-decoration:underline;text-decoration-color:#F28C28;text-underline-offset:3px;padding:6px 0;min-height:32px}
.st-nov-piede{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 24px;border-top:1px solid #e3e7ee}
.st-nov-piede span{font-size:13px;color:#5b6475}
.st-nov-piede button{font:inherit;font-weight:600;cursor:pointer;border:0;border-radius:6px;background:#F28C28;color:#14213D;padding:0 22px;min-height:44px}
.st-nov-box button:focus-visible{outline:2px solid #14213D;outline-offset:2px}
@media (max-width:480px){.st-nov-testa{padding:14px 16px}.st-nov-corpo{padding:0 16px 8px}.st-nov-piede{padding:12px 16px}.st-nov-piede button{width:100%}}
`;
function stile() {
  if (document.getElementById("st-nov-css")) return;
  const s = document.createElement("style");
  s.id = "st-nov-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

const dataIt = (iso) => iso.split("-").reverse().join("/");

/**
 * app: nome del programma; versione: quella in uso; novita: elenco nel formato di novita.js;
 * piattaforma: "desktop" o "online"; pronto: true quando i dati sono caricati e non c'è altro sullo schermo
 * (introduzione, scelte del primo avvio): solo allora il riquadro può comparire da sé.
 */
export default function Novita({ app, versione, novita, piattaforma = "desktop", pronto = true }) {
  const [mostra, setMostra] = useState(null); // versioni nel riquadro, o null
  const corpo = useRef(null);
  const deciso = useRef(false);
  const mie = novitaPer(novita, piattaforma);
  useEffect(stile, []);
  useEffect(() => {
    if (!pronto || deciso.current) return;
    // un attimo di attesa: se sta partendo l'introduzione del primo avvio, l'app segna la versione come vista
    const t = setTimeout(() => {
      deciso.current = true;
      const vista = leggiVista(app);
      if (vista === null || vista === versione) return;
      const l = novitaDaMostrare(mie, vista, versione);
      if (l.length) setMostra(l); else segnaVista(app, versione);
    }, 600);
    return () => clearTimeout(t);
  }, [pronto]);
  useEffect(() => {
    const apri = () => setMostra(mie);
    window.addEventListener("st-apri-novita", apri);
    return () => window.removeEventListener("st-apri-novita", apri);
  }, [piattaforma]);
  useEffect(() => { if (mostra) corpo.current?.focus(); }, [mostra]);
  if (!mostra) return null;

  const chiudi = () => { segnaVista(app, versione); setMostra(null); };
  const guida = (capitolo) => { chiudi(); window.dispatchEvent(new CustomEvent("st-apri-guida", { detail: { capitolo } })); };
  // i tasti restano nel riquadro: i comandi dell'app non devono toccare il lavoro dietro
  const tasto = (e) => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); chiudi(); return; }
    if (e.key !== "Tab") return;
    const b = [...e.currentTarget.querySelectorAll("button")], primo = b[0], ultimo = b[b.length - 1];
    if (e.shiftKey ? document.activeElement === primo || document.activeElement === corpo.current : document.activeElement === ultimo) { e.preventDefault(); (e.shiftKey ? ultimo : primo).focus(); }
  };
  return (
    <div className="st-nov-velo" onKeyDown={tasto} onMouseDown={(e) => { if (e.target === e.currentTarget) chiudi(); }}>
      <div className="st-nov-box" role="dialog" aria-modal="true" aria-labelledby="st-nov-titolo">
        <div className="st-nov-testa"><h2 id="st-nov-titolo">Novità di {app}</h2></div>
        <div className="st-nov-corpo" ref={corpo} tabIndex={-1}>
          {mostra.map((r) => (
            <section key={r.versione} aria-label={"Versione " + r.versione}>
              <p className="st-nov-versione">Versione {r.versione} del {dataIt(r.data)}</p>
              <ul>
                {r.voci.map((v) => (
                  <li key={v.titolo}>
                    <h3>{v.titolo}</h3>
                    <p>{v.testo}</p>
                    {v.capitolo && <button type="button" className="st-nov-guida" onClick={() => guida(v.capitolo)}>Leggi nella guida</button>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="st-nov-piede"><span>Le ritrovi in «Guida», tasto «Novità».</span><button type="button" onClick={chiudi}>Ho letto</button></div>
      </div>
    </div>
  );
}
