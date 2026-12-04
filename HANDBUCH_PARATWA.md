# AI Foam Cut – Paratwa Edition

## Ergänzungen zum Benutzerhandbuch

Version 1.0 · Stand 04.12.2026 · PDF-Fassung: [HANDBUCH_PARATWA.pdf](HANDBUCH_PARATWA.pdf)

## Vorwort

Die Paratwa Edition ist ein Fork von **AI Foam Cut** von Manuel Heinisch. Grundlage, Aufbau und der größte Teil der Funktionen stammen aus seinem Programm; sein Benutzerhandbuch (BENUTZERHANDBUCH.md) bleibt die maßgebliche Anleitung für alle Reiter und Grundfunktionen und wird hier nicht ersetzt.

Dieses Dokument beschreibt nur, was in der Paratwa Edition **neu oder anders** ist: die Projektstruktur mit neuem Dateiformat, das Übernehmen alter AIFC-Projekte und GMFC-Dateien und die Ausschnitte am Rumpf, an der Kabinenhaube und an den Triebwerksgondeln samt automatisch erzeugten Haltern sowie Erweiterungen im Kerndesign (Nasenabschnitt, DXF-Export mit Teilrippen) und im Reiter Schneiden (Blockzuschnitt komplett, Abplanen).

Die Lizenzbedingungen des Originals (Datei LICENSE) gelten unverändert auch für die Paratwa Edition.

## Kurzanleitung: vom alten Bauteil zum fertigen Ausschnitt

Am Beispiel der Me 262, deren Teile bisher in einzelnen Projektdateien lagen:

1. **Teile zusammenführen** – „Alte Projekte übernehmen…“, die Dateien für Tragfläche, Rumpf (DXF), Kabinenhaube und Gondel wählen, „neues Projekt“, Anzahl der Gondeln = 2 (Kapitel 2).
2. **Speichern** – unter neuem Namen; das Projekt ist jetzt im Format v6 und enthält das ganze Modell.
3. **Ausschnitt anlegen** – in der Projektstruktur „+ Tragflächenausschnitt am Rumpf“, „+ Kabinenhaube am Rumpf (DXF)“ oder „+ Tragfläche an der Gondel“ (Kapitel 4–6).
4. **Segmente wählen und Lage festlegen** – Häkchen bei den Segmenten, Profil bzw. Gondel mit den Schiebetasten in 10, 1 oder 0,1 mm verschieben, Einstellwinkel in 0,1°.
5. **Halter anlegen** – „Halter als DXF-Satz anlegen“; sie erscheinen im Projektbaum und werden im Reiter „DXF-Formen“ geschnitten.
6. **Prüfen und schneiden** – 3D-Vorschau, Hinweise im Infofeld lesen, G-Code erzeugen, Simulation ansehen.

## 1. Projektstruktur

### 1.1 Grundidee: ein Projekt = ein Flugmodell

Bisher war ein Projekt meist ein einzelnes Bauteil. In der Paratwa Edition fasst ein Projekt das ganze Flugmodell zusammen: Rumpf, Tragflächen, Leitwerke, Gondeln, Kabinenhaube, Ausschnitte und Vorrichtungen.

Die Teile werden in einem **Projektbaum** mit festen Gruppen einsortiert:

- Rumpf
- Tragflächen
- Leitwerke
- Triebwerksgondeln
- Kabinenhaube
- Ausschnitte
- Vorrichtungen
- DXF-Formen / 3D-Teile
- Unsortiert

Leere Gruppen werden nicht angezeigt. Die Gruppe „Triebwerksgondeln“ erscheint nur, wenn die Anzahl der Gondeln größer als 0 ist.

### 1.2 Der Projektbaum in der Projektübersicht

Im Reiter **Projektübersicht** zeigt der Abschnitt **Projektstruktur** alle Bauteile des Projekts als Tabelle. Je Bauteil lassen sich festlegen:

- **Name** – wird im Datensatz selbst gespeichert (eine Quelle für den Namen).
- **Art / Rolle** – bei Tragflächen: Tragfläche, Höhenleitwerk oder Seitenleitwerk.
- **Status** – entworfen, G-Code erzeugt, geschnitten.
- **Zweck** – freier Text, z. B. „Rumpfdaten“ oder „Kabinenhaubenklotz“.

Mit **bearbeiten** wird ein Bauteil zum aktiven: alle Reiter arbeiten dann mit genau diesem Teil, und die passende G-Code-Quelle wird gewählt. Das aktive Bauteil ist mit „aktiv“ gekennzeichnet.

Über dem Baum steht das Feld **Triebwerks-/Motorgondeln** (0–16). 0 bedeutet: keine Gondeln, die Gruppe wird nicht beachtet.

![Projektstruktur in der Projektübersicht](docs/paratwa/abb01.png)

