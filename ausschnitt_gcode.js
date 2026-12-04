/* ausschnitt_gcode.js — G-Code-TEXT für den Reiter „Tragflächenausschnitt".
 * Gehört zur abwählbaren Funktion „gcodegen" (features.json): Die Bahn (Anfahrt,
 * Umlauf mit Abbrand, Abfahrt) rechnet ausschnitt.js selbst und liefert sie als
 * Daten (Ausschnitt.machineMoves → {X, Y, F, k, cut}). Hier werden daraus die
 * G1-Zeilen samt Kopf gemacht. Beide Portale fahren dieselbe Bahn (XY = UV).
 * Fehlt diese Datei, zeigt der G-Code-Reiter nur die Bahnvorschau. */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const T = s => (window.I18N ? window.I18N.t(s) : s);
  const AP = { top: 'von oben', bottom: 'von unten', front: 'von vorne (Nasenseite)', rear: 'von hinten (Endleistenseite)' };
  const AP_RECT = { top: 'von oben', bottom: 'von unten', front: 'von links', rear: 'von rechts' };
  function note(m, canopy, rect) {
    if (canopy && m.k === 'cut') return T('Haubenlinie (Schnittvorschub)');
    switch (m.k) {
      case 'start': return T('Start am Nullpunkt (0,0)');
      case 'air': return T('in Luft (außerhalb des Blocks)');
      case 'enter': return T('Anfahrt zum Startpunkt (Schnittvorschub)');
      case 'cut': return T(rect ? 'Rechteckkontur' : 'Profilkontur');
      case 'exit': return T('Abfahrt auf demselben Weg');
      default: return '';
    }
  }
  function ausschnittGcode() {
    if (!window.Ausschnitt || !Ausschnitt.machineMoves) return null;
    const mm = Ausschnitt.machineMoves(); if (!mm) return null;
    const c = App.state.cfg, P = c.precision != null ? c.precision : 3, f = v => (+v).toFixed(P);
    const ax = [c.axX || 'X', c.axY || 'Y', c.axU || 'Z', c.axV || 'A'], m = mm.meta, out = [];
    const em = s => out.push(window.I18N && window.I18N.tc ? window.I18N.tc(s) : s);
    const canopy = m.kind === 'canopy', rect = m.kind === 'rect' && m.rect;
    if (m.parts) {
      em('; AI Foam Cut · ' + T('Ausschnitte im selben Block') + ' · ' + m.parts.length + ' ' + T('nacheinander'));
      m.parts.forEach((q, i) => em('; ' + (i + 1) + '. ' + String(q.name).slice(0, 40) + ' · ' + String(q.label).slice(0, 60) + ' · ' + T('Schnittlänge ') + (q.cutLen / 1000).toFixed(2) + ' m'));
    } else if (canopy) {
      const q = m.kh;
      em('; AI Foam Cut · ' + T('Kabinenhaubenausschnitt'));
      if (q.free) em('; ' + T('Freier Linienzug') + ' · ' + q.n + ' ' + T('Punkte') + ' · ' + T('Länge') + ' ' + Math.abs(q.x1 - q.x0).toFixed(1) + ' mm · ' + T('Tiefe') + ' ' + q.depth.toFixed(1) + ' mm');
      else em('; ' + T('Untere Linie') + ' ' + q.len.toFixed(1) + ' mm / ' + q.slope.toFixed(1) + '° · ' + T('vorne') + ' ' + q.angF.toFixed(1) + '° · ' + T('hinten') + ' ' + q.angR.toFixed(1) + '° · '
        + T('Radien') + ' ' + q.radF.toFixed(1) + ' / ' + q.radR.toFixed(1) + ' mm');
    } else if (rect) {
      const q = m.rect;
      em('; AI Foam Cut · ' + T('Rechteckausschnitt') + ' · ' + q.w.toFixed(1) + ' x ' + q.h.toFixed(1) + ' mm' + (q.r > 0 ? ' · ' + T('Eckenradius') + ' ' + q.r.toFixed(1) + ' mm' : ''));
      em('; ' + T('Drehwinkel') + ' ' + m.angle.toFixed(1) + '° · '
        + T(m.keep === 'block' ? 'Ausschnitt (Block bleibt)' : 'Rechteckstück bleibt') + (m.clear > 0 ? ' · ' + T('Spiel ') + m.clear.toFixed(2) + ' mm' : ''));
    } else {
    em('; AI Foam Cut · ' + T(m.nac ? 'Tragfläche an der Gondel (4-Achs)' : m.fa ? (m.fa.shape ? 'Kabinenhaube am Rumpf' : 'Ausschnitt am Rumpf') : 'Tragflächenausschnitt') + ' · ' + String(m.name).slice(0, 60));
    if (m.nac) {
      em('; ' + T('Gondelachse bei ') + m.nac.sc.toFixed(1) + ' mm ' + T('Spannweite') + ' · ' + T('Schnittebenen ') + m.nac.sIn.toFixed(1) + ' / ' + m.nac.sOut.toFixed(1) + ' mm · ' + T('Block zwischen den Portalen ') + m.nac.z0.toFixed(1) + '–' + m.nac.z1.toFixed(1) + ' mm');
      em('; ' + T('Eintritt ') + Math.round(m.nac.fA * 100) + ' % · ' + T('Austritt ') + Math.round(m.nac.fB * 100) + ' % ' + T('der Sehne ab Nase (Ein- und Austritt auf der Oberseite, Profilbahn ringsum)') + ' · ' + T(m.nac.swap ? 'Wurzelseite am rechten Portal' : 'Wurzelseite am linken Portal'));
    }
    if (m.fa) {
      em('; ' + T('Segmente ') + m.fa.segs.join(', ') + ' · ' + T(m.fa.nac ? (m.fa.inv ? 'Gondel kopfüber (über der Fläche), Halter auf ihrer Oberseite' : 'Gondel aufrecht (unter der Fläche), Halter unten') : m.fa.inv ? 'Rumpf kopfüber (Tiefdecker), Halter auf der Rumpfoberseite' : 'Rumpf aufrecht (Hochdecker), Halter unten'));
      em('; ' + m.fa.n + ' ' + T('Querschnitt-Halter') + ' · ' + T('Höhe ') + m.fa.hb.toFixed(1) + ' mm · ' + T('Sockel ') + m.fa.sock.toFixed(1) + ' mm · ' + T('Opferplatte bei Y ') + m.fa.base.toFixed(1) + ' · ' + T('Sicherheitshöhe Y ') + m.fa.safeTop.toFixed(1));
    }
    em('; ' + T(m.fa && m.fa.shape ? 'Länge ' : 'Profiltiefe ') + m.chord.toFixed(1) + ' mm · ' + T('Einstellwinkel ') + m.angle.toFixed(1) + '° · '
      + T(m.keep === 'block' ? 'Ausschnitt (Block bleibt)' : 'Profilstück bleibt') + (m.clear > 0 ? ' · ' + T('Spiel ') + m.clear.toFixed(2) + ' mm' : '')
      + (m.fa && m.fa.plank > 0 ? ' · ' + T('Beplankung ') + m.fa.plank.toFixed(2) + ' mm' : ''));
    }
    em('; ' + T('Block ') + m.block.w.toFixed(1) + ' x ' + m.block.h.toFixed(1) + ' x ' + m.block.d.toFixed(1) + ' mm · ' + T('Lage X/Y ') + (+m.block.x).toFixed(1) + ' / ' + (+m.block.y).toFixed(1) + ' mm');
    if (m.parts) { /* je Ausschnitt in den Abschnittskommentaren */ } else if (canopy) em('; ' + T(m.fwd ? 'Schnitt von vorne nach hinten' : 'Schnitt von hinten nach vorne') + ' · ' + T({ canopy: 'Haube maßhaltig', fus: 'Rumpf maßhaltig', mid: 'Draht auf der Linie' }[m.keep]));
    else em('; ' + T('Anfahrt ') + T((rect ? AP_RECT : AP)[m.approach] || m.approach) + ' · ' + T(m.dirCW ? 'im Uhrzeigersinn' : 'gegen den Uhrzeigersinn') + ' · '
      + T(m.startPicked ? 'Startpunkt gewählt' : 'Startpunkt automatisch'));
    em('; ' + T('Abbrand ') + m.kerf.toFixed(2) + ' mm · ' + T('Schnittlänge ') + (m.cutLen / 1000).toFixed(2) + ' m');
    em('; ' + T(m.nac ? 'Nullpunkt: links unten vor dem Block (Blocklage X/Y), Portale getrennt (4-Achs)' : 'Nullpunkt: links unten vor dem Block (Blocklage X/Y), beide Portale fahren dieselbe Bahn'));
    em('; ' + T('erzeugt: ') + new Date().toISOString());
    em('G21 ; mm');
    em('G90 ; absolut');
    if (c.header) String(c.header).split('\n').forEach(l => em(l));
    if (App.matNote) em(App.matNote(App.matIdFor('ausschnitt')));
    if (m.heat != null) {
      em('; ' + T('Drahtheizung: ') + m.heat + ' %');
      em('M3 S' + (m.wireS != null ? m.wireS : Math.round(m.heat)) + ' ; ' + T('Drahtheizung EIN'));
    }
    let lastK = '';
    mm.moves.forEach((mv, i) => {
      const x = f(mv.X), y = f(mv.Y), u = f(mv.U != null ? mv.U : mv.X), v = f(mv.V != null ? mv.V : mv.Y);
      if (mv.title) { em('; --- ' + T('Ausschnitt') + ' ' + mv.title + ' ---'); lastK = ''; }
      const cm = mv.k !== lastK ? note(mv, mv.kind ? mv.kind === 'canopy' : canopy, mv.kind ? mv.kind === 'rect' : rect) : '';
      lastK = mv.k;
      em((i === 0 ? 'G0 ' : 'G1 ') + ax[0] + x + ' ' + ax[1] + y + ' ' + ax[2] + u + ' ' + ax[3] + v + (i === 0 ? '' : ' F' + Math.round(mv.F)) + (cm ? ' ; ' + cm : ''));
    });
    if (m.heat != null) em('M5 ; ' + T('Drahtheizung AUS'));
    if (c.footer) String(c.footer).split('\n').forEach(l => em(l));
    em('M2 ; ' + T('Ende'));
    const text = out.join('\n') + '\n';
    return { text, meta: m, scene: Ausschnitt.buildScene(mm), cutLengthFoam: m.cutLen, estMinutes: m.minutes };
  }
  App.ausschnittGcode = ausschnittGcode;
})();
