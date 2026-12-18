// Campi di testo lunghi nelle entità Base44.
// Base44 rifiuta un campo di testo troppo lungo («Field … exceeds the maximum allowed size»): prova del
// 18/12/2026 sull'app, 20.000 caratteri accettati, 20.480 rifiutati. Computi, pratiche e rubriche stanno in
// un solo campo `json`, quindi oltre quella misura non si salverebbero.
// Qui ogni campo di testo più lungo di SOGLIA si salva compresso (gzip + base64) nel record stesso
// («@gz:…») e, se nemmeno così ci sta, a pezzi nell'entità Parte («@parti:chiave:n»). Leggere e scrivere
// dati non consuma crediti Base44, a differenza del caricamento di un file.
// Lo stesso file sta in ComputoTecnico, PraticheSUAP e nell'app online: se lo cambi, cambialo in tutti e tre.

export const SOGLIA = 15000;
const GZ = "@gz:";
const PARTI = "@parti:";

const aB64 = (u) => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
};
const daB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const flusso = async (dati, trasforma) => new Uint8Array(await new Response(new Blob([dati]).stream().pipeThrough(trasforma)).arrayBuffer());
export const comprimi = async (testo) => aB64(await flusso(testo, new CompressionStream("gzip")));
export const decomprimi = async (b64) => new TextDecoder().decode(await flusso(daB64(b64), new DecompressionStream("gzip")));

const righe = (r) => (Array.isArray(r) ? r : r?.items ?? []);
const nuovaChiave = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
const chiaviParti = (rec) => Object.values(rec ?? {}).filter((v) => typeof v === "string" && v.startsWith(PARTI)).map((v) => v.split(":")[1]);

// Avvolge un'entità (b44.entities.X) con gli stessi metodi: chi la usa vede sempre i testi interi.
// Parte = b44.entities.Parte (chiave, i, s). Le parti vecchie si cancellano dopo il salvataggio nuovo.
export function avvolgi(E, Parte) {
  const impacchetta = async (dati) => {
    if (!dati || typeof dati !== "object") return dati;
    const out = { ...dati };
    for (const [k, v] of Object.entries(dati)) {
      if (typeof v !== "string" || v.length <= SOGLIA) continue;
      const z = await comprimi(v);
      if (z.length <= SOGLIA) { out[k] = GZ + z; continue; }
      const chiave = nuovaChiave(), pezzi = [];
      for (let i = 0; i < z.length; i += SOGLIA) pezzi.push({ chiave, i: pezzi.length, s: z.slice(i, i + SOGLIA) });
      for (let i = 0; i < pezzi.length; i += 20) await Parte.bulkCreate(pezzi.slice(i, i + 20));
      out[k] = `${PARTI}${chiave}:${pezzi.length}`;
    }
    return out;
  };
  const apri = async (rec) => {
    if (!rec || typeof rec !== "object") return rec;
    const out = { ...rec };
    for (const [k, v] of Object.entries(rec)) {
      if (typeof v !== "string") continue;
      if (v.startsWith(GZ)) out[k] = await decomprimi(v.slice(GZ.length));
      else if (v.startsWith(PARTI)) {
        const [chiave, n] = v.slice(PARTI.length).split(":");
        const ps = righe(await Parte.filter({ chiave }, "i", Number(n) + 5)).sort((a, b) => a.i - b.i);
        if (ps.length !== Number(n)) throw new Error("dati incompleti nell'account: riprova tra poco");
        out[k] = await decomprimi(ps.map((p) => p.s).join(""));
      }
    }
    return out;
  };
  const togliParti = async (chiavi) => {
    for (const chiave of chiavi) await Parte.deleteMany({ chiave }).catch(() => {});
  };
  const apriTutti = async (r) => Promise.all(righe(r).map(apri));
  return {
    list: async (...a) => apriTutti(await E.list(...a)),
    filter: async (...a) => apriTutti(await E.filter(...a)),
    get: async (id) => apri(await E.get(id)),
    create: async (dati) => apri(await E.create(await impacchetta(dati))),
    update: async (id, dati) => {
      const prima = chiaviParti(await E.get(id).catch(() => null));
      const r = await E.update(id, await impacchetta(dati));
      const dopo = new Set(chiaviParti(r));
      await togliParti(prima.filter((c) => !dopo.has(c)));
      return apri(r);
    },
    delete: async (id) => {
      const prima = chiaviParti(await E.get(id).catch(() => null));
      const r = await E.delete(id);
      await togliParti(prima);
      return r;
    },
    // gli aggiornamenti in tempo reale arrivano con i testi ancora compressi: si aprono prima di passarli
    subscribe: (cb) => E.subscribe(async (ev) => {
      let data = ev?.data;
      try { if (ev?.type !== "delete") data = await apri(ev.data); } catch { return; }
      cb({ ...ev, data });
    }),
  };
}
