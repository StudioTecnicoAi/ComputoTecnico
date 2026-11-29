// Assistente: chat con Claude che legge e modifica il computo attraverso funzioni della pagina
import React, { useEffect, useRef, useState } from "react";
import * as K from "./calc.js";
import { PREZZARI } from "./prezzariodati.js";
import { REGOLE, riassunto, strumenti } from "./strumenti.js";
export { strumentiMcp } from "./strumenti.js";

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

