// Introduzione guidata del primo avvio di ComputoTecnico, online e nel programma (richiesta di Francesco, 22 e 27/12/2026,
// sul modello di TecnicoCSE): un computo di esempio con dati inventati e 5 passaggi sulle funzioni chiave.
// Ogni passaggio apre la parte giusta del programma, evidenzia un riquadro e lo spiega in poche righe.
// Alla fine si toglie il computo di esempio o lo si tiene per provare. Online l'esempio è un computo dell'account;
// nel programma è un computo aperto e non salvato: sul disco non si scrive niente.
import { useEffect, useRef, useState } from "react";
import ESEMPIO from "../../docs/esempio/appartamento-rossi.computo.json";

/** Il computo di esempio (dati inventati), con la data di oggi e il segno «esempio». */
export function computoDiEsempio(oggi = new Date()) {
  return { ...ESEMPIO, esempio: true, nome_file: "Esempio - appartamento Rossi", intestazione: { ...ESEMPIO.intestazione, data: oggi.toLocaleDateString("it-IT") } };
}
export const NOME_ESEMPIO = "Esempio: " + ESEMPIO.intestazione.oggetto;
// la pianta di esempio si apre nel pannello Disegno al quarto passaggio (file copiato da scripts/build.mjs)
export const PIANTA_ESEMPIO = "esempio/pianta-esempio.dxf";

/** È il computo di esempio? (dal testo JSON salvato nell'account) */
export function eEsempio(json) {
  try { return JSON.parse(json)?.esempio === true; } catch { return false; }
}

// dove: home = I miei computi; computo = il computo di esempio aperto; prezzario / disegno = pannello di destra
export const PASSI = [
  {
    dove: "home", cerca: ".home-voce.esempio",
    titolo: "I tuoi computi in una pagina",
    desktop: { cerca: ".home-testa", testo: "Qui ritrovi i computi che apri o salvi: i file restano nelle tue cartelle. «Nuovo computo» ne comincia uno, «Apri un file…» ne apre uno che hai già. Nel passaggio dopo apriamo un computo di esempio, con dati inventati." },
    testo: "Qui trovi i computi salvati nel tuo account, con committente, totale e data. Questo è un computo di esempio con dati inventati: nel passaggio dopo lo apriamo.",
  },
  {
    dove: "computo", cerca: ".tabella",
    titolo: "Voci, misure e totale",
    desktop: { testo: "Le voci sono divise per capitoli. Clicca una voce per aprire le sue misure: lunghezza, larghezza, altezza e numero, e il totale si aggiorna mentre scrivi. «Salva» crea il file del computo; da lì in poi si salva da solo." },
    testo: "Le voci sono divise per capitoli. Clicca una voce per aprire le sue misure: lunghezza, larghezza, altezza e numero, e il totale si aggiorna mentre scrivi. Il salvataggio è automatico.",
  },
  {
    dove: "prezzario", cerca: ".col-disegno",
    titolo: "Le voci dal prezzario",
    desktop: { testo: "Importa il tuo prezzario da Excel, CSV o XML DEI, cerca per parole (per esempio «massetto») e trascina la voce nel capitolo che vuoi, con tariffa, descrizione e prezzo. Con l'abbonamento trovi già pronti i prezzari regionali." },
    testo: "Scegli il prezzario, cerchi per parole (per esempio «massetto») e aggiungi la voce al computo con tariffa, descrizione e prezzo. Dal computer puoi anche trascinarla nel capitolo che vuoi.",
  },
  {
    dove: "disegno", cerca: ".col-disegno",
    titolo: "Le misure dal disegno",
    testo: "Apri un DWG o un DXF, anche trascinandolo qui: misuri aree e lunghezze con un clic e le porti nella voce aperta. All'apertura ti chiede la scala. Con due schermi, «Finestra separata» mette il disegno sull'altro.",
  },
  {
    dove: "computo", cerca: ".export",
    titolo: "PDF, Excel e l'AI",
    testo: "Da qui scarichi il computo in PDF o in Excel, con l'anteprima prima di stampare. Con «Collega AI» in alto puoi far lavorare Claude sui tuoi computi, e «Guida» spiega tutto il resto.",
  },
];