*Abb. 1 – Projektstruktur der Me 262: Rumpf, Tragfläche, Triebwerksgondeln, Kabinenhaube und Ausschnitte mit Status und Zweck. Unten die Knöpfe zum Anlegen der Ausschnitte und „Alte Projekte übernehmen…“.*

### 1.3 Mehrere DXF-Sätze und 3D-Modelle

Ein Projekt kann jetzt mehrere **DXF-Sätze** (z. B. Rumpf, Kabinenhaube, Gondel, Halter) und mehrere **3D-Modelle** enthalten. In den Reitern „DXF-Formen“ und „3D-Modell“ steht oben in der Seitenleiste die Satzauswahl mit:

- **+ Neuer Satz** – legt einen leeren Satz an,
- **Umbenennen**,
- **Löschen**.

Der gewählte Satz ist der aktive; die übrigen ruhen im Projekt und werden mitgespeichert.

![DXF-Satz-Auswahl im Reiter DXF-Formen](docs/paratwa/abb02.png)

*Abb. 2 – Reiter „DXF-Formen“: oben links die Auswahl des DXF-Satzes mit „+ Neuer Satz“, „Umbenennen“ und „Löschen“.*

### 1.4 Dateiformat v6

Projekte werden im Format **v6** gespeichert. Es enthält alles aus v5 und zusätzlich den Projektbaum, die Satzlisten und je Bauteil gegebenenfalls eine eigene Schnitt-Umgebung (Blocklage, Schnittreihenfolge, Werkstoff, Seite usw.).

- Ältere v5-Projekte werden beim Laden automatisch umgewandelt.
- Ältere Programmversionen können v6-Dateien weiterhin öffnen; sie sehen dann nur das jeweils aktive Teil.

Weil v6 alle Bauteile eines Modells mit ihrer Gruppe und Rolle im Projektbaum gemeinsam speichert, erkennt AIFC die Abhängigkeiten der Daten untereinander, z. B. welcher DXF-Satz der Rumpf ist und welche Tragfläche das Profil für den Ausschnitt liefert. Darauf baut AIFC auf, um Schnittbahnen und Vorrichtungen automatisch zu erzeugen (Kapitel 3–6).

## 2. Alte Projekte übernehmen

### 2.1 Zweck

Wer bisher je Bauteil eine eigene Projektdatei hatte, kann diese mit dem Assistenten **Alte Projekte übernehmen** zu einem Flugmodell-Projekt zusammenführen.

Aufruf:

- Menü **Laden → Alte Projekte übernehmen…**, oder
- Knopf **Alte Projekte übernehmen…** unter der Projektstruktur.

Beim Öffnen einer Datei im alten Format fragt AIFC, ob sie übernommen oder einfach wie bisher geöffnet werden soll. Diese Frage lässt sich abschalten.

### 2.2 Ablauf

1. Eine oder mehrere alte Projektdateien wählen.
2. AIFC listet je Datei die enthaltenen Teile: Tragflächen, Ausschnitte, DXF-Sätze, 3D-Modelle.
3. Je Teil anhaken, ob es übernommen wird, und Gruppe bzw. Rolle prüfen.
4. Wählen: **neues Projekt** anlegen oder **in dieses Projekt** übernehmen.
5. Bei Gondelteilen die Anzahl der Gondeln angeben.
6. Übernehmen, danach unter neuem Namen speichern.

![Assistent Alte Projekte übernehmen](docs/paratwa/abb03.png)

*Abb. 3 – Der Assistent mit drei alten Me-262-Dateien: je Teil Häkchen, Name, Rolle bzw. Gruppe und Zweck. Leere Vorgabeteile sind bereits abgewählt.*

### 2.3 Automatische Vorschläge

- **Ballast wird abgewählt:** die leere Vorgabe-Tragfläche eines neuen Projekts, ein leerer „Ausschnitt 1“ und doppelte Teile.
- **Einsortieren nach Namen:** „Gondel“, „Triebwerk“, „Nacelle“ → Triebwerksgondeln; „Haube“, „Cockpit“ → Kabinenhaube; „Vorrichtung“, „Halter“ → Vorrichtungen; „Rumpf“, „Spant“ → Rumpf.
- **Schnitt-Umgebung:** Jedes Teil behält die Einstellungen, mit denen es im alten Projekt geschnitten wurde. Der G-Code eines übernommenen Teils ist identisch mit dem aus der Originaldatei.

### 2.4 Hinweis

Nur angehakte Teile werden übernommen. Fehlt nach dem Übernehmen ein Teil (z. B. die Gondel), den Assistenten erneut aufrufen und es **in dieses Projekt** übernehmen.

### 2.5 GMFC-Dateien übernehmen

