// Prezzari di riferimento importati dall'utente: consultazione, ricerca e inserimento nel computo
import React, { useEffect, useMemo, useRef, useState } from "react";
import { fmt } from "./calc.js";

// nessun prezzario incluso: ognuno importa i propri (finestra Prezzari)
export { PREZZARI, TIPI, caricaPrezzario, descrizioneCompleta, cerca, voceDaPrezzario } from "./prezzariodati.js";
import { PREZZARI, TIPI, corto, norm, caricaPrezzario, descrizioneCompleta, cerca, voceDaPrezzario } from "./prezzariodati.js";

function Nodo({ p, cod, liv, aperti, apri, sel, scegli, iniziaDrag }) {
  const items = p.figli.get(cod) ?? [];
  return items.map((it) => {
    if (it.n) {
      const ap = aperti.has(it.n);
      return (
        <div key={it.n} className="pz-nodo">
          <button className="pz-riga pz-cap" style={{ paddingLeft: 8 + liv * 14 }} onClick={() => apri(it.n)} aria-expanded={ap}>
            <span className={"chev-p" + (ap ? " open" : "")}>›</span>
            <span className="pz-cod">{corto(it.n)}</span>
            <span className="pz-tit">{p.nodi.get(it.n)}</span>
          </button>
          {ap && <Nodo p={p} cod={it.n} liv={liv + 1} aperti={aperti} apri={apri} sel={sel} scegli={scegli} iniziaDrag={iniziaDrag} />}
        </div>
      );
    }
    const v = p.vociArr[it.v];
    return <RigaVoce key={"v" + it.v} p={p} v={v} liv={liv} sel={sel} scegli={scegli} iniziaDrag={iniziaDrag} />;
  });
}
function RigaVoce({ p, v, liv = 0, sel, scegli, iniziaDrag, conCap }) {
  return (
    <div className={"pz-riga pz-voce" + (sel === v.i ? " sel" : "")} style={{ paddingLeft: 8 + liv * 14 }} role="button" tabIndex={0}
      onClick={() => scegli(v.i)} onKeyDown={(e) => { if (e.key === "Enter") scegli(v.i); }}
      onPointerDown={(e) => { if (iniziaDrag && e.pointerType === "mouse" && e.button === 0 && v.um !== "%") iniziaDrag(e, voceDaPrezzario(p, v), v.codice + " " + v.breve); }}>
      <span className="pz-cod">{corto(v.codice)}</span>
      <span className="pz-tit">{v.breve}{conCap && <small> · {v.capitolo}</small>}</span>
      <span className="pz-um">{v.um}</span>
      <span className="pz-prezzo">{v.um === "%" ? fmt(v.prezzo) + " %" : fmt(v.prezzo)}</span>
    </div>
  );
}

