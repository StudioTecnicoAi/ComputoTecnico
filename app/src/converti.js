// Converte il database di libredwg-web in un modello compatto per il visualizzatore:
// ogni entità dello spazio modello diventa {h, l, t, c, p:[percorsi], tx:[testi], len, area, blk}
// I percorsi sono in coordinate di disegno, già trasformati (blocchi esplosi).
import { ACI } from "./aci.js";

const TAU = Math.PI * 2;
const R = (v) => Math.round(v * 1e4) / 1e4;
const hex = (n) => "#" + (n & 0xffffff).toString(16).padStart(6, "0");

// --- matrici 2D affini [a,b,c,d,e,f]: x' = a x + c y + e ; y' = b x + d y + f
const I = [1, 0, 0, 1, 0, 0];
const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const det = (m) => m[0] * m[3] - m[1] * m[2];
const scalaM = (m) => Math.sqrt(Math.abs(det(m)));

function arcPts(cx, cy, r, a0, a1, ccw = true) {
  if (!ccw) [a0, a1] = [a1, a0];
  let sw = a1 - a0;
  while (sw <= 0) sw += TAU;
  if (sw > TAU) sw = TAU;
  const n = Math.max(8, Math.ceil((sw / TAU) * 72));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (sw * i) / n;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  if (!ccw) out.reverse();
  return out;
}

