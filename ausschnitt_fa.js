/* ausschnitt_fa.js — Reiter „Ausschnitte": Flächenaufnahme am Rumpf (Teil der Funktion „ausschnitt",
 * ausschnitt.js ruft nur geschützt über window.AusFA).
 *
 *   Rumpf      : Schnappschuss ALLER Segmente eines DXF-Satzes (Querschnitte A/B ohne Abbrand, Längen) →
 *                cfg.waFaFus. Der Satz muss nicht der aktive sein (er wird kurz eingesetzt und zurückgelegt).
 *   Lage im DXF: AIFC-Seitenlage = Querschnitt 90° nach links gedreht, Rumpfunterseite rechts (+x).
 *                Andere Lagen wählbar (waFaDown).
 *   Ansicht    : Seitenansicht des aufrechten Rumpfs, Segment 1 links (Höhe h ab dem tiefsten Punkt,
 *                X = Rumpfachse ab Beginn Segment 1). Hier wird das Profil gesetzt.
 *   Maschine   : Nur die betroffenen Segmente (zusammengeheftet) liegen in der Maschine, auf zwei
 *                Querschnitt-Haltern (vorderstes und hinterstes Segment). Hochdecker: Rumpf aufrecht,
 *                Halter unten. Tiefdecker: Rumpf kopfüber (um 180° in der Ansicht gedreht) — das Profil
 *                dreht mit, gespiegelt wird nichts.
 *   Halter     : je Endsegment ein Block in Segmentlänge, Draht entlang der Rumpfachse, Tasche = Negativ
 *                der beiden Querschnitte (+ Spiel), einlegbar von oben (keine Hinterschneidung), Umfassung
 *                in % der Segmenthöhe (Bezug erstes Segment, beide Halter gleich hoch), Sockel ≥ 10 mm.
 *                Ergebnis: ein DXF-Satz mit zwei Segmenten (Gruppe „Vorrichtungen"). */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const { T, state } = App;
  const r3 = v => Math.round(v * 1000) / 1000;
  const SOCKEL_MIN = 10;

  // DXF-Punkt (x, y) → [Höhe roh (oben = größer), seitlich]
  const DOWN = {
    xp: p => [-p[0], p[1]],   // Unterseite rechts (+x) — AIFC-Seitenlage, Standard
    xn: p => [p[0], p[1]],    // Unterseite links (−x)
    yn: p => [p[1], p[0]],    // Unterseite unten (−y) — aufrecht gezeichnet
    yp: p => [-p[1], p[0]]    // Unterseite oben (+y)
  };
  const DOWN_OPTS = [['xp', 'rechts (+X) — AIFC-Seitenlage, 90° nach links gedreht'], ['xn', 'links (−X)'], ['yn', 'unten (−Y) — aufrecht gezeichnet'], ['yp', 'oben (+Y)']];

  // ======================================================================
  //  Rumpf aus einem DXF-Satz holen
  // ======================================================================
  function dxfSets() { try { return App.Projekt ? App.Projekt.sets('dxf').list : []; } catch (e) { return []; } }
  // fn mit dem DXF-Satz uid als aktivem ausführen (ohne Oberfläche neu aufzubauen), danach zurück.
  function withDxfSet(uid, fn) {
    const P = App.Projekt; if (!P) return fn();
    const ps = P.sets('dxf'); if (!uid || uid === ps.active) return fn();
    const K = P.SET_KINDS.dxf, tgt = ps.list.find(e => e.uid === uid), cur = ps.list.find(e => e.uid === ps.active);
    if (!tgt) return null;
    const keep = cur ? K.capture() : null;
    K.apply(tgt.data);
    try { return fn(); }
    finally { K.apply(keep); }
  }
  function capture(uid) {
    const e = dxfSets().find(x => x.uid === uid);
    return withDxfSet(uid, () => {
      if (!window.AusSeg || !state.dxf || !state.dxf.segs) return null;
      const n = App.dxfSegCount ? App.dxfSegCount() : state.dxf.segs.length, parts = [];
      for (let k = 0; k < n; k++) { const s = AusSeg.capture('dxf', k); if (s) parts.push({ k, A: s.A, B: s.B, span: s.span, z0: s.z0 }); }
      if (!parts.length) return null;
      return { set: uid || null, name: (e && e.name) || T('DXF-Formen'), parts };
    });
  }

  // ======================================================================
  //  Geometrie
  // ======================================================================
  // Teile in Höhe/seitlich, Höhe ab dem tiefsten Punkt des ganzen Rumpfs.
  function prep(fus, down) {
    if (!fus || !Array.isArray(fus.parts) || !fus.parts.length) return null;
    const f = DOWN[down] || DOWN.xp;
    let hmin = Infinity, hmax = -Infinity, lat = 0;
    const parts = fus.parts.filter(p => p && p.A && p.B && p.A.length >= 3 && p.B.length === p.A.length).map(p => {
      const A = p.A.map(f), B = p.B.map(f);
      A.concat(B).forEach(q => { hmin = Math.min(hmin, q[0]); hmax = Math.max(hmax, q[0]); lat = Math.max(lat, Math.abs(q[1])); });
      return { k: p.k, z0: +p.z0 || 0, span: Math.max(1, +p.span || 1), A, B };
    });
    if (!parts.length) return null;
    // Seitliche Mitte JE SEGMENT: Die Querschnitte müssen nicht um 0 gezeichnet sein, und bei alten
    // Zeichnungen (GMFC-Spanten z. B. bei 25…95 mm) liegen einzelne Segmente auch nicht zwingend auf
    // derselben Mittellinie. Halter, Klotz und Ausschnitt rechnen symmetrisch zur Rumpfmittellinie
    // (seitlich = 0) — daher jedes Segment auf die Mitte seiner seitlichen Ausdehnung (A und B) schieben.
    // Der Schnitt läuft quer durch den Rumpf (Seitenansicht) und ändert sich dadurch nicht.
    lat = 0;
    parts.forEach(p => {
      let a = Infinity, b = -Infinity; p.A.concat(p.B).forEach(q => { a = Math.min(a, q[1]); b = Math.max(b, q[1]); });
      p.latC = (a + b) / 2; lat = Math.max(lat, (b - a) / 2);
      p.A = p.A.map(q => [q[0] - hmin, q[1] - p.latC]); p.B = p.B.map(q => [q[0] - hmin, q[1] - p.latC]);
      let lo = Infinity, hi = -Infinity, lm = Infinity, lM = -Infinity;
      p.A.concat(p.B).forEach(q => { lo = Math.min(lo, q[0]); hi = Math.max(hi, q[0]); lm = Math.min(lm, q[1]); lM = Math.max(lM, q[1]); });
      p.lo = lo; p.hi = hi; p.latMin = lm; p.latMax = lM;
    });
    parts.sort((a, b) => a.z0 - b.z0);
    const L = Math.max.apply(null, parts.map(p => p.z0 + p.span));
    return { parts, H: hmax - hmin, hmin, L, lat, name: fus.name || '' };
  }
  // Umriss der Regelfläche in der Seitenansicht (X = Achse, Y = Höhe): je Station oberste/unterste Stelle.
  function silhouette(p, n) {
    n = n || 24; const up = [], lo = [];
    for (let s = 0; s <= n; s++) {
      const t = s / n; let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < p.A.length; i++) { const h = p.A[i][0] + (p.B[i][0] - p.A[i][0]) * t; if (h < mn) mn = h; if (h > mx) mx = h; }
      up.push([p.z0 + p.span * t, mx]); lo.push([p.z0 + p.span * t, mn]);
    }
    return { up, lo, poly: up.concat(lo.slice().reverse()) };
  }
  // Mittlere Rumpfmitte (Höhe) zwischen x0 und x1.
  function midHeight(F, x0, x1) {
    let s = 0, n = 0;
    F.parts.forEach(p => { const S = silhouette(p, 12); S.up.forEach((u, i) => { if (u[0] >= x0 - 1e-6 && u[0] <= x1 + 1e-6) { s += (u[1] + S.lo[i][1]) / 2; n++; } }); });
    if (!n) F.parts.forEach(p => { if (p.z0 < x1 && p.z0 + p.span > x0) { s += (p.lo + p.hi) / 2; n++; } });
    return n ? s / n : F.H / 2;
  }
  function affected(F, x0, x1) { return F.parts.filter(p => p.z0 < x1 - 1e-6 && p.z0 + p.span > x0 + 1e-6); }

  // Waagrechte Linie y = h schneidet den geschlossenen Zug P ([x, y]) → [xmin, xmax] oder null.
  function hCut(P, h) {
    let a = Infinity, b = -Infinity;
    for (let i = 0, n = P.length; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n];
      if ((p[1] - h) * (q[1] - h) > 0 || p[1] === q[1]) continue;
      const x = p[0] + (q[0] - p[0]) * (h - p[1]) / (q[1] - p[1]); a = Math.min(a, x); b = Math.max(b, x);
    }
    return a <= b ? [a, b] : null;
  }
  function area(P) { let a = 0; for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
  function offsetOut(P, d) {
    const off = window.Ausschnitt && Ausschnitt._test && Ausschnitt._test.offsetClosed;
    return off && d > 1e-9 ? off(P, d) : P.map(p => p.slice());
  }
  /* Querschnitt eines Halters (Ebene: x = seitlich, y = Höhe über der Halter-Unterseite).
   * S = Querschnitt [[hm, lat]] in Maschinenhöhe, cut = Oberkante (Höhe), half = halbe Halterbreite.
   * Die Tasche folgt streng dem Spant (+ Spiel), auch wenn er oberhalb wieder schmaler wird — der Halter
   * wird auf das Segment geschoben. Gleicher Aufbau für A und B (gleiche Punktzahl, gleiche Eckpunkte)
   * → Synchronpaare je Index. Umlauf ab Punkt 1 rechts unten: rechte Wand hoch, Tasche (rechts hinunter,
   * links hinauf), linke Wand hinunter, Grundlinie zurück zu Punkt 1. */
  const NP = 48;
  function resampleOpen(Q, n) {
    const s = [0]; for (let i = 1; i < Q.length; i++) s.push(s[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
    const L = s[s.length - 1] || 1, out = []; let j = 0;
    for (let k = 0; k <= n; k++) {
      const t = L * k / n; while (j < Q.length - 2 && s[j + 1] < t) j++;
      const a = Q[j], b = Q[j + 1] || a, u = (t - s[j]) / ((s[j + 1] - s[j]) || 1);
      out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
    }
    return out;
  }
  function holderLoop(S, cut, half, spiel) {
    // Außenkontur über waagrechte Schnitte (äußerster Schnittpunkt je Seite): innere Konturen hohler
    // Segmente (mit Einschnitt) bleiben außen vor. Keine Begradigung — die Tasche folgt dem Spant.
    const P = offsetOut(S.map(q => [q[1], q[0]]), Math.max(0, spiel));
    let h0 = Infinity, yMax = -Infinity; P.forEach(p => { h0 = Math.min(h0, p[1]); yMax = Math.max(yMax, p[1]); });
    const top = Math.max(h0 + 0.5, Math.min(cut, yMax - 0.5));
    const R = [], Lf = []; let last = [0, 0];
    for (let j = 0; j <= NP; j++) {
      const t = j / NP, h = j === 0 ? h0 + 0.02 : h0 + (top - h0) * t * t;
      const c = hCut(P, h) || last; last = c;
      R.push([c[1], h]); Lf.push([c[0], h]);
    }
    // Umlauf ab Punkt 1 rechts unten: rechte Wand hoch, Tasche rechts hinunter, Grund, links hinauf, linke Wand hinunter.
    const loop = [[half, 0], [half, top]].concat(R.slice().reverse(), Lf, [[-half, top], [-half, 0]]);
    let widest = 0; R.concat(Lf).forEach(p => { widest = Math.max(widest, Math.abs(p[0])); });
    return { loop: loop.map(p => [r3(p[0]), r3(p[1])]), h0, top, widest, idx: { rimR: 2, bottom: 2 + NP, bottomL: 3 + NP, rimL: 3 + 2 * NP, topL: 4 + 2 * NP, last: 5 + 2 * NP } };
  }

  /* Gesamtrechnung ohne Profil: F (prep), Profilbereich x0..x1 (Ansicht), Profilmitte yc, Einstellungen.
   * → { aff, zA, zB, lowAff, highAff, inv, holders, warns, notes } */
  function plan(F, x0, x1, yc, o) {
    const out = { warns: [], notes: [] };
    // Gewählte Segmente (o.sel = Liste k) oder automatisch aus der Profillage.
    const sel = Array.isArray(o.sel) && o.sel.length ? o.sel : null;
    const aff = sel ? F.parts.filter(p => sel.indexOf(p.k) >= 0) : affected(F, x0, x1);
    if (!aff.length) { out.empty = true; out.msg = T(sel ? 'Keines der gewählten Segmente ist im Rumpf vorhanden — Segmente neu wählen.' : 'Das Profil liegt außerhalb des Rumpfs — Lage in Längsrichtung anpassen.'); return out; }
    out.manual = !!sel;
    if (sel) {
      for (let i = 1; i < aff.length; i++) if (aff[i].k !== aff[i - 1].k + 1) { out.warns.push(T('Die gewählten Segmente hängen nicht zusammen — Lücke zwischen Segment') + ' ' + (aff[i - 1].k + 1) + ' ' + T('und') + ' ' + (aff[i].k + 1) + '.'); break; }
      const za = aff[0].z0, zb = aff[aff.length - 1].z0 + aff[aff.length - 1].span;
      if (x0 < za - 1e-6 || x1 > zb + 1e-6) out.warns.push(T('Die Form ragt über die gewählten Segmente hinaus — verschieben oder weitere Segmente wählen.'));
    }
    out.aff = aff;
    out.zA = Math.min.apply(null, aff.map(p => p.z0)); out.zB = Math.max.apply(null, aff.map(p => p.z0 + p.span));
    out.lowAff = Math.min.apply(null, aff.map(p => p.lo)); out.highAff = Math.max.apply(null, aff.map(p => p.hi));
    out.mid = midHeight(F, x0, x1);
    out.inv = o.mode === 'low' ? true : o.mode === 'high' ? false : yc < out.mid;
    const sock = Math.max(SOCKEL_MIN, +o.sockel || SOCKEL_MIN);
    out.sock = sock;
    // Maschinenhöhe eines Querschnittspunkts (über der Halter-Unterseite = Opferplatte).
    const hm = h => out.inv ? sock + (out.highAff - h) : sock + (h - out.lowAff);
    const first = aff[0], last = aff[aff.length - 1];
    const secM = S => S.map(q => [hm(q[0]), q[1]]);
    const range = p => { let a = Infinity, b = -Infinity; p.A.concat(p.B).forEach(q => { const v = hm(q[0]); a = Math.min(a, v); b = Math.max(b, v); }); return [a, b]; };
    const r1 = range(first), r2 = range(last);
    const umf = Math.max(1, Math.min(100, +o.umf || 40));
    const cut = r1[0] + umf / 100 * (r1[1] - r1[0]);
    const pct2 = last === first ? umf : (cut - r2[0]) / Math.max(1e-6, r2[1] - r2[0]) * 100;
    const rand = Math.max(2, +o.rand || 15), spiel = Math.max(0, +o.spiel || 0);
    const latM = Math.max.apply(null, [first, last].map(p => Math.max(Math.abs(p.latMin), Math.abs(p.latMax))));
    const half = latM + spiel + rand;
    const mk = (p, nr) => {
      const a = holderLoop(secM(p.A), cut, half, spiel), b = holderLoop(secM(p.B), cut, half, spiel);
      return { nr, k: p.k, z0: p.z0, span: p.span, A: a, B: b, widest: Math.max(a.widest, b.widest) };
    };
    out.holders = [mk(first, 1)];
    if (last !== first) out.holders.push(mk(last, 2));
    out.cut = cut; out.umf = umf; out.pct2 = pct2; out.half = half; out.hb = cut;
    if (cut <= sock + 1) out.warns.push(T('Umfassung zu klein — der Halter fasst den Rumpf kaum.'));
    if (pct2 < 5) out.warns.push(T('Am letzten Segment fasst der Halter den Rumpf kaum (Umfassung erhöhen).'));
    if (pct2 > 100 || umf >= 100) out.warns.push(T('Die Umfassung reicht über die Segmenthöhe — der Rumpf lässt sich so nicht mehr ausschneiden.'));
    out.holders.forEach(H => { if (H.widest > half - 2) out.warns.push(T('Halter') + ' ' + H.nr + ': ' + T('Wand neben der Tasche unter 2 mm — Rand vergrößern.')); });
    if (aff.length === 1) out.notes.push(T('Nur ein Segment betroffen — ein Halter.'));
    return out;
  }

  // ======================================================================
  //  Halter als DXF-Satz
  // ======================================================================
  function jigData(P, name) {
    const layers = {}, order = [], ribs = [], segs = [];
    P.holders.forEach(H => {
      const la = 'HALTER ' + H.nr + ' A', lb = 'HALTER ' + H.nr + ' B';
      layers[la] = [{ closed: true, name: la, pts: H.A.loop }]; layers[lb] = [{ closed: true, name: lb, pts: H.B.loop }];
      order.push(la, lb);
      ribs.push({ layer: la, off: { x: 0, y: 0 } }, { layer: lb, off: { x: 0, y: 0 } });
      const ix = H.A.idx, sync = [0, 1, ix.rimR, ix.bottom, ix.bottomL, ix.rimL, ix.topL, ix.last].map(i => ({ i, j: i }));
      segs.push({ sync, start: 0, dir: 1, density: 240, densMode: 'total', perMM: 1, span: r3(H.span), kerf: true, safeLead: true,
        approach: 'rear', approachDist: 10, pathEdit: null, linkPrev: false,
        block: { lenX: 0, heightY: 0, ovF: 20, ovR: 20, margin: 10, zf: null, zr: null, zt: null, zb: 0, outOn: false, out: null } });
    });
    const s0 = segs[0];
    const d = {
      file: name, layers, order, innerName: ribs[0].layer, outerName: ribs[1].layer, innerOff: { x: 0, y: 0 }, outerOff: { x: 0, y: 0 },
      sync: s0.sync, start: 0, dir: 1, density: 240, densMode: 'total', perMM: 1, span: s0.span, kerf: true, safeLead: true,
      approach: 'rear', approachDist: 10, pathEdit: null, showBlock: true, blockMargin: 10, blockOvF: 20, blockOvR: 20, blockLenX: 0, blockHeightY: 0,
      blockZF: null, blockZR: null, blockZT: null, blockZB: 0, blockOutOn: false, blockOut: null,
      ribs, segs, activeSeg: 0, ribModel: 2, syncMode: true, showSpur: true
    };
    return { dxf: d, cfg: {} };
  }
  /* Halter-Satz anlegen bzw. ersetzen (uid aus einem früheren Lauf). Gruppe „Vorrichtungen".
   * → uid */
  function storeJig(P, opt) {
    const Pj = App.Projekt; if (!Pj) return null;
    const data = jigData(P, opt.name);
    const ps = Pj.sets('dxf');
    let e = opt.uid ? ps.list.find(x => x.uid === opt.uid) : null;
    if (e) {
      e.name = opt.name;
      if (ps.active === e.uid) Pj.SET_KINDS.dxf.apply(data); else e.data = data;
    } else {
      e = { uid: Pj.newId('d'), name: opt.name, data };
      ps.list.push(e);
    }
    Pj.sync();
    const n = Pj.tree().nodes.find(x => x.kind === 'dxf' && x.ref && x.ref.uid === e.uid);
    if (n) {
      if (!opt.uid || n.parent === 'g_shape') Pj.move(n.id, opt.group || 'g_fix');
      Pj.setPurpose(n.id, opt.purpose || '');
    }
    return e.uid;
  }

  window.AusFA = { DOWN, DOWN_OPTS, SOCKEL_MIN, dxfSets, capture, prep, silhouette, plan, affected, holderLoop, jigData, storeJig, hCut, area };
})();