// programma desktop: i prezzari regionali dell'abbonamento arrivano collegando l'account di ComputoTecnico online
export function InvitoAccount({ stato, inAccesso, accedi }) {
  if (stato === "ok") return <p className="aiuto pz-invito">Prezzari regionali dell'abbonamento: non ce ne sono di disponibili per il tuo account, oppure la prova o l'abbonamento sono scaduti.</p>;
  return (
    <div className="pz-invito">
      <p className="aiuto"><b>Hai l'abbonamento a ComputoTecnico online?</b> Collega l'account per avere qui anche i prezzari regionali inclusi.</p>
      <button className="btn" onClick={accedi} disabled={inAccesso}>{inAccesso ? "Completa l'accesso nel browser…" : "Accedi all'account"}</button>
    </div>
  );
}
export function PannelloPrezzario(props) {
  if (!props.prezzari?.length) return (
    <section className="pannello-pz pz-vuoto" aria-label="Prezzario">
      <p><b>Nessun prezzario ancora.</b></p>
      <p className="aiuto">Importa il prezzario della tua regione o il DEI (Excel, CSV, XML o database): lo consulti qui accanto al computo e ne copi le voci con un clic o trascinandole.</p>
      {props.onGestisci && <button className="btn pieno" onClick={props.onGestisci}>Importa un prezzario…</button>}
      {props.account && <InvitoAccount {...props.account} />}
    </section>
  );
  return <PannelloPrezzarioPieno {...props} />;
}
function PannelloPrezzarioPieno({ prezzari, sorgente, voceAttiva, catScelta, liste, aggiungi, applicaAttiva, iniziaDrag, onGestisci }) {
  // a ogni avvio si parte da «Scegli un prezzario…»: niente scaricamenti finché l'utente non sceglie.
  // La scelta vale per la sessione (sessionStorage), così resta passando da Disegno a Prezzario o cambiando computo
  const [pidS, setPid] = useState(() => { try { return sessionStorage.getItem("cdwg-prezzario") || ""; } catch { return ""; } });
  const pid = prezzari.some((x) => x.id === pidS) ? pidS : "";
  const [p, setP] = useState(null);
  const [errore, setErrore] = useState(null);
  const [q, setQ] = useState("");
  const [qd, setQd] = useState("");
  const [tipo, setTipo] = useState("");
  const [aperti, setAperti] = useState(new Set());
  const [sel, setSel] = useState(null);
  const [cat, setCat] = useState("");
  useEffect(() => {
    setP(null); setErrore(null); setSel(null); setAperti(new Set());
    if (!pid) return;
    try { sessionStorage.setItem("cdwg-prezzario", pid); localStorage.removeItem("cdwg-prezzario"); } catch {}
    let vivo = true;
    caricaPrezzario(pid, sorgente).then((x) => vivo && setP(x), (e) => vivo && setErrore(String(e?.message || e)));
    return () => { vivo = false; };
  }, [pid]);
  useEffect(() => { const t = setTimeout(() => setQd(q), 180); return () => clearTimeout(t); }, [q]);
  const risultati = useMemo(() => (p && qd.trim() ? cerca(p, qd, { tipo }) : null), [p, qd, tipo]);
  const v = p && sel != null ? p.vociArr[sel] : null;
  const catDest = cat && liste.cat.includes(cat) ? cat : catScelta;
  const apri = (n) => setAperti((a) => { const b = new Set(a); b.has(n) ? b.delete(n) : b.add(n); return b; });
  const lista = useRef(null);

  return (
    <section className="pannello-pz" aria-label="Prezzario">
      <div className="pz-barra">
        <select className="campo stretto" value={pid} onChange={(e) => setPid(e.target.value)} aria-label="Prezzario">
          {!pid && <option value="" disabled>Scegli un prezzario…</option>}
          {prezzari.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
        </select>
        <input className="campo pz-cerca" type="search" placeholder="Cerca codice o descrizione (es. intonaco civile, massetto)" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        <select className="campo stretto" value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo">
          <option value="">Tutti i tipi</option>
          {TIPI.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
        {onGestisci && <button className="btn" onClick={onGestisci} title="Importa o elimina prezzari">Prezzari…</button>}
      </div>
      {p?.note && <p className="pz-nota">{p.note}</p>}
      <div className="pz-corpo">
        <div className="pz-lista" ref={lista}>
          {errore && <p className="aiuto err">Non riesco a caricare il prezzario: {errore}</p>}
          {!pid && <p className="aiuto pz-attesa">Scegli un prezzario dall'elenco qui sopra: lo carico solo quando lo scegli.</p>}
          {pid && !p && !errore && <p className="aiuto pz-attesa"><span className="spin" aria-hidden="true" /> Carico il prezzario…</p>}
          {p && risultati && (
            <>
              <p className="aiuto pz-conta">{risultati.length >= 150 ? "Primi 150 risultati: aggiungi parole per restringere" : risultati.length + " risultati"}</p>
              {risultati.map((x) => <RigaVoce key={x.i} p={p} v={x} sel={sel} scegli={setSel} iniziaDrag={iniziaDrag} conCap />)}
            </>
          )}
          {p && !risultati && <Nodo p={p} cod="" liv={0} aperti={aperti} apri={apri} sel={sel} scegli={setSel} iniziaDrag={iniziaDrag} />}
        </div>
        {v && (
          <div className="pz-dettaglio">
            <div className="pz-d-testa">
              <b className="mono">{v.codice}</b>
              <span className="pz-badge">{v.tipo}</span>
              {v.sg === 0 && <span className="pz-badge avv" title="Prezzo al netto di spese generali e utile d'impresa">senza SG e utile</span>}
              {v.sg === 2 && <span className="pz-badge" title="Spese generali e utile: verificare le avvertenze del capitolo nel prezzario">SG e utile: vedi avvertenze</span>}
              <span className="spazio" />
              <span className="pz-d-prezzo">{v.um === "%" ? fmt(v.prezzo) + " %" : "€ " + fmt(v.prezzo) + " / " + v.um}</span>
            </div>
            <div className="pz-d-desc">{descrizioneCompleta(p, v)}</div>
            {v.um === "%" ? (
              <p className="aiuto err">È un sovrapprezzo o una riduzione in percentuale da applicare a un'altra voce: non si inserisce come voce a sé.</p>
            ) : (
              <div className="pz-d-azioni">
                <button className="btn pieno" onClick={() => aggiungi(voceDaPrezzario(p, v), catDest)}>Aggiungi in</button>
                <select className="campo stretto pz-cat" value={catDest} onChange={(e) => setCat(e.target.value)} aria-label="Categoria">
                  {[...new Set([...liste.cat, catDest])].map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
                {voceAttiva && <button className="btn" title="Copia codice, descrizione, unità di misura e prezzo nella voce attiva (le misure restano)" onClick={() => applicaAttiva(voceDaPrezzario(p, v))}>Applica alla voce {voceAttiva._n}</button>}
              </div>
            )}
            {iniziaDrag && <p className="aiuto">Puoi anche trascinare la riga sul computo: su una voce la mette prima di quella, sull'intestazione di un capitolo la mette in fondo.</p>}
          </div>
        )}
      </div>
    </section>
  );
}