Auch alte Schneidedaten aus GMFC (.cnc-Dateien) lassen sich in ein Projekt übernehmen. Die GMFC-Dateien selbst bleiben dabei unverändert.

Aufruf:

- Menü **Laden → GMFC-Dateien übernehmen…**, oder
- Knopf **GMFC-Dateien übernehmen…** in der Projektübersicht.
- Der Assistent **Alte Projekte übernehmen…** nimmt .cnc-Dateien ebenfalls an, auch gemischt mit alten AIFC-Projekten.

**Mehrere GMFC-Dateien zu einem neuen Projekt zusammenfassen:**

1. Alle .cnc-Dateien des Modells auf einmal auswählen (Strg gedrückt halten und anklicken). Über **Weitere Dateien…** lassen sich später noch Dateien dazunehmen, auch alte AIFC-Projektdateien.
2. Oben im Assistenten **Übernehmen: als neues Projekt** wählen und einen **Projektnamen** eintragen. Hat das Modell Triebwerks- oder Motorgondeln, deren Anzahl eintragen.
3. **Punktzuordnung der GMFC-Konturen** wählen: automatisch (Nase + Umkehrpunkte) oder wie in GMFC.
4. Je Datei Häkchen, Name, **Rolle / Gruppe** und optional Zweck prüfen.
5. **Übernehmen** und das Projekt unter dem neuen Namen speichern. Es liegt dann im Format v6 vor und enthält alle Teile des Modells, jedes in seiner Gruppe des Projektbaums.

**Vorschau:** Je GMFC-Datei zeigt AIFC eine kleine Vorschau. Bei Tragfläche und Leitwerk ist das die Draufsicht mit Wurzelprofil, bei Konturen sind es alle Querschnitte übereinander (Wurzel orange, außen blau). Ein Klick auf die Vorschau zeigt sie groß darunter. Daneben stehen Segmente, Spannweite, Blockhöhe, Profil- und Konturnamen, Beplankung und Schaum.

**Einsortieren:** Über die Auswahl **Rolle / Gruppe** kommt jede Datei an ihren Platz im Projektbaum, nach demselben Schema, nach dem die Paratwa Edition alle Projekte speichert (Kapitel 1):

- echte Profile → Tragfläche, Höhen- oder Seitenleitwerk im Tragflächendesigner,
- geschlossene oder aus .DAT umgerechnete Konturen → DXF-Satz in einer Gruppe des Projektbaums, z. B. Rumpf, Kabinenhaube, Triebwerksgondeln, Ausschnitte, Vorrichtungen oder Unsortiert.

AIFC schlägt Rolle und Gruppe aus dem Dateinamen (Ordnername nur als Rückfall) und aus der Geometrie vor. Gleiche Dateien werden erkannt und abgewählt.

Diese Einordnung ist wichtig: Nur wenn Rumpf, Tragflächen, Haube und Gondeln richtig im Projektbaum liegen, kann AIFC sauber damit arbeiten und Ausschnitte und Halter daraus ableiten (Kapitel 3–6).

Weitere Einzelheiten:

- DXF-Sätze entstehen als Rippenkette, je Segment Wurzel und außen. Die Punktzuordnung erfolgt wahlweise automatisch (Nase und Umkehrpunkte) oder wie in GMFC.
- Tragflächen erkennt AIFC an der Geometrie, nicht am GMFC-Segmenttyp.
- Die Beplankung aus GMFC wird als Betrag übernommen. Wechselt das Vorzeichen, gibt AIFC einen Hinweis.

![GMFC-Datei im Assistenten Alte Projekte übernehmen](docs/paratwa/abb04.png)

*Abb. 4 – Der Assistent „Alte Projekte übernehmen“ mit der GMFC-Datei „Rumpf.cnc“: Art „GMFC → DXF-Satz“, Rolle/Gruppe „Rumpf“ und im Inhalt die Vorschau der Querschnitte (Wurzel orange, außen blau). Oben die Wahl der Punktzuordnung der GMFC-Konturen.*

![Projektstruktur nach dem GMFC-Import](docs/paratwa/abb05.png)

*Abb. 5 – Projektstruktur nach dem Übernehmen: Der GMFC-Rumpf liegt als DXF-Satz in der Gruppe „Rumpf“.*

## 3. Warum Ausschnitte und Schnittvorrichtungen?

Die Funktionen für Ausschnitte und Schnittvorrichtungen sind aus der Praxis entstanden. Bisher wurden Halter und Vorrichtungen für jedes Modell von Hand konstruiert, und das hat jedes Mal viel Zeit gekostet.

### 3.1 Wozu Halter und Vorrichtungen?

