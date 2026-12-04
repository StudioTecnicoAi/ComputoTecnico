// Finestra «Prezzari»: importa da database, XML DEI, Excel o CSV; elenca ed elimina quelli presenti.
import { InvitoAccount } from "./prezzario.jsx";
import React, { useEffect, useState } from "react";
import { tipoFile, leggiSqlite, leggiXmlDei, leggiTabelle, proponiColonne, daTabella, controllaJson, CAMPI_TABELLA, idDa } from "./importa.js";

export function GestionePrezzari({ prezzari, salva, elimina, chiudi, toast, online, account }) {
  const [admin, setAdmin] = useState(false);
  useEffect(() => { online?.sonoAdmin().then(setAdmin); }, []);
  const [pubblico, setPubblico] = useState(null); // { p, nome, regione, anno, atto }
  const [fase, setFase] = useState(null); // null | {tab, fogli, foglio, map, nome, sg} | "lavoro"
  const [errore, setErrore] = useState(null);
  const [lavoro, setLavoro] = useState(null);

  const registra = async (lista, fonte) => {
    for (const d of lista) {
      const p = { ...d, id: idDa(d.nome || fonte), fonte: d.fonte || fonte };
      setLavoro("Salvo «" + p.nome + "» (" + p.voci.length.toLocaleString("it-IT") + " voci)…");
      await salva(p);
    }
    toast(lista.length === 1 ? "Prezzario «" + lista[0].nome + "» importato: " + lista[0].voci.length.toLocaleString("it-IT") + " voci" : lista.length + " prezzari importati");
  };
  const scegli = async (f) => {
    if (!f) return;
    setErrore(null);
    const tipo = tipoFile(f.name);
    if (!tipo) { setErrore("Formato non riconosciuto. Usa .db/.sqlite, .xml (DEI), .xlsx, .csv oppure .json."); return; }
    try {
      setLavoro("Leggo " + f.name + "…");
      const buf = await f.arrayBuffer();
      if (tipo === "sqlite") await registra(await leggiSqlite(buf), f.name);
      else if (tipo === "xml") await registra(leggiXmlDei(new TextDecoder().decode(buf)), f.name);
      else if (tipo === "json") await registra(controllaJson(JSON.parse(new TextDecoder().decode(buf))), f.name);
      else {
        const fogli = (await leggiTabelle(buf, f.name)).filter((x) => x.righe.length > 1);
        if (!fogli.length) throw new Error("il file non contiene righe");
        const i = fogli.reduce((m, x, k) => (x.righe.length > fogli[m].righe.length ? k : m), 0);
        const pr = proponiColonne(fogli[i].righe);
        setFase({ fogli, foglio: i, ...pr, nome: f.name.replace(/\.[^.]+$/, ""), sg: 1, fonte: f.name });
      }
    } catch (e) { setErrore(String(e?.message || e)); }
    finally { setLavoro(null); }
  };
  const conferma = async () => {
    try {
      const d = daTabella(fase.fogli[fase.foglio].righe, { rigaIntestazione: fase.rigaIntestazione, colonne: fase.colonne, nome: fase.nome.trim() || "Prezzario", sg: fase.sg });
      await registra([d], fase.fonte);
      setFase(null);
    } catch (e) { setErrore(String(e?.message || e)); }
    finally { setLavoro(null); }
  };

  const righe = fase ? fase.fogli[fase.foglio].righe : [];
  const intest = fase && fase.rigaIntestazione >= 0 ? righe[fase.rigaIntestazione] : null;
  const ncol = fase ? Math.max(...righe.slice(0, 50).map((r) => r.length)) : 0;
  const etichetta = (j) => (intest?.[j] ? String(intest[j]).slice(0, 30) : "Colonna " + (j + 1));
  const esempio = fase ? righe.slice(fase.rigaIntestazione + 1, fase.rigaIntestazione + 6) : [];
  const manca = fase ? CAMPI_TABELLA.filter(([k, , obbl]) => obbl && fase.colonne[k] == null) : [];

  return (
    <div className="anteprima prezzari-win" role="dialog" aria-label="Prezzari">
      <div className="ant-testa">
        <b className="ant-tit">Prezzari</b>
        <span className="spazio" />
        <button className="btn" onClick={chiudi}>Chiudi</button>
      </div>
      <div className="pzw-corpo">
        {!fase && (
          <>
            <section className="pzw-sez">
              <h3>Importa un prezzario</h3>
              <p className="aiuto">I prezzari restano solo sul tuo computer, o nel tuo archivio personale se usi la versione online: non vengono condivisi. Formati che riconosco:</p>
              <ul className="pzw-formati">
                <li><b>Excel o CSV</b>: qualunque tabella con codice, descrizione, unità di misura e prezzo. Indichi tu quali colonne usare.</li>
                <li><b>XML DEI</b>: i file «…_voci.xml» dei prezzari DEI.</li>
                <li><b>Database SQLite</b> (.db) con le tabelle prezzario, nodo e voce: contiene anche più prezzari.</li>
                <li><b>JSON di ComputoTecnico</b>: un prezzario esportato da un'altra installazione.</li>
              </ul>
              <label className={"btn pieno ant-file" + (lavoro ? " disab" : "")}>Scegli il file…<input type="file" accept=".xlsx,.xlsm,.csv,.txt,.xml,.db,.sqlite,.sqlite3,.json" disabled={!!lavoro} onChange={(e) => { scegli(e.target.files?.[0]); e.target.value = ""; }} /></label>
            </section>
            <section className="pzw-sez">
              <h3>Prezzari presenti</h3>
              {!prezzari.length && <p className="aiuto">Nessun prezzario ancora: importane uno per consultarlo a fianco del computo e copiarne le voci.</p>}
              {account && !prezzari.some((p) => p.regionale || String(p.id).startsWith("reg-")) && <InvitoAccount {...account} />}
              <ul className="pzw-lista">
                {prezzari.map((p) => (
                  <li key={p.id}>
                    <span>{p.nome}{p.voci ? <small> · {Number(p.voci).toLocaleString("it-IT")} voci</small> : null}</span>
                    {p.regionale ? (
                      admin && <button className="btn" onClick={async () => { if (confirm("Ritirare «" + p.nome + "» per tutti gli abbonati?")) { await online.ritira(p.id); toast("Prezzario regionale ritirato"); } }}>Ritira</button>
                    ) : (
                      <span className="pzw-azioni-riga">
                        {admin && <button className="btn" onClick={() => setPubblico({ p, nome: p.nome, regione: "", anno: String(new Date().getFullYear()), atto: "" })}>Pubblica per gli abbonati</button>}
                        {elimina && <button className="btn" onClick={async () => { if (confirm("Eliminare il prezzario «" + p.nome + "»? Le voci già copiate nei computi restano.")) { await elimina(p.id); toast("Prezzario eliminato"); } }}>Elimina</button>}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
        {fase && (
          <section className="pzw-sez">
            <h3>Quali colonne usare?</h3>
            <p className="aiuto">Ho proposto le colonne in base ai titoli. Controlla l'esempio qui sotto e correggi se serve.</p>
            {fase.fogli.length > 1 && (
              <label className="ant-campo">Foglio<select className="campo" value={fase.foglio} onChange={(e) => { const i = Number(e.target.value); setFase({ ...fase, foglio: i, ...proponiColonne(fase.fogli[i].righe) }); }}>
                {fase.fogli.map((f, i) => <option key={i} value={i}>{f.nome} ({f.righe.length} righe)</option>)}
              </select></label>
            )}
            <label className="ant-campo">Nome<input className="campo" value={fase.nome} onChange={(e) => setFase({ ...fase, nome: e.target.value })} /></label>
            <label className="ant-campo">Titoli in riga<select className="campo" value={fase.rigaIntestazione} onChange={(e) => setFase({ ...fase, rigaIntestazione: Number(e.target.value) })}>
              <option value={-1}>nessuna riga di titoli</option>
              {righe.slice(0, 30).map((r, i) => <option key={i} value={i}>{i + 1}: {r.filter(Boolean).slice(0, 4).join(" · ").slice(0, 60)}</option>)}
            </select></label>
            <div className="pzw-map">
              {CAMPI_TABELLA.map(([k, t, obbl]) => (
                <label key={k} className="ant-campo">{t}{obbl ? " *" : ""}
                  <select className="campo" value={fase.colonne[k] ?? ""} onChange={(e) => setFase({ ...fase, colonne: { ...fase.colonne, [k]: e.target.value === "" ? undefined : Number(e.target.value) } })}>
                    <option value="">—</option>
                    {Array.from({ length: ncol }, (_, j) => <option key={j} value={j}>{etichetta(j)}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <label className="spunta"><input type="checkbox" checked={fase.sg === 1} onChange={(e) => setFase({ ...fase, sg: e.target.checked ? 1 : 0 })} /> I prezzi comprendono spese generali e utile d'impresa</label>
            <div className="pzw-esempio">
              <table><thead><tr>{CAMPI_TABELLA.filter(([k]) => fase.colonne[k] != null).map(([k, t]) => <th key={k}>{t.replace(/ \(.*/, "")}</th>)}</tr></thead>
                <tbody>{esempio.map((r, i) => <tr key={i}>{CAMPI_TABELLA.filter(([k]) => fase.colonne[k] != null).map(([k]) => <td key={k}>{String(r[fase.colonne[k]] ?? "").slice(0, 90)}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <div className="pzw-azioni">
              <button className="btn pieno" onClick={conferma} disabled={!!manca.length || !!lavoro}>Importa</button>
              <button className="btn" onClick={() => setFase(null)}>Indietro</button>
              {!!manca.length && <span className="aiuto">Manca: {manca.map((x) => x[1]).join(", ")}</span>}
            </div>
          </section>
        )}
        {pubblico && (
          <section className="pzw-sez">
            <h3>Pubblica per gli abbonati</h3>
            <p className="aiuto">Il prezzario «{pubblico.p.nome}» diventa disponibile a tutti gli utenti con prova o abbonamento attivo, nel pannello Prezzario e per l'AI collegata. Se ne esiste già uno con lo stesso nome viene sostituito.</p>
            {[["nome", "Nome mostrato"], ["regione", "Regione o provincia"], ["anno", "Anno"], ["atto", "Atto di approvazione"]].map(([k, t]) => (
              <label key={k} className="ant-campo">{t}<input className="campo" value={pubblico[k]} placeholder={k === "atto" ? "es. DGR 486 del 9/6/2026" : ""} onChange={(e) => setPubblico({ ...pubblico, [k]: e.target.value })} /></label>
            ))}
            <div className="pzw-azioni">
              <button className="btn pieno" disabled={!!lavoro || !pubblico.nome.trim()} onClick={async () => {
                setLavoro("Pubblico «" + pubblico.nome + "»…");
                try { await online.pubblica(pubblico.p, pubblico); toast("Pubblicato per gli abbonati"); setPubblico(null); }
                catch (e) { setErrore(String(e?.message || e)); }
                finally { setLavoro(null); }
              }}>Pubblica</button>
              <button className="btn" onClick={() => setPubblico(null)}>Annulla</button>
            </div>
          </section>
        )}
        {lavoro && <p className="aiuto pz-attesa"><span className="spin" aria-hidden="true" /> {lavoro}</p>}
        {errore && <p className="ant-errore">{errore}</p>}
      </div>
    </div>
  );
}
