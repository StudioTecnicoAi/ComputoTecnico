// Converte un CadDocument di acadrust nel modello compatto del visualizzatore
// (stesso formato di app/src/converti.js):
// { v, nome, unita, ext, layers:[{n,c,off,usato}], ents:[{h,l,t,c?,p:[{v,z?,f?,c?}],tx?,len?,area?,ht?,blk?,mis?}], tipi }
// I percorsi sono in coordinate di disegno, già trasformati (blocchi esplosi).

use std::collections::{BTreeMap, HashMap};
use std::f64::consts::{PI, TAU};
use std::fmt::Write;

use acadrust::entities::*;
use acadrust::types::{Color, Vector3};
use acadrust::CadDocument;

use crate::aci::ACI;

type M = [f64; 6]; // x' = a x + c y + e ; y' = b x + d y + f
const I: M = [1.0, 0.0, 0.0, 1.0, 0.0, 0.0];
const FLIP: M = [-1.0, 0.0, 0.0, 1.0, 0.0, 0.0];
type P = [f64; 2];

fn mul(m: &M, n: &M) -> M {
    [
        m[0] * n[0] + m[2] * n[1],
        m[1] * n[0] + m[3] * n[1],
        m[0] * n[2] + m[2] * n[3],
        m[1] * n[2] + m[3] * n[3],
        m[0] * n[4] + m[2] * n[5] + m[4],
        m[1] * n[4] + m[3] * n[5] + m[5],
    ]
}
fn ap(m: &M, x: f64, y: f64) -> P {
    [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
}
fn scala(m: &M) -> f64 {
    (m[0] * m[3] - m[1] * m[2]).abs().sqrt()
}
fn r4(v: f64) -> f64 {
    let r = (v * 1e4).round() / 1e4;
    if r == 0.0 { 0.0 } else { r }
}
fn hex(n: u32) -> String {
    format!("#{:06x}", n & 0xffffff)
}

fn arc_pts(cx: f64, cy: f64, r: f64, a0: f64, sweep: f64) -> Vec<P> {
    let n = ((sweep.abs() / TAU) * 72.0).ceil().max(8.0) as usize;
    (0..=n)
        .map(|i| {
            let a = a0 + sweep * i as f64 / n as f64;
            [cx + r * a.cos(), cy + r * a.sin()]
        })
        .collect()
}
fn sweep_ccw(a0: f64, a1: f64) -> f64 {
    let mut sw = a1 - a0;
    while sw <= 0.0 {
        sw += TAU;
    }
    sw.min(TAU)
}

// segmento di polilinea con bulge: punti dopo p0 (p1 compreso)
fn bulge_pts(p0: P, p1: P, b: f64, out: &mut Vec<P>) {
    if b.abs() < 1e-12 {
        out.push(p1);
        return;
    }
    let th = 4.0 * b.atan();
    let (dx, dy) = (p1[0] - p0[0], p1[1] - p0[1]);
    let c = dx.hypot(dy);
    if c < 1e-12 {
        out.push(p1);
        return;
    }
    let r = c / (2.0 * (th / 2.0).sin());
    let (mx, my) = ((p0[0] + p1[0]) / 2.0, (p0[1] + p1[1]) / 2.0);
    let d = r * (th / 2.0).cos();
    let (nx, ny) = (-dy / c, dx / c);
    let (cx, cy) = (mx + nx * d, my + ny * d);
    let a0 = (p0[1] - cy).atan2(p0[0] - cx);
    let rr = (p0[0] - cx).hypot(p0[1] - cy);
    let n = ((th.abs() / TAU) * 48.0).ceil().max(2.0) as usize;
    for i in 1..n {
        let a = a0 + th * i as f64 / n as f64;
        out.push([cx + rr * a.cos(), cy + rr * a.sin()]);
    }
    out.push(p1);
}
fn bulge_len(p0: P, p1: P, b: f64) -> f64 {
    let c = (p1[0] - p0[0]).hypot(p1[1] - p0[1]);
    if b.abs() < 1e-12 {
        return c;
    }
    let th = 4.0 * b.atan();
    let s = (th.abs() / 2.0).sin();
    if s.abs() < 1e-15 {
        return c;
    }
    (c / (2.0 * s) * th).abs()
}

fn bspline_pts(deg: usize, ctrl: &[P], knots_in: &[f64], weights: &[f64]) -> Vec<P> {
    let n = ctrl.len();
    if n < 2 {
        return ctrl.to_vec();
    }
    let deg = deg.max(1).min(n - 1);
    let knots: Vec<f64> = if knots_in.len() == n + deg + 1 {
        knots_in.to_vec()
    } else {
        (0..=n + deg)
            .map(|i| if i <= deg { 0.0 } else if i >= n { (n - deg) as f64 } else { (i - deg) as f64 })
            .collect()
    };
    let w: Vec<f64> = if weights.len() == n { weights.to_vec() } else { vec![1.0; n] };
    let (t0, t1) = (knots[deg], knots[n]);
    let steps = (n * 12).clamp(24, 400);
    let mut out = Vec::with_capacity(steps + 1);
    let mut d = vec![[0.0f64; 3]; deg + 1];
    for s in 0..=steps {
        let t = if s == steps { t1 - 1e-10 } else { t0 + (t1 - t0) * s as f64 / steps as f64 };
        let mut k = deg;
        while k < n - 1 && t >= knots[k + 1] {
            k += 1;
        }
        for j in 0..=deg {
            let p = ctrl[k - deg + j];
            let ww = w[k - deg + j];
            d[j] = [p[0] * ww, p[1] * ww, ww];
        }
        for r in 1..=deg {
            for j in (r..=deg).rev() {
                let i = k - deg + j;
                let den = knots[i + deg + 1 - r] - knots[i];
                let a = if den == 0.0 { 0.0 } else { (t - knots[i]) / den };
                for q in 0..3 {
                    d[j][q] = (1.0 - a) * d[j - 1][q] + a * d[j][q];
                }
            }
        }
        let z = if d[deg][2] == 0.0 { 1.0 } else { d[deg][2] };
        out.push([d[deg][0] / z, d[deg][1] / z]);
    }
    out
}
// curva per punti di passaggio (Catmull-Rom)
fn fit_pts(pts: &[P]) -> Vec<P> {
    if pts.len() < 3 {
        return pts.to_vec();
    }
    let mut out = vec![pts[0]];
    for i in 0..pts.len() - 1 {
        let p0 = if i > 0 { pts[i - 1] } else { pts[i] };
        let (p1, p2) = (pts[i], pts[i + 1]);
        let p3 = if i + 2 < pts.len() { pts[i + 2] } else { p2 };
        for s in 1..=12 {
            let t = s as f64 / 12.0;
            let (t2, t3) = (t * t, t * t * t);
            let f = |k: usize| {
                0.5 * (2.0 * p1[k] + (-p0[k] + p2[k]) * t + (2.0 * p0[k] - 5.0 * p1[k] + 4.0 * p2[k] - p3[k]) * t2
                    + (-p0[k] + 3.0 * p1[k] - 3.0 * p2[k] + p3[k]) * t3)
            };
            out.push([f(0), f(1)]);
        }
    }
    out
}

fn poly_len(pts: &[P], closed: bool) -> f64 {
    let mut l: f64 = pts.windows(2).map(|w| (w[1][0] - w[0][0]).hypot(w[1][1] - w[0][1])).sum();
    if closed && pts.len() > 2 {
        let (a, b) = (pts[0], pts[pts.len() - 1]);
        l += (a[0] - b[0]).hypot(a[1] - b[1]);
    }
    l
}
fn poly_area(pts: &[P]) -> f64 {
    let n = pts.len();
    if n < 3 {
        return 0.0;
    }
    let mut a = 0.0;
    let mut j = n - 1;
    for i in 0..n {
        a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
        j = i;
    }
    a / 2.0
}
fn dentro(pt: P, poly: &[P]) -> bool {
    let mut c = false;
    let n = poly.len();
    let mut j = n - 1;
    for i in 0..n {
        let (xi, yi, xj, yj) = (poly[i][0], poly[i][1], poly[j][0], poly[j][1]);
        if (yi > pt[1]) != (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi {
            c = !c;
        }
        j = i;
    }
    c
}

// pulizia codici di formattazione MTEXT (come pulisciMtext in converti.js)
pub fn pulisci_mtext(s: &str) -> String {
    let c: Vec<char> = s.chars().collect();
    let mut o = String::with_capacity(s.len());
    let mut i = 0;
    while i < c.len() {
        let ch = c[i];
        if ch == '\\' && i + 1 < c.len() {
            let k = c[i + 1];
            match k {
                'P' => { o.push('\n'); i += 2; continue; }
                'A' | 'C' | 'c' | 'F' | 'f' | 'H' | 'h' | 'Q' | 'q' | 'T' | 't' | 'W' | 'w' | 'p' => {
                    // \X...; : salta fino al ';'
                    let mut j = i + 2;
                    while j < c.len() && c[j] != ';' && c[j] != '\\' { j += 1; }
                    if j < c.len() && c[j] == ';' { i = j + 1; continue; }
                    o.push(ch); i += 1; continue;
                }
                'S' => {
                    // \Sa^b; \Sa/b; \Sa#b; -> a/b
                    let mut j = i + 2;
                    while j < c.len() && c[j] != ';' { j += 1; }
                    if j < c.len() {
                        let corpo: String = c[i + 2..j].iter().collect();
                        if let Some(p) = corpo.rfind(|x| x == '^' || x == '#' || x == '/') {
                            o.push_str(&corpo[..p]);
                            o.push('/');
                            o.push_str(&corpo[p + 1..]);
                        } else {
                            o.push_str(&corpo);
                        }
                        i = j + 1;
                        continue;
                    }
                    o.push(ch); i += 1; continue;
                }
                'L' | 'l' | 'O' | 'o' | 'K' | 'k' => { i += 2; continue; }
                '~' => { o.push(' '); i += 2; continue; }
                '\\' => { o.push('\\'); i += 2; continue; }
                '{' | '}' => { o.push(k); i += 2; continue; }
                _ => {}
            }
        }
        if ch == '{' || ch == '}' { i += 1; continue; }
        o.push(ch);
        i += 1;
    }
    simboli(&o)
}
fn simboli(s: &str) -> String {
    if !s.contains("%%") {
        return s.to_string();
    }
    s.replace("%%c", "Ø").replace("%%C", "Ø").replace("%%d", "°").replace("%%D", "°").replace("%%p", "±").replace("%%P", "±")
}

#[derive(Clone, PartialEq)]
enum Col {
    Layer,
    Blocco,
    Hex(u32),
}
fn col_ent(c: &Color) -> Col {
    match c {
        Color::ByLayer | Color::None => Col::Layer,
        Color::ByBlock => Col::Blocco,
        Color::Index(i) => {
            if *i == 0 { Col::Blocco } else { Col::Hex(ACI[*i as usize]) }
        }
        Color::Rgb { r, g, b } => Col::Hex(((*r as u32) << 16) | ((*g as u32) << 8) | *b as u32),
    }
}

struct Percorso {
    v: Vec<P>,
    z: bool,
    f: bool,
    c: Option<u32>,
}
struct Testo {
    x: f64,
    y: f64,
    h: f64,
    r: f64,
    s: String,
    al: u8,
    va: char,
    c: Option<u32>,
}
#[derive(Default)]
struct Geo {
    p: Vec<Percorso>,
    tx: Vec<Testo>,
    len: f64,
    area: Option<f64>,
    ht: u8,
}
impl Geo {
    fn add(&mut self, m: &M, pts: Vec<P>, z: bool, f: bool) {
        if pts.is_empty() {
            return;
        }
        let v = pts.into_iter().map(|[x, y]| ap(m, x, y)).collect();
        self.p.push(Percorso { v, z, f, c: None });
    }
}

pub fn nome_tipo(e: &EntityType) -> &'static str {
    match e {
        EntityType::Line(_) => "LINE",
        EntityType::LwPolyline(_) => "LWPOLYLINE",
        EntityType::Polyline2D(_) => "POLYLINE2D",
        EntityType::Polyline3D(_) | EntityType::Polyline(_) => "POLYLINE3D",
        EntityType::Circle(_) => "CIRCLE",
        EntityType::Arc(_) => "ARC",
        EntityType::Ellipse(_) => "ELLIPSE",
        EntityType::Spline(_) => "SPLINE",
        EntityType::Solid(s) => if s.is_trace { "TRACE" } else { "SOLID" },
        EntityType::Face3D(_) => "3DFACE",
        EntityType::Hatch(_) => "HATCH",
        EntityType::Text(_) => "TEXT",
        EntityType::MText(_) => "MTEXT",
        EntityType::AttributeEntity(_) => "ATTRIB",
        EntityType::AttributeDefinition(_) => "ATTDEF",
        EntityType::Leader(_) => "LEADER",
        EntityType::MultiLeader(_) => "MULTILEADER",
        EntityType::Insert(_) => "INSERT",
        EntityType::Dimension(_) => "DIMENSION",
        EntityType::Point(_) => "POINT",
        _ => "ALTRO",
    }
}

struct Conv<'a> {
    doc: &'a CadDocument,
    // nome blocco -> (punto base, handle entità)
    blocchi: HashMap<String, (P, &'a [acadrust::types::Handle])>,
}

fn ocs(m: &M, n: &Vector3) -> M {
    if n.z < 0.0 { mul(m, &FLIP) } else { *m }
}

impl<'a> Conv<'a> {
    fn new(doc: &'a CadDocument) -> Self {
        let mut blocchi = HashMap::new();
        for br in doc.block_records.iter() {
            let base = match doc.get_entity(br.block_entity_handle) {
                Some(EntityType::Block(b)) => [b.base_point.x, b.base_point.y],
                _ => [0.0, 0.0],
            };
            blocchi.insert(br.name.to_uppercase(), (base, br.entity_handles.as_slice()));
        }
        Conv { doc, blocchi }
    }

    fn testo(&self, out: &mut Geo, m: &M, s: String, p: P, h: f64, rot: f64, al: u8, va: char) {
        if s.trim().is_empty() {
            return;
        }
        let [x, y] = ap(m, p[0], p[1]);
        let rot_m = m[1].atan2(m[0]);
        let h = if h > 0.0 { h } else { 2.5 };
        out.tx.push(Testo { x, y, h: h * scala(m), r: rot + rot_m, s, al, va, c: None });
    }

    fn blocco(&self, out: &mut Geo, nome: &str, m2: &M, depth: u32) {
        let Some((_, figli)) = self.blocchi.get(&nome.to_uppercase()) else { return };
        for h in figli.iter() {
            let Some(ch) = self.doc.get_entity(*h) else { continue };
            if ch.common().invisible || matches!(ch, EntityType::AttributeDefinition(_)) {
                continue;
            }
            let g = self.geom(ch, m2, depth + 1);
            let col = match col_ent(&ch.common().color) { Col::Hex(c) => Some(c), _ => None };
            for mut p in g.p {
                if col.is_some() && p.c.is_none() { p.c = col; }
                out.p.push(p);
            }
            for mut t in g.tx {
                if col.is_some() && t.c.is_none() { t.c = col; }
                out.tx.push(t);
            }
        }
    }

    fn geom(&self, e: &EntityType, m: &M, depth: u32) -> Geo {
        let mut out = Geo::default();
        match e {
            EntityType::Line(l) => {
                let (a, b) = ([l.start.x, l.start.y], [l.end.x, l.end.y]);
                out.add(m, vec![a, b], false, false);
                out.len = (b[0] - a[0]).hypot(b[1] - a[1]) * scala(m);
            }
            EntityType::LwPolyline(pl) => {
                let mm = ocs(m, &pl.normal);
                let vs: Vec<(P, f64)> = pl.vertices.iter().map(|v| ([v.location.x, v.location.y], v.bulge)).collect();
                self.poly(&mut out, &mm, &vs, pl.is_closed, None);
            }
            EntityType::Polyline2D(pl) => {
                let fl = pl.flags.bits();
                if fl & (16 | 64) != 0 { return out; } // maglie
                let mm = ocs(m, &pl.normal);
                let vs: Vec<(P, f64)> = pl.vertices.iter().filter(|v| v.flags.bits() & 16 == 0)
                    .map(|v| ([v.location.x, v.location.y], v.bulge)).collect();
                self.poly(&mut out, &mm, &vs, fl & 1 != 0, None);
            }
            EntityType::Polyline3D(pl) => {
                if pl.flags.is_polyface_mesh || pl.flags.is_3d_mesh { return out; }
                let vs: Vec<(P, f64)> = pl.vertices.iter().filter(|v| v.flags & 16 == 0)
                    .map(|v| ([v.position.x, v.position.y], 0.0)).collect();
                let zs: Vec<f64> = pl.vertices.iter().filter(|v| v.flags & 16 == 0).map(|v| v.position.z).collect();
                self.poly(&mut out, m, &vs, pl.flags.closed, Some(&zs));
            }
            EntityType::Polyline(pl) => {
                let fl = pl.flags.bits();
                if fl & (16 | 64) != 0 { return out; }
                let vs: Vec<(P, f64)> = pl.vertices.iter().filter(|v| v.flags.bits() & 16 == 0)
                    .map(|v| ([v.location.x, v.location.y], 0.0)).collect();
                let zs: Vec<f64> = pl.vertices.iter().filter(|v| v.flags.bits() & 16 == 0).map(|v| v.location.z).collect();
                self.poly(&mut out, m, &vs, fl & 1 != 0, Some(&zs));
            }
            EntityType::Circle(c) => {
                let mm = ocs(m, &c.normal);
                let k = scala(&mm);
                out.add(&mm, arc_pts(c.center.x, c.center.y, c.radius, 0.0, TAU), true, false);
                out.len = TAU * c.radius * k;
                out.area = Some(PI * c.radius * c.radius * k * k);
            }
            EntityType::Arc(a) => {
                let mm = ocs(m, &a.normal);
                let sw = sweep_ccw(a.start_angle, a.end_angle);
                out.add(&mm, arc_pts(a.center.x, a.center.y, a.radius, a.start_angle, sw), false, false);
                out.len = sw * a.radius * scala(&mm);
            }
            EntityType::Ellipse(el) => {
                let (ax, ay) = (el.major_axis.x, el.major_axis.y);
                let n = &el.normal;
                // asse minore = normale × asse maggiore (proiettato sul piano XY)
                let (mx, my) = (n.y * el.major_axis.z - n.z * ay, n.z * ax - n.x * el.major_axis.z);
                let ml = mx.hypot(my).max(1e-300);
                let la = ax.hypot(ay);
                let rt = el.minor_axis_ratio.abs();
                let (bx, by) = (mx / ml * la * rt, my / ml * la * rt);
                let a0 = el.start_parameter;
                let mut sw = el.end_parameter - a0;
                while sw <= 0.0 { sw += TAU; }
                let full = (sw - TAU).abs() < 1e-6 || sw > TAU;
                if full { sw = TAU; }
                let pts: Vec<P> = (0..=96).map(|i| {
                    let t = a0 + sw * i as f64 / 96.0;
                    [el.center.x + ax * t.cos() + bx * t.sin(), el.center.y + ay * t.cos() + by * t.sin()]
                }).collect();
                let k = scala(m);
                out.len = poly_len(&pts, false) * k;
                if full { out.area = Some(PI * la * bx.hypot(by) * k * k); }
                out.add(m, pts, full, false);
            }
            EntityType::Spline(sp) => {
                let pts = if sp.control_points.len() >= 2 {
                    let cps: Vec<P> = sp.control_points.iter().map(|p| [p.x, p.y]).collect();
                    let w: &[f64] = if sp.flags.rational { &sp.weights } else { &[] };
                    bspline_pts(if sp.degree > 0 { sp.degree as usize } else { 3 }, &cps, &sp.knots, w)
                } else {
                    fit_pts(&sp.fit_points.iter().map(|p| [p.x, p.y]).collect::<Vec<_>>())
                };
                let closed = sp.flags.closed;
                let k = scala(m);
                out.len = poly_len(&pts, false) * k;
                if closed { out.area = Some(poly_area(&pts).abs() * k * k); }
                out.add(m, pts, closed, false);
            }
            EntityType::Solid(s) => {
                let mm = ocs(m, &s.normal);
                let c = [&s.first_corner, &s.second_corner, &s.fourth_corner, &s.third_corner];
                let mut pts: Vec<P> = c.iter().map(|p| [p.x, p.y]).collect();
                pts.dedup_by(|a, b| (a[0] - b[0]).abs() < 1e-12 && (a[1] - b[1]).abs() < 1e-12);
                let k = scala(&mm);
                out.area = Some(poly_area(&pts).abs() * k * k);
                out.add(&mm, pts, true, true);
            }
            EntityType::Face3D(f) => {
                let c = [&f.first_corner, &f.second_corner, &f.third_corner, &f.fourth_corner];
                let mut pts: Vec<P> = c.iter().map(|p| [p.x, p.y]).collect();
                pts.dedup_by(|a, b| (a[0] - b[0]).abs() < 1e-12 && (a[1] - b[1]).abs() < 1e-12);
                let k = scala(m);
                out.area = Some(poly_area(&pts).abs() * k * k);
                out.add(m, pts, true, false);
            }
            EntityType::Hatch(h) => self.retino(&mut out, h, m),
            EntityType::Text(t) => {
                let mm = ocs(m, &t.normal);
                use TextHorizontalAlignment as H;
                use TextVerticalAlignment as V;
                let allineato = t.horizontal_alignment != H::Left || t.vertical_alignment != V::Baseline;
                let p = match (&t.alignment_point, allineato) {
                    (Some(a), true) if a.x != 0.0 || a.y != 0.0 => [a.x, a.y],
                    _ => [t.insertion_point.x, t.insertion_point.y],
                };
                let al = match t.horizontal_alignment { H::Center | H::Middle => 1, H::Right => 2, _ => 0 };
                let va = match (t.horizontal_alignment, t.vertical_alignment) {
                    (_, V::Top) => 't',
                    (H::Middle, _) | (_, V::Middle) => 'm',
                    _ => 'b',
                };
                self.testo(&mut out, &mm, simboli(&t.value), p, t.height, t.rotation, al, va);
            }
            EntityType::AttributeEntity(a) => {
                if a.flags.invisible || a.common.invisible { return out; }
                let mm = ocs(m, &a.normal);
                use acadrust::entities::attribute_definition::{HorizontalAlignment as H, VerticalAlignment as V};
                let allineato = a.horizontal_alignment != H::Left || a.vertical_alignment != V::Baseline;
                let p = if allineato && (a.alignment_point.x != 0.0 || a.alignment_point.y != 0.0) {
                    [a.alignment_point.x, a.alignment_point.y]
                } else {
                    [a.insertion_point.x, a.insertion_point.y]
                };
                let al = match a.horizontal_alignment { H::Center | H::Middle => 1, H::Right => 2, _ => 0 };
                let va = match (a.horizontal_alignment, a.vertical_alignment) {
                    (_, V::Top) => 't',
                    (H::Middle, _) | (_, V::Middle) => 'm',
                    _ => 'b',
                };
                let s = if a.is_multiline { pulisci_mtext(&a.value) } else { simboli(&a.value) };
                self.testo(&mut out, &mm, s, p, a.height, a.rotation, al, va);
            }
            EntityType::MText(t) => {
                let rot = match &t.dwg_x_direction {
                    Some(d) if d.x != 0.0 || d.y != 0.0 => d.y.atan2(d.x),
                    _ => t.rotation,
                };
                let at = t.attachment_point as u8;
                let at = if (1..=9).contains(&at) { at } else { 1 };
                let al = (at - 1) % 3;
                let va = if at <= 3 { 't' } else if at <= 6 { 'm' } else { 'b' };
                self.testo(&mut out, m, pulisci_mtext(&t.value), [t.insertion_point.x, t.insertion_point.y], t.height, rot, al, va);
            }
            EntityType::Leader(l) => {
                let vs: Vec<P> = l.vertices.iter().map(|v| [v.x, v.y]).collect();
                out.add(m, vs, false, false);
            }
            EntityType::MultiLeader(ml) => {
                let ctx = &ml.context;
                for root in &ctx.leader_roots {
                    for line in &root.lines {
                        let mut vs: Vec<P> = line.points.iter().map(|v| [v.x, v.y]).collect();
                        vs.push([root.connection_point.x, root.connection_point.y]);
                        if vs.len() >= 2 { out.add(m, vs, false, false); }
                    }
                }
                if ctx.has_text_contents {
                    let d = &ctx.text_direction;
                    let rot = if d.x != 0.0 || d.y != 0.0 { d.y.atan2(d.x) } else { ctx.text_rotation };
                    self.testo(&mut out, m, pulisci_mtext(&ctx.text_string),
                        [ctx.text_location.x, ctx.text_location.y], ctx.text_height, rot, 0, 't');
                }
                if ctx.has_block_contents && depth <= 8 {
                    if let Some(bh) = ctx.block_content_handle {
                        if let Some(br) = self.doc.block_records.iter().find(|b| b.handle == bh) {
                            let ip = &ctx.block_content_location;
                            let s = &ctx.block_content_scale;
                            let (c, sn) = (ctx.block_rotation.cos(), ctx.block_rotation.sin());
                            let base = self.blocchi.get(&br.name.to_uppercase()).map(|b| b.0).unwrap_or([0.0, 0.0]);
                            let sx = if s.x != 0.0 { s.x } else { 1.0 };
                            let sy = if s.y != 0.0 { s.y } else { 1.0 };
                            let bm = mul(&[c, sn, -sn, c, ip.x, ip.y], &mul(&[sx, 0.0, 0.0, sy, 0.0, 0.0], &[1.0, 0.0, 0.0, 1.0, -base[0], -base[1]]));
                            self.blocco(&mut out, &br.name, &mul(m, &bm), depth);
                        }
                    }
                }
            }
            EntityType::Insert(ins) => {
                if depth > 8 { return out; }
                let mm = ocs(m, &ins.normal);
                let Some((base, _)) = self.blocchi.get(&ins.block_name.to_uppercase()) else { return out };
                let (c, s) = (ins.rotation.cos(), ins.rotation.sin());
                let (sx, sy) = (ins.x_scale(), ins.y_scale());
                let cols = ins.column_count.max(1);
                let rows = ins.row_count.max(1);
                for r in 0..rows {
                    for q in 0..cols {
                        // le serie (MINSERT) sono nel sistema ruotato del blocco
                        let ox = q as f64 * ins.column_spacing;
                        let oy = r as f64 * ins.row_spacing;
                        let ip = [ins.insert_point.x + c * ox - s * oy, ins.insert_point.y + s * ox + c * oy];
                        let bm = mul(&[c, s, -s, c, ip[0], ip[1]], &mul(&[sx, 0.0, 0.0, sy, 0.0, 0.0], &[1.0, 0.0, 0.0, 1.0, -base[0], -base[1]]));
                        self.blocco(&mut out, &ins.block_name, &mul(&mm, &bm), depth);
                    }
                }
                for a in &ins.attributes {
                    let g = self.geom(&EntityType::AttributeEntity(a.clone()), m, depth + 1);
                    out.tx.extend(g.tx);
                }
            }
            EntityType::Dimension(d) => {
                if depth > 8 { return out; }
                let b = d.base();
                let mm = ocs(m, &b.normal);
                self.blocco(&mut out, &b.block_name, &mm, depth);
            }
            _ => {}
        }
        out
    }

    // polilinea (con bulge) in coordinate locali già orientate da mm
    fn poly(&self, out: &mut Geo, mm: &M, vs: &[(P, f64)], closed: bool, zs: Option<&[f64]>) {
        let n = vs.len();
        if n < 1 { return; }
        let mut pts = Vec::with_capacity(n + 1);
        pts.push(vs[0].0);
        let mut l = 0.0;
        let segs = if closed { n } else { n - 1 };
        for i in 0..segs {
            let (p0, b) = vs[i];
            let p1 = vs[(i + 1) % n].0;
            match zs {
                Some(z) => {
                    l += (p1[0] - p0[0]).hypot(p1[1] - p0[1]).hypot(z[(i + 1) % n] - z[i]);
                    pts.push(p1);
                }
                None => {
                    l += bulge_len(p0, p1, b);
                    bulge_pts(p0, p1, b, &mut pts);
                }
            }
        }
        let chiusa = closed || (n > 2 && (vs[0].0[0] - vs[n - 1].0[0]).hypot(vs[0].0[1] - vs[n - 1].0[1]) < 1e-9);
        let k = scala(mm);
        out.len = l * k;
        if chiusa { out.area = Some(poly_area(&pts).abs() * k * k); }
        out.add(mm, pts, chiusa, false);
    }

    fn retino(&self, out: &mut Geo, h: &Hatch, m: &M) {
        let mm = ocs(m, &h.normal);
        let mut loops: Vec<Vec<P>> = Vec::new();
        for bp in &h.paths {
            let mut pts: Vec<P> = Vec::new();
            let mut primo_lato = 0usize;
            for ed in &bp.edges {
                let seg: Vec<P> = match ed {
                    BoundaryEdge::Polyline(pl) => {
                        let vs = &pl.vertices;
                        if vs.is_empty() { continue; }
                        let mut s = vec![[vs[0].x, vs[0].y]];
                        let n = vs.len();
                        let segs = if pl.is_closed || n > 2 { n } else { n - 1 };
                        for i in 0..segs {
                            let q = &vs[(i + 1) % n];
                            bulge_pts([vs[i].x, vs[i].y], [q.x, q.y], vs[i].z, &mut s);
                        }
                        s
                    }
                    BoundaryEdge::Line(l) => vec![[l.start.x, l.start.y], [l.end.x, l.end.y]],
                    BoundaryEdge::CircularArc(a) => {
                        // lato orario: gli angoli sono memorizzati specchiati (va da -inizio a -fine)
                        let sw = sweep_ccw(a.start_angle, a.end_angle);
                        if a.counter_clockwise {
                            arc_pts(a.center.x, a.center.y, a.radius, a.start_angle, sw)
                        } else {
                            arc_pts(a.center.x, a.center.y, a.radius, -a.start_angle, -sw)
                        }
                    }
                    BoundaryEdge::EllipticArc(a) => {
                        let (ax, ay) = (a.major_axis_endpoint.x, a.major_axis_endpoint.y);
                        let rt = a.minor_axis_ratio.abs();
                        let (bx, by) = (-ay * rt, ax * rt);
                        let sw = sweep_ccw(a.start_angle, a.end_angle);
                        let sg = if a.counter_clockwise { 1.0 } else { -1.0 };
                        (0..=48).map(|i| {
                            let t = sg * (a.start_angle + sw * i as f64 / 48.0);
                            [a.center.x + ax * t.cos() + bx * t.sin(), a.center.y + ay * t.cos() + by * t.sin()]
                        }).collect()
                    }
                    BoundaryEdge::Spline(sp) => {
                        if sp.control_points.len() >= 2 {
                            let cps: Vec<P> = sp.control_points.iter().map(|p| [p.x, p.y]).collect();
                            let w: Vec<f64> = if sp.rational { sp.control_points.iter().map(|p| p.z).collect() } else { vec![] };
                            bspline_pts(if sp.degree > 0 { sp.degree as usize } else { 3 }, &cps, &sp.knots, &w)
                        } else {
                            fit_pts(&sp.fit_points.iter().map(|p| [p.x, p.y]).collect::<Vec<_>>())
                        }
                    }
                };
                if seg.is_empty() { continue; }
                if primo_lato > 0 && primo_lato == pts.len() {
                    // secondo lato: se si attacca all'inizio del primo, il primo va girato
                    let d = |p: P, q: P| (p[0] - q[0]).hypot(p[1] - q[1]);
                    let (s0, s1) = (seg[0], seg[seg.len() - 1]);
                    let (p0, p1) = (pts[0], pts[pts.len() - 1]);
                    if d(p0, s0).min(d(p0, s1)) < d(p1, s0).min(d(p1, s1)) { pts.reverse(); }
                }
                if let Some(last) = pts.last().copied() {
                    let mut seg = seg;
                    let da = (seg[0][0] - last[0]).hypot(seg[0][1] - last[1]);
                    let db = (seg[seg.len() - 1][0] - last[0]).hypot(seg[seg.len() - 1][1] - last[1]);
                    if db < da { seg.reverse(); }
                    pts.extend_from_slice(&seg[1..]);
                } else {
                    pts.extend(seg);
                    primo_lato = pts.len();
                }
            }
            if pts.len() > 2 { loops.push(pts); }
        }
        // area con annidamento pari/dispari
        let aree: Vec<f64> = loops.iter().map(|l| poly_area(l).abs()).collect();
        let mut a_tot = 0.0;
        for (i, lp) in loops.iter().enumerate() {
            let a = aree[i];
            let d = loops.iter().enumerate().filter(|(j, o)| *j != i && aree[*j] > a && dentro(lp[0], o)).count();
            a_tot += if d % 2 == 1 { -a } else { a };
        }
        let solida = h.is_solid || h.pattern.name.eq_ignore_ascii_case("SOLID");
        let k = scala(&mm);
        for lp in loops { out.add(&mm, lp, true, true); }
        out.ht = if solida { 1 } else { 2 };
        out.area = Some(a_tot * k * k);
    }
}

// --- scrittura JSON
fn num(o: &mut String, v: f64) {
    let r = r4(v);
    if r.is_finite() { let _ = write!(o, "{}", r); } else { o.push('0'); }
}
fn stringa(o: &mut String, s: &str) {
    o.push('"');
    for ch in s.chars() {
        match ch {
            '"' => o.push_str("\\\""),
            '\\' => o.push_str("\\\\"),
            '\n' => o.push_str("\\n"),
            '\r' => o.push_str("\\r"),
            '\t' => o.push_str("\\t"),
            c if (c as u32) < 0x20 => { let _ = write!(o, "\\u{:04x}", c as u32); }
            c => o.push(c),
        }
    }
    o.push('"');
}

pub fn converti(doc: &CadDocument, nome: &str) -> String {
    let mut layers: Vec<(String, u32, bool)> = Vec::new();
    let mut l_idx: HashMap<String, usize> = HashMap::new();
    for l in doc.layers.iter() {
        let col = match &l.color {
            Color::Rgb { r, g, b } => ((*r as u32) << 16) | ((*g as u32) << 8) | *b as u32,
            Color::Index(i) => ACI[*i as usize],
            _ => 0xffffff,
        };
        l_idx.insert(l.name.clone(), layers.len());
        layers.push((l.name.clone(), col, l.flags.off || l.flags.frozen));
    }
    let conv = Conv::new(doc);
    let mut o = String::with_capacity(1 << 20);
    let mut tipi: BTreeMap<&'static str, usize> = BTreeMap::new();
    let (mut minx, mut miny, mut maxx, mut maxy) = (f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY);
    let mut usati: Vec<bool> = Vec::new();
    let mut ents = String::with_capacity(1 << 20);
    let mut primo = true;
    for e in doc.model_space_entities() {
        let com = e.common();
        if com.invisible { continue; }
        let g = conv.geom(e, &I, 0);
        if g.p.is_empty() && g.tx.is_empty() { continue; }
        let t = nome_tipo(e);
        *tipi.entry(t).or_insert(0) += 1;
        let li = match l_idx.get(&com.layer) {
            Some(i) => *i,
            None => {
                l_idx.insert(com.layer.clone(), layers.len());
                layers.push((com.layer.clone(), 0xffffff, false));
                layers.len() - 1
            }
        };
        if usati.len() <= li { usati.resize(li + 1, false); }
        usati[li] = true;
        if !primo { ents.push(','); }
        primo = false;
        let _ = write!(ents, "{{\"h\":\"{:X}\",\"l\":{},\"t\":\"{}\"", com.handle.value(), li, t);
        if let Col::Hex(c) = col_ent(&com.color) { let _ = write!(ents, ",\"c\":\"{}\"", hex(c)); }
        ents.push_str(",\"p\":[");
        for (i, p) in g.p.iter().enumerate() {
            if i > 0 { ents.push(','); }
            ents.push_str("{\"v\":[");
            for (j, [x, y]) in p.v.iter().enumerate() {
                if j > 0 { ents.push(','); }
                num(&mut ents, *x);
                ents.push(',');
                num(&mut ents, *y);
                if x.is_finite() && y.is_finite() {
                    minx = minx.min(*x); maxx = maxx.max(*x); miny = miny.min(*y); maxy = maxy.max(*y);
                }
            }
            ents.push(']');
            if p.z { ents.push_str(",\"z\":1"); }
            if p.f { ents.push_str(",\"f\":1"); }
            if let Some(c) = p.c { let _ = write!(ents, ",\"c\":\"{}\"", hex(c)); }
            ents.push('}');
        }
        ents.push(']');
        if !g.tx.is_empty() {
            ents.push_str(",\"tx\":[");
            for (i, t) in g.tx.iter().enumerate() {
                if i > 0 { ents.push(','); }
                ents.push_str("{\"x\":"); num(&mut ents, t.x);
                ents.push_str(",\"y\":"); num(&mut ents, t.y);
                ents.push_str(",\"h\":"); num(&mut ents, t.h);
                ents.push_str(",\"r\":"); num(&mut ents, t.r);
                ents.push_str(",\"s\":"); stringa(&mut ents, &t.s);
                let _ = write!(ents, ",\"al\":{},\"va\":\"{}\"", t.al, t.va);
                if let Some(c) = t.c { let _ = write!(ents, ",\"c\":\"{}\"", hex(c)); }
                ents.push('}');
                if t.x.is_finite() && t.y.is_finite() {
                    let (x, y) = (r4(t.x), r4(t.y));
                    minx = minx.min(x); maxx = maxx.max(x); miny = miny.min(y); maxy = maxy.max(y);
                }
            }
            ents.push(']');
        }
        if g.len != 0.0 && g.len.is_finite() { ents.push_str(",\"len\":"); num(&mut ents, g.len); }
        if let Some(a) = g.area { if a.is_finite() { ents.push_str(",\"area\":"); num(&mut ents, a); } }
        if g.ht > 0 { let _ = write!(ents, ",\"ht\":{}", g.ht); }
        match e {
            EntityType::Insert(ins) => { ents.push_str(",\"blk\":"); stringa(&mut ents, &ins.block_name); }
            EntityType::Dimension(d) => { ents.push_str(",\"mis\":"); num(&mut ents, d.base().actual_measurement); }
            _ => {}
        }
        ents.push('}');
    }
    if !minx.is_finite() { minx = 0.0; miny = 0.0; maxx = 1.0; maxy = 1.0; }
    o.push_str("{\"v\":1,\"nome\":");
    stringa(&mut o, nome);
    let _ = write!(o, ",\"unita\":{},\"ext\":[", doc.header.insertion_units);
    num(&mut o, minx); o.push(','); num(&mut o, miny); o.push(','); num(&mut o, maxx); o.push(','); num(&mut o, maxy);
    o.push_str("],\"layers\":[");
    for (i, (n, c, off)) in layers.iter().enumerate() {
        if i > 0 { o.push(','); }
        o.push_str("{\"n\":");
        stringa(&mut o, n);
        let _ = write!(o, ",\"c\":\"{}\",\"off\":{},\"usato\":{}}}", hex(*c), off, usati.get(i).copied().unwrap_or(false));
    }
    o.push_str("],\"ents\":[");
    o.push_str(&ents);
    o.push_str("],\"tipi\":{");
    for (i, (t, n)) in tipi.iter().enumerate() {
        if i > 0 { o.push(','); }
        let _ = write!(o, "\"{}\":{}", t, n);
    }
    o.push_str("}}");
    o
}