Ausschnitte werden in Teile geschnitten, die eigentlich schon fertig sind: Rumpfsegmente, Gondeln oder andere Bauteile. Damit der Ausschnitt genau an der gewünschten Stelle sitzt, müssen diese Teile in einer definierten Stellung auf dem Schneidetisch liegen. Dafür sorgen die Halter und Vorrichtungen.

### 3.2 Bisher: von Hand konstruiert

Herauszuarbeiten, in welcher Höhe der Draht einschneidet und wie die Vorrichtungen dafür aussehen müssen, war immer extrem schwierig. Das hat viel Arbeitszeit gekostet, noch bevor das erste Teil geschnitten war.

### 3.3 Jetzt: automatisch aus dem Projekt

AIFC erstellt die Halter jetzt in einem automatischen Ablauf selbst, mit großer Sicherheit. Die Schnittdateien für Ausschnitt und Halter stehen sofort bereit. Das ist eine enorme Erleichterung bei Arbeit und Zeit und sorgt für saubere und sichere Ergebnisse.

Die folgenden Kapitel beschreiben die drei Ausschnitte im Einzelnen:

- Kapitel 4: Tragflächenausschnitt am Rumpf
- Kapitel 5: Kabinenhaube am Rumpf
- Kapitel 6: Tragfläche an der Gondel

## 4. Ausschnitt am Rumpf (mit Haltern)

### 4.1 Überblick

Der Ausschnitt am Rumpf schneidet die Tragflächenaufnahme quer durch die zusammengehefteten Rumpfsegmente. AIFC legt dazu automatisch zwei Querschnitt-Halter an, auf denen die Segmente in der Maschine liegen.

Anlegen:

- Projektübersicht → Projektstruktur → **+ Tragflächenausschnitt am Rumpf**, oder
- Reiter **Ausschnitte** → Art des Ausschnitts → **Ausschnitt am Rumpf (mit Haltern)**.

### 4.2 Rumpf wählen

Gruppe **Rumpf & Halter**:

- **Rumpf (DXF-Satz)** – der Satz mit den synchronisierten Rumpfquerschnitten. AIFC schlägt den Satz mit „Rumpf“ im Namen vor. Gespeichert wird eine Kopie; **Neu laden** holt den aktuellen Stand.
- **Rumpfunterseite im DXF** – wie die Querschnitte im DXF liegen. Standard ist die AIFC-Seitenlage: Querschnitt 90° nach links gedreht, Unterseite rechts.
- **Segmente für den Ausschnitt** – Häkchen je Segment. Ohne Auswahl bestimmt AIFC die Segmente aus der Profillage; mit Auswahl werden nur diese gezeigt und geschnitten.
- **Bauart** – automatisch, Hoch-/Schulterdecker oder Tiefdecker.

### 4.3 Profil setzen

Gruppe **Ausschnitt: Profil**: Wurzelprofil der Tragfläche (oder eigenes Profil), Maßstab, Einstellwinkel in 0,1°-Schritten (Drehpunkt Endleiste).

Gruppe **Ausschnitt: Lage im Rumpf** – die Ansicht zeigt den aufrechten Rumpf von der Seite, das vorderste gewählte Segment links:

- **Schrittweite beim Verschieben** – 10 mm, 1 mm oder 0,1 mm.
- **Nase ↔ Beginn Segment n** – Lage längs der Rumpfachse.
- **Nasenhöhe über tiefstem Rumpfpunkt** bzw. Profilunterseite.
- **Schiebetasten ◀ ▶ ▲ ▼** – verschieben um die Schrittweite.
- **Beplankung (mm, auf das Profil)** – die Stärke der Beplankung wird auf das Profil aufgerechnet, der Ausschnitt wird ringsum entsprechend größer. Gestrichelt in der Ansicht.
- **Spiel** – zusätzliche Passung ringsum.

AIFC entscheidet aus der Profillage: Liegt das Profil unter der Rumpfmitte, ist es ein **Tiefdecker**. Der Rumpf liegt dann kopfüber in der Maschine (um 180° gedreht, nichts gespiegelt), die Halter auf der Rumpfoberseite.

![Ausschnitt am Rumpf – Seitenansicht](docs/paratwa/abb06.png)

*Abb. 6 – Ausschnitt am Rumpf: aufrechter Rumpf, gewählte Segmente 5–8 (grün), Profil mit Schnittbahn (rot), Halter unter dem ersten und letzten Segment (lila). Links die Gruppe „Rumpf & Halter“.*

### 4.4 Schnittbahn

- Einschnitt vom Maschinen-Nullpunkt, Draht immer von rechts nach links.
- **Nase freischneiden** (wahlweise): an der Profilnase fährt der Draht senkrecht nach oben aus dem Rumpf und zurück, dann schneidet er den Rest. Das Ausschnittstück ist an der Nase getrennt; die Reste bleiben für den Rumpfübergang brauchbar.
- Luftwege in **Sicherheitshöhe** = Opferplatte + Halterhöhe + Rumpfhöhe + Sicherheitsabstand.
- Abbrand, Spiel und Beplankung werden berücksichtigt. Der G-Code-Kopf nennt Segmente, Lage, Halter und Sicherheitshöhe.