/** I passaggi con i testi del programma per computer o della versione online. */
export const passiPer = (desktop) => PASSI.map(({ desktop: d, ...p }) => (desktop && d ? { ...p, ...d } : p));

/**
 * Riquadro dei passaggi. passo: indice; vai(n): cambia passaggio; fine(togli): chiude l'introduzione
 * (togli = true per togliere il computo di esempio). prepara(passo): apre la parte del programma del passaggio.
 */
export function Introduzione({ passo, vai, fine, prepara, desktop }) {
  const p = passiPer(desktop)[passo];
  const [trovato, setTrovato] = useState(true);
  const riquadro = useRef(null), avanti = useRef(null);
  const ultimo = passo === PASSI.length - 1;
  useEffect(() => {
    prepara(p);
    let el = null, giri = 0;
    // la pagina si disegna dopo il cambio di vista: si aspetta il riquadro
    const t = setInterval(() => {
      el = document.querySelector(p.cerca);
      if (el || ++giri > 60) {
        clearInterval(t);
        setTrovato(!!el);
        // spazio sotto la pagina alto quanto il riquadro: così anche l'ultima riga può salire sopra di lui (da telefono)
        document.body.style.paddingBottom = (riquadro.current?.offsetHeight || 0) + 32 + "px";
        if (el) {
          el.classList.add("intro-evidenzia");
          el.scrollIntoView({ block: "nearest", behavior: "instant" });
          // da telefono il riquadro sta in basso: la parte evidenziata deve restare sopra di lui
          const r = el.getBoundingClientRect(), alto = riquadro.current?.getBoundingClientRect().top ?? innerHeight;
          if (r.top > alto - 60 || r.top < 0) window.scrollBy({ top: r.top - 72, behavior: "instant" });
        }
        // con la tastiera si continua dal riquadro
        avanti.current?.focus({ preventScroll: true });
      }
    }, 50);
    return () => { clearInterval(t); el?.classList.remove("intro-evidenzia"); document.body.style.paddingBottom = ""; };
  }, [passo]);
  useEffect(() => {
    const tasto = (e) => { if (e.key === "Escape") fine(false); };
    window.addEventListener("keydown", tasto);
    return () => window.removeEventListener("keydown", tasto);
  }, []);
  return (
    <div className="intro" ref={riquadro} role="dialog" aria-modal="false" aria-labelledby="intro-titolo">
      <p className="intro-passo">Introduzione · {passo + 1} di {PASSI.length}</p>
      <h2 id="intro-titolo">{p.titolo}</h2>
      <p>{p.testo}</p>
      {!trovato && <p className="aiuto">(Il riquadro non è su questa pagina: vai avanti.)</p>}
      <div className="intro-punti" aria-hidden="true">{PASSI.map((_, k) => <i key={k} className={k === passo ? "attivo" : ""} />)}</div>
      {ultimo ? <>
        <p><b>Il computo di esempio ti serve ancora?</b> Puoi toglierlo adesso, {desktop ? "oppure tenerlo aperto: non è salvato, sul computer resta solo se premi «Salva»." : "oppure più tardi da «I miei computi» con «Elimina»."}</p>
        <div className="riga-bottoni">
          <button className="btn" onClick={() => vai(passo - 1)}>Indietro</button>
          <button className="btn pieno" ref={avanti} onClick={() => fine(true)}>Togli il computo di esempio</button>
          <button className="btn" onClick={() => fine(false)}>Tienilo per provare</button>
        </div>
      </> : (
        <div className="riga-bottoni">
          {passo > 0 && <button className="btn" onClick={() => vai(passo - 1)}>Indietro</button>}
          <button className="btn pieno" ref={avanti} onClick={() => vai(passo + 1)}>Avanti</button>
          <button className="link" onClick={() => fine(false)}>Salta l'introduzione</button>
        </div>
      )}
    </div>
  );
}
