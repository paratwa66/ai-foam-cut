/* projekt_import.js — Assistent „Alte Projekte übernehmen" (Projektstruktur, Paratwa Edition)
 *
 * Liest eine oder mehrere ältere Projektdateien (v5 und älter, auch v6), zeigt je Datei, was darin
 * steckt (Tragflächen, Ausschnitte, DXF-Formen, 3D-Modell, Rumpf), schlägt je Teil vor, ob es
 * übernommen wird, wohin es gehört und wie es heißt — und führt die gewählten Teile in EIN Projekt
 * (Format v6 mit Projektbaum) zusammen: als neues Projekt oder zusätzlich zum aktuellen.
 *
 * Zusammenführen auf Datenebene: aus den gewählten Teilen entsteht ein v6-Projektobjekt, das dann
 * ganz normal mit App.loadProject geladen wird. Die alten Dateien werden nie verändert.
 *
 *   Tragflächen   -> data.wings (je Tragfläche mit ihren Design-Einstellungen), Rolle im Baum
 *   Ausschnitte   -> cfg.waList (der aktive einer Datei steckt in deren cfg-Schlüssel wa…, kh…, rc…)
 *   DXF-Formen    -> je Datei ein DXF-Satz (data.parts.dxf, projekt.js)
 *   3D-Modell     -> je Datei ein 3D-Satz (data.parts.model3d); gleiche Modelle nur einmal
 *   Rumpf         -> Rumpf-Konstrukteur (cfg-Schlüssel rpro…, rumpf…), höchstens einer je Projekt
 *
 *   GMFC (.cnc)   -> je Datei wahlweise Tragfläche/Höhen-/Seitenleitwerk (Tragflächendesigner) oder ein
 *                    DXF-Satz (Rippenkette wie „GMFC-Projekt in DXF-Formen") in einer frei wählbaren
 *                    Gruppe; kleine Vorschau je Datei (Draufsicht bzw. Querschnitte), Vorschlag aus
 *                    Datei-/Profilnamen und Geometrie (Profil oder geschlossene Kontur).
 *
 * Aufruf: App.ProjektImport.pickFiles() (Menü „Laden" und Projektübersicht) und beim Öffnen einer
 * alten Projektdatei (filesys.js openProjectText -> wantsDialog/open).
 */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const T = s => (window.I18N ? window.I18N.t(s) : s);
  const st = () => App.state;
  const LS_ASK = 'aifc.importAskOnOpen';
  const deep = v => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- Hilfen ----------------------------------------------------------------------
  function hash(str) {   // FNV-1a 32 bit über den ganzen Text
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36) + ':' + str.length;
  }
  const baseName = n => String(n || 'Projekt').replace(/\.[^.]+$/, '').trim();
  const isCutKey = k => /^(wa|kh|rc)[A-Z]/.test(k);
  const CUT_META = ['waList', 'waActive', 'waShared', 'waGcAll', 'waView', 'waSeg'];
  const isFusKey = k => /^(rpro|rumpf)/.test(k) || ['rprob', 'rpss', 'rprof', 'stlBody', 'cockpit'].indexOf(k) >= 0;
  const DXF_CFG = () => (App.Projekt && App.Projekt.DXF_CFG) || ['dxfPlanMode', 'dxfMatId', 'dxfWtCount', 'dxfWtExtra'];
  const isWingKey = k => !!(App.isWingCfgKey && App.isWingCfgKey(k));

  // Vorgabe-Tragfläche eines neuen Projekts (NACA 2412, Wurzel 200, ein Segment 160/300/10)?
  function isDummyWing(w) {
    try {
      const sg = w.segments || [];
      if (sg.length !== 1 || !w.root) return false;
      const pn = p => String((p && p.name) || '');
      return Math.abs(+w.root.chord - 200) < 1e-6 && Math.abs(+sg[0].chord - 160) < 1e-6 && Math.abs(+sg[0].span - 300) < 1e-6
        && Math.abs(+sg[0].sweep - 10) < 1e-6 && /2412/.test(pn(w.root.profile)) && /2412/.test(pn(sg[0].profile));
    } catch (e) { return false; }
  }
  function guessRole(text) {
    const n = String(text || '').toLowerCase();
    if (/h(ö|oe|o)hen|\bhlw\b|stabili[sz]er|elevator|tailplane/.test(n)) return 'htp';
    if (/seiten|\bslw\b|\bfin\b|rudder/.test(n)) return 'vtp';
    return 'wing';
  }
  // Gruppenvorschlag aus Datei- bzw. Teilenamen.
  function guessGroup(text, fallback) {
    const n = String(text || '').toLowerCase();
    // Gondeln zuerst: alles, was zu einer Triebwerksgondel gehört (auch ihre Vorrichtungen und Ausschnitte), gehört thematisch dorthin.
    if (/gondel|nacelle|triebwerk/.test(n)) return 'nac';
    if (/vorrichtung|halter|auflage|helling|schablone|fr(ä|ae|a)shilfe/.test(n)) return 'fix';
    if (/ausschnitt|aufnahme/.test(n)) return 'cut';
    if (/abricht|zuschnitt|testsegment|\btest\b/.test(n)) return 'misc';
    if (/rumpf|segment|nase|spant/.test(n)) return 'fus';
    if (/haube|cockpit|canopy/.test(n)) return 'cnp';
    return fallback || 'shape';
  }
  const ROLE_LABEL = { wing: 'Tragfläche', htp: 'Höhenleitwerk', vtp: 'Seitenleitwerk' };
  const KIND_LABEL = { wing: 'Profil-Ausschnitt', rect: 'Rechteck-Ausschnitt', canopy: 'Kabinenhauben-Ausschnitt' };
  const GROUP_OPTS = () => (App.Projekt ? App.Projekt.GROUPS : []).map(g => [g.g, g.name]);

  // ---------- Datei auswerten -------------------------------------------------------------
  // Liefert { name, base, d, v, items: [...] }. Jedes Item: { id, type, label, info, note, use, group, role, name, purpose, src }.
  function analyze(file, seen) {
    let d;
    try { d = JSON.parse(file.text); } catch (e) { return { name: file.name, base: baseName(file.name), error: T('Keine lesbare Projektdatei: ') + e.message, items: [] }; }
    const base = baseName(file.name), cfg = d.cfg || {}, items = [];
    let seq = 0; const id = () => file.name + '#' + (seq++);
    // Tragflächen
    const W = Array.isArray(d.wings) && d.wings.length ? d.wings
      : (d.root && d.segments ? [{ name: d.projectName || T('Tragfläche') + ' 1', root: d.root, segments: d.segments, spars: d.spars || [], _top: true }] : []);
    W.forEach((w, i) => {
      if (!w || !w.root || !Array.isArray(w.segments)) return;
      const dummy = isDummyWing(w);
      const fp = 'w' + hash(JSON.stringify([w.root, w.segments, w.spars || []]));
      const dup = seen[fp];
      const defName = /^(Tragfläche|Wing)\s*\d*$/i.test(String(w.name || '').trim());
      const name = defName ? (W.length === 1 ? base : base + ' – ' + (w.name || (i + 1))) : String(w.name);
      const role = guessRole(defName ? base : w.name + ' ' + base);
      const span = w.segments.reduce((a, s) => a + (+s.span || 0), 0);
      const prof = (w.root.profile && w.root.profile.name) || '';
      items.push({ id: id(), type: 'wing', label: T('Tragfläche'), name, role, group: role === 'wing' ? 'wing' : 'tail',
        info: w.segments.length + ' ' + T(w.segments.length === 1 ? 'Segment' : 'Segmente') + ' · ' + Math.round(span) + ' mm · ' + prof,
        note: dummy ? T('Vorgabe-Tragfläche eines neuen Projekts (vermutlich unbenutzt)') : dup ? T('gleich wie in „') + dup + '“' : '',
        use: !dummy && !dup, purpose: '', src: { wingIndex: i, top: !!w._top } });
      if (!dup && !dummy) seen[fp] = file.name;
    });
    // Ausschnitte
    if (Array.isArray(cfg.waList)) {
      const act = +cfg.waActive || 0;
      cfg.waList.forEach((c, i) => {
        if (!c) return;
        const kind = (i === act ? cfg.waKind : (c.cfg || {}).waKind) || 'wing';
        const lonely = cfg.waList.length === 1 && String(c.name || '').trim() === T('Ausschnitt') + ' 1' && cfg.gcodeSource !== 'ausschnitt';
        const snap = i === act ? Object.keys(cfg).filter(k => isCutKey(k) && CUT_META.indexOf(k) < 0).reduce((o, k) => (o[k] = cfg[k], o), {}) : (c.cfg || {});
        const fp = 'c' + hash(JSON.stringify(snap));
        const dup = seen[fp];
        const defName = /^Ausschnitt\s*\d+$/i.test(String(c.name || '').trim());
        items.push({ id: id(), type: 'cutout', label: T('Ausschnitt'), name: defName ? base + (cfg.waList.length > 1 ? ' – ' + c.name : '') : String(c.name || T('Ausschnitt')),
          group: (g => (g === 'fix' || g === 'nac') ? g : 'cut')(guessGroup(base, 'cut')), info: T(KIND_LABEL[kind] || 'Ausschnitt'),
          note: lonely ? T('vermutlich leerer Vorgabe-Ausschnitt') : dup ? T('gleich wie in „') + dup + '“' : '',
          use: !lonely && !dup, purpose: '', src: { cutIndex: i, active: i === act } });
        if (!dup && !lonely) seen[fp] = file.name;
      });
    }
    // DXF-Formen
    const dx = d.dxf;
    if (dx && dx.layers && Object.keys(dx.layers).length) {
      const fp = 'd' + hash(JSON.stringify(dx.layers) + JSON.stringify(dx.segs || dx.sync || null));
      const dup = seen[fp];
      const nseg = Array.isArray(dx.segs) && dx.segs.length ? dx.segs.length : 1;
      items.push({ id: id(), type: 'dxf', label: T('DXF-Formen'), name: (d.projectName && String(d.projectName).trim() && d.projectName !== 'Tragfläche') ? d.projectName : base,
        group: guessGroup(base, 'shape'), info: Object.keys(dx.layers).length + ' ' + T('Konturen') + ' · ' + nseg + ' ' + T(nseg === 1 ? 'Segment' : 'Segmente'),
        note: dup ? T('gleich wie in „') + dup + '“' : '', use: !dup, purpose: '', src: {} });
      if (!dup) seen[fp] = file.name;
    }
    // 3D-Modell
    if (d.model3d) {
      const fp = 'm' + hash(JSON.stringify(d.model3d));
      const dup = seen[fp];
      const nm = (d.model3d.name && d.model3d.name !== 'modell') ? d.model3d.name : base;
      const parts = Array.isArray(d.model3d.parts) ? d.model3d.parts.length : 0;
      const planes = Array.isArray(d.model3d.planes) ? d.model3d.planes.length : 0;
      items.push({ id: id(), type: 'model3d', label: T('3D-Modell'), name: nm, group: guessGroup(nm + ' ' + base, 'shape'),
        info: (parts ? parts + ' ' + T('Teile') + ' · ' : '') + planes + ' ' + T('Schnittebenen'),
        note: dup ? T('gleiches Modell wie in „') + dup + '“' : '', use: !dup, purpose: '', src: {} });
      if (!dup) seen[fp] = file.name;
    }
    // Rumpf (Rumpf-Konstrukteur)
    if (Array.isArray(cfg.rproFr) && cfg.rproFr.length) {
      const fp = 'r' + hash(JSON.stringify([cfg.rproFr, cfg.rproOut || null]));
      const dup = seen[fp];
      items.push({ id: id(), type: 'fus', label: T('Rumpf'), name: T('Rumpf'), group: 'fus',
        info: cfg.rproFr.length + ' ' + T('Spanten') + (cfg.stlBody && cfg.stlBody.grid ? ' · STL-Rumpf' : ''),
        note: dup ? T('gleich wie in „') + dup + '“' : T('Rumpf-Konstrukteur; oft nur die automatische Vorlage'),
        use: false, purpose: '', src: {} });
      if (!dup) seen[fp] = file.name;
    }
    return { name: file.name, base, d, v: +d.v || 0, projectName: d.projectName || '', items };
  }

  // ---------- GMFC-Projekt (.cnc) auswerten ------------------------------------------------
  const GM_ROLES = ['wing', 'htp', 'vtp'];
  // it.as: 'w:wing' | 'w:htp' | 'w:vtp' (Tragflächendesigner) oder 'd:<Gruppe>' (DXF-Satz in dieser Gruppe).
  function gmSetAs(it, as) {
    it.as = as;
    const k = as.slice(2);
    if (as[0] === 'w') { it.role = k; it.group = k === 'wing' ? 'wing' : 'tail'; it.label = T('GMFC → ') + T(ROLE_LABEL[k]); }
    else { it.role = null; it.group = k; it.label = T('GMFC → DXF-Satz'); }
  }
  function analyzeCnc(file, seen) {
    const base = baseName(file.name);
    const out = { name: file.name, base, d: null, gmfc: true, v: 'GMFC', projectName: '', items: [] };
    if (!App.gmfcParseStream || !App.gmfcReadCompound) { out.error = T('GMFC-Import ist in dieser Ausgabe nicht enthalten.'); return out; }
    let m;
    try { m = App.gmfcParseStream(App.gmfcReadCompound(file.buf)); }
    catch (e) { out.error = T('Keine lesbare GMFC-Datei: ') + (e && e.message || e); return out; }
    out.foam = m.foam || '';
    const cls = App.gmfcClassify ? App.gmfcClassify(m) : { foil: false, canWing: false, names: [] };
    const fp = 'g' + hash(JSON.stringify(m.panels.map(p => [p.span, p.sweep, p.dih, [p.root, p.tip].map(s => [s.chord, s.bh, s.washout, s.up, s.lo])])));
    const dup = seen[fp];
    // Dateiname zuerst; der Ordner (z. B. „Vorrichtungen", „Rumpfspanten") nur, wenn der Name nichts sagt.
    let group = guessGroup(base, '?');
    if (group === '?') group = guessGroup(String(file.path || '').split('/').slice(0, -1).join(' '), cls.foil ? 'wing' : 'shape');
    let as;
    if (cls.foil && ['fix', 'cut', 'misc', 'nac', 'cnp', 'fus'].indexOf(group) < 0) as = 'w:' + guessRole(base);
    else as = 'd:' + ((group === 'wing' || group === 'tail') ? 'shape' : group);
    const span = m.panels.reduce((a, p) => a + (+p.span || 0), 0);
    const bh = Math.max.apply(null, m.panels.map(p => +p.blockH || 0));
    const skins = [], sgn = {}; m.panels.forEach(p => [p.root, p.tip].forEach(q => { const r = +q.skin || 0, v = +Math.abs(r).toFixed(2); if (r) sgn[r < 0 ? 'n' : 'p'] = 1; if (skins.indexOf(v) < 0) skins.push(v); }));
    const it = { id: file.name + '#0', type: 'gmfc', name: base, purpose: '', src: {}, gm: m, cls,
      info: m.panels.length + ' ' + T(m.panels.length === 1 ? 'Segment' : 'Segmente') + ' · ' + Math.round(span) + ' mm · ' + T('Block') + ' ' + Math.round(bh) + ' mm'
        + ' · ' + T(cls.foil ? 'Profile' : cls.canWing ? 'Querschnitte (offen)' : 'geschlossene Konturen') + ': ' + cls.names.slice(0, 4).join(', ') + (cls.names.length > 4 ? ' …' : '')
        + (cls.foil ? ' · ' + T('Beplankung') + ' ' + skins.join('/') + ' mm ' + T('je Seite') : '')
        + (m.foam ? ' · ' + T('Schaum') + ': ' + m.foam : ''),
      note: dup ? T('gleich wie in „') + dup + '“' : (cls.foil && sgn.n && sgn.p ? T('Beplankung in GMFC mit wechselndem Vorzeichen — als Betrag je Seite übernommen, bitte prüfen') : ''), use: !dup };
    gmSetAs(it, as);
    out.items.push(it);
    if (!dup) seen[fp] = file.name;
    return out;
  }

  // Kleine Vorschau: Tragfläche = Draufsicht (Spannweite nach rechts, Nasenleiste oben) mit
  // Wurzelprofil; DXF-Satz = alle Querschnitte übereinander (Wurzel → außen von Orange nach Blau).
  function drawGmfc(cv, it) {
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, m = it.gm;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(127,127,127,.08)'; ctx.fillRect(0, 0, W, H);
    const fg = getComputedStyle(document.documentElement).color || '#ccc';
    const fit = (x0, x1, y0, y1, bx, by, bw, bh, flipY) => {
      const sc = Math.min(bw / Math.max(1e-6, x1 - x0), bh / Math.max(1e-6, y1 - y0));
      const ox = bx + (bw - (x1 - x0) * sc) / 2, oy = by + (bh - (y1 - y0) * sc) / 2;
      return { X: x => ox + (x - x0) * sc, Y: y => flipY ? oy + (y1 - y) * sc : oy + (y - y0) * sc };
    };
    const col = (k, n) => { const t = n > 1 ? k / (n - 1) : 0; return 'rgb(' + Math.round(224 - 150 * t) + ',' + Math.round(138 + 25 * t) + ',' + Math.round(30 + 225 * t) + ')'; };
    if (it.as[0] === 'w' && it.cls.canWing) {
      // Draufsicht: Abschnittsgrenzen in Spannweitenrichtung, Nasenleiste um „Sweep back" versetzt.
      const st = []; let s0 = 0, le = 0;
      st.push({ s: 0, le: 0, c: +m.panels[0].root.chord || 0 });
      m.panels.forEach(p => { s0 += +p.span || 0; le += +p.sweep || 0; st.push({ s: s0, le, c: +p.tip.chord || 0 }); });
      let y0 = Infinity, y1 = -Infinity; st.forEach(q => { y0 = Math.min(y0, q.le); y1 = Math.max(y1, q.le + q.c); });
      const top = Math.round(H * 0.62);
      const f = fit(0, s0, y0, y1, 8, 8, W - 16, top - 12, false);
      ctx.strokeStyle = '#4aa3ff'; ctx.lineWidth = 1.5; ctx.beginPath();
      st.forEach((q, i) => i ? ctx.lineTo(f.X(q.s), f.Y(q.le)) : ctx.moveTo(f.X(q.s), f.Y(q.le)));
      for (let i = st.length - 1; i >= 0; i--) ctx.lineTo(f.X(st[i].s), f.Y(st[i].le + st[i].c));
      ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = 'rgba(127,127,127,.7)'; ctx.lineWidth = 1;
      st.forEach(q => { ctx.beginPath(); ctx.moveTo(f.X(q.s), f.Y(q.le)); ctx.lineTo(f.X(q.s), f.Y(q.le + q.c)); ctx.stroke(); });
      // Wurzelprofil darunter
      const r = m.panels[0].root, P = r.up.concat(r.lo.slice().reverse());
      const ys = P.map(p => p.y);
      const g = fit(0, 1, Math.min.apply(null, ys), Math.max.apply(null, ys), 8, top + 4, W - 16, H - top - 8, true);
      ctx.strokeStyle = '#e08a1e'; ctx.lineWidth = 1.4; ctx.beginPath();
      P.forEach((p, i) => i ? ctx.lineTo(g.X(p.x), g.Y(p.y)) : ctx.moveTo(g.X(p.x), g.Y(p.y))); ctx.stroke();
    } else {
      let chain = null; try { chain = App.gmfcToRibChain(m, it.name); } catch (e) {}
      if (chain) {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        chain.loops.forEach((L, k) => { const o = chain.ribs[k].off.x || 0; L.pts.forEach(p => { x0 = Math.min(x0, p.x + o); x1 = Math.max(x1, p.x + o); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }); });
        const f = fit(x0, x1, y0, y1, 8, 8, W - 16, H - 16, true);
        const n = chain.loops.length;
        chain.loops.forEach((L, k) => {
          if (k && chain.loops[k - 1] === L) return;
          const o = chain.ribs[k].off.x || 0;
          ctx.strokeStyle = col(k, n); ctx.lineWidth = 1.4; ctx.beginPath();
          L.pts.forEach((p, i) => i ? ctx.lineTo(f.X(p.x + o), f.Y(p.y)) : ctx.moveTo(f.X(p.x + o), f.Y(p.y)));
          ctx.closePath(); ctx.stroke();
        });
      }
    }
    ctx.fillStyle = fg; ctx.font = '10px sans-serif';
    ctx.fillText(T(it.as[0] === 'w' ? 'Draufsicht + Wurzelprofil' : 'Querschnitte (Wurzel orange → außen blau)'), 6, H - 4);
  }

  // GMFC-Datei → Tragflächen-Datensatz (Dateiformat wie projectData: Profil = { name, pts }).
  function gmWingRecord(it) {
    const cfg = App.gmfcToWingConfig(it.gm);
    const enc = p => ({ name: p.name, pts: p.map(q => [+(+q.x).toFixed(6), +(+q.y).toFixed(6)]) });
    const segs = cfg.segments.map(sg => { const o = {}; Object.keys(sg).forEach(k => { o[k] = k === 'profile' ? enc(sg.profile) : deep(sg[k]); }); return o; });
    const w = { name: it.name, uid: App.Projekt.newId('w'), root: { chord: cfg.root.chord, profile: enc(cfg.root.profile) }, segments: segs, spars: [], cfg: {} };
    if (cfg.sheeting != null) { w.cfg.sheeting = cfg.sheeting; w.cfg.sheetMode = 'global'; w.cfg.sheetSides = 'same'; }
    else { w.cfg.sheetMode = 'segment'; w.cfg.sheetSides = 'same'; }
    return w;
  }
  // GMFC-Datei → DXF-Satz: über den Reiter „DXF-Formen" (Rippenkette + Synchronpunkte) aufbauen und
  // als Satz abgreifen. Der Live-Zustand wird danach ohnehin durch das zusammengeführte Projekt ersetzt.
  function gmDxfPayload(it, syncMode) {
    const chain = App.gmfcToRibChain(it.gm, it.name);
    App.dxfApplyRibChain(chain);
    if ((syncMode !== 'gmfc' || !chain.gmfcSync) && App.dxfAutoSyncAll) { try { App.dxfAutoSyncAll(); } catch (e) {} }
    return App.Projekt.SET_KINDS.dxf.capture();
  }

  // ---------- Zusammenführen --------------------------------------------------------------
  function wingRecord(d, it) {
    const i = it.src.wingIndex;
    let w;
    if (!it.src.top && Array.isArray(d.wings) && d.wings[i]) w = deep(d.wings[i]);
    else {
      w = { root: deep(d.root), segments: deep(d.segments), spars: deep(d.spars || []), cfg: {} };
      Object.keys(d.cfg || {}).forEach(k => { if (isWingKey(k)) w.cfg[k] = deep(d.cfg[k]); });
    }
    w.name = it.name; w.uid = App.Projekt.newId('w');
    if (!w.cfg || typeof w.cfg !== 'object') w.cfg = {};
    // Die damals aktive Tragfläche: Einstellungen, die nur in d.cfg stehen (Altstände), mitnehmen.
    const act = it.src.top || i === Math.max(0, +d.activeWing || 0);
    if (act) Object.keys(d.cfg || {}).forEach(k => { if (isWingKey(k) && w.cfg[k] === undefined) w.cfg[k] = deep(d.cfg[k]); });
    return w;
  }
  function cutSnapshot(d, it) {
    const c = d.cfg || {}, L = c.waList || [], e = L[it.src.cutIndex] || {};
    if (it.src.active) { const o = {}; Object.keys(c).forEach(k => { if (isCutKey(k) && CUT_META.indexOf(k) < 0) o[k] = deep(c[k]); }); return o; }
    return deep(e.cfg || {});
  }
  function emptySkeleton(baseD, name) {
    const c = deep(baseD.cfg || {});
    Object.keys(c).forEach(k => { if (isCutKey(k) || isWingKey(k) || DXF_CFG().indexOf(k) >= 0) delete c[k]; });
    return {
      v: 6, cfg: c, material: deep(baseD.material || { id: null }), projectName: name || '',
      notes: deep(baseD.notes || {}), wings: [], activeWing: 0,
      dxf: deep(App.PROJECT_DEFAULTS ? App.PROJECT_DEFAULTS.dxf : {}), modelGcode: null, model3d: null, meshedit: null, cadBgs: [],
      parts: {}, tree: { v: 1, nodes: (App.Projekt.GROUPS || []).map(g => ({ id: 'g_' + g.g, kind: 'group', g: g.g, name: g.name })) }
    };
  }
  // sel: [{ file (analyze-Ergebnis), item }], opt: { mode: 'new'|'add', name, baseFile }
  function merge(sel, opt) {
    let P;
    if (opt.mode === 'add') {
      P = App.projectData();
      P.parts = P.parts || {}; P.tree = P.tree || { v: 1, nodes: [] };
      if (opt.name) P.projectName = opt.name;
    } else {
      const bf = opt.baseFile || (sel[0] && sel[0].file);
      P = emptySkeleton((bf && bf.d) || {}, opt.name);
    }
    const nodes = P.tree.nodes;
    const addNode = n => { nodes.push(Object.assign({ id: App.Projekt.newId() }, n)); };
    const baseD = opt.mode === 'add' ? null : ((opt.baseFile || (sel[0] && sel[0].file) || {}).d || null);
    // Schnitt-Umgebung der Herkunftsdatei (Blocklage, Werkstoff, Seite …), wenn sie nicht die Basis ist.
    const ctxOf = d => {
      if (!d || d === baseD) return null;   // GMFC-Dateien (d = null) bringen keine Schnitt-Umgebung mit
      const o = {}, c = d.cfg || {};
      (App.Projekt.CTX_KEYS || []).forEach(k => { if (c[k] !== undefined) o[k] = deep(c[k]); });
      if (d.material && d.material.id != null) o['@mat'] = d.material.id;
      return o;
    };
    const ctxByItem = new Map(sel.map(x => [x.item, ctxOf(x.file.d)]));
    const nodeExtra = it => { const o = {}; if (it.purpose && String(it.purpose).trim()) o.purpose = String(it.purpose).trim(); const c = ctxByItem.get(it); if (c) o.ctx = c; return o; };
    // Tragflächen
    if (!Array.isArray(P.wings)) P.wings = [];
    const wingFp = w => 'w' + hash(JSON.stringify([w.root, w.segments, w.spars || []]));
    const uidByFp = {};
    (P.wings || []).forEach(w => { if (w.uid) uidByFp[wingFp(w)] = w.uid; });
    sel.filter(x => x.item.type === 'wing').forEach(({ file, item }) => {
      const w = wingRecord(file.d, item);
      uidByFp[wingFp(w)] = w.uid;
      P.wings.push(w);
      addNode(Object.assign({ kind: 'wing', ref: { uid: w.uid }, role: item.role, parent: 'g_' + (item.role === 'wing' ? 'wing' : 'tail') }, nodeExtra(item)));
    });
    // GMFC-Dateien als Tragfläche / Leitwerk
    sel.filter(x => x.item.type === 'gmfc' && x.item.as[0] === 'w').forEach(({ item }) => {
      const w = gmWingRecord(item);
      uidByFp[wingFp(w)] = w.uid;
      P.wings.push(w);
      addNode(Object.assign({ kind: 'wing', ref: { uid: w.uid }, role: item.role, parent: 'g_' + (item.role === 'wing' ? 'wing' : 'tail') }, nodeExtra(item)));
    });
    if (!P.wings.length) {   // ein Projekt braucht mindestens eine Tragfläche: Vorgabe der Basisdatei
      const bf = opt.baseFile || (sel[0] && sel[0].file);
      const d = bf ? bf.d : null;
      const w = d && Array.isArray(d.wings) && d.wings[0] ? deep(d.wings[0]) : (d && d.root ? { name: T('Tragfläche') + ' 1', root: deep(d.root), segments: deep(d.segments), spars: [], cfg: {} } : null);
      if (w) { w.uid = App.Projekt.newId('w'); P.wings.push(w); }
      else if (window.Airfoil && Airfoil.naca4) {   // nur GMFC-Konturen gewählt: Vorgabe-Tragfläche (wie „Neues Projekt")
        const enc = p => ({ name: p.name, pts: p.map(q => [q.x, q.y]) });
        const sg = App.mkSeg ? App.mkSeg({ chord: 160, span: 300, sweep: 10, washout: 0, dih: 0 }) : { chord: 160, span: 300, sweep: 10, washout: 0, dih: 0 };
        sg.profile = enc(Airfoil.naca4('2412', 100));
        P.wings.push({ name: T('Tragfläche') + ' 1', uid: App.Projekt.newId('w'), root: { chord: 200, profile: enc(Airfoil.naca4('2412', 100)) }, segments: [sg], spars: [], cfg: {} });
      }
    }
    const aw = Math.max(0, Math.min(P.wings.length - 1, +P.activeWing || 0));
    if (P.wings[aw]) { P.root = P.wings[aw].root; P.segments = P.wings[aw].segments; P.spars = P.wings[aw].spars || []; P.activeWing = aw; }
    // Ausschnitte
    const cuts = sel.filter(x => x.item.type === 'cutout');
    if (cuts.length) {
      let L = Array.isArray(P.cfg.waList) ? P.cfg.waList : [];
      const hadActive = L.length > 0;
      if (!hadActive) Object.keys(P.cfg).forEach(k => { if (isCutKey(k) && CUT_META.indexOf(k) < 0) delete P.cfg[k]; });
      cuts.forEach(({ file, item }, j) => {
        let cid = 'wa' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const snap = cutSnapshot(file.d, item);
        // Bezugstragfläche (Profilquelle „Wurzelprofil"): in der Herkunftsdatei über die Sitzungs-id
        // (w1, w2 … = Reihenfolge) oder die damals aktive Tragfläche — hier fest über die uid verbinden.
        if ((snap.waSrc || 'root') === 'root') {
          const W = Array.isArray(file.d.wings) && file.d.wings.length ? file.d.wings : (file.d.root ? [{ root: file.d.root, segments: file.d.segments, spars: file.d.spars || [] }] : []);
          let wi = Math.max(0, Math.min(W.length - 1, +file.d.activeWing || 0));
          const ref = snap.waWing;
          if (ref) { const byUid = W.findIndex(w => w.uid === ref); const m = /^w(\d+)$/.exec(ref); if (byUid >= 0) wi = byUid; else if (m && +m[1] >= 1 && +m[1] <= W.length) wi = +m[1] - 1; }
          const src = W[wi];
          const uid = src ? uidByFp[wingFp(src)] : null;
          if (uid) snap.waWing = uid;
          else { snap.waWing = null; item.purpose = ((item.purpose || '') + ' ' + T('(Bezugstragfläche nicht übernommen)')).trim(); }
        }
        const e = { id: cid, name: item.name };
        if (!hadActive && j === 0) { Object.keys(snap).forEach(k => { P.cfg[k] = snap[k]; }); P.cfg.waActive = 0; if (file.d.cfg && file.d.cfg.waSeg && !P.cfg.waSeg) P.cfg.waSeg = deep(file.d.cfg.waSeg); }
        else e.cfg = snap;
        L.push(e);
        addNode(Object.assign({ kind: 'cutout', ref: { id: cid }, parent: 'g_' + item.group }, nodeExtra(item)));
      });
      P.cfg.waList = L; if (P.cfg.waActive == null) P.cfg.waActive = 0;
      P.cfg.waShared = P.cfg.waShared === true;
    }
    // Sätze: DXF-Formen und 3D-Modelle
    const addSet = (kind, payload, item) => {
      P.parts[kind] = P.parts[kind] || { active: null, list: [] };
      const ps = P.parts[kind], uid = App.Projekt.newId(kind === 'dxf' ? 'd' : 'm');
      if (!ps.active) {
        // Live-Daten des Projekts ohne Satz (v5 im „hinzufügen"-Modus)? Dann zuerst diese als Satz eintragen.
        const liveHas = kind === 'dxf' ? !!(P.dxf && P.dxf.layers && Object.keys(P.dxf.layers).length) : !!P.model3d;
        if (liveHas) { const u0 = App.Projekt.newId(kind === 'dxf' ? 'd' : 'm'); ps.list.push({ uid: u0, name: T(kind === 'dxf' ? 'DXF-Formen' : '3D-Modell') }); ps.active = u0; }
      }
      if (!ps.active) {
        ps.list.push({ uid, name: item.name }); ps.active = uid;
        if (kind === 'dxf') { P.dxf = payload.dxf; DXF_CFG().forEach(k => { if (payload.cfg && payload.cfg[k] !== undefined) P.cfg[k] = payload.cfg[k]; else delete P.cfg[k]; }); }
        else { P.model3d = payload.model3d; P.modelGcode = payload.modelGcode; }
      } else ps.list.push({ uid, name: item.name, data: payload });
      addNode(Object.assign({ kind, ref: { uid }, parent: 'g_' + item.group }, nodeExtra(item)));
    };
    sel.filter(x => x.item.type === 'dxf').forEach(({ file, item }) => {
      const dd = deep(file.d.dxf); delete dd.undo; delete dd.redo;
      const cfg = {}; DXF_CFG().forEach(k => { if (file.d.cfg && file.d.cfg[k] !== undefined) cfg[k] = deep(file.d.cfg[k]); });
      if (dd.kerfMode == null) dd.kerfMode = (file.d.cfg && file.d.cfg.kerfMode) || 'ratio';
      addSet('dxf', { dxf: dd, cfg }, item);
    });
    sel.filter(x => x.item.type === 'gmfc' && x.item.as[0] === 'd').forEach(({ item }) => {
      addSet('dxf', gmDxfPayload(item, opt.gmfcSync), item);
    });
    sel.filter(x => x.item.type === 'model3d').forEach(({ file, item }) => {
      addSet('model3d', { model3d: deep(file.d.model3d), modelGcode: deep(file.d.modelGcode || null) }, item);
    });
    // Rumpf: höchstens einer — der erste gewählte ersetzt den bisherigen
    const fus = sel.find(x => x.item.type === 'fus');
    if (fus) {
      Object.keys(P.cfg).forEach(k => { if (isFusKey(k)) delete P.cfg[k]; });
      Object.keys(fus.file.d.cfg || {}).forEach(k => { if (isFusKey(k)) P.cfg[k] = deep(fus.file.d.cfg[k]); });
      const pur = nodeExtra(fus.item);
      const fn = nodes.find(n => n.kind === 'fus');
      if (fn) Object.assign(fn, pur, { parent: 'g_' + fus.item.group }); else addNode(Object.assign({ kind: 'fus', parent: 'g_' + fus.item.group }, pur));
    }
    if (opt.nacCount != null) P.tree.nacCount = Math.max(0, Math.min(16, Math.round(+opt.nacCount || 0)));
    else if (sel.some(x => x.item.group === 'nac') && !(+P.tree.nacCount > 0)) P.tree.nacCount = 1;
    if (!(+P.tree.nacCount > 0)) delete P.tree.nacCount;
    P.v = 6;
    return P;
  }

  // ---------- Bedienung -------------------------------------------------------------------
  let ui = null;
  function close() { if (ui && ui.el) ui.el.remove(); ui = null; }
  function readFiles(fileList) {
    return Promise.all(Array.from(fileList).map(f => /\.cnc$/i.test(f.name)
      ? f.arrayBuffer().then(buf => ({ name: f.name, buf, path: f.webkitRelativePath || '' }))
      : f.text().then(text => ({ name: f.name, text }))));
  }
  function pickFiles(opts) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true;
    inp.accept = opts && opts.gmfc ? '.cnc' : '.json,application/json,.cnc';
    inp.style.display = 'none'; document.body.appendChild(inp);
    inp.onchange = () => {
      const fl = inp.files; inp.remove();
      if (!fl || !fl.length) return;
      readFiles(fl).then(files => { if (ui) addFiles(files); else open(files, opts); });
    };
    inp.click();
  }
  // Beim Öffnen einer alten Datei fragen? (nur Format < 6 und nur, wenn nicht abgeschaltet)
  function wantsDialog(text) {
    try { if (localStorage.getItem(LS_ASK) === 'no') return false; } catch (e) {}
    const m = /"v"\s*:\s*(\d+)/.exec(String(text || '').slice(0, 400));
    return !!(m && +m[1] < 6 && App.Projekt);
  }
  function addFiles(files) {
    files.forEach(f => {
      if (ui.files.some(x => x.name === f.name)) return;
      ui.files.push(f.buf ? analyzeCnc(f, ui.seen) : analyze(f, ui.seen));
    });
    render();
  }
  function open(files, opts) {
    close();
    opts = opts || {};
    const el = document.createElement('div');
    el.className = 'pjimp-overlay';
    el.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10050;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:30px 12px';
    document.body.appendChild(el);
    const hasProject = !!(st().projectName || (st().wings && st().wings.length > 1) || (st().dxf && st().dxf.layers && Object.keys(st().dxf.layers).length));
    ui = { el, files: [], seen: {}, gmSync: 'auto', mode: opts.onPlain ? 'new' : (hasProject ? 'add' : 'new'), name: '', baseIdx: 0, onPlain: opts.onPlain || null };
    files.forEach(f => ui.files.push(f.buf ? analyzeCnc(f, ui.seen) : analyze(f, ui.seen)));
    const pn = ui.files.map(f => f.projectName).find(n => n && n !== 'Tragfläche');
    const gmOnly = ui.files.length && ui.files.every(f => f.gmfc);
    ui.name = opts.onPlain ? (pn || (ui.files[0] && ui.files[0].base) || '') : (st().projectName || pn || '');
    // Gondeln: Wert des Projekts, sonst 2 vorschlagen, wenn Gondel-Teile dabei sind (z. B. Me 262) — bitte prüfen.
    const cur = App.Projekt && App.Projekt.nacCount ? App.Projekt.nacCount() : 0;
    const hasNac = ui.files.some(f => f.items.some(it => it.group === 'nac'));
    ui.nac = ui.mode === 'add' && cur ? cur : (hasNac ? 2 : 0);
    render();
  }
  function render() {
    if (!ui) return;
    const el = ui.el; el.innerHTML = '';
    const box = document.createElement('div');
    box.style.cssText = 'background:var(--panel,#1b2230);color:var(--fg,#e6e6e6);border:1px solid var(--line,#3a4558);border-radius:10px;max-width:1150px;width:100%;padding:16px 18px;box-shadow:0 10px 40px rgba(0,0,0,.5)';
    el.appendChild(box);
    const h = document.createElement('h2'); h.style.margin = '0 0 6px'; h.textContent = T('Alte Projekte übernehmen');
    box.appendChild(h);
    const intro = document.createElement('div'); intro.className = 'hint';
    intro.textContent = T('Je Datei steht unten, was darin steckt. Haken = übernehmen. Name, Rolle bzw. Gruppe und Zweck lassen sich ändern. Vorgaben, die in älteren Projekten automatisch entstanden sind (leere Tragfläche, leerer Ausschnitt), und Teile, die schon in einer anderen Datei vorkommen, sind abgewählt. Die alten Dateien bleiben unverändert.')
      + (ui.files.some(f => f.gmfc) ? ' ' + T('GMFC-Dateien (.cnc): je Datei eine Vorschau (anklicken = größer). Unter „Rolle / Gruppe" wählen, ob sie als Tragfläche bzw. Leitwerk in den Tragflächendesigner kommt oder als DXF-Satz (Rippenkette) in eine Gruppe des Projektbaums. Der Vorschlag kommt aus Dateiname und Geometrie — bitte prüfen.') : '');
    box.appendChild(intro);
    // Kopf: Modus, Name, Basis
    const head = document.createElement('div'); head.style.cssText = 'display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin:10px 0';
    const modeSel = document.createElement('select');
    [['new', 'als neues Projekt'], ['add', 'zum aktuellen Projekt hinzufügen']].forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = T(l); modeSel.appendChild(o); });
    modeSel.value = ui.mode; modeSel.onchange = () => { ui.mode = modeSel.value; render(); };
    const lab = (t, c) => { const s = document.createElement('label'); s.style.cssText = 'display:flex;gap:6px;align-items:center'; s.appendChild(document.createTextNode(T(t))); s.appendChild(c); return s; };
    head.appendChild(lab('Übernehmen', modeSel));
    const nameInp = document.createElement('input'); nameInp.type = 'text'; nameInp.value = ui.name; nameInp.style.minWidth = '260px';
    nameInp.oninput = () => { ui.name = nameInp.value; };
    head.appendChild(lab('Projektname', nameInp));
    const nac = document.createElement('input'); nac.type = 'number'; nac.min = '0'; nac.max = '16'; nac.step = '1'; nac.style.width = '60px';
    nac.value = String(ui.nac); nac.onchange = () => { ui.nac = Math.max(0, Math.min(16, Math.round(+nac.value || 0))); nac.value = String(ui.nac); };
    const ln = lab('Triebwerks-/Motorgondeln', nac);
    ln.title = T('Anzahl der Gondeln am Modell (z. B. 2 bei der Me 262). 0 = keine Gondeln; die Gruppe „Triebwerksgondeln" wird dann nicht beachtet.');
    head.appendChild(ln);
    if (ui.mode === 'new' && ui.files.filter(f => !f.gmfc).length > 1) {
      const bs = document.createElement('select');
      ui.files.forEach((f, i) => { if (f.gmfc) return; const o = document.createElement('option'); o.value = String(i); o.textContent = f.name; bs.appendChild(o); });
      bs.value = String(ui.baseIdx); bs.onchange = () => { ui.baseIdx = +bs.value; };
      const l = lab('Projekt-Einstellungen aus', bs);
      l.title = T('Aus dieser Datei kommen Werkstoff, Block-, G-Code- und Schneideinstellungen und die Notizen des neuen Projekts.');
      head.appendChild(l);
    }
    if (ui.files.some(f => f.gmfc)) {
      const gs = document.createElement('select');
      [['auto', 'automatisch (Nase + Umkehrpunkte)'], ['gmfc', 'wie in GMFC (Index für Index)']].forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = T(l); gs.appendChild(o); });
      gs.value = ui.gmSync; gs.onchange = () => { ui.gmSync = gs.value; };
      const l = lab('Punktzuordnung der GMFC-Konturen', gs);
      l.title = T('Gilt für GMFC-Dateien, die als DXF-Satz übernommen werden. Lässt sich später im Reiter „DXF-Formen" je Segment umschalten.');
      head.appendChild(l);
    }
    box.appendChild(head);
    // Dateien
    ui.files.forEach((f, fi) => {
      const sec = document.createElement('div'); sec.style.cssText = 'border:1px solid var(--line,#3a4558);border-radius:8px;margin:10px 0;padding:8px 10px';
      const fh = document.createElement('div'); fh.style.cssText = 'display:flex;gap:10px;align-items:center;justify-content:space-between';
      const usable = f.items.length;
      fh.innerHTML = '<b>' + esc(f.name) + '</b>' + '<span style="color:var(--muted)">' + esc(f.error || (f.gmfc ? T('GMFC-Projekt') + (f.foam ? ' · ' + T('Schaum') + ': ' + f.foam : '') : (f.projectName ? T('Projektname') + ': ' + f.projectName + ' · ' : '') + T('Format') + ' v' + f.v + ' · ' + usable + ' ' + T(usable === 1 ? 'Teil' : 'Teile'))) + '</span>';
      const rm = document.createElement('button'); rm.textContent = '✕'; rm.title = T('Datei aus der Liste nehmen');
      rm.onclick = () => { ui.files.splice(fi, 1); ui.baseIdx = 0; render(); };
      fh.appendChild(rm);
      sec.appendChild(fh);
      if (f.items.length) {
        const tb = document.createElement('table'); tb.className = 'set-table'; tb.style.width = '100%';
        tb.innerHTML = '<tr><th></th><th style="text-align:left">' + esc(T('Art')) + '</th><th style="text-align:left">' + esc(T('Name')) + '</th><th style="text-align:left">' + esc(T('Rolle / Gruppe'))
          + '</th><th style="text-align:left">' + esc(T('Inhalt')) + '</th><th style="text-align:left">' + esc(T('Zweck')) + '</th></tr>';
        f.items.forEach(it => {
          const tr = document.createElement('tr');
          if (it.note) tr.title = it.note;
          const td = () => { const c = document.createElement('td'); tr.appendChild(c); return c; };
          const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!it.use; cb.onchange = () => { it.use = cb.checked; };
          td().appendChild(cb);
          td().textContent = it.label;
          const ni = document.createElement('input'); ni.type = 'text'; ni.value = it.name; ni.style.width = '100%'; ni.style.textAlign = 'left';
          ni.oninput = () => { it.name = ni.value; }; td().appendChild(ni);
          const sel = document.createElement('select');
          let cv = null;
          if (it.type === 'gmfc') {
            const og = (label, opts) => { const g = document.createElement('optgroup'); g.label = T(label); opts.forEach(([v, l, dis]) => { const o = document.createElement('option'); o.value = v; o.textContent = T(l); if (dis) o.disabled = true; g.appendChild(o); }); sel.appendChild(g); };
            og('Tragflächendesigner', GM_ROLES.map(r => ['w:' + r, ROLE_LABEL[r], !it.cls.canWing]));
            og('DXF-Satz in Gruppe', GROUP_OPTS().map(([g, l]) => ['d:' + g, l]));
            sel.value = it.as;
            sel.onchange = () => { gmSetAs(it, sel.value); tr.children[1].textContent = it.label; if (cv) drawGmfc(cv, it); if (tr._big) drawGmfc(tr._big.querySelector('canvas'), it); };
            if (!it.cls.canWing) sel.title = T('Geschlossene Konturen lassen sich nur als DXF-Satz übernehmen.');
          } else if (it.type === 'wing') {
            Object.keys(ROLE_LABEL).forEach(r => { const o = document.createElement('option'); o.value = r; o.textContent = T(ROLE_LABEL[r]); sel.appendChild(o); });
            sel.value = it.role; sel.onchange = () => { it.role = sel.value; it.group = sel.value === 'wing' ? 'wing' : 'tail'; };
          } else {
            GROUP_OPTS().forEach(([g, l]) => { const o = document.createElement('option'); o.value = g; o.textContent = T(l); sel.appendChild(o); });
            sel.value = it.group; sel.onchange = () => { it.group = sel.value; };
            if (it.type === 'fus') sel.disabled = true;
          }
          td().appendChild(sel);
          const ti = td(); ti.innerHTML = esc(it.info) + (it.note ? '<div style="color:var(--warn,#e0a040);font-size:12px">' + esc(it.note) + '</div>' : '');
          if (it.type === 'gmfc') {
            cv = document.createElement('canvas'); cv.width = 260; cv.height = 120; cv.className = 'pjimp-gmfc';
            const size = () => { cv.style.width = cv.width + 'px'; cv.style.height = cv.height + 'px'; cv.style.maxWidth = 'none'; };
            cv.style.cssText = 'display:block;margin-top:4px;border:1px solid var(--line,#3a4558);border-radius:6px;cursor:zoom-in'; size();
            cv.title = T('Anklicken: groß darunter anzeigen / wieder schließen');
            cv.onclick = () => {
              if (tr._big) { tr._big.remove(); tr._big = null; return; }
              const r2 = document.createElement('tr'), c2 = document.createElement('td'); c2.colSpan = 6;
              const bc = document.createElement('canvas'); bc.width = 900; bc.height = 380; bc.className = 'pjimp-gmfc-big';
              bc.style.cssText = 'display:block;margin:4px auto 8px;width:900px;height:380px;max-width:none;border:1px solid var(--line,#3a4558);border-radius:6px;cursor:zoom-out';
              bc.onclick = () => { r2.remove(); tr._big = null; };
              c2.appendChild(bc); r2.appendChild(c2); tr.after(r2); tr._big = r2; drawGmfc(bc, it);
            };
            ti.appendChild(cv); drawGmfc(cv, it);
          }
          const pi = document.createElement('input'); pi.type = 'text'; pi.value = it.purpose; pi.placeholder = T('wofür ist das?'); pi.style.width = '100%'; pi.style.textAlign = 'left';
          pi.oninput = () => { it.purpose = pi.value; }; td().appendChild(pi);
          tb.appendChild(tr);
        });
        sec.appendChild(tb);
      } else if (!f.error) {
        const e = document.createElement('div'); e.className = 'hint'; e.textContent = T('Nichts gefunden, was übernommen werden kann.'); sec.appendChild(e);
      }
      box.appendChild(sec);
    });
    // Fuß
    const foot = document.createElement('div'); foot.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:12px';
    const bAdd = document.createElement('button'); bAdd.textContent = T('Weitere Dateien…'); bAdd.onclick = () => pickFiles();
    foot.appendChild(bAdd);
    const sp = document.createElement('span'); sp.style.flex = '1'; foot.appendChild(sp);
    if (ui.onPlain) {
      const ask = document.createElement('label'); ask.style.cssText = 'display:flex;gap:6px;align-items:center;color:var(--muted)';
      const c = document.createElement('input'); c.type = 'checkbox';
      try { c.checked = localStorage.getItem(LS_ASK) === 'no'; } catch (e) {}
      c.onchange = () => { try { localStorage.setItem(LS_ASK, c.checked ? 'no' : 'yes'); } catch (e) {} };
      ask.appendChild(c); ask.appendChild(document.createTextNode(T('beim Öffnen alter Projekte nicht mehr fragen')));
      foot.appendChild(ask);
      const bPlain = document.createElement('button'); bPlain.textContent = T('Einfach öffnen (wie bisher)');
      bPlain.title = T('Die Datei ohne Auswahl öffnen; der Projektbaum wird automatisch aufgebaut.');
      bPlain.onclick = () => { const f = ui.onPlain; close(); f(); };
      foot.appendChild(bPlain);
    }
    const bCancel = document.createElement('button'); bCancel.textContent = T('Abbrechen'); bCancel.onclick = close;
    foot.appendChild(bCancel);
    const bOk = document.createElement('button'); bOk.className = 'primary'; bOk.textContent = T('Übernehmen');
    bOk.onclick = run;
    foot.appendChild(bOk);
    box.appendChild(foot);
  }
  function run() {
    if (!ui) return;
    const sel = [];
    ui.files.forEach(f => f.items.forEach(it => { if (it.use) sel.push({ file: f, item: it }); }));
    if (!sel.length) { window.alert(T('Nichts ausgewählt.')); return; }
    if (ui.mode === 'new' && (st().projectName || (st().wings && st().wings.length > 1)) && window.confirm
      && !window.confirm(T('Neues Projekt aus den gewählten Teilen anlegen? Das aktuelle Projekt wird dabei geschlossen (nicht gespeicherte Änderungen gehen verloren).'))) return;
    const mode = ui.mode, name = ui.name, baseFile = ui.files[ui.baseIdx] || ui.files[0];
    if (!ui.nac && sel.some(x => x.item.group === 'nac')
      && !window.confirm(T('Es sind Teile unter „Triebwerksgondeln" gewählt, die Anzahl der Gondeln ist aber 0. Trotzdem übernehmen? (Die Anzahl lässt sich in der Projektstruktur ändern.)'))) return;
    const nacCount = ui.nac;
    let P;
    try { P = merge(sel, { mode, name, baseFile: ui.files.find((f, i) => i >= ui.baseIdx && !f.gmfc) || ui.files.find(f => !f.gmfc) || baseFile, nacCount, gmfcSync: ui.gmSync }); }
    catch (e) { console.error(e); window.alert(T('Zusammenführen fehlgeschlagen: ') + e.message); return; }
    close();
    if (mode === 'new' && App.newProject) App.newProject(true);
    App.loadProject(JSON.stringify(P));
    if (App.toast) App.toast(sel.length + ' ' + T(sel.length === 1 ? 'Teil übernommen' : 'Teile übernommen') + ' — ' + T('bitte unter neuem Namen speichern.'));
    st()._ovSel = 'projtree';
    if (App.switchView) App.switchView('material');
  }

  App.ProjektImport = { pickFiles, open, close, wantsDialog, analyze, analyzeCnc, merge, isDummyWing, drawGmfc };
})();