### 4.5 Querschnitt-Halter

Für das vorderste und das hinterste gewählte Segment je ein Halter:

- Block in Segmentlänge, Draht entlang der Rumpfachse.
- Die Tasche folgt streng dem Spant (+ Spiel), auch wenn er oberhalb der breitesten Stelle wieder schmaler wird – der Halter wird auf das Segment geschoben.
- **Umfassung der Halter (%)** – bezogen auf die Höhe des ersten Segments; beide Halter sind gleich hoch, angezeigt wird der Wert für beide Segmente (z. B. 40 % / 41 %).
- **Sockel unter dem Rumpf** – mindestens 10 mm.
- **Wand neben der Tasche** und **Spiel der Tasche** einstellbar.

**Halter als DXF-Satz anlegen** legt einen DXF-Satz mit zwei Segmenten unter „Vorrichtungen“ an, fertig synchronisiert: Punkt 1 rechts unten, rechte Wand hoch, Tasche, linke Wand, zurück. Geschnitten wird er im Reiter „DXF-Formen“. **Halter aktualisieren** ersetzt ihn nach Änderungen.

![Halter im Reiter DXF-Formen](docs/paratwa/abb07.png)

*Abb. 7 – Ein erzeugter Halter im Reiter „DXF-Formen“: Tasche nach dem Spant, Punkt 1 rechts unten, fertig synchronisiert.*

In der **3D-Vorschau** sind die Halter lila dargestellt.

![3D-Vorschau Rumpf mit Haltern](docs/paratwa/abb08.png)

*Abb. 8 – 3D-Vorschau: Rumpfsegmente (blau), Ausschnitt (rot) und die beiden Querschnitt-Halter (lila).*

## 5. Kabinenhaube am Rumpf (DXF-Klotz)

### 5.1 Überblick

Die Kabinenhaube wird wie der Tragflächenausschnitt geschnitten, nur dass die Form aus einer DXF kommt: die Seitenansicht eines Kabinenhaubenklotzes. Ausschnitt, Halter und DXF-Sätze landen im Projektbaum unter **Kabinenhaube**.

Anlegen: Projektstruktur → **+ Kabinenhaube am Rumpf (DXF)**. In jedem Ausschnitt am Rumpf lässt sich außerdem unter **Form des Ausschnitts** zwischen Tragflächenprofil und Kontur aus DXF umschalten.

![Kabinenhaube – Seitenansicht](docs/paratwa/abb09.png)

*Abb. 9 – Kabinenhaube: die Kontur aus der DXF über dem Rumpf, Schnittbahn und Halter.*

### 5.2 Kontur laden

Gruppe **Ausschnitt: Kontur aus DXF**:

- **📂 DXF laden…** – eine DXF-Datei; übernommen wird die größte geschlossene Kontur.
- **oder aus DXF-Satz** – Kontur aus einem Satz des Projekts. AIFC schlägt den Satz mit „Haube“ im Namen vor.
- **Layer** – bei mehreren Layern wählbar.
- **Kontur spiegeln** – vorne ↔ hinten, oben ↔ unten oder beides. Vorne (Rumpfspitze) ist in der Ansicht links.
- **Maßstab**, **Drehwinkel** (0,1°-Schritte, Drehpunkt hinterster Punkt), **Punkte der Kontur**.

### 5.3 Der Klotz

Die Kontur ist die Seitenansicht des Klotzes. Mit **Breite des Klotzes** wird er virtuell extrudiert, mittig zur Rumpfachse. Wo er den Rumpf schneidet, entsteht der Ausschnitt.

- **0 = automatisch**: so breit wie der Rumpf an seiner breitesten Stelle im Ausschnitt.
- In der 3D-Vorschau ist der Klotz hellgelb.
- Der Draht schneidet quer über die ganze Rumpfbreite. Ist der Klotz schmaler als der Rumpf, bleibt neben ihm eine offene Stufe; AIFC warnt mit Stelle und Betrag.

![3D-Vorschau Kabinenhaubenklotz](docs/paratwa/abb10.png)

*Abb. 10 – 3D-Vorschau: der extrudierte Klotz (hellgelb), der Schnitt quer durch den Rumpf (rot) und die Halter (lila).*

### 5.4 Alles andere wie in Kapitel 4

Segmentwahl, Verschieben (10 / 1 / 0,1 mm), Hoch/Tief, Beplankung, Nase freischneiden, Halter und G-Code funktionieren wie beim Tragflächenausschnitt. Ragt die Kontur über den Rumpf hinaus, richten sich Anfahrt und Sicherheitshöhe nach ihrem höchsten Punkt.

