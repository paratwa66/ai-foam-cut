/* projekt.js — Projektbaum: Datenmodell (Etappe 0 der Projektstruktur, Paratwa Edition)
 *
 * Ein Projekt ist ein Flugmodell. Alle Bauteile hängen in einem Baum:
 *
 *   Projekt
 *   ├── Rumpf            (Rumpf-Konstrukteur / STL-Rumpf; später Spantensatz, Sektionen)
 *   ├── Tragflächen      (Tragflächen mit Rolle „Tragfläche")
 *   ├── Leitwerke        (Tragflächen mit Rolle „Höhenleitwerk" / „Seitenleitwerk")
 *   ├── Ausschnitte      (Einträge aus der Ausschnitt-Liste cfg.waList)
 *   ├── Vorrichtungen    (ab Etappe 4)
 *   ├── DXF-Formen / 3D-Teile
 *   └── Unsortiert
 *
 * GRUNDSATZ „Verweisen statt umziehen": Der Baum ist ein Verzeichnis ÜBER den vorhandenen
 * Daten. Die Daten selbst bleiben, wo sie heute liegen (state.wings, state.cfg.waList,
 * state.cfg.rpro*, state.dxf …), kein Modul muss dafür geändert werden. Ein Knoten trägt nur:
 *   id       feste Kennung (bleibt beim Speichern/Laden gleich)
 *   kind     group | wing | fus | cutout | dxf | model3d | mesh | cad | item
 *   parent   id des Elternknotens (null = direkt unter dem Projekt)
 *   g        nur bei kind 'group': feste Gruppenkennung (fus, wing, tail, cut, fix, shape, misc)
 *   ref      Verweis auf die Daten: wing -> { uid } (state.wings[i].uid), cutout -> { id } (waList)
 *   role     nur bei kind 'wing': wing | htp | vtp (Tragfläche, Höhen-, Seitenleitwerk)
 *   name     eigener Name (Gruppen, freie Einträge). Tragflächen und Ausschnitte heißen wie ihr Datensatz.
 *   purpose  Zweck, freier Text („wofür ist das")
 *   status   '' | design | gcode | cut (entworfen, G-Code erzeugt, geschnitten)
 *
 * DATEI: Projektformat v6 = v5 + Feld `tree` (+ `uid` je Tragfläche). Ältere Programmstände
 * lesen v6 weiterhin (sie übergehen die neuen Felder). Beim Laden eines v5-Projekts wird der
 * Baum automatisch aus dem Inhalt aufgebaut (migrate). Der Baum gleicht sich bei jedem Zugriff
 * mit den Daten ab (sync): neue Tragflächen/Ausschnitte bekommen einen Knoten, gelöschte
 * verlieren ihn.
 *
 * ZUGEHÖRIGKEIT DER EINSTELLUNGEN (cfgOwner): welche state.cfg-Schlüssel zu welchem Bauteiltyp
 * gehören. Heute nur Auskunft (Prüfung, Entwicklung); ab Etappe 3/4 Grundlage für den Tausch
 * weiterer Bauteile nach dem Vorbild von wings.js.
 *
 * Andere Module rufen nur geschützt: (App.Projekt && App.Projekt.…).
 */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const T = s => (window.I18N ? window.I18N.t(s) : s);
  const st = () => App.state;

  const TREE_V = 1;
  const FILE_V = 6;

  // ---------- Feste Gruppen (Reihenfolge = Anzeige) ---------------------------------------
  const GROUPS = [
    { g: 'fus', name: 'Rumpf' },
    { g: 'wing', name: 'Tragflächen' },
    { g: 'tail', name: 'Leitwerke' },
    { g: 'nac', name: 'Triebwerksgondeln' },
    { g: 'cnp', name: 'Kabinenhaube' },
    { g: 'cut', name: 'Ausschnitte' },
    { g: 'fix', name: 'Vorrichtungen' },
    { g: 'shape', name: 'DXF-Formen / 3D-Teile' },
    { g: 'misc', name: 'Unsortiert' }
  ];
  const ROLES = [['wing', 'Tragfläche'], ['htp', 'Höhenleitwerk'], ['vtp', 'Seitenleitwerk']];
  const STATUS = [['', '—'], ['design', 'entworfen'], ['gcode', 'G-Code erzeugt'], ['cut', 'geschnitten']];
  const KIND_LABEL = { wing: 'Tragfläche', fus: 'Rumpf', cutout: 'Ausschnitt', dxf: 'DXF-Formen', model3d: '3D-Modell',
    mesh: '3D-Bearbeitung', cad: 'CAD-Zeichnung', item: 'Eintrag', group: 'Gruppe' };
  // Einzelbauteile (höchstens ein Knoten je Projekt) und ihre Standardgruppe.
  const SINGLE = { fus: 'fus', mesh: 'shape', cad: 'shape' };
  // Bauteile in Sätzen (mehrere je Projekt, Tauschprinzip wie bei den Tragflächen, siehe unten).
  const SET_GROUP = { dxf: 'shape', model3d: 'shape' };

  // ---------- Kennungen -------------------------------------------------------------------
  function newId(prefix) {
    return (prefix || 'n') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // ---------- Baum anlegen / lesen -------------------------------------------------------
  function freshTree() {
    return { v: TREE_V, nodes: GROUPS.map(gr => ({ id: 'g_' + gr.g, kind: 'group', g: gr.g, parent: null, name: gr.name })) };
  }
  // Rohzugriff ohne Abgleich (für sync selbst).
  function raw() {
    const s = st();
    if (!s.tree || typeof s.tree !== 'object' || !Array.isArray(s.tree.nodes)) s.tree = freshTree();
    // Fehlende feste Gruppen ergänzen (z. B. nach einer Programmerweiterung).
    GROUPS.forEach(gr => { if (!s.tree.nodes.some(n => n.kind === 'group' && n.g === gr.g)) s.tree.nodes.push({ id: 'g_' + gr.g, kind: 'group', g: gr.g, parent: null, name: gr.name }); });
    return s.tree;
  }
  const groupId = g => { const n = raw().nodes.find(x => x.kind === 'group' && x.g === g); return n ? n.id : null; };
  function get(id) { return raw().nodes.find(n => n.id === id) || null; }
  function children(parentId) {
    const L = raw().nodes.filter(n => (n.parent || null) === (parentId || null));
    if (!parentId) {   // feste Gruppen immer in der festen Reihenfolge, eigene dahinter
      const ord = n => { const i = n.kind === 'group' ? GROUPS.findIndex(g => g.g === n.g) : -1; return i < 0 ? 999 : i; };
      L.sort((a, b) => ord(a) - ord(b));
    }
    return L;
  }
  // Anzahl der Triebwerks-/Motorgondeln des Modells (0 = keine; die Gruppe wird dann nicht beachtet).
  function nacCount() { const v = +raw().nacCount; return isFinite(v) && v > 0 ? Math.min(16, Math.round(v)) : 0; }
  function setNacCount(n) { const v = Math.max(0, Math.min(16, Math.round(+n || 0))); raw().nacCount = v; return v; }

  // ---------- Vorhandene Daten erkennen ---------------------------------------------------
  function wingRecs() {
    const s = st();
    return (App.wingList ? App.wingList() : (s.wings || [])).map((w, i) => ({ w, i }));
  }
  // Ausschnitte aus cfg.waList. Der Reiter „Ausschnitte" legt beim ersten Aufruf von selbst einen
  // leeren „Ausschnitt 1" an — der zählt erst als Bauteil, wenn er umbenannt wurde, ein zweiter
  // dazukommt oder er die G-Code-Quelle ist.
  // Gruppe eines Ausschnitts: Kabinenhaube (Haubenausschnitt bzw. Kontur aus DXF) oder Ausschnitte.
  function cutGroup(c) {
    const L = st().cfg.waList, i = Array.isArray(L) && c ? L.indexOf(c) : -1;
    if (i < 0 || !window.Ausschnitt || !Ausschnitt.kindOfCut) return 'cut';
    const k = Ausschnitt.kindOfCut(i);
    if (k === 'fa' && Ausschnitt.cutSrc && Ausschnitt.cutSrc(i) === 'nac') return 'nac';
    if (k === 'canopy' || (k === 'fa' && Ausschnitt.cutSrc && Ausschnitt.cutSrc(i) === 'dxf')) return 'cnp';
    return 'cut';
  }
  function cutRecs() {
    const c = st().cfg || {}, L = c.waList;
    if (!Array.isArray(L)) return [];
    const list = L.filter(x => x && x.id);
    if (list.length === 1 && !list[0].cfg && String(list[0].name || '').trim() === T('Ausschnitt') + ' 1' && c.gcodeSource !== 'ausschnitt') return [];
    return list;
  }
  // Der Rumpf ist ein fester Platz in jedem Flugmodell-Projekt (der Reiter „Rumpf" hat immer genau einen).
  function hasFus() { return true; }
  function hasDxf() { const d = st().dxf; return !!(d && d.layers && Object.keys(d.layers).length); }
  function hasModel3d() {
    try { if (window.Model3D && Model3D.state && Model3D.state.verts) return true; } catch (e) {}
    return !!st().modelGcode;
  }
  function hasMesh() { try { return !!(window.MeshEdit && MeshEdit.hasData && MeshEdit.hasData()); } catch (e) { return false; } }
  function hasCad() { const c = st().cad; return !!(c && Array.isArray(c.order) && c.order.length); }
  const PRESENT = { fus: hasFus, mesh: hasMesh, cad: hasCad };

  // Rolle einer Tragfläche aus vorhandenen Angaben schätzen (nur beim ersten Einsortieren):
  // 1. Reiter „Flugzeug gesamt" (cfg.flz.parts[i].role), 2. Name.
  function guessRole(w, i) {
    const parts = st().cfg && st().cfg.flz && Array.isArray(st().cfg.flz.parts) ? st().cfg.flz.parts : null;
    const p = parts && parts[i];
    if (p && p.role === 'htail') return 'htp';
    if (p && p.role === 'vtail') return 'vtp';
    const n = String((w && w.name) || '').toLowerCase();
    if (/h(ö|oe|o)hen|\bhlw\b|\bhtp\b|leitwerk h|stabili[sz]er|elevator|tailplane/.test(n)) return 'htp';
    if (/seiten|\bslw\b|\bvtp\b|\bfin\b|rudder|seitenruder/.test(n)) return 'vtp';
    return 'wing';
  }
  const roleGroup = role => groupId(role === 'htp' || role === 'vtp' ? 'tail' : 'wing');


  // ---------- Sätze: mehrere DXF-Formen / 3D-Modelle je Projekt ----------------------------
  // Wie wings.js: der AKTIVE Satz lebt im gewohnten Zustand (state.dxf bzw. Model3D + state.modelGcode),
  // die übrigen ruhen als Daten in state.partSets[kind].list[i].data. Beim Umschalten wird der aktive
  // eingesammelt und der gewählte eingesetzt — alle Reiter arbeiten unverändert mit dem aktiven Satz.
  // Datei: data.parts = { dxf: { active, list: [{ uid, name, data? }] }, model3d: … }; der aktive Satz
  // steht wie bisher in data.dxf / data.model3d (ältere Programmstände sehen nur ihn).
  const DXF_CFG = ['dxfPlanMode', 'dxfMatId', 'dxfWtCount', 'dxfWtExtra'];
  const deep = v => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const SET_KINDS = {
    dxf: {
      label: 'DXF-Formen', has: hasDxf,
      capture() {
        const s = st();
        const dd = App.encodeDxf ? App.encodeDxf(s.dxf) : deep(s.dxf);
        delete dd.undo; delete dd.redo;   // Bearbeitungsverlauf nicht mitschleppen
        const cfg = {}; DXF_CFG.forEach(k => { if (s.cfg[k] !== undefined) cfg[k] = deep(s.cfg[k]); });
        return { dxf: dd, cfg };
      },
      apply(data) {
        const s = st();
        for (const k in s.dxf) delete s.dxf[k];
        Object.assign(s.dxf, deep(App.PROJECT_DEFAULTS && App.PROJECT_DEFAULTS.dxf) || {});
        if (data && data.dxf && App.applyDxfData) App.applyDxfData(deep(data.dxf), s.cfg);
        else if (App.dxfResolve) { try { App.dxfResolve(); } catch (e) {} }
        DXF_CFG.forEach(k => { if (data && data.cfg && data.cfg[k] !== undefined) s.cfg[k] = deep(data.cfg[k]); else delete s.cfg[k]; });
      }
    },
    model3d: {
      label: '3D-Modell', has: hasModel3d,
      capture() {
        let m = null; try { m = (window.Model3D && Model3D.serialize) ? Model3D.serialize() : null; } catch (e) {}
        return { model3d: m, modelGcode: deep(st().modelGcode || null) };
      },
      apply(data) {
        // Reihenfolge wie beim Laden einer Projektdatei: erst die Schnitt-Einstellungen, dann das Netz.
        st().modelGcode = data && data.modelGcode ? deep(data.modelGcode) : null;
        try {
          if (window.Model3D) {
            // Erst leeren (Auswahl, Zwischenspeicher wie nach „Neues Projekt"), dann einsetzen.
            if (Model3D.reset) Model3D.reset();
            if (data && data.model3d && Model3D.deserialize) Model3D.deserialize(data.model3d);
          }
        } catch (e) { console.error(e); }
      }
    }
  };
  function sets(kind) {
    const s = st();
    if (!s.partSets || typeof s.partSets !== 'object') s.partSets = {};
    let ps = s.partSets[kind];
    if (!ps || !Array.isArray(ps.list)) ps = s.partSets[kind] = { active: null, list: [] };
    return ps;
  }
  function setEntry(kind, uid) { return sets(kind).list.find(e => e.uid === uid) || null; }
  function setDefaultName(kind) {
    const base = T(SET_KINDS[kind].label), L = sets(kind).list;
    if (!L.length) return (st().projectName && String(st().projectName).trim()) || base;
    for (let n = L.length + 1; ; n++) { const nm = base + ' ' + n; if (!L.some(e => e.name === nm)) return nm; }
  }
  // Satzliste mit den Live-Daten abgleichen: vorhandene Daten ohne Satz bekommen einen Eintrag.
  function ensureSets() {
    Object.keys(SET_KINDS).forEach(kind => {
      const ps = sets(kind);
      ps.list = ps.list.filter(e => e && e.uid);
      if (ps.active && !ps.list.some(e => e.uid === ps.active)) ps.active = null;
      if (!ps.active) {
        if (SET_KINDS[kind].has()) {
          const e = { uid: newId(kind === 'dxf' ? 'd' : 'm'), name: setDefaultName(kind) };
          ps.list.unshift(e); ps.active = e.uid;
        } else if (ps.list.length) {
          // Kein aktiver Satz (z. B. Datei von Hand gekürzt): den ersten ruhenden einsetzen.
          const e = ps.list[0]; SET_KINDS[kind].apply(e.data); delete e.data; ps.active = e.uid;
        }
      }
    });
  }
  function afterSetChange() {
    const s = st();
    s.lastGcode = null;
    if (App.buildSidebar) App.buildSidebar();
    if (App.render) App.render();
    if (App.refreshActiveView) { try { App.refreshActiveView(); } catch (e) {} }
  }
  function selectSet(kind, uid) {
    const ps = sets(kind); if (!SET_KINDS[kind] || uid === ps.active) return false;
    const tgt = setEntry(kind, uid); if (!tgt) return false;
    const cur = setEntry(kind, ps.active);
    if (cur) cur.data = SET_KINDS[kind].capture();
    SET_KINDS[kind].apply(tgt.data); delete tgt.data; ps.active = uid;
    afterSetChange(); return true;
  }
  function addSet(kind, name) {
    ensureSets();
    const ps = sets(kind), cur = setEntry(kind, ps.active);
    if (cur) cur.data = SET_KINDS[kind].capture();
    const e = { uid: newId(kind === 'dxf' ? 'd' : 'm'), name: (name && String(name).trim()) || setDefaultName(kind) };
    ps.list.push(e);
    SET_KINDS[kind].apply(null); ps.active = e.uid;
    sync(); afterSetChange(); return e.uid;
  }
  function removeSet(kind, uid) {
    const ps = sets(kind), e = setEntry(kind, uid); if (!e) return false;
    if (ps.active === uid) {
      const other = ps.list.find(x => x.uid !== uid);
      if (other) { SET_KINDS[kind].apply(other.data); delete other.data; ps.active = other.uid; }
      else { SET_KINDS[kind].apply(null); ps.active = null; }
    }
    ps.list = ps.list.filter(x => x.uid !== uid);
    sync(); afterSetChange(); return true;
  }
  function renameSet(kind, uid, name) { const e = setEntry(kind, uid); if (!e) return false; const v = String(name || '').trim(); if (v) e.name = v; return true; }
  function serializeSets() {
    ensureSets();
    const out = {};
    Object.keys(SET_KINDS).forEach(kind => {
      const ps = sets(kind); if (!ps.list.length) return;
      out[kind] = { active: ps.active, list: ps.list.map(e => e.uid === ps.active ? { uid: e.uid, name: e.name } : { uid: e.uid, name: e.name, data: e.data || null }) };
    });
    return out;
  }
  function restoreSets(parts) {
    const s = st(); s.partSets = {};
    Object.keys(SET_KINDS).forEach(kind => {
      const p = parts && parts[kind];
      if (!p || !Array.isArray(p.list)) return;
      const list = p.list.filter(e => e && typeof e.uid === 'string').map(e => {
        const o = { uid: e.uid, name: String(e.name || T(SET_KINDS[kind].label)) };
        if (e.uid !== p.active && e.data) o.data = e.data;
        return o;
      });
      s.partSets[kind] = { active: list.some(e => e.uid === p.active) ? p.active : null, list };
    });
    ensureSets();
  }
  function resetSets() { st().partSets = {}; ensureSets(); }

  // ---------- Abgleich Baum <-> Daten -----------------------------------------------------
  // Fügt fehlende Knoten hinzu, entfernt Knoten ohne Daten, hält Verweise gültig.
  // Ändert nie die Daten selbst. Rückgabe: Baum.
  function sync() {
    const t = raw();
    const keep = new Set();
    // Tragflächen (Verweis über die feste uid aus wings.js)
    const wr = wingRecs();
    wr.forEach(({ w, i }) => {
      if (!w.uid) w.uid = newId('w');
      let n = t.nodes.find(x => x.kind === 'wing' && x.ref && x.ref.uid === w.uid);
      if (!n) {
        const role = guessRole(w, i);
        n = { id: newId(), kind: 'wing', parent: roleGroup(role), role, ref: { uid: w.uid } };
        t.nodes.push(n);
      }
      if (!n.role) n.role = 'wing';
      keep.add(n.id);
    });
    // Ausschnitte (Verweis über die id aus cfg.waList)
    cutRecs().forEach(c => {
      let n = t.nodes.find(x => x.kind === 'cutout' && x.ref && x.ref.id === c.id);
      if (!n) { n = { id: newId(), kind: 'cutout', parent: groupId(cutGroup(c)), ref: { id: c.id } }; t.nodes.push(n); }
      keep.add(n.id);
    });
    // Sätze (DXF-Formen, 3D-Modelle)
    ensureSets();
    Object.keys(SET_KINDS).forEach(kind => {
      sets(kind).list.forEach(e => {
        let n = t.nodes.find(x => x.kind === kind && x.ref && x.ref.uid === e.uid);
        if (!n) { n = { id: newId(), kind, parent: groupId(SET_GROUP[kind]), ref: { uid: e.uid } }; t.nodes.push(n); }
        keep.add(n.id);
      });
    });
    // Einzelbauteile
    Object.keys(SINGLE).forEach(kind => {
      let n = t.nodes.find(x => x.kind === kind);
      const present = PRESENT[kind]();
      if (present && !n) { n = { id: newId(), kind, parent: groupId(SINGLE[kind]) }; t.nodes.push(n); }
      if (present && n) keep.add(n.id);
    });
    // Knoten mit Datenverweis, deren Daten fehlen, entfernen. Gruppen und freie Einträge bleiben.
    t.nodes = t.nodes.filter(n => n.kind === 'group' || n.kind === 'item' || keep.has(n.id));
    if (t.ctxActive && !t.nodes.some(n => n.id === t.ctxActive && n.ctx)) delete t.ctxActive;
    // Doppelte Verweise (z. B. aus einer von Hand bearbeiteten Datei) bereinigen.
    const seen = new Set();
    t.nodes = t.nodes.filter(n => {
      const key = n.kind === 'wing' ? 'w:' + n.ref.uid : n.kind === 'cutout' ? 'c:' + n.ref.id : SET_KINDS[n.kind] ? n.kind + ':' + (n.ref && n.ref.uid) : SINGLE[n.kind] ? 's:' + n.kind : 'id:' + n.id;
      if (seen.has(key)) return false; seen.add(key); return true;
    });
    // Elternverweise prüfen: unbekannter Elternknoten -> Standardgruppe; Zyklen auflösen.
    const ids = new Set(t.nodes.map(n => n.id));
    t.nodes.forEach(n => {
      if (n.kind === 'group' && GROUPS.some(gr => gr.g === n.g)) { n.parent = null; return; }
      if (n.parent && !ids.has(n.parent)) n.parent = defaultParent(n);
      let p = n.parent, guard = 0;
      while (p && guard++ < 100) { if (p === n.id) { n.parent = defaultParent(n); break; } const q = t.nodes.find(x => x.id === p); p = q ? q.parent : null; }
    });
    return t;
  }
  function defaultParent(n) {
    if (n.kind === 'wing') return roleGroup(n.role);
    if (n.kind === 'cutout') return groupId(cutGroup(cutOf(n)));
    if (SET_GROUP[n.kind]) return groupId(SET_GROUP[n.kind]);
    if (SINGLE[n.kind]) return groupId(SINGLE[n.kind]);
    return groupId('misc');
  }
  function tree() { return sync(); }

  // ---------- Anzeige-Angaben je Knoten ---------------------------------------------------
  function wingIndexOf(n) { return wingRecs().findIndex(({ w }) => n.ref && w.uid === n.ref.uid); }
  function cutOf(n) { return cutRecs().find(c => n.ref && c.id === n.ref.id) || null; }
  function nodeName(n) {
    if (!n) return '';
    if (n.kind === 'wing') { const i = wingIndexOf(n); return i >= 0 ? (App.wingName ? App.wingName(i) : (wingRecs()[i].w.name || '')) : T('Tragfläche'); }
    if (n.kind === 'cutout') { const c = cutOf(n); return (c && c.name) || T('Ausschnitt'); }
    if (SET_KINDS[n.kind]) { const e = n.ref && setEntry(n.kind, n.ref.uid); return (e && e.name) || T(SET_KINDS[n.kind].label); }
    if (n.kind === 'group') return T(n.name || '');
    return n.name ? n.name : T(KIND_LABEL[n.kind] || n.kind);
  }
  function kindLabel(n) {
    if (n.kind === 'wing') { const r = ROLES.find(x => x[0] === n.role); return T(r ? r[1] : 'Tragfläche'); }
    if (n.kind === 'cutout' && window.Ausschnitt && Ausschnitt.kindOfCut) {
      const L = st().cfg.waList, c = cutOf(n), i = Array.isArray(L) ? L.indexOf(c) : -1;
      if (i >= 0 && Ausschnitt.kindOfCut(i) === 'fa') { const sc = Ausschnitt.cutSrc ? Ausschnitt.cutSrc(i) : ''; return T(sc === 'nac' ? 'Tragfläche an der Gondel (mit Haltern)' : sc === 'dxf' ? 'Kabinenhaube am Rumpf (mit Haltern)' : 'Ausschnitt am Rumpf (mit Haltern)'); }
    }
    return T(KIND_LABEL[n.kind] || n.kind);
  }


  // ---------- Schnitt-Umgebung je Bauteil -----------------------------------------------------
  // Teile aus verschiedenen alten Projekten wurden mit verschiedenen Projekt-Einstellungen geschnitten
  // (Blocklage, Schnittreihenfolge, Werkstoff, Seite …). Ein Knoten kann diese Werte als `ctx` tragen.
  // „bearbeiten" (activate) legt die Werte des bisherigen Bauteils zurück und setzt die des gewählten ein;
  // Bauteile ohne eigene Werte arbeiten mit den Projekt-Werten (tree.baseCtx). Ohne `ctx` bleibt alles
  // wie bisher: ein gemeinsamer Satz Projekt-Einstellungen.
  const CTX_KEYS = ['blockX', 'blockY', 'cutOrder', 'outFeedMode', 'cutDir', 'profileDir', 'kerfMode', 'matFree', 'side', 'modelMatId', 'scMatId'];
  const MAT = '@mat';
  function ctxRead() {
    const s = st(), o = {};
    CTX_KEYS.forEach(k => { if (s.cfg[k] !== undefined) o[k] = deep(s.cfg[k]); });
    if (s.material && s.material.id != null) o[MAT] = s.material.id;
    return o;
  }
  function ctxWrite(o) {
    if (!o) return;
    const s = st();
    CTX_KEYS.forEach(k => { if (o[k] !== undefined) s.cfg[k] = deep(o[k]); });
    if (o[MAT] != null && s.material) {
      const mats = Array.isArray(s.material.mats) ? s.material.mats : [];
      if (!mats.length || mats.indexOf(o[MAT]) >= 0) s.material.id = o[MAT];
    }
  }
  function ctxSwitch(toNode) {
    const t = raw();
    const cur = t.ctxActive ? get(t.ctxActive) : null;
    const target = toNode && toNode.ctx ? toNode : null;
    if ((cur ? cur.id : null) === (target ? target.id : null)) return;
    const now = ctxRead();
    if (cur && cur.ctx) cur.ctx = now; else t.baseCtx = now;
    if (target) ctxWrite(target.ctx); else if (t.baseCtx) ctxWrite(t.baseCtx);
    t.ctxActive = target ? target.id : null;
  }
  // Passende G-Code-Quelle zum Bauteil.
  function sourceFor(n) {
    const s = st();
    if (n.kind === 'wing') return s.cfg.gcodeSource === 'neg' ? 'neg' : 'core';
    return { dxf: 'dxf', model3d: 'model', cutout: 'ausschnitt' }[n.kind] || null;
  }

  // Ist der Knoten der gerade bearbeitete Datensatz (aktive Tragfläche / aktiver Ausschnitt / aktiver Satz)?
  function isActive(n) {
    if (!n) return false;
    if (n.kind === 'wing') return wingIndexOf(n) === st().activeWing;
    if (n.kind === 'cutout') { const L = st().cfg.waList, c = cutOf(n); return !!(c && Array.isArray(L) && L.indexOf(c) === (+st().cfg.waActive || 0)); }
    if (SET_KINDS[n.kind]) return !!(n.ref && sets(n.kind).active === n.ref.uid);
    return null;   // Einzelbauteile: immer „aktiv“, kein Umschalten
  }
  // Bauteil zum aktiven machen: Daten einsetzen, Schnitt-Umgebung tauschen, G-Code-Quelle wählen.
  function activate(id) {
    const n = get(id); if (!n || n.kind === 'group' || n.kind === 'item') return false;
    ctxSwitch(n);
    const src = sourceFor(n); if (src) st().cfg.gcodeSource = src;
    st().lastGcode = null;
    if (n.kind === 'wing') { const i = wingIndexOf(n); if (i >= 0 && App.selectWing) { if (i !== st().activeWing) App.selectWing(i); else afterSetChange(); return true; } return false; }
    if (n.kind === 'cutout') {
      const L = st().cfg.waList, c = cutOf(n), i = Array.isArray(L) ? L.indexOf(c) : -1;
      if (i >= 0 && window.Ausschnitt && Ausschnitt.select) { if (i !== (+st().cfg.waActive || 0)) Ausschnitt.select(i); else afterSetChange(); return true; } return false;
    }
    if (SET_KINDS[n.kind]) { if (!selectSet(n.kind, n.ref && n.ref.uid)) afterSetChange(); return true; }
    afterSetChange(); return true;
  }

  // ---------- Bearbeiten ------------------------------------------------------------------
  function setRole(id, role) {
    const n = get(id); if (!n || n.kind !== 'wing' || !ROLES.some(r => r[0] === role)) return false;
    const wasDefault = n.parent === roleGroup(n.role);
    n.role = role;
    if (wasDefault) n.parent = roleGroup(role);   // nur umhängen, wenn er noch in seiner Standardgruppe lag
    return true;
  }
  function setStatus(id, s) { const n = get(id); if (!n || !STATUS.some(x => x[0] === s)) return false; if (s) n.status = s; else delete n.status; return true; }
  function setPurpose(id, txt) { const n = get(id); if (!n) return false; const v = String(txt == null ? '' : txt).trim(); if (v) n.purpose = v; else delete n.purpose; return true; }
  // Umbenennen: Tragflächen und Ausschnitte im eigenen Datensatz (eine Quelle für den Namen).
  function rename(id, name) {
    const n = get(id); if (!n) return false;
    const v = String(name == null ? '' : name).trim();
    if (n.kind === 'wing') { const i = wingIndexOf(n); if (i >= 0 && App.renameWing) App.renameWing(i, v); return i >= 0; }
    if (n.kind === 'cutout') { const c = cutOf(n); if (c) c.name = v || c.name; return !!c; }
    if (SET_KINDS[n.kind]) return renameSet(n.kind, n.ref && n.ref.uid, v);
    if (n.kind === 'group' && GROUPS.some(gr => gr.g === n.g)) return false;   // feste Gruppen heißen fest
    if (v) n.name = v; else delete n.name;
    return true;
  }
  function move(id, parentId) {
    const n = get(id); if (!n || (n.kind === 'group' && GROUPS.some(gr => gr.g === n.g))) return false;
    if (parentId && !get(parentId)) return false;
    let p = parentId, guard = 0;
    while (p && guard++ < 100) { if (p === id) return false; const q = get(p); p = q ? q.parent : null; }
    n.parent = parentId || null; return true;
  }
  // Freier Eintrag oder eigene Untergruppe (z. B. unter „Vorrichtungen").
  function add(opt) {
    opt = opt || {};
    const kind = opt.kind === 'group' ? 'group' : 'item';
    const n = { id: newId(), kind, parent: opt.parent && get(opt.parent) ? opt.parent : groupId('misc'), name: String(opt.name || T(kind === 'group' ? 'Neue Gruppe' : 'Neuer Eintrag')) };
    if (opt.purpose) n.purpose = String(opt.purpose);
    raw().nodes.push(n); return n.id;
  }
  // Nur freie Einträge und eigene Gruppen; Bauteile mit Daten werden in ihrem Reiter gelöscht.
  function remove(id) {
    const t = raw(), n = get(id);
    if (!n || (n.kind !== 'item' && !(n.kind === 'group' && !n.g))) return false;
    t.nodes.forEach(x => { if (x.parent === id) x.parent = n.parent || defaultParent(x); });
    t.nodes = t.nodes.filter(x => x.id !== id); return true;
  }

  // ---------- Datei -----------------------------------------------------------------------
  function serialize() {
    const t = sync();
    const out = {
      v: TREE_V,
      nodes: t.nodes.map(n => {
        const o = { id: n.id, kind: n.kind };
        if (n.parent) o.parent = n.parent;
        if (n.g) o.g = n.g;
        if (n.ref) o.ref = Object.assign({}, n.ref);
        if (n.role) o.role = n.role;
        if (n.name && n.kind !== 'wing' && n.kind !== 'cutout') o.name = n.name;
        if (n.purpose) o.purpose = n.purpose;
        if (n.status) o.status = n.status;
        if (n.ctx) o.ctx = deep(n.ctx);
        return o;
      })
    };
    if (nacCount()) out.nacCount = nacCount();
    if (t.baseCtx) out.baseCtx = deep(t.baseCtx);
    if (t.ctxActive && t.nodes.some(n => n.id === t.ctxActive && n.ctx)) out.ctxActive = t.ctxActive;
    return out;
  }
  // Aus projectData() (filesys.js): Format v6 + Baum.
  function decorate(data) {
    if (!data || typeof data !== 'object') return data;
    data.v = FILE_V;
    data.parts = serializeSets();
    data.tree = serialize();
    return data;
  }
  function restore(obj) {
    const s = st();
    if (!obj || obj.v !== TREE_V || !Array.isArray(obj.nodes)) { s.tree = freshTree(); return false; }
    const ok = n => n && typeof n.id === 'string' && typeof n.kind === 'string';
    s.tree = { v: TREE_V, nodes: obj.nodes.filter(ok).map(n => {
      const o = { id: n.id, kind: n.kind, parent: n.parent || null };
      ['g', 'role', 'name', 'purpose', 'status'].forEach(k => { if (n[k] != null && n[k] !== '') o[k] = String(n[k]); });
      if (n.ref && typeof n.ref === 'object') o.ref = Object.assign({}, n.ref);
      if (n.ctx && typeof n.ctx === 'object') o.ctx = deep(n.ctx);
      return o;
    }) };
    if (obj.baseCtx && typeof obj.baseCtx === 'object') s.tree.baseCtx = deep(obj.baseCtx);
    if (typeof obj.ctxActive === 'string') s.tree.ctxActive = obj.ctxActive;
    if (+obj.nacCount > 0) s.tree.nacCount = Math.min(16, Math.round(+obj.nacCount));
    // Verweise auf Tragflächen ohne passende uid (z. B. Datei von Hand gekürzt) gehen in sync verloren;
    // die Tragflächen selbst bekommen dann neue Knoten.
    return true;
  }
  // v5-Projekt (ohne Baum): Baum aus dem Inhalt aufbauen.
  function migrate() { st().tree = freshTree(); return sync(); }
  // Nach loadProject(d) (filesys.js).
  function afterLoad(d) {
    restoreSets(d && d.parts);
    if (d && d.tree) restore(d.tree); else migrate();
    sync();
  }
  // Neues Projekt (filesys.js newProject).
  function reset() { resetSets(); st().tree = freshTree(); sync(); }

  // ---------- Zugehörigkeit der Einstellungen --------------------------------------------
  // Typ -> Prüfung je state.cfg-Schlüssel. Reihenfolge = Vorrang.
  const OWNERS = [];
  function registerType(type, label, owns) { OWNERS.push({ type, label, owns }); }
  registerType('maschine', 'Maschine/Werkstatt', k => Array.isArray(App.MACHINE_KEYS) && App.MACHINE_KEYS.indexOf(k) >= 0);
  registerType('wing', 'Tragfläche', k => !!(App.isWingCfgKey && App.isWingCfgKey(k)));
  registerType('fus', 'Rumpf', k => /^(rpro|rumpf)/.test(k) || ['rprob', 'rpss', 'rprof', 'stlBody', 'cockpit'].indexOf(k) >= 0);
  registerType('cutout', 'Ausschnitt', k => /^(wa|kh|rc)[A-Z]/.test(k));
  registerType('dxf', 'DXF-Formen', k => /^dxf[A-Z]/.test(k));
  registerType('model3d', '3D-Modell', k => /^(m3d|model)[A-Z]/.test(k) || k === 'meshed');
  function cfgOwner(k) { for (const o of OWNERS) { try { if (o.owns(k)) return o.type; } catch (e) {} } return 'projekt'; }
  // Übersicht: Schlüssel je Typ (für Entwicklung und Prüfung, z. B. in der Konsole).
  function cfgReport() {
    const out = {}; Object.keys(st().cfg || {}).forEach(k => { const o = cfgOwner(k); (out[o] = out[o] || []).push(k); });
    Object.keys(out).forEach(k => out[k].sort()); return out;
  }

  // ---------- Anzeige im Reiter „Projektübersicht" (nur Vorschau, Bedienung folgt in Etappe 1) ----
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function overviewSection(host, section, rerender) {
    const t = sync();
    const count = t.nodes.filter(n => n.kind !== 'group').length;
    const info = count + ' ' + T(count === 1 ? 'Bauteil' : 'Bauteile');
    section(host, 'projtree', T('Projektstruktur'), info, body => {
      const wrap = document.createElement('div'); wrap.className = 'pj-tree';
      const hint = document.createElement('div'); hint.className = 'hint';
      hint.textContent = T('Vorschau des Projektbaums: was im Projekt steckt und wohin es gehört. Name, Rolle, Status und Zweck lassen sich hier schon festlegen und werden mit dem Projekt gespeichert. „bearbeiten“ macht ein Bauteil zum aktiven, alle Reiter arbeiten dann damit. Die Bedienung über den Baum folgt.');
      wrap.appendChild(hint);
      {
        // Modell-Eigenschaft: Anzahl Triebwerksgondeln (0 = keine)
        const row = document.createElement('div'); row.className = 'ov-bar'; row.style.gap = '8px';
        const lab = document.createElement('span'); lab.textContent = T('Triebwerks-/Motorgondeln');
        const inp = document.createElement('input'); inp.type = 'number'; inp.min = '0'; inp.max = '16'; inp.step = '1'; inp.value = String(nacCount()); inp.style.width = '70px';
        inp.title = T('Anzahl der Gondeln am Modell (z. B. 2 bei der Me 262). 0 = keine Gondeln; die Gruppe „Triebwerksgondeln" wird dann nicht beachtet.');
        inp.onchange = () => { inp.value = String(setNacCount(inp.value)); rerender(); };
        row.appendChild(lab); row.appendChild(inp);
        if (!nacCount() && children(groupId('nac')).length) { const w = document.createElement('span'); w.style.color = 'var(--warn,#e0a040)'; w.textContent = T('Achtung: Es liegen Teile unter „Triebwerksgondeln", die Anzahl ist aber 0.'); row.appendChild(w); }
        wrap.appendChild(row);
      }
      const table = document.createElement('table'); table.className = 'set-table'; table.style.width = '100%';
      const tb = document.createElement('tbody'); table.appendChild(tb);
      const head = document.createElement('tr');
      head.innerHTML = '<th style="text-align:left">' + esc(T('Bauteil')) + '</th><th></th><th style="text-align:left">' + esc(T('Art / Rolle'))
        + '</th><th style="text-align:left">' + esc(T('Status')) + '</th><th style="text-align:left;width:40%">' + esc(T('Zweck')) + '</th>';
      tb.appendChild(head);
      const addRows = (parentId, depth) => {
        children(parentId).forEach(n => {
          const isGroup = n.kind === 'group';
          const kids = children(n.id);
          if (isGroup && !kids.length && n.g) return;   // leere feste Gruppen nicht anzeigen
          if (isGroup && n.g === 'nac' && !nacCount() && !kids.length) return;
          const tr = document.createElement('tr');
          const td0 = document.createElement('td');
          td0.style.paddingLeft = (6 + depth * 18) + 'px';
          if (isGroup) td0.innerHTML = '<b>' + esc(nodeName(n)) + '</b> <span style="color:var(--muted)">(' + kids.length + ')</span>';
          else {
            const inp = document.createElement('input'); inp.type = 'text'; inp.value = nodeName(n);
            inp.style.width = '100%'; inp.style.boxSizing = 'border-box'; inp.style.textAlign = 'left';
            inp.title = T('Name des Bauteils');
            if (n.kind === 'fus' || n.kind === 'mesh' || n.kind === 'cad') inp.disabled = true;
            inp.onchange = () => { rename(n.id, inp.value); rerender(); };
            inp.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); } };
            td0.appendChild(inp);
          }
          tr.appendChild(td0);
          const tdA = document.createElement('td');
          const act = isGroup ? null : isActive(n);
          if (act === true) tdA.innerHTML = '<span class="ov-badge">' + esc(T('aktiv')) + '</span>';
          else if (act === false) {
            const b = document.createElement('button'); b.textContent = T('bearbeiten');
            b.title = T('Dieses Bauteil zum aktiven machen: alle Reiter arbeiten dann damit.');
            b.onclick = () => { activate(n.id); rerender(); };
            tdA.appendChild(b);
          }
          tr.appendChild(tdA);
          const td1 = document.createElement('td');
          if (n.kind === 'wing') {
            const sel = document.createElement('select');
            ROLES.forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = T(l); sel.appendChild(o); });
            sel.value = n.role || 'wing';
            sel.onchange = () => { setRole(n.id, sel.value); rerender(); };
            td1.appendChild(sel);
          } else if (!isGroup) td1.textContent = kindLabel(n);
          tr.appendChild(td1);
          const td2 = document.createElement('td');
          if (!isGroup) {
            const sel = document.createElement('select');
            STATUS.forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = T(l); sel.appendChild(o); });
            sel.value = n.status || '';
            sel.onchange = () => { setStatus(n.id, sel.value); };
            td2.appendChild(sel);
          }
          tr.appendChild(td2);
          const td3 = document.createElement('td');
          if (!isGroup) {
            const inp = document.createElement('input'); inp.type = 'text'; inp.value = n.purpose || '';
            inp.placeholder = T('wofür ist das?'); inp.style.width = '100%'; inp.style.boxSizing = 'border-box';
            inp.onchange = () => setPurpose(n.id, inp.value);
            inp.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); } };
            td3.appendChild(inp);
          }
          tr.appendChild(td3);
          tb.appendChild(tr);
          if (kids.length) addRows(n.id, depth + 1);
        });
      };
      addRows(null, 0);
      wrap.appendChild(table);
      const bar = document.createElement('div'); bar.className = 'ov-bar';
      if (window.Ausschnitt && Ausschnitt.addFA && window.AusFA) {
        const b = document.createElement('button'); b.textContent = T('+ Tragflächenausschnitt am Rumpf');
        b.title = T('Neuer Ausschnitt unter „Ausschnitte“: Wurzelprofil der Tragfläche in der Seitenansicht des Rumpfs setzen; AIFC erkennt die betroffenen Segmente und legt die Querschnitt-Halter für das erste und letzte Segment an.');
        b.onclick = () => Ausschnitt.addFA();
        bar.appendChild(b);
        const c = document.createElement('button'); c.textContent = T('+ Kabinenhaube am Rumpf (DXF)');
        c.title = T('Neuer Ausschnitt unter „Kabinenhaube“: Kontur der Haube aus einer DXF-Datei bzw. einem DXF-Satz in der Seitenansicht des Rumpfs setzen; Segmente, Halter und G-Code wie beim Tragflächenausschnitt.');
        c.onclick = () => Ausschnitt.addFA('dxf');
        bar.appendChild(c);
        const g = document.createElement('button'); g.textContent = T('+ Tragfläche an der Gondel');
        g.title = T('Neuer Ausschnitt unter „Triebwerksgondeln“: Gondel aus einem DXF-Satz, Lage an der Tragfläche in Draufsicht und Seitenansicht festlegen; Tragflächenausschnitt in der Gondel (4-Achs, Verlauf der Fläche an beiden Gondelseiten) mit Haltern.');
        g.onclick = () => Ausschnitt.addFA('nac');
        bar.appendChild(g);
      }
      if (App.ProjektImport) {
        const b = document.createElement('button'); b.textContent = T('Alte Projekte übernehmen…');
        b.title = T('Teile aus einer oder mehreren älteren Projektdateien in dieses Projekt oder ein neues übernehmen und einsortieren.');
        b.onclick = () => App.ProjektImport.pickFiles();
        bar.appendChild(b);
        if (App.gmfcParseStream) {
          const g2 = document.createElement('button'); g2.textContent = T('GMFC-Dateien übernehmen…');
          g2.title = T('GMFC-Projektdateien (.cnc) mit Vorschau ansehen und als Tragfläche/Leitwerk oder DXF-Satz in die Projektstruktur einsortieren.');
          g2.onclick = () => App.ProjektImport.pickFiles({ gmfc: true });
          bar.appendChild(g2);
        }
      }
      if (bar.children.length) wrap.appendChild(bar);
      body.appendChild(wrap);
    });
  }


  // ---------- Seitenleiste: Satz-Auswahl in den Reitern „DXF-Formen" und „3D-Modell" ----------
  function setSidebar(side) {
    const grp = App.grp, hint = App.hint;
    if (!grp) return;
    ensureSets();
    [['dxf', 'DXF-Satz', 'dxf'], ['model3d', '3D-Modell', 'model']].forEach(([kind, title, tab]) => {
      const ps = sets(kind);
      const g = grp(title, true, tab, { key: 'setSel_' + kind, alwaysOpen: true });
      const row = document.createElement('div'); row.className = 'row full';
      if (ps.list.length) {
        const sel = document.createElement('select'); sel.style.cssText = 'width:100%;font-weight:600';
        ps.list.forEach(e => { const o = document.createElement('option'); o.value = e.uid; o.textContent = e.name; sel.appendChild(o); });
        sel.value = ps.active || '';
        sel.onchange = () => selectSet(kind, sel.value);
        row.appendChild(sel);
      }
      g.body.appendChild(row);
      const bar = document.createElement('div'); bar.className = 'row full'; bar.style.gap = '6px';
      const bNew = document.createElement('button'); bNew.textContent = T('+ Neuer Satz');
      bNew.title = T('Leeren Satz anlegen. Der bisherige bleibt im Projekt erhalten und lässt sich hier wieder wählen.');
      bNew.onclick = () => addSet(kind);
      bar.appendChild(bNew);
      if (ps.active) {
        const bRen = document.createElement('button'); bRen.textContent = T('Umbenennen');
        bRen.onclick = () => { const e = setEntry(kind, ps.active); const v = window.prompt ? window.prompt(T('Name'), e ? e.name : '') : null; if (v != null) { renameSet(kind, ps.active, v); App.buildSidebar(); } };
        bar.appendChild(bRen);
        if (ps.list.length > 1) {
          const bDel = document.createElement('button'); bDel.textContent = T('Löschen');
          bDel.onclick = () => { const e = setEntry(kind, ps.active); if (!window.confirm || window.confirm(T('Satz löschen?') + '\n„' + (e ? e.name : '') + '“')) removeSet(kind, ps.active); };
          bar.appendChild(bDel);
        }
      }
      g.body.appendChild(bar);
      if (hint && ps.list.length < 2) hint(g.body, 'Mehrere Sätze je Projekt möglich (z. B. Rumpfsegmente, Gondeln, Vorrichtungen). Alle Werkzeuge dieses Reiters arbeiten mit dem gewählten Satz.');
      side.appendChild(g.g);
    });
  }

  const Projekt = {
    FILE_V, TREE_V, GROUPS, ROLES, STATUS,
    tree, sync, get, children, nodeName, kindLabel,
    setRole, setStatus, setPurpose, rename, move, add, remove,
    serialize, decorate, restore, migrate, afterLoad, reset,
    registerType, cfgOwner, cfgReport, newId,
    isActive, activate, CTX_KEYS, nacCount, setNacCount, sets, selectSet, addSet, removeSet, renameSet, serializeSets, restoreSets, SET_KINDS, DXF_CFG
  };
  Object.assign(App, { Projekt, projektOverviewSection: overviewSection, partSetSidebar: setSidebar });
})();
