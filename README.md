# AI Foam Cut – Paratwa Edition

**Version 1.0** · Stand 04.12.2026 · Lizenz GPL-3.0

Die Paratwa Edition ist ein persönlicher Fork von **[AI Foam Cut](https://github.com/aifoamcut/ai-foam-cut)** von Manuel Heinisch: Software zum Entwerfen von Schaumteilen für den Modellflug und zum Schneiden mit einem 4-Achsen-Heißdrahtschneider (Electron/JavaScript, GRBL/grblHAL).

Grundlage, Aufbau und der größte Teil der Funktionen stammen aus Manuels Programm. Die Paratwa Edition ergänzt es um Funktionen, die beim Bau von Schaummodellen Zeit sparen. Sie enthält bewusst nur die Teile, die für das Heißdrahtschneiden von Styropor und Styrodur gebraucht werden.

## Download

Die fertige Windows-Version liegt unter **[Releases](../../releases)**: Datei `AI Foam Cut v1.0 Paratwa Edition.exe` herunterladen und starten. Eine Installation ist nicht nötig.

Die exe ist nicht signiert. Windows zeigt deshalb beim ersten Start eventuell „Der Computer wurde durch Windows geschützt“. Dann auf **Weitere Informationen → Trotzdem ausführen** klicken.

## Neu in Version 1.0

- **Projektstruktur:** Ein Projekt ist jetzt ein ganzes Flugmodell. Rumpf, Tragflächen, Leitwerke, Gondeln, Kabinenhaube, Ausschnitte und Vorrichtungen hängen in einem Projektbaum. Neues Dateiformat v6, alte Projekte werden beim Laden umgewandelt.
- **Alte Projekte übernehmen:** Mehrere alte Projektdateien eines Modells lassen sich zu einem Projekt zusammenführen.
- **GMFC-Dateien übernehmen:** Alte `.cnc`-Dateien aus GMFC kommen mit Vorschau direkt in den Projektbaum.
- **Ausschnitte mit automatisch erzeugten Schnittvorrichtungen:** Ausschnitte werden in schon fertige Teile geschnitten, z. B. in zusammengeheftete Rumpfsegmente. Damit sie genau sitzen, müssen die Teile in fester Lage auf dem Schneidetisch liegen. Die Halter dafür musste man bisher von Hand konstruieren. Jetzt erzeugt AIFC sie automatisch:
  - Tragflächenausschnitt am Rumpf, Kabinenhaube am Rumpf (Kontur aus DXF) und Tragfläche an der Gondel (4-Achs-Schnitt mit Pfeilung, Schränkung und V-Form)
  - Lage in 10, 1 oder 0,1 mm und 0,1° einstellen, Beplankung und Spiel ringsum, Hoch- oder Tiefdecker wird erkannt
  - je ein Querschnitt-Halter unter dem ersten und letzten Segment, Tasche genau nach dem Spant, symmetrisch zur Segmentmitte; Umfassung, Sockel, Wand und Spiel einstellbar
  - Halter als fertig synchronisierter DXF-Satz unter „Vorrichtungen“, sofort im Reiter „DXF-Formen“ schneidbar
  - 3D-Vorschau und Warnhinweise vor dem Schnitt
- **Kerndesign:** Die Vierkant-Tasche an der Nasenleiste ist in Höhe, Höhenlage und Drehung fein einstellbar. Dazu kommt ein DXF-Export von Rippen und frei setzbaren Teilrippen, z. B. für den Einbau von Steckungen.
- **Schneiden:** „Blockzuschnitt komplett“ schneidet einen Quader ringsum mit Abbrandausgleich. „Abplanen“ plant die Styrodur-Unterlage ab und setzt einen neuen Nullpunkt.

Frühere Ergänzungen der Paratwa Edition: Komplexe Form ausrichten (DXF-Formen), Kalibrier-Assistent in der Werkstoffdatenbank, Simulations-Tempo im Schneidmonitor, Steuerungs-Einstellungen sichern.

## Dokumentation

| Datei | Inhalt |
| --- | --- |
| [HANDBUCH_PARATWA.md](HANDBUCH_PARATWA.md) · [PDF](HANDBUCH_PARATWA.pdf) | Handbuch zur Version 1.0: Projektstruktur, Übernahme alter Projekte und GMFC-Dateien, Ausschnitte mit Haltern, Kerndesign, Blockzuschnitt und Abplanen |
| [HANDBUCH_DE.md](HANDBUCH_DE.md) | Frühere Ergänzungen der Paratwa Edition |
| [MANUAL_EN.md](MANUAL_EN.md) | Englische Kurzfassung der früheren Ergänzungen |
| [BENUTZERHANDBUCH.md](BENUTZERHANDBUCH.md) | Manuels Original-Handbuch für alle Grundfunktionen |
| [CHANGELOG.md](CHANGELOG.md) | Alle Änderungen, die neuesten oben |

## Sicherheit

Das Programm steuert eine Maschine mit einem glühenden Draht. Der Betrieb erfolgt auf eigene Verantwortung, eine erreichbare Not-Aus-Einrichtung ist Pflicht, und die Maschine darf nie unbeaufsichtigt laufen. Neue Programme bitte zuerst in der Simulation oder als Trockenlauf prüfen. Das gilt besonders für das Abplanen, das mit `G10 L20` einen neuen Nullpunkt setzt. Es gibt keine Gewährleistung und keine Haftung, siehe `LICENSE`.

## Aus dem Quellcode starten und selbst bauen

- Im Browser: `python launcher.py` (Python 3.11 oder neuer)
- Im eigenen Fenster: `npm install`, dann `npm start`
- Eigene exe bauen: `BUILD_TOOL_ELECTRON.bat` (siehe `BUILD_DE.md`)

Manuels Flugsimulator ist im Quellcode enthalten, wird für die Paratwa Edition aber beim Bauen abgewählt. Wer ihn möchte, kann ihn im Build-Tool wieder anhaken.

## Herkunft und Lizenz

AI Foam Cut wurde von Manuel Heinisch entwickelt und unter der GPL-3.0 veröffentlicht: <https://github.com/aifoamcut/ai-foam-cut>. Die Paratwa Edition basiert auf seinem Stand 2.14 und steht ebenfalls unter der GPL-3.0. Alle Änderungen sind im `CHANGELOG.md` mit Datum aufgeführt.

---

## English summary

AI Foam Cut – Paratwa Edition 1.0 is a personal fork of Manuel Heinisch's [AI Foam Cut](https://github.com/aifoamcut/ai-foam-cut), software for designing foam model-aircraft parts and cutting them on a 4-axis hot-wire CNC. Version 1.0 adds:

- a project tree in which one project holds a whole aircraft (file format v6)
- import of old AIFC projects and GMFC `.cnc` files
- cut-outs in fuselage, canopy and nacelles (4-axis) with automatically generated holding fixtures: the pocket follows the former, the holders are created as a ready-to-cut, synchronised DXF set
- an adjustable square leading-edge pocket and a DXF export of ribs and partial ribs
- full block trimming and foam-bed surfacing

The Windows build is available under Releases. The documentation is in German. License: GPL-3.0.