## 6. Tragfläche an der Gondel (4-Achs, mit Haltern)

### 6.1 Überblick

Für Triebwerksgondeln, die an der Tragfläche hängen (meist darunter, manchmal darüber), schneidet AIFC den Tragflächenausschnitt in die Gondel. Weil die Fläche zwischen den beiden Gondelseiten Pfeilung, Schränkung und V-Form haben kann, ist das ein **4-Achs-Schnitt**: beide Portale fahren verschiedene Bahnen.

Voraussetzung: Die Gondel liegt als DXF-Satz im Projekt (Gruppe Triebwerksgondeln, Anzahl \> 0). Fehlt sie, warnt AIFC und nennt den Weg, sie über **Alte Projekte übernehmen → in dieses Projekt** hinzuzufügen.

Anlegen: Projektstruktur → **+ Tragfläche an der Gondel**.

### 6.2 Gondel und Halter

Gruppe **Gondel & Halter**: Gondel-DXF-Satz (Vorschlag: Name mit „Gondel“), Gondelunterseite im DXF, Segmente für den Ausschnitt, Bauart, Umfassung, Sockel, Spiel, Wand, Sicherheitsabstand – wie beim Rumpf. Halter werden unter „Triebwerksgondeln“ abgelegt.

### 6.3 Zwei Ansichten

**Ansicht** umschalten zwischen:

- **Draufsicht der Tragfläche** – Segmente der Fläche, Gondelteile (grün) und die beiden Schnittebenen an den Gondelseiten (rot).
- **Seitenansicht der Gondel** – Tragflächenquerschnitt in der Mitte (durchgezogen) sowie an Wurzel- und Außenseite (gestrichelt), Schnittbahn, Halter.

![Gondel – Draufsicht der Tragfläche](docs/paratwa/abb11.png)

*Abb. 11 – Draufsicht: gewählte Tragflächensegmente (blau), Gondelteile (grün), Schnittebenen an Wurzel- und Außenseite (rot gestrichelt) und Gondelachse.*

![Gondel – Seitenansicht](docs/paratwa/abb12.png)

*Abb. 12 – Seitenansicht: Tragflächenquerschnitt (Mitte durchgezogen, Wurzel- und Außenseite gestrichelt). Eintritt bei 80 % auf der Oberseite, Profilbahn ringsum um Endleiste und Nase, Austritt bei 30 % auf der Oberseite. Halter unten.*

### 6.4 Lage festlegen

- **Tragfläche** – bei mehreren Tragflächen wählbar.
- **Tragflächensegmente** (S1, S2, …) – aus ihnen kommt der Querschnitt, nur sie zeigt die Draufsicht. Keine Auswahl = alle. Warnung, wenn die Gondel darüber hinausreicht.
- **Gondelachse ab Wurzel** und **◀ Wurzel / außen ▶** – Lage in Spannweitenrichtung.
- **Gondel in der Seitenansicht ▲ ▼ ◀ ▶** – hoch/runter und vor/zurück, jeweils um die Schrittweite.
- **Einstellwinkel zur Gondel** – 0,1°-Schritte.
- **In der Ansicht zeigen** – Gondelsegmente nur für die Ansicht ausblenden.

### 6.5 Schnittbahn um die Nase

Bei einer Gondel unter der Fläche:

1. Vom Nullpunkt auf Sicherheitshöhe.
2. Über dem **Eintritt** senkrecht hinunter, bis der Draht die Profilbahn auf der **Oberseite** trifft (Standard 100 % = Endleiste).
3. Ab hier fährt er die ganze Profilbahn ab – mit Abbrand, Beplankung und Spiel: oben nach hinten, **um die Endleiste**, unten nach vorne, **um die Nase**, oben wieder zurück.
4. Am **Austritt** (% der Sehne ab Nase, ebenfalls auf der Oberseite) senkrecht nach oben hinaus.
5. Zurück auf Null.

Ein- und Austritt liegen damit immer auf der Profiloberseite, die Kontur in der Gondel ist rundum sauber und eindeutig festgelegt. Bei einer Gondel über der Fläche liegen sie auf der Profilunterseite; da die Gondel dann kopfüber eingelegt wird, fährt der Draht trotzdem von oben ein und aus.

Abbrand, Beplankung und Spiel gelten wie bei den anderen Ausschnitten. Der G-Code-Kopf nennt Spannweitenlage, Schnittebenen, Eintritt/Austritt und die Portalseite der Wurzel.

![3D-Vorschau Gondel](docs/paratwa/abb13.png)

*Abb. 13 – 3D-Vorschau: Gondelsegmente (blau), das Tragflächenstück zwischen beiden Gondelseiten (rot) und die Halter (lila).*

