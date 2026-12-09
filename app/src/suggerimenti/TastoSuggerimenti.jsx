// COPIA di studiotecnico-comune/suggerimenti/TastoSuggerimenti.jsx (ComputoTecnico non include il sottomodulo comune/, privato): le modifiche si fanno lì e si ricopiano qui.
// Tasto «Suggerimenti» con il suo riquadro, uguale in tutte le app React (PraticheSUAP, ComputoTecnico, TecnicoCSE,
// PraticheDOCFA; desktop e online). Stile proprio (classi st-sug-*, colori StudioTecnico), così si mette in qualunque
// testata. Invia solo quando l'utente preme «Invia»: è l'unica chiamata in rete, e porta solo testo, app e versione.
// React arriva dall'app che lo include (esbuild lo risolve dai suoi node_modules).
import React, { useEffect, useRef, useState } from "react";
import { TIPI_SUGGERIMENTO, TESTO_MAX, controllaTesto, inviaSuggerimento } from "./suggerimenti.js";

const CSS = `
.st-sug-tasto{font:inherit;font-size:13px;cursor:pointer;border:1px solid currentColor;border-radius:6px;background:transparent;color:inherit;padding:5px 10px;opacity:.9}
.st-sug-tasto:hover{opacity:1;border-color:#F28C28;color:#F28C28}
.st-sug-velo{position:fixed;inset:0;background:rgba(20,33,61,.55);display:flex;align-items:center;justify-content:center;z-index:2147483000;padding:16px}
.st-sug-box{background:#fff;color:#14213D;width:min(520px,100%);border-radius:10px;box-shadow:0 20px 50px rgba(0,0,0,.3);padding:22px;font-family:"IBM Plex Sans",system-ui,sans-serif;font-size:14px;line-height:1.45;text-align:left}
.st-sug-box h2{font-family:"Barlow Semi Condensed","IBM Plex Sans",sans-serif;font-weight:600;font-size:24px;margin:0 0 4px;color:#14213D}
.st-sug-box p{margin:0 0 12px;color:#4a5568}
.st-sug-tipi{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}
.st-sug-tipi button{font:inherit;font-size:13px;cursor:pointer;border:1px solid #cbd2dc;border-radius:999px;background:#fff;color:#14213D;padding:4px 11px}
.st-sug-tipi button[aria-pressed=true]{background:#14213D;border-color:#14213D;color:#fff}
.st-sug-box textarea{box-sizing:border-box;width:100%;min-height:140px;resize:vertical;font:inherit;border:1px solid #cbd2dc;border-radius:6px;padding:9px 10px;color:#14213D;background:#fff}
.st-sug-box textarea:focus{outline:2px solid #F28C28;outline-offset:1px}
.st-sug-nota{font-size:12px;color:#6b7280;margin-top:6px}
.st-sug-err{color:#b42318;margin-top:8px}
.st-sug-azioni{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
.st-sug-azioni button{font:inherit;cursor:pointer;border-radius:6px;padding:7px 14px;border:1px solid #cbd2dc;background:#fff;color:#14213D}
.st-sug-azioni .st-sug-invia{background:#F28C28;border-color:#F28C28;color:#fff;font-weight:600}
.st-sug-azioni button:disabled{opacity:.6;cursor:default}
`;
function stile() {
  if (typeof document === "undefined" || document.getElementById("st-sug-css")) return;
  const s = document.createElement("style");
  s.id = "st-sug-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

/** Riquadro da solo (per chi vuole aprirlo da un proprio pulsante o menu). */
export function RiquadroSuggerimenti({ app, versione, piattaforma = "desktop", email, token, chiudi, invia }) {
  const [tipo, setTipo] = useState("funzione");
  const [testo, setTesto] = useState("");
  const [stato, setStato] = useState(""); // "", "invio", "fatto"
  const [errore, setErrore] = useState("");
  const area = useRef(null);
  useEffect(() => { stile(); area.current?.focus(); }, []);
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") chiudi?.(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [chiudi]);

  const manda = async () => {
    const e = controllaTesto(testo);
    if (e) { setErrore(e); return; }
    setErrore(""); setStato("invio");
    const dati = { app, versione, piattaforma, tipo, testo, email, sistema: typeof navigator !== "undefined" ? navigator.userAgent : "" };
    const r = invia ? await invia(dati) : await inviaSuggerimento(dati, { fetch: (...a) => fetch(...a), token });
    if (r?.ok) { setStato("fatto"); setTesto(""); } else { setStato(""); setErrore(r?.errore || "Non siamo riusciti a inviarlo."); }
  };

  return (
    <div className="st-sug-velo" onMouseDown={(e) => { if (e.target === e.currentTarget && !testo.trim()) chiudi?.(); }}>
      <div className="st-sug-box" role="dialog" aria-modal="true" aria-labelledby="st-sug-titolo">
        <h2 id="st-sug-titolo">Suggerimenti</h2>
        {stato === "fatto" ? (
          <>
            <p>Grazie! Il suggerimento è arrivato: li leggiamo tutti e scegliamo così cosa fare nelle prossime versioni di {app}.</p>
            <div className="st-sug-azioni">
              <button type="button" onClick={() => setStato("")}>Scrivine un altro</button>
              <button type="button" className="st-sug-invia" onClick={() => chiudi?.()}>Chiudi</button>
            </div>
          </>
        ) : (
          <>
            <p>Una funzione che ti manca, qualcosa da migliorare o che non va? Scrivilo qui e premi «Invia».</p>
            <div className="st-sug-tipi" role="group" aria-label="Tipo di suggerimento">
              {TIPI_SUGGERIMENTO.map(([k, t]) => (
                <button key={k} type="button" aria-pressed={tipo === k} onClick={() => setTipo(k)}>{t}</button>
              ))}
            </div>
            <textarea ref={area} value={testo} maxLength={TESTO_MAX} placeholder="Scrivi il tuo suggerimento…" aria-label="Suggerimento"
              onChange={(e) => setTesto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) manda(); }} />
            <div className="st-sug-nota">Inviamo solo il testo, il nome del programma e la versione{email || token ? " (con l'email del tuo account)" : ""}. Non scrivere dati dei tuoi clienti.</div>
            {errore && <div className="st-sug-err" role="alert">{errore}</div>}
            <div className="st-sug-azioni">
              <button type="button" onClick={() => chiudi?.()}>Annulla</button>
              <button type="button" className="st-sug-invia" disabled={stato === "invio"} onClick={manda}>{stato === "invio" ? "Invio…" : "Invia"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Tasto «Suggerimenti» per la testata. app: "PraticheSUAP" | "ComputoTecnico" | "TecnicoCSE" | "PraticheDOCFA";
 * versione del programma; piattaforma "desktop" o "online"; email/token facoltativi (account collegato);
 * className per usare lo stile dei pulsanti dell'app al posto di quello proprio.
 */
export default function TastoSuggerimenti({ className, etichetta = "Suggerimenti", ...props }) {
  const [aperto, setAperto] = useState(false);
  useEffect(stile, []);
  return (
    <>
      <button type="button" className={className || "st-sug-tasto"} title="Invia un suggerimento" onClick={() => setAperto(true)}>{etichetta}</button>
      {aperto && <RiquadroSuggerimenti {...props} chiudi={() => setAperto(false)} />}
    </>
  );
}
