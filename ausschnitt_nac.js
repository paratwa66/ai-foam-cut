/* ausschnitt_nac.js — Reiter „Ausschnitte": Tragfläche an der Gondel (Teil der Funktion „ausschnitt",
 * ausschnitt.js ruft nur geschützt über window.AusNac).
 *
 *   Gondel    : Segmente eines DXF-Satzes wie beim Rumpf (ausschnitt_fa.js: Halter, Segmentwahl, Hoch/Tief).
 *   Tragfläche: Querschnitt an einer beliebigen Stelle der Spannweite — aus den Stationen des
 *               Tragflächendesigners (Wurzel + Außenende je Segment, gleiche Punktzahl) linear
 *               zwischen den beiden Nachbarstationen, wie der Draht die Fläche schneidet. Mit
 *               Pfeilung, Schränkung und V-Form (yRise).
 *   Schnitt   : 4-Achs: an der inneren und äußeren Gondelseite je ein Querschnitt der Tragfläche,
 *               offene Bahn — oben anfahren, hinten senkrecht einschneiden, der Profilunterseite
 *               (Gondel unter der Fläche) bzw. -oberseite (Gondel über der Fläche) nach vorne folgen,
 *               an der gewählten Stelle senkrecht hinaus. Synchron über den Sehnenanteil. */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const { T, state } = App;

  // Stationen der Tragfläche idx (Designansicht, nicht kopfüber): [{ z, pts:[{x,y}], yRise }]
  function stations(idx) {
    const L = App.wingList ? App.wingList() : [];
    const act = state.activeWing >= 0 ? state.activeWing : 0;
    if (idx == null || idx < 0 || idx >= L.length) idx = act;
    if (idx === act) { const w = App.wingDesign || App.wing; return w && w.stations ? w.stations : null; }
    const r = L[idx]; if (!r || !r.root || !Array.isArray(r.segments) || !window.Wing) return null;
    const c = r.cfg || {};
    try {
      return Wing.build({ root: r.root, segments: r.segments, twistRef: c.twistRef, points: c.points || state.cfg.points || 120,
        dihedralCut: c.dihedralCut, flipY: false, align: c.align, globalDih: c.globalDih }).stations;
    } catch (e) { return null; }
  }
  // Querschnitt bei Spannweite s (ab Wurzel): { pts:[[x,y]], le:[x,y], chord, k (Segment), out (außerhalb) }
  function sectionAt(st, s) {
    if (!st || st.length < 2) return null;
    const zMax = st[st.length - 1].z, out = s < -1e-6 || s > zMax + 1e-6;
    const sc = Math.max(0, Math.min(zMax, s));
    let k = 0; while (k < st.length - 2 && st[k + 1].z < sc) k++;
    const a = st[k], b = st[k + 1], t = (sc - a.z) / ((b.z - a.z) || 1);
    const ya = +a.yRise || 0, yb = +b.yRise || 0, dy = ya + (yb - ya) * t;
    const n = Math.min(a.pts.length, b.pts.length), pts = [];
    for (let i = 0; i < n; i++) pts.push([a.pts[i].x + (b.pts[i].x - a.pts[i].x) * t, a.pts[i].y + (b.pts[i].y - a.pts[i].y) * t + dy]);
    let iL = 0, xT = -Infinity; pts.forEach((p, i) => { if (p[0] < pts[iL][0]) iL = i; xT = Math.max(xT, p[0]); });
    return { pts, le: pts[iL].slice(), chord: xT - pts[iL][0], k, t, out };
  }
  // Grundriss: je Station Vorder-/Hinterkante → [{ z, le, te }]
  function planform(st) {
    return (st || []).map(s => { const xs = s.pts.map(p => p.x); return { z: s.z, le: Math.min.apply(null, xs), te: Math.max.apply(null, xs) }; });
  }
  // Senkrechter Schnitt bei x durch den geschlossenen Zug P → [ymin, ymax] oder null.
  function vCut(P, x) {
    let a = Infinity, b = -Infinity;
    for (let i = 0, n = P.length; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n];
      if ((p[0] - x) * (q[0] - x) > 0 || p[0] === q[0]) continue;
      const y = p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); a = Math.min(a, y); b = Math.max(b, y);
    }
    return a <= b ? [a, b] : null;
  }
  // Fläche (Profil-Unter- bzw. Oberseite) zwischen zwei Sehnenanteilen abtasten: fA (Eintritt, hinten) → fB (Austritt, vorne).
  // P = versetzte Kontur, le/chord vom unversetzten Querschnitt. side 'lo' | 'hi'. Feiner zur Nase hin.
  function surface(P, le, chord, fA, fB, side, n) {
    const out = [];
    // Versatz nach innen (Abbrand ohne Spiel) macht die Kontur kürzer — x auf ihre Ausdehnung begrenzen.
    let px0 = Infinity, px1 = -Infinity; P.forEach(p => { px0 = Math.min(px0, p[0]); px1 = Math.max(px1, p[0]); });
    const e = Math.max(1e-3, (px1 - px0) * 1e-4);
    for (let i = 0; i <= n; i++) {
      const u = i / n, f = fA + (fB - fA) * Math.sin(u * Math.PI / 2);   // dichter am Austritt (Nase)
      const x = Math.max(px0 + e, Math.min(px1 - e, le[0] + f * chord)), c = vCut(P, x);
      if (!c) return null;
      out.push([x, side === 'hi' ? c[1] : c[0]]);
    }
    return out;
  }

  // Offenen Zug gleichmäßig auf n+1 Punkte (Bogenlänge).
  function resampleOpen(Q, n) {
    const L = [0]; for (let i = 1; i < Q.length; i++) L.push(L[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
    const tot = L[L.length - 1] || 1, out = []; let j = 0;
    for (let k = 0; k <= n; k++) {
      const t = tot * k / n; while (j < Q.length - 2 && L[j + 1] < t) j++;
      const a = Q[j], b = Q[j + 1] || a, u = (t - L[j]) / ((L[j + 1] - L[j]) || 1);
      out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
    }
    return out;
  }
  /* Bahn ringsum: der Draht kommt senkrecht herunter und trifft die Profilbahn zuerst auf der Seite, von der er
   * kommt (Gondel unter der Fläche: Oberseite) beim Eintritt xE. Ab dort fährt er die ganze Profilbahn ab —
   * auf dieser Seite nach hinten zur Endleiste, um die Endleiste, auf der Gegenseite nach vorne, um die Nase und
   * wieder auf der Eintrittsseite nach hinten bis zum Austritt xX; dort senkrecht hinaus.
   * side 'lo' = Gondel unter der Fläche (Ein-/Austritt auf der Oberseite), 'hi' = Gondel darüber (auf der Unterseite).
   * P = versetzte, geschlossene Kontur (Abbrand, Beplankung, Spiel). Abschnittszahlen fest → beide Ebenen synchron
   * (Endleiste und Nase an denselben Bahnpunkten). */
  function wrap(P, xE, xX, side, n, fE) {
    const N = P.length; if (N < 4) return null;
    let iN = 0, iT = 0; P.forEach((p, i) => { if (p[0] < P[iN][0]) iN = i; if (p[0] > P[iT][0]) iT = i; });
    const chain = dir => { const out = [P[iN]]; let i = iN; for (let g = 0; g < N; g++) { i = (i + dir + N) % N; out.push(P[i]); if (i === iT) break; } return out; };
    const c1 = chain(1), c2 = chain(-1), avg = C => C.reduce((s, p) => s + p[1], 0) / C.length;
    const lo = avg(c1) < avg(c2) ? c1 : c2, hi = lo === c1 ? c2 : c1;
    const at = (a, b, x) => { const u = (x - a[0]) / ((b[0] - a[0]) || 1); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };
    // Kette (Nase → Endleiste) bis x bzw. ab x
    const upTo = (C, x) => { const out = [C[0].slice()]; for (let i = 1; i < C.length; i++) { const a = C[i - 1], b = C[i]; if (b[0] >= x && a[0] <= x && b[0] !== a[0]) { out.push(at(a, b, x)); return out; } out.push(b.slice()); } return out; };
    const from = (C, x) => { for (let i = 1; i < C.length; i++) { const a = C[i - 1], b = C[i]; if (b[0] >= x && a[0] <= x && b[0] !== a[0]) return [at(a, b, x)].concat(C.slice(i).map(p => p.slice())); } return [C[C.length - 1].slice(), C[C.length - 1].slice()]; };
    const ent = side === 'hi' ? lo : hi, opp = side === 'hi' ? hi : lo;   // Ein-/Austrittsseite, Gegenseite
    const A = from(ent, xE), B = opp.slice().reverse().map(p => p.slice()), Cc = upTo(ent, xX);
    if (B.length < 2 || Cc.length < 2) return null;
    const nA = Math.max(2, Math.round(n * Math.max(0, 1 - (fE != null ? fE : 1)) ) + 2);
    const ra = resampleOpen(A.length > 1 ? A : [A[0], A[0]], nA), rb = resampleOpen(B, n), rc = resampleOpen(Cc, n);
    return ra.concat(rb.slice(1), rc.slice(1));
  }

  window.AusNac = { stations, sectionAt, planform, vCut, surface, wrap };
})();