### 6.6 Hinweise

- Liegt die Gondel über einer Segmentgrenze der Fläche, schneidet der Draht dazwischen gerade; AIFC weist darauf hin.
- Weil der Gondelblock schmal ist und die Bahn auf die Portale verlängert wird, können die Portale deutlich auseinanderlaufen. Vor dem ersten Schnitt in der Simulation und an den Achsgrenzen prüfen.

## 7. Kerndesign: Nasenabschnitt (Vierkant-Tasche)

### 7.1 Überblick

Im Original schneidet AIFC an der Nase eine quadratische Tasche in den Kern. Dort wird eine Vierkantleiste eingeklebt und danach auf Profilform verschliffen. In der Paratwa Edition lässt sich diese Tasche zusätzlich in Höhe, Höhenlage und Drehung fein einstellen.

Aufruf: Reiter **Tragflächen → Kerndesign**, Menü **Nasenabschnitt**, Haken **Nasenleiste einschneiden**, Form **Vierkant-Tasche**.

### 7.2 Neue Einstellungen

- **Höhe Wurzel / Rand (mm)** – Höhe der Tasche senkrecht zur Kantenlänge. Ist sie gleich der Kantenlänge oder nicht gesetzt, bleibt die Tasche quadratisch wie bisher. Die Tasche muss die Profilkontur oben und unten anschneiden, sonst erscheint die Warnung „Tasche schneidet die Profilbahn nicht“. Ist sie höher als das Profil an der Taschenvorderkante, entsteht statt der Tasche nur ein gerader Abschnitt.
- **Höhenlage Wurzel / Rand (mm)** – verschiebt die Tasche senkrecht zur Sehne: positiv nach oben, negativ nach unten, 0 = mittig auf der Profilmittellinie. Der Rand folgt der Wurzel, solange er nicht eigens gesetzt ist. Die Pfeile ▲▼ im Feld ändern in Schritten von 0,1 mm; Taste gedrückt halten = fortlaufend.
- **Drehung (°)** – 45° = über Eck (Spitze nach vorne), 0° = Kanten parallel zur Sehne. Die Pfeile ▲▼ ändern in Schritten von 0,1°; eingetippt sind beliebige Werte möglich.

Ist eine Höhenlage gesetzt, nennt die Vorschau im Kerndesign den Höhenversatz an Wurzel und Rand.

![Kerndesign – Nasenabschnitt](docs/paratwa/abb14.png)

*Abb. 14 – Kerndesign der Me-262-Tragfläche mit aufgeklapptem Menü „Nasenabschnitt“: Vierkant-Tasche 8 × 8 mm, Einlasstiefe 9 mm, Höhenlage 0,2 mm, Drehung 45°. Im Profil unten links die Tasche an der Nase, in der Legende ganz unten „Nasenleiste (Vierkant) … Drehung 45° · Höhenversatz 0.2 / 0.2 mm“.*

### 7.3 Unverändert wie im Original

Kantenlänge, Einlasstiefe und Spiel/Klebefuge je Wurzel und Rand bleiben wie bisher. Die Tasche wird im selben Zug wie der Kernschnitt geschnitten, der Abbrand wird nach innen ausgeglichen (fertige Tasche = Kantenlänge + Spiel), und die Nasenspitze davor ist Verschnitt.

## 8. Kerndesign: Rippen und Teilrippen als DXF

### 8.1 Überblick

Im Kerndesign steht ganz unten in der Seitenleiste das Menü **DXF Export**. Es schreibt Rippen mit ihren Ausschnitten als DXF zum Fräsen: je Segment die Innen- und Außenrippe mit Holmausschnitten und Nasenleisten-Tasche sowie frei definierbare Teilrippen.

- Die Rippen liegen nebeneinander, die erste mit der Profilnase im Nullpunkt, Einheit mm.
- Layer: Kontur, Kern, Teilrippe, Holm_1 …, Nasenleiste, Beschriftung.
- Die Nasenleisten-Tasche hat das fertige Maß (Kantenlänge + Spiel). Fräserradius und Bahn werden im CAM-Programm festgelegt.

Schalter: **Segmentrippen (innen/außen)**, **Rippenumriss**, **Außenrippen (Rand)** und **Teilrippen** – jeweils mitexportieren oder nicht. Der Knopf **Rippen als DXF exportieren** schreibt die Datei; ihr Name ist der Projektname mit dem Zusatz \_Rippen, \_Innenrippen, \_Teilrippen oder \_Rippen_Teilrippen.

### 8.2 Teilrippen

