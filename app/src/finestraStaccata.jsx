// Finestra separata per il pannello Disegno/Prezzario: con due schermi si tiene il computo su uno e il disegno
// sull'altro. Non è un secondo programma: la finestra si apre con window.open dalla stessa pagina e React ci
// disegna dentro con un portal, quindi computo, voce attiva, disegni caricati e misure restano un unico stato.
// Sul desktop Electron la apre su un altro schermo, se c'è (desktop/main.cjs, setWindowOpenHandler).
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export const NOME_FINESTRA = "ct-disegno";

// copia nella finestra nuova i fogli di stile della pagina (con <base>, così i caratteri e le immagini
// con indirizzo relativo si trovano anche da about:blank)
function copiaStili(da, a) {
  const base = a.createElement("base");
  base.href = da.baseURI;
  a.head.appendChild(base);
  for (const el of da.querySelectorAll('style, link[rel="stylesheet"]')) a.head.appendChild(a.importNode(el, true));
  a.documentElement.lang = da.documentElement.lang || "it";
  a.documentElement.className = da.documentElement.className;
  for (const [k, v] of Object.entries(da.documentElement.dataset)) a.documentElement.dataset[k] = v;
}

// Ctrl+S, Ctrl+Z, Ctrl+Y e F1 premuti nella finestra del disegno valgono come nella finestra principale
function inoltraTasti(win) {
  const kd = (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (!(mod && /^[szy]$/i.test(e.key)) && e.key !== "F1") return;
    if (/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName) && e.key !== "F1" && e.key.toLowerCase() !== "s") return;
    e.preventDefault();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: e.key, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey, bubbles: true, cancelable: true }));
    if (e.key === "F1") window.focus();
  };
  win.addEventListener("keydown", kd);
  return () => win.removeEventListener("keydown", kd);
}

// Apre la finestra e ci mostra i figli. onChiudi: la finestra è stata chiusa (dalla X o dal programma).
// Se il browser blocca la finestra (popup), onBloccata.
export function FinestraStaccata({ titolo, onChiudi, onBloccata, children }) {
  const [nodo, setNodo] = useState(null);
  const chiudiRef = useRef(onChiudi);
  chiudiRef.current = onChiudi;

  useEffect(() => {
    const w = Math.min(1400, Math.round(screen.availWidth * 0.9)), h = Math.min(1000, Math.round(screen.availHeight * 0.9));
    const win = window.open("", NOME_FINESTRA, `popup=yes,width=${w},height=${h}`);
    if (!win) { onBloccata?.(); chiudiRef.current?.(); return undefined; }
    const d = win.document;
    d.title = titolo;
    copiaStili(document, d);
    d.body.innerHTML = "";
    const radice = d.createElement("div");
    radice.id = "root";
    d.body.appendChild(radice);
    setNodo(radice);
    const togliTasti = inoltraTasti(win);
    let chiusa = false;
    const chiusura = () => { if (chiusa) return; chiusa = true; setNodo(null); chiudiRef.current?.(); };
    win.addEventListener("pagehide", chiusura);
    // se si chiude o si ricarica la finestra principale, si chiude anche questa
    const fine = () => { try { win.close(); } catch {} };
    window.addEventListener("pagehide", fine);
    // in qualche browser «pagehide» della finestra figlia non arriva: si controlla anche ogni tanto
    const t = setInterval(() => { if (win.closed) chiusura(); }, 700);
    win.focus();
    return () => {
      clearInterval(t);
      togliTasti();
      window.removeEventListener("pagehide", fine);
      win.removeEventListener("pagehide", chiusura);
      chiusa = true;
      try { win.close(); } catch {}
    };
  }, []);

  useEffect(() => { if (nodo) nodo.ownerDocument.title = titolo; }, [titolo, nodo]);

  return nodo ? createPortal(children, nodo) : null;
}
