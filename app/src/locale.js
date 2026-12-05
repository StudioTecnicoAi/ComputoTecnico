// Supporto per la versione locale (file HTML unico, apribile con doppio clic)
const cache = {};
async function gunzip(b64) {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const s = new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export function payload(nome) {
  if (!cache[nome]) {
    const el = document.getElementById("p-" + nome);
    if (!el) return Promise.reject(new Error("manca " + nome));
    cache[nome] = gunzip(el.textContent.trim());
  }
  return cache[nome];
}
const testo = async (n) => new TextDecoder().decode(await payload(n));
async function workerDa(n) {
  const src = await testo(n);
  return new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
}
export async function creaWorkerDwg() {
  const w = await workerDa("dwgworker");
  const wasm = await payload("libredwg.wasm");
  w.postMessage({ init: wasm.slice().buffer });
  return w;
}
const PY = ["pyodide.js", "pyodide.asm.js", "pyodide.asm.wasm", "pyodide-lock.json", "python_stdlib.zip",
  "genera_computo.py", "importa_xlsm.py", "vbaProject.bin", "logo_dds_studio.png", "swis721.ttf",
  "et_xmlfile-2.0.0-py3-none-any.whl", "openpyxl-3.1.5-py2.py3-none-any.whl", "chardet-5.2.0-py3-none-any.whl",
  "pillow-10.2.0-cp312-cp312-pyodide_2024_0_wasm32.whl", "reportlab-4.2.5-py3-none-any.whl"];
export async function creaWorkerPy() {
  const w = await workerDa("pyworker");
  const files = {};
  for (const n of PY) files[n] = await payload(n);
  w.postMessage({ init: files });
  return w;
}
// nell'app desktop file e finestre di dialogo passano da Electron (window.ctDesktop, vedi desktop/preload.cjs)
const D = () => (typeof window !== "undefined" ? window.ctDesktop : null);

export async function scarica(filename, data) {
  if (D()) {
    const buf = data instanceof Blob ? await data.arrayBuffer() : typeof data === "string" ? new TextEncoder().encode(data) : data;
    const r = await D().salvaCopia(filename, buf);
    if (!r?.ok) throw Object.assign(new Error("annullato"), { code: "declined" });
    return r;
  }
  const blob = data instanceof Blob ? data : new Blob([data], { type: "application/octet-stream" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
// bozza automatica nel browser (IndexedDB), per non perdere il lavoro
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("computi-dwg-locale", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
// I disegni della bozza si salvano a parte, una volta sola per disegno: prima si ricopiavano tutti
// a ogni modifica del computo (con un DWG grande, decine di MB ogni volta).
const scritti = new Map(); // id disegno -> modello già salvato nella bozza
const kvGet = (db, k) => new Promise((res) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result ?? null); q.onerror = () => res(null); });
export async function bozzaLeggi() {
  try {
    const db = await idb();
    const b = await kvGet(db, "bozza");
    if (b?.disegniId) {
      b.modelli = {};
      for (const id of b.disegniId) { const m = await kvGet(db, "bozza-disegno-" + id); if (m) { b.modelli[id] = m; scritti.set(id, m); } }
      delete b.disegniId;
    }
    return b;
  } catch { return null; }
}
export async function bozzaScrivi(v) {
  try {
    const db = await idb();
    const { modelli = {}, ...resto } = v;
    const ids = Object.keys(modelli);
    await new Promise((res) => {
      const t = db.transaction("kv", "readwrite");
      const st = t.objectStore("kv");
      for (const id of ids) if (scritti.get(id) !== modelli[id]) { st.put(modelli[id], "bozza-disegno-" + id); scritti.set(id, modelli[id]); }
      for (const id of [...scritti.keys()]) if (!(id in modelli)) { st.delete("bozza-disegno-" + id); scritti.delete(id); }
      st.put({ ...resto, disegniId: ids }, "bozza");
      t.oncomplete = res; t.onerror = res;
    });
  } catch {}
}
// salva su file: con «Salva» riscrive lo stesso file se il browser lo consente (Chrome/Edge)
export async function salvaSuFile(nome, testo, handle, conNome) {
  if (D()) {
    const r = await D().salvaComputo({ nome, testo, percorso: conNome ? null : handle || null });
    return r?.ok ? { ok: true, handle: r.percorso, nome: r.nome } : { ok: false, annullato: true };
  }
  if (window.showSaveFilePicker) {
    try {
      let h = !conNome && handle;
      if (!h) h = await window.showSaveFilePicker({ suggestedName: nome, types: [{ description: "Progetto computo", accept: { "application/json": [".json"] } }] });
      const w = await h.createWritable();
      await w.write(testo);
      await w.close();
      return { ok: true, handle: h, nome: h.name };
    } catch (e) {
      if (e?.name === "AbortError") return { ok: false, annullato: true };
    }
  }
  scarica(nome, new Blob([testo], { type: "application/json" }));
  return { ok: true, handle: null, nome, scaricato: true };
}
export async function apriConPicker() {
  if (D()) {
    const r = await D().apriComputo();
    if (!r?.ok) return { annullato: true };
    return { file: new File([r.dati], r.nome), handle: /\.json$/i.test(r.nome) ? r.percorso : null };
  }
  if (!window.showOpenFilePicker) return null;
  try {
    const [h] = await window.showOpenFilePicker({ types: [{ description: "Computo", accept: { "application/json": [".json"], "application/vnd.ms-excel.sheet.macroEnabled.12": [".xlsm"], "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] } }] });
    return { file: await h.getFile(), handle: h };
  } catch (e) {
    return e?.name === "AbortError" ? { annullato: true } : null;
  }
}