Eine Teilrippe ist ein Streifen einer Rippe an beliebiger Stelle im Segment, von „Abstand Nasenleiste“ bis „Abstand Endleiste“. Ihr Profil ist zwischen Innen- und Außenrippe interpoliert, also genau der Querschnitt des Kerns an dieser Stelle. Es lassen sich beliebig viele Teilrippen anlegen. Sehr hilfreich sind Teilrippen zum Beispiel beim Einbau von Steckungen in Styropor-Tragflächen.

- **+ Teilrippe hinzufügen** legt eine neue Teilrippe in der Segmentmitte an, mit je 15 % der Sehne Abstand zu Nasen- und Endleiste. **Aktive duplizieren** kopiert die aktive Teilrippe 10 mm weiter nach außen.
- Nur die aktive Teilrippe ist aufgeklappt. Ein Tipp auf die Kopfzeile aktiviert sie, ✕ löscht sie.
- Je Teilrippe: **Name (frei)**, **Segment**, **Lage ab Innenrippe**, **Abstand Nasenleiste**, **Abstand Endleiste**, **Länge** und **In DXF exportieren**. „Länge“ verschiebt die Hinterkante, der Abstand zur Nasenleiste bleibt.
- Die Pfeile ▲▼ in den Feldern ändern den Wert um 0,1 mm.
- Im Grundriss des Kerndesigns erscheint jede Teilrippe als gestrichelte grüne Linie, die aktive mit ihren Abständen zu Nasen- und Endleiste.

![Kerndesign – DXF Export mit Teilrippe](docs/paratwa/abb15.png)

*Abb. 15 – Menü „DXF Export“ mit der aktiven Teilrippe „Lagerung Steckung“ in Segment 2 (150 mm ab Innenrippe, Abstand Nasenleiste 0, Abstand Endleiste 115 mm, Länge 89 mm). Im Grundriss oben erscheint sie als grün gestrichelte Linie mit den Angaben Nase, L und Ende.*

## 9. Schneiden: Blockzuschnitt komplett und Abplanen

Im Reiter **Schneiden** gibt es im Bereich **Blockzuschnitt** neben Guillotine, Block ablängen und Block horizontal zwei weitere Menüs. Beide haben eine eigene Werkstoffwahl, aus der Abbrand, Heizung und Vorschub folgen, unabhängig von der übrigen Werkstoff-Zuordnung („wie G-Code-Quelle“ ist möglich). Zum Schneiden wird das Menü im Reiter „Schneiden“ als G-Code-Quelle gewählt und übernommen.

### 9.1 Blockzuschnitt komplett

Schneidet einen präzisen Quader ringsum in einem Zug aus einem größeren Block. Der Abbrand ist an allen Seiten ausgeglichen: Der Draht läuft um den halben Abbrand außerhalb der Sollkontur. Die Stirnseiten werden getrennt geschnitten, z. B. mit der Guillotine.

Einstellungen (Schritte 0,1 mm):

- **Abstand von vorne** – vordere X-Kante des fertigen Quaders ab dem Maschinen-Nullpunkt X0.
- **Abstand von unten** – untere Kante des fertigen Quaders ab Y0.
- **Länge X** und **Höhe Y** – fertige Maße des Quaders.
- **Vorschub**.

Ablauf:

1. Vom Nullpunkt hoch auf die untere Schnitthöhe.
2. Vorne unten einfahren, vorne senkrecht nach oben.
3. Oberseite waagrecht nach hinten, hinten senkrecht nach unten.
4. Unterseite waagrecht nach vorn – die Kontur ist geschlossen.
5. Im Schnittspalt zurück nach vorn und auf den Nullpunkt, Programmende ohne Pause.

### 9.2 Abplanen

Plant die Styrodur-Unterlage waagrecht ab, wenn sie Rillen von früheren Schnitten hat.

Einstellungen:

- **Länge X** – Länge der abzuplanenden Fläche ab dem Nullpunkt.
- **Tiefe unter Nullpunkt** – als positive Zahl; der Draht plant auf Y = −Tiefe.
- **Sicherheitsabstand** – Hub nach oben und Zugabe in X über die Länge hinaus.
- **Vorschub**.

Ablauf:

1. Um den Sicherheitsabstand hoch, im Eilgang in X auf Länge + Sicherheitsabstand.
2. Draht ein und aufheizen (Aufheizzeit des Werkstoffs).
3. Hinunter auf Y = −Tiefe, dann mit Schnittvorschub nach vorn bis X0.
4. Um den halben Abbrand nach unten, Draht aus.
5. Dort wird ein neuer Nullpunkt gesetzt (G10 L20). Er liegt damit auf der frisch abgeplanten Oberfläche.

## 10. Hinweise zur Herkunft

AI Foam Cut wurde von Manuel Heinisch entwickelt. Die Paratwa Edition erweitert es um die hier beschriebenen Funktionen; alle übrigen Funktionen sind im Original-Benutzerhandbuch beschrieben.
