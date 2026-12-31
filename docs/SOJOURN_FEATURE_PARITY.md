# Project Sojourn – Feature-Paritätsmatrix

## Review-Log (2026-12-21): Schmuggel und Zoll

Gemeinsame Verdachts-/Anomaliewahrscheinlichkeit für Spieler und die bestehenden
NPC-Schmuggler; physischer Scan bleibt die Voraussetzung für Beschlagnahmung.
Der Spieler-Verdacht sinkt beim regulären Tageswechsel. Frachtpapier-Ablehnung
und fehlende Credits bei diskreter Zahlung werden unmittelbar angezeigt.
Schutzgeld und anteilige Auszahlung verwenden dieselbe Berechnung.
Das Unterwelt-Angebot kann ohne Zahlung zurückgestellt werden; die Werftdetails
werden erst nach Zahlung angezeigt. Offene Zollkontrollen erhalten beim
Controller-Tick wieder ihr Pflichtfenster. Das optionale Aufschub-Flag nutzt
den bestehenden Career-Checkpoint. Nach Career-Laden werden illegale Verkäufe
wieder über den Schmuggel-Abrechnungsbeobachter erfasst; Handelskommissionen
bleiben erhalten. Kontrabande-Ersatzimporte fließen ausschließlich an vorhandene Piratenmärkte;
Produzenten werden bevorzugt. Bestehende Ersatzrate und Bilanz bleiben gleich.
Standortbezogener Schwarzmarktdruck entsteht aus tatsächlich verkaufter und
beschlagnahmter Kontrabande, klingt täglich ab und beeinflusst ausschließlich
illegale Marktpreise sowie Zollwahrscheinlichkeit. Die vollständige
langfristige Wirtschaftskalibrierung und echte NPC-Zollverfolgung sind offen.
Status bleibt konservativ teilweise bis zur integrierten Abnahme.

## Review-Log (2026-12-13): 3D-Enterkampf

**Keine Statusänderung** der bestehenden Feature-IDs. Die gemeinsame
Enterkampf-Ansicht erhält einen orthografischen WebGL-Renderer und
flüchtige Präsentationsereignisse. Bestehende Karten, KI, Sichtlinien,
Reaktionsfeuer und Kampfregeln bleiben autoritativ. Die beiden Workshop-Trooper werden pro Team aus `public/boarding/` geladen;
UAL-Clips, Revolver und bisherige Machete bleiben separate Assets.
Kampfwerte und Spielregeln bleiben unverändert. Browser-Abnahme steht aus.
Der vorhandene Menü-Soundtrack wird auch während des Enterkampfes abgespielt;
beim Verlassen wird die Boarding-Nutzung freigegeben. Menü und Enterkampf
teilen sich eine Audioinstanz, keine Änderung an Career-Saves.

## Review-Log (2026-12-12): Menü-Soundtrack (PR #490)

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Ein optionaler
lokaler Musikloop läuft über die Startmenüs hinweg und wird bei Kampagnen-
und PvP-Kampfstart ausgeblendet. Die vorhandene Audio-Loop- und Fade-Logik
wird gemeinsam genutzt. `audio.background_music` bleibt teilweise umgesetzt,
da der Titel optional ist und die Menü-Musik nicht im Spiel weiterläuft.
Umgebungs- und Triebwerksgeräusche sowie Career-Saves bleiben unverändert.
Die tatsächliche Audioabnahme mit lokal installierter OGG-Datei steht aus.

## Review-Log (2026-12-11): Spielersalvager II und III (PR #477)

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Zwei Originalsprites
ersetzen beziehungsweise erweitern den gemeinsamen Spielerkatalog.
Die bisherige Salvager-II-ID bleibt erhalten; Salvager III ist ein neuer
Spielerrumpf für Kampagne und PvP. Hardpoints, Schild- und Rumpfgeometrie
sind an die jeweiligen Sprites angepasst. Die bestehenden Klassenwerte,
Waffenfamilien, NPC-Definitionen und Speicherautoritäten bleiben erhalten.
Asset-, Katalog-, Waffen- und Editor-Regressionen prüfen die Definitionen.
Die visuelle Abnahme im laufenden Spiel steht noch aus.

## Review-Log (2026-12-11): Dynamische Detailkarten-Beleuchtung (PR #474)

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Die optionale
Beleuchtung nutzt gemeinsame Detailkarten- und Kampf-Renderpfade für
Scheinwerfer, RCS- und Triebwerksreflexe. Scheinwerfer-Hardpoints sind
statische Asset-Daten. Weiche Lichtkanten und lokale Asteroidenreflexe
sind reine Darstellung. Die klassische Darstellung bleibt der Standard;
bei deaktiviertem Feature entfallen die zusätzlichen Lichtberechnungen.
Navigation, Flugphysik, Sensoren, Waffen, Ressourcen, Wirtschaft und
Career-Save-Schema bleiben unverändert. Regressionen prüfen Hardpoints,
Lichtabfall, Nachleuchten, klassische Darstellung und Szenenparität.
Die visuelle Abnahme im Spiel bleibt offen.

## Review-Log (2026-12-11): Schiffsgeometrie (PR #470)

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Spieler, NPCs,
Feldkampf und Sternkarte verwenden gemeinsame kalibrierte Asset- und
Hardpoint-Maßstäbe; die Sternkarte behält ihre symbolische Darstellung.
Schildkontakt, unabhängige Rumpfellipse und Kollisionsmasse werden aus
statischen Schiffsdefinitionen abgeleitet. Greifhaken und Sammelpunkte
sind getrennt von Traktorstrahlern editierbar. Die vorhandenen
Ressourcen- und Kampfautoritäten, Flugparameter und Save-Version
bleiben bestehen. Regressionen prüfen die aktualisierten Kontaktgrenzen,
Boarding, sichtbare Asset-Breiten, Sammelziele und Renderparität.
Die integrierte Abnahme erfolgt mit dem vorhandenen 3-Tage-Wirtschaftstest;
keine Änderung der Wirtschaftsregeln oder der Erfolgskriterien.

## Review-Log (2026-12-08): Asteroidenüberlappung

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Der gemeinsame
Mining-/PvP-Feldgenerator prüft die visuellen Radien bei der Platzierung.
IDs, Rohstoffvorkommen, Anzahl und Massen bleiben erhalten. Natürliche
Asteroidenkontakte verwenden die konservative sichtbare Außenkontur.
Der gemeinsame Feldsolver korrigiert Kettenkontakte in höchstens drei
Durchläufen; zusätzliche Durchläufe erzeugen keine weiteren Rückstöße.
Schildkontakt, Navigation, Projektilgeometrie und Schadensformel bleiben
unverändert. Regressionen prüfen deterministische Platzierung und
Kettenkontakte. Die visuelle und langfristige Abnahme steht aus.

## Review-Log (2026-12-08): Perspektivische Bildkomposition (PR #454)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Der 3D-Modus erhält perspektivische Skalierung und Tiefensortierung,
einen deterministischen räumlichen Sternenhintergrund, perspektivisch
projizierte bestehende Gefahrenatlanten mit weichen roten Nebelloben,
hellere Nachtseiten und differenzierte Orbitlinien. Die Planetenmaterialien
bleiben feste GPU-Texturen. Weltkoordinaten, sichere Anflugbereiche,
Kontakt-IDs, Simulation und 2D-Renderpfade bleiben erhalten.

## Review-Log (2026-12-08): Feldkampf, Drohnen und Minen (PR #456)

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Hauptdrohnen
sind in Mining- und Bergungsfeldern mit vorhandener NPC-ID auswählbar.
Der native Kampf übernimmt die reale Zielpose und Geschwindigkeit.
Schildtreffer zeigen ausschließlich Feldeffekte; die beiden Möbius-
Feldpfade bleiben erhalten. Hüllenschadeneffekte benötigen Hüllenschaden.
Minen skalieren proportional zum Kartenzoom und schweben rein visuell.
Die gemeinsame Kollisionsschadensformel verwendet Masseverhältnis und
normale Aufprallgeschwindigkeit, ohne die Impulsphysik zu ändern.
Die vorhandene Behandlung unbeteiligter NPCs bleibt unverändert.
Keine neue Speicherautorität oder Save-Version. Die Regressionen prüfen
Zielbewegung, Schildtreffer, Minensichtbarkeit und Massenskalierung.

## Review-Log (2026-12-07): Sphärische GPU-Texturen (PR #454)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Der 3D-Renderer erzeugt feste Materialkarten und separate Wolkenmasken
abschnittsweise aus dem bestehenden prozeduralen Materialrezept. Die
laufende Darstellung verwendet Texturabtastung statt wiederholter
Oberflächen-Noise-Berechnung. Beleuchtung, Wasserreflexe, Atmosphäre
und Rotation bleiben dynamisch. Bis zur ersten vollständigen Textur
bleibt die bisherige physische Planetenansicht als Ersatz sichtbar.
Keine LOD-Stufen, unveränderte Weltpositionen und Navigation.

## Review-Log (2026-12-07): GPU-Budget und Grafikcache (PR #454)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Nur in der 3D-Ansicht begrenzen ein geschätztes GPU-Zeitbudget und
LRU-Rastercaches die Rendering-Last. Die Oberflächenberechnung behält
alle bisherigen Noise-Oktaven, Biome und Effekte. Spieler und NPCs
verwenden einen gemeinsamen Cache für beleuchtete Schiffssprites;
Lichtwinkel werden in Zwei-Grad-Intervalle gerundet. Weltpositionen,
Hardpoints, Eingaben und Simulation bleiben unverändert. Kein LOD.

## Review-Log (2026-12-07): 3D-Sternkarte – Renderbudget und Caches

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Nur der 3D-Renderer nutzt gebündelte WebGL-Atlas-Transfers, adaptive
Renderauflösung und Aktualisierungsfrequenzen, Sichtbarkeitsprüfungen
und Caches für Stationen und Hintergrund. Die vollen Oberflächen-Shader
und alle Kartenobjekte bleiben erhalten; keine neuen LOD-Stufen.
Alle Kontakt-IDs und Trefferflächen bleiben bei Culling erhalten.
Die Performance-Anzeige misst CPU-Framezeit und optional GPU-Chargenzeit.
Beide 2D-Renderpfade und die Simulation bleiben unverändert.

## Review-Log (2026-12-07): Räumliche Sternkartenobjekte (PR #455)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Stationen, Depots, Ringe, Asteroiden und Wracks verwenden die vorhandenen
Layouts, Positionen, Größen und Seeds. Die Höhen und Sprite-Schichten
sind nur visuell; Navigation, Auswahl und Spielstände bleiben gleich.
Die räumliche Projektion und Asset-Identität werden getestet.
Spieler und NPCs verwenden dieselbe visuelle Rumpftiefe, ohne die
Sprite-Pivots und Hardpoints zu verschieben. Touch-Gesten und Auswahl
nutzen die bestehende Steuerung; außerhalb des Viewports entfällt
unnötiges Schiffsrendering. Keine Änderung der Spiellogik.

## Review-Log (2026-12-07): Experimentelle 3D-Sternkarte (PR #454)

**Keine Statusänderung** der 241 Voidbound-Feature-IDs. Die neue
Ansicht nutzt dieselben Weltobjekte, Biome, Größen, Gefahrenregionen,
Schiffs- und Navigationsdaten sowie dieselben Auswahl- und Kartenaktionen.
Die beiden bisherigen Ansichten bleiben verfügbar. Kamera, GPU-Shader
und grafische Caches sind flüchtige Präsentationszustände. Die
Regressionen prüfen die Kartenparität, den erweiterten Zoom und die
Auswahl überlappender Kontakte. Die visuelle Browserabnahme bleibt offen.

## Review-Log (2026-12-07): Materialbergung und Mehrfachauswahl (PR #449)

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Alle verfügbaren
Materialien eines analysierten Wracks sind vorausgewählt und einzeln
abwählbar. Ausgewählte Ressourcen werden mit unveränderter Zyklusdauer
nacheinander geborgen; abgewählte Bestände bleiben erhalten. Externe
Materialbergung bleibt auch nach einer Niederlage im Enterkampf möglich.
Besondere Schiffsmodule erfordern weiterhin gesicherte Decks; Verluste
und Verteidigerzustand bleiben erhalten. Keine Änderung des Save-Schemas.
Regressionstests prüfen die Auswahl, die tatsächliche Materialentnahme
und die weiterhin geschützte Komponentenbergung.

## Review-Log: NPC-Sammelfracht und Zusatzhandel

**Keine Statusänderung** der 241 Voidbound-Feature-IDs. Frachter bewerten
bekannte Ziele anhand kombinierter Warenladungen ohne das bisherige
32-Einheiten-Limit. Miner und Bergungsschiffe nutzen bei bereits gewählten
Verkaufsreisen freien normalen Frachtraum für legalen Zusatzhandel.
Kapital, Bestand und finanzierbare Treibstoffroute bleiben verbindlich.
Die bestehende Nebenhandelsroute zum Arbeitsgebiet bleibt erhalten.
Zielgebundene Ladungsabsicht wird im vorhandenen NPC-Checkpoint gespeichert.
Keine vollständige Mehrstopp- oder Marktpreisprognose.

## Review-Log (2026-12-05): Cinematic View (PR #439)

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Sojourn ergänzt
den gemeinsamen nativen Kampf-Renderer um einen optionalen Kinomodus
mit automatischer Ereignisregie, manueller Schiffsverfolgung, Drehung,
einstellbaren Wechselintervallen und einem flüchtigen Zeitlupen-Replay.
Die ursprüngliche taktische Kamera und HUD-Einstellungen werden beim
Verlassen wiederhergestellt. Kampfphysik, Waffen, Ausrüstung, Navigation
und Career-Speicherzustand bleiben unverändert. Die visuellen Drohnen-
und Architekturregressionen bleiben unverändert verbindlich. Die
visuelle Abnahme im Browser steht noch aus.

## Review-Log (2026-12-05): Schildregeneration im Gefecht

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Native Duelle und Flottenkämpfe laden Schilde nicht auf; die lokalen Career-Schiffssysteme sperren Regeneration während der Kampfautorität. Freiflug behält die bisherige Regenerationsrate, Ingenieurboni und Kollisionssperren. Regressionstests für Duell, Flotte und Freiflug ergänzen den Review.

## Review-Log (2026-12-05): Ortsgebundene Hüllenschäden

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Sojourn ergänzt schiffslokale Brandspuren, Rauch, Feuer und kurzlebige Trümmer über den gemeinsamen Kampfrenderer. Waffentreffer behalten Einschlagseite und Längsdrittel; die deterministische Tiefenverteilung beträgt 50/30/20. Brandspuren und Feuer werden an der originalen Sprite-Alpha begrenzt; die Kampfphysik bleibt unverändert. Der bestehende Schiffsbetriebszustand speichert die Marken des Spielerschiffs; lokale Felder übernehmen sie, Reparaturen entfernen sie. Keine neue Voidbound-Feature-ID. NPC-Persistenz über getrennte Gefechte ist noch offen.

**Snapshot:** 2026-10-06  
**Historischer Referenzstand (Voidbound):** `830ff178cb94eec1da7ded77888a922f51af944c`  
**Project Sojourn baseline:** `a19a3e8c4818aa9aef5bc17cd9030937e657a379`

## Zweck

Diese Datei ist die dauerhafte Entscheidungs- und Portierungsbasis für den Funktionsumfang von Voidbound.
Grundlage ist der autoritative Voidbound-Katalog `tests/feature-catalog.cjs` / `tests/FEATURE_MATRIX.md`:
**241 katalogisierte Features in 27 Bereichen; 117/117 Voidbound-Runtime-Dateien sind diesem Katalog zugeordnet.**

Die Sojourn-Bewertung ist absichtlich konservativ:

- **✅ Umgesetzt** – äquivalentes Kernverhalten ist auf Sojourn `main` vorhanden.
- **🟨 Teilweise** – Unterbau oder Teilverhalten existiert, aber nicht die vollständige Voidbound-Funktion.
- **⬜ Offen** – kein vollständiges Äquivalent auf Sojourn `main`.
- **🔁 Bewusst anders** – Architekturziel wird in Sojourn absichtlich anders gelöst.

„Offen“ bedeutet nicht automatisch „muss portiert werden“. In **Entscheidung** wird später pro Feature `übernehmen`, `ändern`, `verwerfen` oder `später` festgelegt.

## Verbindliche Merge-Regel

**Jeder Pull Request gegen `main`, der `src/`, `tests/` oder `resources/` verändert, muss diese Datei ebenfalls prüfen und verändern.**

Dabei gilt:

1. Prüfen, welche Voidbound-Feature-IDs vom PR betroffen sind.
2. Status und Sojourn-Bewertung anpassen, wenn sich die Parität geändert hat.
3. Wenn sich kein Feature-Status ändert, im Review-Log ausdrücklich `keine Statusänderung` dokumentieren.
4. Neue Sojourn-Features, die kein Voidbound-Gegenstück haben, werden im Review-Log genannt; die 241 Voidbound-IDs bleiben unverändert.
5. Erst danach darf der PR gemergt werden.

Automatisiert wird das durch `scripts/check-feature-parity.cjs` und `tests/quality/feature-parity.test.cjs`. Der normale `npm test`-/`npm run check`-Lauf erkennt auf Feature-Branches den Diff zu `main` und schlägt fehl, wenn `src/`, `tests/` oder `resources/` geändert wurden, diese Matrix aber unverändert blieb. Zusätzlich validiert der Test 241 eindeutige Feature-IDs und die erlaubten Status-/Entscheidungswerte.

## Gesamtstatus

| Status            |  Anzahl |
| ----------------- | ------: |
| ✅ Umgesetzt      |      60 |
| 🟨 Teilweise      |      73 |
| ⬜ Offen          |     105 |
| 🔁 Bewusst anders |       3 |
| **Gesamt**        | **241** |

## Status nach Bereich

| Bereich    | ✅ Umgesetzt | 🟨 Teilweise | ⬜ Offen | 🔁 Bewusst anders | Gesamt |
| ---------- | -----------: | -----------: | -------: | ----------------: | -----: |
| runtime    |            1 |            3 |        1 |                 1 |      6 |
| character  |            4 |            1 |        3 |                 0 |      8 |
| prologue   |            0 |            0 |        6 |                 0 |      6 |
| dialogue   |            0 |            0 |        1 |                 0 |      1 |
| world      |            2 |            0 |        1 |                 0 |      3 |
| map        |            2 |            4 |        3 |                 0 |      9 |
| travel     |            3 |            3 |        3 |                 0 |      9 |
| settings   |            0 |            0 |        2 |                 0 |      2 |
| ui         |            2 |            2 |        8 |                 1 |     13 |
| smuggling  |            3 |            6 |        3 |                 0 |     12 |
| trade      |           10 |           12 |        5 |                 0 |     27 |
| npc        |            7 |           10 |        5 |                 0 |     22 |
| salvage    |            0 |            1 |        0 |                 0 |      1 |
| ship       |            7 |            4 |        6 |                 0 |     17 |
| equipment  |            0 |            0 |        4 |                 0 |      4 |
| crew       |            4 |            8 |       11 |                 0 |     23 |
| operations |            5 |            7 |        7 |                 0 |     19 |
| patrol     |            1 |            2 |        4 |                 0 |      7 |
| customs    |            6 |            3 |        1 |                 0 |     10 |
| combat     |            2 |            1 |       10 |                 1 |     14 |
| boarding   |            1 |            5 |        0 |                 0 |      6 |
| save       |            0 |            0 |        5 |                 0 |      5 |
| audio      |            0 |            1 |        1 |                 0 |      2 |
| banner     |            0 |            0 |        4 |                 0 |      4 |
| factions   |            0 |            0 |        1 |                 0 |      1 |
| pirate     |            0 |            0 |        1 |                 0 |      1 |
| campaign   |            0 |            0 |        9 |                 0 |      9 |

## Aktuell wichtigste Lücken / Entscheidungsblöcke

1. **NPC-Verhalten und Ökonomie-Reife:** Denk-/Liegezeiten, unvollständige Marktkenntnis, Kapital-Sinks, Population-Recovery und Piraten-/Risikoökologie.
2. **Save/Persistence:** Autosave, Export/Import, Schema, Rollback und persistente Karriere.
3. **Crew-Tiefe:** Beziehungen, Gespräche, Moralentscheidungen, Storys, Abgänge und Heilungsloop.
4. **Ship Combat:** vollständiger taktischer/strategischer Schiffskampf.
5. **Smuggling / Customs / Factions / Patrol:** großer noch offener Designblock.
6. **Campaign / Character / Prologues:** als Sojourn-eigene Systeme neu entwerfen statt Inhalte 1:1 zu kopieren.
7. **Mining Depth:** Claims, Prospecting-Seams, Deep Inclusions und Claim-Tactics.
8. **Salvage Depth:** Distress-Rescue, Relics, Boarding-Wreck-Integration und Progression.

## Review-Log (PR #311: Märkte; PR #312: Ressourcen-Pools; keine Statusänderung)

- 2026-12-06 · Organischer Gefahrennebel: `map.curated_progression_regions` und `map.player_relative_danger_overlay` geprüft; keine Statusänderung. Die ortsbezogenen visuellen Farbkerne entfallen zugunsten der ursprünglichen organischen Korridore. Depotmarker, feste Gefahrengeometrie, Navigation und Career-Save bleiben unverändert.

- 2026-12-01 · Folge zu PR #417 – offene Diebstahlsbeweise im gemeinsamen Rechtsregister: tatsächliche Entnahmen ohne sofortige Forderung, persistente Vorfall-ID und ursprünglicher Gläubiger, einmalige Bestätigung über die bestehende Entschädigung. Keine Statusänderung der 241 Voidbound-Feature-IDs; bestehende Save-Version bleibt lesbar. Lokale und Hintergrundfelder bestätigen offene Vorfälle erst bei einer physischen Sichtprüfung desselben Rumpfs. Eigentümersensorik nutzt die bestehenden Modul-, Energie- und Crewwerte. Verweigerte NPC-Forderungen können native NPC-Gefechte auslösen; keine separate Kampfsimulation.

- 2026-12-01 · PR #419 – Sichtbarkeit von Frachtaufträgen: **keine Statusänderung** der 241 Voidbound-Feature-IDs. Review der schiffsrollenbezogenen Auftragsansicht, Weltereignisse, Notrufklassifikation und Sternkartenmarkierungen: Der Frachter öffnet den Frachtbereich direkt, zeigt Angebotszahlen und priorisiert Notsignale sowie lokale Angebote; Abholorte und aktive Lieferziele werden aus dem vorhandenen Freight-Checkpoint abgeleitet. Keine Änderung der Warenbilanz, Auftragsregeln, NPC-Logik oder des Save-Schemas. Regressionstests prüfen die Angebotserzeugung an realen Sektormärkten, die Auftragsanzeige und die Relevanz von Frachtnotrufen; der Browser-Neustarttest prüft reale Angebote in neuer Karriere. Die bestehende Voidbound-Paritätsbewertung bleibt unverändert.

- 2026-11-30 · PR #420 – Gefahrennebel an festen Locations: `map.curated_progression_regions` und `map.player_relative_danger_overlay` geprüft; **keine Statusänderung** der 241 Voidbound-Feature-IDs. Die rein visuelle Korrektur nutzt die bestehende organische Nebeldichte und die feste Gefahrenstufe sowie Symbolgröße sämtlicher 56 Orte. Weiche Übergänge und Farbpalette bleiben erhalten. Die feste Gefahrengeometrie, Routenplanung, NPC-Logik, Wirtschaftsmechanik und Career-Save-Daten bleiben unverändert. Der Regressionstest prüft die Farbe an allen festen Orten einschließlich ihrer Symbolränder. Beide Paritäts-IDs bleiben teilweise umgesetzt.

- PR #417 CI-Korrektur: Formatierung und Callback-Typen bereinigt; verbleibende zwei Formatabweichungen korrigiert; keine Statusänderung.

- Wrackkonzessionen: physischer Fremdzugriff für Spieler und NPCs möglich; nur tatsächlich geborgene Materialien bzw. Komponenten erzeugen bei Sichtkontakt eine wertabhängige Forderung. Gemeinsames Rechtsregister, Entschädigungsfaktor und NPC-Zahlungs-/Fahndungslogik wie Mining. Kein neues Save-Schema. Die nachträgliche Beweisführung außerhalb des Sichtkontakts bleibt ein separater Schritt; keine pauschale Statusänderung der 241 Voidbound-IDs.

- Physischer Ressourcenkreislauf: optionale persistente Bestands- und Puffertransaktionen als Grundlage; Weltintegration noch offen. Keine Statusänderung.

- Wracks zerstörter Schiffe bleiben für Spieler und NPCs ohne Konzession bergbar. Keine Statusänderung.
- Die gemeinsame Kampfanzeige erlaubt in Duellen, FleetCombat und Kampagne einzeln schaltbare Schiffsbeschriftungen, Waffenstatistiken und eine Spielerschiffmarkierung. Keine Statusänderung.
- Minen- und Bergungsfelder staffeln die Sicherheitsdrohnen nach Gefahrenstufe. Ersatzdrohnen kommen nach drei Minuten vom Kartenrand. Kampfwracks bleiben für Kollisionen aktiv, bis sie leer sind oder zehn Minuten verstrichen sind. Keine Statusänderung.
- Sicherheitsdrohnen können einen sichtbaren Piraten innerhalb ihres Sensorbereichs abfangen. Keine Statusänderung.
- FleetCombat und Kampagne übernehmen zerstörte Schiffe direkt als Wracks in der Feldwelt, inklusive Größe und Drehung. Feldgefechte zeigen dieselben Autokanonen-Salven wie die direkte Kampfansicht. Keine Statusänderung.

| 2026-11-17 | PR #329: Treibstoff-Routenplanung – unerreichbare Tankstopps | **Keine Statusänderung** der 241 Voidbound-Feature-IDs. Eine Luftlinien-Untergrenze zwischen tatsächlichen Orbitalpositionen verwirft sicher unerreichbare Teilstrecken, bevor der Gefahrzonen-Pathfinder aufgerufen wird. Erreichbare Routen, Tankreserven und Spielregeln bleiben unverändert; keine Save/Load-Schema-Änderung. |

| 2026-11-17 | Karteninteraktion und Render-Performance | **Keine Statusänderung** der Voidbound-Feature-IDs. Schiff-/NPC-Simulation bleibt voll getaktet; Stern-/Mining-/Bergungs-/Kampf-Darstellungen werden begrenzt, statische Berichte zwischengespeichert und wiederholte Treibstoff-Teilrouten innerhalb einer Suche wiederverwendet. Auftragsschaltfläche erscheint nur in strategischer Sternkarte und Hafen, nicht in lokalen Arbeits- oder Kampfgebieten. Keine Save-Schema-Änderung. |

| 2026-11-17 | Echte Weltereignisse, Schiffsrelevanz, persistente Filter | **Keine Statusänderung** der 241 Voidbound-IDs. Darstellung bereits erzeugter Handelslagen, Konzessionen, Patrouillenaktivitäten und Blockaden, ohne Fake-Aufträge oder Informationsleck zu nicht sichtbaren Korsaren. Schiffsrollen-basierte Vorauswahl und Relevanzsortierung, Checkboxen und Dropdown bleiben während der UI-Ticks stabil. Keine Änderung an Wirtschaftslogik, Einsatzregeln oder Save-Schema. |

| 2026-11-16 | Korrektur vermeintlicher Notsignale | **Keine Statusänderung** an den 241 Voidbound-Features. Missionsfähige normale Planeten, Monde und Stationen werden nicht länger als aktive Notsignale gelistet. Nur echte dynamische Notfälle (Wrackkontakt mit Missionsereignis) erscheinen als Notsignal; bestehende Wrackfelder weiterhin als Bergung. Keine Änderung an Auftrags- oder Simulationslogik. |

| 2026-11-16 | Sternkarten-Eventfilter und Farbleisten | **Keine Statusänderung** der 241 Voidbound-Features. Sojourn-UI zeigt echte Bergungs- und Notsignale als farblich codierte Listeneinträge, bietet Checkboxfilter plus Kampagnenjournal-Schalter, eine Schiffsrollen-Vorauswahl und Entfernung-/Gefahr-/Namenssortierung. Filter werden ausschließlich als lokale UI-Präferenzen gehalten; keine Änderung von Events, Missionslogik, Simulation oder Career-Save. |

| 2026-11-16 | Schiffsrollen und Wrackansprüche (Folge-PR nach #323) | **Neue Sojourn-Funktion; keine Statusänderung** der 241 Voidbound-IDs. Auftragsbereiche hängen von der aktiven Schiffshülle ab; NPC-Miner, NPC-Bergung und NPC-Patrouillen berücksichtigen die tatsächliche Schiffsklasse. Beanspruchte Wracks erhalten einen Eigentümer und eine Ablaufzeit; Registrierungen und Feldzustände werden als optionale Erweiterung der Career-Claims gespeichert, ohne einen neuen Slot anzulegen. Die Sternkarten-HUDs und Formularspalten wurden getrennt angeordnet. |

| 2026-11-16 | PR #323 – Auftragsfenster und Bestätigungsdialoge | keine Statusänderung der 241 Voidbound-Feature-IDs. Ausschließlich UI: Auftragszugang oben rechts auf der Sternkarte, besser lesbare Blockade- und Patrouillenhinweise, optimierte Tabs und responsive Darstellung. Browser-Bestätigungen für Career-Laden und Rückkehr ins Hauptmenü werden durch die vorhandene Systemkonsole ersetzt. Unverändert bleiben Game-/Economy-Services, NPCs, Operationen, Career-Save-Format und Restore-Ablauf; Eventpositionierung und Filter werden separat geplant. |

| 2026-11-14 | Issue #300 / PR #310 – lokale Miner-Checkpoints | Keine Statusänderung der 241 Paritäts-IDs. Lokale Minerschiffe können Scan-/Abbauphasen und Ereigniscontroller inklusive deterministischer Zufallsfolge in neue Dienste übernehmen. Erzreserven und Fracht bleiben ihren bisherigen Autoritäten zugeordnet; alle drei sind noch nicht atomar mit dem vollständigen Career-Save verbunden. Keine Save/Load-UI. |

| 2026-11-14 | Issue #300 – Sicherheitsdrohnen-Snapshot | Keine Statusänderung der 241 Paritäts-IDs. Drohnenposition, Patrouillen-Wegpunkt, Betriebszustand und bereits erkannte Kontakte können versioniert erfasst und in neue Drohneninstanzen übernommen werden. Noch kein vollständiger Karriererestore oder Save/Load-UI. |

| 2026-11-14 | Issue #300 – lokale Piraten-Checkpoint-Instanzen | Keine Statusänderung der 241 Paritäts-IDs. Lokale Piratenpositionen, Geschwindigkeit, Kampfwartestatus und Rückkehrpositionen sind nun als gesonderter validierter Checkpoint für neue Instanzen vorbereitet. Noch keine Karriere-Gesamtspeicherung, lokalen Miner- oder Drohnen-Checkpoints und keine UI-Freischaltung. |

| 2026-11-14 | Issue #300 – NPC-Populationsfonds | Keine Statusänderung der 241 Paritäts-IDs. Der Versicherungsfonds und die Ersatzschiff-Zählung werden nun als eigenständige versionierte NPC-Nebenregister erfasst und in einem frischen Dienst vorbereitet. Ersatztermine bleiben am NPC-Sektorstatus; vollständige Wirtschafts-/Karrierespeicherung und UI fehlen weiter. |

| 2026-11-14 | Issue #300 / NPC-Sektor-Checkpoint | Keine Statusänderung der 241 Paritäts-IDs. Ein isolierter NPC-Snapshot sichert sektorweite NPC-Objekte mit Handelsladung, Routenfortschritt, Treibstoff und Kampfbeteiligung und validiert Verweise vor einer neuen Instanz. Markt, Population, lokale Minerschiffe, Piraten und Drohnen sind noch nicht atomar gekoppelt. Deshalb weiterhin keine vollständige Career-Persistenz. |

| 2026-11-14 | Issue #300 / PR #305 – Navigations-Checkpoint | Keine Statusänderung der 241 Paritäts-IDs. Ein versionierter Navigations-Checkpoint erfasst laufende Spielerflüge, Routenfortschritt, Geschwindigkeit, Verfolgung und Kartenbindung und kann die Navigation in einer frischen Serviceinstanz vorbereiten. Die vollständige Karriere einschließlich NPCs, Wirtschaft, Kampf und UI wird weiterhin nicht gespeichert oder geladen; daher bleibt Save/Persistence offen. |

| 2026-11-14 | Issue #300 / PR 3 – Career-Save-Fundament | Keine Statusänderung der 241 Paritäts-IDs. Eine versionierte, atomare und auf Vollständigkeit geprüfte Career-Save-Hülle verhindert die irrtümliche Speicherung nur einzelner Dienste. Der erste echte Adapter erfasst Rechts- und Konzessionsregister zusammen mit den Erzbeständen aller persistenten Asteroidenfelder und bereitet das Laden in neue Register vor. Noch **kein** benutzbarer vollständiger Spielstand und daher bewusst noch keine UI-Freischaltung; fehlende Pflichtadapter in `docs/CAREER_PERSISTENCE.md`. |

| 2026-11-13 | Asteroidengebundene Mining-Konzessionen, Ersatz der gebietsweiten Sonderlogik | Der in PR #290 neu erfundene MiningConcessionService und seine automatischen 10%-Gebietsgebühren wurden aus dem aktiven Wirtschaftssystem entfernt. Förderrechte werden jetzt nur auf einen tatsächlich vollständig gescannten einzelnen Asteroiden erhoben, und der Eigentümer des Asteroiden wird direkt im lokalen Mining-Panel angezeigt. Derselbe Feld-Seed und Restmengen-/Scanstatus gelten bei erneuter Anreise; NPC-Miner können wertvolle Asteroiden registrieren und nicht eigene Vorkommen fördern, wobei erkannter Fremdabbau einen dokumentierten Konflikt anlegt. **Noch nicht vollständig Voidbound-paritätisch:** aktive Schadensersatz-/Kampfentscheidungen, Sensor-Gegenmaßnahmen, vorgetäuschte Abflüge und persistente Savegames sind in diesem Branch noch offen. Die 241 Statuswerte werden deshalb nicht pauschal angehoben. |

| 2026-11-13 | Roter Sternkartennebel und scrollende Charaktererstellung | Kleine UI-Nachbesserung nach Browser-Screenshots: Das rote Ambient-Gradient auf der Sternkarte erhält eine moderat stärkere, weiterhin vollständig bildschirmfüllende Transparenz (ohne zusätzliche Rotkreise, geänderte Zonenränder oder Gameplay-Eingriffe). Im Charaktereditor wird die dunkle Hintergrundüberlagerung an den Viewport gebunden, damit sie bei innerhalb des Editors scrollendem Formular nicht nach einer Bildschirmhöhe endet. Die beiden Darstellungsfehler sind durch UI-Quelltests abgesichert. Keine Änderungen an Voidbound-Featureparität, Navigations-/Piratenlogik oder den 241 Katalogstatuswerten. |

| 2026-11-13 | PR #296 · Organischer Gefahrennebel ohne Kartengrenzen | Direkter Vergleich mit `voidbound/map3d.js` (`drawDangerCloudLobe`, `drawDangerOverlay`) und Nachprüfung von `map.curated_progression_regions` und `map.player_relative_danger_overlay`: Die vorherige Sojourn-Überlagerung kolorierte jedes Rasterpixel mit exakt einer Kategorie, verdunkelte explizite rote Piratengebiete nochmals und endete hart an den technischen Weltgrenzen. Der rote Grundnebel deckt nun den gesamten sichtbaren Canvas ab; Grün/Gelb werden als weich ineinander übergehende, langsam verzerrte Wolkenfelder über dieselben festen Region-Lobes und Korridor-Geometrien interpoliert. Rote Piratentaschen schneiden die anderen Farben weich aus, ohne ein zweites dunkles Rot aufzutragen. Der einmal erzeugte Nebelatlas reicht weit über die Weltgrenzen hinaus, und die Regionsgrenzen werden beim Sampling räumlich vorgefiltert. **Reine Darstellungskorrektur**: Keine Änderung an Gefahrenstufen, Navigation, NPCs, Gegnern oder Wirtschaft; 241 Paritätsstatuswerte bleiben unverändert. |

| 2026-11-13 | PR #295 · Kuratierte Korridorgefahr nach Voidbound-Vergleich | Nachprüfung von `map.curated_progression_regions`, `map.player_relative_danger_overlay`, `travel.route_profiles` und `npc.travel_corsair_risk`: Die überdimensionierten unabhängigen Kreisfelder wurden durch feste elliptische Gefahrenräume mit realen, durchgängigen Grün-/Gelb-Korridoren und roten Piraten-Sperrgebieten ersetzt, an Voidbounds Wolken-/Transitmethode angelehnt. Die Weltflächen werden auf etwa je ein Drittel pro Band kuratiert, und UI, Spieler-/NPC-Routen sowie Piratengebietsauswertung verwenden dieselbe statische Geometrie. Der Wegfinder nutzt echte Korridorpunkte, gewichtet rote Abschnitte weiter je Routenprofil und beschränkt sichere Umwege, sodass ein roter Abschnitt bei andernfalls übermäßigem Umweg passierbar bleibt. Das Raster der Überlagerung ist gecacht, die Farben und Zonen lassen sich weiterhin filtern. Die 241 Katalogstatuswerte werden durch diese gezielte Kartenverbesserung **nicht automatisch** pauschal hochgestuft; insbesondere bleibt die Handelspreis-Kopplung an Gefahrenzonen außerhalb des Umfangs dieses PR. |

| 2026-11-13 | PR #293 · Gefahrenregionen und Korsarenklassen | Nachprüfung der Voidbound-Punkte `map.player_relative_danger_overlay`, `map.curated_progression_regions`, `travel.route_profiles`, `travel.fuel_cost`, `npc.personal_route_planning`, `npc.travel_corsair_risk`: **keine automatische Statusanhebung aller 241 Feature-IDs**. Sojourn erweitert die bereits festen grünen/gelben/roten Zonen um drei tatsächlich unterschiedlich große, ausgerüstete Korsarenrümpfe (60/80/120 m) und bevorzugt leichte Raider überall, Reaver ab Gefahr 2 und Marauder ab Gefahr 3. Es gibt keine Spieler-Level-Skalierung. Zivile Häfen in sicheren Zonen erhalten sichtbare feste Anflug-Sicherheitsbereiche, in denen passive Überfälle unterbleiben. Die Sternkarte zeigt neben der dauerhaften Grundgefahr eine qualitative, schiffs- und crewabhängige Risikoanzeige mit verfügbarer Treibstoffroute, Ankunftsreserve und ungefährer Flugdauer. Unterwegs befindliche zivile NPCs prüfen Änderungen der realen Piraten-/Patrouillenlage in begrenzten Zeitabständen und ändern nur bei deutlichem Sicherheitsgewinn sowie ausreichendem Resttreibstoff den Kurs. Keine Behauptung einer vollständigen 1:1-Parität: exklusive Piratenartworks, vollständige Voidbound-Ereignisvarianten und eine probabilistisch kalibrierte Überfallquote sind nicht Bestandteil von PR #293. |

| 2026-11-13 | PR #291 · Sichtbare Gefahrenzonen, dynamische Routenwahl und Besatzungs-Ausweichmanöver | Voidbound-Funktionen `map.player_relative_danger_overlay`, `map.curated_progression_regions`, `travel.route_profiles`, `travel.fuel_cost`, `npc.personal_route_planning` und `npc.travel_corsair_risk` geprüft: **keine Statusänderung** der 241 Katalog-IDs. Die Sojourn-Sternkarte zeigt nun die unveränderlichen Welt-Gefahrenregionen grün/gelb/rot mit separaten Sichtbarkeitsschaltern, aber noch **keine persönliche** Gefahrenfärbung abhängig von Schiff oder Crew. Der Spieler kann Schnell/Ausgewogen/Sicher wählen; Vorschau, Treibstoffetappen und tatsächlicher Flug beziehen das Profil ein. Bewegte reale Piraten- und Patrouillenkontakte beeinflussen die Routenbewertung sowie wirtschaftliche NPC-Routen; das Grund-Gefahrenlevel der Orte bleibt unverändert. Auf neuer Bedrohung ist eine begrenzte Umplanung einer laufenden Spielerroute möglich, ohne zusätzlichen synthetischen Treibstoffverbrauch. In Asteroidenfeldern prognostiziert der lokale Autopilot bewegte Hindernisse: Sensorstation und Steuermann würfeln separat anhand der vorhandenen Crew-Station-Skills; nur bei beiden Erfolgen wird die betroffene Teilstrecke angepasst. Die bisherige 5-Sekunden-Lang- und Nahscanlogik bleibt unverändert, wird aber in einem getrennten Scanner-Zeitmodul ausgeführt. Testabdeckung für Routenprofile, Kontaktgewichtung, Umplanung, Sensor-/Pilotenwürfe und Scanzeit vorhanden. Die vollständige Voidbound-Parität (persönliche Gefahrenskala, abgestufte Korsaren-Interzeption, Safe-Destination-Ringe und vollständige Risiko-/Fuel-Vorschau) wird ausdrücklich **nicht** beansprucht. Alle 241 Statuswerte bleiben daher bestehen; die neuen Änderungen sind zunächst PR-Stand bis zum Merge. |

| 2026-11-13 | Erweiterung nach PR #289 · Enterkampf-Parität | `boarding.weapon_profiles` und `salvage.boarding_wreck` nun **umgesetzt**; `boarding.ship`, `boarding.wreck` und `boarding.save_restore` von offen auf **teilweise**. Die Voidbound-Taktikprofile umfassen 22 Fern- und 9 Nahkampfwaffen mit Spezialbergungsvarianten. Gekoppelte Raumgefechte werden nach einem Enter-Rückzug mit vorhandenen Schiffswerten fortgesetzt; Boarding-Siege fließen in Sieg-/Kampagnensysteme ein. Große Wracksektionen und bewachte Sektorfunde erhalten echte taktische Einsätze und können erst nach Sieg geplündert werden. Ein versionierter Browser-Checkpoint speichert den aktiven Hex-Kampf und prüft Kampfkennung, Einheiten und Feldzustand vor dem Laden. **Einschränkung:** Die übrige Welt/Karriere wird nicht mitgespeichert; kompletter Spielstand-Restore sowie sämtliche Voidbound-Prisen- und Präsentationsregeln sind nicht als abgeschlossen ausgewiesen. Die 241 Feature-IDs bleiben vollständig erhalten. |

| 2026-11-13 | PR #289 · Voidbound-Taktik-Boarding und Wrack-Entereinsatz | Voidbound-Parität anhand der sechs `boarding.*`-IDs sowie `salvage.boarding_wreck`, `crew.combat_training` und `crew.injury_healing` geprüft: **keine Statusänderung** der 241 Katalog-IDs. Auf der PR-Branch ergänzt Sojourn gerichtete Feuerbereitschaft mit Reaktionsschuss beim Betreten eines Schusssektors, Unterdrückungszonen, Reaktionen beim Lösen aus Nahkampf, Deckung halten, optionale Piercing-Schadensboni, taktische Aktionsbuttons und Schottöffnung. Analysierte Spezialwracks können einen Hex-Enterkampf starten; ein Sieg markiert das vorhandene Wrack als gesichert, ohne Credits oder Beute künstlich zu erzeugen. Bestehendes Crew-Verletzungs-/Training-System bleibt der Auswertungspfad; der taktische Zustand inklusive Zufallsfolge kann als Snapshot rekonstruiert werden. **Weiterhin unvollständig** sind der vollständige Voidbound-Personalwaffenkatalog, ein dauerhaftes Savegame für laufende Entergefechte, die lückenlose Kopplung aller Wrack-/Schiffseinstiege und -Konsequenzen sowie die Fortsetzung eines gekoppelten Raumgefechts nach abgebrochenem Schiff-Boarding. `boarding.ship`, `boarding.wreck` und `boarding.save_restore` sind deshalb nicht als vollständige Voidbound-Parität ausgewiesen; `boarding.tactical_hex`, `boarding.simulation`, `boarding.weapon_profiles` und `salvage.boarding_wreck` bleiben teilweise. Diese Einstufung bezieht sich auf den noch nicht gemergten PR, nicht auf bereits in `main` verfügbare Funktionen. |

| 2026-10-19 | PR Charakterwerte und Schiffsstation | Von Voidbound übernommen: genau 130 Kampf- und 245 Stationspunkte. Der spielbare Kapitän erscheint als Crewmitglied `player`, besetzt eine frei gewählte Startstation und kann über die vorhandene Crewoberfläche versetzt werden. Keine sozialen Traits, keine parallele Stationsmechanik oder Savegames. `character.combat_points` und `character.station_points` jetzt umgesetzt; die übrigen 239 Feature-IDs behalten ihre Statusbewertung. |

| 2026-10-19 | PR #255 · Sojourn-Charaktereditor vor Kampagnenstart | Voidbound-Parität überprüft: `character.start_screen` und `character.custom_ship_name` nun **umgesetzt**, `character.portraits` **teilweise** (Porträts 2 und 3 weiterhin Platzhalter). Sojourn eröffnet neue Kampagnendurchläufe mit Porträt, Kapitäns- und Schiffsnamen, validiert die Eingaben und übernimmt die Identität in einen vom UI getrennten Laufzeitzustand. Berufs-, Sozial- und Fertigkeitsauswahl sowie savegamepersistente Profile sind weiterhin nicht implementiert. Die übrigen 238 Katalog-IDs bleiben ohne Statusänderung. |

| 2026-10-19 | PR #253 · Ramm-Bugeffekt und Ausblenden nach Kampfende | Voidbound-Parität geprüft: **keine Statusänderung** der 241 bestehenden Katalog-IDs. Der weiße Rammblitz wird nur bei tatsächlich eingeleitetem Ramm-Endanflug am Bug des angreifenden Schiffs markiert, nicht pauschal bei beiden Schiffen. Das getroffene Schiff erhält einen gewöhnlichen, lokalen Kontaktfunken aus dem rein visuellen Trefferereignis, ohne zusätzliche Schadensberechnung oder Kampflog-Duplikat. Der separate Effekt-Timer läuft nach Kampfende weiter, sodass Ramm- und Trefferanimationen ausblenden, auch wenn die Simulationszeit stillsteht. |

| 2026-10-19 | Ram-Interzeption gegen kreisende Ziele und vollständiger Boost | Voidbound-Parität überprüft: **keine Statusänderung** für die vorhandenen 241 Katalog-IDs. Sojourn lässt aktivierte Boost-Schübe auch unter 0,8 Sekunden Restladung weiterlaufen und vollständig verbrauchen; taktische Sicherheitsabbrüche bleiben bestehen. Beim Rammen wird bei deutlich drehenden und bewegten Gegnern eine vorausberechnete Kollisionsposition anstelle eines jede Simulationseinheit rotierenden Flankenpunkts angesteuert; die Rammabsicht bleibt bis zum Kontakt erhalten. Bei langsam drehenden Zielen bleibt die Flankenanflug-Logik erhalten, ihr Richtungsvektor ist innerhalb eines Anflugs stabil. Die bestehende Ramm-Schadensberechnung bleibt unverändert. |

| 2026-10-19 | PR #251 · Frontsalven, Flux Projector und Repeater-Rebalance | Voidbound-Parität geprüft: **keine Statusänderung** für die 241 Katalog-IDs. Repeater Mk I verursacht nun 1,75 Schild-/Hüllenschaden pro Schuss; Mk II–VI skalieren entsprechend. Ein schiffweiter Feuerleitentscheid alle 0,65 s erlaubt gemeinsame Frontsalven und weiterhin unabhängige Waffen-Cooldowns. Flux Projector Mk I–VI ergänzt eine schildorientierte Frontwaffe mit eigenem visuellen Effekt und Freigaben in 28 Schiffs-Hardpoint-Konfigurationen. Taktikbewertung berücksichtigt die tatsächlich durch den Feuerleittakt begrenzte Schussfrequenz; Schadensvarianten wirken auch im Raumkampf. `combat.fire_control` bleibt bewusst anders (nicht Voidbounds slotbasierte Feuerleit-Impulse), `combat.weapon_fire` teilweise (u. a. keine vollständige Munitionspersistenz), `ship.weapon_roles` umgesetzt. Die Testfälle für Salven, Repeater-Werte und Hardpoints sind an die beabsichtigten Mechaniken angepasst. |

| 2026-10-19 | PR #250 · Alle Schiffskomponenten im Duell, mode-aware Energie, shieldless Ramme, Fehlschuss-Tiefe | Voidbound-Parität kontrolliert: **keine Statusänderung** der vorhandenen Katalog-IDs. Die bestehenden Sojourn-Mk-Komponenten aus dem Kanon-Katalog werden im PvP-Duell samt Schild-/Hüllenwerten, Antrieb und Sensoren konfigurierbar. Die gemeinsame Leistungsauswertung trennt Kampfbetrieb (Antrieb, Schilde, Waffen, Sensoren, Traktor) von Industriearbeit (Antrieb, Sensoren, Traktor, Mining-/Bergungsmodul). Überrüstung ist erlaubt; ein zu hoher aktiver Kampfverbrauch führt im vorhandenen Kampf-Simulator deterministisch zu zeitweiligem Waffen- oder vollständigem Energieausfall. Die separate Industrie-Betriebsart wird im Loadout kalkuliert; eine Laufzeitschaltung für Mining-/Bergungs-Szenen ist kein Bestandteil dieses PR. Stark gepanzerte Bugrammen benötigen keine Schilde, wenn die geschätzten Eigenverluste akzeptabel sind. Fehlschüsse behalten eine zentrierte 2D-Ziellinie und werden visuell über/unter dem Schiff gezeichnet; Trefferregeln bleiben unverändert. Kein neuer Voidbound-Port und keine veränderten Statuskennungen. |

| 2026-10-18 | PR #249 · Triebwerke, RCS, richtungsabhängige Hüllenpanzerung und zivile Flucht-KI | Voidbound-Parität geprüft: **keine Statusänderung** der 241 Katalog-IDs. Bestehende Sojourn-Triebwerksstufen Mk I–VI werden für Spieler und NPCs auf Sternkarte, in Mining-/Bergungsfeldern und im Kampf auf Fluggeschwindigkeit und RCS-Drehung angewendet; der Frachter erhält eine rollenbasierte Grundgeschwindigkeit von 69 lokal/im Kampf und 195 auf der Sternkarte. Ein separater Hüllenpanzerungsslot mit Bug, Heck, beiden Seiten oder Rundumschutz verteilt 15–50 % Schutzbudget je Stufe auf die getroffenen Richtungen und mindert nur Hüllen-HP-Schaden nach Schilddurchbruch; Subsystemtreffer behalten ihr eigenes Balancing. PvP-Duelle wählen Triebwerk und Panzerung separat. Die bestehende Fluchtentscheidung nutzt tatsächliche Bewaffnung, Minen, Hüllenzustand, Aggressivität und gegnerische Stärke für Frachter, Miner und Bergungsschiffe; gefährdete Schiffe können weiterhin fliehen. Kein 1:1-Port einer zusätzlichen Voidbound-Mechanik, daher insbesondere `combat.flee` und `combat.weapon_fire` ohne neue Statuswertung; neue Regressionstests sowie Validierung der vorhandenen Qualitätsgrenzen ergänzen den Review. Ergänzung 19.10.: Das automatische Boosting nutzt nur noch einen realen gegnerischen Reichweitenvorteil oder ein sinnvolles Repositionierungsfenster während des Hauptwaffen-Cooldowns; beim Rammen wird Boost für den Endanflug aufgespart. Die Waffendoktrin und das aktuelle Flugmanöver werden getrennt angezeigt. Der grafische Rammindikator zeichnet schlanke Bug-Verdichtungsfronten während des Anflugs und einen kurzen Trefferblitz bei echter Kollision. Keine zusätzliche Voidbound-Feature-ID und keine Statusänderung. Ergänzung 19.10.: Bugpanzerung fördert bewusstes Rammen, die KI steuert bevorzugt Flanken an und nutzt den vorhandenen Boost während des finalen Anflugs. Der Schaden steigt mit der tatsächlichen Annäherungsgeschwindigkeit, seitliche Treffer verursachen zusätzlich 50 %. Physisch geschleuderte Asteroiden und Wrackteile erhalten ein Drittel ihres bisherigen Schadens, geschleuderte Minen bleiben unverändert. |

| 2026-10-18 | PR #242 · Bergungskampagne: Positionskontinuität, Schlepphakenreichweite und Mining-Event-Feedback | Voidbound-Parität geprüft: **keine Statusänderung**. Die Notrufaktionen aktualisieren das bestehende Wrackfeld ohne Rücksetzung der Schiffposition auf den Ausgang; bei gewährten Bergungsrechten wird das bestehende Feld aktualisiert. Der Bergungs-Greifhaken benötigt jetzt höchstens 320 m Entfernung zum Havaristen und zeigt bei zu großem Abstand einen Anflughinweis. Risikoentscheidungen beim Mining zeigen eine laufende Verarbeitungsanzeige und gegebenenfalls den bereits bestehenden System-Neustart-Countdown; weder Mining-Ergebnislogik noch Raumkampf-Enterseil werden verändert. `salvage.distress_rescue` bleibt **teilweise**; die 241 Voidbound-IDs bleiben unverändert. |

| 2026-10-18 | PR #241 · Settings-Menü und Rückkehr zum Hauptmenü | Voidbound-Parität geprüft: keine Statusänderung. Der Settings-Schalter wird in Sternkarten- und Planetenansicht aus dem oberen rechten Aktionsbereich verlegt; das Settings-Panel erhält eine Rückkehr zum Hauptmenü mit sauberem Abbau der Kampagnenansicht und des Audiodienstes. Ausschließlich Sojourn-UI-/Menünavigation, keine neue Voidbound-Feature-ID. |

| 2026-10-17 | Angriffspassagen in dichten Asteroidenfeldern | Nav/Steering-Korrektur ohne neue KI-Schicht: Ein verbindlicher Asteroiden-Wegpunkt hat Vorrang vor lokaler radialer Abstoßung. Frontwaffen nutzen einen echten Annäherungskurs, statt innerhalb ihrer Reichweite dauerhaft seitlich zu kreisen; Orbitmanöver für andere Waffen erfordern eine freie Schusslinie. Angriffspassagen besitzen einen stabilen Weltzielpunkt hinter dem Gegner, der von der bestehenden Asteroiden-Navigation angefahren wird. Keine Änderung an Projektil-, Feuerleit- oder Schadenberechnung. |

| 2026-10-17 | Sojourn Asteroiden-Kampf-KI, Railgun und Repeater-Darstellung | Vorhandene Routenführung erhält stabilen Gegner-Zielpunkt und verbindliche Umwegpunkte gegen lokale Endlosschleifen auf dichten Asteroidenkarten. Frontalwaffen richten sich während Passagen und Distanzvergrößerung weiter auf den Gegner, während RCS die Flugbahn getrennt korrigiert. Railgun-Reservierung entfällt; die reguläre Waffenlagenwertung berücksichtigt neben DPS auch kurzfristige Einzeltreffer-Wirkung. Ein Repeater-Kampfschuss zeigt vier gestaffelte ultraviolette Flechetten und einen violetten prismatischen Einschlag ohne zusätzlichen Gameplay-Schaden. Kein weiteres Kampfsteuerungssystem hinzugefügt; Voidbound-Paritätsstatus unverändert. |

| 2026-10-17 | Sojourn Front-Repeater-Schadensbalance | **Keine weitere Voidbound-Statusänderung.** Der Front Repeater erhält über den kanonischen Waffenkatalog für Mk I–VI jeweils halbierten nativen Schild- und Hüllenschaden (Mk I: 1 pro Treffer, statt 2); die Rohwerte für Nicht-Kampfnutzung werden entsprechend angenähert halbiert. Reichweite, Feuerwinkel und unabhängige Ladezeiten bleiben unverändert, ebenso die übrigen Waffenfamilien. Die bewusste Abweichung bei `combat.fire_control` bleibt bestehen. Der Mk-I-Repeater hat damit theoretisch 5 Schild-/Hüllen-DPS pro Hardpoint bei idealer Trefferquote. |

| 2026-10-17 | Sojourn sechs Hardpoints, Front Repeater und unabhängige Feuersteuerung | Voidbound-Parität bewusst geändert: `combat.fire_control` ist **bewusst anders** (keine gemeinsame Impulsbegrenzung, sondern unabhängiger Cooldown je Waffe). Alle 28 Schiffvarianten erhalten zwei Front-, zwei Breitseite- und zwei 360°-Universalplätze, die beide Laser und Raketen zulassen; Repeater einschließlich eigenständiger Feuer-/Aufprallvisualisierung ergänzt. Die vorhandene Waffenlageanalyse bewertet diskrete Reichweiten statt gemittelter Reichweite. `combat.weapon_fire` bleibt **teilweise**, da persistente Munition/Energielimits weiterhin nicht vollständig umgesetzt sind. Bestehende Voidbound-Funktions-IDs unverändert; die Änderungen sind Sojourn-spezifisch und benötigen Spiel-/Balanceabnahme. |

| 2026-10-16 | PR #238 · Sojourn-Waffeneffekte (acht Waffenfamilien) | Voidbound-Parität überprüft: **keine Statusänderung**. Die acht Sojourn-Waffenfamilien erhalten ausschließlich neue Flug-/Schuss- und Einschlaganimationen, darunter die getrennten Ionen-Effekte, das Railgun-Nachglühen und die sieben rein visuellen Autocannon-Tracer. Kampfauflösung, Reichweiten, Trefferchancen, Munition, Feuerrate, Schilde und Hüllenschaden bleiben in der Spiellogik unverändert. Die Waffenfamilie wird für die visuelle Trefferzuordnung im Snapshot übergeben. Dies ist eine Sojourn-spezifische Präsentation ohne neue Voidbound-Feature-ID; `combat.weapon_fire` bleibt **teilweise**, `ship.weapon_roles` bleibt **umgesetzt**. Die Verschiebung der Strahl-, Minen- und Schiffbeleuchtungs-Zeichenlogik in kleinere Renderer ändert keine Feature-Bewertung. |

| 2026-10-10 | Bedingungsabhängige Kampfpläne und Kampflog | Voidbound-Parität überprüft: **keine Statusänderung**. Harrowdrift erweitert den Kampfplan um Doktrin/Phasen, Seed-bestimmte Reihenfolge für initiale 0-/4-Sekunden-Analyse, 8-Sekunden-Kadenz, sofortige Umplanung nach Schilddurchbruch und maschinenlesbare Kampftelemetrie mit UI-Export. Folgeschritte: vollständige Doktrin-Unterpläne und reproduzierbare Massen-Balancings. |

| 2026-10-10 | HARROWDRIFT Startmenü / PvP-Duell | Voidbound-Startscreen in `js/ui/character.js` und `style.css` geprüft: linksbündige Navigation, dunkle Flächen, goldener Selektionsakzent, Originalhintergrund `assets/ui/startscreen-background.webp`. Harrowdrift öffnet beim Boot ein Hauptmenü, führt über Kampagnenspiel in das bisherige Sojourn-Spiel und bietet ein lokales Zwei-Spieler-Duell auf Basis des bestehenden Strategiekampfes. Kampagnenverwaltung und Spielstände sind sichtbar deaktiviert, da keine Persistenz vorhanden ist. Menü-Asset muss binär separat übernommen werden. |

| 2026-10-10 | Kampfstrategie und Komponentenziele | Voidbound-Parität überprüft: **keine Statusänderung**. Sojourn erweitert waffenbasierte, um vier Sekunden versetzte Acht-Sekunden-Kampfpläne um Front-/Backbord-/Steuerbord-Reichweitenbewertung und anvisierbare Hülle, Hauptantrieb und Traktorstrahl. Nach zerstörtem Hauptantrieb kein Schub, RCS-Drehung bleibt möglich; zerstörter Traktor kann keine Traktorunterstützung mehr leisten. Spezialziele werden erst nach Schildabbau getroffen, Triebwerke nur von Seite/Heck. `combat.weapon_fire` bleibt teilweise. |

| 2026-10-10 | Standard-Waffenplätze für 28 Schiffe | Voidbound-Parität überprüft: **keine Statusänderung**. Alle 28 Sojourn-Schiffsvarianten definieren per JSON Front-Railgun (60°), je eine Backbord- und Steuerbord-Breitseite (90°) und einen Laserturm (360°); sieben Patrouillen erhalten zusätzlich einen Lenkwaffenplatz (360°). Einbau und Schusswinkel gelten durch den JSON-Hardpoint-Mechanismus; nur passende Starterwaffen sind vorinstalliert. Die Feinpositionierung an den jeweiligen Sprites bleibt im Editor überprüfbar. |

| 2026-10-10 | Waffen-Hardpoints im Editor und Werft-Kompatibilität | Voidbound-Parität geprüft: **keine Statusänderung**. Sojourn-Schiffs-JSONs sind nun die autoritative Grundlage für Waffen-Slots, erlaubte Montageklassen und maximale Feuerwinkel. Der Hardpoint-Editor kann Position, Richtung, Winkel und erlaubte Klassen kalibrieren; Werftangebote und Einbau prüfen die tatsächlichen Einbauplätze, Kampfprojektion nutzt JSON-Limits, leere Waffenslots verschieben keine Mündungen. Bestehende JSONs ohne explizite Erlaubnisliste behalten vorläufig ihr bisheriges kompatibles Verhalten bis zur Neukalibrierung. `combat.weapon_fire` bleibt teilweise. |

| 2026-10-10 | PR #188 · Strategieplanung im Raumkampf | Voidbound-Parität geprüft: **keine Statusänderung**. Sojourn-eigene strategische Kampfplanung: Spieler- und NPC-Kampfseite beurteilen Bewaffnung, Schild-/Hüllenlage, Reichweite, Geschwindigkeit und Wendigkeit in unabhängigen achtsekündigen Zyklen mit vier Sekunden Phasenversatz. Bestehende Pläne werden mit Wechselhysterese bevorzugt; Flugsteuerung führt die gewählte Front-, Breitseiten-, Distanz- oder Minenstrategie kontinuierlich aus. `combat.weapon_fire` bleibt teilweise und `combat.flee` umgesetzt. Keine neue Voidbound-Feature-ID. |

| 2026-10-10 | PR #187 · Taktische Breitseiten-Sicherheit und Railgun-Reserve | Voidbound-Parität geprüft: **keine Statusänderung**. Sojourn-spezifische Korrektur: Breitseitensteuerung überschreibt die anschließende Minen-, Hindernis- und Randvermeidung nicht mehr. Bei fliehenden Zielen ohne Schilde kann eine geladene Railgun für den späteren Langstreckenschuss zurückgehalten werden, solange kürzere Waffen noch effektiv wirken; Regressionstests für beide Verhaltensweisen ergänzt. `combat.weapon_fire` bleibt teilweise, `combat.flee` bleibt umgesetzt. Dies ist noch keine vollständig ausgebaute taktische Kampf-KI. |

| 2026-10-10 | Voidbound Feuerleit-Impulse und taktische Waffenmontagen | `combat.fire_control` offen → **umgesetzt**: gemeinsame schiffweite Feuerleit-Impulse, sequenzielles Laden, freie Auswahl derselben verfügbaren Waffe und Mindestschussabstand bei weiterhin eigener Lafettenladezeit. `combat.weapon_fire` bleibt **teilweise** (keine persistente Munitionsverwaltung und keine vollständige Kampf-Energieüberlastung). Neue Sojourn-spezifische feste Front- und Backbord-/Steuerbord-Schusswinkel, echte Waffenhardpoints aller 28 Schiffvarianten, ungelenkte kinetische Geschosse, lenkende Raketen, angepasste Railgun-/Autokanonenbalance, taktische Ausrichtung beider Schiffs-Autopiloten und abgetrennte Feuerleit-Snapshots. |

| 2026-10-10 | Raumkampf Phase 1B – Enterseilphysik | Voidbound-Parität geprüft: **keine Statusänderung**. Der einmalige Combat-Greifhakenversuch sowie die bestehende Schild- und Trefferchance bleiben unverändert. Nach erfolgreichem Haken zieht eine Winde das Seil ein, Seilspannung überträgt gleich große entgegengesetzte Impulse bei weiterlaufender Trägheit und ein verfügbarer Traktorstrahl erhöht die Einholgeschwindigkeit; Fehlschläge koppeln nicht. Spieler/NPC-Verhalten und Snapshots sind symmetrisch. Nur der Sojourn-Raumkampf wird erweitert, nicht das Voidbound-Missionsbergungssystem. |

| 2026-10-10 | Raumkampf Phase 1 – gemeinsame Bewegungswerte und Trägheit | Voidbound-Parität geprüft: **keine Statusänderung**. Kampfbewegungswerte werden für Spieler/NPC aus demselben Schiffstyp abgeleitet; die physikalische Kampfbewegung nutzt eine gespeicherte Geschwindigkeitsrichtung, die beim Drehen nicht sofort rotiert. Kollisionsdämpfung, Traktorsperre und Snapshot werden konsistent aktualisiert. `combat.flee` bleibt umgesetzt; `combat.weapon_fire` bleibt teilweise. Sojourn-eigene physikalische Grundlage für zukünftige Waffenwinkel und Crew-/Werftboni. |

| 2026-10-09 | Paket D · Combat Grapple und Boarding | Bei Schild 0 kann jedes Schiff pro Gefecht genau einen Greifhakenversuch bei höchstens 900 m Entfernung unternehmen: Erfolgswahrscheinlichkeit 30 % bei voller Hülle, linear auf 60 % bis 15 % Hülle. Misserfolg zeigt Haken und Abpraller; Erfolg koppelt die Schiffe, beendet den Raumkampf und führt zum taktischen Enterkampf. NPCs handeln symmetrisch, der Spieler verteidigt gegen NPC-Enterangriffe. Persönliche Ausrüstung wird nur nach gewonnenem Enterkampf erbeutet und im Crew-Inventar registriert, nicht bei gewöhnlichen Raumkampfsiegen. Neue Regressionstests. Keine Änderung an bestehenden Schiffshardpoints. |

| 2026-10-09 | Paket C · Schleppphysik-Feinschliff | Voidbound-Parität überprüft: keine Statusänderung. Paket-C-Schleppbewegung verwendet feste Simulations-Teilschritte für stabileres Verhalten bei schwankender Framerate; die Drehung des schweren Havaristen folgt seiner Bewegungsrichtung verzögert, statt sofort einzurasten. Regressionstest vergleicht variable und konstante Zeitschritte. |

| 2026-10-09 | Paket B · Greifhaken und Schleppseil | Voidbound-Parität geprüft: `salvage.distress_rescue` bleibt teilweise; nach Abschleppannahme startet der Greifhaken mit sichtbarem Anflug vom eigenen Mount, der Havarist bekommt Trägheit, das flexible Seil reagiert auf Kurven, Spannung und Bremsen. Der lokale Austritt verlangt beide Fahrzeuge im Exit-Bereich, die Route zur Werft startet erst nach manuellem Verlassen. Bestehende Schiffshardpoints unverändert. Keine Statusänderung der Voidbound-Feature-Matrix. |

| 2026-10-09 | Paket A · Notruf-Inszenierung, Schiffshardpoints und Karten-Austritte | Voidbound-Parität geprüft: `salvage.distress_rescue` bleibt teilweise; Notrufdiagnose erzeugt einen sichtbaren verzögerten Scan, gefälschte Notrufe können zu taktischem Boarding führen und Credits werden nach Hilfeleistung direkt angezeigt. Havaristen nutzen passende vorhandene Schiffssprites; jeder registrierte Schiffstyp erhält fehlende Traktorstrahl- und Greifhaken-Montagepunkte, ohne bestehende Hardpoints zu verändern. Lokale Bergungs- und Mining-Karten erhalten einen markierten Austrittspunkt; Kampf-Flucht erfolgt nur an einem markierten Punkt. Der Abschleppauftrag startet die Sternkarten-Reise erst am lokalen Ausgang. Greifhaken-Seilphysik bleibt Paket B; keine Statusänderung der Voidbound-Feature-Matrix. |

| 2026-10-09 | Diagnosebutton für Notrufereignisse | Voidbound-Parität geprüft: keine Statusänderung. Sojourn-Bergungsoberfläche verarbeitet Diagnose, Notreparatur, Abschleppen und Evakuierung konsistent über `pointerdown` mit unterbundener Ereignisweitergabe, damit lokale Szeneneingaben den Einsatz nicht überlagern. `salvage.distress_rescue` bleibt teilweise. |

| 2026-10-09 | PR #177 · Notruf-Parität und zeitgesteuerte Sektor-Events | Voidbound-Parität geprüft: `salvage.distress_rescue` bleibt **teilweise**, da trotz erweiterten Schadenprofilen, Crew-Diagnose, physischer Abschleppfahrt zur Werft, Auszahlung bei Übergabe und NPC-Rettungsabschlüssen noch nicht alle Voidbound-Einsatzvarianten und Integrationen nachgewiesen sind; `salvage.special_events` bleibt **umgesetzt**. Spieler erhalten eine Annahme- und Bearbeitungsfrist, danach verschwinden unvollständige Signale aus der Spielerkarte und werden NPC-Salvagern freigegeben. Die Erweiterung betrifft keine anderen Voidbound-Feature-IDs; keine Statusänderung. Siehe `tests/salvage/distress-rescue-parity.test.cjs` und `tests/salvage/sector-salvage-events.test.cjs`. |

| Datum      | PR/Änderung                                                           | Ergebnis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-10-09 | CircleCI-Mehrfachdiagnostik (Nachfolge PR #118)                       | Voidbound-Parität geprüft: keine Statusänderung. Reine CI-Infrastrukturverbesserung: fehlgeschlagene CircleCI-Schritte melden mehrere konkrete Fehlerzeilen als GitHub-Commit-Status. GitHub Actions werden nicht verwendet.                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-10-09 | Cargo-Routenklick und farbige Handelsmarker                           | Voidbound-Parität geprüft: keine Statusänderung. Sojourn-spezifische visuelle Hervorhebung bekannter Marktchancen und Nachfrageprofile; Route bleibt eine explizite Navigation ohne automatischen Flug.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-10-09 | PR #175 · Traktorstrahl, Abfanggeschwindigkeit und Laser-Präzisierung | Voidbound-Parität geprüft: keine Statusänderung. Sojourn-spezifische Komponente Traktorstrahl Mk I–VI mit Slot für alle Schiffstypen, Standardausrüstung für Miner/Bergung, Spieler- und NPC-Kampfausrüstung sowie schildabhängige Fluchtsperre und reduzierte Zielgeschwindigkeit bei Traktorbindung; schnellere Patrouillen- und Piratenschiffe; dünnere Laserstrahlen mit Hardpoint-Mündungsblitz. `combat.flee` bleibt umgesetzt und `combat.weapon_fire` teilweise; kein neues Voidbound-Feature eingeführt.                                                                                                                                                                     | \n  | 2026-10-09 | Sternkarten-Fracht: Gesamtmarkt und Routenwahl | Voidbound-Parität geprüft: keine Statusänderung. Sojourn-spezifische Anzeige des besten bekannten Gesamterlöses beziehungsweise einer ausdrücklich unbepreisten Nachfrageempfehlung; Käufer und Märkte sind direkt als Navigationsziel anwählbar. |
| 2026-10-09 | Erweiterung Frachthandel: niedriger Grundankauf und Nachfragehinweise | Voidbound-Parität geprüft: keine Statusänderung. Sojourn-eigene Ergänzung der Hafenmärkte für legale Waren und strukturierte Käuferhinweise ohne fingierte Livepreise.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-10-09 | Sichtbarkeit des Sternkarten-Frachtbuttons (Nacharbeit zu PR #170)    | Voidbound-Parität geprüft: keine Statusänderung. Ausschließlich CSS-Positionierung des bereits vorhandenen optionalen Frachtmarkt-Scanners; keine Änderung an Handels- oder Navigationslogik.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-10-09 | PR #170 · Sternkarten-Frachtmarkt-Scanner                             | Voidbound-Parität geprüft: keine Statusänderung. Die optionale Fracht- und Verkaufsortanalyse auf der Sternkarte ist eine Sojourn-spezifische Erweiterung auf Basis vorhandener Markt-Intel, Verkaufspreise und Frachtdaten. Keine neue Voidbound-Feature-ID; Handel erfolgt weiterhin beim Andocken.                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-10-09 | PR #169 · Werft-Navigation und Schiffsvorschau                        | Voidbound-Parität geprüft: keine Statusänderung. Die getrennte Schiffskauf-/Komponentenansicht, Rollenfilter und Schiffsdatenvorschau sind Sojourn-spezifische UI-Erweiterungen; bestehende Voidbound-Feature-IDs bleiben unverändert.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-10-06 | Baseline-Migration der Voidbound-Feature-Matrix                       | 241 Features erstmals gegen Sojourn main klassifiziert: 33 umgesetzt, 47 teilweise, 159 offen, 2 bewusst anders.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-10-06 | PR #67 · Docked location visuals                                      | Geprüft: angedockte Orte verwenden Sternkarten-Visuals; keine Parity-Statusänderung erforderlich (`ui.port_local_hub` bleibt umgesetzt).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-10-06 | PR #68 · Feature parity baseline und Merge-Regel                      | Matrix eingecheckt; Branch-Diff-Gate und Regressionstest eingeführt; keine zusätzliche Feature-Statusänderung.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-10-06 | PR #70 · Voidbound Crew-Skill-Effekte                                 | Alle sieben Stationsskill-Effekte als zentrale Runtime-Formeln portiert; Mining/Bergung/Piloting/Logistics an vorhandene Sojourn-Systeme verdrahtet; `trade.logistics_fee` offen → umgesetzt.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-10-06 | Ship weapons + mines Mk I–VI                                          | Acht Waffenfamilien und drei Minentypen jeweils Mk I–VI ergänzt; Schild/Hüllen/Allround-Rollen, geschichtete Schadensauflösung und crew-/sensorabhängige Minenerkennung getestet. `ship.weapon_roles` offen → umgesetzt; `combat.weapon_fire` offen → teilweise. Minen sind eine neue Sojourn-Erweiterung ohne eigene Voidbound-ID.                                                                                                                                                                                                                                                                                                                                                   |
| 2026-10-07 | Sternkarten-Verfolgung und Schiffskampf                               | Spieler kann reale NPC-Schiffe auf der Sternkarte auswählen und angreifen; bewegliche Ziele werden physisch verfolgt, Verteidiger fliehen oder gehen zum Gegenangriff über, Kontakt startet den strategischen Waffenloop. Aggressive Patrol-NPCs können andere NPC-Schiffe eigenständig abfangen. `travel.chase` offen → umgesetzt; `combat.start` offen → umgesetzt; `combat.weapon_fire` bleibt teilweise. Vor-Kontakt-Flucht ist neu, `combat.flee` bleibt bis zum vollständigen In-Combat-Retreat offen.                                                                                                                                                                          |
| 2026-10-07 | Crew-Skill Runtime Audit                                              | Alle Voidbound-Verwendungen der sieben Stationsskills auditiert. Sensorik live an NPC-Kontakte, Transponder und echte historische Markt-Intel gekoppelt; Engineering-Schildregeneration mit 3/7-s Sperren portiert. Fehlende Parent-Systeme bleiben ausdrücklich READY/OPEN statt fälschlich umgesetzt.                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-10-07 | Persönliches NPC-Markt-Intel                                          | Händler, Miner und Salvager besitzen eigene Markt-Snapshots. Lokale Märkte werden beim Aufenthalt exakt aktualisiert, entfernte Berichte altern und unbekannte Märkte beeinflussen keine Route. `npc.trade_routes` und `npc.resource_side_trade` bleiben umgesetzt; keine Statusänderung.                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-10-07 | NPC-Autonomie State Machine                                           | Händler, Miner, Salvager und Patrol teilen eine sekundengenaue Activity-State-Machine mit Dock-/Liege-/Denk-/Lade-/Startzeiten. Persistente Persönlichkeit beeinflusst Timing und Entscheidungen; Patrols erhalten echte Ruhephasen. Bestehende NPC-Features bleiben umgesetzt; keine Statusänderung.                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-10-07 | PR #80 · Räumlicher Raumkampf                                         | Raumkampf auf echte Top-Down-Karten umgestellt: Verfolgung führt in lokale Gefechte; in Mining-/Bergungsfeldern bleibt der Kampf in derselben Karte. Waffen fliegen räumlich mit Cooldowns, Schild/Hülle und Impact-Effekten; NPC-KI kämpft, kitet, legt Minen oder flieht. Drei Minentypen nutzen Sensor-Erkennung, Hunter-Minen verfolgen Ziele; Asteroiden und Wracks blockieren Kampfbewegung. `combat.flee` offen → umgesetzt; `combat.weapon_fire` bleibt teilweise wegen noch fehlender vollständiger Munitions-/Fire-Control-Persistenz.                                                                                                                                      |
| 2026-10-07 | Sternkarten-Layout und Zoom                                           | Zoom-Out auf die gefittete Sternkartenansicht begrenzt und Initial-Fit gegen transient kleine Viewports stabilisiert; innere Körper von Solis weggerückt, Pale Reach nach oben mittig verschoben und optisch klar von Leviathan getrennt; Stationsöffnungen auf der Sternkarte transparent und Schiff-LOD dort deaktiviert. Keine Voidbound-Parity-Statusänderung.                                                                                                                                                                                                                                                                                                                    |
| 2026-10-07 | Raumkampf-Physik, Waffen- und Schildkorrektur                         | Raumkampf auf träge Schiffsbewegung mit Turnrate/Beschleunigung umgestellt; Laser/Railgun als kurzlebige Hardpoint-Beams, Raketen/Plasma/Autocannon als physische Projektile. Asteroiden/Wracks blockieren Schiffe und Feuer. Kampf verwendet wieder den gemeinsamen ShieldImpactRenderer/Shield-Service mit korrekter Einschlagseite. Schadenstempo auf beobachtbare ~30–60-s-Gefechte abgestimmt. `combat.weapon_fire` bleibt teilweise, da vollständige Munitions-/Fire-Control-Persistenz weiter fehlt.                                                                                                                                                                           |
| 2026-10-07 | Voidbound-äquivalente Piraten-NPCs                                    | Neun physische Korsaren-NPCs in zwei rivalisierenden Banden (5/4) ergänzt. Bis eigene Assets existieren verwenden sie Patrol-Rümpfe, tragen aber unterschiedliche Vektor-Abzeichen. Strategisch wählen sie verkehrsreiche Jagdreviere, vermeiden starke Piratenballung und Patrouillendruck, verfolgen Frachter/Miner/Berger und reisende Spieler, rauben nach gewonnenen NPC-Gefechten reale Fracht und nutzen die vorhandene Raumkampf-KI. Sicherheitspatrouillen priorisieren Piratenkontakte. Wie bei Voidbound bedeutet 0 Hülle nicht Tod: Spieler, Piraten, Patrouillen und zivile NPCs werden kampfunfähig, geborgen und repariert; die persistente Identität bleibt erhalten. |
| 2026-10-07 | Selektives Mining, Sternkarten-Schiffsmaßstab und Local-Lighting      | Analysierte Asteroiden können komplett oder gezielt nach 1–2 Ressourcen abgebaut werden; ungewählte Vorkommen schwinden dabei mit 50 % der individuellen Zielressourcenrate ohne Frachtertrag. Spieler-/NPC-Schiffe nutzen auf der Sternkarte dieselbe vergrößerte Maßstabsfunktion. Mining-, Bergungs- und Kampfmap erhalten stärkeres Richtungslicht, die Sternkarte unverändert. `mining.run` bleibt teilweise; keine Parity-Statusänderung.                                                                                                                                                                                                                                       |
| 2026-10-07 | Fix selektives Mining und Ressourcen-Reveal                           | Zielressourcen werden pro Asteroid persistent gespeichert; zwei Ressourcen lassen sich zuverlässig markieren/wechseln. Mining-Start analysiert unbekannte Vorkommen nicht mehr automatisch; ein Ressourcenname wird erst nach tatsächlich angenommener Frachtprobe sichtbar, Nahbereichsscan identifiziert weiterhin alle Vorkommen. Keine Parity-Statusänderung.                                                                                                                                                                                                                                                                                                                     |
| 2026-10-07 | PR #93 · Voidbound-Bergungsereignisse und Werftforschung              | Maximal drei zeitlich begrenzte Bergungsevents (davon höchstens ein Hilferuf) erscheinen als dynamische Sternkartenziele. Sonderwracks liefern ausschließlich modifizierbare Schiffssysteme; normale Wracks keine Schiffskomponenten mehr. Hilferufe unterstützen Diagnose, Reparatur, Abschleppen, Evakuierung und Boarding-Hinterhalte. Spieler und Salvager-NPCs können Sonderkomponenten bergen und an Werften verkaufen; der gemeinsame Forschungsstand schaltet verbesserte Werftvarianten frei. `salvage.special_events`, `salvage.component_value` und `ship.salvage_research` → umgesetzt; `salvage.distress_rescue` → teilweise.                                            |

| 2026-10-08 | PR #160 · Audio-Einstellungen und Bergungs-Scan-Kegel | Review gegen Voidbound abgeschlossen: Die CSS-Darstellung vorhandener Umgebungs-/RCS-Lautstärkeregler wird wiederhergestellt und die Bergungsinspektion visualisiert einen zeitlich gesteuerten Scan-Kegel vom Traktor-Hardpoint zum Wrack. Keine Änderung an Ressourcenlogik, Bergungsfortschritt oder Voidbound-Parity-Status; keine Statusänderung. |

| 2026-10-08 | PR #161 · Zeitgesteuerte und sichtbare Welt-Events | Voidbound-Parity geprüft: Ereignis-/Ökonomie-Tagesfortschritt wird in der Demo anhand verstrichener Spielzeit statt Ortswechsel ausgelöst. Sonderwracks und Notrufe bleiben unabhängig vom Spielerschiff aktiv und erhalten erkennbare Kartenmarkierungen. `salvage.special_events` bleibt umgesetzt und `salvage.distress_rescue` bleibt teilweise; keine Statusänderung. |

| 2026-10-08 | PR #162 · NPC-Triebwerks- und RCS-Effekte auf der Sternkarte | Voidbound-Parity geprüft: NPC-Schiffe zeigen auf der Sternkarte Haupttriebwerksabgas bei Reisebewegung und RCS-Manövereffekte bei Richtungsänderungen anhand der Schiffshardpoints. Bestehende NPC-Bewegungs- und Darstellungsmechanik bleibt erhalten; keine Statusänderung in der Feature-Matrix. |

| 2026-10-08 | Kampf-Flucht an Kartenrändern | Parity-Review für `combat.flee`: Fliehende Schiffe werden am Arenarand nicht mehr durch normale Randvermeidung zurückgelenkt; bei ausreichendem Abstand beendet das Erreichen des Randes die Flucht. `combat.flee` bleibt umgesetzt; keine Statusänderung. |

| 2026-10-08 | Werft: Schiffshandel, Komponenten Mk I–VI und einzelner Kaufbonus | Parity-Review: Kaufbare Schiffsrümpfe werden gegen Credits freigeschaltet; Mk-I–VI-Komponenten erhalten beim Kauf genau eine gewählte Effizienz- oder Leistungsvariante und werden über das Komponenten-Inventar ausgerüstet. Bestehende Forschungs-/Bergungskomponenten bleiben getrennt; `ship.salvage_research` bleibt umgesetzt, übrige Schiffsausrüstung erhält neue Sojourn-Funktionalität ohne Statusänderung der bestehenden Matrix. |

## Vollständige Matrix

### runtime

| Status            | Feature-ID                    | Voidbound-Feature                                                                                                  | Sojourn-Bewertung                                                                                              | Entscheidung |
| ----------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------ |
| ✅ Umgesetzt      | `runtime.canonical_modules`   | Runtime uses canonical modules without version patch chains                                                        | Strict TypeScript/ES-module architecture with canonical owners; no patch-chain runtime.                        | offen        |
| 🔁 Bewusst anders | `runtime.function_layers`     | Cross-cutting extensions use the explicit function-layer registry                                                  | Bewusst nicht portiert: Sojourn verbietet Function-Layer/Monkey-Patching und nutzt explizite APIs/Komposition. | offen        |
| 🟨 Teilweise      | `runtime.integrity_audit`     | Runtime integrity audit detects invalid NPC/market/player state and repairs NPC anchors lost with temporary wrecks | Starke Invarianten und Tests vorhanden; ein Voidbound-artiger Runtime-Audit/Repair-Pass fehlt noch.            | offen        |
| 🟨 Teilweise      | `runtime.main_views_render`   | All main screens render valid markup                                                                               | Grundlage ist vorhanden, aber das vollständige Voidbound-Verhalten ist noch nicht erreicht.                    | offen        |
| 🟨 Teilweise      | `runtime.state_model`         | Canonical runtime state globals initialize and remain save-compatible                                              | Typed State/Domain Services vorhanden; vollständige persistente Karriere-/Save-Kompatibilität fehlt.           | offen        |
| ⬜ Offen          | `runtime.build_save_versions` | Build version and persistent save-schema version are separate diagnostics                                          | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                            | offen        |

### character

| Status       | Feature-ID                   | Voidbound-Feature                                   | Sojourn-Bewertung                                                                                                                                                                                                    | Entscheidung |
| ------------ | ---------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| ✅ Umgesetzt | `character.start_screen`     | Character creation start screen                     | Vor einem neuen Kampagnendurchlauf erscheint ein Sojourn-eigener Charaktereditor mit Porträtauswahl, Charakter- und Schiffsnamen sowie Zurück-/Start-Aktion.                                                         | ändern       |
| 🟨 Teilweise | `character.portraits`        | Portrait selection remains available                | Fünf auswählbare Porträtplätze vorhanden: drei echte Porträts (1, 4, 5), für 2 und 3 vorläufig Platzhalter; Profilanzeige in der Systemleiste.                                                                       | ändern       |
| ⬜ Offen     | `character.four_careers`     | Four starter careers remain selectable              | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden.                                                                                               | offen        |
| ⬜ Offen     | `character.social_questions` | Character social questions produce profile traits   | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden.                                                                                               | offen        |
| ⬜ Offen     | `character.social_points`    | Completed social profile totals exactly 12 points   | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden.                                                                                               | offen        |
| ✅ Umgesetzt | `character.combat_points`    | Combat skill allocation totals 130 points           | Kapitän verteilt 130 Punkte (Fern-/Nahkampf je 30–100); das Crew-System nutzt die Werte direkt.                                                                                                                      | ändern       |
| ✅ Umgesetzt | `character.station_points`   | Station skill allocation totals 245 points          | 245 Punkte für sieben Fähigkeiten (je 10–75), Kapitän wird einer echten Schiffsstation zugewiesen und über bestehendes Crew-System ausgewertet.                                                                      | ändern       |
| ✅ Umgesetzt | `character.custom_ship_name` | Custom player and ship names survive initialization | Kapitäns- und Schiffsname werden validiert, bei Kampagnenstart übernommen und im laufenden Durchlauf angezeigt; der gewählte Startschiffname bleibt auch beim Testschiffwechsel erhalten. Keine Savegame-Persistenz. | ändern       |

### prologue

| Status   | Feature-ID                    | Voidbound-Feature                                                             | Sojourn-Bewertung                                                                                                      | Entscheidung |
| -------- | ----------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------ |
| ⬜ Offen | `prologue.trader`             | Trader prologue flow                                                          | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `prologue.trader_otto`        | Trader prologue can recruit or leave Otto                                     | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `prologue.patrol`             | Patrol prologue and crew choice                                               | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `prologue.miner`              | Miner prologue and Hagen outcome                                              | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `prologue.salvager`           | Salvager prologue and Gerrit outcome                                          | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `prologue.story_presentation` | All four career prologues retain story-heavy narration and character dialogue | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |

### dialogue

| Status   | Feature-ID                 | Voidbound-Feature                                                                         | Sojourn-Bewertung                                                   | Entscheidung |
| -------- | -------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------ |
| ⬜ Offen | `dialogue.player_portrait` | Whenever the captain speaks in rendered dialogue, the selected character portrait is used | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden. | offen        |

### world

| Status       | Feature-ID                | Voidbound-Feature                                    | Sojourn-Bewertung                                                                               | Entscheidung |
| ------------ | ------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------ |
| ✅ Umgesetzt | `world.locations`         | Sector locations remain populated and categorized    | The Narrows ist als großer Sektor mit Planeten, Stationen, Mining- und Salvage-Orten umgesetzt. | offen        |
| ⬜ Offen     | `world.faction_control`   | Every relevant location has faction control          | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                             | offen        |
| ✅ Umgesetzt | `world.structural_demand` | Structural demand profiles exist for trade resources | 56 Ressourcen mit Produzenten-/Bedarfsabdeckung über die Sektorhäfen.                           | offen        |

### map

| Status       | Feature-ID                           | Voidbound-Feature                                                                                                                                                                                        | Sojourn-Bewertung                                                                                    | Entscheidung |
| ------------ | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------ |
| 🟨 Teilweise | `map.compact_layout`                 | Compact star-map UI remains available                                                                                                                                                                    | Grundlage ist vorhanden, aber das vollständige Voidbound-Verhalten ist noch nicht erreicht.          | offen        |
| ✅ Umgesetzt | `map.names`                          | Planet/location names remain visible at normal zoom                                                                                                                                                      | Ortsnamen werden gerendert und können inzwischen ausgeblendet werden.                                | offen        |
| ✅ Umgesetzt | `map.navigation_line`                | Navigation line supports selectable map locations                                                                                                                                                        | Ziele sind auswählbar; Route/Preview-Linie ist vorhanden.                                            | offen        |
| ⬜ Offen     | `map.faction_legend`                 | Faction layer includes a visible legend                                                                                                                                                                  | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                  | offen        |
| 🟨 Teilweise | `map.target_summary`                 | Target strip shows control, law, distance, services and economy                                                                                                                                          | Grundlage ist vorhanden, aber das vollständige Voidbound-Verhalten ist noch nicht erreicht.          | offen        |
| ⬜ Offen     | `map.options_popup`                  | Map options/help popup retains explicit open/close behavior                                                                                                                                              | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                  | offen        |
| 🟨 Teilweise | `map.player_relative_danger_overlay` | System map renders cached fixed green/yellow/red world-zone clouds; ship, crew, condition and Mk progression are tracked separately as personal threat assessment                                        | Danger-aware Routing existiert, aber nicht Voidbounds sichtbares persönliches Grün/Gelb/Rot-Overlay. | offen        |
| ⬜ Offen     | `map.safe_destination_rings`         | Star map can highlight personally safe planet destinations whose safe route avoids red space; route planning is cached outside the render loop                                                           | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                  | offen        |
| 🟨 Teilweise | `map.curated_progression_regions`    | A broad red base cloud is overlaid by irregular yellow/green corridors and islands; base regions and locations stay approximately one-third green/yellow/red while preserving role progression corridors | Grundlage ist vorhanden, aber das vollständige Voidbound-Verhalten ist noch nicht erreicht.          | offen        |

### travel

| Status       | Feature-ID                       | Voidbound-Feature                                                                                                                                                                                         | Sojourn-Bewertung                                                                                                                                                                                          | Entscheidung |
| ------------ | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 🟨 Teilweise | `travel.route_profiles`          | Phase-3 route planner provides Fast/Balanced/Safe geometric courses through fixed world zones, previews risk/detour/fuel and executes the chosen polyline during travel without automatic refuel stops    | NPCs nutzen safe/balanced/fast; für den Spieler fehlt die vollständige Voidbound-Auswahl inkl. Risiko/Fuel-Preview.                                                                                        | offen        |
| ✅ Umgesetzt | `travel.start`                   | Travel can start to another location                                                                                                                                                                      | Äquivalentes Kernverhalten ist in Sojourn main vorhanden.                                                                                                                                                  | offen        |
| 🟨 Teilweise | `travel.fuel_cost`               | Travel consumes the displayed fuel cost                                                                                                                                                                   | Persistenter NPC-Treibstoff ist umgesetzt; Player-Strategic-Travel spiegelt Voidbounds Fuel-Logik noch nicht vollständig.                                                                                  | offen        |
| ✅ Umgesetzt | `travel.arrival`                 | Arrival restores normal location state and opens the local Aufenthalt hub                                                                                                                                 | Äquivalentes Kernverhalten ist in Sojourn main vorhanden.                                                                                                                                                  | offen        |
| 🟨 Teilweise | `travel.market_lock`             | Trading/port services are blocked while in flight                                                                                                                                                         | Grundlage ist vorhanden, aber das vollständige Voidbound-Verhalten ist noch nicht erreicht.                                                                                                                | offen        |
| ✅ Umgesetzt | `travel.chase`                   | NPC pursuit/chase state remains functional                                                                                                                                                                | Spieler und NPCs besitzen einen physischen Moving-Target-Chase-State auf der Sternkarte; Ziele werden dynamisch nachgeführt, Flucht/Gegenverfolgung und Deep-Space-Rückkehr bleiben navigationskonsistent. | übernehmen   |
| ⬜ Offen     | `travel.emergency_fuel`          | Emergency fuel assistance works when stranded                                                                                                                                                             | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                        | offen        |
| ⬜ Offen     | `travel.corsair_grace`           | Passive player corsair interception is zone-driven from the start of a career: green lowers contact pressure, yellow is baseline and red increases both interception pressure and heavy-corsair weighting | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                        | offen        |
| ⬜ Offen     | `travel.stationary_fast_forward` | Stationary play can toggle a realtime x10 game-hour fast-forward without the old +1h wait button                                                                                                          | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                        | offen        |

### settings

| Status   | Feature-ID                      | Voidbound-Feature                                         | Sojourn-Bewertung                                                   | Entscheidung |
| -------- | ------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------- | ------------ |
| ⬜ Offen | `settings.navigation_speed`     | Navigation speed setting persists and drives travel scale | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden. | offen        |
| ⬜ Offen | `settings.notification_filters` | Trade/patrol/salvage/crew notification toggles work       | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden. | offen        |

### ui

| Status            | Feature-ID                   | Voidbound-Feature                                                                                                       | Sojourn-Bewertung                                                                                    | Entscheidung |
| ----------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------ |
| 🟨 Teilweise      | `ui.responsive_navigation`   | Responsive navigation keeps all primary destinations and exposes Operations as a first-class main item                  | Grundlage ist vorhanden, aber das vollständige Voidbound-Verhalten ist noch nicht erreicht.          | offen        |
| ✅ Umgesetzt      | `ui.current_place`           | Current location is visible in the shell                                                                                | Äquivalentes Kernverhalten ist in Sojourn main vorhanden.                                            | offen        |
| ⬜ Offen          | `ui.scroll_preservation`     | Repeated renders preserve pane/nested scroll positions                                                                  | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                  | offen        |
| ⬜ Offen          | `ui.events_screen`           | Events screen exposes filtered world events                                                                             | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                  | offen        |
| 🟨 Teilweise      | `ui.logbook`                 | Logbook remains available and bounded                                                                                   | Retro/System-Log existiert; kein vollständiges Voidbound Logbook/Events-Modell.                      | offen        |
| ⬜ Offen          | `ui.live_event_refresh`      | Realtime loop refreshes event UI without full rerender                                                                  | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                  | offen        |
| 🔁 Bewusst anders | `ui.action_bindings`         | Canonical UI binder dispatch keeps interactive controls wired                                                           | Gleiches Architekturziel wird über typed Controller/Input-Adapter statt zentralem DOM-Binder gelöst. | offen        |
| ⬜ Offen          | `ui.info_hover`              | Compact hover info icons reveal secondary detail and disappear when pointer/focus leaves                                | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                  | offen        |
| ✅ Umgesetzt      | `ui.port_local_hub`          | Aufenthalt is a location-aware hub with local situation and focused on-site venues                                      | Docked-Port-UI mit echtem Markt, Crew und Ship/Loadout-Kontext ist vorhanden.                        | offen        |
| ⬜ Offen          | `ui.hive_tavern_placeholder` | Makropolwelten expose an Unterdeck-Schankstube whose rumor contact unlocks after day 21 while gambling remains inactive | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                  | offen        |

### smuggling

| Status       | Feature-ID                             | Voidbound-Feature                                                                                                                                                          | Sojourn-Bewertung                                                                                                               | Entscheidung |
| ------------ | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 🟨 Teilweise | `smuggling.hidden_hold_intel`          | The concealed cargo hold is completely hidden from UI until the paid tavern rumor unlocks its pirate-yard installation channel                                             | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| ⬜ Offen     | `smuggling.hidden_hold_intel_staged`   | The tavern informant teases an illegal opportunity, deferral preserves secrecy, return dialogue changes, and the actual hidden-hold channel is revealed only after payment | Schmuggel-/Zoll-Unterbau fehlt abgesehen von Ressourcen-Legalitätsdaten.                                                        | offen        |
| 🟨 Teilweise | `smuggling.hidden_hold_payment_action` | The 3000-Thrones tavern payment is reliably handled after modal rerenders and reveals the hidden-hold contacts only on successful payment                                  | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |

### trade

| Status       | Feature-ID                           | Voidbound-Feature                                                                                                                                                                                          | Sojourn-Bewertung                                                                                                                                                                                                                                          | Entscheidung |
| ------------ | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 🟨 Teilweise | `trade.charter_gate`                 | Commodity commerce requires a trade charter                                                                                                                                                                | Handelsmandate steuern Hafenhandel; Startkapitäne besitzen ein unabhängiges Grundmandat.                                                                                                                                                                   | offen        |
| 🟨 Teilweise | `trade.independent_charter`          | Independent charter costs Thrones and supports custom identity                                                                                                                                             | Unabhängiges Mandat mit Gebühr beim erneuten Erwerb; freie Namenswahl fehlt.                                                                                                                                                                               | offen        |
| 🟨 Teilweise | `trade.house_charters`               | Veylan/Mercator house charters apply house rules                                                                                                                                                           | Veylan und Mercator haben reale Beitrittskosten, Gebühren und Schutzverträge.                                                                                                                                                                              | offen        |
| ✅ Umgesetzt | `trade.house_exit`                   | House charter can be cancelled                                                                                                                                                                             | Mitgliedschaft kann ohne Rückerstattung beendet werden.                                                                                                                                                                                                    | offen        |
| ✅ Umgesetzt | `trade.independent_exit`             | Independent charter can be dissolved without refund                                                                                                                                                        | Unabhängiges Mandat kann ohne Rückerstattung gekündigt werden.                                                                                                                                                                                             | offen        |
| 🟨 Teilweise | `trade.house_protection`             | House charter reduces passive corsair interceptions                                                                                                                                                        | Hausvertrag schützt gegen die vereinbarte Piratenfraktion bei passiver Jagd.                                                                                                                                                                               | offen        |
| ✅ Umgesetzt | `trade.local_buy`                    | Local commodity purchase changes credits, cargo and stock                                                                                                                                                  | Käufe verändern Credits, Cargo und Marktbestand.                                                                                                                                                                                                           | offen        |
| ✅ Umgesetzt | `trade.local_sell`                   | Local commodity sale produces authoritative payout                                                                                                                                                         | Verkäufe verändern Cargo, Credits und Marktbestand.                                                                                                                                                                                                        | offen        |
| 🟨 Teilweise | `trade.sell_all`                     | Sell-all flow clears eligible cargo                                                                                                                                                                        | Grundlage ist vorhanden, aber das vollständige Voidbound-Verhalten ist noch nicht erreicht.                                                                                                                                                                | offen        |
| ✅ Umgesetzt | `trade.cargo_direct_sale`            | Cargo tab exposes direct sell controls                                                                                                                                                                     | Cargo-first Trading erlaubt direkten Verkauf aus dem angedockten UI.                                                                                                                                                                                       | offen        |
| 🟨 Teilweise | `trade.navigation_tabs`              | Trade tabs and responsive main navigation preserve cargo-first trade access                                                                                                                                | Grundlage ist vorhanden, aber das vollständige Voidbound-Verhalten ist noch nicht erreicht.                                                                                                                                                                | offen        |
| ✅ Umgesetzt | `trade.system_market`                | System market compares known/estimated prices                                                                                                                                                              | Systemmarkt/Intel mit Routenmöglichkeiten und alternden Informationen vorhanden.                                                                                                                                                                           | offen        |
| ⬜ Offen     | `trade.danger_region_filter`         | System-market and cargo route comparisons can independently hide fixed green/yellow/red world-zone destinations; personal progression never recolors the geography                                         | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                        | offen        |
| 🟨 Teilweise | `trade.risk_economy`                 | Dangerous trade regions carry a logistics price premium while high-value ores concentrate in dangerous mining regions                                                                                      | Grundlage ist vorhanden, aber das vollständige Voidbound-Verhalten ist noch nicht erreicht.                                                                                                                                                                | offen        |
| 🟨 Teilweise | `trade.system_market_route_intent`   | System-market route buttons are visible without opening details and carry buy/sell arrival intent to the destination trade screen                                                                          | Grundlage ist vorhanden, aber das vollständige Voidbound-Verhalten ist noch nicht erreicht.                                                                                                                                                                | offen        |
| ⬜ Offen     | `trade.price_colors`                 | Effective purchase prices retain five price bands/legend                                                                                                                                                   | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                        | offen        |
| ✅ Umgesetzt | `trade.logistics_fee`                | Logistics skill changes sale fee                                                                                                                                                                           | Logistik-Stationsleistung steuert die tatsächliche Verkaufsgebühr und die im Port/Systemmarkt angezeigten Nettoverkaufspreise; Schiffe ohne Logistikstation erhalten keinen Bonus.                                                                         | übernehmen   |
| ⬜ Offen     | `trade.restricted_fees`              | Restricted goods pay local regulatory fees                                                                                                                                                                 | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                        | offen        |
| ✅ Umgesetzt | `trade.market_situations`            | Market situations modify affected prices and expire                                                                                                                                                        | Zeitlich begrenzte lokale/sektorweite Marktsituationen verändern Preise und laufen aus.                                                                                                                                                                    | offen        |
| ✅ Umgesetzt | `trade.market_simulation`            | Market simulation preserves resource circulation                                                                                                                                                           | Tägliche Produktion/Verbrauch/Nachfrage/Resource-Circulation ist umgesetzt.                                                                                                                                                                                | offen        |
| 🟨 Teilweise | `trade.market_sabotage`              | Frachter can hire exclusive existing corsairs to sabotage a needed import resource; blockade start produces a live price/status overlay and world event, while civilian NPC routing reacts to the blockade | Reale exklusive Korsarenaufträge (7/10/14 Tage), Start nach vollständiger Ankunft, Depotverluste mit Ressourcenbilanz, Handelsumleitung und Livepreise im Auftragsfenster. Eigenständiger Karten-Event-Overlay und Voidbound-Prognosemodell bleiben offen. | ändern       |
| 🟨 Teilweise | `economy.career_progression_balance` | Legal market spreads are constrained so trade remains lucrative without collapsing hull progression into a few oracle-perfect routes                                                                       | Grundlage ist vorhanden, aber das vollständige Voidbound-Verhalten ist noch nicht erreicht.                                                                                                                                                                | offen        |
| ✅ Umgesetzt | `trade.market_intel`                 | Sensor market intel stores age/history rather than fabricating data                                                                                                                                        | Sensorcrew und Sensorhardware bestimmen Reichweite und Alter der Marktinformationen; alte Daten stammen aus echten historischen Snapshots und fehlende Historie wird nicht erfunden.                                                                       | übernehmen   |
| ⬜ Offen     | `trade.port_intel_broker`            | Paid local trade intelligence reveals and refreshes targeted best buy/sell market data                                                                                                                     | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                        | offen        |
| 🟨 Teilweise | `trade.route_profit`                 | Best-sale route uses actual fees/fuel/charter effects                                                                                                                                                      | Routenfinder berücksichtigt nun die aktive Logistikgebühr; Player-Fuel und Chartereffekte sind noch nicht vollständig äquivalent.                                                                                                                          | offen        |
| 🟨 Teilweise | `trade.crew_profit_share`            | Crew profit shares are charged on realised income                                                                                                                                                          | Crew-Anteile existieren als Daten/Share-Rate; vollständige Belastung realisierter Gewinne ist noch nicht äquivalent abgesichert.                                                                                                                           | offen        |
| ⬜ Offen     | `trade.faction_reputation`           | Trading/faction actions can change reputation                                                                                                                                                              | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                        | offen        |

### npc

| Status       | Feature-ID                  | Voidbound-Feature                                                                                                                                                                      | Sojourn-Bewertung                                                                        | Entscheidung |
| ------------ | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------ |
| 🟨 Teilweise | `npc.population`            | Civilian and corsair NPC populations spawn                                                                                                                                             | Persistente zivile/patrol NPCs vorhanden; vollständige zivile + Corsair-Ökologie fehlt.  | offen        |
| 🟨 Teilweise | `npc.population_continuity` | Destroyed trader, miner and salvager traffic is replaced after a delayed registration window so long-term corsair losses cannot permanently collapse the civilian economy              | Bei mehrfachen unbezahlbaren Niederlagen zeitverzögerte Nachfolger aus begrenztem Fonds. | offen        |
| 🟨 Teilweise | `npc.ship_progression`      | Established civilian captains can spend accumulated profits on their role-specific Mk-IV hull at a real shipyard; subsequent route policy automatically re-evaluates the stronger ship | Zivile NPCs können in echten Werften bezahlte Mk-IV-Rümpfe erwerben.                     | offen        |
| ✅ Umgesetzt | `npc.component_progression` | Civilian NPCs purchase persistent reactor/engine/shield/hull/sensor/weapon upgrades at real shipyards; derived speed, fuel efficiency and route capability use the installed loadout   | NPCs kaufen persistente, rollenpriorisierte Komponenten-Upgrades an Werften.             | offen        |
| ✅ Umgesetzt | `npc.physical_fuel`         | Civilian NPC travel consumes persistent fuel, plans refuelling legs through real service locations and resumes the final economic destination after intermediate stops                 | NPC-Flüge verbrauchen Fuel, planen Tankstopps und setzen das Endziel danach fort.        | offen        |
| 🟨 Teilweise | `npc.capital_sinks`         | Long-running civilian profits pay crew, maintenance, insurance and periodic reinvestment/dividends so liquid cash does not compound without bound                                      | Tägliche NPC-Betriebskosten werden abgezogen; Versicherungen und Dividenden fehlen.      | offen        |

### salvage

| Status       | Feature-ID                | Voidbound-Feature                                                                                                                                                                            | Sojourn-Bewertung                                                                                                                                                                                                                                                                      | Entscheidung |
| ------------ | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 🟨 Teilweise | `salvage.distress_rescue` | Salvage ships receive distress calls with variable technical damage, best-technician diagnosis, repair or physical towing, critical evacuation and rare zone-weighted corsair boarding traps | Dynamische Hilferufe erzeugen variable Schadenslagen mit Diagnose über Engineering, Reparatur, Abschleppentscheidung, kritischer Evakuierung und seltenem taktischem Boarding-Hinterhalt. Voidbounds physische Schleppreise/volle Zonengewichtung ist noch nicht vollständig portiert. | übernehmen   |

### npc

| Status       | Feature-ID                     | Voidbound-Feature                                                                                                                                                                                        | Sojourn-Bewertung                                                                                                                                                                                                                                                                                                       | Entscheidung |
| ------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| ✅ Umgesetzt | `npc.civilian_visibility`      | Civilian traffic remains visible through transponders                                                                                                                                                    | Zivile NPC-Schiffe werden über eine sensor- und hardwareabhängige Transponderreichweite sichtbar; die Sternkarte zeigt nicht mehr global alle NPCs.                                                                                                                                                                     | übernehmen   |
| 🟨 Teilweise | `npc.corsair_stealth`          | Corsairs retain shorter tactical detection range                                                                                                                                                         | Voidbounds verkürzte Corsair-Erfassungs- und Identifikationsreichweiten sind im Sensor-Contact-Service exakt portiert; eine echte Corsair-Population fehlt noch.                                                                                                                                                        | übernehmen   |
| 🟨 Teilweise | `npc.trade_charters`           | Civilian NPCs receive Veylan/Mercator trade charters                                                                                                                                                     | NPC-Frachter erhalten Veylan-, Mercator- oder unabhängige Charter mit realen Preisfolgen.                                                                                                                                                                                                                               | offen        |
| ✅ Umgesetzt | `npc.trade_routes`             | Civilian NPCs buy, move and sell cargo                                                                                                                                                                   | NPC-Händler kaufen physisch, reisen und verkaufen gegen denselben Marktstate wie der Spieler; Zielwahl nutzt persönliches, alterndes Markt-Intel und läuft über Andocken, Liegezeit, Denken, Laden, Startvorbereitung und Flug statt Sofortentscheidungen.                                                              | übernehmen   |
| ✅ Umgesetzt | `npc.resource_side_trade`      | Miner and salvager NPCs choose their work destination first, then may use only ordinary cargo space for one profitable low-detour trade stop before continuing to the original job                       | Mining-/Salvage-NPCs können auf dem Weg zum Job profitablen Nebenhandel durchführen; auch dieser verwendet ausschließlich das persönliche Markt-Intel des NPCs.                                                                                                                                                         | übernehmen   |
| ✅ Umgesetzt | `npc.personal_route_planning`  | Civilian NPCs use the shared geometric route planner with capability- and temperament-dependent safe/balanced/fast policies that automatically adapt when their ship strength changes                    | NPC-Routenpolitik nutzt den gemeinsamen Planner und wird zusätzlich durch persistente Risikobereitschaft, Geduld, Profitfokus, Routinen und bevorzugte Märkte beeinflusst.                                                                                                                                              | übernehmen   |
| ⬜ Offen     | `npc.travel_corsair_risk`      | Existing corsair NPCs can intercept travelling NPCs along their actual route; personal red space increases contact range and attack pressure while stronger NPCs can treat the same world space as safer | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                                                                                     | offen        |
| ⬜ Offen     | `npc.travel_raid_repair_delay` | NPCs damaged by a strategic corsair interception actually pause for field repairs before resuming the stored route                                                                                       | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                                                                                     | offen        |
| 🟨 Teilweise | `npc.financial_integrity`      | NPC accounts cannot remain invalid/negative                                                                                                                                                              | Transaktionen schützen viele Invarianten; der vollständige Voidbound Audit/Repair-Unterbau fehlt.                                                                                                                                                                                                                       | offen        |
| ✅ Umgesetzt | `npc.resource_work`            | Miner and salvager NPCs select sites and complete persistent work cycles                                                                                                                                 | NPC-Miner/Salvager verwenden dieselbe Autonomie-State-Machine wie Händler: Arbeitsflug, Working-Phase, sichtbarer Scan/Abbau bzw. Bergung, volle Fracht, Denk-/Startphase und Verkaufsflug.                                                                                                                             | übernehmen   |
| 🟨 Teilweise | `npc.market_sabotage`          | NPC traders can finance anonymous corsair blockades from profitable opportunities; hired corsairs are exclusive and other civilians weigh blockade risk before routing there                             | NPC-Frachter finanzieren opportunistische Blockaden aus eigener Kasse; dieselben exklusiven Korsaren und realen Reisen. Vollständiger spekulativer Einkauf-/Verkaufsplan aus Voidbound bleibt offen.                                                                                                                    | ändern       |
| 🟨 Teilweise | `npc.smuggling_inspections`    | NPC contraband concealment, Fleet scans, inspection choices, fines and confiscation remain deterministic and bounded                                                                                     | Drei physische Frachter betreiben risikobehafteten Handel mit illegaler Fracht; Hafenankunft und Patrouillen-Nähe lösen probabilistische Kontrollen aus. Flucht, Widerstand, Beschlagnahmung, Bußgelder und Verdachtsverfall existieren; Voidbounds vollständige strategische Zollgefechte, Markt- und Rufdruck fehlen. | offen        |
| ⬜ Offen     | `npc.corsair_hulls`            | Corsairs use corsair hull classes, not civilian freighters                                                                                                                                               | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                                                                                     | offen        |
| 🟨 Teilweise | `npc.simulation_performance`   | NPC simulation reuses ship-derived data and avoids redundant hourly patrol cargo scans                                                                                                                   | Service-Struktur reduziert redundante Arbeit; Voidbounds spezifischer Performance-Vertrag ist nicht vollständig portiert.                                                                                                                                                                                               | offen        |
| ⬜ Offen     | `npc.recovery`                 | Defeated patrol targets enter persistent recovery state                                                                                                                                                  | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                                                                                     | offen        |

### ship

| Status       | Feature-ID                 | Voidbound-Feature                                                    | Sojourn-Bewertung                                                                                                                                                                                                                   | Entscheidung |
| ------------ | -------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| ✅ Umgesetzt | `ship.starter_classes`     | Starter hulls keep class-specific slot counts and roles              | Mining, Freighter, Salvage und Patrol mit rollenspezifischen Stats/Hardpoints und Varianten vorhanden.                                                                                                                              | offen        |
| ⬜ Offen     | `ship.medium_classes`      | Mk4 hulls remain shipyard-only and arrive operational                | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                 | offen        |
| ✅ Umgesetzt | `ship.slot_normalization`  | Installed component layout survives normalization                    | Persistenter Loadout-Service hält typisierte Komponenten-Slots pro Schiff.                                                                                                                                                          | offen        |
| 🟨 Teilweise | `ship.component_picker`    | Component picker shows true before/after effects                     | Loadout-Konsole/Slot-Wechsel vorhanden; vollständige Vorher/Nachher-Picker-UX fehlt.                                                                                                                                                | offen        |
| ⬜ Offen     | `ship.weapon_configurator` | Weapon configurator preserves series/tier/modifiers                  | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                 | offen        |
| 🟨 Teilweise | `ship.weapon_tiers`        | Small/medium hull weapon tier limits remain enforced                 | Mk I–VI sind für alle acht Waffenfamilien definiert und Loadout-Tierlimits bleiben erzwungen; mittlere/Mk4-Hüllen und vollständige Configurator-UX fehlen noch.                                                                     | übernehmen   |
| ✅ Umgesetzt | `ship.weapon_roles`        | Shield/hull/allround weapon roles remain mechanically distinct       | Zehn Waffenfamilien besitzen explizite Allround-/Schild-/Hüllenrollen mit getrennten Schild-/Hüllenschäden; Spezialwaffen sind mechanisch mindestens etwa vierfach auf ihren Zieltyp fokussiert.                                    | übernehmen   |
| ✅ Umgesetzt | `ship.energy`              | Ship energy reports permanent and combat load separately             | Reaktoroutput sowie Base/Shield/Weapon/Combat-Last werden getrennt berechnet.                                                                                                                                                       | offen        |
| 🟨 Teilweise | `ship.energy_overfit`      | Combat-only systems may overfit while permanent load may not         | Energy-Snapshot bildet Combat-Last ab; vollständige Voidbound-Validierungsregeln fehlen.                                                                                                                                            | offen        |
| ⬜ Offen     | `ship.refuel`              | Port refuel charges correct credits and fills fuel                   | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                 | offen        |
| ⬜ Offen     | `ship.repair`              | Port repair quote and service restore hull                           | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                 | offen        |
| ⬜ Offen     | `ship.port_service_lock`   | Refuel/repair/shipyard actions reject travel/chase/combat/deep space | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                 | offen        |
| ⬜ Offen     | `ship.hull_purchase`       | Hull purchase migrates crew stations and capacities safely           | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                 | offen        |
| 🟨 Teilweise | `ship.loose_components`    | Loose ship components occupy cargo and can be stored                 | Salvage-Komponenten-Inventar vorhanden; Voidbounds Component-as-Cargo/Storage-Modell noch nicht vollständig.                                                                                                                        | offen        |
| ✅ Umgesetzt | `ship.salvage_research`    | Salvaged special components unlock meaningful variants               | Verkauf modifizierter Bergungskomponenten an einer Werft speichert pro Mk-Stufe den besten bekannten Effizienz-/Schadensbonus und schaltet daraus kaufbare Werftvarianten frei; Spieler und NPCs speisen denselben Forschungsstand. | übernehmen   |
| ✅ Umgesetzt | `ship.cargo_capacity`      | Normal and special cargo capacities remain enforced                  | Physische Cargo-Kapazitäten werden von Handel, Mining, Salvage und NPC-Arbeit genutzt.                                                                                                                                              | offen        |
| ✅ Umgesetzt | `ship.art`                 | Player/enemy hull art resolves to actual ship type                   | Player/NPC Renderer verwenden reale Rollen-/Variantenschiffsassets.                                                                                                                                                                 | offen        |

### equipment

| Status   | Feature-ID                     | Voidbound-Feature                                           | Sojourn-Bewertung                                               | Entscheidung |
| -------- | ------------------------------ | ----------------------------------------------------------- | --------------------------------------------------------------- | ------------ |
| ⬜ Offen | `equipment.market`             | Personal equipment can be bought/sold without trade charter | Persönliches Ausrüstungs-/Marktsystem ist noch nicht umgesetzt. | offen        |
| ⬜ Offen | `equipment.equip`              | Inventory items can be equipped and unequipped              | Persönliches Ausrüstungs-/Marktsystem ist noch nicht umgesetzt. | offen        |
| ⬜ Offen | `equipment.skill_requirements` | High-tier weapons respect combat skill requirements         | Persönliches Ausrüstungs-/Marktsystem ist noch nicht umgesetzt. | offen        |
| ⬜ Offen | `equipment.bonuses`            | Gear bonuses feed effective station/combat stats            | Persönliches Ausrüstungs-/Marktsystem ist noch nicht umgesetzt. | offen        |

### crew

| Status       | Feature-ID                | Voidbound-Feature                                                                                                               | Sojourn-Bewertung                                                                                                                         | Entscheidung |
| ------------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 🟨 Teilweise | `crew.roster_catalog`     | Hireable crew catalogue has unique identities, stats and dialogue                                                               | Alle 26 Voidbound-Hireables mit Kernstats wurden migriert; Portraits/Dialogtiefe fehlen absichtlich noch.                                 | offen        |
| ⬜ Offen     | `crew.voice_profiles`     | Crew voice profiles and conversation/departure extensions remain active                                                         | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                       | offen        |
| ⬜ Offen     | `crew.servitor_stations`  | Starter station posts are filled by servitors                                                                                   | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                       | offen        |
| 🟨 Teilweise | `crew.hire_request`       | Anfragen opens individual candidate dialogue                                                                                    | Echte Kandidaten können im Port angeworben werden; individuelle Dialogstufen sind noch nicht äquivalent.                                  | offen        |
| 🟨 Teilweise | `crew.hire_accept_reject` | Hiring requires explicit accept/reject and produces individual responses                                                        | Hire-Mechanik existiert; explizite Accept/Reject-Reaktionen aus Voidbound fehlen.                                                         | offen        |
| ⬜ Offen     | `crew.rivals`             | Rival crew pairs can block each other                                                                                           | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                       | offen        |
| ⬜ Offen     | `crew.friends`            | Friendly crew pairs recognize/recommend each other                                                                              | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                       | offen        |
| 🟨 Teilweise | `crew.dismiss_rehire`     | Dismissal/rehire preserves persistent character state                                                                           | Dismiss existiert; langfristig persistenter Rehire-State ohne vollständiges Save-System noch nicht äquivalent.                            | offen        |
| ✅ Umgesetzt | `crew.station_assignment` | Crew can be assigned to ship stations                                                                                           | Crew kann typisierten Schiffsstationen zugewiesen werden und beeinflusst Runtime-Stats.                                                   | offen        |
| ✅ Umgesetzt | `crew.station_training`   | Station duty accrues training over world time                                                                                   | Stationsdienst-Training/Progression ist als Foundation umgesetzt.                                                                         | offen        |
| ✅ Umgesetzt | `crew.combat_training`    | Combat participation accrues combat training                                                                                    | Combat-Training ist in der Crew-Foundation umgesetzt.                                                                                     | offen        |
| ✅ Umgesetzt | `crew.capacity`           | Crew berths/minimum manning are enforced by hull                                                                                | Crew-Kapazität und Manning-Penalties pro Hull sind umgesetzt.                                                                             | offen        |
| 🟨 Teilweise | `crew.morale`             | Motivation reacts to decisions and affects station output                                                                       | Motivation/Loyalty und Performance-Effekt vorhanden; entscheidungsgetriebener Morale-Loop fehlt.                                          | offen        |
| 🟨 Teilweise | `crew.loyalty`            | Loyalty changes slower than motivation                                                                                          | Loyalty existiert im State; langsame Verhaltensprogression aus Voidbound fehlt.                                                           | offen        |
| ⬜ Offen     | `crew.relationships`      | Directed relationships and memories persist                                                                                     | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                       | offen        |
| ⬜ Offen     | `crew.conversations`      | Crew conversations queue, resolve and produce visible consequences                                                              | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                       | offen        |
| ⬜ Offen     | `crew.talk_pacing`        | Normal crew conversations obey need/cooldown pacing                                                                             | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                       | offen        |
| ⬜ Offen     | `crew.stories`            | Multi-stage crew story follow-ups preserve history                                                                              | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                       | offen        |
| ⬜ Offen     | `crew.hugo_story`         | Hugo is a campaign-owned elite recruit whose pirate-base introduction leads into a persistent charter-linked criminal storyline | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                       | offen        |
| ⬜ Offen     | `crew.departures`         | Repeated unresolved grievances can schedule safe harbor departure                                                               | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                       | offen        |
| 🟨 Teilweise | `crew.injury_healing`     | Injury state persists/heals and affects crew stories                                                                            | Injury/Incapacitation beeinflusst Assignment/Boarding; zeitbasierte Heilung/Story-Verknüpfung fehlt.                                      | offen        |
| 🟨 Teilweise | `crew.card_layout`        | Roster and hire candidates use portrait-left summary cards with ship skills below and responsive 3/2/1 columns                  | Echte Crew erscheint im Port-UI und zeigt alle sieben Stationsskills; Portrait-/Responsive-Card-UX ist noch nicht vollständig äquivalent. | offen        |
| ⬜ Offen     | `crew.character_header`   | Character sheet keeps portrait/identity left and character navigation plus Crew action on the right                             | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                       | offen        |

### operations

| Status       | Feature-ID           | Voidbound-Feature                                                                                                                                                | Sojourn-Bewertung                                                                                                                                                                   | Entscheidung |
| ------------ | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| ✅ Umgesetzt | `operations.hub`     | Operations hub exposes mining, salvage and patrol modes                                                                                                          | Aufträge & Konzessionen verbindet Blockaden, Bergbau und Patrouillen mit der laufenden Simulation.                                                                                  | ändern       |
| ⬜ Offen     | `mining.quote`       | Mining quote exposes yield, fuel and duration                                                                                                                    | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                 | offen        |
| 🟨 Teilweise | `mining.prospecting` | Mining zones require prospecting before extraction and reveal estimated seams plus intrinsic resource value                                                      | Optionale bezahlte Prospektion mit Schätzband, endlichen Vorkommen und tatsächlichem Verbrauch durch Spieler und NPCs. Allgemeiner Asteroidenabbau bleibt ohne Prospektion möglich. | ändern       |
| ✅ Umgesetzt | `mining.claims`      | Players can register persistent low-cost mining claims, navigate back to them and abandon them                                                                   | Bezahlte Schürfrechte, Rücknavigation, Aufgabe und Erschöpfung; detached JSON-Snapshots, keine Savegame-Persistenz.                                                                 | ändern       |
| 🟨 Teilweise | `mining.npc_claims`  | NPC miners create, fully fund, evaluate, abandon and contest mining claims; players can steal claims with sensor, compensation and captain-relation consequences | NPC-Miner erwerben bezahlte Konzessionen; konkurrierende Miner zahlen echte Gebühren an Eigentümer. Diebstahl-/Sensor-Taktiken aus Voidbound bleiben offen.                         | ändern       |

### npc

| Status   | Feature-ID               | Voidbound-Feature                                                                                                                       | Sojourn-Bewertung                                                   | Entscheidung |
| -------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------ |
| ⬜ Offen | `npc.captain_reputation` | NPC captains keep a persistent personal reputation toward the player, shown in the captain overview and used by claim-conflict behavior | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden. | offen        |

### operations

| Status       | Feature-ID                     | Voidbound-Feature                                                                                                                                                          | Sojourn-Bewertung                                                                                                                                                                                                                                                          | Entscheidung |
| ------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| ⬜ Offen     | `mining.deep_inclusions`       | Prospected seams can contain deep signatures that require survey and multi-day deep extraction with stability risk                                                         | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                                        | offen        |
| ⬜ Offen     | `mining.claim_tactics`         | Player and NPC claim thieves can wait outside sensor range, detect counter-scans and use feigned departure to catch theft                                                  | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                                        | offen        |
| 🟨 Teilweise | `mining.run`                   | Mining is a multi-day interruptible work operation; ore is booked only after completed work and foreign claim detection is checked during elapsed time                     | Physisches Local-Space-Mining unterstützt jetzt ALLE oder gezielt 1–2 analysierte Ressourcen; nicht gewählte Vorkommen verlieren beim selektiven Abbau mit halber Rate Material als Verschnitt. Voidbounds mehrtägige unterbrechbare Operation/Claim-Prüfung fehlt weiter. | offen        |
| 🟨 Teilweise | `mining.dynamic_events`        | Mining shifts can pause for persistent decision events with safe/risky choices, yield/time/damage consequences, rare inclusions, deeper signatures and competitor pressure | Mining-Events mit Entscheidungen existieren; Claims/Deep-Inclusions/Competitor-Stack fehlt.                                                                                                                                                                                | offen        |
| ⬜ Offen     | `salvage.standard`             | Standard salvage cycles consume time and generate salvage                                                                                                                  | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                                        | offen        |
| 🟨 Teilweise | `salvage.progression`          | Routine salvage has increased baseline yield and dedicated special-cargo capacity so progression does not depend only on rare jackpot wrecks                               | Routine-Salvage und physische Bergung existieren; Special-Cargo/Progression-Tuning ist unvollständig.                                                                                                                                                                      | offen        |
| ✅ Umgesetzt | `salvage.special_events`       | Timed special salvage signals can spawn and be pursued                                                                                                                     | Zeitlich begrenzte Bergungssignale erscheinen als dynamische Sternkartenziele, können direkt angeflogen werden, öffnen eine persistente Event-Wrackkarte und werden nach Abschluss entfernt. Maximal drei Bergungsereignisse sind gleichzeitig aktiv.                      | übernehmen   |
| 🟨 Teilweise | `salvage.sensor_wrecks`        | Sensor wreck detection depends on range/officer state                                                                                                                      | Die exakte sensorabhängige Wrackreichweite ist portiert; der lokale Wrackscan existiert, aber sektorweite versteckte/dynamische Wrackentdeckung fehlt noch.                                                                                                                | übernehmen   |
| ✅ Umgesetzt | `salvage.boarding_wreck`       | Boardable wrecks can spawn and enter boarding flow                                                                                                                         | Bewachte Wracks: Hex-Boarding, Bergung erst nach Sieg freigegeben.                                                                                                                                                                                                         | offen        |
| ⬜ Offen     | `salvage.component_extract`    | Wreck component extraction advances world time                                                                                                                             | Physische Schiffskomponenten können aus Wracks geborgen werden.                                                                                                                                                                                                            | offen        |
| ✅ Umgesetzt | `salvage.component_value`      | Better salvaged components have higher intrinsic value                                                                                                                     | Geborgene Komponenten werden aus Basiswert, Seltenheit und realem Effizienz-/Schadensbonus bewertet; bessere Sondervarianten erzielen entsprechend höhere Werftwerte.                                                                                                      | übernehmen   |
| 🟨 Teilweise | `salvage.component_install`    | Salvaged components can be retained/installed under capacity rules                                                                                                         | Recovered Components + Loadout-Unterbau vorhanden; vollständiger Retain/Install/Capacity-Flow fehlt.                                                                                                                                                                       | offen        |
| ⬜ Offen     | `salvage.relics`               | Relics can be sold or turned in to their faction                                                                                                                           | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                                        | offen        |
| ⬜ Offen     | `salvage.departure_protection` | Completed special salvage grants short encounter protection                                                                                                                | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.                                                                                                                                                                                                        | offen        |

### patrol

| Status       | Feature-ID                      | Voidbound-Feature                                              | Sojourn-Bewertung                                                                                                                                                                                                          | Entscheidung |
| ------------ | ------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| ✅ Umgesetzt | `patrol.mandate`                | Imperial patrol mandate is issued only at authorized locations | Sicherheitsmandat am zivilen Hafen mit Patrouillenschiff; zivile Angriffe entziehen das Mandat und senken den Ruf.                                                                                                         | ändern       |
| 🟨 Teilweise | `patrol.security_mode`          | Security patrol mode requires an imperial mandate              | Bezahlte Handelsweg- und Piratenaufträge, reale Zielverfolgung und Kampfabschluss, Ränge, Frist und einmalige Hafenauszahlung. Kein vollständiger Voidbound-Moduswechsel.                                                  | ändern       |
| ⬜ Offen     | `patrol.distress_events`        | Corsair attacks can create distress events                     | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden.                                                                                                     | offen        |
| ⬜ Offen     | `patrol.distress_pursuit`       | Patrol distress pursuit starts a real chase/combat             | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden.                                                                                                     | offen        |
| ⬜ Offen     | `patrol.piracy_revokes_mandate` | Civilian piracy revokes imperial patrol mandate                | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden.                                                                                                     | offen        |
| 🟨 Teilweise | `sensors.contacts`              | Sensor contact identification depends on distance/type         | Sternkartenkontakte werden nach Sensorcrew, Sensorhardware und Kontaktart gefiltert; zivile Transponder sowie verkürzte Corsair-Erfassungs-/Identifikationsreichweiten sind portiert. Unterdrücken/Ignore-Flow fehlt noch. | übernehmen   |
| ⬜ Offen     | `sensors.suppression`           | Ignored contacts can be suppressed and reset at safe harbor    | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden.                                                                                                     | offen        |

### smuggling

| Status       | Feature-ID                    | Voidbound-Feature                                                    | Sojourn-Bewertung                                                                                                               | Entscheidung |
| ------------ | ----------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| ✅ Umgesetzt | `smuggling.legality`          | Resources preserve legal/restricted/illegal categories               | Äquivalentes Kernverhalten ist in Sojourn main vorhanden.                                                                       | offen        |
| 🟨 Teilweise | `smuggling.ui_bindings`       | Smuggling and mandatory customs controls stay wired to their actions | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| 🟨 Teilweise | `smuggling.hidden_hold`       | Hidden cargo hold can be installed under its conditions              | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| ✅ Umgesetzt | `smuggling.hidden_transfer`   | Cargo can move into/out of hidden storage with capacity limits       | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| 🟨 Teilweise | `smuggling.pirate_protection` | Pirate protection can be accepted and tied to a corsair faction      | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| ✅ Umgesetzt | `smuggling.protection_fee`    | Pirate protection charges 5% only on illegal sales                   | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| 🟨 Teilweise | `smuggling.suspicion`         | Smuggling activity changes visible suspicion/control risk            | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| ⬜ Offen     | `smuggling.illegal_supply`    | Illegal resources use separate black-market supply stabilization     | Schmuggel-/Zoll-Unterbau fehlt abgesehen von Ressourcen-Legalitätsdaten.                                                        | offen        |

### customs

| Status       | Feature-ID                  | Voidbound-Feature                                                       | Sojourn-Bewertung                                                                                                               | Entscheidung |
| ------------ | --------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| ✅ Umgesetzt | `customs.harbor_trigger`    | Harbor customs inspections can trigger without pre-revealing contraband | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| ✅ Umgesetzt | `customs.patrol_trigger`    | Patrol inspections can trigger in space                                 | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| ✅ Umgesetzt | `customs.false_positive`    | Legal cargo can rarely produce a false-positive inspection              | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| ✅ Umgesetzt | `customs.mandatory_modal`   | Open customs encounters block underlying market/UI                      | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| 🟨 Teilweise | `customs.papers`            | Player can submit freight papers                                        | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| 🟨 Teilweise | `customs.bribe`             | Harbor inspection supports discrete payment attempt                     | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| ✅ Umgesetzt | `customs.physical_scan`     | Contraband scan occurs only on physical inspection                      | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| 🟨 Teilweise | `customs.escape_resist`     | Space inspection supports escape/armed resistance outcomes              | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| ✅ Umgesetzt | `customs.confiscation_fine` | Detected contraband can be confiscated and fined                        | Voidbound-Teilmechanik auf Sojourn mit realem Frachtraum, Kontrollen und Aktionen umgesetzt; fehlende Parität siehe Review-Log. | offen        |
| ⬜ Offen     | `customs.context_artwork`   | Space and harbor inspections use distinct final officer artwork         | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden.          | offen        |

### smuggling

| Status   | Feature-ID                | Voidbound-Feature                                                               | Sojourn-Bewertung                                                        | Entscheidung |
| -------- | ------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------ |
| ⬜ Offen | `npc.smuggling_detection` | NPC patrols use anomalies/false positives rather than omniscient smuggler flags | Schmuggel-/Zoll-Unterbau fehlt abgesehen von Ressourcen-Legalitätsdaten. | offen        |

### combat

| Status            | Feature-ID                      | Voidbound-Feature                                                                                                                        | Sojourn-Bewertung                                                                                                                                                                                                                                                                                                                                                                                      | Entscheidung |
| ----------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| ✅ Umgesetzt      | `combat.start`                  | Ship combat initializes from actual enemy hull/source                                                                                    | Sternkartenkontakte werden als reale NPC-Schiffe verfolgt; bei physischem Kontakt startet der strategische Kampf mit tatsächlichem Schiffstyp, aktuellem NPC-Hüllenstatus und montierten Waffen.                                                                                                                                                                                                       | übernehmen   |
| ⬜ Offen          | `combat.pirate_threat_tiers`    | Persistent corsairs resolve into distinct light, heavy and marauder combat profiles with staggered engagement distances and weapon tiers | Der strategische Voidbound-Schiffskampf ist in Sojourn noch nicht umgesetzt.                                                                                                                                                                                                                                                                                                                           | offen        |
| ⬜ Offen          | `combat.patrol_defeat_recovery` | Patrol hull defeats use a softer credits, cargo and tow-hull recovery curve while civilian defeat penalties retain legacy severity       | Der strategische Voidbound-Schiffskampf ist in Sojourn noch nicht umgesetzt.                                                                                                                                                                                                                                                                                                                           | offen        |
| ⬜ Offen          | `combat.realtime_timer`         | Combat timer/watchdog repairs stalled runtime combat                                                                                     | Der strategische Voidbound-Schiffskampf ist in Sojourn noch nicht umgesetzt.                                                                                                                                                                                                                                                                                                                           | offen        |
| 🟨 Teilweise      | `combat.weapon_fire`            | Player weapon fire consumes fire-control/cooldown and deals damage                                                                       | Der strategische Kampf feuert montierte Waffen automatisch nach ihren Cooldowns und wendet Schild-/Hüllenschaden, Trefferchance, Crew-Boni und Krits an; Die Sojourn-Feuerleitung und zeitweilige Energieausfälle sind integriert; vollständige Munitionspersistenz und exakte Voidbound-Feuerleit-Parität fehlen weiterhin.                                                                           | übernehmen   |
| 🔁 Bewusst anders | `combat.fire_control`           | Fire-control impulse count follows weapon slots                                                                                          | Sojourn nutzt einen schiffweiten Feuerleitentscheid mit 0,65 Sekunden Takt und eigenständige Waffen-Cooldowns. Geeignete Bugwaffen können als Salve gleichzeitig feuern, ohne die von der Slotzahl abhängigen Voidbound-Impulse zu übernehmen. Schnelle Repeater sind vom gemeinsamen Feuerleittakt begrenzt; Reichweite, Feuerwinkel, Schild-/Hüllenschäden und Crew-Multiplikatoren bleiben wirksam. | ändern       |
| ⬜ Offen          | `combat.shield_window`          | Shield break opens temporary hull-damage window                                                                                          | Der strategische Voidbound-Schiffskampf ist in Sojourn noch nicht umgesetzt.                                                                                                                                                                                                                                                                                                                           | offen        |
| ⬜ Offen          | `combat.pause`                  | Combat pause freezes cooldown/overload deadlines                                                                                         | Der strategische Voidbound-Schiffskampf ist in Sojourn noch nicht umgesetzt.                                                                                                                                                                                                                                                                                                                           | offen        |
| ✅ Umgesetzt      | `combat.flee`                   | Flee/retreat can resolve without corrupting navigation                                                                                   | Räumlicher Raumkampf unterstützt Flucht als echte Taktik: Schiffe brechen aus dem Gefechtsraum aus, der Kampf wird sauber beendet und bei lokalen Gefechten wird die Endposition in Mining-/Bergungsraum zurückgeschrieben.                                                                                                                                                                            | übernehmen   |
| ⬜ Offen          | `combat.victory`                | Victory resolves source event, cargo/components and corsair fate                                                                         | Der strategische Voidbound-Schiffskampf ist in Sojourn noch nicht umgesetzt.                                                                                                                                                                                                                                                                                                                           | offen        |
| ⬜ Offen          | `combat.defeat`                 | Defeat consistently reduces cargo and resolves combat                                                                                    | Der strategische Voidbound-Schiffskampf ist in Sojourn noch nicht umgesetzt.                                                                                                                                                                                                                                                                                                                           | offen        |
| ⬜ Offen          | `combat.overload_cooldown`      | Overload increases weapon cooldown                                                                                                       | Der strategische Voidbound-Schiffskampf ist in Sojourn noch nicht umgesetzt.                                                                                                                                                                                                                                                                                                                           | offen        |
| ⬜ Offen          | `combat.overload_drive`         | Severe overload can disable drive and prevent escape                                                                                     | Der strategische Voidbound-Schiffskampf ist in Sojourn noch nicht umgesetzt.                                                                                                                                                                                                                                                                                                                           | offen        |
| ⬜ Offen          | `combat.overload_shields`       | Shield impact overload can force collapse and delay regeneration                                                                         | Der strategische Voidbound-Schiffskampf ist in Sojourn noch nicht umgesetzt.                                                                                                                                                                                                                                                                                                                           | offen        |

### boarding

| Status       | Feature-ID                 | Voidbound-Feature                                                                                                                                                       | Sojourn-Bewertung                                                                                                                                              | Entscheidung |
| ------------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 🟨 Teilweise | `boarding.ship`            | Player can board eligible defeated/close enemy ship                                                                                                                     | Rückzug führt in den laufenden Raumkampf zurück; Prisenlogik teilweise.                                                                                        | offen        |
| 🟨 Teilweise | `boarding.simulation`      | Boarding resolver returns rounds/states and applies consequences                                                                                                        | Deterministische Tactical-Boarding-Runtime existiert; Konsequenzen/Integration sind unvollständig.                                                             | offen        |
| 🟨 Teilweise | `boarding.wreck`           | Wreck boarding uses the same resolver and preserves presentation state                                                                                                  | Große Wracksektionen und bewachte Spezialfunde nutzen Hex-Boarding.                                                                                            | offen        |
| 🟨 Teilweise | `boarding.save_restore`    | Active boarding/combat presentation survives save/load                                                                                                                  | Taktischer Browser-Checkpoint; Welt- und Karriere-Savegame fehlt.                                                                                              | offen        |
| 🟨 Teilweise | `boarding.tactical_hex`    | Ship and wreck boarding use the interactive hex encounter with AP movement, doors, directional cover, suppression, overwatch and melee disengagement                    | Hex-Movement, AP, Türen, Cover, Suppression und Melee sind vorhanden; volle Voidbound-Integration/Overwatch-Tiefe ist unvollständig.                           | offen        |
| ✅ Umgesetzt | `boarding.weapon_profiles` | Every current personal weapon has an explicit tactical profile; ranged weapons use distance spread and selected high-energy weapons can apply separate piercing effects | 18 aktive Fern- und 9 Nahkampfprofile; vier alte Fernkampfprofile bleiben für bestehende Ausrüstungs-IDs auflösbar. Distanzstreuung, Piercing und Sonderfunde. | offen        |

### save

| Status   | Feature-ID             | Voidbound-Feature                                            | Sojourn-Bewertung                                               | Entscheidung |
| -------- | ---------------------- | ------------------------------------------------------------ | --------------------------------------------------------------- | ------------ |
| ⬜ Offen | `save.autosave`        | Local autosave remains available                             | Kein vollständiges Save-/Import-/Schema-System in Sojourn main. | offen        |
| ⬜ Offen | `save.export_import`   | Export/import roundtrip preserves critical state             | Kein vollständiges Save-/Import-/Schema-System in Sojourn main. | offen        |
| ⬜ Offen | `save.schema`          | Only current save schema is accepted                         | Kein vollständiges Save-/Import-/Schema-System in Sojourn main. | offen        |
| ⬜ Offen | `save.rollback`        | Invalid/import storage failures do not overwrite live career | Kein vollständiges Save-/Import-/Schema-System in Sojourn main. | offen        |
| ⬜ Offen | `save.fractional_time` | Fractional world time survives save/load exactly             | Kein vollständiges Save-/Import-/Schema-System in Sojourn main. | offen        |

### audio

| Status       | Feature-ID               | Voidbound-Feature                                     | Sojourn-Bewertung                                                           | Entscheidung |
| ------------ | ------------------------ | ----------------------------------------------------- | --------------------------------------------------------------------------- | ------------ |
| 🟨 Teilweise | `audio.background_music` | Looping background music asset remains wired in index | Deep-Space-Ambience und optionaler Menü-Musikloop; keine Musik im Gameplay. | offen        |
| ⬜ Offen     | `audio.combat_sfx`       | Laser/macro/shield/hull combat sounds remain mapped   | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden.         | offen        |

### banner

| Status   | Feature-ID              | Voidbound-Feature                                                                  | Sojourn-Bewertung                                                                                                      | Entscheidung |
| -------- | ----------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------ |
| ⬜ Offen | `banner.editor`         | Independent charter banner editor composes frame, content and symbol atlas layers  | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `banner.house_identity` | Veylan/rogue and Mercator/chartist always resolve to the same house banner design  | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `banner.canvas_runtime` | Final banners use the asynchronous canvas compositor in content-symbol-frame order | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `banner.persistence`    | Custom layered banner/name and saved banner draft persist in player state          | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |

### factions

| Status   | Feature-ID      | Voidbound-Feature                                          | Sojourn-Bewertung                                                                                                      | Entscheidung |
| -------- | --------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------ |
| ⬜ Offen | `factions.view` | Faction screen renders all sector factions and reputations | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |

### pirate

| Status   | Feature-ID            | Voidbound-Feature                                                                                   | Sojourn-Bewertung                                                                                                      | Entscheidung |
| -------- | --------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------ |
| ⬜ Offen | `pirate.cash_tribute` | Pirate transit demands always offer an expensive Thrones buyout, including when no cargo is carried | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |

### ui

| Status   | Feature-ID                 | Voidbound-Feature                                                                                                                 | Sojourn-Bewertung                                                   | Entscheidung |
| -------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------ |
| ⬜ Offen | `ui.quest_log`             | Info contains a persistent Questlog with spoiler-aware current status and next-step guidance for Hugo and hidden-cargo storylines | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden. | offen        |
| ⬜ Offen | `ui.tavern_modal_controls` | Tavern rumor modal has no header close action; its staged bottom buttons are directly rebound after every render                  | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden. | offen        |

### campaign

| Status   | Feature-ID                         | Voidbound-Feature                                                                                                                                                                                                                                                                                    | Sojourn-Bewertung                                                                                                      | Entscheidung |
| -------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------ |
| ⬜ Offen | `campaign.infrastructure`          | Campaign-safe state, event hooks, quest/tavern providers, cargo/reward actions and persistent dynamic locations are exposed without concrete story coupling                                                                                                                                          | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `campaign.loader_profiles`         | Campaign packages are discovered through a manifest/loader boundary; production excludes opt-in test campaigns while the Mk-III profile remains manually launchable                                                                                                                                  | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `campaign.missing_cargo_001`       | Campaign 001 Fehlbestand exercises departure cargo loss, crew report, quest log, tavern investigation, dynamic marker, combat callback and rewards through CampaignAPI                                                                                                                               | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `campaign.missing_cargo_endings`   | Campaign 001 resolves victory by kill/spare choice and defeat as explicit persistent outcomes without leaving combat or quest state hanging                                                                                                                                                          | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `campaign.missing_cargo_summary`   | Campaign 001 restores stolen cargo on victory and presents a structured completion summary including rewards, losses and reputation                                                                                                                                                                  | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `campaign.test_mk3_refit`          | Optional test-only underdeck campaign installs Mk-III components into every available slot except the engine, which stays Mk I for power headroom                                                                                                                                                    | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `campaign.rogue_trader_expedition` | freier Händler expedition can scope the star map to a campaign-owned system, use campaign planet/frigate art, survive combat defeat locally and return to Helios-Mortis                                                                                                                              | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `campaign.three_headed_monkey`     | Custom_11 can be swindled into the pink replacement ship; while that campaign visual remains equipped, civilian ships entering or sweeping through an enlarged proximity radius trigger one of eight cyclic dry VOX exchanges at 100% chance, using only CampaignAPI plus sanctioned function layers | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |
| ⬜ Offen | `campaign.hotplug`                 | Missing active campaign code is represented as unavailable while preserving save state, hiding orphan markers and allowing safe departure/reinstallation                                                                                                                                             | Kein äquivalentes Sojourn-System auf main; Mechanik/Inhalt muss für Sojourn neu entschieden oder neu gestaltet werden. | offen        |

### ui

| Status   | Feature-ID               | Voidbound-Feature                                                                                                                      | Sojourn-Bewertung                                                   | Entscheidung |
| -------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------ |
| ⬜ Offen | `ui.modal_inert_cleanup` | Blocking UI modals cannot leave the main content permanently inert after they close; tavern dialog renders in the global overlay layer | Kein vollständiges äquivalentes Verhalten in Sojourn main gefunden. | offen        |

## Review-Log: PR #196 (2026-10-11)

**keine Statusänderung** an Voidbound-Feature-IDs. Harrowdrift-spezifische Optimierung der Breitseitensteuerung mit seitlichem RCS-Schub, Ausweichpläne nach ausbleibendem Schaden, KI-Enterentscheidungen und präzisere Minen-/Boarding-Telemetrie. Bestehende Voidbound-Paritätsbewertungen bleiben unverändert; die neuen KI-Verhaltensweisen sind noch nicht als vollständige Funktionsparität nachgewiesen.

## Review-Log: Kampf-Neuaufbau, Prototyp (2026-10-11)

**keine Statusänderung** der Voidbound-Feature-IDs. Erste isolierte Aktions-/Reaktions-Zustandsmaschine mit vier visuell unterschiedlichen Manövertypen und jeweils drei Reaktionen sowie erste Korrekturen an Projektilflugbahnen, Raketenoptik und Schildtreffern. Die neue Maschine ist noch nicht mit der laufenden Raumkampfsteuerung verbunden; die bestehende Voidbound-Paritätsbewertung wird daher nicht angehoben.

## Review-Log: PvP-Asteroiden und Traktor-Sichtbarkeit (2026-10-12)

**keine Statusänderung** der Voidbound-Feature-IDs. Die drei PvP-Testkarten verwenden die bestehende Harrowdrift-Asteroidenfeld-Generierung und den bestehenden prozeduralen Asteroidenrenderer; Kollisions-Asteroiden und rein optische Trümmer bleiben getrennt. Außerdem erscheinen Traktorimpulse visuell und die Duell-Lobby behält einen erreichbaren Startknopf. Es wurde keine weitere vollständige Voidbound-Funktionsparität behauptet.

## Review-Log: Kollisionsbedingte Neuplanung (2026-10-12)

**keine Statusänderung** der Voidbound-Feature-IDs. Ein direkter Schiffskontakt löst in Harrowdrift eine sofortige taktische Neubewertung außerhalb des regulären 8-Sekunden-Intervalls aus; Wiederholungen werden gedrosselt. Regressionstest ergänzt, ohne vollständige Voidbound-Parität zu behaupten.

## Pflege-Regel

Wenn ein Voidbound-Feature nach Sojourn portiert, verändert oder bewusst verworfen wird:

1. Feature-ID unverändert lassen.
2. Status aktualisieren.
3. Unter **Entscheidung** `übernehmen`, `ändern`, `verwerfen` oder `später` eintragen.
4. Sojourn-Test/Modul als Grundlage prüfen, bevor ein Feature auf **✅ Umgesetzt** gesetzt wird.
5. Review-Log für jeden Feature-/Test-/Resource-PR ergänzen.
6. Matrix vor dem Merge erneut gegen den PR-Stand prüfen.

## Quellen

### Voidbound

- `tests/feature-catalog.cjs`
- `tests/FEATURE_MATRIX.md`
- `tests/README.md`
- Runtime unter `js/`
- Kampagnen unter `campaigns/`

### Project Sojourn

- `docs/NPC_AUTONOMY.md`
- `docs/VOIDBOUND_CREW_SKILL_RUNTIME.md`
- `docs/ARCHITECTURE.md`
- `docs/ECONOMY_PORT_PLAN.md`
- Runtime unter `src/`
- Regressionstests unter `tests/`

## Review-Log (2026-10-12): PvP Asteroiden, Kamera und Navigation

**keine Statusänderung.** Der PvP-Kampf nutzt die Routenplanung aus `local-space-navigation.ts`, ergänzt elliptische Schildkontakte mit Treffer-Effekt und unterstützt Maus-Zoom sowie Kameraverschiebung. Die vollständige Gleichheit der dynamischen Asteroidenphysik mit der Kampagne ist weiterhin durch Laufzeittests zu verifizieren.

## Review-Log (2026-10-12): PvP-Asteroidenphysik

**keine Statusänderung.** Der PvP-Raumkampf wird an die bestehenden Kampagnenfunktionen `integrateAsteroids`, `resolveAsteroidCollisions` und `resolveShieldCollisions` angebunden. Die allgemeine Voidbound-Feature-Parität ändert sich dadurch nicht. Verifikation von Schildtreffern und Asteroidenimpulsen bleibt Teil der PR-Prüfung.

## Review-Log (2026-10-12): PvP-Kampfbild und Asteroidendichte

**keine Statusänderung.** Das PvP nutzt weiterhin die vorhandenen Asteroidenmodelle und die gemeinsame Physik. Der dichte Karten-Preset nutzt einen kleineren Raumausschnitt; die Bildschirmdarstellung von Laserimpulsen und Torpedos wurde an die Kameraskalierung angepasst.

## Review-Log (2026-10-12): Dichteres Duellfeld und Torpedogröße

**keine Statusänderung.** Für den dichten PvP-Preset werden zwei reproduzierbare Aufrufe des bestehenden Kampagnen-Asteroidengenerators kombiniert; die vorhandene Physik bleibt zuständig. Die Bildskalierung des Torpedos wurde auf ein Drittel des vorherigen Wertes reduziert.

## Review-Log (2026-10-12): Duellfeld-Mitte, Alpha-Analyse, Startbild

**keine Statusänderung.** Der dichte PvP-Preset verteilt weiterhin die originalen Kampagnen-Asteroiden über die gesamte Arena einschließlich der Mitte; Alpha erhält analysefreundlichere Startreserven und verzichtet auf gelenkte Raketen. Das vorhandene Startmenü-Bild bleibt unverändert, nur die Überlagerung wurde transparenter.

## Review-Log (2026-10-12): Asteroiden-KI, Impakte, Alpha, Verteilung

**keine Statusänderung.** Dichtes PvP-Feld mit deterministisch unregelmäßiger Verteilung; der eigene Action/Reaction-Pilot übernimmt Kampagnen-Routenplanung vor dem ersten Schub und verfolgt Hindernis-Wegpunkte. Masse großer Brocken erhöht, Waffenart bei Asteroiden-Treffern zur Effektanzeige transportiert und Alpha-Lebensdauer nur im Preset angehoben. Das vom Nutzer gelieferte Original-Startbild muss als Binärdatei noch in `public/startscreen-background.webp` übernommen werden.

## Review-Log (2026-10-12): Alpha-Laufzeit und Navigation

**keine Statusänderung.** Das Alpha-Analysegefecht verwendet weniger Waffenschaden und keine automatischen Minen, ohne die globale Kampfbalance anzupassen. Die Kampfnavigation prüft die vorausberechnete Bewegung und blockierte Wegpunkte. Die bereits akzeptierte Asteroidenverteilung und die vom Nutzer korrigierten Startscreen-Assets bleiben unverändert.

## Review-Log 2026-10-12: combat choreography resources

**keine Statusänderung.** A new shield-gated tractor asteroid projectile is introduced with tests and visual effects. Existing mine deployment and the twelve exchange reaction pairings are documented in COMBAT_CHOREOGRAPHY.md; no broad feature parity is claimed from static checks.

## Review-Log 2026-10-12: Traktor-Asteroidenwurf VFX

**keine Statusänderung.** Die vorhandene Asteroidenwurf-Mechanik erhält getrennte Erfassungs-, Heranzieh-, Auflade-, Flug- und Einschlagsdarstellungen sowie einen Phasentest. Kein zusätzlicher Voidbound-Paritätsstatus wird beansprucht; visuelle Spielprüfung bleibt erforderlich.

## Review-Log 2026-10-12: taktische Minen-Korridore

**keine Statusänderung.** Vorhandene Minen erhalten eine Prüfung der gegnerischen Anflugbahn, Abwurf ohne redundante Nahcluster und seitliches Ausweichen vor erkannten Minen. Es werden keine Minenvorräte erfunden; die Kollision und Zündung bleiben bei den bestehenden Minentypen. Ein gezieltes Traktor-Hineindrücken in Minenzonen ist hier noch nicht umgesetzt. Voidbound-Paritätsstatus unverändert.

## Review-Log (2026-10-12): Eigene Minen im bestehenden Traktorwurf

**keine Statusänderung.** Die vorhandene fünfphasige Asteroidenwurf-Pipeline akzeptiert alternativ ausschließlich bereits ausgelegte, scharfe **eigene** Minen. Gegnerminen sind ausdrücklich ausgeschlossen. Voraussetzung bleibt eigener Schildausfall, funktionierender Traktor, Reichweite und bestehender Cooldown. Minen nutzen ihre vorhandenen Schadenswerte; neue Minentypen oder ein separates Traktorsystem entstehen nicht. Die Voidbound-Feature-Parität bleibt unverändert.

## Review-Log (2026-10-12): Geometrische Kampfauswertung

**keine Statusänderung.** Die zwölf bestehenden Aktions-/Reaktions-Konstellationen werden anhand realer Fluggeometrie ausgewertet: Anfangs- und Enddistanz, geringster Abstand, Position und Blickwinkel. Erfolg und Fehlschlag werden mit Zeitmarke protokolliert und können die nächste Initiative beeinflussen. Die bewährte Trägheits- und RCS-Flugsteuerung bleibt erhalten; eine vollständige Voidbound-Parität wird nicht behauptet.

## Review-Log (2026-10-13): Ereignisgesteuerte Kampfreaktionen

**keine Statusänderung.** Die Exchange-Steuerung überwacht Schildausfall, erkannte fremde Minen, prognostizierte Kollisionen, fliehende Gegner und neu gestartete Traktorwürfe. Kritische Gefahren priorisieren sofortige Ausweich-/Neuorientierungsziele; gewöhnliche Reaktionen besitzen eine 3-s-Sperrzeit. Das Ziel bleibt kurz erhalten, ohne die existierende Trägheitsphysik zu ersetzen. Neue Regressionstests prüfen fünf Ereignisfamilien und Sperrzeit.

## Review-Log (2026-10-13): Reproduzierbare Duell-Telemetrie

**keine Statusänderung.** Festes Simulationsintervall (0,08 s), reproduzierbarer Seed, Kampflog mit Zeitmarken, Initiativ-/Exchange-Zählung, Reaktionszählung, Abstandsspanne, Restschilde/Hüllen sowie Textbericht für Duellanalysen. 45–60 s ist ein Auswertungsziel und keine künstlich erzwungene Kampfdauer. Der Runner akzeptiert explizite Schiffskonfigurationen und Arenen; eine vollständige Preset-Batch-Integration ist ein weiterer Schritt.

## Review-Log (2026-10-13): Analyse für neun Duell-Presets

**keine Statusänderung.** Alpha–Iota werden anhand ihrer echten Schiffe, Ausrüstung, Crew und festen Seeds (1001–1009) reproduzierbar ausgewertet. Das Duellmenü bietet einzelne Analysen mit optionalem Seed-Override und einen Lauf aller neun Testgefechte; Berichte werden als Text mit Zeitmarken exportiert. Die Arena-Auswahl wird berücksichtigt und Alpha verwendet dieselbe Analyse-Balance wie der reguläre Presetstart. Ohne manuelle Freigabe wird nichts nach main gemergt.

## Review-Log (2026-10-13): Austauschflug-Bremsen und RCS

**keine Statusänderung.** Der Exchange-Pilot reduziert seine Zielgeschwindigkeit vor nahen Wegpunkten, statt unterhalb von 95 Metern unbegrenzt den bisherigen Drift fortzusetzen. Konservativer Bremsweg berücksichtigt schwächere Gegen- und Seitentriebwerke. Erhöhte, weiterhin begrenzte RCS-Korrektur verringert Überflug und seitlichen Drift. Die reguläre strategische Flugsteuerung bleibt unverändert, nachdem eine zusätzliche Bremsregel den bestehenden Sternkarten-Kampftest blockierte. Keine Änderungen an Waffenschaden oder Seed-Logik. Die tatsächliche Trefferquote und Alpha-Dauer müssen mit den Duellberichten überprüft werden.

## Review-Log (2026-10-13): RCS-Gegenschub, Relativgeschwindigkeit und sichtbare Bremsdüsen

**keine Statusänderung.** Exchange-Flugsteuerung: höherer begrenzter Gegenschub (0,65) und seitlicher RCS-Schub (0,40), bei geringer Feinddistanz Relativgeschwindigkeit als Sollwert statt hartem Geschwindigkeitswechsel. Neue Telemetrie longitudinalThrust/lateralThrust im Combatant-Snapshot und Renderer statt festem Nullwert; vordere RCS können dadurch tatsächliches Bremsen darstellen. Initiator und Reaktor berücksichtigen beide den Gegner. Regressionstest für Gegenschub, Seitenschub, Snapshot und relative Bewegung. Keine Waffenschadensänderung; Qualität und Kampfdauer anhand Alpha-Bericht zu prüfen.

## Review-Log (2026-10-13): Alpha-Schadenskalierung korrigiert

**keine Statusänderung.** Alpha hatte als Beobachtungs-Preset achtfache Schilde, fünffache Hülle und 0,25-fachen Schaden; dadurch wurden in 45 Sekunden trotz Schusswechsel nur wenige Schildpunkte abgetragen. Für die weitere 45–60-s-Auswertung werden Alpha-Schilde auf Faktor 2, Hülle auf Faktor 3 und Schaden auf Faktor 0,75 gesetzt, gleichermaßen für sichtbares Duell und exportierte Preset-Analyse. Keine globale Waffen-Balanceänderung; reale Dauer und Trefferquote bleiben per Log zu messen.

## Review-Log (2026-10-13): Alpha-Sonderfaktoren vollständig entfernt

**keine Statusänderung.** Auf Nutzerwunsch werden Alpha-Schild, Alpha-Hülle und Alpha-Waffenschaden nicht mehr mit einem Sonderfaktor multipliziert (Faktor 1 = Originalwerte). Das gilt gleichermaßen für das spielbare Alpha-Duell und die Preset-Telemetrie. Andere vorhandene schiffsspezifische Werte und globale Spielmechaniken bleiben unverändert. Frühere Balanceversuche mit Faktoren 8/5/0,25 und 2/3/0,75 sind hiermit überholt.

## Review-Log (2026-10-13): Ziel anvisieren / Nachführwinkel

**keine Statusänderung.** Bei der Exchange-Reaktion `turn_to_face` wird der Soll-Bugwinkel jetzt in jedem Simulationstick aus der aktuellen Gegnerposition berechnet, statt den beim Manöverstart fixierten Winkel beziehungsweise die Wegpunktrichtung zu übernehmen. Der physikalische Drehgeschwindigkeitsgrenzwert bleibt bestehen, RCS und Trägheit laufen weiter. Testet die Nachführung bei bewegtem Ziel und das Drehgeschwindigkeitslimit.

## Review-Log (2026-10-13): Kombinierter Antriebsimpuls

**keine Statusänderung.** Bei gleichzeitigem Hauptschub und seitlichem RCS wird der Gesamtimpuls auf das physikalische Beschleunigungslimit begrenzt. Ein zusätzlicher Regressionstest kontrolliert den Vektorbetrag anstelle isolierter Achsenwerte. Keine Änderung an taktischen Zuständen oder Schiffsausrüstung.

## Review-Log (2026-10-13): Duell-Performance / Frame-Diagnose

**keine Statusänderung.** In Duellen läuft die Canvas-Animation weiter mit jedem Frame, während HUD-DOM-Aktualisierungen auf maximal zehn pro Simulationssekunde gedrosselt werden. Neue Duelle invalidieren vorherige Animationsschleifen und räumen Panels auf. Ein Warnhinweis für Frames über 80 ms trennt Simulationszeit und Renderzeit in der Browser-Konsole, um Hänger zu diagnostizieren. Kampfphysik, Waffen-Balance und Asteroidenverteilung sind unverändert. Regressionstest für Lebenszyklus und Instrumentierung ergänzt.

## Review-Log (2026-10-13): Sternkarte, Asteroiden-/Kampf- und Bergungskarte

**keine Statusänderung.** Die Sternkarte zeichnet weiter bei jeder Modellaktualisierung, begrenzt aber Frachtmarkt- und Systemlog-Neuaufbau auf höchstens etwa 6–7×/Sekunde. Die Asteroiden-/lokale Kampfkarte zeichnet ebenso weiterhin voll, aktualisiert das Overlay jedoch höchstens 10×/Sekunde. Die Bergungskarte zeichnet den Canvas weiter voll, baut ihre Status-/Fracht-/Ereignis-DOM-Strukturen höchstens 10×/Sekunde auf. Bedienungseingaben und physikalische Simulation bleiben unverändert. Regressionstest bestätigt, dass Canvas-Updates vor der HUD-Drosselung stattfinden. Reale Performancegewinne sind noch im Browser zu messen.

## Review-Log (2026-10-13): Begrenzte Asteroidenroute im Duell

**keine Statusänderung.** Die Gefechtsnavigation verwendet bei blockierter Direktverbindung eine einfache lokale Hindernisumfahrung mit höchstens fünf Ausweichpunkten anstelle mehrfacher vollständiger A*-Rasterdurchläufe mit reduzierten Sicherheitsabständen. Bei temporär blockierten Wegpunkten gilt der 0,75-s-Neuplanungsabstand; keine Rechenlawine pro Frame. Kampagnen-Routenplanung und Asteroidenzahl unverändert. Weiter zu validieren: dichte Felder, Sackgassen, Sicherheitsabstand und tatsächliche Startdauer im Browser.

## Review-Log (2026-10-13): Breitere Kampflogik-Regressionstests

**keine Statusänderung.** Zusätzliche automatische Verhaltenstests für Feuerleitimpulse, Aufladung, Flucht und Traktorblockade, Siegerermittlung, Exchange-Manöverzeiten, Initiative, Seed-Replay und endliche physikalische Zustände. Die Testmatrix `docs/COMBAT_TEST_MATRIX.md` markiert bestehende Abdeckung und offene Integrationsfälle. Keine Änderung an Kampfmechanik, Waffenbalance oder UI.

## Review-Log (2026-10-13): Kombinierte Gefechtstests

**keine Statusänderung.** Neue Regressionstests für gemischte Waffen-/Minen-/Asteroidengefechte über mehrere Seeds, kombinierte Antriebs-/Traktorschäden und 48-Sekunden-Duelltelemetrie; keine Gameplay- oder Balanceänderung. Zusätzliche noch ungetestete Wechselwirkungen in `docs/COMBAT_TEST_MATRIX.md`.

## Review-Log (2026-10-13): Interaktionen verschiedener Kampfobjekte

**keine Statusänderung.** Zusätzliche Tests für Laser-/Torpedo-Einschläge über Schild- und Hüllenphase, bewegliche Asteroiden als temporäre Schusshindernisse und Traktorwurfsystem bei bestehendem Minenobjekt. Keine Änderung an Gameplay oder Schaden.

## Review-Log (2026-10-13): Subsystemstatus im Duell-HUD

**keine Statusänderung.** Sichtbare Prozentwerte und separate Integritätsbalken für Antrieb und Traktor in beiden Schiff-HUDs ergänzt; vorhandene automatische Zielwahl und Simulation unverändert.

## Review-Log (2026-10-13): Gezielte Angriffe auf Antrieb und Traktor

**keine Statusänderung.** Integrationstest ergänzt, der die Zielentscheidung auf fliehenden Antrieb, Traktor nach Antriebszerstörung, Schilde vor Subsystemschaden sowie Winkel-/Hüllen-Fallback ausführt. Vorhandene Spiellogik unverändert; keine neue UI-Auswahlmöglichkeit implementiert.

## Review-Log (2026-10-13): Vorbereitung auf Entfernung des globalen Schadensfaktors

**keine Statusänderung.** Unabhängige Goldwert-Regressionen über alle acht Waffenfamilien und sechs Waffenstufen sowie alle Minenstufen angelegt. Vor einer produktiven Migration müssen die bisherigen 0,18-Schadenswerte mit den Nebenverwendungen der ursprünglichen Waffen-/Minenprofile abgeglichen werden; insbesondere direkter Asteroidenschaden und der außerhalb des Raumkampf-ApplyDamage verwendete Minenschaden dürfen nicht mit skaliert werden. Noch keine Änderung an Kampfwerten oder Schadensfunktion.

## Review-Log (2026-10-13): Schadensberechnung auf feste Kampfkatalogwerte umgestellt

**keine Statusänderung.** Globaler `COMBAT_DAMAGE_SCALE` aus der Trefferroutine entfernt. Für alle acht Waffenfamilien mit sechs Stufen und alle drei Minenfamilien mit sechs Stufen sind effektive 0,18-Balancewerte ausdrücklich im separaten Combat-Damage-Katalog hinterlegt. Diese Werte gelten nur bei tatsächlichen Raumkampftreffern; ursprüngliche Waffen- und Minenprofile bleiben für andere Verwender unangetastet. Direkte Asteroidenkollisionen und die übrigen eigenen Schadenwege unverändert. Unbekannte Custom-Komponenten benutzen native Damagewerte ohne automatische Umrechnung. Golden Tests prüfen jedes reguläre Schadensprofil gegen eingefrorene Legacy-Basisdaten; realistische Gesamtgefechte und CI müssen vor dem Merge bestätigt werden.

## Review-Log (2026-10-13): Fünf taktische Kampfverbesserungen

**keine Statusänderung.** Sofortige Plan-Reviews beider Schiffe bei Antriebs-/Traktorausfall, kürzere optimale Waffenreichweite gegen antriebslose Gegner, kurzfristige Kollisionsumfahrung bewegter Asteroiden ohne zusätzliche Grid-A*-Suche und zusätzliche Auswertung von Planwechseln, Trefferarten, Systemausfällen und Hindernisereignissen. Vorhandene Hardpoint-/Waffenpositionslogik wird genutzt, ohne Schadensbalance und Flugphysik zu ändern. Aktive Deckungssuche und Lock-/Ködermanöver sind noch nicht vollständig implementiert; dazu gesonderte KI-Integration erforderlich.

## Review-Log (2026-10-14): Kampagne/Duell Physik- und Kartenparität

**keine Statusänderung.** Beide Modi verwenden `createStrategicCombatService`; Embedded-Asteroidenkämpfe übernehmen nun Asteroiden mit Geschwindigkeit, Drehung und Physics-Metadaten statt nur statischen Kreishindernissen. Arena-Optionen können Startgeschwindigkeit und Orientierung für beide Kontrahenten übernehmen (sonst bestehende Defaults). Lokale Spielerbewegung wird vorerst aus Kurs und Vorwärtsgeschwindigkeit angenähert; seitliche Trägheit kann vom lokalen Service separat verwaltet sein. Salvage übergibt weiterhin Wreck-Hindernisse; exakte Wrackdrift-/Schiffsgeschwindigkeitsübertragung und vollständige Vereinheitlichung der Schiffsvorbereitung sind Folgearbeiten. Keine Änderung an Waffen-/Schadensbalance. Vergleichstest ergänzt.

## Review-Log (2026-10-14): Zentralisierte Waffen-/Hardpoint-Aufbereitung

**keine Statusänderung.** `combat-loadout-mounts.ts` wird nun von Kampagnen-Spieler, Duellschiffen und NPCs genutzt und ersetzt drei getrennte Implementierungen der Waffen-Slotvalidierung sowie Sprite-zu-Meter-Hardpoint-Transformation. Unterschiede der Spieler-/NPC-/Duell-Crewwerte und ihrer Inventarlogik bleiben bewusst erhalten; dadurch keine pauschale Gleichsetzung unterschiedlicher Ausrüstungen. Kameras von eingebettetem Lokalsystem und separatem Kampfbildschirm haben weiterhin verschiedene Startzoom-Regeln. Vollständiger Geschwindigkeitsvektor des lokalen Schiffs ist nicht in `LocalShipState` persistiert; Übergabe von Kurs × Vorwärtsgeschwindigkeit bewahrt noch keine seitliche Drift. Entsprechende strukturelle Folgearbeiten sind getrennt zu bewerten.

## Review-Log (2026-10-14): Paritäts- und Übergangsabgleich abgeschlossen

**keine Statusänderung.** `LocalSpaceService.getShipWorldVelocity()` gibt für eingebettete Kämpfe die vollständige Vorwärts-/Seitwärtsgeschwindigkeit inklusive Idle-Drift weiter. Bewegte Asteroiden übertragen ihren Physics-Zustand; Positionsfortschreibung synchronisiert nun die zugehörigen Kollision-/Schuss-Hindernisse. CombatCamera und MapCamera begrenzen relativen Zoom nun auf 1 bis 4,6; unterschiedliche Canvas-Layouts bleiben erhalten. Schiffsausrüstung und Hardpoint-Mount-Transformation sind in `combat-loadout-mounts.ts` vereinheitlicht. Bergung übernimmt Startkurs/Tempo, Wracks bleiben statische Hindernisse, da SalvageWreck derzeit keine kontinuierliche Driftgeschwindigkeit definiert. Crewboni und Schild-/Hüllenwerte bleiben bewusst entsprechend jeweiligem Inventar, NPC-Level und Modus parametrisiert. Keine Änderung an Kampf-Schadenswerten. Funktionale Integrationstests und CircleCI noch erforderlich.

## Review-Log (2026-10-14): Kampftaktik KI (Draft #224)

**keine Statusänderung.** Für die geplanten KI-Arbeiten 1–7 wurde eine konkrete Deckungsposition hinter einem vorhandenen massiven Asteroiden ergänzt, die nur für KI-Schiffe mit geschwächten Schilden greift und die bestehende Kollisionsvermeidung nicht ersetzt. Die vorhandenen taktischen Komponenten für Broadside, Subsystemzielwahl, Minenkorridore, Traktor-Asteroideninteraktion und achtsekündige Strategieplanung bleiben weiterhin gemeinsame Bausteine. Noch offen vor Freigabe: Laufzeit-/Balanceverifikation, Verbesserung der weiteren Manöver und anschließend die unterschiedlichen Fraktions-/Rollenstile (Punkt 8). Kein Fortschrittsstatus hochgestuft.

## Review-Log (2026-10-14): Taktik-KI, Boost und Rammen in allen Kampfmodi

**keine Statusänderung.** Der Seed-1001-Exchange und der reguläre Kampfpfad teilen nun die gleiche Boostladung (3,5 s und gestufte 14-s-Aufladung), während die normale Flugroutine den Boost für Flucht, Verfolgung und kurze Rammangriffe einsetzen kann. Rammkontakte laufen jetzt für beide Kampfpfade durch denselben geschwindigkeitsabhängigen Kollisionsschaden und dieselbe Sperrzeit gegen wiederholten Kontakt. Rammabsicht wird nur bei intaktem eigenem Antrieb, tragfähiger eigener Hülle/Schildlage und verletzlichem Gegner gewählt. Deckungspositionen werden aus echten Asteroiden abgeleitet und wirken in regulären Bewegungen und Exchange-Manövern. Rollenprofile unterscheiden Piraten, Patrouillen, Frachter, Miner und Bergungsschiffe; Waffenplanbewertung liest die tatsächlich für Kampfschaden hinterlegten nativen Werte. Bestehende Broadside-, Subsystem-, Traktor-, Minenkorridor- und 8-s-Pläne bleiben zentral. Neue Laufzeittests prüfen absichtliches Rammen und Boost auch mit regulärem Seed statt ausschließlich 1001. Freigabe erst nach CI und Verifikation; keine Waffen- oder Schadensformel-Änderung.

## Review-Log (2026-10-14): Kampf-KI Punkte 1–7, vollständige Nacharbeit (Draft)

**keine Statusänderung.** Auf Basis von PR #224 wurden die fehlenden aktiven Manöver nachgerüstet: Asteroidendeckung bleibt Teil der Kollisionsroute (1), Breitseitenanflug mit Tangentialkurs und relativer Bremsung statt stationärem Schweben (2), defensiver Traktorimpuls bei nahendem Verfolger und bremsender Traktorimpuls bei Fluchtziel (3), bedrohungsbezogene Ziele auf Antrieb beziehungsweise Traktor (4), Minenleger-Korridor mit Köder-Rückzug und vorhandener tatsächlicher Abwurfsbedingung (5), Vorhalte-Abfangkurs und Relativgeschwindigkeitskontrolle (6), phasenbasierte Folge Reach/Align/Fire/Regroup mit Beibehaltung der 8/4-Sekunden-Strategieintervalle (7). Zuverlässigkeit und Simulations-Balance durch CI und Laufzeittests noch zu verifizieren, kein Freigabestatus hochgestuft. Schadenszahlen unverändert.

## Review-Log (2026-10-14): Gemeinsamer Karten-Eingang/Ausgang und Traktor-Abklingzeit

**keine Statusänderung.** Asteroiden-/eigene-Minen-Traktorwurf auf 6 s Cooldown gesetzt. Asteroidenfeld und Bergungsfeld verwenden je Seed einen deterministisch zufälligen Kartenrand-Eingang/Ausgang als gemeinsamen Ort für Spielerstart, NPC-Ankunft, NPC-Rückweg, Ausgangszeichnung und Sternkarten-Rückkehrprüfung einschließlich Schleppgut. Bisherige verstreute Randpunkte zusammengeführt. Build-, Formatierungs-, Typ- und Gameplay-Regressionstests noch ausstehend.

## Review-Log (2026-10-14): Punkt 8 – Kampf-/Flucht-Commitment (Draft)

**keine Statusänderung.** Zentrale Entscheidungsschicht für Ausstattung, Risikobereitschaft und geometrische Fluchtwahrscheinlichkeit eingeführt. Flucht wird mindestens 16 Sekunden gehalten, sofern sie nicht bereits wegen zerstörtem Antrieb unmöglich ist; danach nur bei sehr geringer Fluchtchance Rückkehr zur Gegenwehr, mit 24 Sekunden Wiederaufnahme-Sperre. Spielerbefehle gesperrt gegen automatische Überschreibung. Defensiver Mineneinsatz auf hinteren tatsächlichen Fluchtkorridor und relative Bewegung begrenzt. Normaler Kampf und Exchange werden angebunden; Tests und CI noch ausstehend. Bestehende Schadens- und Bewegungswerte unverändert.

## Review-Log (2026-10-14): Kampfabschluss, Feldrückkehr und Boarding (Draft)

**keine Statusänderung.** Strukturierte Kampfergebnis-Zusammenfassung (Sieger, Hüllenzustand, Gegner, Gefechtsdauer, Boarding) und bestätigungspflichtige Ergebnisanzeige ergänzt, ohne fiktive Beute zu vergeben. Boarding verarbeitet den Sieg/Niederlage-Ausgang vor dem Beenden des Raumkampfs. Rückkehr zu bestehender Asteroiden-Instanz und Bergungsfeld mit erhaltenem Wrack-/Ressourcenobjekt und finaler Kampfposition angebunden. Vollständige Laufzeit- und CI-Verifikation noch erforderlich; die weitergehende Synchronisierung von Schild-, Hüllen-, Crew- und Frachtzuständen bleibt gesondert zu prüfen.

## Review-Log (2026-10-15): PR #232 – CI-Qualitätsprüfung nach PR #230

**keine Statusänderung.** Der PR bereinigt Lint-/Typfehler, extrahiert Hilfsfunktionen aus Kampf-, Bergungs- und Rendering-Code und korrigiert nachweisbar überholte Testannahmen für Fallback-Zielwahl, Duell-Setups und Regroup-Phasen. Effizienzvarianten mit kleinen ganzzahligen Energiekosten erhalten eine tatsächliche Verbrauchsreduktion. Die übernommene Formatierung enthält auch funktionsrelevante Sojourn-Dateien; daraus lässt sich keine neue oder vollständiger portierte Voidbound-Funktion ableiten. Die bestehende Paritätsbewertung bleibt deshalb vorerst unverändert. **Keine Mergefreigabe:** Weitere Laufzeit-, Architektur- und Gameplay-Tests sind noch fehlgeschlagen und müssen separat korrigiert und überprüft werden.

## Review-Log (2026-10-15): PR #233 – Crew-Rekrutierung mit vollständigen Fähigkeiten

**keine Statusänderung.** Die Rekrutierungsansicht zeigt die sieben vorhandenen Schiffs-/Stationsfähigkeiten sowie Nahkampf und Fernkampf als einzeln lesbare Werte; persönliche soziale Traits werden dort nicht mehr angezeigt. Die zugrunde liegenden Crew-Definitionen, Rekrutierungslogik, Kampfwerte und Stationszuweisungen bleiben unverändert. UI-Regressionstest ergänzt; keine Änderung der Voidbound-Feature-Parität.

## Review-Log (2026-10-15): Kampf-KI-Refactor Phase 1 – Bestandsaufnahme und Bewegungsdiagnostik

**keine Statusänderung.** Die neue Branch-Dokumentation und die rein lesende Bewegungsdiagnostik erfassen Steuerungspfade und Bewegungszustände, ohne Kampfphysik, Schadensberechnung, Waffen, Taktiken oder Voidbound-Funktionsparität zu verändern. Laufzeit-Baseline und vollständiges CI-Gate stehen noch aus; keine Mergefreigabe.

## Review-Log (2026-10-15): Kampf-KI-Refactor – gemeinsamer Laufzeitpfad

**keine Statusänderung.** Auf dem separaten Branch wurden der Seed-1001-Sonderpfad aus der aktiven Raumkampfsteuerung entfernt und die Flugabsichten pro Schiff auf geometrisch überprüfbare Annäherungs-, Passagen- und Distanzentscheidungen umgestellt. Bestehende Antriebsphysik, Boost, RCS, Waffentypen, Schadenswerte, Subsysteme, Minen, Traktor, Kollision und Boarding wurden nicht als neue Voidbound-Funktionen portiert oder hinsichtlich ihrer Zahlenwerte verändert. Die neue Steuerung und die alten direkt testbaren Choreografie-Hilfsmodule koexistieren vorübergehend während der Testmigration. CI, Bewegungsauswertung und visuelle Abnahme sind Voraussetzung für weitere Freigabe. Kein Merge nach main.

## Review-Log (2026-10-16): PR #235 – Schlankes Sternkartenmenü

**keine Statusänderung.** Die Sojourn-Sternkarte erhält eine schmale, ausklappbare Werkzeugleiste mit den Bereichen Karte, Handel, Kontakte, Aufträge und System. Der bestehende physische/NAV-Umschalter, die Namensanzeige, Kamera-Zentrierung, Frachtmarktanalyse mit optionalen Handelsmarkern, Kontaktwahl und Systemlog werden in einer einheitlichen Darstellung gebündelt. Bekannte Not- und Bergungssignale erscheinen als auswählbare Einträge; neue Missionsarten oder -logik wurden nicht implementiert. Route setzen, Reise starten, Andocken, NPC-Angriff, Sensorerkennung, Marktdaten und Berechnungen bleiben unverändert. `map.compact_layout` und `map.target_summary` bleiben teilweise, `map.options_popup` bleibt wegen des noch unvollständigen Voidbound-Funktionsumfangs offen; eine vollständige Voidbound-Parität wird nicht beansprucht. Die 241 Feature-IDs und alle bisherigen Statuswerte bleiben unverändert. UI-Integrations- und bestehende Funktionstests ergänzen die Prüfung; visuelles Testen im Browser folgt vor dem Merge.

## Review-Log (2026-10-16): PR #235 – NAV-Kartenkorrekturen und Zielauswahl

**keine Statusänderung.** Die grüne NAV-Sternkarte ist beim Start der voreingestellte Darstellungsmodus, ohne die physische Ansicht zu entfernen. Der Radar-Hintergrund folgt nun dem Weltkoordinatensystem bei Panning und Zoom; Planeten erhalten grüne Gitternetzkugeln, Stationen und NPC-Schiffe grüne Vektorsymbole. Überlappende Stationen, Planeten und NPC-Schiffe werden über denselben kontextbezogenen Zielauswahldialog beider Kartenmodi einzeln anwählbar; eindeutige Ziele bleiben direkt auswählbar. Sensorkontakte werden nach Gefahr/Aufgabe und Entfernung gruppiert, wobei die vorhandene Sensorfilterung unverändert bleibt. Keine neue Missions-, Handels-, Flug- oder Voidbound-Paritätslogik; alle bisherigen 241 Feature-IDs und Statuswerte bleiben unverändert. Automatisierte UI-/Renderer-Regressionstests ergänzt; visuelle Abnahme erfolgt vor einem Merge.

## Review-Log (2026-10-16): Kollisionskontakt und Boost-Status im Raumkampf

**keine Statusänderung.** Im Sojourn-Kampf-HUD wird Boost nicht länger an taktische Manövertexte angehängt; Triebwerks- und Boost-Effekte bleiben erhalten. Bei echtem Rumpfkontakt wird nicht mehr jede Velocity-Komponente pauschal reduziert, sondern ausschließlich die schließende Kontaktgeschwindigkeit aufgelöst. Ein fliehendes Schiff kann seitlich um einen blockierenden Gegner herum ausweichen, ohne pro Tick die Umfahrungsseite zu wechseln. Die physische Ramm-Schadensberechnung und die autonome Rammentscheidung bleiben bestehen. Die Sternkartenkorrekturen von `main` wurden auf dem Refactor-Branch integriert, ohne eine Voidbound-Portierung oder Änderung der Paritätswerte zu beanspruchen.

## Review-Log (2026-10-16): PR #237 – Waffenplatzbezeichnungen nach Montageklasse

**keine Statusänderung.** Die bereits vorhandenen Front-, Backbord-, Steuerbord-, Turm- und Lenkwaffen-Hardpoints der Sojourn-Schiffsvarianten werden im Kampagnenmodus und im Duell nun nach ihrer aus dem JSON abgeleiteten Funktion benannt. Der Hardpoint-Editor zeigt dieselben Bezeichnungen, ohne technische IDs, Grundausrichtung oder editierbare Feuerwinkel zu entfernen. Ein Geschützturm wird als `Geschützturm · 360° Feuerwinkel`, ein Lenkwaffenwerfer als `Lenkwaffenwerfer · 360° Zielerfassung` statt als reine Bugwaffe dargestellt. Die bisherigen 28 Hardpoint-JSONs, Montagekompatibilität, Kampfgeometrie und alle 241 Voidbound-Feature-Statuswerte bleiben unverändert; ein Regressionstest sichert die Anzeige ab.

## Review-Log (2026-10-18): PR #240 – getrennte Kampfstatus-Anzeige

**keine Statusänderung.** Die gewählte Kampfstrategie wird unabhängig vom aktuellen Flugmanöver
angezeigt. Insbesondere bleibt `BREITSEITE · BACKBORD` oder `BREITSEITE · STEUERBORD` sichtbar,
während das Schiff eine Angriffspassage fliegt oder Abstand gewinnt.
Die Anzeige nutzt ausschließlich bestehende Kampfplan- und Bewegungsstatusdaten.
KI-Entscheidungen, Navigation, Physik, Waffen, Feuerleitung und Schaden bleiben unverändert.
Die bestehenden 241 Voidbound-Paritätsbewertungen ändern sich nicht.

## Review-Log (2026-10-18): Einheitliche lokale Einsatzoberfläche – Mining, Bergung und Notruf

**keine Statusänderung.** Mining, normale Wrackfelder und Notruf-Bergung teilen sich dieselbe Werkzeugleiste, Statusanzeige, Bildschirmaufteilung, Scan-Bezeichnungen und visuelle Fern-/Nahscan-Effekte. Der Nahbereichsscan der Wrackbergung verwendet weiterhin die bestehende Wrackinspektion samt Anflug und Reichweite; die besondere technische Notrufdiagnose bleibt eine separate Aktion. Bergbare Ressourcen und Komponenten werden nun im gemeinsamen Zielbereich ausgewählt und über einen Hauptbutton mit der vorhandenen Bergungslogik gestartet. Notrufaktionen erscheinen im Zielbereich statt über dem Systemlog. Mining- und Bergungsereignisse teilen sich die Fortschrittsrückmeldung. Sensorwerte, Navigations-/Abbau-/Bergungsphysik, Notrufentscheidungen, Loot und alle bisherigen Voidbound-Paritätsbewertungen bleiben unverändert. Ein UI-Regressionstest prüft die gemeinsame Integration; visuelle Browser-Abnahme bleibt vor dem Merge erforderlich.

## Review-Log (2026-10-18): Globales, ansichtsunabhängiges Einstellungsmenü

**keine Statusänderung.** Das Sojourn-Einstellungsmenü wird nicht länger über positionsabhängige `:has(...)`-Regeln zwischen Kampf, Sternkarte, Mining und Bergung verschoben. Eine feste obere Systemleiste erhält eine eigene 42-px-Layoutzeile oberhalb der Spielszene – statt einen Reiter über Karte, Kampf oder Planetenansicht zu legen. Kampagne und freies Duell erzeugen dieselbe zentrale Einstellungsansicht über den globalen Menüeinstieg oder Escape. Escape, Schließen und Klick außerhalb schließen das Fenster; Tastaturfokus wird im Dialog gehalten und anschließend wiederhergestellt. Audioeinstellungen und die bestehende Rückkehr zum Hauptmenü bleiben unverändert. Die lokale Einsatz-Werkzeugleiste bleibt innerhalb der darunterliegenden Szene; die frei gewordene rechte Seite bleibt für lokale Operationen reserviert. Escape berücksichtigt bereits offene Sternkarten- und Kampfbestätigungsdialoge. Keine Änderungen der Kampf-/Spielmechanik oder Voidbound-Feature-Parität.

## Review-Log (2026-10-18): PR #246 – Kampagnen-/Duell-Flugparität und lokale Reisegeschwindigkeit

**keine Statusänderung.** Kampagne und PvP-Duell behalten denselben strategischen Kampfsimulator. Eingebettete Mining- und Bergungsgefechte übernehmen neben der Spielerbewegung jetzt auch Kurs und Geschwindigkeit des lokalen NPC-Gegners; der Kampagnen-Spieler verwendet denselben Basiswert für die Trefferchance wie das Duell (Crewboni bleiben erhalten). Die bisher fest verdrahteten Anfluggeschwindigkeiten in Mining-, Wrack- und Eventkarten sowie die Geschwindigkeiten lokaler NPC-Miner und -Berger werden über die zentrale, schiffsspezifische unboostete Kampf-Reisegeschwindigkeit aufgelöst. Kampf-Boost, KI-Fluchtentscheidungen, Schiffsausrüstung und Gefechtsphysik werden nicht verändert. Der bisherige lokale Test auf konstante 85 Geschwindigkeits-Einheiten wurde deshalb auf die gemeinsame Schiffsstatistik umgestellt. Die lokale Einsatz-Callback-Verdrahtung wird zur Einhaltung der Modulgrößen-Vorgabe in ihren bestehenden Verantwortungsbereich ausgelagert. Dies portiert keine zusätzliche Voidbound-Funktion; alle 241 Feature-IDs und Paritätsbewertungen bleiben unverändert.

## Review-Log (2026-10-18): Notruf – technische Diagnose mit Nahbereichsanflug

**keine Statusänderung.** Technische Notrufdiagnosen werden nur nach Auswahl des Havaristen und bewusstem Klick auf „Technische Diagnose“ begonnen. Der bereits vorhandene Bergungs-Autopilot fliegt zum Havaristen, hält einen kurzen, sicheren Abstand (Rumpfradius plus 70 Welteinheiten) und startet erst dort den dreisekündigen Diagnosescan. Erst dessen erfolgreicher Abschluss löst das bisherige Notrufereignis mit allen vorhandenen Diagnosefolgen aus; Abbrechen, Zielwechsel und Navigation verhindern eine verspätete Auflösung. Der Scanstrahl und das Status-HUD verwenden denselben Operationsfortschritt, nicht einen eigenständigen UI-Timer. Normale Bergung, Fernbereichsscan, Greifhakenreichweite, Event-Belohnungen sowie alle bisherigen 241 Voidbound-Paritätsbewertungen bleiben unverändert. Regressionstest für Zielwahl, Anflug, tatsächliche Scanreichweite, Abbruch und genau einmaliges Abschließen ergänzt.

## Review-Log (2026-10-18): Schiffsklassen, Kampfbewaffnung und Traktorfunktionen

**keine Statusänderung.** Die 28 Sojourn-Schiffsvarianten verwenden eine gemeinsame, rollenabhängige Waffenplatzfreigabe: Patrouille 6 (2 Front, Backbord, Steuerbord, 2 Universal), Frachter 4 (1 Front, Backbord, Steuerbord, 1 Universal), Miner und Berger jeweils 3 (1 Front, Backbord, Steuerbord; keine Universalwaffe). Die physischen Sprite-Hardpoint-Indizes bleiben erhalten; die gleichen Einbauregeln gelten in Kampagne, NPC-Setups und Duell. Die Frachterhülle steigt von 78 auf 115 Grundpunkte. Jedes Schiff erhält einen allgemeinen Manöver-/Entertraktor (Basisreichweite 400 m) zum Abfangen, unterstützten Heranziehen beim Entern und zur zusätzlichen Beschleunigung beim Abstoßen von einem großen Asteroiden. Das eigentliche Einfangen und Schleudern von Asteroiden, Wrackteilen und eigenen Minen ist ausschließlich für Miner und Berger erlaubt. Bestehende Kampf-KI und Waffenschadensformeln bleiben gemeinsam. Die 241 Voidbound-Feature-IDs, Statuswerte und Portierungsentscheidungen bleiben unverändert.

## Review-Log (2026-10-20): PR #257 – typisierte Kampagnen-Grundlage

**keine Statusänderung.** Die Voidbound-Features `campaign.infrastructure`, `campaign.loader_profiles` und `campaign.hotplug` wurden mit dem aktuellen Sojourn-Zwischenstand abgeglichen. Ein typisierter, von Spielservices getrennter Ereignisbus und eine Registry für unabhängige Kampagnenpakete sind vorhanden. Die Engine verwaltet startende, aktive und abgeschlossene Pakete mit isoliertem JSON-fähigem Fortschritt; nicht installierte oder versionsinkompatible Pakete behalten ihren Fortschritt in einem getrennten, rein speicherinternen Snapshot. An den bestehenden Charaktereditor sind Kapitän und Start-Schiffsstation angebunden; Navigation, Kampfausgang und Boarding senden typisierte Ereignisse. Dies erfüllt jedoch noch keines der drei Voidbound-Features vollständig: Ein vollwertiger Kampagnen-Loader, Aktions-Gateway für Belohnungen/Crew/Fracht, Quest- und Tavernen-UI, dynamische Orte/Weltscopes sowie vollständige Spielstands-Persistenz, Marker-Bereinigung und Wiederinstallation fehlen. Die übrigen Voidbound-Erzählkampagnen wurden nicht portiert. Die 241 Feature-IDs und alle Status-/Entscheidungswerte bleiben unverändert. Der Test zum Mining-RCS-Aufruf wurde ausschließlich an das extrahierte Scene-Tick-Modul angepasst; die Spielaudio-Logik blieb unverändert. Vor einem Merge sind alle CI-Prüfungen und die Freigabe erforderlich.

## Review-Log (2026-10-20): Campaign Action Gateway – Phase 2 (Draft)

**keine Statusänderung.** Gegen Voidbound wurden insbesondere `campaign.infrastructure`, `campaign.hotplug`, `campaign.loader_profiles` und die Belohnungs-/Fracht-/Crew-Operationen aus `campaign.missing_cargo_001` geprüft. Sojourn erhält nun einen typisierten, validierten Action Gateway: exakte Credits-Gutschriften/-Abbuchungen, Frachtzu-/-abgänge mit Kapazitäts- und Bestandsprüfung, Rekrutierung/Entlassung und Stationszuweisung über die bestehenden Domänen-Services. Kampagneneigene Quittungs-IDs verhindern doppelte erfolgreiche Ausführung innerhalb des Runtime-Zustands und werden in dessen rein speicherinternem Snapshot abgebildet. Fehlgeschlagene Aktionen bleiben wiederholbar und dürfen keine Teilergebnisse hinterlassen. Crewprofile samt Kapitänsstation bleiben unangetastet. Das sind Bausteine, keine vollständige Kampagnen-Parität: Dynamische Welten und Marker, Ruf, Missionskämpfe, Ausrüstung, Dialoge/Quests und vollständiges Save/Load mit atomarer Spielzustandssicherung fehlen weiterhin. Alle 241 Voidbound-Feature-IDs und die bisherigen Bewertungen bleiben unverändert; ein Abschluss ist erst nach grünen CI- und Verhaltensprüfungen sowie Nutzerfreigabe zulässig.

## Review-Log (2026-10-20): Phase 3 – Missionskämpfe, Ausrüstung und Fraktionsruf (Draft)

**keine Statusänderung.** Voidbound-Parität für `campaign.infrastructure`, `campaign.missing_cargo_001`, `campaign.rogue_trader_expedition` und `campaign.hotplug` geprüft: Sojourn führt einen validierten Rufdienst mit stabilen Fraktionskennungen, ein Kampagnen-Bauteillager mit Frachtraumreservierung sowie den sicheren Einbau in freie, kompatible Hardpoints ein. Kampagnen können vorhandene NPC-Gegner im Nahbereich über die reguläre Sternkarten-Gefechtspipeline angreifen lassen. Alle Aktionen laufen weiter durch die paketlokale Quittungsprüfung der Campaign Engine. Es gibt noch keine temporären Kampagnengegner oder eigenen Systeme, kein Kampagnen-Quest-/Dialog-UI, keine Wirkung des Rufwerts auf reguläre Spielsimulation und keine persistente vollständige Karriere mit atomarer Wiederherstellung. Die 241 Katalog-IDs und ihre bisherigen Status-/Entscheidungswerte bleiben daher unverändert. Der Charaktereditor und der existierende Raumkampf bleiben unangetastet; Merge erst nach grüner CI und Nutzerfreigabe.

## Review-Log (2026-10-20): Phase 4 – dynamische Missionsorte und temporäre Sternensysteme (Draft)

**Keine Statusänderung.** Gegen Voidbound wurden vor allem `campaign.infrastructure`, `campaign.rogue_trader_expedition`, `campaign.hotplug` und dynamische Missionsmarker der `campaign.missing_cargo_001` überprüft. Sojourn erhält einen paketgebundenen, flüchtigen World-Service mit unabhängig registrierten Missionsmarkern, validierten temporären Sternkarten, Ein-/Ausreisepunkten und autoritativem Navigationswechsel. Eine Rückkehr ist am Ausgang möglich; beim Abschließen, Deaktivieren oder Entfernen werden alle zur Kampagne gehörigen Objekte abgeräumt. Die Heimatsystemkarte und normale Routen bleiben geschützt. In fremden Systemen sind Handel, alte Sektor-NPCs und nicht vorhandene Mining-/Salvage-Services bewusst nicht verfügbar. Vollwertige fremde Ökonomien/NPC-Gruppen, Missionskämpfe gegen eigens erzeugte NPCs, Questdialoge und Karriere-Persistenz sind weiterhin nicht implementiert. Es wurden keine Voidbound-Geschichten und keine der 241 Feature-IDs oder Statusbewertungen verändert. Vor Merge sind CI und Nutzerfreigabe erforderlich.

## Review-Log (2026-10-20): Phase 5 – Dialogsystem, Questjournal und erste Kampagne (Draft)

**Keine pauschale Statusänderung.** Sojourn erhält eine datengetriebene
Kampagnenanzeige im vorhandenen Sternkarten-Auftragsmenü, ein typed
`dialogue.choice`-Ereignis mit Ort-/Dialog-/Antwortprüfung sowie das
unabhängige, dreiteilige Kampagnenpaket **Das verstummte Signal**. Zwei
Enden belohnen den Spieler unterschiedlich; die Belohnungen laufen
quittungsbasiert über die vorhandenen Domänen-Services. Die Prüfung der
beiden vollständigen Routen erfolgt über Verhaltenstests, einschließlich
temporärer Karte, Rückreise, Journalansicht und Bereinigung.
Voidbound wird ausschließlich als Referenz verwendet; die 241
Feature-Paritätseinträge und ihre Bewertungen bleiben unverändert. Noch
fehlen ein vollwertiges NPC-/Kampf-/Wirtschaftssystem im Fremdsektor und
dauerhafte Spielstandspeicherung. Merge ausschließlich nach grüner CI
und erneuter Nutzerfreigabe.

## Review-Log (2026-10-20): PR #262 – Kampagnenauswahl im Sojourn-Hauptmenü

**keine Statusänderung.** In Project Sojourn wird der bisher deaktivierte Menüpunkt „Kampagnen“ freigeschaltet. Die Auswahl listet alle im Sojourn-Kampagnenmanifest registrierten Pakete mit Titel, Version, Kategorie, Beschreibung und Aktivierungsstatus. Optionale und Entwicklungs-Kampagnen lassen sich für den nächsten neuen Durchlauf an- oder abschalten; zwingende Kernpakete bleiben sichtbar und aktiviert. Die Auswahl wird als getrennte, nur speicherinterne Session-Einstellung verwaltet und vor dem Ereignis `game.initialized` an die bestehende Campaign Runtime übergeben. Die dreiteilige Referenzkampagne „Das verstummte Signal“ ist jetzt eine standardmäßig deaktivierte Entwicklungskampagne; für ihre Integrationstests wird sie explizit aktiviert. Hauptmenü-, Auswahl- und Startverhalten werden durch Regressionstests geprüft. Die Sojourn-spezifische Menüergänzung vervollständigt weder den Voidbound-Kampagnen-Loader noch Save/Load, Hotplugging oder die ursprünglichen Voidbound-Erzählkampagnen; insbesondere bleibt vollständige Spielstandspersistenz offen. Die bestehenden 241 Vergleichs-Feature-IDs, Statusbewertungen und Portierungsentscheidungen bleiben unverändert. Änderungen erfolgen ausschließlich im Sojourn-Repository; Voidbound bleibt unangetastet.

## Review-Log (2026-10-20): Werften – Besitz und sicherer Schiffswechsel

**keine Statusänderung** der 241 Voidbound-Feature-IDs. `ship.hull_purchase` bleibt bis zum vollständigen Karriere-/Werftausbau konservativ offen: Sojourn nutzt jetzt einen kanonischen In-Memory-Besitzservice mit sicheren einmaligen Credit-Abbuchungen und abgekoppeltem Snapshot. Der bestehende Werftkatalog zeigt eigene/aktive Schiffe; gekaufte oder bereits besessene Rümpfe können an Werften aktiviert werden, wenn Crew-Kojen, Frachtkapazität (einschließlich loser Bauteile) und rollenspezifische Frachtregeln passen. Erste Aktivierung übernimmt kompatible Crew-Stationszuweisungen, bekannte Rümpfe behalten ihre jeweiligen Zuweisungen und Loadouts. Der Entwickler-Schiffswechsler bleibt absichtlich besitzunabhängig. Keine Speicherfunktion und kein Verkauf alter Rümpfe.

## Review-Log (2026-11-05): PR #265 – Voidbound-Crew-Synergie und Sojourn-Logistikgebühr

**keine Statusänderung** der bestehenden 241 Voidbound-Feature-IDs. Die bereits als umgesetzt bewertete gemeinsame Crew-Stationsleistung (60 % Stationsleiter, 40 % übrige Besatzung) bleibt die einzige Grundlage für die Sojourn-Runtime-Boni. Die Sojourn-spezifischen Wirkungsgrenzen werden aktualisiert: Brücke bis +15 % Fluggeschwindigkeit und +15 % RCS-Drehrate, Technik bis +15 % maximale Schildstärke, Mining und Bergung je bis +35 % Ausbeute und −25 % Arbeitszeit, Logistik bis +15 % nutzbare Frachtkapazität. Kampf-, Sensorik- und Stations-Synergieformeln bleiben an die bestehende Crewleistung gekoppelt. Entsprechende Treibstoffsparwerte sind vorbereitet, aber wegen des noch fehlenden Spieler-Verbrauchssystems nicht als LIVE gewertet; ebenso ist die vollständige Reparaturkostenintegration offen.

`trade.logistics_fee` bleibt **umgesetzt**: die Waren-Verkaufsgebühr wird ausschließlich beim Verkauf auf den Warenpreis angewandt (25 % bei 0 Logistikpunkten, 0 % bei 100); Einkauf ist gebührenfrei. Dock-Preise, Cargo-Vergleiche und Sternkarten-Marktprognosen nutzen die tatsächliche Logistikgebühr statt eines festen Abzugs. Der Crewbonus auf Frachtkapazität gilt ebenfalls bei Kauf, Frachtaufnahme und Schiffswechsel-Vorprüfung. Diese Vorprüfung ist zustandsfrei und legt vor dem ersten Hull-Transfer keine fremden Stationszuweisungen mehr an. Kein neues Voidbound-Feature und keine Hochstufung noch unvollständig implementierter Systeme; die bisherigen Paritätsstatus und Entscheidungen bleiben unverändert.

## Review-Log (2026-11-05): Treibstoff, automatische Betankung und Reparaturkosten

**keine Statusänderung** für die 241 katalogisierten Voidbound-Features. Sojourn ergänzt einen schiffsgebundenen, in-memory-basierten Treibstoff- und Hüllenschadenszustand mit abgekoppeltem `snapshotAll()` für jeden Rumpf. Sternkartenreisen verbrauchen Treibstoff anhand der tatsächlich zurückgelegten Strecke; Brücken- und Technik-Crewbonus vermindern den Verbrauch. Reisen über der verfügbaren Reichweite sind vor dem Start gesperrt. Bei jedem Anlegen an besiedelten Häfen und nach dortigen Handelsverkäufen wird automatisch zum systemweit identischen Preis (10 Credits/Treibstoffeinheit) bis zur Kapazität beziehungsweise zum verfügbaren Geld getankt. Eine Reparatur erfolgt für den Spieler nur auf ausdrückliche Anforderung, kostet 100 Credits/Hüllen-HP, ist an Werften 20 % günstiger und berücksichtigt bis zu 15 % Technik-Crew-Rabatt; nicht vollständig finanzierbare Reparaturen bleiben Teilreparaturen.

NPC-Treibstoff wird weiterhin durch Flug und Kampf verbraucht, aber weder Treibstoff noch Reparaturen werden in Häfen oder nach Gefechts-Recovery kostenlos auf Maximum gesetzt. Beide werden vom kanonischen `npc.credits`-Konto abgebucht; Patrouillen erhalten ein begrenztes Missionsbudget. `ship.refuel` und weitere Schiffsbetriebs-Features bleiben wegen noch fehlender Voidbound-Gesamtparität konservativ eingestuft. Insbesondere lokale Triebwerkskraftstoffkosten, Bergungsfeld-Hüllenpersistenz, Notversorgung, umfangreiche Auftraggeberbudgets und Spielstandspersistenz sind nicht vollständig umgesetzt und werden nicht als komplett portierte Funktionen deklariert.

## Review-Log (2026-11-05): PR #267 – Dunkle Parallax-Asteroiden und Rendering-Optimierungen

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Sojourn erweitert ausschließlich die Darstellung lokaler Mining-Asteroidenfelder: Eine deterministisch generierte, dunkle Asteroidenebene wird als 2048-Pixel-Bildtextur einmalig vorbereitet und mit 72 % der Kameraverschiebung hinter den vorhandenen interaktiven Asteroiden gezeichnet. Die Hintergrundobjekte besitzen keine eigenen Kollisionen, Rohstoffe, Scanmarker, Auswahl oder Routenblockade und verändern keine Mining- oder NPC-Simulation. Zusätzlich werden die Nebelgradienten als wiederverwendbare Sprites vorbereitet, die dynamische Beleuchtung winziger Asteroiden (unter 5 Bildschirm-Pixeln) ausgelassen und die lokale Canvas-Pixeldichte auf höchstens 2 begrenzt. Ein neuer Regressionstest prüft deterministische Generierung, Parallaxbewegung, Viewport-Cropping und Zeichenreihenfolge. Keine Voidbound-Feature-ID, keine Bewertung und keine Portierungsentscheidung wurde geändert; visuelle Browser-Abnahme und FPS-Messungen auf Zielhardware sind zusätzlich erforderlich.
**Ergänzung für Kampagne und PvP:** Die neue Hintergrundaura liegt jetzt in einem gemeinsamen `src/ui/space`-Renderer. Sowohl das lokale Mining-Feld als auch strategische Gefechte in echten Asteroidenarenen (einschließlich beider PvP-Asteroiden-Presets) verwenden die einmalige, seed-basierte Bildtextur. Beim Kampf aus einem Mining-Feld wird dessen ursprünglicher Seed mitgeführt, sodass die dekorativen Silhouetten konsistent bleiben. PvP-„Leerer Raum“, freie Sternkarten-Gefechte und reine Schrottfelder erhalten ausdrücklich **keine** Hintergrund-Asteroiden. Der strategische Kampfrenderer übernimmt die lokale Canvas-Pixeldichte-Grenze von 2 und cullt nun auch natürliche Asteroiden außerhalb des Viewports, nicht nur Schrottobjekte. Kamera-Panning und Zoom verwenden die horizontalen und vertikalen Kampfprojektionen getrennt. Keine Simulation, Routenplanung, Kollision, Mining- oder Kampfwert-Bewertung ändert sich; **keine Statusänderung** der 241 Voidbound-IDs. Tests prüfen die Modi, Crop- und Parallax-Projektion, Seed-Kontinuität und die neue Kampf-Zeichenreihenfolge.

## Review-Log (2026-11-05): Zusammengesetzte Asteroidenkollisionen und Tiefenhintergrund

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Sojourn erzeugt nun verschieden kompakte und längliche Asteroidenformen durch denselben Seed-gestützten Konturengenerator für Vorder- und Hintergrund. Für echte Mining- und PvP-Asteroiden werden innerhalb der sichtbaren Kontur eine Ellipse und nur bei zusätzlicher, nicht bereits abgedeckter Fläche weitere Kreise abgeleitet (höchstens drei Kontaktformen). Die Simulation prüft weiter zuerst einen günstigen Begrenzungskreis und erst im Nahbereich rotierte Kontaktformen mittels SAT. Spieler-Schildkontakte und Asteroid-Asteroid-Kollisionen nutzen dieselbe Formgeometrie; im strategischen Kampf wird die native Mining-Physik übernommen. Schrott-/Wrackobjekte und bereits bestehende kreisförmige Hindernisse behalten ihre bisherigen Kontaktkreise als Rückfalllösung. Eine kleinere Hintergrunddichte für das PvP-Preset „Vereinzelte Asteroiden“, möglichst überschneidungsfreie Hintergrundbrocken und passende Konturen vereinheitlichen die grafische Darstellung. Routenplanung verwendet weiterhin konservative Begrenzungskreise; die dekorativen Hintergrundobjekte bleiben ohne Physik, Scan, Rohstoff oder Kollision. Tests müssen Rotation, Silhouetten-Kopplung, Rückfallkreise und Kampagnen-/PvP-Übergang absichern. Vor Merge sind grüner CI-Lauf, visuelle Kontrolle und Zustimmung erforderlich.

## Review-Log (2026-11-05): Fuel-aware Routenplanung für Spieler und NPCs

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Der bestehende physische Treibstoffverbrauch wird auf der Sternkarte als Tankinhalt und effektiver Verbrauch pro 100 Entfernungseinheiten angezeigt. Der neue gemeinsame Routenplaner kalkuliert die vollständige Strecke inklusive möglicher Tankstopps an bewohnten Stationen und Planeten; er berücksichtigt Treibstoffrestmenge, Tankkapazität, Crew-Verbrauchsboni, die tatsächliche Dock-Infrastruktur und den vorhandenen Credit-Betrag. Die Vorschau zeigt Gesamtverbrauch, konkrete Stopps und prognostizierte Tankkosten. Zwischenstopps erfolgen als echte Teilreisen und belasten den kanonischen Player-Wallet, bevor die nächste Etappe startet. Nicht finanzierbare Zwischenetappen werden nicht durch Gratis-Treibstoff überbrückt.

Auch NPCs verwenden dieselbe finanzierbarkeitsbewusste Wegsuche statt eines Modells, das an geplanten Stopps einen unbezahlten vollen Tank voraussetzt. Die vorhandene NPC-Reisekosten- und Dockversorgungslogik bleibt maßgeblich. Die in Sojourn noch nicht vollständig umgesetzten Bereiche wie Notbetankung und Spielstandpersistenz werden dadurch nicht als abgeschlossen bewertet.

## Review-Log (2026-11-05): Kostenbewusste NPC-Wirtschaft

**keine Statusänderung** der 241 katalogisierten Voidbound-Features. Die bestehende NPC-Autonomie und Marktintelligenz erhalten eine wirtschaftliche Routenbewertung: Nach Einkauf und geschätzten realen Reisekosten muss eine Handelsroute noch rentabel und mit dem verbleibenden Geld für nötige Tankstopps finanzierbar sein. Beim späteren Einkauf wird die Frachtmenge vor dem Kauf mit dem aktuellen Warenpreis erneut gegen die reale Treibstoffroute geprüft; Marktbestände und Credit-Konten bleiben die einzigen autoritativen Transaktionen. Voll beladene NPCs kalkulieren die Treibstoffausgaben auch bei der Wahl ihres Verkaufsmarktes. Miner und Berger verwerfen unfinanzierbare oder unrentable Nebenhandelsaufträge, setzen stattdessen ihre Rohstoffarbeit fort und kehren bei kritischem Hüllenschaden zum zugewiesenen Heimathafen zurück, soweit dieser erreichbar ist. Leichte Schäden können bei knapper Liquidität aufgeschoben werden; schwerer Schaden wird bei der nächsten Hafenversorgung vor dem Tankvorgang bezahlt. Werft-Upgrades reservieren zuvor benötigte Reparatur- und Treibstoffkosten. Der bestehende NPC-Status bezeichnet Teilreparaturen nicht mehr fälschlich als vollständig abgeschlossen. Es gibt keine zusätzlichen Gratisreparaturen, Credits oder NPC-Energie. Ein berufsübergreifender Rollenwechsel und ein allgemeines Auftragsbörse-System werden **nicht** behauptet; die Auswahl bleibt auf existierende Rollen und Aufträge beschränkt.

## Review-Log (2026-11-05): Sichtbare Reststrecke bei Tankstopps

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Die Sternkarte zeigt bei mehrteiligen Reisen nur noch verbleibende Etappen und bereits abgeflogene Wegpunkte werden ausgeblendet. Die vollständige Route bleibt für die Treibstoffprognose erhalten. Navigation, Treibstoffverbrauch, NPC-Verhalten und wirtschaftliche Transaktionen bleiben unverändert. Regressionstests prüfen die Routenanzeige vor und nach Tankstopps.

## Review-Log (2026-11-05): Wirtschaftliche Jagdrevierwahl für Piraten

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Piraten bewerten erreichbare Jagdreviere jetzt nach zivilem Verkehr, sichtbarer Fracht als Beuteindikator, Patrouillen- und Konkurrenzdruck sowie realen Reisekosten aus dem gemeinsamen finanzierbaren Tankroutenplaner. Routen mit negativer erwarteter Bilanz werden verworfen; bei mangelnden Aussichten oder schweren Hüllenschäden wird nach Möglichkeit die eigene Piratenbasis als Rückzugsort gewählt. Entscheidungen minten keine Credits und ersetzen nicht das bestehende Kampf- und Beutesystem. Reparaturen und Betankung bleiben kostenpflichtig; der tatsächliche Beuteertrag wird in dieser Erweiterung noch nicht als Marktpreisprognose kalkuliert. Neue Tests decken rentable Ziele, unerreichbare Ziele, knappe Betriebsmittel und kritische Schäden ab.

## Review-Log (2026-11-05): Piratenbeute und Betriebsergebnis

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Piratenschiffe mit tatsächlich im NPC-Gefecht erbeuteter Fracht planen die Rückkehr zur eigenen Gangbasis. An ihrem Heimatmarkt werden vorhandene Waren nur bei konkretem Marktpreis einmalig mit einem Abschlag von 35 % verkauft; die Mengen gehen in den Marktbestand über und die Credits in die vorhandene NPC-Geldbörse. Nicht gelistete Waren bleiben an Bord. Getrennte Zähler erfassen kumulierte Beuteerlöse, verkaufte Mengen und bezahlte Betriebsaufwendungen für Reparatur, Betankung und Werft-Upgrades. Die vorhandene Beuteübertragung bleibt auf reale Fracht begrenzt; weder der Zielentscheid noch ein Kampfsieg erzeugen Gratisgeld. Neue Tests prüfen Bestandsübertragung, Einmalverkauf und fehlende Verkaufsberechtigung außerhalb der Piratenbasis. Die Abwicklung erbeuteter **Spielerfracht** ist nicht Bestandteil dieser Erweiterung.

## Review-Log (2026-11-06): Aktiver NPC-Verkehr und orbitale Aufenthaltspositionen

**keine Statusänderung** der bestehenden 241 Voidbound-Feature-IDs. Der Sojourn-Sektor wird beim neuen Spiel mit 96 Sekunden regulärer NPC-Routen- und Wirtschaftssimulation vorinitialisiert, damit Händler, Miner, Berger, Patrouillen und Piraten nicht alle gleichzeitig in einer Hafen-Ruhephase beginnen. Das verändert keine Spieler-Spielzeit und erzeugt keine künstlichen Waren oder Credits. Stationäre NPCs erhalten deterministische, unterschiedliche Orbit- beziehungsweise Ankerpositionen um reale Planeten, Monde, Stationen und Arbeitsorte. Aktive NPC-Flüge beginnen und enden an diesen physischen Positionen; die angepassten Teilstrecken dienen sowohl der Sichtbarkeit als auch der finanzierbaren Treibstoffroutenplanung. Bei synthetischen Orten ohne definierten Objektradius bleibt der alte Mittelpunkt erhalten, damit keine nicht-finiten Distanzen entstehen. Die Piraten-Beuteliquidation, Hafen- und Wartungskosten aus PR #273 bleiben integriert. Regressionstests prüfen Orbitpositionen, Bewegung, Tankstopp-Finanzierbarkeit, NPC-Gefechtsanflüge und den deterministischen Vorlauf. Vollwertige persistent gespeicherte NPC-Orbits, dynamische Schiffsdocks und vollständige Voidbound-Parität werden durch diese Änderung nicht beansprucht.

## Review-Log (2026-11-06): Sektorweite Verkehrsverteilung und Sternkarten-Entzerrung

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Die bereits vorhandenen physischen NPC-Positionen erhalten ortsübergreifend stabil berechnete, breiter gestaffelte Aufenthaltsbahnen. Das Verfahren berücksichtigt benachbarte Monde, Planeten, Stationen und den Stern statt isoliert nur das jeweils angesteuerte Ziel. Schiffe nutzen unterschiedliche, deterministische Haltepositionen und bewegen sich lokal in einem begrenzten Orbitsegment, um nahegelegene Stationen nicht später auf einer Vollkreisbahn zu schneiden. Routenstart, tatsächliches Ziel und Treibstoffkalkulation greifen weiterhin auf dieselben physischen NPC-Positionen zu; synthetische Testorte ohne Radius bleiben ohne Orbitversatz.

Zusätzlich behandelt die automatische Sektorkampf-KI zivile Schiffe nicht mehr allein wegen einer hohen Aggressions-Persönlichkeitszahl als Patrouillenziele. Piraten greifen auf der Sternkarte nur tatsächlich beladene Schiffe in Flug- oder Arbeitseinsätzen an; ihre Jagdrevierprognose berücksichtigt entsprechende verwertbare Frachtkontakte. Ausgewählte/verfolgte NPCs behalten ihre Zielringe. Andere laufende NPC-Verfolgungen zeichnen keine großen orangefarbenen Kontaktkreise mehr, und eine bildschirmbezogene Kollisionsprüfung reduziert überlappende Schiffsnamen. Die 33 NPCs, ihre Rollen, die originalen Markttransaktionen und die bereits finanzierbaren Handels- und Treibstoffrouten bleiben erhalten. Es werden weder neue NPCs noch Beute oder Geld künstlich erzeugt; ein vollständiges Auftrags- oder Save/Load-System wird nicht behauptet.

## Review-Log (2026-11-06): Responsiver Kampagnenstart und sichtbarer NPC-Arbeitsverkehr

**keine Statusänderung** der 241 Voidbound-Feature-IDs. Die bisher beim synchronen Controller-Aufbau blockierend ausgeführte NPC-Vorgeschichte von 96 Sekunden wird durch eine kürzere, in Browser-Frames aufgeteilte Initialisierung von 24 Sekunden ersetzt. Ein sichtbarer Fortschrittsbildschirm wird vor der Controller-Konstruktion gerendert. Die initialen NPC-Schichten sind deterministisch gestaffelt, sodass einige NPCs echte wirtschaftliche Entscheidungen bereits zu Beginn treffen. Die Vorgeschichte läuft weiterhin durch die regulären Handels-, Hafen-, Treibstoff- und Reise-Zustandsmaschinen, erzeugt weder synthetische Fracht noch unverdiente Credits und verändert nicht die Spielerzeit. Alle 33 Wirtschaftsteilnehmer bleiben im Sektor. Alle Schiffe bleiben auf der Sternkarte nach den bestehenden Sensor- und Transponderregeln sichtbar, unabhängig von ihrer wirtschaftlichen Ruhe- oder Ladephase. Die NPC-Startpopulation wird stärker über reale Handelszentren verteilt: elf Frachter beginnen an elf unterschiedlichen Handelsplätzen, während Arbeiter sinnvollere Starthäfen nahe ihrer Einsatzorte erhalten. Im Bereich Haven und Meridian Exchange sind dadurch statt acht nur drei zivile Startschiffe stationiert. Neue echte Flüge, Gefechte, Mining und Bergung bleiben sichtbar. Es erfolgt keine rein kosmetische Teleportation im laufenden Spiel. Die Wirtschafts- und NPC-Logik der Kampagne bleiben für unsichtbare, angedockte Schiffe aktiv. Automatische Tests überprüfen die Schichtverteilung, die sektorweit verteilten Starthäfen, weiterhin sichtbare wartende Schiffe und den nicht mehr synchron blockierenden Vorlauf.

## Review-Log (2026-11-06): Lokale Transponderreichweite statt sektorumfassender NPC-Sichtbarkeit

**keine Statusänderung** der historischen Voidbound-Feature-IDs. Der Reichweitenfaktor ziviler Transponder auf der Sternkarte war auf 2.800 bis 4.600 Sojourn-Karteneinheiten bei Sensor-Modifikator 1 skaliert. Bei einer 6.200 × 5.200 Einheiten großen Welt führte das dazu, dass der Spieler fast den gesamten NPC-Verkehr bereits von Haven aus sah. Die lokale zivile Transponder-Empfangsreichweite wird auf 25 % des bisherigen Werts begrenzt (700 bis 1.150 Karteneinheiten bei Modifikator 1). Schiffe werden nicht gelöscht oder pauschal ausgeblendet: ihre echten Positionen, Orbits, Reisen, wirtschaftlichen Aktivitäten und Gefechte bleiben bestehen. Ihr Kontakt erscheint, sobald der Spieler nahe genug ist. Der Zoom der Sternkarte erhöht die Erkennungsreichweite nicht. Die unabhängig berechnete Piraten- und taktische Sensorreichweite sowie die Bergbau-Langstreckensuche bleiben unverändert. Regressionstests sichern sichtbare lokale Frachter, entfernte unsichtbare Transponder, höhere Reichweite erfahrener Sensorcrews und weiterhin kurze Piratenerkennung ab.

## Review-Log (2026-11-06): Fest definierter, wirtschaftlich gedeckter Sektorstart

**keine Statusänderung** der historischen Voidbound-Feature-IDs. Der 24-Sekunden-Vorlauf und die zufallsähnlich gestaffelten NPC-Startpausen entfallen. Stattdessen wird die Sektorpopulation beim Erstellen des Controllers unmittelbar in echte Anfangsrollen gesetzt: bis zu acht der elf Frachter kaufen Ware aus realem Marktbestand mit eigenen Credits und beginnen finanzierbare Handelsrouten bei unterschiedlichen Wegfortschritten. Bereits verbrauchter Treibstoff wird proportional zur zurückgelegten Streckenlänge abgebucht; bei Ankunft übernehmen die regulären Lade-, Verkauf- und Autonomie-Zustandsmaschinen. Drei von fünf Minern und zwei von vier Bergern arbeiten unmittelbar in ihren realen Einsatzgebieten, und die erste Förderung beziehungsweise Bergung wird ausschließlich über die existierenden Ressourcenallokatoren durchgeführt. Zwei Patrouillen sowie bis zu zwei wirtschaftlich tragfähige Piratenjagden starten mit regulärer Routenwahl. Andere Schiffe verbleiben in wirklichen Ruhe- und Liegephasen. Die Registrierung von 33 hypothetischen Schiffsplätzen an **jedem** Hafen wurde durch reale, kompakte Belegungen ersetzt. Schiffe liegen nahe bei der zugehörigen Station beziehungsweise außerhalb der Planetenoberfläche; auch das Spielerschiff besitzt einen echten Orbit-Anker, dessen Koordinaten bei Abflug, Ankunft und Notbergung konsistent verwendet werden. Der Ladebildschirm bleibt für die Konstruktion des Controllers bestehen, simuliert jedoch keine zusätzliche NPC-Spielzeit. Alle NPCs bleiben unter den bestehenden Sensor- und Transponderregeln sichtbar, ihre wirtschaftlichen Reserven werden nicht erfunden. Bei fehlender rentabler/finanzierbarer Route kann ein Frachter in der Wartephase verbleiben. Tests sichern tatsächliche Startaufträge und Orbitrouten ab.

## Review-Log (2026-11-06): Zoomabhängige Schiffsdarstellung und Sternkarten-Performance

**keine Statusänderung** der bestehenden Voidbound-Feature-IDs. Wartende NPC-Schiffe an Planeten, Monden und Stationen sowie das stationäre Spielerschiff werden in der entfernten Sternkartenansicht anhand ihrer tatsächlichen Orbitwinkel unmittelbar außerhalb des sichtbaren Planeten-/Auswahlrings dargestellt. Beim Vergrößern geht die Darstellung kontinuierlich zu den tatsächlichen Weltkoordinaten zurück; ab Zoom 3,3 sind diese unverändert. Reisen, Gefechte sowie Bergbau-/Bergungseinsätze in Asteroidenfeldern behalten stets ihre realen Positionen. Trefferzonen und Verfolgungslinien nutzen dieselbe visuelle Projektion, aber Sensorerkennung, Treibstoffverbrauch und NPC-Entscheidungen bleiben auf echten Weltkoordinaten.

Schiffsnamen werden nicht mehr allein aufgrund der niedrigen Zoomstufe unterdrückt. Die vorhandene Kollisionsprüfung für Schiffsnamen sucht zusätzliche freie Positionen, hält ausgewählte Kontakte sichtbar und verhindert Überlagerungen mit Planeten. Der aufwendige Sternkarten-Render- und Sichtbarkeits-/Marktdatenmodellaufbau wird auf maximal 24 Aktualisierungen pro Sekunde begrenzt; die eigentliche Simulation der Schiffe, Märkte und Gefechte läuft weiter pro Browser-Frame. Das beseitigt vermeidbare redundante Canvas-Arbeit, ohne die Simulationszeit zu verlangsamen; andere Ursachen für mögliche Browser-Hänger können daraus nicht ausgeschlossen werden. Automatische Tests prüfen Zoomkontinuität, physische Flugkoordinaten, Beschriftungen und die Render-Drosselung.

## Review-Log (2026-11-06): Stabile orbitale Kartensymbole bei allen Zoomstufen

**keine Statusänderung** der historischen Voidbound-Feature-IDs. Der bisherige Übergang von ringnahen Kartenpositionen zu physisch maßstabsgetreuen Positionen bei Zoom 1,4–3,3 wird ausdrücklich entfernt: Stationäre Schiffe an Planeten, Monden oder Stationen verbleiben auf jeder Zoomstufe knapp außerhalb desselben Auswahlrings, der auch den entsprechenden Himmelskörper markiert. Dabei bleibt die innere Schiffskante mit einem kleinen konstanten Abstand außerhalb des Rings. Ein deterministischer Winkelabstand entzerrt mehrere sichtbare Schiffe am selben Hafen und bezieht das Spielerschiff ein. Ankunft und Abflug werden ausschließlich in der Darstellung über einen kurzen, kameraunabhängigen 550-ms-Übergang zwischen realer Flugposition und schematischer Orbitposition verbunden. Bei Zoomänderungen wird die Zwischenposition in jedem Frame mit der aktuellen Kamera neu berechnet; dadurch entsteht kein zoomabhängiger Ankunftsort. Auf der Sternkarte nutzen Schiffssprites, Klick-Hitflächen, Routenanfänge und Verfolgungslinien dieselben visuellen Positionen. Die Simulationskoordinaten, Navigationsstrecken, Treibstoffkosten, Sensorreichweiten, NPC-Jagden und Wirtschaft bleiben unverändert. Bei aktiven Bergbau-/Bergungsgebieten und für tatsächliche Reisen ist weiterhin die reale Position maßgeblich. Regressionstests prüfen fünf Zoomstufen, gestaffelte Orbitbelegung, echte Flugpositionen sowie kontinuierliche Ankunfts-/Abflugsübergänge.

## Review-Log (2026-11-06): Rückflug nach vorzeitigem Verlassen einer Bergungsmission

**keine Statusänderung** der bestehenden Voidbound-Feature-IDs. Dynamische Bergungssignale und Notruf-Missionen besitzen einen gültigen Weltpunkt, aber keine eigene Kennung in der statischen Weltkarte. Nach dem Abbruch beziehungsweise Verlassen einer lokalen Bergungsmap konnte deshalb die Treibstoff-Routenplanung versuchen, die dynamische Missions-ID als statischen Planeten zu laden. Das verhinderte das Aktualisieren der Sternkarten-Zielauswahl oder des Flugs. Die Routenplanung behandelt solche temporären Startorte jetzt wie eine Abreise aus freiem Raum und nutzt die echten Schiffskoordinaten. Die Berechnung von Treibstoffbedarf, kostenpflichtigen Zwischenstopps, Gefahrenrouten und der Ankunft an regulären Planeten bleibt aktiv. Regressionstests decken direkte und mehrteilige Routen von Missionspunkten, Kartenprojektion mit Orbit-Endpunkten sowie die reguläre Navigation von statischen Bergungsgebieten ab.

## Review-Log (2026-11-06): NPC-Wirtschafts-Langzeittest (90 Tage)

**keine Statusänderung** der bestehenden Voidbound-Feature-IDs. Ein reproduzierbarer Diagnosetest führt die physische NPC-Wirtschaft mit 24 Zivil- und 9 Piratenschiffen auf dem aktuellen Sektordatensatz 90 simulierte Wirtschaftstage aus. Er berichtet Guthaben nach Rolle, abgeschlossene Reiseetappen, ausbleibende Reisetätigkeit, Treibstoffknappheit, Tage mit null Credits sowie erfasste Piraten-Beuteerlöse und Betriebsausgaben. Ungültige Kredit-, Fracht-, Treibstoff- oder Marktwerte führen zu Testfehlern. Ein zusätzlicher kontrollierter Überfall prüft, dass tatsächlich gestohlene Fracht nach Verkauf an der Gangbasis nur einmal vergütet und physisch im Markt gebucht wird. Der Basislauf enthält ausdrücklich **keine automatisch ausgefochtenen Gefechte**, weshalb natürliche Beutehäufigkeit und langfristige Piratenrentabilität daraus nicht abgeleitet werden dürfen. Der Test verändert keine Gameplay-Regeln.

## Review-Log (2026-11-12): Langzeittest mit echten NPC-Gefechten

**keine Statusänderung** der historischen Voidbound-Feature-IDs. Der vorhandene 90-Tage-Wirtschaftstest wurde mit dem produktiven `createStarMapEngagementService` verbunden: Während der normalen Schiffsbewegungen laufen jetzt auch automatische Zielerfassung, Verfolgung, strategische NPC-Gefechte, Hüllenschäden, Bergung und tatsächliche Beuteübertragung. Der Bericht zählt begonnene und abgeschlossene Gefechte und gibt zusätzlich je NPC den Credit-Verlauf, Reiseetappen, Resttreibstoff, Hüllenstatus, Beuteerlöse, Betriebsaufwendungen und Niederlagen aus. Credits sind eine Liquiditätskennzahl, keine vollständige Gewinn- und Verlustrechnung; vorhandene Fracht und verbaute Komponenten sind nicht zu aktuellen Marktwerten bilanziert. Ohne ausreichend natürliche Begegnungen kann der Test weiterhin keine statistisch belastbare Aussage zur Piratenrentabilität liefern. Der separate kontrollierte Verkaufstest bleibt bestehen. Gameplay-Regeln werden nicht angepasst.

## Review-Log (2026-11-12): Physische Piratenbeute nach gewonnenen NPC-Gefechten

**keine Statusänderung** der historischen Voidbound-Feature-IDs. Die 90- und 365-Tage-Wirtschaftstests mit automatischen NPC-Kämpfen meldeten viele Piraten-gegen-Zivilisten-Gefechte, aber keine einzige verbuchte Beute. Ursache: Die Abrechnung nach Kampfende verwendete die für die **Zielauswahl vor dem Kampf** bestimmte Prüfung `npcIsPiratePrey`, die einen intakten, nicht bereits im Gefecht befindlichen Gegner verlangt. Nach Kampfende sind die beteiligten Schiffe jedoch noch als `engaged` markiert; besiegte Gegner haben oft zusätzlich null Hüllenpunkte. Die neue Abrechnung überprüft statt des aktuellen Kampfzustands ausschließlich die Rolle des Siegers (Pirat) und des Verlierers (Frachter, Miner oder Berger). Es werden unverändert nur tatsächlich im Schiff vorhandene Ressourcen entnommen und übertragen; Gewinne entstehen erst durch deren späteren Verkauf am Gang-Heimathafen. Patrouillen, Pirat-gegen-Pirat-Gefechte und zivile Siege erzeugen keine Piratenbeute. Regressionstests sichern die Verwertung bereits kampfunfähiger und als `engaged` markierter ziviler Gegner ohne Frachtduplikation. Keine Änderung an Waffen, Gefechtsstärke oder Marktpreisen.

## Review-Log (2026-11-12): Voidbound-Schmuggel, verdeckter Frachtraum, Zoll

**17 Feature-IDs neu bewertet**, siehe Matrix. Sojourn übernimmt die Voidbound-Daten für den verdeckten Frachtraum (24 t versteckt, 12 t Verlust normaler Kapazität, Verschleierung 0,68, 750.000 Credits Umbau, 300.000 Credits Informantenwissen ab Welt-Tag 21) und dessen Installation ausschließlich an den beiden Piratenstützpunkten. Illegale Waren können separat verborgen und wieder ausgeräumt werden; Kapazitäten und tatsächliche Bestandsänderungen gelten für Spielerhandel. Ein fraktionsgebundener Unterwelt-Schutzbrief verhindert passive Angriffe der Schutzfraktion, kostet 5 % auf illegale Warenverkäufe und verteilt 65 % dieser Gebühr an die entsprechende lebende Piratenflotte.

Hafenstichproben bei Ankunft sowie physische Patrouillenkontrollen während echter Raumreisen können als verpflichtende Begegnung erscheinen; auch legale Fracht kann eine Stichprobe auslösen. Frachtdokumente, Durchsuchung, Hafenzahlung sowie Flucht/Widerstand im Raum ändern die Kontrollausgänge. Scan findet sichtbare und versteckte Kontrabande probabilistisch; bei Nachweis werden tatsächliche Warenmengen und Kostengrundlagen gekürzt sowie Strafzahlungen/gestiegener Verdacht verbucht. Laufende Simulation pausiert, solange die verpflichtende Kontrollentscheidung offen ist.

**Noch keine vollständige Voidbound-Parität:** Kein erzählter Tavernen-Informationskontakt mit Aufschubdialog, keine separate NPC-Schmuggler-KI/Zollkontrolle gegen NPCs, keine weltweiten Schwarzmarkt-Supply-Pools/Crime-Attention-Preise, kein eigenes Kampfkennzeichen für Zollwiderstand und kein vollständiges Save-System für Umbau/Schmuggelzustand. Die Auslegung von Raumflucht und Widerstand ist zunächst einfacher als das Voidbound-System. Keine fingierten Angaben zu fertiger Parität.

## Review-Log (2026-11-12): PR #286 – NPC-Schmuggel und Unterwelt-Nachricht

**Paritätsänderung:** `npc.smuggling_inspections` wird von **offen** auf **teilweise** gesetzt. Drei bereits bestehende zivile Frachter sind als risikobereite Schmuggler markiert; ihre Waren, Einnahmen, Frachtbewegungen, Flugrouten und Treibstoffverbräuche laufen über die normale NPC-Marktökonomie. Illegale Handelsziele werden mit persönlichen Marktinformationen und erwarteten Risiken bewertet. Zollprüfungen bei Hafenankunft und tatsächlichem Kontakt mit einer Patrouille scannen die physische Schmuggelladung; mögliche Konsequenzen umfassen leere Prüfungen, Flucht, bewaffneten Widerstand, Warenverlust, bezahlte bzw. offene Bußgelder und ansteigenden Verdacht. Ein Schutzbrief gilt nur gegenüber der eigenen Piratenfraktion; 5 % Gebühr auf tatsächliche illegale NPC-Verkäufe, davon 65 % an diese Piratenflotte.

**Benachrichtigungen:** Ab Wirtschaftstag 21 erscheint einmalig eine verschlüsselte Unterwelt-Nachricht über den Kontakt zum Einbau des verdeckten Frachtraums; derselbe Vorgang wird im Bordcomputer protokolliert. Entdeckte NPC-Schmuggelereignisse werden ebenfalls im Bordcomputer-Log gemeldet. `smuggling.hidden_hold_intel_staged` bleibt **offen**, weil der vollständige Tavernendialog samt Aufschub- und Rückkehrvarianten noch fehlt. Für alle anderen historischen Voidbound-Feature-IDs **keine Statusänderung**. Kein vorzeitiges Hochstufen der Zollgefechte, des vollständigen NPC-Schwarzmarkts, der Save-Persistenz oder der globalen Markt-/Kriminalitätsdynamik.

## Review-Log (2026-11-12): NPC-Wirtschaftsprüfung mit Schmuggel und laufenden Kosten

**Paritätsänderung:** `npc.capital_sinks` von **offen** auf **teilweise**. Zivile NPCs zahlen jetzt tägliche reale Betriebskosten auch auf Reisen, mit deckelnder Liquiditätsprüfung und einmaliger Tagesabrechnung. Der bestehende 90–365-Tage-Ökonomietest verarbeitet zusätzlich deterministische NPC-Schmugglerkontrollen, illegale Verkäufe und Schutzgebühren, mit getrennten Kennzahlen für Beschlagnahme, Bußgelder und Ausgaben. Die zugehörigen Tests sind hinzugefügt. Vollständige NPC-Schiffsklassen-Progression, Populationsneugründung und Spieler-Handelsmandate bleiben **offen**; dieses Paket behauptet keine solche Parität.

## Review-Log (2026-11-12): Berufswirtschaft, NPC-Nachfolger und Handelsmandate

**Konservativ teilweise umgesetzte Parität:** NPCs investieren an echten Werften in größere Mk-IV-Schiffsklassen; die Sprites benutzen zunächst skalierte bestehende Silhouetten. Nach mindestens drei verlorenen Gefechten bei unzureichendem Kapital können zivile Unternehmen ausfallen; ein Nachfolger wird frühestens fünf Tage später und ausschließlich aus einem begrenzten, durch reale Handelsgebühren gespeisten Versicherungsfonds registriert. Fracht wird in tatsächliche Marktbestände zurückgeführt oder als Ressourcenverlust bilanziert. NPC-Handelscharter beeinflussen Verkaufserlöse.

Spieler erhalten ein unabhängiges Grundmandat; über die Hafen-Handelsansicht können sie es kündigen und kostenpflichtig Veylan oder Mercator beitreten. Gebühren und fraktionsgebundener passiver Piratenschutz wirken auf echte Transaktionen/Begegnungen. Umfangreichere Voidbound-Dialoge, individuelle Namenswahl, Vertragsfristen sowie vollständig persistente Speicherstände bleiben offen. Die bestehende NPC-Langzeitsimulation enthält Aufstiege, Registrierungen, Schutzgeld, Zoll und Versicherungsfonds; `npm run test:economy-horizons` prüft die drei Konfigurationen 90, 180 und 365 Tage.

### 2026-11-12 — Korsarenblockaden, Konzessionen und Patrouillenaufträge

Portierung anhand von Voidbound `830ff178`: `js/systems/market-sabotage.js`, `mining-prospecting.js`, `mining-claims-world.js` sowie deren Verhaltenstests. Drei neue Domain-Owner besitzen getrennte JSON-kompatible Snapshots. Blockaden sperren NPC-Handel und reservieren reale Korsaren; Patrouillen reisen als Entsatz an. Konzessionen nutzen dieselbe Ressourcenallokation für Spieler und NPCs. Gebühren werden zwischen echten Konten transferiert. Patrouillenaufträge vergüten überprüfte Zielankunft mit zwölf Sekunden ohne lokale Korsaren bzw. einen gewonnenen Kampf gegen das beauftragte Ziel; zivile Angriffe entziehen das Mandat.

Die hier angefragten Kernfunktionen sind integriert; zusätzliche Voidbound-Mechaniken (Claimdiebstahl, Tiefenbergbau, Sabotage-Prognosemodell und spezielle Blockade-Kartenoverlays) werden nicht als vollständig portiert ausgewiesen. Der visuelle Gameplay-Check bleibt offen: Chromium-Start scheitert in der Ausführungsumgebung an einer Socket-Beschränkung.

## Review-Log (2026-11-13): PR #294 – Enterkampf, Wrackdecks und Konsequenzen

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Geprüft wurden insbesondere `boarding.tactical_hex`, `boarding.simulation`, `boarding.weapon_profiles`, `boarding.wreck`, `salvage.boarding_wreck`, `crew.combat_training` und `crew.injury_healing`. Die Sojourn-Erweiterung ergänzt einen gerichteten 60°-Flammenkegel mit mehreren eigenständigen Treffern, Sichtblockern und möglichem Freundbeschuss sowie genauer geprüfte Feuerbereitschaft mit Sichtlinie, Zielsektor und Unterdrückung. Acht unterschiedliche begehbare Wrack-Innenraumkarten erhalten eigenständige Deck- und Missionsbeschreibungen. Gefallene Wrackverteidiger bleiben nach Rückzug ausgefallen; Folgebesuche respektieren verbleibende Verteidiger und eine Bergungsfreigabe nach Sieg. Die Gefechtsauswertung protokolliert Crew-Verluste, Verletzungen und Feindverluste im After-Action-Bericht und im `boarding.ended`-Ereignis ohne doppelte Erfahrungsbuchung. Die neue Testabdeckung umfasst Kegel, Freundbeschuss, Schotts, Feuerbereitschaft, Wrackkarten und Folgewirkungen. **Nicht enthalten:** vollständige Spielstand-Persistenz, Prisenlogik, Schiffseroberung oder neue Flottensysteme. Eine vollständige 1:1-Voidbound-Parität wird für diese Bereiche deshalb nicht behauptet.

## Review-Log (2026-11-14): Issue #300 / PR 1 – persistente Asteroiden-Weltsimulation

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Die vorhandenen Sojourn-Funktionen für NPC-Mining, Konzessionen, lokale Piraten und Sicherheitsdrohnen werden auf eine gemeinsame Feldinstanz mit dauerhaftem NPC- und Erzstatus umgestellt. Die Kampagnenzeit treibt das Offscreen-Geschehen; das Betreten des Asteroidenfelds erzeugt keine zweite unabhängige NPC-Wirtschaft. Die abstrakte Arbeiter-Tagesförderung wird für physisch simulierte Miner unterdrückt. Detaillierte Architektur und bewusst offene Einschränkungen stehen in `docs/ASTEROID_WORLD_SIMULATION.md`.

Noch **keine** vollständige Voidbound-Parität oder Spielstand-Persistenz: Die Rechts-Zustandsmaschine, simultane Mehrparteiengefechte und der vollständige Career-Save/Load-Prozess bleiben in Issue #300 Folge-PRs.

## Review-Log (2026-11-14): Issue #300 / PR 2 – Rechtsregister und Fahndung

**Keine pauschale 1:1-Voidbound-Parität:** Der Rechtsstatus wird ausdrücklich von offenen Forderungen getrennt. Ein tatsächlicher, nicht autorisierter Erzabbau erzeugt wertabhängige Forderungen; erst Verweigerung bzw. bestätigter Notruf aktiviert eine Fahndung. Registrierung bleibt auf der echten Schiffs-ID, während Transponderfälschungen nur Sichtbarkeit erschweren. Das neue In-Game-Modal ersetzt blockierende Browserdialoge. Spieler und NPCs nutzen dasselbe Gläubiger-/Schuldnerbuch; bereits abgerechnete Förderung darf bei weiterer Sensorbeobachtung nicht doppelt berechnet werden. Straflager der NPCs werden während der Spielerhaft mitfortgeschrieben. Details, bekannte Grenzen und Abnahme in `docs/LEGAL_CASE_LIFECYCLE.md`.

**Weiterhin offen:** Vollständiger Karriere-Save/Load, echter Browser-End-to-End-Durchlauf einschließlich Patrouillenreise und simultane Mehrparteienkämpfe.

## Abnahme-Review (2026-11-14): Integrationsprüfung zu Issue #300 (PR #301 / #302)

**Keine Statusänderung** der historischen Feature-Parität. Ein realer Simulationstest (`tests/operations/world-law-integration.test.cjs`) prüft die Integration der persistenten Asteroidenwelt mit der Rechtslogik: unbeobachteter NPC-Erzabbau, Abnahme aus realen Erzbeständen, Sensor-Notruf, konkrete Schuld, physische Patrouillenreise, Rückkehr zum gleichen Feldzustand und NPC-Straflager mit abschließender Zahlung. Ein zusätzlicher manueller Browsertest der vollständigen UI-Kampagne ist hiervon ausdrücklich **nicht** ersetzt.

## Review-Log (2026-11-15): PR #313 – Player-Economy-Career-Checkpoint

**keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Der PR ergänzt einen versionierten, abgekoppelten Checkpoint für den Spieler-Handelszustand (Credits, Warenmengen, Kostenbasis, versteckte Ladung, reservierte Kapazität und Schmuggelabzug). Die Wiederherstellung prüft Eingaben und erzeugt einen neuen PlayerTradeService, ohne den aktiven Zustand zu verändern. Regressionstests decken Roundtrip, Isolation und ungültige Daten ab. Es gibt weiterhin **kein vollständiges Career-Save/Load**, keine Save/Load-Oberfläche und keine Behauptung vollständiger Voidbound-Parität. Die übrigen Career-Abschnitte und ihre Integration bleiben offen.

## Review-Log (2026-11-15): Career-Checkpoint für Schiffseigentum

**keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Ein isolierter Restore-Pfad für die Liste gekaufter Schiffsrümpfe wird vorbereitet: Er validiert bekannte, eindeutige Schiffs-IDs und den Starterrumpf und belastet die Spieler-Credits beim Wiederherstellen nicht erneut. Die aktive Schiffsauswahl, lose Komponenten, Forschungsfreischaltungen und vollständige Career-Speicherung bleiben offen. Installierte Komponenten werden über validierte Schiffsslots in einem neuen Loadout-Service wiederhergestellt. Treibstoff und Hüllenschäden werden als eigene, validierte Betriebszustände wiederhergestellt, ohne erneute Reparatur- oder Tankkosten. Keine neue Save/Load-Oberfläche.

## Review-Log (2026-11-15): Career-Restore loser Schiffskomponenten und Forschung

**keine Statusänderung** der historischen Voidbound-Feature-IDs. Dieser PR ergänzt isolierte, validierte Wiederherstellung für lose Schiffskomponenten einschließlich Seriennummern sowie freigeschaltete Schiffswerft-Forschungsboni. Lose Komponenten werden nicht erneut in die reservierte Frachtkapazität gebucht; Forschung wird nicht durch erneutes Abspielen von Bergungsereignissen freigeschaltet. Die aktive Schiffsauswahl und globale Career-Sitzungsintegration bleiben offen; keine Save/Load-Oberfläche.

## Review-Log (2026-11-15): Career-Ship-Progression-Komposition

**keine Statusänderung** der historischen Voidbound-Feature-IDs. Die bestehenden Adapter für Eigentum, installierte Komponenten, lose Komponenten und Forschung werden erstmals zusammen mit der aktiven Schiffsauswahl als isolierter, validierter Restore vorbereitet. Die aktive Schiff-ID muss im Eigentumsbestand enthalten sein; beim Staging werden weder Credits erneut belastet noch lose Komponenten erneut reserviert. Betriebszustände (Treibstoff/Hüllenschäden) besitzen weiterhin einen separaten Adapter; globale Career-Sitzungsintegration, UI und vollständiges Save/Load sind noch offen.

## Review-Log (2026-11-15): Gemeinsamer Spieler-/Schiff-Checkpoint

**keine Statusänderung** der historischen Voidbound-Feature-IDs. Die Spielerökonomie, Schiffseigentum, aktive Schiffsauswahl, Loadouts, lose Komponenten, Forschungsboni und Betriebszustände werden in einem gemeinsamen Capture und einem frischen Staging-Pfad zusammengeführt. Ungültige Betriebszustände dürfen keine aktive Spieler- oder Schiffautorität verändern. Die Integration in die vollständige Career-Session, übrige Domänen und Save/Load-UI bleiben offen.

## Review-Log (2026-11-15): Save-Impact-Gate und Wirtschaftsereignisse

**keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Neue
Architekturprüfung verlangt bei Gameplay-Änderungen eine explizite
Save-Impact-Entscheidung. Markt-Ereignisse besitzen einen isolierten
versionierten Checkpoint mit aktuellem Tag, aktiven Situationen und
fortsetzbarer deterministischer Tagesgenerierung. Kein vollständiger
Career-Restore und keine Save/Load-UI.

## Review-Log (2026-11-15): Marktintel-Checkpoint

**keine Statusänderung** der 241 historischen Voidbound-Feature-IDs.
Spieler-Marktbeobachtungen und Sensor-Historie sind als versionierte, isolierte
Snapshots vorbereitet. Restore übernimmt keine geheimen aktuellen Marktpreise
und überschreibt die aktive Simulation nicht. Globale Career-Komposition fehlt.

## Review-Log (2026-11-15): NPC-Wirtschaftstag fortsetzen

**keine Statusänderung** der historischen Voidbound-Feature-IDs. Der
NPC-Economy-Dienst erfasst den letzten verarbeiteten Tag sowie seine NPC-IDs,
um laufende Tagesabrechnungen und vorhandene Marktkenntnis beim Staging nicht
neu zu initialisieren. Alle übrigen NPC-Laufzeitdaten erfordern weiterhin den
separaten NPC-Sektorcheckpoint und eine konsistente Career-Session-Komposition.

## Review-Log (2026-11-15): Gemeinsame Wirtschafts-Servicegruppe

**keine Statusänderung** der 241 historischen Voidbound-Feature-IDs.
Die Teiladapter für Märkte, physische Ressourcen, Ereignisse, Markt-Intel
und NPC-Wirtschaftstag sind als frische gemeinsame Session komponiert und
werden durch einen übergreifenden Roundtrip-Test geprüft. Spieler und
NPCs müssen weiterhin aus demselben Save stammen; kein globaler Career-Swap.

## Review-Log (2026-11-16): Sektorhandel und NPC-Wirtschaft gemeinsam laden

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Neuer
übergreifender Restore der Spieler-Wirtschaft, NPC-Sektorrouten und laufenden
Handelspläne gegen dieselbe Marktinstanz. Beschädigte Waren-/Ortsreferenzen
werden abgewiesen; der vollumfängliche Career-Session-Swap fehlt weiterhin.

## Review-Log (2026-11-16): Career-Crew-Checkpoint

**Keine Statusänderung** historischer Feature-IDs. Versionierter Roster-Snapshot
für Fähigkeiten, Training, Verwundungen, persönliche und Boarding-Ausrüstung
sowie schiffsbezogene Stationszuordnungen. Neue, isolierte Wiederherstellung;
vollständiger Career-Swap bleibt offen.

## Review-Log (2026-11-16): Kampagnenaktionsbelege

**Keine Änderung** der historischen Feature-IDs. Kampagnenstände und bereits
angewendete Belohnungsbelege werden isoliert wiederhergestellt; ein Gate
verhindert neue Belohnungseffekte, bevor die gesamte neue Session aktiv ist.

## 2026-11-16 – Career-Speicherintegration im Draft-PR #319

Neue Checkpoints für laufende Kämpfe, lokale NPC-Felder, Bergungsereignisse,
Kampagnenwelten, Crew, Recht/Haft, Handelsmandat, Schmuggel und Fraktionsruf.
Bestehende Feature-Parity-Wertungen ändern sich nicht durch diese noch nicht
vollständig am Live-Controller aktivierte Speicherung.

## Review-Log (2026-11-16): Career Save/Load-Neustarttests PR #320

**keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Dieser
PR erweitert ausschließlich die bestehenden Career-Regressionstests: ein
Spieler kauft im laufenden Markt Ware, speichert den JSON-Spielstand, startet
mit neu erzeugten Services, verkauft Ware und simuliert einen weiteren
Wirtschaftstag. Fracht, Credits, Marktpreise und physische Ressourcen müssen
mit einer nicht unterbrochenen Vergleichssimulation übereinstimmen. Zusätzlich
wird ein bereits reisender NPC-Frachter mit Fracht und eine laufende
NPC-Verfolgung fortgesetzt. Ein manipulierter Spielstand wird abgewiesen,
ohne die aktive Session zu verändern. Die Tests ersetzen keinen vollständigen
Browser-Neustart und keine manuellen UI-Prüfungen; sie ändern keine
Gameplay-Mechanik und begründen keine neue Paritätswertung.

## Review-Log (2026-11-16): Career Save/Load-Menüs (PR #321)

**keine Statusänderung** der 241 historischen Voidbound-Feature-IDs.
Im Hauptmenü ist der vorhandene lokale Career-Slot über „Spiel laden“ und
„Karriere fortsetzen“ erreichbar; das Esc-Menü ergänzt eine bestätigte
Ladeaktion. Der bestehende versionierte Save-Store und der atomare
14-Bereiche-Restore werden genutzt; kein neues Wirtschaftssystem,
keine Änderung am Save-Format und keine neue Parity-Einstufung.
Visuelle Browser-End-to-End-Tests und mehrere Speicherplätze bleiben offen.

## Review-Log (2026-11-16): NPC-Aufenthaltsorte bei Career-Restore

**keine Statusänderung** der historischen 241 Voidbound-Feature-IDs.
Validierung der NPC-Weltorte an Nichtmarkt-Standorten (insbesondere
Sicherheitsdrohnen an Bergbaugebieten) korrigiert, ohne Wirtschaft,
Speicherformat oder Feature-Parity zu ändern. Die strenge Validierung
von Marktbeobachtungen bleibt erhalten.

## Review-Log (2026-11-17): Opt-in Browser-Performance-Diagnose (PR #330)

**keine Statusänderung** der historischen 241 Voidbound-Feature-IDs.
Die Browser-Diagnose ist mit `?perf=1` explizit zu aktivieren und misst
Navigation, Zielauswahl, Kartenrendering, lokale Szenen, Kampf und Bergung.
Die Dauerwerte werden nur in der Browser-Konsole und im Arbeitsspeicher
bereitgestellt; ohne Opt-in entstehen keine Zeitmessungen. Keine Gameplay-,
Save/Load- oder Simulationsänderung.

## Review-Log (2026-11-17): NPC-Reise-Neuplanung bei Bergungszielen (PR #331)

**keine Statusänderung** der 241 historischen Voidbound-Feature-IDs.
Eine vorhandene NPC-Reise zu temporären Bergungs- oder Notsignal-Ziel-IDs darf
bei aktiver Piratengefahr nicht als Weltort neu geplant werden. Die bereits
berechnete Route läuft stattdessen weiter; reguläre Weltort-Routen werden
weiterhin dynamisch überprüft. Regressionsprüfung ergänzt, ohne neue Gameplay-
oder Persistenzstruktur.

## Review-Log (2026-11-17): Career-Browser-Neustarttest (PR #332)

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Ein
Chromium-End-to-End-Test durchläuft die echten Start-/Save-/Continue-Menüs mit
vollständigem Browser-Reload und prüft den vorhandenen 14-Sektionen-Career-Save,
Identität, Spielerinventar, Schiffe, Recht, Ansprüche und NPC-IDs. Absichtlich
korrupte Saves dürfen nach einem Neustart keine Ladeaktion freischalten.
Weder Spielmechanik noch Speicherformat werden geändert; fortgeschrittene
Welt-/Kampf- und Rechts-Reload-Szenarien bleiben gesondert zu prüfen.

## Review-Log (2026-11-17): NPC-Schmuggelzeitgeber beim Karriere-Restore (PR #333)

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs.
Patrouillenintervall, letzte Hafenankunft und laufende Zoll-Abklingzeit
sind jetzt an den betroffenen Sektor-NPCs gespeichert und überdauern den
atomaren Career-Restore. Die Verdachtsreduktion beginnt nach einem Reload
am gespeicherten Wirtschaftstag. Ein Regressionstest prüft identische
Fortsetzung beider Simulationsverläufe und die Ablehnung negativer Timer.

## Review-Log (2026-11-17): Speichern während laufender NPC-Bergung (PR #333)

**Keine Statusänderung** der historischen 241 Voidbound-Feature-IDs.
Validiert wird nun auch der reguläre NPC-Bergungsflug zu temporären
Ereigniskoordinaten und die kurze Ankunftsphase; andere ungültige Weltorte
bleiben verboten. Regressionstest verhindert, dass globale Career-Saves
wegen einer laufenden, unbeobachteten NPC-Bergungsmission scheitern.

## Review-Log (2026-11-17): Repository-Auffindbarkeit reduzieren (PR #335)

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. README und allgemeine npm-Paketbeschreibung wurden auf ausdrücklichen Wunsch entfernt. Der bestehende Qualitätstest für markenfremde Begriffe überspringt eine fehlende README-Datei; Quellcode, Spielmechanik, Persistenz und CI-Prüfumfang bleiben unverändert. COPYRIGHT.md sowie technische Projektunterlagen bleiben erhalten.

## Review-Log (2026-11-17): Lizenzungeklärte Medien entfernen, optionale Fallbacks (PR #336)

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Entfernt wurden alle derzeit in diesem Branch enthaltenen Audio- und Bilddateien mit noch ungeklärten Publikationsrechten. Laufzeit: fehlende Audiodateien ergeben Stille, der Porträteditor zeigt Platzhalter, Schiffssprites haben weiterhin geometrische Fallbacks, CSS-Hintergründe behalten ihre Grundfarbe. Schiffsdefinitionen, Hardpoints, Gameplay und Save-Schema werden nicht entfernt. Wieder hinzukommende Medien werden an denselben Pfaden bzw. unter `public/audio/` erkannt und geprüft. Details: `docs/OPTIONAL_MEDIA.md`. Die Dateien bleiben trotz Löschung aus dem aktuellen Stand in alten Git-Commits potentiell abrufbar; diese Änderung ist kein History-Rewrite.

## Review-Log (2026-11-17): Sicherheitsdrohnen-Startzustand beim Save (PR #336)

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Neue lokale Sicherheitsdrohnen übernehmen weiterhin Kampfwerte des Patrouillenschiffs, aber keine fremden Reise-, Verfolgungs- oder Orbitdaten. Dies verhindert die Ablehnung gültiger Karriere-Speichervorgänge in unbeobachteten Asteroidenfeldern. Ein eigener Regressionstest sichert den Zustand ab.

## Review-Log (2026-11-17): Erweiterte Rechtsakten-Save/Reload-Prüfung (PR #337)

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Ein neuer persistenter Regressionstest deckt wiederholte Wiederherstellung von offenen Forderungen und Teilzahlungen, Fahndung, Transponder-Tarnung, NPC- und Spielerhaft, Einmal-Abrechnung und Entlassung ab. Keine Gameplay- oder Save-Schema-Änderung. Die weitergehenden Browser- und Langzeitsimulations-Abnahmen aus Issue #300 bleiben offen.

## Review-Log (2026-11-17): Mehrfeld-Hintergrundsimulation und Reload (PR #338)

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Ein reproduzierbarer Integrationstest prüft zwei voneinander getrennte Asteroidenfelder mit NPC-Bergbau außerhalb der Spieleransicht, Erz- und Frachterbestände, vollständige Feld-Checkpoints einschließlich Piraten- und Drohnenzustand sowie den Übergang zwischen aktiver und Hintergrundsimulation nach Save/Reload. Keine Änderungen an Gameplay- oder Save-Schema. Die längere reale Browser- und Performance-Abnahme aus Issue #300 bleibt separat offen.

## Review-Log (2026-11-17): Reale Chromium-Langzeitsitzung (PR #339)

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Der vorhandene Browser-Neustarttest prüft zusätzlich eine laufende Karriere über längere reale Renderzeit und zwei vollständige Dokument-Neustarts. Er kontrolliert den Erhalt aller Asteroidenfelder und Claims, unveränderte NPC-Identitäten, eindeutige Rechtsvorfälle sowie das Ausbleiben ungefangener Browserfehler. Frame-Zeitwerte werden als Diagnose protokolliert, nicht als hardwareunabhängige Leistungsgarantie bewertet. Simulierte Piratenangriffe und vollständige Fahndungs-/Blockade-Spielabläufe bleiben zur gesonderten Abnahme aus Issue #300 offen.

## Review-Log (2026-11-18): Test-Schiffwechsler mit Mk-II-Ausstattung (PR #343)

**Keine Statusänderung** der historischen 241 Voidbound-Feature-IDs. Ausschließlich
bei expliziter Nutzung des bestehenden Entwickler-Schiffwechslers erhält das
gewählte Schiffsmodell passende Mk-II-Komponenten auf allen aktiven Slots
und eine hüllenschadensstarke Mk-III-Railgun am primären Bug-Hardpoint.
Ein ausreichend dimensionierter Generator bleibt von der Mk-II-Vorgabe
ausgenommen. Reguläre Startschiffe und NPC-Loadouts bleiben unverändert.
Alle Schiffsmodelle werden auf gültige Einbauplätze, Waffenstufen und
Energieversorgung getestet. Der vorhandene Career-Schiffscheckpoint speichert
auch diese eingebauten Komponenten unverändert; kein neues Save-Schema.

## Review-Log (2026-11-18): Projektspezifische Schiffsgrafiken wiederherstellen

**Keine Statusänderung** der historischen 241 Voidbound-Feature-IDs. Aus der
Git-Historie wurden die 28 ursprünglich für Sojourn erstellten Schiffssprites
(Frachter, Miner, Patrouille und Bergung, jeweils Varianten 01–07) bytegleich
zurückgeholt. Bestehende Asset-Tests prüfen die Dateistandards. Schiffsdefinitionen,
Hardpoints, Spielmechanik, Wirtschaft und Audio bleiben unverändert.

## Review-Log (2026-11-18): Mk-III-Hülle und -Schild im Entwickler-Schiffwechsler

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Nur die
explizite Test-Schiffauswahl verwendet zusätzlich zu Mk-III-Reaktor und
Bug-Railgun nun auch Mk-III-Hülle und Mk-III-Schild. Alle übrigen regulären
Komponenten bleiben Mk II. Die normale Karriere, NPC-Loadouts, Hardpoints
und Speicherstruktur sind unverändert; ein Regressionstest prüft alle 28
Schiffstypen einschließlich Energieversorgung und wiederholter Auswahl.

## Review-Log (2026-11-18): Langsame Treibstoff-Routensuche (F12-Profiling)

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Die
Treibstoffroutenplanung verwirft bereits anhand notwendiger Untergrenzen
unerreichbare Ziele, bevor teure Gefahrenrouten berechnet werden. Die
verbleibende Suche nutzt eine zulässige A*-Luftlinienheuristik bei weiterhin
identischen Tank-/Kreditregeln und derselben optimalen Weglänge.
Karriere-Persistenz, NPC-Wirtschaft, Karte und Save-Schema bleiben unverändert.

## Review-Log (2026-11-18): A*-Routenbegrenzung und Vorschau-Drosselung

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Der
Pfadfinder kürzt nicht verbesserbare Gefahrenroutenkandidaten über zulässige
Luftlinien-Untergrenzen ab. Die Sternkarten-Treibstoffvorschau aktualisiert
sich bei ausschließlich beweglichen Bedrohungen spätestens alle vier Sekunden
und prüft unmittelbar vor dem Abflug stets die aktuelle Gefahrensituation.
Reguläre Treibstoff-/Tankstoppkosten, NPC-Routing und Karriere-Persistenz
bleiben unverändert. Regressionstests decken Vorschau-Cache-Invalidierung,
Flugstart-Aktualität und direkte sowie gefährliche Routenkorridore ab.

## Review-Log (2026-11-18): Gefahrennebel-Atlas effizienter berechnen

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Die
weichen, organischen Gefahrenwolken werden mit identischen Sample-Farben
gezeichnet; außerhalb konservativer Einflussgrenzen werden unnötige
Berechnungen übersprungen. Ergänzende `?perf=1`-Messwerte erlauben die
separate Untersuchung von Sternkarten-Hintergrund, Nebel, Positionen und
NPC-Schiffen. Keine Änderung an Routen, NPCs, Weltsimulation oder Savegame.

## Review-Log (2026-11-18): Gefahrenatlas-Sampling und lokale Zeichnungsabschnitte

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Der
Gefahrennebel sampelt weiterhin dieselben organischen Zonen und Farben;
weit entfernte Regionen werden je Pixel ausgelassen, wenn sie mathematisch
keinen Einfluss haben können. Die neuen Performance-Zähler helfen, die
verbleibenden lokalen Draw-Ausreißer aus `?perf=1` zuzuordnen.
Spielsysteme, Savegames und Schiffs-Assetstandards bleiben unangetastet.

## Review-Log (2026-11-18): PvP verwendet native Kampagnenfelder

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs. Die
PvP-Kampfkarten werden ohne nachträgliche Neuverteilung, Größenanpassung,
zweite Schrottfeld-Ebene oder erfundene Trainings-Fragmente direkt aus dem
Mining- und Bergungsgenerator der Kampagne übernommen. Dichtevarianten
entstehen ausschließlich durch optionale Parameter der Generatoren.
Vollständige Objektdaten einschließlich IDs, Position, Physik, Kollisionsradius
und 3D-Wrackmodellen gelangen über einen gemeinsamen Adapter in die bereits
geteilte Kampfsimulation. Kampagnen-Standardeinstellungen, Schiffsausrüstung,
KI, Savegames und bestehende Kampf-Grafik bleiben unverändert.

## Review-Log (2026-11-18): Lokale Kampf-Welt läuft im 1vs1 weiter

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs.
Beim eingebetteten Duell in Mining- und Bergungskarten bleiben unbeteiligte
lokale NPCs aktiv. Die Kampf-Engine führt weiterhin nur die beiden
Duellschiffe und die physischen Kampfobjekte; deren Positionen werden in die
sichtbare lokale Welt übertragen, ohne die Flugphysik ein zweites Mal
anzuwenden. Die bestehende reine 1vs1-Kampflogik, ihre Waffen und
Trefferberechnung bleiben unangetastet. Save-Schema, Fraktionslogik und
Karten-Generatoren bleiben unverändert. Vor Merge sind CI sowie echte
Kampfwechsel- und Rückkehrtests in beiden Karten erforderlich.

## Review-Log (2026-11-18): Sichtbarer Piratengegner beim lokalen 1vs1

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs.
Die laufende Piratenfeldverwaltung entfernt den aktiven Kampfgegner nicht mehr,
wenn der strategische Kampf sein Sektor-NPC-Flag auf combatMovement setzt.
Damit bleibt sein vorhandenes Schiff im Mining-Renderer, während seine Pose
weiterhin ausschließlich aus der 1vs1-Simulation kommt. Unbeteiligte
Kampfschiffe und die normale Feldverwaltung bleiben unverändert; keine
Änderung an Waffen, KI, Save-Schema oder Karte.

## Review-Log (2026-11-18): Kampfabschluss absichern und Duell-HUD einbetten

**Keine Statusänderung** der 241 historischen Voidbound-Feature-IDs.
Die Kampfzusammenfassung ist jetzt modal für die gesamte Kampagnenuhr.
Neue automatische Spielerüberfälle werden während des Kampfs und unmittelbar
nach dem Abschluss nicht gestartet. Lokale Mining- und Bergungsgefechte
nutzen weiterhin die ursprünglichen Karten und dieselbe 1vs1-Kampfautorität
wie der eigenständige Duellmodus. Die lokal eingeblendeten Schild-, Hüllen-,
Antriebs-, Traktor- und Waffen-Telemetriedaten stammen aus exakt demselben
Duell-HUD-Renderer. Nicht benötigte lokale Bedienfelder verschwinden mit
Übergang; nach Kampfende werden sie wieder sichtbar. Keine Änderung an
Kampfformeln, Handel, Savegames oder Feature-IDs.

## Review-Log (2026-11-18): Piratenkontakte und sichtbare Fraktionsmarkierung

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Die Mining-Karte entfernt vorhandene Piratenschiffe nicht mehr kurzzeitig,
wenn diese in einen strategischen NPC-gegen-NPC-Kampf wechseln. Während
des Kampfes und einer Erholungsphase bleibt der lokale Kontakt erhalten;
eine doppelte Integration durch die Piraten-KI wird vermieden. Ein PIRAT
wird in der Mining-Map durch die sichtbare KORSAR-Kennzeichnung vom Miner
und der regulären Patrouille unterscheidbar. Die bestehenden Checkpoint-
Felder, der Kampfablauf, Wirtschaftslogik und Feature-IDs bleiben gleich.

## Review-Log (2026-11-18): Korsarenroute und Kampfanzeigen

**Keine Änderung** an historischen Feature-IDs. Die bisherigen 60-/80-/120-m-
Korsarenklassen nutzen absichtlich umgebaute Patrouillen-, Miner- und
Frachterhüllen. Das ist keine fehlerhafte Piratenmarkierung. Für den lokalen
Korsarenverkehr ersetzt ein über mehrere Simulationsschritte beibehaltener
Asteroiden-Flankenwegpunkt die frühere opportunistische Richtungswahl.
Im gemeinsamen 1vs1-Kampfkern hat die Kollisionsausweichroute Vorrang vor
taktischer Deckung, wenn ein unmittelbar naher Asteroid die Flugroute
blockiert. Die bestehende Schubregelung für Angriffspassagen bleibt erhalten. Mining und Bergung zeigen nun dieselben
Manövertexte und Burst-Schubmeter wie der eigenständige Duell-Renderer.
Dies ändert weder Save-Schema noch Handels- und Wirtschaftsmechaniken.

## Review-Log (2026-11-18): Combat-Rendering-Parität und lokale Laser

**Keine historischen Feature-IDs geändert.** Der 1vs1-Kampfkern ist
bereits gemeinsam, die Renderer waren es aber nicht: Die lokale Karte
zeichnete schiffsgebundene, durchgehende Lichtstrahlen statt der kurzen
waffenspezifischen Duelleffekte mit fixiertem Abschusspunkt. Jetzt nutzen
Standalone, Mining und Bergung dieselbe Waffen-Strahl-Darstellung. In
Mining/Bergung lesen beide Duellschiffe die vorhandenen RCS-, Angular-,
Lateral- und Burst-Schubwerte aus dem Kampf-Snapshot; normale Flug- und
Bergbau-Effekte bleiben außerhalb des Kampfs unverändert. Die sichtbaren
blauen NPC-Abbaulaser sind Arbeitsstrahlen und keine Traktorstrahlen;
beim Beginn des jeweiligen Duells verschwinden sie für den kämpfenden NPC.

## Review-Log (2026-11-18): PvP-Szenenrenderer und Kamera als Referenz

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Alle neuen lokalen Mining-, Bergungs- und PvP-Karten erhalten dieselben
PvP-Arenamaße (4200 × 2600) aus einer gemeinsamen Konstantendatei. Die
gewöhnlichen Karriereoperationen nutzen die native PvP-Kameraprojektion
über einen Adapter, die Kampagne verwendet während eines 1vs1 dagegen
direkt den `StrategicCombatRenderer` des eigenständigen PvP-Modus.
Deshalb kommen Schiffe, Asteroiden, Waffen, RCS und Trefferdarstellung
aus demselben aktiven Kampf-Snapshot und exakt demselben Zeichenpfad.
Unbeteiligte Karriere-NPCs werden während der Kampfdarstellung nicht
über den PvP-Canvas gelegt; sie bleiben in der Kampagnensimulation erhalten.

Mining-/Bergungstätigkeit, lokale Scanner, Aufträge und NPC-Wirtschaft
laufen außerhalb des Gefechts weiter über ihre bestehenden Systeme.
Der ursprüngliche Kampfkern und gespeicherte Bestandsfelder bleiben
unverändert; vorhandene Checkpoints dürfen die alten Kartengrößen
behalten. Bei der Bergung richtet sich die anfängliche PvP-Kamera
weiterhin auf das Spielerschiff, damit seine Scan-Kontakte sichtbar sind.

## Review-Log (2026-11-18): NPC-Wegfindung, Piratenhüllen und Asteroidendeckung

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Für Miner,
Bergungsschiffe und die Sicherheitsdrohne ersetzt eine gemeinsame
hindernisbewusste Feldroute die bisherige Geradeausbewegung mit nachträglichem
Wegschieben an Asteroiden. Alle drei Piratenklassen verwenden nun
Patrouillenschiffgrafiken mit zugehörigen Hardpoints, keine Miner- oder
Frachtergrafik. NPC-Bergbaustrahl und Traktor-Tether sind optisch unterscheidbar.
Der gemeinsame PvP-/Kampagnen-Kampfkern stoppt auch verfehlte Laserstrahlen
an physisch festen Asteroiden. Zusätzliche Kampagnen-NPCs und Mining-/Bergungs-
aktivitäten bleiben außerhalb des eigentlichen Gefechts bestehen.

## Review-Log (2026-11-18): NPC-Sichtbarkeit und Mining-Strahlen

**Keine Änderung der historischen Featurestatus.** Beim eingebetteten
PvP-Kampf zeichnet der native PvP-Renderer weiterhin ausschließlich die beiden
Kampfteilnehmer. Ein zusätzlicher, vom Kampfkern entkoppelter Szenenlayer
erhält zivile Miner und Bergungsschiffe sichtbar; der Layer lässt die bereits
vom PvP-Renderer gezeichneten Kämpfer aus. Miner bleiben im lokalen Feld
während Kampf/Erholung als dieselbe Schiffsinstanz erhalten. Der Scan
verwendet keinen irreführenden cyan gestrichelten Verbindungsstrahl mehr;
aktive NPC-Miner verwenden dieselben roten Schneidlaser- und grünen
Traktorstrahl-Zeichenfunktionen wie der Spieler.

## Review (2026-11-19): NPC-Effekt- und Combat-World-Parität

NPC-Miner rufen denselben MiningEffectsRenderer für Laser-Interferenz,
Einschlagfunken/-staub, Traktor und Brockenzeichnung wie Spielerschiffe auf.
Das Bergungs-NPC-Overlay ruft denselben SalvageWorkEffect auf, der auch für
das Spielerschiff zeichnet. Aktive NPC-gegen-NPC-Gefechte synchronisieren ihre
PvP-Positions-Snapshots in die persistente Feldszene, statt visuell an der
Startposition einzufrieren. Das PvP-Kollisionssystem berücksichtigt unbeteiligte
zivile Schiffe als physische Hindernisse. Korsarenklassen nutzen weiterhin ihre
Patrouillen-Sprites, jetzt mit der unveränderten 60-m-Quellrumpfgröße statt
künstlich vergrößerten 80-/120-m-Grafiken. Keine Änderung historischer
Feature-IDs/-Status.

## Parallele NPC-Gefechte und Korsaren-Routing (2026-11-19)

Korsaren verwenden vor Gefechtsbeginn denselben `field-ship-routing.ts`-
A*-Planer wie Miner, Bergung und Sicherheitsdrohne. Die frühere separate
Piraten-Flankenheuristik ist entfernt. Andere zivile Schiffe sind Hindernisse
für die Reiseplanung statt Ziele harter Positionssprünge. NPC-Kämpfe bleiben
bei laufendem Spieler-Mining im gemeinsamen PvP-Kampfkern; Waffenstrahlen,
Projektile und Treffer verwenden dieselben PvP-FX-Primitiven auch in der
Mining-Szene. Tatsächliche NPC-Abbauzyklen erzeugen maximal einen sichtbaren
Sammelbrocken, der vom bestehenden Spieler-Traktorrenderer aufgenommen wird;
die wirtschaftliche Erzbuchung findet weiterhin im NPC-Mining-Service statt.
Der neue FleetCombat-Test-Tab ändert keine historischen Feature-IDs und keine
Kampagnenlogik; feste PvP-Testpresets entfallen, freie Duelle bleiben erhalten.

## Review-Log (2026-11-19): Sicherheitsdrohnen-Routing in Asteroidenfeldern

**Keine Statusänderung** an den historischen Voidbound-Feature-IDs.
Die bestehende Sicherheitsdrohne plant Patrouillenrouten zusätzlich um
andere Schiffe und überprüft blockierte Wegpunkte erneut. Während eines
eingebetteten Kampfes wird ihre physische Position als ziviler Collider
bereitgestellt, sofern sie nicht selbst der Kampfteilnehmer ist.
Der Konzessionssensor und die Registrierung illegalen Abbaus bleiben
unverändert. Dies erweitert keine Mining- oder Bergungsarbeiten der Drohne.

Wichtig: Die separate, dauerhafte Drohnenintegration in Bergungs- und
Wrackgebieten und deren Darstellung während des Kampfes ist noch offen;
dieser PR deckt nur das bestehende Asteroidenfeld-Objekt ab.

## Review-Log (2026-11-19): Sicherheitsdrohne in Bergungs- und Wrackkarten

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Die Konzessions-Sicherheitsdrohne ist nun auch in Bergungs- und Wrackkarten
als eigene Patrouilleninstanz mit persistentem Kurszustand eingebunden.
Sie verwendet die gemeinsame NPC-Wegfindung, berücksichtigt solide Wracks,
Sektionen und zivile Schiffe und bleibt im lokalen PvP-Overlay sichtbar.
Auch die bestehende Asteroidenfeld-Drohne wird im PvP-Overlay gezeichnet.
Die Bergungsdrohne wird als physischer unbeteiligter Collider an die
Kampfsimulation übergeben. Die bestehenden Regeln zur Registrierung und
Sperrung fremder Wrackansprüche bleiben unverändert. Keine Bergbau- oder
Bergungsarbeiten werden von der Drohne ausgeführt.

## Review-Log (2026-11-19): GC-87-R8-Drohnensprite

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Die
Sicherheitsdrohne in lokalen Bergbau- und Wrackkarten verwendet jetzt
das mitgelieferte transparente GC-87-R8-Bild anstelle der bisherigen
gezeichneten Sechseck-Silhouette. Das Sprite wird auf 26 Bildschirmpixel
Durchmesser gezeichnet und dreht sich unabhängig vom Kurs kontinuierlich
mit einer Umdrehung alle drei Sekunden. Die gemeinsame Zeichenfunktion
wird sowohl in normalen Szenen als auch im PvP-Szenenlayer verwendet.
Kollisionsgröße, Navigation und Konzessionsregeln bleiben unverändert.

## Review-Log (2026-11-19): Drohnen-Performance und aktive Sicherheit

**Keine Änderung** an den historischen Voidbound-Feature-IDs. Drohnen
berechnen Kollisionsrouten jetzt mit einem begrenzten Patrouillenplaner und
wiederholen blockierte Anflüge nicht pro Bild. Bereits besuchte Wrackfelder
setzen Patrouillen ohne geladene Karte fort. Unberechtigte Bergungsversuche
bei fremden Wrackkonzessionen werden bei Sensorerfassung über das vorhandene
Rechtsregister gemeldet; die Bergung selbst bleibt gesperrt. Drohnen suchen
sichtbare Piraten selbstständig, nähern sich ihnen und starten beim Erreichen
der Kampfdistanz eine bestehende NPC-Kampfbegegnung. Die Wrackfeldszene nutzt
nun auch reale lokale Piratenkontakte und rendert diese wie andere NPCs.

Die native Zweikampf-Engine erlaubt aktuell nicht die gleichzeitige Aufnahme
eines bereits kämpfenden Piraten als dritten direkten Kampfteilnehmer. Die
Drohne verfolgt solche Kontakte, kann das separate Duell aber nicht
übernehmen; ein erzwungener Mehrparteienkampf würde die Kampfautorität
verletzen und benötigt eine eigene Erweiterung der Kampf-Engine.

## Review-Log (2026-11-19): Sicherheitsdrohne, Kampfsynchronität und Zoom

**Keine Änderung** an den historischen Voidbound-Feature-IDs. Für aktive
NPC- und Spielerduelle übernimmt die Sicherheitsdrohne die echte
Kampfposition aus der bestehenden PvP-Kampfautorität. Ihr separater
Patrouillenantrieb pausiert, solange die Drohne Kampfteilnehmer ist.
Doppelt gezeichnete Drohnenkörper und Collider werden im eingebetteten
Kampf unterdrückt; der native Kampf-Renderer verwendet das GC-87-R8-Bild.
Spritegröße und Rotation werden mit dem gemeinsamen Kampfkamerazoom
berechnet. Keine Änderung an Trefferlogik, Kampfberechnung oder
Konzessionsregeln.

## Review-Log (2026-11-19): Drohnenrüstung, Trümmerkollision, Treffer-VFX

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Sicherheitsdrohnen erhalten an allen aktiven Waffen-Hardpoints Mk III,
Schild Mk III und Hülle Mk III. Kleine lose Trümmer stoßen physisch mit
dem Drohnenschild zusammen und werden abgelenkt; das bisherige Routing
um größere Asteroiden bleibt unverändert. Ein sichtbarer bläulicher
Schildring mit einem kurzen Kontaktimpuls wird auf der lokalen Karte
und in nativen Kämpfen angezeigt. Die Eigenrotation beträgt acht Sekunden.
NPC-Treffer-VFX werden pro Trefferkennung nur einmal erfasst und nach
ihrer Anzeigezeit entfernt, statt auf jeder Render-Iteration neu zu starten.

## Review-Log (2026-11-19): Sicherheitsdrohne kleiner und Schildtreffer sichtbar

**Keine Statusänderung** historischer Voidbound-Feature-IDs. Die Drohne wird
jetzt mit 18 statt 26 Pixeln bei Normalzoom dargestellt; in der nativen
Kampfansicht verwendet sie unabhängig vom zugrunde liegenden Schiffstyp
das quadratische Seitenverhältnis des GC-87-R8-Sprites. Die Eigenrotation
beträgt 16 Sekunden je Umdrehung. Aktive Schildtreffer werden als kurzlebige,
ausrichtungsunabhängige Energie-Arcs unmittelbar auf dem Drohnenschild
gezeichnet, sowohl während NPC-Kämpfen als auch in direktem PvP. Abgeschlossene
Kämpfe zeichnen keine im eingefrorenen Kampfsnapshot verbliebenen Laser,
Projektile, Traktorwürfe oder Greifhakenstrahlen mehr. An realer Kampfphysik,
Ausrüstung, Schadensberechnung und Patrouillenlogik ändert sich nichts.

## Review-Log (2026-11-19): Mining-Treffer, Staub und Zerstörungs-VFX (PR #372)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Der Mining-Laser trifft bei unregelmäßigen Asteroiden optisch weiter innen; die
vorhandene Extraktionssimulation bleibt unverändert. Bei großem Zoom werden
Einschlagfunken und transparente Staubpartikel größer dargestellt. Im nativen
PvP und in lokalen NPC-Gefechten kommen die bestehenden, von der Hüllenintegrität
abhängigen Rauch-/Feuerpartikel auch bei Drohnen zum Einsatz. Mehrstufige
Zerstörungs-VFX erzeugen einen kurzen Blitz, sekundäre Lichtausbrüche und
Trümmerfragmente. Es handelt sich ausschließlich um visuelle Ergänzungen;
weder Waffen- und Trefferberechnung noch NPC-Wirtschaft, Navigation oder
Kampagnen-Speicherformat ändern sich.

## Review-Log (2026-11-20): Verwertbare Kampfwracks (PR #373)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Drei dunkel-metallische 3D-Wrackgeometrien (Miner, Frachter, Patrouille mit
abgerissenen Flügeln) ergänzen die gemeinsame Kampf- und Bergungsdarstellung.
Bei zerstörten Schiffen in eingebetteten Bergungsfeld-Kämpfen erzeugt der
Kampfabschluss ein physisches und durch Spieler wie NPCs verwertbares
`SalvageWreck`-Objekt mit zufällig zugewiesener Form. Die Zufallsauswahl
hängt nicht vom Schiffstyp ab. Die Visualisierung ersetzt den zerstörten
Schiffssprite während der Explosion.

**Bewusste Restlücke:** NPC-gegen-NPC-Kämpfe außerhalb aktiver Bergungsfelder,
Minenfeld-Kämpfe und feldübergreifende Career-Persistenz generierter
Schiffswracks gehören noch nicht zu diesem PR. Keine Änderung an
Trefferberechnung, Wirtschaftssimulation oder Kampfschadenslogik.

## Review-Log (2026-11-20): Vollständigerer Kampfwrack-Lebenszyklus und kompakte Ergebnisanzeige

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Zerstörte Schiffe erzeugen jetzt unabhängig von der ursprünglichen Schiffsklasse
eine von drei physischen, verwertbaren Wrackvarianten. Der Wrackbestand wird
je Sektorort gehalten und über Career-Checkpoints geladen, auch nach
NPC-gegen-NPC-Gefechten und Kämpfen in Minenfeldern. Die gemeinsame Bergungsansicht
kann diese Wracks bearbeiten; im Minenfeld sind sie zusätzlich sichtbar.
Die bisherigen kompletten Sieg-/Niederlage-Overlays wurden durch eine
kleine Statusmeldung rechts unten ersetzt. Explosionsdarstellungen bleiben
mindestens etwa 2,2 Sekunden sichtbar, bevor eine notwendige Rückkehr
zur Sternkarte ausgeführt wird. Kampfphysik und Schadenswerte bleiben gleich.

## Review-Log (2026-11-20): PvP-Testnavigation während des Duells

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Die separate 1vs1-/FleetCombat-Auswahlleiste wird beim Start des nativen 1vs1-Duells
ausgeblendet und erst nach dem Zurückkehren in die Duellkonfiguration wieder
angezeigt. Die PvP-Szene nutzt den vollständig verbleibenden Viewport statt
eine feste Tab-Höhe von 63 px abzuziehen. Die Berechnung berücksichtigt die
globale Systemkonsole und verhindert zusätzliche Scrollbereiche auf dem
Lobby-Container. Kampfphysik, KI, Kampfkamera, Waffen und FleetCombat-Testlogik
bleiben unverändert.

## Review-Log (2026-11-20): Kampfwracks anklickbar und rotierend

**Keine Statusänderung** historischer Feature-IDs.
Kampfwracks besitzen nun auswählbare Hit-Areas in der Minenfeldkarte.
Ein Klick markiert das Wrack und zeigt seine verwertbaren Rohstoffe,
anstatt eine Punktnavigation auszulösen. Die aktive Karte zeichnet den
Auswahlring; Mining-Aktionen bleiben für Wracks gesperrt.
Dieselben Wracks nutzen außerhalb des Bergungsfelds nun die bereits
bestehende Impuls-, Drift- und 3D-Rotationsphysik. Doppelte Integration
während eines aktiven Kampfes oder Bergungseinsatzes ist ausgeschlossen.
Schadensberechnung, 1vs1-Kampflogik und Bergungsausbeute bleiben unverändert.

## Review-Log (2026-11-20): Piraten-Schiffskollisionen außerhalb des Kampfes

**Keine Änderung der historischen Feature-IDs.** Die bisherige lokale Piratenbewegung
verwendet weiterhin den vorhandenen Hindernis-Routenplaner; anschließend
werden nun physische Schildkontakte zu anderen frei fliegenden Piraten,
NPC-Minern, Sicherheitsdrohnen und dem anwesenden Spielerschiff aufgelöst.
Dazu wird die vorhandene orientierte Schiffsschild-Geometrie benutzt und
die kollidierten Schiffe werden getrennt. Piraten planen nach Kontakt eine
neue Route, statt durch andere Hüllen zu gleiten. Kämpfende Schiffe bleiben
vollständig unter der bestehenden PvP-/FleetCombat-Kollisionsautorität;
deren Schadens- und Rammregeln werden nicht verändert.

## Review-Log (2026-11-20): Sicherheitsdrohne – Schildkontakte und Spritemaßstab

**Keine Statusänderung** der historischen Feature-IDs. Die frei patrouillierende
Sicherheitsdrohne nutzt nach der Routenbewegung nun eine physische, kreisförmige
Schildkontaktprüfung gegen Schiffshüllen und große, routenblockierende Asteroiden.
Bei Überschneidungen wird die Drohne auf Abstand versetzt, das optische
Schildkontaktsignal aktiviert und die Route zurückgesetzt. Kleine Trümmer
verwenden weiterhin die vorhandene separate Impulsphysik. Im laufenden
Duell bleibt die native Kampfphysik zuständig. Das Drohnensprite ist von
18 auf 12 Basispixel verkleinert; Schildradius, Sensorweite und Gameplaywerte
bleiben unverändert.

## Review-Log (2026-11-21): Zwei parallele native 1vs1-Duelle im PvP-Test (PR #381)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Der
FleetCombat-Testreiter bietet im ersten Schritt 2 gegen 2 an: Es laufen zwei
bestehende `StrategicCombatService`-Duelle gleichzeitig auf derselben
bereits vorhandenen PvP-Karte mit gemeinsamem Asteroiden-Tick. Die Flugwege,
Waffenwinkel, Taktiken und Trefferregeln jedes Duells stammen aus der
originalen 1vs1-Engine. Schiffe des jeweils anderen Duells werden als
Bystander-Hüllenkontakte und Hindernisse der bisherigen Routen- und
Schusslinienprüfung behandelt. Der originale Kampf-Renderer zeichnet die
beiden Duell-Snapshots auf einem Canvas.

Dies ist **nur eine begrenzte PvP-Testkopplung**; die Kampagne, Savegames,
NPC-Ökonomie und die reguläre 1vs1-Steuerung behalten ihre bisherigen
Funktionen. Der Fall 2 gegen 1 (gemeinsamer Verteidiger) und dynamische
Zusammenschlüsse bleiben gesperrt, bis das 2-gegen-2-Verhalten praktisch
verifiziert ist. Schüsse auf Drittparteien und echte Cross-Pair-Kollateralschäden
sind nicht als abgeschlossen zu betrachten.

## Review-Log (2026-11-21): FleetCombat-Testflotten von 1 bis 5 Schiffen

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Im FleetCombat-PvP-Test können beide Fraktionen unabhängig zwischen einem
und fünf Schiffen wählen. Für jede Kombination entstehen die passenden
Original-1vs1-Duelle und zusätzliche native Angreifer auf der gemeinsamen
vorhandenen Karte. Unterstützer führen die vorhandene Kampf-KI, Flugphysik,
Waffensteuerung und Effekte aus, ohne ihren bereits existierenden Gegner
noch einmal als eigenständigen Verteidiger zu bewegen. Die Kampfansicht
zeichnet gemeinsam genutzte Zielschiffe nur einmal.

Die vollständige dynamische Zielneuzuordnung nach Gefechtsende sowie
Cross-Pair-Kollateraltreffer bleiben gesonderte Ausbaustufen und werden
nicht als abgeschlossen bezeichnet. Karriere, Speicherschema und reguläres
1vs1-PvP bleiben unverändert.

## Review-Log (2026-11-21): Native FleetCombat-Wracks und Fluchtabschluss

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Alle gleichzeitig laufenden 1vs1-Kämpfe benutzen im FleetCombat-Testlabor
nun denselben sichtbaren Fluchtpunkt. Erfolgreich geflohene Schiffe werden
einmalig aus der gemeinsamen Schiffsanzeige und Kollisionssicht entfernt.
Zerstörte Schiffe werden durch jeweils ein physisches, driftendes 3D-Wrack
ersetzt, das die vorhandene Asteroiden-/Schrott-Physik und Kollisionsprüfung
verwendet. Die vorhandenen Rauch-/Feuerpartikel werden am Wrack und nicht an
der verschwundenen Schiffshülle erzeugt, unabhängig von der gewählten Karte.

Die Änderung betrifft nur den flüchtigen PvP-Test; Karriere-Speicherstände,
NPC-Wirtschaft, originale 1vs1-Flugphysik und Waffenberechnungen bleiben
unverändert. Dynamische Zielwechsel zwischen bereits beendeten Teilduellen
und vollständige Schuss-Kollateraltreffer bleiben weiterhin separate Aufgaben.

## Review-Log (2026-11-21): Schutz des originalen 1vs1-PvP-Modus

**Keine Statusänderung** historischer Feature-IDs. Die Mehrschiff-Darstellung
ist jetzt vollständig im separaten FleetCombat-Panel und -Renderer
untergebracht. Der normale 1vs1-Renderer, das zugehörige Bedienpanel,
die allgemeinen Schadenspartikel und die ursprüngliche
Wrack-Übergangsdarstellung wurden bytegenau auf `main` zurückgesetzt.
FleetCombat verwendet weiterhin die vorhandenen Schiffs-, Laser-,
Asteroiden- und Kamerabausteine, ohne deren Standardpfade zu ersetzen.
Ein neuer Isolationstest schützt die vier Quelldateien sowie die
Unterscheidung der beiden UI-Einstiegspunkte und prüft den unveränderten
Defaultpfad der 1vs1-Simulation. Nur explizit aktivierte Fleet-Parameter
verwenden den gemeinsamen Welt-Tick. Kein Save-/Karriere-Schema-Wechsel.

## Review-Log (2026-11-21): Native 1v2-Fortsetzung mit gemeinsamem Schiff

**Keine Statusänderung** historischer Feature-IDs. Der erste 1v2-Schritt
besteht aus einem unveränderten 1vs1-Paar und einem zusätzlichen Angreifer,
der gegen dieselbe physische Schiffsinstanz kämpft. Stirbt oder entkommt
der erste Gegner, setzt das überlebende Einzelschiff seinen Kampf gegen den
nächsten noch aktiven Angreifer fort: Position, Hülle, Schild, Bewegung und
Energiezustand bleiben erhalten; die neue Zielreferenz bekommt keine
zusätzliche KI-/Cooldown-Autorität. Dies funktioniert ebenso für 2v1 mit
einem einzelnen Verteidiger. 2v2 bleibt exakt zwei unabhängig gesteuerte
1vs1-Paare auf einer gemeinsamen Karte.

Regressionstests prüfen Instanzidentität, Cooldown-Einmaligkeit, die
Folgezielübernahme, 2v2-Paarung und echten zusätzlichen Pulslaser-Schaden.
Die separate FleetCombat-Darstellung unterdrückt doppelte Schiffssprites
und Schadenspartikel. Reguläre 1vs1-GUI, Karriere-Speicherung und
NPC-Wirtschaft bleiben unverändert. Diese PvP-Testausbaustufe garantiert
noch keinen globalen automatischen Zielwechsel für beliebige N-vs-M-Gefechte.

## Review-Log (2026-11-22): Nachrücken und Herauslösen in FleetCombat

**Keine Statusänderung** der historischen Voidbound-/Sojourn-Feature-IDs.
Die nativen PvP-Duelle bleiben zunächst unabhängig; beendet ein Schiff
seinen Gegner durch Abschuss oder Flucht, kann der Überlebende in einen
nahen laufenden Kampf nachrücken. Bei einem bestehenden 1v2 wird
vorrangig ein zusätzlicher Angreifer abgefangen, der nicht das bisherige
Fokusziel des befreundeten Schiffs ist. Dessen echter Combatant wird
ohne zweite AI-Instanz auf das freie Schiff umgelenkt; beide
Kontrollservices verwenden weiterhin die bestehenden 1vs1-Funktionen.

Die Änderung gilt für Teamgrößen 1 bis 5 pro Seite.
Neue Tests behandeln 2v2-Nachrücken, Flucht, 2v3-Herauslösen,
Flucht des abgefangenen Angreifers, 3v3-Nähe und 5v5-Fortsetzung.
Globale Kollateraltreffer/Traktorwirkung über mehrere Teilduelle
sind weiterhin nicht Teil dieser Ausbaustufe.

## Review-Log (2026-11-22): Kennzeichnung der Hauptduelle und Zusatzangreifer

**Keine Statusänderung** der historischen Voidbound-/Sojourn-Feature-IDs.
Die FleetCombat-Testkarte markiert pro initialem Original-1vs1-Paar beide
Schiffe mit derselben `D1`- bis `D5`-Kennung. Überzählige sowie nach
Abschuss oder Flucht neu zugewiesene einseitige Angreifer tragen ein
goldenes `+1` bis `+5`. Die Markierungen folgen dem tatsächlich aktiven
Kampfservice und Ziel, nicht einer starren Startpaarung.

Dünne Verbindungslinien zeigen die Hauptpaare, gestrichelte Linien
die aktuellen zusätzlichen Ziele; letztere lassen sich gemeinsam mit
den Hauptverbindungen ausblenden. Unveränderte Karriere-, Save- und
1vs1-Standardpfade; keine neue Flotten-Kampf-Engine.

## Review-Log (2026-11-22): Hauptgegnerwechsel und FleetCombat-Anzeigemenü

**Keine Statusänderung** historischer Voidbound-/Sojourn-Feature-IDs.
Ein 1vs1 plus zwei Zusatzangreifer kann nach Ausfall des Hauptgegners
als 1vs1 plus ein Zusatzangreifer fortgesetzt werden. Die bis dahin
zusätzlich angreifende Original-KI wird durch gegenseitige Zielreferenzen
zum neuen Hauptgegner; bei einem weiteren Ausfall wird der letzte
Angreifer entsprechend zum Hauptgegner. Ein 5vs5 mit noch intakten
Hauptduellen behält seine Hauptpaare und zeichnet frei gewordene
Schiffe weiterhin als Zusatzangreifer.

In einem kompakten aufklappbaren FleetCombat-Menü lassen sich
Zielverbindungen, Duellmarkierungen, Schiffsaktionen, Namen,
Boostanzeigen, Duellübersicht, HUD und Kampfmeldungen getrennt
oder gemeinsam ein-/ausblenden. Die Auswahl bleibt lokal im Browser
erhalten. Keine neue Kampf-Engine, kein Eingriff in 1vs1-PvP
oder Karriere-Speicherung.

## Review-Log (2026-11-22): Gemeinsamer dynamischer FleetCombat-Kern

**Keine abgeschlossene Statusänderung** historischer Feature-IDs:
Der bisher nur als PvP-Test verfügbare native Fleet-Koordinator ist als
gemeinsamer Einstieg für PvP- und Kampagnengefechte angebunden. Im Sektor
können Piraten, Patrouillen und Sicherheitsdrohnen auf Basis beobachteter
Feindkontakte in dieselbe laufende Kampfkarte eintreten. Spieler- und
NPC-Teilnehmer verwenden dieselben Original-1vs1-Strategie-,
Waffen- und Physikdienste; jedes Schiff besitzt einen einzigen
Bewegungs-/KI-Treiber. Unterschiedliche Piratengruppen sind Feinde,
während Drohnen den Angegriffenen unterstützen können.

Noch nicht vollständig abgeschlossen: persistente Wiederherstellung
laufender Mehrparteiengefechte, vollständige Kollateraltreffer zwischen
Teilduellen sowie alle kampagnenweiten Folgen von Mehrparteienresultaten.
Diese Grenzen werden vor einem Merge als bestehende Paritätslücken behandelt.

## Review-Log (2026-11-22): FleetCombat-Testlabor als Kampagnen-Simulator

**Keine Statusänderung** historischer Feature-IDs. Die bisherige
A/B-Fraktionsauswahl im FleetCombat-Testlabor wurde zugunsten von
Spieler (fest 1 Schiff), zivilen NPCs, gelben Piraten (Broken Spear),
roten Piraten (Black Tide) und Sicherheitsdrohnen entfernt.
Für jede NPC-Gruppe können Startzahl, Nachrückzahl und verzögerter
Eintritt in Sekunden eingestellt werden. Die Schiffe erhalten die
gleichen Kennzeichnungen wie in der Kampagne und die gemeinsame
ereignisbasierte Feindschaftslogik.

Die spätere Verstärkung wird mit `ParallelNativeDuels.addShip()`
demselben laufenden nativen Combat-Service hinzugefügt. Der Simulator
unterstützt als optionalen Konfliktstarter Spieler-gegen-NPC bzw.
NPC-gegen-Spieler, um die verteidigende Drohnenreaktion zu prüfen.
Ohne anfänglichen Feindkontakt verbleibt der Simulator zunächst im
Wartebildschirm und startet die physische Kampfkarte beim ersten
feindlichen Kontakt. Die neutrale Vorbereitungsansicht ist damit
noch keine vollständig laufende taktische Karte.

## Review-Log (2026-11-22): FleetCombat-Duelllinien und Sicherheitsdrohnen

**Keine Statusänderung** an bestehenden Feature-IDs. Die Darstellung
neu gebildeter, gegenseitiger 1vs1-Zielbeziehungen wurde korrigiert: Ein
Überlebender eines abgeschlossenen Duells und ein zusätzlich beigetretenes
Schiff erhalten wieder eine durchgezogene Duelllinie und D-Kennzeichnung.
Weitere einzelne Angreifer behalten ihre gestrichelten Unterstützungslinien.
Die physische Simulations- und KI-Zuständigkeit bleibt pro Schiff eindeutig.

Sicherheitsdrohnen verwenden im PvP-Kampagnentestlabor jetzt die vorhandene
GC-87-Darstellung statt eines zufälligen Patrouillen-Schiffssprites. Die
Mk-III-Waffenbelegung wurde mit dem bisherigen Kampagnenausrüstungsdienst
in eine gemeinsame zustandslose Auswahlfunktion überführt. Mk-III-Hülle,
-Schild und Reaktor sowie die bekannten Fraktionsregeln bleiben erhalten.
Die Behebung ergänzt keine neuen Kampagnen-Speicherfelder und ändert die
bekannte Einschränkung beim Restore laufender Mehrparteiengefechte nicht.

## Review-Log (2026-11-22): Vereinheitlichung von 1vs1, FleetCombat und Kampagne (PR #387)

**Keine abgeschlossene Statusänderung** an historischen Feature-IDs. Alle drei
Kampf-Ansichten verwenden den bestehenden `FleetNativeCombatRenderer`, der
seinerseits dieselben Schiffs-/Waffen-/Physikressourcen wie die native
`StrategicCombatService`-Engine zeichnet. Die ursprüngliche 1vs1-KI,
Treffer- und Flugphysik bleiben unverändert; die Kampagne und das
Fleet-Testlabor verwenden die gemeinsame Mehrschiff-Koordination.

Die Fleet-Testlabor-Welt wird nun vom vorhandenen
`createNpcLocalMiningService`, `AsteroidSecurityDrone`,
`npcDefenseReaction`/`npcMayInitiateAttack` und `moveFieldShip`
angetrieben. Neutrale Schiffe dürfen arbeiten, patrouillieren oder
fliehen, statt beim bloßen Erscheinen in einen Kampf eingebucht zu
werden. Der gemeinsame Fleet-Renderer zeichnet sie weiterhin auf
derselben Kampfkarte. Die Kampagne überträgt Schiffspositionen,
Flugrichtung und Geschwindigkeit beim Kampfstart und beim Nachrücken;
die Kampfposition des autoritativen NPC-Akteurs wird anschließend
zum bestehenden `combatMovement` zurückgeschrieben.

**Noch nicht gleichgesetzt:** Die vollständige Karriere-Ökonomie
(Handelsmärkte, Aufträge, Konzessionsrecht) wird bewusst nicht als
zweite Kopie im PvP-Testlabor gestartet. Der Test stellt diese
Nebenwirkungen nicht als echte Karriereereignisse dar. Ein im
Kampagnenmodus begonnener Mehrparteienkampf kann weiterhin nicht
vollständig gespeichert und wiederhergestellt werden. Außerdem
kann die PvP-Warteansicht ohne feindlichen Erstkontakt noch nicht
denselben aktiven Kampf-Canvas wie eine laufende Begegnung anzeigen.
Diese Grenzen bleiben offene Paritätspunkte, keine implizit erledigten Features.

## Review-Log (2026-11-23) – Feldgefechte und Nahscan (PR #388)

Keine Statusänderung. Kampagne und FleetCombat nutzen dieselbe Abstandskorrektur
für NPC-Miner während des Nahscans und Abbaus. Beendete Teilgefechte geben ihre
Geschosse und Strahlen für die Darstellung frei. Das Testfeld übernimmt die
verfügbare Höhe der Kampagnenkarte und kehrt nach dem Gefecht ins FleetCombat-Menü
zurück. Der Chromium-Test prüft die Größe und Lage des Testfelds unter der Systemleiste.

## Review-Log (2026-11-23) – Drohnenposition und Beitritt zu NPC-Gefechten

Kampagne und PvP-Feldtest übernehmen beim manuellen Angriff auf einen kämpfenden NPC das laufende Feldgefecht. Der angeklickte Gegner behält Position, Schaden und KI. Feldkarten spiegeln nur Gefechte mit passendem Feld-Seed.

## Review-Log (2026-11-23) – Feld-NPC-Kollision und Darstellung (PR #390)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Kleine,
bewegliche Trümmer werden bei NPC-Minern durch die bestehende gemeinsame
Kontaktphysik aus dem Weg gedrückt; große, routenblockierende Asteroiden
bleiben feste Hindernisse. Ein kämpfender NPC bleibt während der Übergabe
an die native Kampfphysik unter seiner Identität und Weltposition sichtbar.
Optionale Performance-Proben erfassen Phasen der laufenden Simulation,
ohne Spiel- oder Save-Semantik zu verändern. Keine neue Kampf-Engine,
keine Änderung der vorhandenen 1vs1-Mechanik. Die unregelmäßige
Drohnen-Schussdarstellung und Langzeitruckler sind separat zu verifizieren.

## Review-Log (2026-11-24) – Gemeinsamer Kampftick

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
PvP-1vs1, FleetCombat und Kampagne führen dieselben Kampfschritte aus.
Die Flottenkoordination bestimmt pro Schiff, wer KI, Bewegung und
Cooldowns integriert. Geteilte Ziele können eigene Treffer erhalten.
Derselbe Rumpfkontakt wird innerhalb seines Cooldowns nur einmal gebucht.
Nach dem Enterrückzug übernimmt wieder die jeweilige Feldansicht oder der
gemeinsame Kampf-Renderer. Ein aus Karriere-Checkpoint geladener Zweikampf
nutzt den Flottenkoordinator. Die Mehrparteien-Persistenz bleibt offen.
Neun unveränderte 1vs1-Replays prüfen die vollständigen Kampfsnapshots
gegen den Referenzstand von `main`.

## Review-Log (2026-11-24) – Flottenkontakte und Effekte

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Der native Rumpflöser und die Greifhakenphysik wirken auch für
Verstärkungen beidseitig. Der Flottenkoordinator verbucht jeden
Kontakt pro Paar und Phase einmal. Traktorobjekte verlassen alle
Hindernislisten gleichzeitig. Treffer und Autokanonen-Salven später
beigetretener Schiffe verwenden die gemeinsame Effektzeit. Tritt der
Spieler einem laufenden NPC-Gefecht bei, bleibt sein Kampf die
Hauptansicht und der NPC-Zweikampf wird als Teilgefecht gezeichnet.

## Review-Log (2026-11-24) – Feldkontakt, Deckung und Beitritt

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Leichte Trümmer erhalten beim Anflug einen Impuls. Piraten- und
NPC-Verkehr verwenden in Asteroiden- und Wrackfeldern denselben
Schiffskontakt. Projektile vergleichen Deckung, Schild und Hülle
entlang derselben Strecke. Kampfwracks verwenden ihre eigene
Kontaktgröße. Gleichzeitige Gefechte eines Felds teilen die Driftkörper,
auch wenn der Spieler nicht kämpft. Verstärkungen behalten reale
Anflugposen und wählen im Feld ein tatsächlich erreichtes Ziel.

## Review-Log (2026-11-24) – Fünf Kampfwrackmodelle (PR #393)

**Keine Statusänderung** der bestehenden Feature-IDs. Die Darstellung von
Schiffen nach ihrer Zerstörung verwendet fünf dunkelgraue, stark beschädigte
Wrackgeometrien. Kampagne, 1vs1 und FleetCombat verwenden denselben
Kampfwrack-Renderer. Unbeschädigte Schiffe, normale Bergungsobjekte,
Kampfphysik, Beute und die Explosionseffekte bleiben unverändert.
Ältere Kampfwrack-Varianten bleiben beim Laden gültig und erhalten
passende neue Silhouetten; es entstehen keine neuen Save-Felder.

## Review-Log (2026-11-24) – Projektilzoom und Feldperformance (PR #394)

Die bestehenden Feature-IDs behalten ihren Status. Der gemeinsame
Projektilrenderer verwendet den Weltmaßstab der Kamera für 1vs1,
FleetCombat und Kampagne. FleetCombat-Testläufe simulieren nur das
Szenariofeld. Die Kampagne behält ihre Hintergrundfelder. Beide Modi
verwenden dieselben beschleunigten Geometrieprüfungen der Wegsuche.

## Review-Log (2026-11-24) – Wrackrotation und Detaildarstellung

**Keine Statusänderung** der historischen Feature-IDs. Die fünf zerstörten
Schiffsrümpfe rotieren sichtbar in 1vs1, FleetCombat, Kampagne und lokalen
Bergungsfeldern; abgebrochene Teile taumeln unabhängig. Die detaillierte
Nahdarstellung umgeht den distanten Sprite-LOD. Die Bewegungen sind rein
visuell und greifen weder in den gemeinsamen Kampftick noch in die
physikalischen Kollisionen, Bergung oder Save-Struktur ein.

## Review-Log (2026-11-24) – Überlebende nach einer Flottenniederlage

Die bestehenden Feature-IDs behalten ihren Status. Der gemeinsame Renderer
übernimmt für überlebende Schiffe im angezeigten Spielergebnis die aktuellen
Kampfposen aus dem weiterlaufenden Gefecht. Das Spielergebnis und die native
Kampfsimulation bleiben erhalten. Beendete Duelle starten keine alten
Autokanonen-Effekte erneut.

Eskortdrohnen verfolgen sichtbare Piraten auch während eines laufenden
Feldgefechts. Kampagne und FleetCombat nutzen dazu dieselbe Feldpatrouille
und denselben Beitritt zum bestehenden Gefecht.

## Review-Log (2026-11-24) – NPC-Enterkampf und Drohnenverteidigung

FleetCombat und Kampagne nutzen dieselbe automatische Auflösung nach zehn
Simulationssekunden. Gekoppelte Schiffe bleiben angreifbar und gehen bei
Zerstörung eines der beiden gemeinsam verloren. KI-Sicherheitsdrohnen
verwenden eine auf ihre Waffenreichweite ausgerichtete Kampftaktik.

Bei Sicherheitsdrohnen dreht sich die Grafik unabhängig vom Flugkurs und von
der Ramm-Anzeige. Alle eingebauten Waffen feuern rundum. Der kreisförmige
Schild und der gleichmäßig verteilte Panzerschutz hängen nicht von der
Ausrichtung ab.

## Review-Log (2026-11-24) – FleetCombat-Wracks und Darstellungsmaßstab

**Keine Statusänderung** der bestehenden Feature-IDs. Der gemeinsame
FleetCombat-Renderer zeichnet frisch zerstörte native Flottenwracks auch
über eigenen Feldhintergründen, statt den normalen Wrack-Zeichenpfad
zu überspringen. Bestehende Feldwracks werden nicht doppelt gezeichnet.
Die fünf Kampfwrackgeometrien und ihre unabhängig taumelnden Fragmente
erscheinen in Kampagne, 1vs1 und FleetCombat nur noch mit zwei Dritteln
der bisherigen sichtbaren Abmessungen. Kampfphysik, Kollision,
Bergung, Save-Struktur und ursprüngliche 1vs1-Logik bleiben unverändert.

## Review-Log (2026-11-24) – Feste Kampfwracks und Bergungsfähigkeit (PR #397)

**Keine Statusänderung** der historischen Feature-IDs. Zerstörte Schiffe
hinterlassen in FleetCombat solide, routenblockierende Körper, statt
bewegliche Wracks aus der Hindernisnavigation auszuschließen. Die
Bergbaukarte führt die gespeicherten Kampfwracks in ihrer Navigation,
Gefahrenvermeidung und Schildkollision wie die vorhandenen Wracks der
Bergungskarte. Bergungsschiffe können die bestehenden Rohstoffvorräte
nach Inspektion über den normalen Bergungsdienst abbauen. Die
1vs1-Kampf-KI, Asteroidenticks, physische Körperanzahl, Beute und
Save-Struktur bleiben unverändert.

## Review-Log (2026-11-25) – Startaufstellung im FleetCombat-Test

Die Startaufstellung verteilt Spieler, NPCs und Drohnen auf freie Positionen
im Feld. Gelbe Piraten kommen von links, rote von rechts. Die Aufstellung
gehört zum Testszenario. Kampagne und eigenständiges 1vs1 verwenden ihre
bestehenden Starts.

## Review-Log (2026-11-25) – Kampfwracks halb so groß

**Keine Statusänderung** der bestehenden Sojourn-Feature-IDs. Die fünf Kampfwracks und ihre unabhängigen Trümmerteile werden nun rein visuell mit 50 % der ursprünglichen Größe dargestellt statt mit 66,7 %. Die vorhandene 1vs1-Kampfphysik, Kollisionskörper, Routenplanung, Bergungsressourcen und Speicherstruktur bleiben unverändert.

## Review-Log (2026-11-26) – NPC-Verluste, GC-87 und permanente Wrackfelder (PR #405)

**Keine Statusänderung** der historischen Feature-IDs. PvP 1vs1 und
FleetCombat bieten die originalen Kampagnen-Kampfprofile; der native
Kampftick und die manuelle PvP-Ausrüstung bleiben erhalten. Die GC-87
verwendet überall denselben Rumpf und dieselbe Mk-III-Ausrüstung.
Gefahrenzonen und reale lokale Sicherheitskräfte bestimmen die Piratenjagd.
Überlebende lokale Schiffe bleiben während der Gefechtserholung sichtbar;
zerstörte Drohnen werden separat nach 180 Sekunden ersetzt. Permanente
Wrackfelder besitzen eine gemeinsame physische Bergungslaufzeit für
Spieleranwesenheit und Hintergrund. Ressourcenereignisse werden unmittelbar
mit dem Ressourcenpool abgeglichen. Optionale Spielstanddaten erhalten
Drohnen-, Arbeiter- und Wrackressourcenzustände. Temporäre Ereignisfelder
behalten ihre Sonderlogik. Der Dreitagestest und die Kampfprofil-Parität
sind bestätigt; Langzeitprüfung, Kampfbalance und vollständiger Quality Gate
bleiben vor dem Merge zu verifizieren.

## Review-Log (2026-11-27) – Simulationsperformance (PR #406)

**Keine Statusänderung** der bestehenden Feature-IDs. Mining und permanente
Bergungsfelder behalten ihre Integrationsschritte; Hintergrundschritte werden
innerhalb ihrer bisherigen Zyklen verteilt. Gefechtszuordnung, Kollisions-
Vorauswahl, NPC-Indizes, Navigationsdaten und Darstellung werden effizienter
aufbereitet. Die native Kampf-KI und die Kollisionsreaktionen bleiben bestehen.
Die Schutzbedingung für kämpfende Drohnen gilt weiterhin für aktive und
beendete Duelle. Keine neuen Save-Daten. Langzeitsimulation, Feature-Parität
und Performancegewinn sind vor dem Merge zu verifizieren.

## Review-Log (2026-11-27) – Gemeinsame Navigationsgeometrie (PR #407)

**Keine Statusänderung** der bestehenden Feature-IDs. Lokale Navigation,
Schildkontakt und native Kampfengine verwenden gemeinsame mathematische
Grundfunktionen und Schildabmessungen. Die bestehenden Kontaktarten,
Vorhersagegrenzen, Manöver, Feld-Ticks und Save-Strukturen bleiben erhalten.
Die deterministischen Referenzen und Quality Gate prüfen die Parität.

**Keine Statusänderung** der bestehenden Feature-IDs. Mining und Bergung
nutzen eine gemeinsame feldbezogene Verkehrsabfrage. Bergungsarbeiter und
die reguläre Spielernavigation beziehen anwesende Schiffe in die Routenplanung
ein. Die Sondernavigation im Distress-Ereignis bleibt zunächst unverändert.
Physische Körper, Kollisionsreaktionen und Save-Strukturen bleiben bestehen.

**Keine Statusänderung** der bestehenden Feature-IDs. Die freie Feldfahrt
von Frachtern, Piraten, Patrouillen und Sicherheitsdrohnen nutzt zusätzlich
die vorhandenen realen Verkehrshindernisse. Geschwindigkeit wird aus der
aktuellen Pose abgeleitet. Die native 1vs1-Engine und ihre Manöver bleiben
unverändert. Ankunft, Abflug und Verkehrsdurchsatz sind zu validieren.

**Keine Statusänderung** der Feature-IDs. Schildzentrum, Kontaktachse und
bestehende Kampfhüllen-Geometrie teilen die technischen Grundfunktionen;
Schild- und Hüllenkontakt bleiben unterschiedliche Spielregeln.

**Keine Statusänderung** der Feature-IDs. Bewegte Schiffshindernisse werden
bei ziviler Routenfahrt auf einen kurzen relativen Kollisionskurs geprüft.
Ein sicheres Warten behält den vorhandenen Routenplan. Das aktive
Kampfflugverhalten bleibt unverändert; Verkehrsdurchsatz ist zu prüfen.

**Keine Statusänderung** der Feature-IDs. Blockierte zivile Ziele lösen
keine wiederholte vollständige Gittersuche aus. Spielerrouten können bei
stationärem Verkehr mit dem vorhandenen Planer einen Umweg erhalten;
bewegter Querverkehr verwendet die kurze Vorhersage und Warteentscheidung.

**Keine Statusänderung** der Feature-IDs. Reguläre zivile Arbeiterankünfte
prüfen das gemeinsame Feldtor gegen Schildgeometrie und vorhandene Posen;
belegte Tore werden abgewartet, ohne einen zweiten Positionszustand anzulegen.
Auswirkung auf Wirtschaftsfluss und mögliche Wartezustände ist zu testen.

**Keine Statusänderung** der Feature-IDs. Gemeinsamer Feldhindernisvertrag
ausgelagert, um zyklische Modulimporte zu verhindern.

**Keine Statusänderung** der Feature-IDs. Zivile Vorfahrt nach Ausflugstatus
und stabiler ID, kurze Fortschrittsüberwachung und ein gebundener lokaler
Ausweichpunkt bei ausbleibender Bewegung. Aktive Gefechte sind ausgenommen.

**Keine Statusänderung** der Feature-IDs. Auch Spielerrouten können bei
fehlendem Fortschritt einen vorübergehenden seitlichen Ausweichpunkt
anfahren. Bestehende Feldgrenzen und stationäre Hindernisse werden geprüft.

**Keine Statusänderung** der Feature-IDs. Die Vorfahrt wird je Begegnung
beidseitig festgelegt (Ausflugstatus, Wartezeit, stabile ID) und erst bei
Trennung bzw. geändertem Auftrag wieder freigegeben. Ein neu versperrter
Ausweichpunkt wird zunächst abgewartet; die unmittelbare Kontaktprüfung
bleibt auch für vorfahrtsberechtigte Schiffe zwingend.

**Keine Statusänderung** der Feature-IDs. Neutrale Schiffe im Gefechtsfeld
verwenden dieselbe geometrische Navigationsgrundlage wie zivile Schiffe.
Aktive Duellpartner behalten ihre bisherigen taktischen Radien und die
Kontaktzuständigkeit; die Vorfahrtsregeln werden nicht in den Kampf übernommen.

**Keine Statusänderung** der Feature-IDs. Mining- und Salvage-Feldquellen
speisen sowohl zivile Navigation als auch taktische Hindernisabfragen;
Identitätsfilter und Anwesenheitsprüfung sind gemeinsam. Kampfbeteiligte
bleiben in FleetCombat von der neutralen Liste ausgeschlossen.

**Keine Statusänderung** der Feature-IDs. Identische Segmentprojektion
wird von den bestehenden zivilen, taktischen und Drohnen-Planern verwendet;
Routenwahl, Abstände, Zeitintervalle und Sensorregeln bleiben unverändert.

**Keine Statusänderung** der Feature-IDs. Kampfschiff-zu-Feldschiff-Kontakte
verteilen die Korrektur nach gemeinsamer gewichteter Kontaktgeometrie.
Der Feldbesitzer prüft die aktuelle Zuständigkeit, die Fleet-Kontaktliste
verhindert doppelte Paare innerhalb des Flottenschritts. Ungebundene
Test-/Standalone-Hindernisse bleiben unveränderliche Kollisionspartner.
Keine neue Schadensregel oder Änderung der aktiven Duellphysik.

**Keine Statusänderung** der Feature-IDs. Gemischte Kontakte berücksichtigen
den tatsächlich verfügbaren Freiheitsgrad ziviler Bewegung; Regressionen
prüfen beidseitige Korrektur, Paar-Deduplizierung und Eigentümerwechsel.

**Keine Statusänderung** der Feature-IDs. Unabhängige Gefechte auf derselben
Feldinstanz teilen eine Kontakt-Paarliste und native Live-Actor-Referenzen.
Kampfschiffe anderer Gefechte sind Hindernisse, keine zusätzlichen Ziele.
Stand-alone-Duelle behalten ihre lokale Zuständigkeit.

**Keine Statusänderung** der Feature-IDs. Ein Regressionstest prüft zwei
unabhängige Flotten, echte Actor-Referenzen, einmalige Paarauflösung,
Snapshot-Aktualisierung und getrennte Feldinstanzen.

**Keine Statusänderung** der Feature-IDs. Flotten-Hindernisabfragen
sind aus der Schrittkoordination extrahiert; Einzel-ID-Kontaktabfragen
vermeiden den wiederholten Aufbau aller Actor-Maps.

**Keine Statusänderung** der Feature-IDs. Trümmerimpulse und kreisförmige
Festkörperabfragen verwenden gemeinsame Geometrie- und Radiusfunktionen.
Drohnen behalten ihren kompakten Radius, Kampf-Konturphysik und
Rammregeln bleiben unverändert.

**Keine Statusänderung** der Feature-IDs. Gemeinsame konservative
Kreis-Broadphase für Schild-, Trümmer- und Verkehrskontakte, gemeinsame
Segmentprojektion und regulärer Feldzutritt einschließlich bewaffneter
Schiffe. Ausfahrende Schiffe reservieren nur die kurze Torannäherung.
Standalone-Fallbacks bleiben für ungebundene Aufrufer erhalten.

**Keine Statusänderung** der Feature-IDs. Statische Kreis-Hindernisse
werden ab 32 Einträgen räumlich vorausgewählt; erneute Abfragen nach
Korrekturen erhalten Kontaktreihenfolge und Kettenkontakte. Native
Kampfschiffe bleiben bei ihrer bisherigen dynamischen Kontaktauflösung.

**Keine Statusänderung** der Feature-IDs. Abschlussprüfung: transitive
Verkehrsrangfolge (Viertelsekunden-Buckets), Gegenverkehr und Vier-Wege-
Kreuzung in beiden Tick-Reihenfolgen sowie wiederholte gefechtsübergreifende
Kontakte. Standalone-Fallbacks und native Hull-/Ram-Physik bleiben bewusst
getrennt von zivilen Schildkontakten. Der Index bleibt auf statische
Hindernisse begrenzt; bewegte Objekte werden live geprüft.

**Keine Statusänderung** der Feature-IDs. Zielbelegungen durch abfahrende
Schiffe verhindern nicht mehr den Routenstart. Stehende Arbeitsschiffe
bleiben Hindernisse; alle beweglichen Schiffe bleiben in der unmittelbaren
Kontaktprüfung. Der unveränderte Kreuzungs-Stresstest ist maßgeblich.

**Keine Statusänderung** der Feature-IDs. Gemeinsame Distanz- und Hashfunktionen,
strukturelle Hindernisse für die Routenplanung und gemeinsame Marktbestands-
und Nachfragebuchungen für Spieler und NPCs. Gebühren, Frachtbuchhaltung,
Routenstrategien und bestehende Zufallsfolgen bleiben unverändert.

**Keine Statusänderung** der Feature-IDs. Gemeinsame Mengenvalidierung in
Ressourcenbilanz, Mining, Bergung und Piratenverkauf; gemeinsame lokale
Arbeiterbewegung, Ereignis-Risikowahl, Port-Servicefähigkeit und Tankpreis-
Berechnung. Bestehende Rollenparameter, Gebühren und Routen bleiben erhalten.

Gemeinsame reine Zufalls- und Clamp-Funktionen ohne Änderung der Algorithmen,
Seeds, Aufrufreihenfolgen oder Feature-IDs.

Piraten-Heimathäfen, NPC-Scanzeit und Treibstoff-Distanzfaktor zentralisiert.
Verkehrshindernisse enthalten ausschließlich die bisherigen Routengeometriedaten.
Keine Änderung der Fraktions- oder Kollisionsregeln.

Normaler Frachtraum berücksichtigt bei Handel, Mining, Bergung und Kampagnen
verdeckte Waren, reservierte Kapazität und den Schmuggelabzug konsistent.

Mining und Bergung nutzen denselben synchronen Ressourcentransfer mit
kapazitätsbegrenzter Entnahme und Rückgabe nicht angenommener Reservemengen.
Die unterschiedliche Behandlung nicht registrierter Vorkommen bleibt erhalten.

Treibstoffverbrauch und Routenreserve zentralisiert; Spieler respektieren wie
NPCs die Schiffs-Overrides. Reparaturprognosen verwenden die tatsächliche
aufgerundete Reparaturmenge. NPC-Mindestverbrauch und Crew-Modifikatoren bleiben.

Kampf-Kontaktgeometrie bezieht die Rumpflänge aus der Schiffsdefinition statt
primär aus der ID; vorhandene Schildgeometrie und Legacy-Fallback bleiben.

Spieler, NPCs und frei konfigurierte Duelle nutzen gemeinsame taktische
Sensorwerte. Der Duellmodus übernimmt nun den installierten Reichweitenbonus;
Sektorkontakte und industrielle Scans behalten ihre eigenen Maßstäbe.

Miner und Berger teilen Scanfortschritt, Schrittgrenze, Arbeitszulassung,
Kampfunterbrechung und Abreise bei vollem Frachtraum. Individuelle Erträge,
Ereignisse und Zielwahl bleiben in ihren jeweiligen Diensten.

NPC-Zielzulassung und Piratenschutz sind gemeinsame Regeln für lokale und
strategische Begegnungen. Unterschiedliche Auftrags- und Gebietsregeln bleiben.

Gemeinsame Schadensabsorption für Waffen, Minen, Schildtreffer und Rammkontakt.
Native Schadenswerte, Panzerung und die bewusst unterschiedlichen Überlaufregeln
bleiben unverändert. Keine neue Kampfengine oder Regenerationsregel.

Gemeinsame validierte Zeitschrittbegrenzung ohne Änderung der Simulationsraten.
NPC-Ersatzgenerationen besitzen unabhängige verschachtelte Daten; wiederholte
Bergung/Erholung ist idempotent. Bestehende Flotten- und Feldtickautorität bleibt.

## Review-Log (2026-11-28): F01 – gemeinsamer physischer Schiffszustand

**Keine Statusänderung** an den historischen Feature-IDs. F01 vereinheitlicht
die autoritative Schiffsbewegung als Positions- und XY-Geschwindigkeitsvektor;
`speed` wird daraus abgeleitet. Kampfbeitritt/-ende und Career-Checkpoints
erhalten den vollständigen Vektor sowie vorhandene Manövrierwerte. Ältere
skalare Spielstände werden beim Restore in heading-ausgerichtete Vektoren
migriert. Waffen, Crew-Boni, Missionen, Taktik, Schadenswerte und Ressourcen-
regeln bleiben außerhalb dieses Zustandsumbaus unverändert. Nachweise: die
Integrations- und Migrationsprüfungen in
`tests/combat/shared-physical-velocity.test.cjs`,
`tests/combat/unified-native-world-handoff.test.cjs`,
`tests/persistence/career-combat-runtime.test.cjs`,
`tests/persistence/career-local-miner-checkpoint.test.cjs`,
`tests/persistence/career-local-pirate-checkpoint.test.cjs`,
`tests/persistence/career-npc-checkpoint.test.cjs` und
`tests/persistence/career-security-drone.test.cjs`.

## Review-Log (2026-11-28): F07 – gemeinsamer Feldzustand

Keine Statusänderung an den historischen Voidbound-Feature-IDs. F07 erhält
die bestehenden nativen 1vs1- und FleetCombat-Abläufe und vereinheitlicht
den autoritativen physischen Feldzustand. Beschädigte Mining- und
Bergungsschilde sowie Hüllen gehen mit unveränderter Maximal-Kapazität in den
Combat-Actor über und bei Kampfende zurück an denselben Local-Space-Owner. Die
F07-Abnahme bleibt offen, bis parallele Feldkontakte, Asteroidenzustand und
alle Kampfgrenzen vollständig geprüft sind.

## Review-Log (2026-11-28): PvP-Standardausrüstung für 1vs1

**Keine Statusänderung** an den historischen Feature-IDs. Die Startentwürfe der
beiden 1vs1-PvP-Schiffe verwenden die gezeigten Testausrüstungen als bequemere
Defaults. Das ändert nur die Vorbelegung im Duell-Startbildschirm; die Spieler
können sie weiterhin manuell anpassen. Es kommen keine neuen Waffenregeln,
Schiffsfunktionen oder Karriereausrüstung hinzu. Die Slot-Zuordnung ist durch
`tests/combat/combat-ship-role-loadouts.test.cjs` abgedeckt.

## Review-Log (2026-11-28): F08 – gemeinsame lokale Arbeitsgeometrie

**Keine Statusänderung** an den historischen Feature-IDs. Spieler- und
NPC-Mining sowie Spieler- und NPC-Bergung verwenden nun dieselbe reine
Berechnung in `local-space-work-geometry.ts` für Arbeitsabstände, Anflugpunkte
und Reichweiten. Die vorhandenen
Werkzeug-/Ereignisregeln sowie Mining-Oberflächenabstand, Bergungs-Standoff und
die Diagnose-Reichweite bleiben als Parameter erhalten. Normales lokales Spiel
und Combat teilen jetzt außerdem denselben Schiffs-Sprite-/Licht-/Hardpoint-
Renderer. Unterschiede durch Combat-Zustand, Thruster, Schilde und Overlays
bleiben sichtbar und bewusst parametriert. Dies entfernt keine Gameplay- oder
Missionseffekte. `tests/ui/field-combat-ship-sprite-parity.test.cjs` vergleicht
die tatsächlichen gemeinsamen Zeichenaufrufe einschließlich des Sprite-
Lade-Fallbacks. Weitere F08-Arbeit an Arbeitsleistung, Zug-/Schleppphysik,
Mining-Scans behalten die gemeinsame 5-s-Dauer. NPC-Wrack-Inspektion verwendet
nun dieselbe 2,8-s-Regel wie Spielerinspektion; die 3-s-Distress-Diagnose bleibt
eine getrennte Missionsregel. NPC- und Spieler-Salvage nutzen nun dieselbe
Ertragsformel aus installierter Ausrüstung und Crew sowie dieselbe Crew-
Arbeitszeitformel für Bergungszyklen. Produktionspfade werden zeitlich in
`tests/salvage/real-salvager-action.test.cjs` und
`tests/salvage/npc-salvage-traffic.test.cjs` verglichen. Mining-Spieler und NPCs
verwenden nun ebenfalls die gemeinsame Zyklus- und Ertragsrundung. Beim NPC
bestimmen das installierte Mining-Modul, die physischen Laser und der
Crewfortschritt Zyklusdauer und Menge; Tests vergleichen den ersten echten
Förderzyklus und die angeforderte Menge. Weitere F08-Arbeit an
Zug-/Schlepppfade teilen jetzt `tetherAxis` für Tether-Richtung und Abstand,
`relativeVelocity` plus `projectTetherRadialVelocity` für die radiale
Relativgeschwindigkeit sowie `relativeSpeed` für die Combat-Andockgrenze;
die unterschiedlichen Kraft-, Trägheits- und Dockingregeln bleiben unverändert.
Mining- und Wrack-Zielscans teilen nun auch die kameraabhängige Darstellung
über `drawTargetDetailScanAtWorld`; NPC-Mining verwendet denselben Detail-Sweep
wie die Spielerpfade und NPC-Bergung. Mining und Bergung verwenden auch dieselbe
`PvPMapCamera`, dieselbe Zoomkurve und beim Einstieg denselben
spielerschiffzentrierten Ausschnitt. Die Scanzeitregeln bleiben unverändert.
Die normalen lokalen Mining- und Bergungsszenen verwenden außerdem denselben
Renderer für NPC-Auswahlringe und Namenszüge. Farbe, Textposition, Schrift und
die Zoomschwelle von 1,55 sind damit gleich. Combat-Schiffzustände und die
feldspezifischen Overlays bleiben eigene Darstellungsparameter.
Namenszüge in Combat und normalen Feldern teilen nun ebenfalls Schrift,
Ausrichtung und Bildschirmposition; Combat-Farbton, Großschreibung und die
normale Feld-Zoomschwelle bleiben erhalten.
Spieler-Schiffkörper in Mining und Bergung verwenden jetzt ebenfalls
`drawFieldShipSprite`, denselben Renderer, den bereits lokale NPCs und Combat
verwenden. Damit sind Sprite-Pivot, Beleuchtung und Lade-Fallback auch für das
Spielerschiff identisch; feldspezifische Thruster, Treffer und Distress-Effekte
bleiben getrennt.
Die Projektionsgeometrie des Spielerschiffs (Weltposition, Maßstab, Sprite-
Seitenverhältnis und Heading) stammt in Mining und Bergung nun ebenfalls aus
`projectFieldShipGeometry`.
Distress-Abschleppen und Combat-Greifhaken verwenden nun dieselbe reine
Kabelverlängerungs- und Zugkraftberechnung. Unterschiedliche Dämpfungsrichtung,
Federstärke und Kraftgrenze bleiben als Parameter erhalten.
Weitere F08-Arbeit an Constraint-Parität, Werkzeug-/Arbeits-Effekten und
sonstigen Szenen-/Combat-Anzeigeunterschieden ist noch offen.

Fortsetzung: Mininglaser, Mining-Traktor sowie Ressourcen- und
Komponentenbergung verwenden nun denselben zweischichtigen Strahl-Renderer.
Die Werkzeuge übergeben weiterhin ihre eigenen Farben, Puls-, Breiten- und
Dash-Parameter; Erschütterungen, Partikel und Einschläge behalten ihre
werkzeugspezifische Darstellung. Damit ist der Strahlaufbau vereinheitlicht,
nicht die gesamte Werkzeug- oder Kampfdarstellung.

Der PvP-Traktorimpuls teilt nun mit Distress-Schleppung und Combat-Greifhaken
die zentrale Tether-Richtung und Abstandsberechnung. Der Impuls bleibt ein
diskreter Combat-Effekt und verwendet keine Schleppfeder.
Auch Greifhaken-Flug und -Befestigung verwenden diese gemeinsame Seildistanz;
ihre Mindestlängen und übrigen Combat-Regeln bleiben erhalten.
Distress-Startreichweite und Schlepp-Ausgangsprüfung verwenden denselben
Tether-Abstand auch für das Spielernetz und das Wrack.

NPC-Schiffe in normalen Mining- und Bergungsfeldern teilen nun auch den
Renderer für Sprite/Pivot, Engine-Effekte ober- und unterhalb des Rumpfs,
Combat-Schildtreffer und Kampftelemetrie. Job-Thruster, Piratenmarker,
Auswahl-/Arbeits-Overlays und NPC-Kampfzuständigkeit bleiben erhalten.
Auch der Lade-Fallback für Spieler und NPCs in Mining, Bergung und Combat
kommt jetzt aus einer gemeinsamen Farbkonstante.
Distress-Schleppung und Combat-Greifhaken verwenden zusätzlich denselben
Kabelpfad- und Hakenkopf-Renderer. Wrackschwung, Startstrichelung,
Traktor-Glow und Fehlschuss-Effekt bleiben an den jeweiligen Kontext gebunden.

NPC-Schiffe in Mining und Bergung verwenden nun auch `projectFieldShipGeometry`
statt einer lokalen Größen- und Positionsberechnung. Bei geladenen Sprites
stimmt dadurch das Seitenverhältnis mit Spieler- und Combat-Schiffen überein;
der deklarierte View-Model-Wert bleibt der Lade-Fallback.
Auch native 1vs1- und Flotten-Combat-Schiffe leiten jetzt Breite, Höhe und
Heading über `createShipScreenGeometry` ab. Kamera-Projektion, Combat-Aspect-
Untergrenze und Drohnenmaßstab bleiben kontextabhängig.
Die NPC-Bergung hält nun den 105-m-Spieler-Arbeitsabstand zu driftenden Wracks
mit beschleunigungsbegrenzter Bewegung. Scan, Förderzyklus und Arbeitsstrahl
pausieren außerhalb der physischen Reichweite und laufen nach Rückkehr weiter.
Spieler-Bergung schreibt Ressourcen ebenfalls nur innerhalb dieser Reichweite
gut.
Das geschleppte Schiff zeichnet seinen Rumpf jetzt ebenfalls mit dem
gemeinsamen Feldschiff-Renderer samt Hardpoint-Pivot, Beleuchtung und Lade-
Fallback; die reduzierte Deckkraft bleibt erhalten.
Spieler-Bergungsrouten werden im Anflug auf driftende Wracks nachgeführt;
Arbeitsfortschritt und Ressourcenaufnahme setzen eine physische Nähe zum Wrack
voraus. NPC- und Spielerpfad verwenden dieselbe Bergungsreichweite.

## Review-Log (2026-11-29): Kursfortschritt und Fluchtfeuer

**Keine Statusänderung** an den historischen 241 Voidbound-Feature-IDs. Diese
Änderung korrigiert die Ausführung bestehender Flug- und Kampfregeln: Der zivile
Autopilot behandelt Zwischenwegpunkte als Kursmarker und behält beim Abbiegen
seinen physischen Impuls. Die verbleibende zivile Route wird außerhalb des
Kampfes gekürzt und mit gerundeten Ecken dargestellt. Fliehende Schiffe dürfen
mit Waffen feuern, deren vorhandene Reichweiten-, Winkel- und Schussbahnprüfung
einen Treffer zulässt; die Fluchtsteuerung dreht dafür nicht zum Gegner.
Asteroiden-/Wrackwürfe bleiben den vorhandenen Mining-/Bergungsrollen bei
abgesenkten Schilden vorbehalten. Es werden keine neuen Funktionen der
historischen Voidbound-Paritätsliste beansprucht.

## Review-Log (2026-11-29): Globale Simulationpause und PvP-Testvorgaben

**Keine Statusänderung** an den historischen 241 Voidbound-Feature-IDs. Die
Pause hält Simulationsfortschritt in PvP-Duellen sowie im laufenden Spiel an;
Eingaben und Szenendarstellung bleiben aktiv. Leertaste und Konsolen-Schalter
teilen denselben Pausezustand. Die PvP-Duell-Lobby startet mit dem dichten
Asteroidenfeld. Es werden keine neuen Funktionen der historischen
Voidbound-Paritätsliste beansprucht.

## Review-Log (2026-11-29): FleetCombat-Piraten im Testlabor

**Keine Statusänderung** an den historischen 241 Voidbound-Feature-IDs.
Ausgewählte Piraten erscheinen im FleetCombat-Testfeld auch dann, wenn ihre
Klasse in der gewählten Karte der normalen Regions-Gefahrenregel widerspricht.
Die Ausnahme gilt nur für das temporäre Testfeld; die Weltregel bleibt
unverändert.

## Review-Log (2026-11-30): Spieler-Zielwechsel im Flottenkampf

**Keine Statusänderung** an den historischen 241 Voidbound-Feature-IDs. Der
Spieler kann im laufenden gemeinsamen Kampfsystem ein anderes feindliches
Hauptziel wählen. Die bisherige feindliche Zuordnung bleibt als temporäre
Rückverbindung sichtbar und wird bei Änderungen der Kampfgruppe neu geprüft.
Kampagne und FleetCombat verwenden dafür dieselbe Combat-Codebasis und
Zielauswahl für strategische, Asteroiden- und Wrackfeldkarten; es entsteht kein
neuer gespeicherter Karrierefortschritt.

### Frachter-Frachtaufträge

Sojourn-spezifische Aufträge übertragen vorhandene Waren zwischen Markt oder
NPC-Fracht und Spielerfracht, liefern am Zielmarkt ab und werten Veylan/Mercator
über das bestehende Rufregister. Teilverkauf der reservierten Auftragsmenge ist
irreversibler Diebstahl. Kein zusätzlicher Ressourcenpool und keine Änderung
historischer Voidbound-Paritätswerte.

## Review-Log (2026-11-30): gemeinsame Kursfolge und Großkörperkontakte

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. NPC-
Feldbewegung verwendet den bestehenden lokalen Autopiloten; Patrol und
Combat nutzen die gemeinsame Punktroutenplanung mit begrenztem Suchbudget.
Asteroiden- und Wrackhindernisse tragen den physischen Radius und die reale
Drift. Große routenblockierende Körper bekommen bei passiven Schildkontakten
keinen zusätzlichen Energiebonus; Drohnen nutzen dieselbe Schildauflösung.
Taktische Zielwahl, zivile Vorfahrt, Sensorik und Arbeitsregeln bleiben
separate Auftrags-Policies. Abnahme und Replay-Prüfung stehen aus.

Mining-/Scan- und Bergungsanflüge verwenden dieselbe Arbeitszielsuche
und Punktroutenplanung; unerreichbare Arbeitsziele starten keine
ungeprüften Direktkurse. Die bestehende Arbeitsreichweite und die
eigentliche Auftragsaktion bleiben fachliche Regeln. Die vollständige
Kartenparität und der historische Replay sind noch nicht verifiziert.

## Review-Log (2026-11-30): gemeinsamer Flucht- und Verfolgungsweg

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Combat und Feld-NPCs verwenden denselben gebundenen Router, einschließlich
Neuberechnung bewegter Ziele. Der Fluchtauftrag nutzt den sichtbaren
Ausgang als festen Zielbereich; Verkehr und Drift können eine neue Route
erzwingen. Die gemeinsame Schildauflösung verarbeitet große Körper auch
bei freien Minern und Piraten. Ausflug, Taktik, tatsächliche Traktorwirkung
und Arbeitsaktionen bleiben Auftragsregeln. Vollständige Regressionen
und Szenenparität noch nicht ausgeführt.

## Review-Log (2026-12-01): Schub und Routenrecovery

Gemeinsamer Schub, RCS, Paarimpuls und Geometriekern; reale Feldkontakte
nutzen die Live-Posen. Zivile Ausflüge und Combat nutzen die gleiche
Ankunftsregion. Arbeitsziel bleibt bei fehlender Route erhalten.
Keine Änderung historischer Feature-IDs; vollständige Tests noch offen.

- 2026-12-01 · PR #421, F02: Gemeinsame Positionshaltung von Mining und
  Bergung mit Drift-Eingabe und begrenzter Beschleunigung. Keine Änderung
  der Voidbound-Feature-IDs oder Arbeits-/Ertragsregeln. Verhaltensabnahme
  und Restore-Regressionen stehen aus.

- 2026-12-01 · PR #421, F02: Gemeinsame physische Reaktion auf Engine-
  und Power-Ausfall; keine neue zivile Schadensmechanik oder Feature-ID.
  Verhaltensabnahme noch offen.

## Review-Log (2026-12-02): PR #423

Keine Statusänderung der historischen Voidbound-Feature-IDs. Acht neue
Spielerrümpfe, zentrale Katalogverfügbarkeit und gemeinsame Klassenwerte;
Werft, NPC-Erzeugung und PvP verwenden die bestehenden Systeme.
Kampagne und PvP teilen die experimentelle 8-fache Zoomgrenze und alle
Schiffe die pixelgerechte Beleuchtung ohne Kontrastfilter. Messung der
visuellen Qualität und Frametime steht aus.

## Review-Log (2026-12-02): Berufsregister und Auftragsnavigation

Keine Statusänderung der historischen 241 Voidbound-Feature-IDs. Rollenbezogene
Karrierevorschau, Verknüpfungen zu vorhandenen Auftragsdiensten, getrennte
Ereignisnavigation und Hafenzugang. Vorhandene Mechaniken bleiben nutzbar;
keine neue Freischaltlogik, kein Fortschrittsspeicher und keine Schemaänderung.

- Folgekorrektur: Dialog-Erzeugung getrennt und Launcher-CSS spezifischer gefasst; keine Statusänderung.

## Review-Log (2026-12-03): Einheitliche Minenwerte und Minenvorrat (PR #425)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Spieler,
NPCs und PvP beziehen zwei Minen pro belegtem Slot aus derselben
Bestückungsfunktion. Die 18 Minenvarianten behalten ihre bisherigen
nativen Kampfschadenswerte; Katalog und Trefferauflösung nutzen dieselben
Werte. Leistungsboni wirken auf den tatsächlichen Schaden. Die Regression
prüft weiterhin die ursprüngliche Kampfbalance aller Mk-Stufen, jetzt
für Schild und Hülle, sowie die gemeinsame Bestückung. Auslöse- und
Explosionsradien, Minenerkennung, KI und Traktorwürfe bleiben unverändert.

## Review-Log (2026-12-04): Waffenlabor 03 (PR #426)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Zehn
vorhandene Waffenfamilien erhalten neue Schuss- und Trefferanimationen.
Die gemeinsame Darstellung skaliert mit der Kamera und verwendet weiterhin
bestehende Kampfsnapshots. Schadenswerte, Munition, Feuerrate und Flugbahnen
bleiben unverändert. Die visuelle Abnahme im Spiel steht noch aus.

## Review-Log (2026-12-04): Waffen-VFX ohne falsche Verbindungslinien

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Railgun
und Ion Cannon behalten kompakte, getrennte Schusseffekte ohne bleibende
Verbindungslinie. Der Ionenlaser folgt dem bestehenden Waffen-Hardpoint
auch während Schiffsbewegung und Rotation. Die übrigen Waffen, Treffer,
Schadenswerte und die Kameraskalierung bleiben unverändert.

## Review-Log (2026-12-04): Distanzunabhängige Waffen-VFX

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Der
Ionenlaser nutzt konstante Wellenlänge, Queramplitude und Punktabstände.
Auch die ältere Lichtbogengeometrie besitzt eine feste Amplitude. Die
Regression vergleicht kurze und lange Schussbahnen aller zehn Waffen
bei gleichem Zoom; Kampffunktion und Trefferauflösung bleiben unverändert.

## Review-Log (2026-12-04): Raketen mit verzögerter Zündung

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Guided
Missile und HE Missile erhalten eine langsame Ausstoßphase, zeitgesteuerte
Zündung und Beschleunigung. Die HE Missile erreicht eine niedrigere
Reisegeschwindigkeit. Bestehende Lenkung, Kollisionsprüfung, Munition und
Schadenswerte bleiben erhalten; die Flugzeit ändert sich bewusst.

## Review-Log (2026-12-04): Fadenblitz und bewegte Treffer

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Ionenlaser
und zugehöriger Aufprall verwenden Fadenblitz aus dem Variantenlabor. Die
Trefferanimation bleibt bei Schild- und Hüllenkontakt am bewegten Ziel;
Fehlschüsse und Hindernisse bleiben weltfest. Keine Schadensänderung.

## Review-Log (2026-12-04): Minen-Sprites und Eigenbewegung (PR #431)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Die drei
bestehenden Minentypen erhalten eigene PNG-Sprites (Seemine, Rook und Rivet).
Der gemeinsame native Kampf-Renderer zeichnet identifizierte Minen mit
langsamer Rotation und begrenztem visuellem Schweben. Sensorerkennung,
physische Positionen, Zielverfolgung, Auslösung, Munition und Schadenswerte
bleiben unverändert. Die Minen-UI-Regression prüft die Asset-Zuordnung und
Anbindung der nativen sowie parallelen Kampfansicht. Die visuelle Abnahme
im Spiel steht noch aus.

## Review-Log (2026-12-04): Gemischte PvP-Minenbestückung

Keine Statusänderung historischer Voidbound-Feature-IDs. Im freien Duell und
FleetCombat-Testlabor erhalten alle Schiffe je ein Mk-I-Modul jeder Minenfamilie,
einschließlich zeitversetzter Nachrücker und Sicherheitsdrohnen. Der gemeinsame
Kampfkern liefert unverändert zwei Minen pro Modul. Die Kampagnenausrüstung
und die Schadenswerte bleiben unverändert.

## Review-Log (2026-12-04): Flottenkampf und Traktorstrahl (PR #433)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Korrekturen
betreffen vorhandene Flotten-Zielbeziehungen, Wrack-/Schadensdarstellung,
omnidirektionale Sicherheitsdrohnen ohne Enterberechtigung und die
spielerorientierte Minensicht. Die bisherige Minentaktik bleibt bestehen.
Der vorhandene Flucht-Traktorlock verwendet die physische Sichtprüfung
des Kampfkerns; ein bestehender Lock hält bis 110 % der Modulreichweite.
Neue Locks verwenden die normale Reichweite. Ein Hindernis unterbricht
den Strahl und verhindert neue Traktorimpulse. Keine neuen historischen
Feature-IDs oder Änderungen an der Minenausrüstung und Schadensbalance.

## Review-Log (2026-12-04): Minen-Sichtbarkeit und FleetCombat-Diagnose

Keine Statusänderung historischer Voidbound-Feature-IDs. Der gemeinsame
Minenrenderer nutzt mindestens zehn Bildschirmpixel pro identifiziertem Sprite.
Modelle, Sensorregeln, Animation, Abwurfbedingungen und Schaden bleiben gleich.
Ein FleetCombat-Test untersucht drei Seeds mit Abwurf-, Detonations-, Munitions-
und Canvas-Zeichenzählern. Die visuelle Abnahme im Browser steht noch aus.

## Review-Log (2026-12-04): Patrouille 03 im Hardpoint-Editor (PR #435)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Der
bestehende Patrouillenrumpf `patrol-60m-player-03` und seine vorhandene
Hardpoint-JSON sind im Editor auswählbar. Ein Regressionstest sichert die
Aufnahme in die Auswahlliste. Kampfmechanik, Schiffswerte und vorhandene
Hardpoint-Koordinaten bleiben unverändert. Die zwei Ersatzsprites sind
nicht Bestandteil dieses PRs; die visuelle Abnahme steht aus.

## Review-Log (2026-12-04): Austausch der Player-Rümpfe (PR #435)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Zwei
vorhandene Spielerrümpfe erhalten die gelieferten PNG-Sprites unter ihren
bisherigen Assetpfaden und IDs. Katalogabmessungen, Pivot, Schildzentrum
und Hardpoint-Positionen sind an die neuen Leinwände angepasst. Waffen-
Slot-IDs, Kompatibilität, Rollen, Schiffswerte und Schild-HP bleiben
unverändert. Die visuelle Feinabstimmung im Editor steht aus.

## Review-Log (2026-12-05): Schildreaktion und Schiffskontakt

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Die
gemeinsame Schilddarstellung skaliert Leuchtfläche, Randbogen und Blitze
mit Trefferstärke und Schiffsgeometrie. Die native Schiffskollision löst
für beide aktiven Schilde eine visuelle Reaktion aus, auch bei schnellen
Flottenkontakten außerhalb des aktiven Duells. Kampfschaden, Impuls,
Waffenwerte und Kollisionsregeln bleiben unverändert. Die visuelle
Abnahme im Spiel steht aus.

## Review-Log (2026-12-05): Patrol Player-03 Ersatzsprite (PR #440)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Der
bestehende Player-03-Rumpf erhält ein unbeleuchtetes Ersatzsprite mit
angepasster Leinwand, Waffen-, Utility- und Manövrier-Hardpoints sowie
passend zu den drei sichtbaren Haupttriebwerken drei Engine-Hardpoints.
Schiffs-ID, Rolle, Waffen-Slot-Kompatibilität und Klassenwerte bleiben
unverändert. Der Katalogtest prüft die drei Engine-Hardpoints dieses
Rumpfs explizit; alle übrigen Spielerrümpfe behalten zwei. Die visuelle
Abnahme im Spiel steht aus.

## Review-Log (2026-12-06): Logistikdepots, Kartenintegration

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Drei
Depotstandorte erhalten Quadersymbole, lokale Wrackfeld-Presets und eine
anklickbare Annäherungsaktion. Bestehende Navigation, Flug- und
Kontaktlogik bleiben erhalten. Warenübergabe und Konzessionen sind offen.

## Review-Log (2026-12-06): Logistikdepots, lokale Anlieferung

**Keine Statusänderung** der historischen Voidbound-Feature-IDs. Spieler
mit Mining-, Bergungs- oder Patrol-Schiffen können nach lokalem Anflug
legale sichtbare Fracht abladen. Preisangebot und physischer Depotbestand
werden aus bestehenden Wirtschaftsautoritäten abgeleitet. Entnahmen und
Konzessionen bleiben gesperrt bis zur Folgeintegration.

## Review-Log (2026-12-06): Logistikdepots, NPC-Konzessionen

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Grundkonzessionen, rotationsbasierte Losvergabe, physische Entnahmen
und nachgelagerte Kostenerstattung nutzen den vorhandenen NPC-Handel.
Die lokale sichtbare Abholbewegung, NPC-Anlieferung, Spieler-Konzessionen,
Großhandelsbonus und dynamische Zusatzkonzessionen sind noch offen.

## Review-Log (2026-12-06): Logistikdepots, Wirtschaftskreislauf

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Arbeitsschiffe vergleichen Depots mit bekannten Absatzmärkten. Die
Ankaufsfinanzierung, Zusatzkonzessionen mit Hysterese und Großhandelsbonus
für Depotfracht nutzen vorhandene Wirtschaftszustände. Die sichtbare
lokale NPC-Interaktion und Langzeitabnahme stehen aus.

## Review-Log (2026-12-06): Logistikdepots, Spielerkonzessionen

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Ein Spielerfrachter kann lokal am Depot eine Konzession beantragen und
nach Vergabe bis zu dreimal Waren übernehmen. Dieselben Slots, dieselbe
Losvergabe und dieselbe nachgelagerte Verkaufsabrechnung wie NPCs.
Die lokale NPC-Bewegungsintegration und die Kartenvarianten bleiben offen.

## Review-Log (2026-12-06): Logistikdepots, fünf native Karten

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Die fünf vorhandenen Duel-Presets werden anhand des Feldseeds ausgewählt.
Die lokalen Depotinteraktionen bleiben in der bestehenden Feldszene;
Asteroiden sind native physische Objekte ohne abbaubare Ressourcen.
Kollisions-, Routen-, Kampf- und Renderpfade werden wiederverwendet.
Die visuelle Abnahme und integrierte NPC-Umschlagmanöver stehen aus.

### Local NPC depot visits

Depot approaches and departures use the existing salvage traffic runtime and worker checkpoint. The optional NPC autonomy visit phase is saved with the NPC; existing saves require no migration. Transfer requires physical arrival and two seconds in range; the departure phase prevents duplicate transactions after restoration. Background and mounted depot traffic share the canonical field. The local traffic and controlled long-run regression tests cover this path; the full career quality gate remains required.

### PR #442 – Regressionen der Sektor-Erweiterung

Die 15 vorhandenen Stationen bleiben erhalten; hinzu kommen genau drei
Logistikdepots ohne regulären Markt. Alpha und Gamma erhalten die
Gefahrenstufe 2 ihrer bestehenden geografischen Zonen, Beta bleibt 1.
Keine Änderung an historischen Feature-IDs oder Handelsparametern.

### Depot-Economy-Audit, 90/180/360/365 Tage

Keine Änderung historischer Feature-IDs oder der Handelsbalance. Die
bestehenden strategischen, physischen und integrierten Langzeitaudits
erfassen jetzt Depotumschlag, Konzessionen, Geldbestand, Kapitalverluste,
Direktverkäufe und Marktpreise. Fehlende Depotnutzung wird als Befund
berichtet, nicht durch erzwungene NPC-Handelsentscheidungen kaschiert.
Der separate physische Ledger-Test führt kontrollierte Einlagerungen
und Entnahmen einschließlich Checkpoint-Restore durch.

## Review-Log (2026-12-06): Minen-Sichtbarkeit

Der gemeinsame Minenrenderer nutzt mindestens 20 Bildschirmpixel statt 10.
Weltmaßstab, Sensorerkennung, Bewegung, Schaden und Abwurflogik bleiben gleich.
Der FleetCombat-Regressionstest prüft die neue Mindestgröße und die Skalierung
bei stärkerem Zoom.

## Review-Log (2026-12-06): Physische Depotstation (PR #445)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Die fünf Depotfeld-Presets verwenden das Stationssprite und ein ovales
Schild mit gemeinsamer Kontakt- und Impulsphysik. Die Station driftet
langsam, behält aber ihre bestehende Depot-ID und Transferreichweite.
Normale Asteroidenkontakte behalten ihre bisherige Schadensformel;
für die massive Station gilt die reduzierte Kontaktmasse.
Die Sternkartensymbole, Wirtschaftsregeln und Konzessionen bleiben
unverändert. Physik- und NPC-Transferregressionen sowie die visuelle
Abnahme im Spiel sind erforderlich.

## Review-Log (2026-12-06): Depotmaßstab und Umschlagfeedback

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Die Depotstationen samt Schild werden doppelt so groß. Spieler- und
NPC-Frachtumschlag dauern drei Sekunden und nutzen eine richtungsabhängige
Frachtstromdarstellung. Der Spieler erhält die tatsächliche Menge und
Gutschrift beziehungsweise die erst beim Verkauf fällige Kostenbasis
als Abschlussmeldung. Bestehende Handels- und Konzessionsregeln bleiben
unverändert. Die visuelle Abnahme steht aus.

## Review-Log (2026-12-06): Depotübersicht auf der Sternkarte

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Das Handelsmenü zeigt die Bestände aller Depots nach Rohstoff,
den persönlichen Konzessionsstatus, verbleibende Entnahmen und
die Belegung der Konzessionsplätze. Die Ortsauswahl nutzt die normale
Sternkartennavigation; die Vergabemeldung nutzt das Systemlog.
Keine Änderung an Vergabe, Entnahme, Handelsbonus oder Ressourcenbilanz.

### Fernbewerbung und Spielervorrang

Die Fernbewerbung verwendet die bestehende gespeicherte playerRequest-ID.
Bei einer freien Konzession wird der Spieler vor dem NPC-Losverfahren
berücksichtigt. Bestehende Konzessionen werden nicht entzogen. Es bleibt
bei einer Bewerbung beziehungsweise einer aktiven Konzession pro Spieler.
Nach der letzten Entnahme und Abrechnung ist eine erneute Bewerbung nötig.
NPCs prüfen vor dem Abflug weiterhin den tatsächlichen Depotbestand.
Keine neuen Save-Felder; die bestehenden Kapazitätsgrenzen bleiben erhalten.

## Review-Log (2026-12-07): Freie Logistikfelder

Die drei Logistikfelder verwenden ausschließlich die Depotstation als
generierte Kulisse. Die übrigen fünf Duel-Presets bleiben unverändert.
Der NPC-Anflug bevorzugt die nächstgelegene Stationsseite und bremst
im Nahbereich ab. Keine Änderung der Handels- oder Konzessionsregeln.
Regressionen prüfen die leeren Felder und physischen Depotbesuche mit
einem echten Mining-Rumpf. Die visuelle Abnahme steht aus.

## Review-Log (2026-12-07): Depot-Sicherheit

Jedes der drei Depots erhält genau zwei vorhandene GC-87-Drohnen
(Hauptdrohne und Eskorte). Registrierung, Patrouille, Kontakte,
Kampferkennung und Ersatz folgen der vorhandenen Feldsicherheit.
Andere Gebiete behalten ihre bisherige gefahrengesteuerte Drohnenzahl.
Die gemeinsame Navigation bleibt unverändert.

## Review-Log (2026-12-07): Feldnavigation Stillstand

Die gemeinsame Verkehrsprüfung ermöglicht eine kontrollierte Auswärts-
bewegung aus einem bereits unterschrittenen Sicherheitsabstand, weiterhin
mit physischer Kontaktprüfung. Dauerhaft blockierte Ausweichpunkte werden
verworfen. Miner verwenden die vorhandene Arbeitsanflugplanung erneut und
wechseln bei Bedarf den Erzasteroiden. Kein Teleport, keine neue Flugengine,
keine Änderung an Preisen, Depots, Waffen oder Ressourcenregeneration.
Regressionen decken die beobachtete Audit-Geometrie und blockierte Arbeits-
punkte ab; erneute Langzeitabnahme ausstehend.

### Arbeitsziel-Recovery

NPC-Miner verwenden den Bergungs-Arbeitsabstand (105 m, Navigationsfreiraum
65 m). Beide lokalen Arbeitssysteme nutzen dieselbe begrenzte Fortschrittsprüfung
und den bestehenden Routenplaner. Nach 30 s ohne Annäherungsfortschritt oder
120 s Anflugzeit folgt ein alternativer Anflug, danach Zielwechsel. Keine
Änderung der Kampf-, Traktor-, Kollisions- oder Spieler-Mining-Physik.

### Automatische Traktor-Stabilisierung

Nahscan, Mining und Wrackarbeit verwenden denselben physikalischen
Arbeitsziel-Stabilisator für Spieler und NPC. Die installierte Traktor-
reichweite und Energieversorgung begrenzen die Aktivierung, die Körpermasse
und der begrenzte Gegenimpuls bestimmen die Abbremsdauer. Ziel ist eine
Drift von 5,8 m/s, nicht Stillstand. Wracks nutzen die vorhandenen physischen
Körper; Depots und statische Wracks sind ausgeschlossen. Nahscan und
Wrackinspektion warten während einer aktiven Stabilisierung. Kampftraktor,
Kollisionen und Navigation behalten ihre bisherigen Zuständigkeiten.

## Review-Log (2026-12-07): Strategische NPC-Verfolgung (PR #453)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Die vorhandene strategische Kampfsteuerung beendet erfolglose Verfolgungen
nach 60 Sekunden ohne ausreichende Annäherung oder 180 Sekunden Gesamtdauer
sowie bei Erreichen der Treibstoffreserve. Verwaiste Verfolgungszustände
werden bereinigt, ohne aktive Gefechte anderer Teilnehmer aufzulösen.
Eine kurze Wiederangriffssperre verhindert unmittelbare Wiederholung.
Der physische Rückflug nutzt bei Bedarf die vorhandene kostenpflichtige
Notbetankung. Keine neue Flug- oder Kampfengine, keine Änderung der
taktischen Kampfphysik, Depotpreise oder Save-Version. Die gezielten
Regressionen und Architekturprüfungen sind bestanden; die erneute
Langzeitsimulation und der vollständige Quality Gate stehen aus.

## Review-Log (2026-12-07): Depotpreis und Sofortzahlung

Keine Änderung historischer Feature-IDs. Depotkassen entfallen; neue
Entnahmen werden sofort bezahlt, mit Teilentnahmen bei knappen Credits.
Der Herkunftsbonus von fünf Prozent bleibt erhalten. Der Ankaufspreis
für neue Lieferungen beträgt 90 Prozent des aktuellen Sektormittels,
unabhängig vom Lagerbestand. Arbeitsschiffe vergleichen den regulären
Marktpreis nach zehn Prozent Abschlag mit dem Depotangebot und dem
Reiseaufwand. Arbeitsgebietsranking berücksichtigt nahe Depots.
Der Langzeitaudit protokolliert Entscheidungen und Zahlungssalden;
die vollständige Langzeitabnahme steht aus.

## Review-Log (2026-12-07): Vollständige Langzeit-Audit-Ausgabe (PR #448)

**Keine Statusänderung** der historischen Voidbound-Feature-IDs.
Die integrierte Wirtschaftssimulation lässt den Node-Prozess regulär
auslaufen, damit auch große JSON-Berichte vollständig in der Pipeline
ankommen. Der separate strategische Piraten-Wiederverkaufstest bleibt
erhalten. Eine Regression prüft die vollständige Ausgabe eines
512-KiB-Berichts. Keine Änderung der Spiellogik, Wirtschaftsbalance,
Ressourcenbilanz oder Save-Daten.

## Review-Log (2026-12-08): Schiffsumgebung

Panoramafenster (08) und Ionenantrieb (14) aus Audio Lab IV werden als
reproduzierbare Original-Loops gebündelt. Die Umgebung läuft durchgehend,
der Ionenantrieb folgt dem tatsächlichen Vorwärtsschub bzw. der aktiven
Sternkartenreise. Ausblenden bei Schubende und Pause; gemeinsamer bestehender
Umgebungsregler. Keine Änderung der historischen Feature-IDs oder Spielmechanik.

## Review-Log (2026-12-09): Cockpit-RCS

Preset 19 aus Audio Lab V wird als Original-Klangrezept reproduziert und
gebündelt. Die vorhandene RCS-Lautstärke steuert einen einzelnen gedämpften
Loop statt überlappender Samples. Kleine Korrekturen bleiben leise oder stumm;
schwache visuelle Düsenimpulse sind auf etwa einen pro Sekunde begrenzt.
Starker Dauerschub bleibt hörbar, ohne die Flugphysik zu verändern.
Keine Änderung der historischen Feature-IDs. Akustische Abnahme steht aus.

## Review-Log (2026-12-09): Gemeinsamer Kampf-Audiopfad

**Keine Statusänderung** der historischen Feature-IDs. Standalone-PvP liest
für das erste Schiff denselben tatsächlichen Schubzustand wie die
Kampagne und FleetCombat. Der bestehende Audio-Service verarbeitet
Antrieb und RCS zentral. Umgebung, Haupttriebwerk und RCS sind getrennt
regelbar; alte Browsereinstellungen übernehmen zunächst den bisherigen
Umgebungswert für den Antrieb. Keine Änderung der Flugphysik oder des
Karriere-Save-Schemas. Akustische Abnahme steht aus.

## Review-Log (2026-12-09): Gemeinsame RCS-Effekte und Leerlaufdrift (PR #463)

**Keine Statusänderung** der 241 historischen Feature-IDs.
Normaler Flug und Kampf behalten Beschleunigung, Wendegeschwindigkeit,
Flugbahnen und taktische Entscheidungen. Lokale Felder, PvP und
Kampagnenkämpfe verwenden die gemeinsame Auswahl der Düsen und denselben
Audio-Service. Drehimpulse nutzen diagonale Düsenpaare; Seitenschub und
Gegenschub bleiben bei Bedarf aktiv. Der freie Spieler-Leerlauf erhält
kleine physische Drift- und Rotationsimpulse über den vorhandenen
Integrator; die präzise Arbeitspositionierung bleibt getrennt.
Regressionen prüfen die Effektzuordnung, Audio und begrenzte Drift.
Der erste vollständige Testlauf bestand 452 von 456 Tests; die vier
gemeldeten Fehler werden mit diesem Review und den zugehörigen
Test- und Architekturkorrekturen adressiert. Die erneute vollständige
CI- und visuelle beziehungsweise akustische Abnahme steht aus.

Nachabstimmung desselben PR: Die Drehdüsen haben auch in ihren
Impulspausen Vorrang vor seitlichen Korrektursignalen. Die
Düsenauswahl und der zugehörige Sound bleiben gemeinsame
Präsentation; normale Flug- und Kampfbefehle bleiben unverändert.
Leerlaufdrehung und Driftgeschwindigkeit werden verdoppelt, der
Positionsradius bleibt bei sieben Prozent der Rumpflänge.
Die Korrekturimpulse lenken die freie Drift auf wechselnde
Diagonalen. Keine Statusänderung der historischen Feature-IDs.

## Review-Log (2026-12-09): Inertial route following

No change to the historical feature IDs. Civilian player and NPC routes
share physical corner braking and short transverse RCS travel. Route
visualization no longer invents curves. Existing combat tactical steering,
manual flight, ship stats, contact physics and save schema remain unchanged.
Behavioral corner/strafe and renderer regressions are added to the existing
route test. Full gate, replay and integrated gameplay acceptance pending.

## Review-Log (2026-12-09): Selective offset maneuver and combat detours

The shared speed profile limits corner approaches. A compact transverse
leg may keep heading only when estimated travel time including yaw costs
is favorable; ordinary curves remain preferred when safe. Combat consumes
the shared detour envelope without replacing its weapon-specific posture,
ram or evasive intents. No feature ID or persistence schema changes.
CI and integrated replay/collision acceptance remain pending.

## Review-Log (2026-12-10): Inertial-route regression containment

CI 48489803517 reported eight failures (448 passing). The broad combat
routing and planner geometry changes were withdrawn to preserve validated
tactics; direct and omni paths retain the previous command policy. The
multi-leg civilian braking and selective lateral offset remain, with the
existing physical integrator. Full tactical integration, alternate route
search and repeat CI acceptance remain open. No test baselines changed.

## Review-Log (2026-12-10): Kontinuierliche Triebwerks- und RCS-Effekte (PR #465)

**Keine Statusänderung** der 241 historischen Feature-IDs.
Die bisher künstlich getakteten Drehimpulse werden durch kontinuierliche
Effekte aus dem vorhandenen Schubbefehl ersetzt. Haupttriebwerk, RCS und
Cockpit-Audio überbrücken kurze Signalunterbrechungen bis zu 250 ms mit
derselben Darstellungslogik. Einzelne Leerlaufimpulse bleiben erhalten.
Flugphysik, Routen, Kampfentscheidungen und Save-Schema bleiben unverändert.
Regressionen prüfen kontinuierliche Effekte, getrennte Schiffe und die
gemeinsame Nutzung in Kampagne und PvP. Visuelle und akustische Abnahme
im Spiel bleibt offen.

## Review-Log (2026-12-10): Cruise presentation foundation (PR #467)

No change to historical feature IDs. Main-engine presentation and cockpit
audio share derived cruise telemetry and extinguish on braking. The new
swept-contact forecast is a reusable helper, not yet integrated into route
or combat decisions. Existing flight physics and navigation remain unchanged.
Full test and build acceptance remains pending.

## Review-Log (2026-12-10): Inertial maneuver search foundation

No historical feature IDs change. The new bounded command search simulates
drive, translation, coasting and braking with the shared flight integrator
and swept collision checks. Existing route and combat controllers are not
yet connected. Dedicated regression and full CI acceptance pending.

Timed maneuver sequences and combined translation/rotation are simulated
without a reference path. Command elapsed time is supplied by the caller;
the planner still owns no runtime or persisted state. Live integration
and full CI acceptance remain pending.

Manual point orders in the local asteroid field now execute timed inertial
commands, and their displayed route is the remaining short-term forecast.
The command clock is transient and resets on order replacement, contact or
combat handoff. No new save schema or checkpoint owner; work approaches,
salvage point orders, NPCs and combat retain their previous controllers.
Full regression, arrival and visual acceptance remain pending.

Navigation diagnostics record transient command categories and planning counts.
Forecast samples are retained only for the selected command. Immediate contact
checks remain per tick; longer checks are amortized. No checkpoint additions.
The expanded audit includes stock hull movement profiles and dense fields.

Stalled manual navigation may choose a temporary recovery goal from the
existing visibility search, without tracking its path. Occupied orders
retain the original destination and use a temporary waiting region.
Recovery timers and goals are transient; no checkpoint changes. Concurrent
command-clock diagnostics test CPU scaling without tactical combat.

Fleet navigation capacity target is twenty concurrent ships. The transient
shared planning allowance limits routine searches per simulation tick;
collision emergencies bypass it. The audit rotates actor order to avoid
starvation. Adaptive search reduces heading samples in clear space, while
occupied destinations can hold without repeating full searches. Fleet
combat integration and enforcement of a mode-level ship cap remain pending.

Player mining approach and salvage navigation now use the shared inertial
command runtime. Existing work destinations, scan/extraction state machines,
traffic reviews and collision resolution remain in their current owners.
No persisted fields are introduced. NPC and combat integration remain pending.

Shared NPC field movement now calls InertialNavigationRuntime through
moveFieldShip. Command clocks are transient per physical actor; the
existing saved route target remains the order contract. Traffic escape
and arrival-region ownership stay with the existing traffic layer.
Combat integration and full checkpoint replay validation remain pending.

Native duel movement now delegates powered flight to the common inertial
command runtime. Fleet frames share a routine planning allowance; deliberate
ramming excludes the intended opponent from avoidance, while other obstacles
remain in the forecast. Weapon posture is a preferred heading and equipment
context is supplied to the common integrator. Forecasts suppress tractor
visual observers. Dynamic fleet creation rejects more than twenty ships.
Combat behavior, replay determinism, and performance require validation.

Combat tactical steering no longer follows the geometric asteroid route or
applies the separate predicted hull evasion controller. Tactical cover,
mines and boundary intentions remain inputs. The shared planner owns swept
avoidance, supports continuous combat movement, preserves drone translation
and suppresses tractor observers in all forecasts. Fleet reinforcement joins
are capped at twenty active vessels. Regression workflow covers native combat
and fleet contracts separately from the free-flight matrix.

Offscreen mining and salvage field batches each share a transient six-search
routine allowance per controller update. Immediate predicted contacts bypass
that allowance. Background searches use a compact candidate set with full
fallback on unsafe or stalled forecasts, and a longer routine refresh interval
away from arrival. Physics steps, economic work clocks and mounted-scene
commands are unchanged. Campaign performance and replay require verification.

## Campaign field simulation LOD

The existing field schedulers select visible, warm (committed player destination
or current star-map location), or abstract. Only free NPC movement changes in
abstract fields: the shared route lifecycle advances distance and writes the
same pose and velocity, using the existing traffic clearance check. Full
movement resumes from that pose without spawning a replacement actor. The
worker, resource, depot, detection, combat and checkpoint authorities remain
unchanged. Existing contact and work ticks are retained in this first package;
full background combat also stays native. LOD is derived, not serialized.

Abstract mining fields now consume each existing 250 ms background slot in one
worker pass, and abstract salvage workers consume the existing 200 ms traffic
slice in one pass instead of four. Warm and mounted worker limits remain
unchanged. Salvage debris still advances in 50 ms physics steps. Work cycles,
stock ownership and combat authority are unchanged; coarse timing and handoff
parity are subject to campaign regression. The existing background planning
budget is no longer consulted by free field traffic in this LOD branch.

Remote permanent salvage fields now integrate slow debris once per existing
200 ms slice using the same body solver and cached owner mapping. Fast bodies
fall back to the existing 50 ms integration cadence. The full elapsed slice
is published immediately, with no deferred drift debt at scene entry. Warm,
visible and combat-owned bodies retain their existing integration policy.

## Review-Log (2026-12-11): Raid risk and reactive security

Keine Statusänderung der historischen Feature-IDs. Shared raid assessment and
witness-based security change existing campaign and fleet behavior. Regression
fixtures reflect the new target eligibility; full acceptance and balancing remain
pending. No change to physical flight, resource accounting or checkpoint owners.

Raid threat estimates now resolve installed weapon damage, cadence, shield capacity,
armor, mobility and crew effects through the existing combat profile. No actual
combat statistics or simulation rules change. Balance remains subject to audit.

Pirate hunt destinations now account for remaining live trade legs and viable cargo
prey using shared combat threat estimates. Sector attacks rank opportunity against
intercept distance. Existing travel, regional restrictions, fuel and fleet combat
remain authoritative; no new waypoint or encounter subsystem is introduced.

## Review-Log (2026-12-11): Cinematic camera 2.0 (PR #473)

Keine Statusänderung der historischen Feature-IDs. The existing native combat
cinematic director now supports fleet framing, predictive and size-aware ship
tracking, detail and environment shots, missile-target framing, critical hull
events, distant cuts, optional impact shake and four camera profiles. The
optional replay uses a bounded reusable frame pool. All changes remain in the
shared combat presentation; combat rules, navigation, economy and persistence
are unchanged. Camera regression tests passed in CI 48856883788. Visual
acceptance and the quality gate on the synchronized branch remain pending.

## Review-Log (2026-12-11): Zielverfolgende Minen (PR #481)

**Keine Statusänderung** der 241 historischen Feature-IDs. Alle drei
Minentypen warten nach der Scharfschaltung auf einen Gegner im bisherigen
Aktivierungsradius, beschleunigen zum Ziel und detonieren an Schild oder
Rumpf. Die bisherigen Schadenswerte bleiben unverändert. PvP, Flottenkampf
und lokale NPC-Kämpfe nutzen gemeinsame Minen- und Explosionseffekte.
Der bestehende Kampf-Checkpoint speichert optionale Verfolgungsdaten;
Partikel und Effektuhren bleiben transient. Der Minenregressionstest und
Navigation Audit bestanden in CI 48868922320 bzw. 48868922075. Der
NPC-Renderer behandelt unvollständige beendete Kampfsnapshots wieder
wie zuvor ohne Zerstörungseffekt. Vollständiger erneuter Quality Gate
und visuelle Spielabnahme stehen aus.

## Review-Log (2026-12-11): Triebwerks- und RCS-Darstellung (PR #482)

**Keine Statusänderung** der 241 historischen Feature-IDs. Der gemeinsame
Flugplaner liefert abgeleitete Reisesignale für Haupttriebwerke und seitliche
RCS. Darstellung und Cockpit-Audio verwenden dieselben Schubsignale. Die
physikalische Beschleunigung, Manöverauswahl und Kollisionsberechnung bleiben
unverändert. Der Navigation Audit bestand mit 63 Szenarien ohne unerwartete
Kollisionen oder ungelöste reguläre Ziele; 462 Projekttests bestanden vor der
Synchronisierung mit main. Die erneute vollständige CI und visuelle
Spielabnahme bleiben ausstehend.

## Review-Log (2026-12-12): Taktische Kampf-KI (PR #483)

**Keine Statusänderung** der 241 historischen Feature-IDs. Die gemeinsame
Kampf-KI bewertet Waffenbereitschaft, Zielschilde, Panzerungsseiten,
Schusswinkel, Deckung und kurze Manöverfolgen. Rammen wird gegen die
verfügbare Waffenwirkung abgewogen; Traktorwürfe erhalten aktualisierten
Zielvorhalt und Eigenschiff-Freigabeprüfungen. Bestehende Navigation,
Flugphysik und Schiffswerte bleiben unverändert. Die Kampfsnapshots reichen
die vorhandenen Dauerschubsignale weiter. Optionale taktische Zustände
verbleiben im bestehenden Kampf-Checkpoint. Der Navigationsaudit
48940833261 bestand; Quality Gate 48940833216 meldete 461 bestandene
und drei fehlgeschlagene Tests. Die Breitseitenpassage, sichere
Traktor-Testdaten und diese Dokumentation wurden korrigiert; erneute
Gesamtprüfung und praktische Spielabnahme stehen aus.

### NPC crew and tactical boarding

Existing boarding and crew feature IDs retain their status. NPC crew now derive
from the captain and ship capacity; hook decisions reuse combat forecasts,
crew advantage and repair budget. Actual NPC crew progression and capture of
intact ships remain out of scope. Regression and integrated economy validation
are required before merge.

The shared NPC roster is assigned before combat and rebuilt at hull changes.
A suitable boarding opportunity can now request a bounded standoff approach
using the normal inertial planner; no new flight integrator or duplicate
combat mode is introduced. Feature IDs and capture semantics remain unchanged.

### Manual duel configuration and CI consolidation

The 1vs1 lobby accepts manual loadouts only. FleetCombat retains campaign
presets and the shared NPC crew setup. Existing combat, boarding, mine and
persistence feature IDs retain their status. The CI consolidation removes
redundant automatic checks, not project test coverage or build requirements.

## Review-Log (2026-12-12): Bergungsfeld-Einstieg und Render-Lebenszyklus (PR #488)

**Keine Statusänderung** der 241 historischen Feature-IDs. Bergung, Mining
und native Kampfansichten nutzen dieselben autoritativen Laufzeitdaten
wie zuvor. Die Änderungen reduzieren redundante Snapshot-Berechnungen
und unsichtbare Renderarbeit, begrenzen Beleuchtungsraster und geben
Szenenressourcen beim Verlassen frei. Scanbeschriftungen und Drohnenschilde
bleiben funktional unverändert. Flugphysik, KI, Fracht, Missionsregeln
und Career-Speicherformat erhalten keine neuen Regeln oder Zustandsowner.
Der Chromium-Test bestand den Einstieg in eine spezielle Bergungsmission
und 180 Frames ohne Seitenfehler. Ein Nachweis für die ursprüngliche
Absturzursache auf dem betroffenen Rechner steht weiterhin aus.

## Review-Log (2026-12-12): Salvager III / Kestrel Breaker crash diagnosis

**Keine Statusänderung** der Feature-IDs. Ein zusätzlicher Chromium-Test
prüft den gemeldeten Ablauf über eine frische Karriere, den vorhandenen
Entwickler-Schiffswechsel auf Salvager III, die Auswahl des permanenten
Wrackfeldes Kestrel Breaker und den regulären Flug inklusive Kartenwechsel.
Die schmale Bildschirmfläche orientiert sich am Fehlerbild mit geöffneten
Entwicklerwerkzeugen. Der Test protokolliert die Phasen des Einstiegs.
Keine Änderungen an Grafik, Spiellogik, Speicherformat oder Simulation.

### Reproduzierter Fehler und gezielte Korrektur

Der Browsertest erreichte Kestrel Breaker mit Salvager III und lief ohne
Lichtmodus zehn Sekunden stabil. Nach Aktivierung des Lichtmodus
überschritt der Zugriff auf das Canvas das Zeitlimit von 30 Sekunden.
Der gemeinsame Polygonprojektor verrechnet reine Helligkeitsfilter nun
direkt mit den vorhandenen Flächenfarben, statt jede Polygonfüllung
durch einen Canvas-Filter laufen zu lassen. Geometrie, Rotation, LOD,
Lichtreichweite und Helligkeitsregeln bleiben erhalten. Ein Regressionstest
prüft die Farbwerte und die Wiederherstellung des Canvas-Filters.
Keine Änderungen an Spiellogik, Weltzustand oder Save-Format.

### Ressourcenfreigabe der Sternkarte

Beim Verlassen der Karte werden auch die normalen Hintergrund- und
Körperraster, Schiffsraster und Bildlade-Callbacks freigegeben. Die
3D-Karte gibt zusätzlich Atlas- und Staging-Puffer explizit frei.
Keine Statusänderung der Feature-IDs und keine Änderung an Darstellung,
Kamera, Flugphysik oder Simulation im laufenden Spiel.

### Detaillicht und deterministischer Regressionstest

Große Asteroiden nutzen einen begrenzten Cache für die konstante
Umgebungshelligkeit ihrer vorhandenen Raster. Dynamische Scheinwerfer,
Konturen und Oberflächendetails bleiben erhalten. Die Hintergrundbeleuchtung
überspringt nur vollständig außerhalb des Sichtbereichs liegende Lichtkegel.
Der Kestrel-Test setzt die Ankunft nach dem echten Entwickler-Schiffswechsel
gezielt, damit zufällige Reiseunterbrechungen den Lichttest nicht blockieren.
Er verlangt 120 tatsächlich ausgeführte Frames pro Beleuchtungszustand.
Die frühere reale Anreise hat den Licht-Timeout bereits reproduziert.

### Weitere Filterkosten und Kartenwechsel

Der zweite reproduzierte Licht-Timeout zeigt, dass die Polygonkorrektur
allein nicht genügt. Entfernt werden nun auch reine Helligkeitsfilter
von gecachten Wrackrastern und animierten Wrackeffekten sowie von den
lokalen Schiffsraster-Kopien. Helligkeit und Transparenz bleiben erhalten;
zusätzliche Wrackraster sind auf 8 MiB begrenzt. Die Szenenwechsel-Sperre
verhindert nur doppelte Aufrufe während des ausstehenden Wechsels.
Der Browsertest trennt Umgebung und Scheinwerfer in zwei Prüfphasen.
Keine Statusänderung der Feature-IDs oder Änderung der Spielregeln.

### 13.12.2026 · Bergungskarriere

Rang 4 bündelt Reparatur, Abschleppen und Evakuierung. Auf Rang 5 gibt es
die Rettungskapsel im 6-gegen-6-Gefecht. Die temporären Schiffe verwenden
reguläre Modelle und Ausrüstung, die Sektorbesetzung bleibt erhalten.
Für die bestehenden Feature-IDs ergibt sich keine Statusänderung.

### 13.12.2026 · Reliktjäger

Auf Testrang 6 führt das Signal „Stummes Archiv“ in ein Wrackfeld.
Drei Flugschreiber liefern nacheinander einen Hinweis auf die Sektion,
ihre Position und die Sicherung für eine gefahrlose Extraktion.
Wer früher birgt, riskiert den Verlust des modifizierten Moduls.
Die Aufstiegsbedingung bleibt offen. Der Status bestehender Feature-IDs bleibt gleich.

### 13.12.2026 · Patrouillendienst und sechs Testränge

Alle vier Laufbahnen enden vorläufig bei Rang 6. Die Patrouille trennt freie
Piratenjagd, Notrufe während laufender Verfolgungen, Verdachtskontrollen,
Kopfgelder und den Geleitschutz eines einzelnen Frachters. Die Kriterien für
den Aufstieg bleiben offen. Bestehende Feature-IDs behalten ihren Status.

### 13.12.2026 · Bergbau- und Handelsaufträge

Feldvermessung, Tiefenproben und die Bewirtschaftung mehrerer Konzessionen
nutzen die vorhandenen Scans und Abbauvorgänge. Frachter können Hausmandate
übernehmen, Auskünfte kaufen und Engpässe auf eigene Rechnung beliefern.
Für bestehende Feature-IDs ergibt sich keine Statusänderung.

### 13.12.2026 · Siebter Testrang

Rang 7 ergänzt Erzproben aus zwei Feldern, die Spur einer verschollenen
Expedition, zwei aufeinanderfolgende Versorgungslieferungen und die
Sicherung eines Handelshafens nach einem Piratensieg. Die Kriterien für
den Aufstieg bleiben offen. Bestehende Feature-IDs behalten ihren Status.

## Review-Log (2026-12-13): Enterkampf-Karten und Crew-Porträts (PR #492)

Keine Statusänderung der bestehenden Feature-IDs. Die fünf regulären
Voidbound-Enterkampf-Karten sind in ihrer ursprünglichen Seed-Reihenfolge
verfügbar; die vorhandenen Wrackkarten bleiben explizit auswählbar.
Crew-Porträts und Initialen-Fallback ergänzen die taktische Darstellung.
Die gemeinsame Enterkampf-Engine, Aktionsregeln und Checkpoint-Owner bleiben
unverändert. Die Porträt- und Truppdarstellung liegt in einem eigenen UI-Modul.
Regressionstests prüfen Kartenlayouts, Startpositionen und Crew-Porträts.

## Review-Log (2026-12-13): Direkter Enterkampf im 1-vs-1-Testmodus

Keine Statusänderung der bestehenden Feature-IDs. Ein zusätzlicher Lobby-Button
startet die gemeinsame taktische Enterkampf-Engine mit den Crew-Templates der
beiden ausgewählten Schiffe. Spieler 1 ist steuerbar, Spieler 2 nutzt die
vorhandene Gegner-KI. Rückkehr zur Lobby ohne Career-Nebenwirkungen.

## Review-Log (2026-12-14): Modulare Enterkampf-Decks (PR #497)

Keine Statusänderung der bestehenden Feature-IDs. Die fünf regulären und acht
Wrackkarten behalten IDs, Seed-Reihenfolge und gemeinsame taktische Engine.
Die neuen Deckpläne verwenden modulare Wände, Rohrabschlüsse, Schotts und
richtungsabhängige Deckung. Die Kartenansichten und Regressionstests prüfen
Geometrie, begehbare Verbindungen und Startfelder. Keine neuen Kampfregeln.

### 14.12.2026 · Enter-Schott und Pfeilerdeckung

Reguläre Enterkämpfe erlauben die individuelle Evakuierung im Zweifeldradius.
Die neuen Karten verwenden physische Pfeiler statt abstrakter Deckungskanten.
Bewegung bleibt auf dem Hexraster, direkte Pfeiler-Sichtlinien sind blockiert.
Keine Statusänderung der bestehenden Feature-IDs.

### 14.12.2026 · Rechtwinklige Deckgeometrie

Keine Statusänderung der bestehenden Feature-IDs. Darstellung und taktische
Bewegung verwenden dieselben orthogonalen Wandsegmente; Hexschritte und
Sichtlinien berücksichtigen die tatsächlichen Wand- und Türflächen.

### 14.12.2026 · Einflügelige Türen und Angreiferrolle

Alle 13 Decks verwenden ein einziges Doppelschott am Angriffseinstieg,
einflügelige Innentüren und individuelle Evakuierung nur für Angreifer.
Die lokale Duell-Lobby erlaubt Kartenauswahl und Rollenwechsel. Keine
Statusänderung der Feature-IDs oder zweite taktische Engine.

### 14.12.2026 · Spielerporträts

Alle fünf vorhandenen Porträtplätze werden unterstützt. Die Auswahl
behält ihre bisherigen IDs und den Fehler-Fallback bei fehlenden Bildern.
Keine Statusänderung der Feature-IDs.

## Review-Log (2026-12-15): Optional local Autopilot

New opt-in player flight commands in local fields and native combat; existing
automatic weapons, NPC navigation and star-map travel remain the default.
Manual input never automatically starts cinematic mode. Validation pending.

Audit follow-up: Space remains the existing pause key; B provides manual braking.
The current player fleet owner is resolved explicitly after target/side changes.

## Review-Log (2026-12-16): Fleet PvP AI Bridge und Ollama-Beobachter (PR #503)

Keine Statusänderung der bestehenden Feature-IDs. Die unveränderten
1vs1- und FleetCombat-Testlobbys bleiben separat erreichbar. Die optionale
AI-Bridge beobachtet dieselbe native Kampf-Simulation und erlaubt nur
ausdrücklich freigegebene isolierte Testkonfigurationen. Der externe
Ollama-Beobachter liest ausschliesslich über bestehende Bridge-Leserouten;
er greift nicht in Navigation, Feuersteuerung, Kampftaktik oder Career ein.
Die extrahierte gemeinsame Waffenfreigabe behält Prüfreihenfolge und
Prädikate unverändert. Kein zweiter Kampf- oder Speicherdienst.

## Review-Log (2026-12-16): Ollama-Flottenplaner und Erfahrungsspeicher

Keine Statusänderung der bestehenden Feature-IDs. Ausschliesslich die optionale
AI-Bridge-Testlobby kann nach ausdrücklicher Schreibfreigabe einen
budgetvalidierten Team-B-Entwurf übernehmen. Team A, Kartenwahl und Kampfstart
bleiben beim Benutzer. Vorschauen verwenden native Preis-, Ausrüstungs-,
Besatzungs- und Flugfunktionen. Der externe SQLite-Speicher protokolliert
nachweislich beendete gekennzeichnete Testgefechte, ohne Career-Saves zu ändern.

## Review-Log (2026-12-16): Rumpfausbau I–III

Gemeinsame Grenzen für reguläre Schiffe: I/Mk I–III/ein Minenplatz,
II/Mk I–VI/zwei Minenplätze/Hüllenstruktur, III/Mk I–IX/drei
Minenplätze/Richtungspanzerung. Kampagne, NPC-Ausrüstung, PvP und
Flotten-Budgetvalidierung verwenden die gemeinsame Regelmatrix; keine Kopie
der Kampfsimulation. Ausbauten benutzen existierende Schiffsbilder.
Die spezialisierten Piraten-/Drohnen- und alten Mk-IV-Definitionen bleiben
lesbar. Der neue Preis- und HP-Verlauf ist **vorläufig**. Der ausführbare
Diagnoselauf `node scripts/simulate-ship-upgrades.cjs 1 empty all` ergab
für Seed 900 bei allen Rollen einen Sieg des einzelnen Mk-IV-Schiffs
gegen zwei Mk-I-Schiffe; das gewünschte knappe Gegenresultat ist noch
nicht erreicht. Der Patrol-Lauf mit fünf Karten und zwei Seeds bestätigte
9/10 Siege des einzelnen Mk-IV- und 6/10 Siege des einzelnen Mk-VII-Schiffs.
Mk VI und Mk IX gewannen jeweils 10/10. Die strategische Wirtschaftssimulation
für 90/180/360 Tage bestand ohne unerklärte Ressourcenabweichungen;
integrierte physische Langläufe und weitere Lastvarianten bleiben offen.

## Review-Log (2026-12-18): Schiffswappen

Keine Statusänderung der Vergleichsmatrix. Sojourn-eigener 10×10-Symbolatlas
statt der früheren prozeduralen Piratenzeichen. Feste Fraktionswappen,
persistierte persönliche Kampagnenwahl und getrennte Wappen pro PvP-Team.
Sternkarte, lokale Felder, Rettungsgefecht und nativer Flottenkampf verwenden
denselben gecachten Atlas-Renderer; keine Änderungen an Flug- oder Kampflogik.

## Review-Log (2026-12-18): Zoomskalierung der Schiffswappen

Keine Statusänderung der Feature-IDs. Der gemeinsame Atlas-Renderer skaliert
Wappen proportional zur dargestellten Rumpflänge ohne Pixelgrenzen.
Keine Änderung an Flug-, Kampf- oder Speicherlogik.

## Review-Log (2026-12-18): Integrierter KI-Flottenplaner (PR #505)

**keine Statusänderung** der 241 historischen Feature-IDs. Die optionale
Fleet-PvP-Budgetlobby bietet einen integrierten Planer für Ollama oder
Groq. Der Benutzer aktiviert die Planung explizit; die KI wählt bezahlbare
Schiffsgruppen und kompatible Modulwechsel. Die vorhandenen Preis-,
Ausrüstungs- und Kampfregeln bleiben maßgeblich; der Planer übernimmt nur
Team B, nicht Team A, Kartenwahl oder Kampfstart. Der manuelle WebMCP-
Lesezugriff bleibt ohne Schreibfreigabe unverändert geschützt. Der lokale
Erfahrungsspeicher erfasst abgeschlossene, gekennzeichnete Testgefechte,
aber keine technischen Fehlschläge als Kampferfahrung. Groq-Zugangsdaten
bleiben flüchtig im lokalen Server; kein neuer Career-Save-Zustand.
Die lokale Ollama-Planung wurde bereits im Spiel erprobt, die echte
Groq-Modellantwort mit Benutzer-Key und der vollständige neue CI-Lauf
stehen noch aus.

### Feinabstimmung der Schiffswappen

Reine Darstellung: halbe Symbolgröße, entfernungsabhängige Deckkraft und
normale Texturfilterung im gemeinsamen Renderer. Keine Änderung an
Spielzustand, Speicherformat oder Feature-IDs.

### Zufällige Flottenwappen der Rettungskapsel-Mission

Die beiden temporären Sechserflotten erhalten je ein zufälliges,
unterschiedliches Symbol aus dem vorhandenen Atlas (ohne feste
Fraktionssymbole) und ein kontrastreiches Farbpaar. Die Wappen werden aus
dem vorhandenen Feld-Seed über einen eigenen visuellen Zufallsstrom
abgeleitet; Schiffsauswahl, Ausrüstung und Kampf bleiben unverändert.
Beim Wiederaufbau desselben Feldes bleiben die Wappen identisch. Keine
neue Save-Autorität, Migration oder Feature-ID; gemeinsamer Wappen-Renderer.

### Kapselwache und NPC-Bergung

Rang 5: fünf Angreifer plus ziviler Berger gegen sechs Verteidiger.
Ein Verteidiger bewacht die driftende Kapsel und greift den nahen Berger
an. Nach dem Verlust eines Angreifers priorisiert der freie Verteidiger
den Berger. Die Sonderkoordination ist nur für diese Mission aktiv.
NPCs können freie Signale beanspruchen und die Mission in einer
seedbasierten, vereinfachten Gefechtsauflösung erledigen. Die Übergabe
verwendet den bestehenden Transfer- und Belohnungspfad. Normales
PvP, FleetCombat und Feature-ID-Status bleiben unverändert.

## Review-Log (2026-12-18): Spielervorauswahl im Flottenmodus

**keine Statusänderung** der 241 Feature-IDs. Team A erhält eine optionale,
lokale Vorauswahl aus legalen, energieversorgten Kandidaten mit Bewertung
von Schild- und Hüllenschaden, Reichweite, Feuerwinkeln, Mobilität und
Haltbarkeit. Patrol und Bergung verwenden Variante 03. Die Empfehlung
berücksichtigt den Preis, die gewählte Kartenart und die Grenze von sechs
Schiffen, bleibt editierbar und lässt Team B unverändert. Die Bewertung ist
eine Heuristik, keine Gefechtssimulation; keine Änderung am Kampfsystem.

## Review-Log (2026-12-18): Groq-Fehlerdiagnose

**keine Statusänderung** der Feature-IDs. Anbieterfehler werden mit bereinigter
Meldung angezeigt. JSON-Generierungsfehler erhalten einen begrenzten erneuten
Versuch; bei wiederholtem Modellfehler bleibt eine bereits gültige Flotte
zur normalen Budgetvalidierung erhalten. Keine Änderung der Kampfregeln.

### 2026-12-18 – Fleet AI: immediate validated checkpoints

Fleet lobby publishes each validated Team B revision as READY while planning continues. The session closes on cancellation or launch; the exact published plan ID remains the battle attribution. Groq quota waits and compact prompts affect only external fleet selection. Shared combat, campaign and parity status unchanged. Verification: focused planner test locally; integrated quality gate pending.

## Review-Log (2026-12-18): Notbergung und Bergungskarriere

**keine Statusänderung** der bestehenden Feature-IDs. Notbergung nutzt
den bestehenden Enterkampf mit höchstens drei Crewmitgliedern, Rundenlimit,
bergbaren Schiffskomponenten, optionalen Piraten und Evakuierung. Komponenten
werden nur bei erfolgreicher Sicherung gutgeschrieben. Die Rangfolge der
Bergungsmissionen 3 und 6 wurde getauscht. Die ausgelagerten Feld-, Enter-KI-
und Aktionshelfer ändern keine Spielregeln oder Save-Autoritäten. Kein neues
Save-Schema; visuelle Spielabnahme steht noch aus.

## Review-Log (2026-12-19): Groq-Kontingentplanung

**keine Statusänderung** der Feature-IDs. Die externe Flottenplanung nutzt
das vom Anbieter gemeldete Token-Reset-Intervall und begrenzte, abbrechbare
Warte- und Wiederholungsversuche (höchstens drei Wiederholungen und eine
Stunde pro Warteintervall). Bei erschöpftem Tageskontingent wird die Planung
beendet. Der kompakte Erfahrungskontext reduziert die Promptgröße. Bereits
validierte Flotten bleiben über den vorhandenen Checkpoint-Pfad erhalten;
keine Änderung an Kampflogik, Spielstand oder Save-Schema.

## Review-Log (2026-12-20): Enterkampf-Modelle, Balancing und 1vs1-Lobby (PR #518)

**keine Statusänderung** der bestehenden Feature-IDs. Die gemeinsame
Enterkampf-Engine bleibt maßgeblich für Schiff, Wrack und direktes Testduell.
Die optionale lokale Modellintegration ergänzt Charakter, Waffen und
Animationen; der vorhandene Trooper-Renderer bleibt Fallback. Der aktive
Waffenkatalog umfasst 18 Fern- und neun Nahkampfprofile; vier ausgeblendete
historische Fernkampf-IDs bleiben für alte Ausrüstung auflösbar. Die
Grundtrefferchancen steigen auf 65 Prozent für Fern- und Nahkampf;
Kompaktpistole, Autopistole, Laserpistole und Bordschwert erhalten höhere
Schadenswerte. Rüstungsabzug, Lebenspunkte, Deckung und AP bleiben unverändert.

Der eigene Enterkampf-Unterreiter erlaubt beiden Testtrupps individuelle
Fern-/Nahkampfwaffen und kosmetische Rüstungsfarben, ohne Raumkampf-Loadouts
oder Career-Roster zu verändern. Spieler 2 bleibt KI-gesteuert. Die Lobby-Hülle
und Modusnavigation sind in ein eigenständiges UI-Modul ausgelagert; kein
zweiter Kampfpfad und kein neues Save-Schema. Die vollständige visuelle
Abnahme lokaler Modelle, Animationen und Farben im Spiel steht weiterhin aus.

## Review-Log (2026-12-21): Unterweltruf und Abfangkurse (PR #519)

Bestehender Fraktionsruf je Piratengruppe beeinflusst Zugang zu Unterwelt-Werft
und Schutzbrief (feindlich ab -25) sowie Werftkosten (bis zu 20 % Nachlass).
Tatsächliche größere illegale Verkäufe verbessern den Ruf der bezahlten
Schutzfraktion bzw. des lokalen Piratenmarkts. Kein getrenntes Rufsystem.
Zoll-Fluchtversuche übergeben die Bewegung an vorhandene NPC- und
Spieler-Abfangkurse; bei Erreichen der Abfangreichweite erfolgt die
Frachtbeschlagnahme bzw. beim Spieler eine verschärfte Kontrolle. Bewaffnete
NPC-Schmuggler können bei ausreichender Aggression, Rumpfzustand und
realer relativer Kampfstärke einen echten Kampf beginnen; normale Frachter
werden nicht automatisch als Feinde eingestuft. Kein künstlicher Rumpfschaden
durch Zollentscheidungen. Die Langzeitsimulation bindet den regionalen
Schmuggelpreisdruck und denselben Abfangdienst ein. Abfangkurse sind wie zuvor
transient; Bei regulärer Kampfauflösung werden Flucht und Aufgabe/Enterergebnis der
ursprünglichen Zollgegner berücksichtigt; zerstörte Schiffe werden weiter
über den bestehenden Verlust-/Wrackpfad abgewickelt. CI und Langzeitbalance bleiben
bis zur tatsächlichen Abnahme offen. Keine vorzeitige Paritätshochstufung.

## Review-Log (2026-12-22) Raumkampf Paket 1 (PR #520)

Keine Statusänderung. Bei erfolgreicher Flucht bleibt die Fracht erhalten.
Gegenseitige Zerstörung gilt auch bei gekoppelten Schiffen als Unentschieden.
Der gemeinsame Flottenstart ordnet Schiffe nach Feindschaften und unterstützt
sechs Duelle pro regulärer Seite. Im Zuschauermodus läuft die Flottenuhr
nach dem Ausfall des ersten Paars weiter. HUD und Antriebston folgen einem
aktiven Paar. Die Kamera erkennt Minendetonationen bei vollem Logfenster.
Die historischen Flugreferenzen bleiben unverändert.

## Review-Log (2026-12-22) Raumkampf Paket 2

Keine Statusänderung. Beim Zielwechsel bleiben abgefeuerte Projektile,
Minen und freigegebene Würfe im Flottengefecht ihrem Ursprung zugeordnet.
Kamera und Effekte lesen dieselben Treffer. Duell und Budgetmodus verwenden
den vorhandenen Bildzustand für die Anzeige. Die drei Testmodi verarbeiten
lange Frames in höchstens drei Schritten zu maximal 80 ms. Die Kampagnenuhr
bleibt unverändert. Die visuelle Abnahme steht aus.

## Review-Log (2026-12-22) Raumkampf Paket 3

Keine Statusänderung. Bei kombinierter Bug- und Seitenbewaffnung fließen
Seitenreichweite und Zielbewegung in den Anflug ein. Die KI löst eine
erfolglose Passage nach zwölf Sekunden ohne nennenswerten Schaden am
Ziel und kann bei freier Schussbahn seitlich neu ansetzen. Verfolgung
und Rammziel nutzen dieselbe begrenzte Vorhersage. Manuelle Steuerung,
Schadenswerte, Energieversorgung und die Abwicklung von Rammkontakten
bleiben unverändert. Messreihe und Grenzen stehen im Flugarchitekturprotokoll.

## Review-Log (2026-12-22) Kinomodus in PR #522

Keine Statusänderung. Kamera und Effekte verarbeiten neu eingetroffene
Treffer anhand ihrer Seriennummer. Das laufende Gefecht zeichnet weiterhin
jedes Bild. Verdeckte HUD-Elemente werden während der laufenden Kinosequenz
übersprungen und beim nächsten regulären Bild wieder aktualisiert.
Kamerawechsel, Zeitlupe und Simulation bleiben unverändert.

## Review-Log (2026-12-22) Raumkampf Paket 4

Keine Statusänderung. Live zeigt reguläre Einstellungen ohne Ereignisschnitte.
Kinoregie ergänzt vorausschauende Einstellungen. Kinoregie mit Zeitlupe
nutzt dafür den vorhandenen begrenzten Bildpuffer. Die Simulation läuft
auch während einer Wiederholung weiter. Manuell gewählte Schiffe behalten
Vorrang. Visuelle Abnahme und Frametimes auf dem Zielgerät bleiben offen.

## Review-Log (2026-12-22) Raumkampf Paket 5

Die gemeinsame Gefechtsansicht zeigt Treffer, Lecks an Antrieb und Traktor,
Sekundärexplosionen und kurze Funktexte. Räumliche Trefferklänge folgen dem
Bild. Im Kinomodus folgt der Antrieb dem Schiff nahe der Bildmitte. Keine
Änderung an Schadenswerten, Wracks oder Flugsteuerung. Sicht- und Hörprobe
auf dem Zielgerät offen.

### Raumkampf Paket 5, Nachbesserung

Bei intakter Stromversorgung können die Manövrierdüsen nach Ausfall des Hauptantriebs
steuern und bremsen. Die manuelle Kamera folgt dem gesteuerten Schiff. Minen prüfen
bewegte Asteroiden. Traktorwürfe behalten das Aussehen der Nutzlast und melden
blockierte Wurfbahnen. Bordfunk und offener Kanal reagieren auf Gefechtsereignisse.
Die Hörprobe und die Bildrate mit zwölf bewaffneten Schiffen bleiben offen.

### Nahscan, Abbau und Bergung bewegter Ziele

Review nach 823f04c, keine Statusänderung. Der Spielerautopilot gleicht
die Drift beim Anflug auf Asteroiden und schnelle Wracks aus. Der Nahscan
folgt dem Asteroiden auch nach dem Stabilisieren. Außer Reichweite ruhen
Messung und Abbau. Die Tests prüfen die Materialgewinnung an beiden Zielen
und einen Vorbeiflug am Bergungscontainer. Ertrag, Scanzeit, manuelle
Steuerung und NPC-Auftragswahl bleiben unverändert.

## Review-Log (2026-12-24): Hardpoint-Kalibrierung (PR #526)

**keine Statusänderung**. Die Positionen bestehender Triebwerke, RCS-Düsen
und Scheinwerfer wurden für sechs Spielerschiffe kalibriert. IDs, Anzahl
und Ausrüstung bleiben unverändert. Der Katalogtest prüft die Positionen
relativ zur Sprite-Geometrie statt anhand starrer Pixelgrenzen.

## Review-Log (2026-12-26): NPC-Flugrichtung und Umgebungspartikel

Keine Statusänderung. Lang andauernder Rückwärtsflug auf gewöhnlichen
NPC-Routen wird mit der bestehenden Vorwärtsflug-Policy korrigiert.
Die lokalen Felder und die native Gefechtsansicht verwenden eine gemeinsame
visuelle Staubschicht mit langsamen Verwirbelungen, Schubverdrängung und
abklingenden Staubspuren. Keine Änderungen an Sichtregeln, Ressourcen,
Kollisionen oder Speicherformat. Die optische Abnahme im Spiel bleibt offen.

Die Staubspur am Wolkenrand reicht höchstens 60 m in den freien Raum
(eine Patrouillenschiffslänge). Die Dichte nimmt räumlich ab; die bisherige
zeitliche Auflösung und die Verwirbelungen innerhalb der Wolke bleiben
erhalten. Keine Statusänderung.

## Review-Log (2026-12-26): Kampftreffer-Samples

Keine Statusänderung. Schild- und Hüllentreffer verwenden die vom Spieler
bereitgestellten OGG-Dateien. Die gemeinsame Audioinstanz lädt und dekodiert
sie beim Freischalten einmalig. Treffererkennung, räumliche Wiedergabe,
Lautstärke, Effekte bei Zerstörung und Kampfsimulation bleiben unverändert.
Eine Hörprobe im Spiel steht noch aus.

## Review-Log (2026-12-27): Taktische Abstandskontrolle und RCS

Keine Statusänderung. Native Kampfakteure verwenden dieselbe bestehende
Navigation zur Bewertung von Rückwärts-, Seiten-, Vorbeiflug- und
Vorwärtsmanövern sowie Stoppen. Eigene und gegnerische Schussfenster werden
an prognostizierten Posen bewertet. Flucht behält den Kartenausgang.
RCS-Translationsbeschleunigung von 40 auf 60 Prozent geändert; Arbeits-
und Notfallparameter bleiben erhalten. Minen folgen der tatsächlichen
Fluchtbewegung. Keine zweite Physik oder neue Speicherautorität.

## Review-Log (2026-12-29): Performance-Optimierung (PR #533)

Keine Statusänderung. Die gemeinsame Flugplanung vermeidet wiederholte
Kandidatenprognosen und unnötige Kopien des Anzeige-Flugpfads. Die taktische
KI verwendet dieselben Gegnerprognosen und unabhängige Waffenbewertungen.
Statische Hüllenspuren, Staubprojektionen und Schiffsgeometrie werden
zwischengespeichert, animierte Feuerstellen bleiben vollständig erhalten.
Die bestehende Flugphysik, Kollisionsregeln, Schadenswerte und Save-Daten
bleiben unverändert. Die Kandidatenerzeugung und Sprite-Geometrie sind
getrennte Zuständigkeiten innerhalb des gemeinsamen Pfads. Der letzte
CI-Testlauf bestand 505 Tests; die beiden Architekturprüfungen werden nach
dieser Aufteilung und Dokumentation erneut ausgeführt. Eine FPS-Messung
auf Zielhardware sowie die visuelle Abnahme stehen noch aus.

## Review-Log (2026-12-29): Schadensrauch und Hüllentreffer-Variation (PR #532)

Keine Statusänderung. Raumkampf und lokale Karten teilen die prozedurale
Rauchtextur und die transformierte Sichtbarkeitsprüfung mit dem Staub.
Unsichtbare Rauch-Wisps werden nicht gezeichnet, altern und driften jedoch
weiter. Partikelzahl, Lebensdauer, Reihenfolge und Textur bleiben unverändert;
alte Hüllenspuren werden nur bei einer Emission erneut projiziert. Die
Flugplanung, Gegnerprognosen, Staubprojektionen und Geometrie-Caches aus
PR #533 bleiben erhalten. Nur Hüllentreffer erhalten die zusätzliche
Klangvariation; die OGG-Dateien werden weiterhin einmal dekodiert. Keine
Änderung an Gameplay oder Save-Schema. Visuelle Abnahme, Hörprobe und
FPS-Messung auf Zielhardware stehen aus.

## Review-Log (2026-12-30): Crew-Funk im Raumkampf

Keine Statusänderung. Das gemeinsame Funkfenster im PvP, FleetCombat und den
eingebetteten Kampfkarten verwendet die vorhandenen Crewmitglieder und
Stationszuweisungen, fünf individuelle Textvarianten pro Ereignis, ein
Porträt mit Platzhalter und ein animiertes Signal. Schildtreffer werden nur
bei nachgewiesenen Waffentreffern als Beschuss gemeldet, Kollisionen und
Minentreffer erhalten eigene Meldungen. Anzeige, Frequenzband und
Cooldowns des Funks ändern keine Kampfparameter, Ausrüstung oder Spielstände.

## Review-Log (2026-12-30): Eingrenzung Traktor und direkter Kampffunk

Keine Statusänderung. Der gemeinsame Traktorwurf akzeptiert nur kleine
nicht bergbare Trümmer und ressourcenfreie Debris-Körper. Bergungsziele
bleiben im Feld, auch wenn sie klein sind; eigene scharfe Minen bleiben
unverändert. Funk beschränkt sich auf das primäre Gefecht, mit eigener
Anzeige links und Gegner rechts. Die Charaktererstellung ersetzt sichtbare
Porträtbeschriftungen durch editierbare Namensvorschläge im bestehenden
Profilformular. Kein neues Speicherfeld.

## Review-Log (2026-12-30): Startschiff, Frachtersprites und wiederkehrende Kapitäne (PR #537)

Keine Statusänderung der Legacy-Matrix. Die neuen Spieler-Sprites behalten
ihre eigenen Hardpoints. Das unbewaffnete Allrounder-Startschiff hat weder
Waffen- noch Minenausrüstung; die Kampf- und Werfttests unterscheiden
Startschiff und reguläre Kampfrümpfe. Die nicht gewählten Charaktere
erscheinen in einer neuen Karriere als vier individuelle NPCs, mit
eigenen Startplaneten, regulären Marktaufträgen, realen Werftflügen und
festen bevorzugten Schiffen. Bestehende NPC- und Save-Systeme bleiben
die Autorität für Identität, Beruf, Ausrüstung und Fortschritt; bestehende
Karrieren und Simulationslabore werden nicht automatisch neu bevölkert.
Die Spielstand-, Berufswechsel- und Werftkaufregressionen prüfen die
persistente Grundlage für spätere erzählerische Begegnungen.

## Review-Log (2026-12-30): Zielnachführung beim Rammen

Keine Statusänderung. Im bestehenden gemeinsamen Raumkampfpfad
wird der Endanflug mit der gemessenen Gegnertranslation genauer
nachgeführt. Der gemeinsame Manöverplan aktualisiert einen gebundenen
Rammkurs im Nahbereich häufiger; die endliche Boostreserve wird
abhängig von Geschwindigkeit und verbleibender Ladung erst später
freigegeben. Hindernisse, physische Kontaktgeometrie, Ramm-Schaden,
Abbruch bei blockiertem Kurs und Rückzugsregeln bleiben unverändert.
Der neue Regressionstest vergleicht definierte Endanflüge auf driftende
und unabhängig rotierende Ziele. Kein zusätzliches Speicherfeld.

## Review-Log (2026-12-31): Waffenlabor 04

Keine Änderung der Legacy-Matrix. Die ausgewählte Variante B ersetzt
Schuss, Schild- und Rumpftreffer von Pulse Laser, Front Repeater, Flux
Projector, Plasma Battery, Ion Laser und Railgun im gemeinsamen nativen
Kampf-Renderer. Ion Cannon, Autocannon und beide Raketen behalten ihre
vorherigen Animationen. Die bestehenden Waffenprofile, Trefferzeiten,
Schadenswerte, Projektilphysik und Save-Schnittstellen bleiben unverändert.
