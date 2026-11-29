// Worker Python (Pyodide) per la versione locale: tutti i file arrivano dal file HTML
let FILES = null; // nome -> Uint8Array
const URLS = {};
const urlDi = (n, tipo) => URLS[n] || (URLS[n] = URL.createObjectURL(new Blob([FILES[n]], { type: tipo || "application/octet-stream" })));
const BASE = "https://pyodide.locale/";
const fetchOrig = self.fetch.bind(self);
self.fetch = (u, o) => {
  const s = String(u instanceof Request ? u.url : u);
  if (s.startsWith(BASE)) {
    const n = s.slice(BASE.length).split("?")[0];
    if (!FILES[n]) return Promise.resolve(new Response("", { status: 404 }));
    return Promise.resolve(new Response(FILES[n], { headers: { "Content-Type": n.endsWith(".wasm") ? "application/wasm" : n.endsWith(".json") ? "application/json" : "application/octet-stream" } }));
  }
  return fetchOrig(u, o);
};
const impOrig = self.importScripts.bind(self);
self.importScripts = (...us) => impOrig(...us.map((u) => (String(u).startsWith(BASE) ? urlDi(String(u).slice(BASE.length), "text/javascript") : u)));
const WHEELS = ["et_xmlfile-2.0.0-py3-none-any.whl", "openpyxl-3.1.5-py2.py3-none-any.whl", "chardet-5.2.0-py3-none-any.whl", "pillow-10.2.0-cp312-cp312-pyodide_2024_0_wasm32.whl", "reportlab-4.2.5-py3-none-any.whl"];
const GEN = [["genera_computo.py", "/gen/genera_computo.py"], ["importa_xlsm.py", "/gen/importa_xlsm.py"], ["vbaProject.bin", "/gen/vba/vbaProject.bin"], ["logo_dds_studio.png", "/gen/logo_dds_studio.png"], ["swis721.ttf", "/gen/font/Swis721 LtEx BT Light.ttf"]];
const RUN = `
import sys, types, json, os, glob
sys.modules.setdefault("sqlite3", types.ModuleType("sqlite3"))
sys.path.insert(0, "/gen")
import genera_computo as g
import importa_xlsm
def genera(js, out="/out"):
    for f in glob.glob(out + "/*"): os.remove(f)
    data = json.loads(js)
    g.apply_style(data.get("carattere", "swiss"))
    comp = g.Computo(data, None)
    os.makedirs(out, exist_ok=True)
    nome = data.get("nome_file") or "computo"
    base = os.path.join(out, "computo")
    g.PdfWriter(comp, base + ".pdf", g.DEFAULT_LOGO).build()
    qe = g.write_xlsx(comp, base + ".xlsx", g.DEFAULT_LOGO)
    g.incorpora_macro(base + ".xlsx", base + ".xlsm", qe)
    os.remove(base + ".xlsx")
    return nome
`;
let ready = null;
async function avvia() {
  impOrig(urlDi("pyodide.js", "text/javascript"));
  const py = await loadPyodide({ indexURL: BASE, stdLibURL: urlDi("python_stdlib.zip") });
  self.postMessage({ stato: "pacchetti" });
  for (const w of WHEELS) py.unpackArchive(FILES[w], "wheel");
  py.FS.mkdirTree("/gen/vba"); py.FS.mkdirTree("/gen/font");
  for (const [n, p] of GEN) py.FS.writeFile(p, FILES[n]);
  py.runPython(RUN);
  return py;
}
self.onmessage = async (e) => {
  if (e.data.init) { FILES = e.data.init; return; }
  const { id, json } = e.data;
  try {
    if (!ready) { self.postMessage({ stato: "avvio" }); ready = avvia(); }
    const py = await ready;
    if (e.data.importa) {
      self.postMessage({ stato: "leggo" });
      const out = py.globals.get("importa_xlsm").importa(py.toPy(e.data.importa), e.data.nome || "computo");
      self.postMessage({ id, ok: true, json: out });
      return;
    }
    self.postMessage({ stato: "genero" });
    const nome = py.globals.get("genera")(json);
    const pdf = py.FS.readFile("/out/computo.pdf"), xlsm = py.FS.readFile("/out/computo.xlsm");
    self.postMessage({ id, ok: true, nome, pdf, xlsm }, [pdf.buffer, xlsm.buffer]);
  } catch (err) {
    const msg = String((err && err.message) || err);
    self.postMessage({ id, ok: false, errore: msg.split("\n").filter(Boolean).slice(-3).join(" | ") });
  }
};
