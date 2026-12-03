// Pagina iniziale «I miei computi»: elenco dei computi salvati, con apri, scarica ed elimina.
// Online i computi sono quelli dell'account; nel programma desktop sono i file aperti o salvati di recente.
import React, { useMemo, useState } from "react";

const euro = (n) => (Number(n) || 0).toLocaleString("it-IT", { style: "currency", currency: "EUR" });
const data = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  const oggi = new Date();
  const stessoGiorno = d.toDateString() === oggi.toDateString();
  return stessoGiorno
    ? "oggi alle " + d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("it-IT", { day: "numeric", month: "short", year: d.getFullYear() === oggi.getFullYear() ? undefined : "numeric" });
};

/**
 * voci: [{ chiave, titolo, codice, totale, quando, nota?, mancante? }]
 * azioni: { apri(v), json(v), excel(v), elimina(v), mostra?(v) }
 */
export function ElencoComputi({ voci, caricamento, desktop, azioni, nuovo, importa, avviso }) {
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(null); // chiave della voce con il menu «Scarica» aperto
  const [lavoro, setLavoro] = useState(null);
  const visibili = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? voci.filter((v) => [v.titolo, v.committente, v.codice, v.nota].some((x) => String(x ?? "").toLowerCase().includes(t))) : voci;
  }, [voci, q]);
  const esegui = async (v, fn) => {
    setMenu(null); setLavoro(v.chiave);
    try { await fn(v); } finally { setLavoro(null); }
  };

  return (
    <main className="home-computi">
      <div className="home-testa">
        <div>
          <h1>I miei computi</h1>
          <p className="aiuto">
            {desktop
              ? "I computi che hai aperto o salvato su questo computer. I file restano dove li hai messi tu."
              : "I computi salvati nel tuo account, disponibili su tutti i tuoi dispositivi."}
          </p>
        </div>
        <div className="home-azioni">
          <button className="btn pieno" onClick={nuovo}>Nuovo computo</button>
          {importa}
        </div>
      </div>
      {avviso}
      {voci.length > 4 && (
        <input className="campo home-cerca" type="search" placeholder="Cerca per oggetto, committente, codice pratica o file" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca nei computi" />
      )}
      {caricamento && <p className="aiuto">Carico i computi…</p>}
      {!caricamento && !voci.length && (
        <div className="home-vuoto">
          <p>{desktop ? "Non hai ancora aperto o salvato computi con ComputoTecnico." : "Non hai ancora computi salvati."}</p>
          <p className="aiuto">Crea un computo nuovo, oppure apri un file JSON o Excel di ComputoTecnico.</p>
        </div>
      )}
      {!!visibili.length && (
        <ul className="home-lista">
          {visibili.map((v) => (
            <li key={v.chiave} className={"home-voce" + (v.mancante ? " mancante" : "")}>
              <button className="home-apri" onClick={() => !v.mancante && azioni.apri(v)} disabled={v.mancante || lavoro === v.chiave} title={v.mancante ? "Il file non si trova più in questa posizione" : "Apri il computo"}>
                <span className="home-titolo">{v.titolo || "Computo senza titolo"}</span>
                {v.committente && <span className="home-committente">{v.committente}</span>}
                <span className="home-dett">
                  {v.codice && <span className="home-codice">{v.codice}</span>}
                  {v.mancante ? <span className="home-err">file non trovato</span> : <span>{euro(v.totale)}</span>}
                  {v.quando && <span>{data(v.quando)}</span>}
                </span>
                {v.nota && <span className="home-nota" title={v.nota}>{v.nota}</span>}
              </button>
              <span className="home-comandi">
                {!v.mancante && (
                  <span className="home-menu">
                    <button className="btn" onClick={() => setMenu(menu === v.chiave ? null : v.chiave)} aria-expanded={menu === v.chiave} disabled={lavoro === v.chiave}>
                      {lavoro === v.chiave ? "Attendi…" : "Scarica"}
                    </button>
                    {menu === v.chiave && (
                      <span className="home-tendina" role="menu">
                        <button role="menuitem" onClick={() => esegui(v, azioni.json)}>{desktop ? "Salva una copia (JSON)" : "File del computo (JSON)"}</button>
                        <button role="menuitem" onClick={() => esegui(v, azioni.excel)}>Excel</button>
                        {desktop && azioni.mostra && <button role="menuitem" onClick={() => { setMenu(null); azioni.mostra(v); }}>Mostra nella cartella</button>}
                      </span>
                    )}
                  </span>
                )}
                <button className="btn" onClick={() => esegui(v, azioni.elimina)} disabled={lavoro === v.chiave}>{v.mancante ? "Togli" : "Elimina"}</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {!caricamento && voci.length > 0 && !visibili.length && <p className="aiuto">Nessun computo corrisponde alla ricerca.</p>}
    </main>
  );
}