// segmento di polilinea con bulge
function bulgePts(p0, p1, b) {
  if (!b || Math.abs(b) < 1e-12) return [p1];
  const th = 4 * Math.atan(b);
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
  const c = Math.hypot(dx, dy);
  if (c < 1e-12) return [p1];
  const r = c / (2 * Math.sin(th / 2));
  const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
  const d = r * Math.cos(th / 2);
  const nx = -dy / c, ny = dx / c;
  const cx = mx + nx * d, cy = my + ny * d;
  const a0 = Math.atan2(p0[1] - cy, p0[0] - cx);
  const n = Math.max(2, Math.ceil((Math.abs(th) / TAU) * 48));
  const out = [];
  const rr = Math.hypot(p0[0] - cx, p0[1] - cy);
  for (let i = 1; i <= n; i++) {
    const a = a0 + (th * i) / n;
    out.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  out[out.length - 1] = p1;
  return out;
}
function bulgeLen(p0, p1, b) {
  const c = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (!b || Math.abs(b) < 1e-12) return c;
  const th = 4 * Math.atan(b);
  const r = c / (2 * Math.sin(Math.abs(th) / 2));
  return Math.abs(r * th);
}

function bsplinePts(deg, ctrl, knots, weights) {
  const n = ctrl.length;
  if (n < 2) return ctrl;
  if (!knots || knots.length !== n + deg + 1) {
    knots = [];
    for (let i = 0; i <= n + deg; i++) knots.push(i <= deg ? 0 : i >= n ? n - deg : i - deg);
  }
  const w = weights && weights.length === n ? weights : ctrl.map(() => 1);
  const t0 = knots[deg], t1 = knots[n];
  const steps = Math.min(400, Math.max(24, n * 12));
  const out = [];
  for (let s = 0; s <= steps; s++) {
    const t = s === steps ? t1 - 1e-10 : t0 + ((t1 - t0) * s) / steps;
    let k = deg;
    while (k < n - 1 && t >= knots[k + 1]) k++;
    const d = [];
    for (let j = 0; j <= deg; j++) {
      const p = ctrl[k - deg + j], ww = w[k - deg + j];
      d.push([p[0] * ww, p[1] * ww, ww]);
    }
    for (let r = 1; r <= deg; r++)
      for (let j = deg; j >= r; j--) {
        const i = k - deg + j;
        const den = knots[i + deg + 1 - r] - knots[i];
        const a = den === 0 ? 0 : (t - knots[i]) / den;
        d[j] = [(1 - a) * d[j - 1][0] + a * d[j][0], (1 - a) * d[j - 1][1] + a * d[j][1], (1 - a) * d[j - 1][2] + a * d[j][2]];
      }
    out.push([d[deg][0] / d[deg][2], d[deg][1] / d[deg][2]]);
  }
  return out;
}
// curva per punti di passaggio (Catmull-Rom centripeta semplificata)
function fitPts(pts) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    for (let s = 1; s <= 12; s++) {
      const t = s / 12, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  return out;
}

const polyLen = (pts, closed) => {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  if (closed && pts.length > 2) L += Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]);
  return L;
};
export const polyArea = (pts) => {
  let A = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) A += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
  return A / 2;
};
const dentro = (pt, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

// pulizia codici di formattazione MTEXT
export function pulisciMtext(s) {
  return String(s ?? "")
    .replace(/\\P/g, "\n")
    .replace(/\\[ACcFfHhQqTtWwp][^;\\]*;/g, "")
    .replace(/\\S([^;]*)[\^#/]([^;]*);/g, "$1/$2")
    .replace(/\\[LlOoKk]/g, "")
    .replace(/\\~/g, " ")
    .replace(/%%[cC]/g, "Ø").replace(/%%[dD]/g, "°").replace(/%%[pP]/g, "±")
    .replace(/[{}]/g, "")
    .replace(/\\\\/g, "\\");
}

export function converti(db, nomeFile) {
  const layers = db.tables?.LAYER?.entries ?? [];
  const lIdx = new Map();
  const outLayers = layers.map((l, i) => {
    lIdx.set(l.name, i);
    const ci = Math.abs(l.colorIndex ?? 7);
    const col = l.color && l.color !== 16777215 && l.color > 0 && l.color < 16777215 ? l.color : ACI[ci] ?? 0xffffff;
    return { n: l.name, c: hex(col), off: !!(l.off || l.frozen || (l.colorIndex ?? 0) < 0) };
  });
  const layerDi = (name) => {
    if (!lIdx.has(name)) {
      lIdx.set(name, outLayers.length);
      outLayers.push({ n: name, c: "#ffffff", off: false });
    }
    return lIdx.get(name);
  };
  const blocks = new Map();
  let msHandle = null;
  for (const b of db.tables?.BLOCK_RECORD?.entries ?? []) {
    blocks.set(b.name, b);
    if (/^\*model_space$/i.test(b.name)) msHandle = b.handle;
  }

  const colEnt = (e) => {
    const ci = e.colorIndex;
    if (e.color != null && e.color >= 0 && ci !== 256 && ci !== 0 && e.color !== 16777215 && e.color !== 0) return hex(e.color);
    if (ci == null || ci === 256) return null; // da layer
    if (ci === 0) return "BB";
    return hex(ACI[ci] ?? 0xffffff);
  };

  // genera geometria di una entità in coordinate locali, applica m
  // ritorna {p:[{v:[[x,y]...], z:closed, f:fill}], tx:[...], len, area}
  function geom(e, m, depth, colBlocco) {
    const out = { p: [], tx: [], len: 0, area: null };
    const flip = e.extrusionDirection && e.extrusionDirection.z < 0;
    const mm = flip ? mul(m, [-1, 0, 0, 1, 0, 0]) : m;
    const k = scalaM(mm);
    const T = (pts) => pts.map(([x, y]) => ap(mm, x, y));
    const add = (pts, z, f) => { if (pts.length) out.p.push({ v: T(pts), z: !!z, f: !!f }); };
    switch (e.type) {
      case "LINE": {
        const a = [e.startPoint.x, e.startPoint.y], b = [e.endPoint.x, e.endPoint.y];
        add([a, b]);
        out.len = Math.hypot(b[0] - a[0], b[1] - a[1]) * k;
        break;
      }
      case "LWPOLYLINE":
      case "POLYLINE2D":
      case "POLYLINE3D": {
        const vs = (e.vertices ?? []).filter((v) => !(v.flag & 16)); // salta punti di controllo spline
        if (vs.length < 1) break;
        const closed = e.type === "LWPOLYLINE" ? !!(e.flag & 1) || !!(e.flag & 512) : !!(e.flag & 1);
        const pts = [[vs[0].x, vs[0].y]];
        let L = 0;
        const n = vs.length;
        for (let i = 0; i < (closed ? n : n - 1); i++) {
          const p0 = [vs[i].x, vs[i].y], q = vs[(i + 1) % n], p1 = [q.x, q.y];
          if (e.type === "POLYLINE3D") L += Math.hypot(p1[0] - p0[0], p1[1] - p0[1], (q.z ?? 0) - (vs[i].z ?? 0));
          else L += bulgeLen(p0, p1, vs[i].bulge);
          pts.push(...bulgePts(p0, p1, vs[i].bulge));
        }
        // chiusa se primo == ultimo
        const chiusa = closed || (n > 2 && Math.hypot(vs[0].x - vs[n - 1].x, vs[0].y - vs[n - 1].y) < 1e-9);
        add(pts, chiusa);
        out.len = L * k;
        if (chiusa) out.area = Math.abs(polyArea(pts)) * k * k;
        break;
      }
      case "CIRCLE": {
        add(arcPts(e.center.x, e.center.y, e.radius, 0, TAU), true);
        out.len = TAU * e.radius * k;
        out.area = Math.PI * e.radius * e.radius * k * k;
        break;
      }
      case "ARC": {
        const pts = arcPts(e.center.x, e.center.y, e.radius, e.startAngle, e.endAngle);
        add(pts);
        let sw = e.endAngle - e.startAngle;
        while (sw <= 0) sw += TAU;
        out.len = sw * e.radius * k;
        break;
      }
      case "ELLIPSE": {
        const cx = e.center.x, cy = e.center.y, ax = e.majorAxisEndPoint.x, ay = e.majorAxisEndPoint.y;
        const bx = -ay * e.axisRatio, by = ax * e.axisRatio;
        let a0 = e.startAngle ?? 0, a1 = e.endAngle ?? TAU, sw = a1 - a0;
        while (sw <= 0) sw += TAU;
        const full = Math.abs(sw - TAU) < 1e-6;
        const pts = [];
        for (let i = 0; i <= 96; i++) {
          const t = a0 + (sw * i) / 96;
          pts.push([cx + ax * Math.cos(t) + bx * Math.sin(t), cy + ay * Math.cos(t) + by * Math.sin(t)]);
        }
        add(pts, full);
        out.len = polyLen(pts) * k;
        if (full) out.area = Math.PI * Math.hypot(ax, ay) * Math.hypot(bx, by) * k * k;
        break;
      }
      case "SPLINE": {
        let pts;
        const cps = (e.controlPoints ?? []).map((p) => [p.x, p.y]);
        if (cps.length >= 2) pts = bsplinePts(e.degree || 3, cps, e.knots, e.weights ?? (e.controlPoints ?? []).map((p) => p.weight ?? 1));
        else pts = fitPts((e.fitPoints ?? []).map((p) => [p.x, p.y]));
        const closed = !!(e.flag & 1);
        add(pts, closed);
        out.len = polyLen(pts) * k;
        if (closed) out.area = Math.abs(polyArea(pts)) * k * k;
        break;
      }
      case "SOLID":
      case "TRACE":
      case "3DFACE": {
        const c = [e.corner1, e.corner2, e.corner4 ?? e.corner3, e.corner3].filter(Boolean);
        const pts = e.type === "3DFACE" ? [e.corner1, e.corner2, e.corner3, e.corner4].filter(Boolean).map((p) => [p.x, p.y]) : c.map((p) => [p.x, p.y]);
        add(pts, true, e.type !== "3DFACE");
        out.area = Math.abs(polyArea(pts)) * k * k;
        break;
      }
      case "HATCH": {
        const loops = [];
        for (const bp of e.boundaryPaths ?? []) {
          let pts = [];
          if (bp.vertices) {
            const vs = bp.vertices;
            if (!vs.length) continue;
            pts.push([vs[0].x, vs[0].y]);
            for (let i = 0; i < vs.length; i++) {
              const q = vs[(i + 1) % vs.length];
              if (i === vs.length - 1 && !bp.isClosed && !bp.hasBulge) break;
              pts.push(...bulgePts([vs[i].x, vs[i].y], [q.x, q.y], vs[i].bulge));
            }
          } else {
            for (const ed of bp.edges ?? []) {
              let seg = [];
              if (ed.type === 1) seg = [[ed.start.x, ed.start.y], [ed.end.x, ed.end.y]];
              else if (ed.type === 2) seg = arcPts(ed.center.x, ed.center.y, ed.radius, ed.startAngle, ed.endAngle, ed.isCCW !== false);
              else if (ed.type === 3) {
                const ax = ed.end.x, ay = ed.end.y, rt = ed.lengthOfMinorAxis;
                const bx = -ay * rt, by = ax * rt;
                let a0 = ed.startAngle, a1 = ed.endAngle;
                if (ed.isCCW === false) [a0, a1] = [-a0, -a1];
                let sw = a1 - a0;
                if (ed.isCCW === false) { while (sw >= 0) sw -= TAU; } else while (sw <= 0) sw += TAU;
                for (let i = 0; i <= 48; i++) {
                  const t = a0 + (sw * i) / 48;
                  seg.push([ed.center.x + ax * Math.cos(t) + bx * Math.sin(t), ed.center.y + ay * Math.cos(t) + by * Math.sin(t)]);
                }
              } else if (ed.type === 4) {
                const cps = (ed.controlPoints ?? []).map((p) => [p.x, p.y]);
                seg = cps.length >= 2 ? bsplinePts(ed.degree || 3, cps, ed.knots, ed.controlPoints.map((p) => p.weight ?? 1)) : fitPts((ed.fitDatum ?? []).map((p) => [p.x, p.y]));
              }
              if (!seg.length) continue;
              if (pts.length) {
                const last = pts.at(-1);
                const dA = Math.hypot(seg[0][0] - last[0], seg[0][1] - last[1]);
                const dB = Math.hypot(seg.at(-1)[0] - last[0], seg.at(-1)[1] - last[1]);
                if (dB < dA) seg.reverse();
                pts.push(...seg.slice(1));
              } else pts.push(...seg);
            }
          }
          if (pts.length > 2) loops.push(pts);
        }
        // area con annidamento pari/dispari
        let A = 0;
        loops.forEach((lp, i) => {
          const a = Math.abs(polyArea(lp));
          let d = 0;
          loops.forEach((o, j) => { if (j !== i && Math.abs(polyArea(o)) > a && dentro(lp[0], o)) d++; });
          A += d % 2 ? -a : a;
        });
        const solida = e.solidFill === 1 || /^solid$/i.test(e.patternName ?? "");
        loops.forEach((lp) => add(lp, true, true));
        out.hatch = solida ? 1 : 2; // 1 riempimento pieno, 2 retino (disegnato trasparente)
        out.area = A * k * k;
        break;
      }
      case "TEXT":
      case "ATTRIB":
      case "MTEXT": {
        const src = e.type === "ATTRIB" && e.text && typeof e.text === "object" ? e.text : e;
        const s = e.type === "MTEXT" ? pulisciMtext(src.text) : String(src.text ?? "").replace(/%%[cC]/g, "Ø").replace(/%%[dD]/g, "°");
        if (!s.trim()) break;
        let p = e.type === "MTEXT" ? src.insertionPoint : (src.halign || src.valign) && src.endPoint && (src.endPoint.x || src.endPoint.y) ? src.endPoint : src.startPoint;
        if (!p) break;
        let rot = src.rotation ?? 0;
        if (e.type === "MTEXT" && src.direction && (src.direction.x || src.direction.y)) rot = Math.atan2(src.direction.y, src.direction.x);
        const [x, y] = ap(mm, p.x, p.y);
        const rotM = Math.atan2(mm[1], mm[0]);
        let al = 0; // 0 sx-base, 1 centro, 2 dx
        let va = "b";
        if (e.type === "MTEXT") {
          const at = src.attachmentPoint ?? 1;
          al = (at - 1) % 3;
          va = at <= 3 ? "t" : at <= 6 ? "m" : "b";
        } else {
          al = src.halign === 1 || src.halign === 4 ? 1 : src.halign === 2 ? 2 : 0;
          va = src.valign === 3 ? "t" : src.valign === 2 ? "m" : "b";
        }
        out.tx.push({ x: R(x), y: R(y), h: R((src.textHeight || 2.5) * k), r: R(rot + rotM), s, al, va });
        break;
      }
      case "LEADER": {
        const vs = (e.vertices ?? []).map((v) => [v.x, v.y]);
        add(vs);
        break;
      }
      case "POINT": {
        break;
      }
      case "INSERT":
      case "DIMENSION": {
        const b = blocks.get(e.name);
        if (!b || depth > 8) break;
        let bm = I;
        if (e.type === "INSERT") {
          const ip = e.insertionPoint ?? { x: 0, y: 0 };
          const rot = e.rotation ?? 0;
          const sx = e.xScale ?? 1, sy = e.yScale ?? 1;
          const c = Math.cos(rot), s = Math.sin(rot);
          const bp = b.basePoint ?? { x: 0, y: 0 };
          bm = mul([c, s, -s, c, ip.x, ip.y], mul([sx, 0, 0, sy, 0, 0], [1, 0, 0, 1, -bp.x, -bp.y]));
        }
        const M2 = mul(mm, bm);
        const cb = colEnt(e);
        for (const ch of b.entities ?? []) {
          if (ch.isVisible === false || ch.type === "ATTDEF") continue;
          const g = geom(ch, M2, depth + 1, cb);
          const cc = colEnt(ch);
          const col = cc && cc !== "BB" ? cc : null;
          for (const p of g.p) { if (col) p.c = col; out.p.push(p); }
          for (const t of g.tx) { if (col) t.c = col; out.tx.push(t); }
        }
        for (const a of e.attribs ?? []) {
          const g = geom(a, mm, depth + 1, cb);
          out.tx.push(...g.tx);
        }
        out.len = 0;
        break;
      }
      default:
        break;
    }
    return out;
  }

  const ents = [];
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  const tipi = {};
  for (const e of db.entities ?? []) {
    if (msHandle && e.ownerBlockRecordSoftId && e.ownerBlockRecordSoftId !== msHandle) continue;
    if (e.isVisible === false) continue;
    let g;
    try { g = geom(e, I, 0, null); } catch { continue; }
    if (!g.p.length && !g.tx.length) continue;
    tipi[e.type] = (tipi[e.type] || 0) + 1;
    const ent = { h: e.handle, l: layerDi(e.layer ?? "0"), t: e.type };
    const c = colEnt(e);
    if (c && c !== "BB") ent.c = c;
    ent.p = g.p.map((p) => {
      const flat = [];
      for (const [x, y] of p.v) {
        flat.push(R(x), R(y));
        if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
      }
      const o = { v: flat };
      if (p.z) o.z = 1;
      if (p.f) o.f = 1;
      if (p.c) o.c = p.c;
      return o;
    });
    if (g.tx.length) {
      ent.tx = g.tx;
      for (const t of g.tx) { minx = Math.min(minx, t.x); maxx = Math.max(maxx, t.x); miny = Math.min(miny, t.y); maxy = Math.max(maxy, t.y); }
    }
    if (g.len) ent.len = R(g.len);
    if (g.area != null) ent.area = R(g.area);
    if (g.hatch) ent.ht = g.hatch;
    if (e.type === "INSERT") ent.blk = e.name;
    if (e.type === "DIMENSION" && e.measurement != null) ent.mis = R(e.measurement);
    ents.push(ent);
  }
  if (!isFinite(minx)) { minx = miny = 0; maxx = maxy = 1; }
  const usati = new Set(ents.map((e) => e.l));
  return {
    v: 1,
    nome: nomeFile,
    unita: db.header?.INSUNITS ?? 0,
    ext: [R(minx), R(miny), R(maxx), R(maxy)],
    layers: outLayers.map((l, i) => ({ ...l, usato: usati.has(i) })),
    ents,
    tipi,
  };
}
