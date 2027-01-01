# Career-Persistenz: sichere Grundlage (Issue #300, PR 3)

## Tutorial-Entlassung und Kessler

Neue Tutorial-Karrieren beginnen an der Gefängnisstation. Die Seitenposition,
der Name, das gewählte Porträt und der Beruf werden im vorhandenen
CampaignProgress gespeichert. Der letzte Dialog legt Kessler über das
bestehende Crew-Hire-Gateway an. Der Aktionsbeleg verhindert Wiederholung.
Beim Hauptspiel-Neustart wird Kessler direkt angelegt. Bestehende Karrieren
werden nicht nachträglich verändert. Der Crew-Checkpoint speichert ihn wie
jedes andere Crewmitglied; sein Anteil ist null und die Entlassung wird
vom Roster anhand seiner festen ID abgelehnt. Keine neue Save-Version.
Die Nachricht bleibt inhaltlich offen.

## Allrounder-Startschiff

Neue Karrieren erhalten die statische ID `allrounder-30m-light-01` und die regulären
Besitz-, Ausrüstungs- und Betriebszustände; keine neue Speicherautorität oder
Save-Version. Bestehende Karrieren behalten ihre bisherige Starter-ID
(`salvage-100m-player-01` bzw. `salvage-100m-variant-01`). Der Starter wird nicht
als zusätzliches Schiff an alte Karrieren verkauft. Seine Fähigkeiten, Bewegungswerte
und Piraten-Zielausnahme werden aus der statischen Rolle abgeleitet. Der Allrounder
hat keine Kampfwaffen oder Minen und kann keinen Angriff einleiten.

## Spieler-Miner: Sprite-Aktualisierung

Die vorhandenen Rumpf-IDs `miner-80m-player-01` und `miner-80m-player-02`
bleiben unverändert. `miner-80m-player-03` ist ein zusätzlicher kaufbarer
Spielerrumpf mit derselben Miner-Klassenkonfiguration. Die Sprite- und
Hardpoint-Daten sind statisch; Save-Version und Besitz-/Ausrüstungszustände
bleiben unverändert.

### Schmuggel und Zoll (2026-12-21)

Das optionale Boolean-Feld `hiddenHoldIntelDeferred` wird im bestehenden
Player-Society-Checkpoint gespeichert und validiert. Alte Spielstände ohne
Feld bleiben gültig. Ein Aufschub verändert weder Credits noch den
Freischaltstatus. Das Pflichtfenster einer gespeicherten Zollkontrolle wird
beim Controller-Tick wiederhergestellt. Verdachtsabbau nutzt ausschließlich
den vorhandenen Wirtschaftstageswechsel; kein zusätzlicher Zeit-Owner.
Beim Wiederanbinden des Career-Controllers bleibt der bestehende Kommissions-
Callback erhalten und erhält den Schmuggel-Verkaufsbeobachter erneut.
Der optionale Standortdruck im selben Society-Checkpoint speichert nur
Kriminalität und Aufmerksamkeit (je 0–100), nicht abgeleitete Marktpreise.
Beim Neuaufbau des Controllers wird die bestehende Marktpreisfunktion erneut
an diesen Zustand gebunden; alte Checkpoints ohne Standortdruck bleiben gültig.

Der Unterweltzugang und Werftpreis lesen den bestehenden gespeicherten
Fraktionsruf; nach Career-Restore bindet der Controller dieselbe Rufinstanz.
Die beiden konkreten Piratengruppen werden als feste IDs im vorhandenen
Fraktionsrufregister geführt. Ältere Checkpoints mit dem allgemeinen
Korsarenruf erben dessen Wert einmalig für beide Gruppen; anschließend bleiben
sie unabhängig. Die Zoll-Verfolgung nutzt die bereits transienten Engagement-Chase-Records.
Beim Laden verwaiste Bewegungsaufträge werden wie andere Verfolgungen
freigegeben; ein noch nicht aufgelöster Zoll-Abfangkurs wird derzeit nicht
fortgesetzt. Bereits gebuchter Verdacht, Ruf, Frachtraum und Strafen bleiben
unverändert gespeichert. Keine neue Save-Version.

## 3D-Enterkampf – flüchtige Präsentation

Die 3D-Szene und ihre Animationswarteschlange sind reine Darstellung.
Bewegungs- und Angriffsereignisse werden nicht gespeichert; RNG, AP, HP,
Karten-IDs und Checkpoint-Schema bleiben unverändert. Beim Laden wird die
Szene aus dem autoritativen Snapshot neu aufgebaut. Lokale GLB-Dateien
werden nicht in Career-Saves geschrieben. Keine Save-Migration erforderlich.

## Enterkampf-Karten und Porträts (PR #492)

Neue Begegnungen verwenden die fünf regulären Voidbound-Karten in der
ursprünglichen Seed-Reihenfolge. Aktive gespeicherte Begegnungen behalten
ihre gespeicherte Karte und Einheitenpositionen; die expliziten Wrackkarten
bleiben weiterhin auswählbar. Bestehende Karten-IDs bleiben gültig.

Die optionale `portraitAssetUrl` wird aus den vorhandenen Crew- und
Spielerprofilen beziehungsweise statischen Asset-IDs abgeleitet. Beim Restore
aktiver Begegnungen wird sie aus den passenden Einheitentemplates neu
zugeordnet. Ältere Einheiten ohne Porträt bleiben gültig; fehlende Bilder
werden durch Initialen ersetzt. Die Porträtanzeige ist keine zusätzliche
Gameplay-Autorität. Bestehende Checkpoint-Owner und Save-Version bleiben
unverändert; keine Migration erforderlich. Die erweiterten Boarding-Tests
prüfen Kartenwahl, Layout, Startpositionen und Weitergabe der Crew-Porträts.

## Menü-Soundtrack (PR #490)

**Keine Änderung am Career-Save:** Der gemeinsame Menü-Musikplayer, seine
Wiedergabeposition und die Lautstärke während der Überblendung sind flüchtige
Audiozustände. Beim Start einer Kampagne oder eines Testgefechts wird die
Menü-Musik ausgeblendet; bei der Rückkehr wird sie wieder aktiviert.
Die optionale lokale OGG-Datei ist kein Bestandteil des Career-Snapshots.
Bestehende Checkpoint-Adapter, Save-Version, Audioeinstellungen und
Gameplay-Zustandsautoritäten bleiben unverändert. Keine Migration und
kein neuer Domain-Owner erforderlich.

## Bergungsfeld-Einstieg und Render-Lebenszyklus (PR #488)

Die neuen direkten Lesezugriffe auf Schiffspose, Schild und Hülle verwenden
denselben vorhandenen lokalen Bergungsdienst wie der vollständige Snapshot.
Sie vermeiden die wiederholte Berechnung der Komponenten-Bergungschancen
bei reinen Positions-, Kontakt- und Audioabfragen. Der vollständige
Snapshot und die bestehenden Checkpoint-Adapter bleiben erhalten.
Ressourcenbestände, Fracht, Missionsstatus, NPC-Identitäten sowie
Schiffs- und Feldzustände behalten ihre bisherigen Zustandsautoritäten.

Canvas-Puffer, Bildlade-Callbacks, Sichtbarkeitsfilter und Lichttexturen
sind flüchtige Darstellungsdaten. Sie werden bei Szenenwechsel freigegeben
beziehungsweise aus den vorhandenen Zuständen neu aufgebaut. Keine neue
Save-Version, Migration, persistente Eigenschaft oder Domainautorität.
Der Chromium-Regressionstest prüft die Annahme einer Bergungsmission,
den tatsächlichen Szeneneinstieg und 180 Simulationsframes; die
bestehenden Career-Speicher- und Wiederanlauftests bleiben aktiv.

## Spielersalvager II und III (PR #477)

Die vorhandene ID `salvage-100m-player-02` bleibt unverändert. Die neue
ID `salvage-100m-player-03` ist ausschließlich im statischen Spielerkatalog
registriert; der bestehende Besitz- und Ausrüstungscheckpoint kann sie
über die gemeinsame Schiffsregistrierung auflösen. Starter-ID, NPC-Katalog,
Klassenwerte, Fracht, Ausrüstungs-Slot-IDs und gespeicherte HP bleiben
unverändert. Bestehende Spielstände erhalten keinen zusätzlichen Besitz.
Die neue Sprite- und Hardpoint-Geometrie wird beim Laden aus den aktuellen
Definitionen abgeleitet; gespeicherte Posen bleiben erhalten, können jedoch
bei der nächsten Kontaktauflösung korrigiert werden. Bestehende Traktor-,
Greifhaken- und Sammelpunkt-IDs bleiben auflösbar. Keine neue Save-Version,
Migration, persistente Eigenschaft oder zusätzliche Zustandsautorität.
Katalog-, Hardpoint- und Editor-Regressionen prüfen die neuen Definitionen.

## Dynamische Detailkarten-Beleuchtung (PR #474)

**Keine Änderung am Career-Save-Schema:** Scheinwerfer-Hardpoints sind
statische, optionale Asset-Daten. Position, Richtung, Reichweite und
Lichtparameter werden aus der aktuellen Schiffsdefinition und der
gerenderten Pose abgeleitet. Bestehende Schiffs- und Hardpoint-IDs für
Gameplay, Waffen, Ressourcen und Sammelpunkte bleiben unverändert.

Der globale Beleuchtungsschalter, die Umgebungshelligkeit und die
Scheinwerfereinstellung sind browserlokale Grafikpräferenzen unter
`sojourn.detail-lighting.v1`, unabhängig vom Career-Snapshot. Ohne
gespeicherten Schalter bleibt die klassische Darstellung aktiv.
Die Lichtquellen pro Frame, gecachte Lichttexturen und das Nachleuchten
von RCS und Triebwerken sind flüchtige Darstellungsdaten. Sie werden
nicht als Spielzustand gespeichert und beim Rendern neu abgeleitet.

Schubsignale, Audio, Flugphysik, Kollisionen, Schadensberechnung,
Sensoren, Wirtschaft und bestehende Checkpoint-Adapter bleiben
unverändert. Kein neuer Domain-Owner, keine Save-Version und keine
Migration erforderlich. Regressionstests decken Hardpoint-Geometrie,
Lichtabfall, Nachleuchten und das vollständige Umgehen der neuen
Lichtberechnung im klassischen Modus ab.

## Schiffsgeometrie und Hardpoint-Kalibrierung (PR #470)

**Keine neue Save-Version oder zusätzliche Zustandsautorität:** Sichtbare
Asset-Breite, Pivot, Rumpfellipse, Schildellipse und Sammelpunkte sind
statische Schiffsdefinitionen. Kollisionsmasse und Weltkoordinaten werden
daraus abgeleitet und nicht als zusätzliche Career-Daten gespeichert.
Schiffs-, Ausrüstungs- und Ressourcen-IDs sowie Fracht und HP bleiben
unverändert. Der Combat-Checkpoint speichert den laufenden Actor-Zustand
ohne Setup; beim Restore werden Waffenpositionen und Kontaktgeometrie
aus den aktuellen Definitionen rekonstruiert. Bestehende Posen werden
nicht absichtlich versetzt, können aber bei der nächsten Kontaktauflösung
wegen der korrigierten physischen Größe auseinander bewegt werden.
Ein älterer Erzbrocken mit einer Traktor-Hardpoint-ID kann weiterhin
seinen bisherigen Zielpunkt auflösen; neue Brocken referenzieren
Sammelpunkte. Die vorhandenen Mengen- und Ressourcenautoritäten bleiben
unverändert. Die Sternkarten- und Debug-Skalierung ist reine Darstellung.
Regressionstests prüfen die Unabhängigkeit von Schild und Rumpf,
die gemeinsame metrische Projektion, die Kompatibilität alter Ziel-IDs
und die sichtbaren PNG-Breiten.

## Kontinuierliche Triebwerks- und RCS-Effekte (PR #465)

**Keine Speicheränderung:** Die gemeinsame Schubglättung für Rendering und
Audio hält ausschließlich flüchtige Darstellungswerte pro Schiff beziehungsweise
Audioinstanz im Arbeitsspeicher. Die 250-ms-Nachlaufzeit wird aus den vorhandenen
Schubsignalen abgeleitet und nicht in Career-Snapshots übernommen.
Beim Neustart beginnt die Darstellung ohne gehaltenen Schub.
Physikalische Position, Geschwindigkeit, Manöversteuerung und die vorhandenen
Combat- und Field-Checkpoint-Adapter bleiben unverändert.
Keine neue Save-Version, Migration oder zusätzliche Gameplay-Autorität.
Regressionstests prüfen kontinuierliche Effekte, kurze Signalunterbrechungen,
Richtungswechsel, einzelne Standimpulse und die Trennung der Schiffe.

## Überlappungsfreie Asteroidenfelder

Die zusätzliche Platzierungskorrektur verwendet einen unabhängigen Seed-
Zufallsstrom, damit IDs, Ressourcen, Masse, Anzahl und ursprüngliche
Driftwerte unverändert bleiben. Neue Felder erhalten getrennte Startpositionen.
Wiederhergestellte Posen werden nicht neu erzeugt; laufende Kontaktkorrekturen
arbeiten auf den bestehenden physischen Körpern. Die äußere Kontaktkontur
wird aus der stabilen Asteroiden-ID abgeleitet und nur im Arbeitsspeicher
gecacht. Schild- und Projektilkontaktprofile bleiben unverändert.
Keine neue Save-Version oder zusätzliche Zustandsautorität.

## Drohnenzielwahl, Trefferdarstellung und Kollisionsschaden (PR #456)

**Keine Änderung am Save-Schema:** Die auswählbare Hauptdrohne verwendet
die bereits registrierte NPC-ID und die vorhandene lokale Drohnenpose.
Zielauswahl und Kampfbeitritt nutzen die bestehenden Szenen- und
Engagement-Owner. Es wird kein zusätzlicher Combat-Actor gespeichert.
Minenzoom, Schwebebewegung und die Trennung von Schild- und Hülleneffekten
sind reine Darstellung aus bestehenden Snapshots und Laufzeitdaten.

Das Masseverhältnis eines Asteroiden zum Schiff ist ein flüchtiger Wert
des Kontaktresultats und wird aus den vorhandenen Körpermassen berechnet.
Die gemeinsame Schadensformel erzeugt keine neue Zustandsautorität.
Schild-HP, Hüllen-HP und Hüllenmarken verbleiben bei den bisherigen
Local-Space-, Combat- und Ship-Operating-Ownern; bestehende Checkpoint-
und Rückkehradapter bleiben unverändert. NPCs außerhalb aktiver Gefechte
behalten ihre bisherige Kontaktbehandlung ohne Kollisionsschaden.
Keine neue Save-Version oder Migration. Regressionstests prüfen die
Massenskalierung, die lokale und native Schildschadensparität sowie
Drohnenauswahl, Minenzoom und Schildtreffereffekte.

## Mehrfachauswahl bei der Materialbergung (PR #449)

**Keine Speicheränderung:** Die ausgewählten Material-IDs und die Reihenfolge
der laufenden Bergung sind flüchtige Zustände der lokalen Bergungsszene.
Nach einem Szenenwechsel oder Neustart sind wieder alle verfügbaren
Materialien vorausgewählt. Bereits geborgene Mengen und verbleibende
Wrackreserven nutzen weiterhin die bestehenden Fracht-, Wirtschafts- und
Feldautoritäten; es werden keine zusätzlichen Bestände angelegt.
Die vorhandenen Boarding-Ergebnisse, verbleibenden Verteidiger und
Crew-Verletzungen bleiben unverändert gespeichert. Ungesicherte Decks
blockieren nur die separate Extraktion besonderer Schiffsmodule, nicht
die externe Materialbergung. Keine neue Save-Version oder Domainautorität.
Die Regressionstests prüfen Materialentnahme nach einer Niederlage,
abgewählte Ressourcen und die weiterhin gesperrte Komponentenbergung.

## NPC-Sammelfracht und Zusatzhandel

Der bestehende NPC-Autonomiezustand enthält optional eine Lieferabsicht
(Ziel-ID und Ressourcen-IDs) und die ursprüngliche Verkaufsressource einer
Zusatzhandelsfahrt. Der bestehende Career-NPC-Checkpoint kopiert diese
JSON-Felder mit und validiert die Ziel-ID und Ressourcen-IDs beim Restore.
Ältere Saves ohne diese optionalen Felder bleiben gültig. Die Ladungsplanung
selbst wird beim zeitgesteuerten Einkauf aus lokalen Beständen und
persönlichem Marktgedächtnis neu berechnet. Keine neue Save-Version oder
zusätzlicher Zustandsbesitzer. Die ausgelagerten Module für Markttransaktionen
und Ladephasen arbeiten weiterhin ausschließlich auf diesen vorhandenen
Autoritäten. Die Routenbewertung verwendet die bestehende
persönlichkeitsabhängige Distanzgewichtung ohne zusätzlichen Distanzteiler.

## Kinomodus im gemeinsamen Kampf-Renderer (PR #439)

**Keine Speicheränderung:** Die Cinematic View liest ausschließlich die
vorhandenen Combat-Snapshots und Ereignisprotokolle. Kameraposition,
Regieprioritäten, Zielauswahl, Drehung und Wechselintervalle sind flüchtige
UI-Daten. Der ursprüngliche Kamerazustand wird beim Verlassen wiederhergestellt.
Die optionale Zeitlupenwiederholung hält nur einen begrenzten Bildpuffer im
Arbeitsspeicher; die autoritative Kampfsimulation läuft unverändert weiter.
Kampf-Checkpoint, Career-Save-Schema und Save-Version bleiben unverändert.
Es entstehen keine neuen Domainmodule oder persistenten Zustandsbesitzer.
Nach einem Neustart beginnt die Ansicht im normalen Modus.
Die Kamera-Regression prüft Zustandsrestauration und Ereignispriorisierung.

## Schildregeneration außerhalb aktiver Gefechte (PR #438)

Keine Speicheränderung. Der native Kampfzustand bleibt die Autorität für
Schild-HP während eines Gefechts. Die lokalen Schiffssysteme unterdrücken
Regeneration bei aktiver Kampfautorität; Schildtreffereffekte altern weiter.
Der bestehende Rückkehradapter übernimmt den aktuellen Schildzustand.
Die bisherige Regenerationsrate und Ingenieurboni bleiben unverändert.
Der Kampfstatus wird aus den vorhandenen Laufzeitdiensten abgeleitet;
kein zusätzlicher Checkpoint, keine neue Speicherkennung oder Version.

## Ortsgebundene Hüllenschäden (PR #437)

Hüllenschadensmarken sind optionale JSON-Daten in der bestehenden
Schiffsbetriebsautorität und in aktiven Combat-Actors. Der bestehende
Career-Schiffscheckpoint übernimmt die Marken pro Schiffs-ID; ältere
Datensätze ohne Marken bleiben gültig. Positionen liegen in Schiffsachsen.
Waffentreffer speichern optional die lokale Herkunftsposition (`weaponSource`).
Daraus und aus der stabilen Treffer-ID wird die 50/30/20-Tiefenverteilung
im erlaubten Schiffsdrittel und in der beschossenen Hälfte rekonstruiert.
Die Alpha-Maske ist statische Asset-Information und wird nicht gespeichert.
Reparaturen reduzieren beziehungsweise entfernen die Marken. Lokale
Mining-, Patrol- und Salvage-Systeme übernehmen die gespeicherten Marken
und melden Hüllenschäden zurück. Feuer-, Rauch- und Trümmerpartikel sind
rein transient und werden aus den Marken neu abgeleitet. Dauerhafte
NPC-Marken über getrennte Gefechte hinweg sind nicht Bestandteil dieses
Adapters. Keine neue Checkpoint-Version oder zusätzliche State-Autorität.

## Spielerschiffkatalog (PR #423)

Die experimentelle gemeinsame Zoomgrenze und Beleuchtungsauflösung sind
reine Darstellung; keine neuen Career-Speicherfelder oder State-Owner.

Die Verfügbarkeit eines Rumpfs ist statische Kataloginformation, kein neuer
persistenter Zustand. Die acht neuen Spielerrümpfe erhalten stabile IDs; die
28 regulären NPC-Rümpfe und Spezialrümpfe behalten ihre bisherigen IDs.
Neue Karrieren starten mit `salvage-100m-player-01`. Bestehende Karrieren
mit `salvage-100m-variant-01` behalten ihren ursprünglichen Starter und
bereits gespeicherte Besitz-, Ausrüstungs- und Betriebsdaten. Der vorhandene
Ownership-Checkpoint validiert weiterhin alle registrierten IDs beim Restore;
nur neue Käufe werden auf den Spielerkatalog begrenzt. Abgelehnte Käufe
verändern weder Credits noch Besitz. NPC-Erzeugung nutzt dieselbe statische
Verfügbarkeitsquelle, bei unveränderter Reihenfolge und Rollenzuordnung.
Die Klassenstandardwerte bleiben numerisch unverändert. Kein neuer
State-Owner, kein zusätzliches Speicherfeld, keine Save-Schema-Änderung.
Die Regressionstests für Katalog, Werftkäufe und Ownership-Restore decken
diese Regeln ab.

## Spieler-Zielwechsel im Flottenkampf

Manuelle Zielbefehle und rote Rückverbindungen leben ausschließlich im
aktuellen `ParallelNativeDuels`-Kampf. Sie referenzieren die vorhandenen
Combat-Actors und werden beim Ende des Gefechts verworfen. Es kommt kein
Career-Checkpoint-Feld und keine Änderung am Save-Schema hinzu.
Der `star-map-engagement-player-attack.ts`-Adapter schreibt Angriffe in den
laufenden Kampfzustand; auch seine Zielbefehle bleiben transient.

## F07-Feldkampf-Review (PR #411)

Die F07-Änderungen fügen kein neues Career-Speicherfeld und keine neue
Checkpoint-Version hinzu. Mining- und Bergungsfeldschilde und -hülle bleiben Laufzeitzustand
ihres bestehenden Local-Space-Owners. Beim Kampfbeitritt werden aktuelle Werte
mit unveränderter Maximal-Kapazität an den Combat-Actor übergeben; bei der
Rückkehr schreibt der Combat-Actor Schild- und Hüllenzustand in denselben
Owner zurück. Die bestehende persistente Hülle bleibt weiterhin beim
ShipOperatingService. Asteroidenidentität und Ressourcen bleiben in den
bestehenden Feld-/Claim-Checkpoint-Adaptern. Kampfwrack-Entfernungen werden
sofort in den bestehenden Feldowner zurückgespiegelt, damit geworfene oder
zerstörte Wracks beim nächsten Career-Restore nicht wieder auftauchen. Das
Save-Schema bleibt unverändert.

## Status

**Noch kein benutzbarer vollständiger Spielstand.** Diese erste Scheibe legt
den verbindlichen, versionierten und überprüfbaren Save-Container an. Es gibt
absichtlich **noch keinen Speichern-/Laden-Knopf**: Navigation, Crew, Cargo,
Marktdaten, laufende Kämpfe, Kampagnen-Receipts und viele weitere Besitzer
müssen zuerst zu einem einzigen konsistenten Restore zusammengeführt werden.
Ein nur teilweise ladbarer Spielstand würde irreversible Duplikate oder
verlorene Fortschritte erzeugen.

## Contract und atomarer Schreibvorgang

- `CareerSnapshot.version = 1` mit **14 verpflichtenden Teilzuständen**:
  `navigation, player, ships, crew, economy, npcs, operations, fields, claims,
legal, custody, combat, campaigns, world`. Das Auslassen eines Teilzustands
  wird verworfen.
- Der Datensatz enthält ausschließlich reines JSON. Laufzeitobjekte,
  Methoden, nicht-endliche Zahlen, zirkuläre Referenzen und unbekannte
  Strukturfelder werden **vor dem Schreiben** verworfen.
- Im `CareerSaveStore` ist der gesamte Snapshot **ein einziger**
  `storage.setItem()`-Aufruf. Browser-Storage schreibt diesen Schlüssel
  atomar; keine Folge von Teil-Keys und kein manuell reparierbarer Halbsave.
  Schlägt Validierung, Serialisierung oder Speicherplatz fehl, wird der
  bisherige gültige Datensatz nicht überschrieben.
- Formatkennung, Version, gespeicherte Snapshot-Payload und FNV-1a-Prüfsumme
  verhindern unbeabsichtigtes Laden von kaputten oder fremden Daten.
  Die Prüfsumme ist **keine kryptografische Signatur**.
- Die 12-MB-Grenze schützt vor maßlosen Save-Payloads.
- Alte unbekannte Versionen liefern `unsupported`; sie werden **nicht**
  erraten oder als neue Spielstände importiert. Eine echte Migrationskette
  kommt vor einer späteren Formatversion hinzu.

## Vorbereitete Fachadapter

`career-operational-registries.ts` benutzt die bestehenden
`AsteroidClaimRegistry.exportState()/restoreState()` und
`SectorLegalRegistry.exportState()/restoreState()`. Vor Export iteriert der
**autoritative** `AsteroidFieldWorld` über alle persistenten Felder und schreibt
Erzvorrat und Scanwissen ins Claim-Register. Beim Laden werden die Daten
auf JSON-Tauglichkeit, Vorfall-Limits, eindeutige IDs und plausible Werte
geprüft und in **neue Register** geladen. Erst eine spätere vollständige
Session-Komposition darf die neuen Register samt NPC-/Wirtschaftszuständen
als gültiges Spiel aktivieren.

`createControllerEconomy()` kann bereits fertig vorbereitete Rechts- und
Konzessionsregister übernehmen. Diese Option ist intern: Sie ist **keine**
Erlaubnis, nur zwei Register in ein laufendes Spiel hineinzuladen.

## Regressionstests

- Validierung der vollständigen Abschnittsliste und Detached Snapshots
- Unbekanntes Format, beschädigte JSON-Payload, falsche Prüfsumme
- Speicherplatzfehler ohne Verlust des letzten gültigen Stands
- Frische Session wird erst nach erfolgreicher Validierung aufgebaut
- Authentischer Asteroid mit verringerten Erzreserven, Konzession, Diebstahl,
  gefälschter Schiffskennung, offener Teilforderung und Haft
- Rehydratation nach Welt-Neuerzeugung und keine doppelte Vorfallsabrechnung
- Ungültige Zahlungs-/Förderbelege verhindern Restore, ohne aktiven Zustand
  zu verändern

## NPC-Sektor-Checkpoint (nächster Teil-PR)

`captureCareerNpcs` erfasst die autoritativen NPC-Objekte inklusive Sektorrouten,
Fracht, Treibstoff, Rumpfschäden und Kampfbewegung in einem unabhängigen Snapshot.
`stageCareerNpcs` prüft die Kennungen, Zielorte, aktiven Reise- und Kampfzustände
und kann daraus eine neue, vom Live-Spiel getrennte NPC-Liste vorbereiten.
Ungültige oder doppelte NPC-IDs, unplausible Ladungen und gebrochene Kampfziele
werden verworfen. Die Prüfung betrifft den NPC-Sektorzustand, **nicht** die
komplette NPC-Wirtschaft oder das lokale Asteroidenfeld.

Für vollständiges Save/Load fehlen weiter die zustandsführenden Nebenservices
(Populationsfonds, Markt/Wirtschaft, lokale Miner/Piraten/Drohnen, Kampagnen- und
Kampfautorität) und der atomare Aufbau der gesamten Karriere. Keine Save/Load-UI.

## NPC-Populationsfonds: gesicherte Nebenregister

Der `NpcPopulationService` kann nun den Versicherungsfonds und die Anzahl
bereits finanzierter Ersatzschiffe als versionierten Snapshot exportieren und
in einer **frischen** Serviceinstanz wiederherstellen. Offene Ersatztermine
liegen weiterhin an den NPC-Objekten aus PR #306. Beschädigte Zahlen und
unbekannte Versionen werden vor der Serviceerzeugung verworfen.

Das ist nur ein weiterer Teiladapter; Marktbestände, lokale Schiffe,
Wirtschaftskreisläufe und die atomare Zusammensetzung fehlen weiterhin.

## Lokale Piratenpositionen und Kampf-Rückkehrzustand

`LocalPirateTraffic.exportState()` erfasst Bewegungsposition, Kurs, Geschwindigkeit,
ausstehende Kampfkontakte und gespeicherte Rückkehrpositionen. Die neue
`LocalPirateTraffic.fromCheckpoint()` prüft Weltmaße, Seed, NPC-Referenzen,
Duplikate und Koordinaten und erzeugt ausschließlich eine neue Instanz.
So bleiben Bewegungszustände auch nach einem Kampf erhalten, sobald die
gesamte Karriere diese Daten konsistent mit den Sektor-NPCs lädt.

Noch offen sind lokale Miner, Sicherheitsdrohnen, Markt- und Kampfzustände,
sowie die atomare Zusammensetzung der gesamten Karriere. Keine Save/Load-UI.

## Sicherheitsdrohnen-Checkpoint

`AsteroidSecurityDrone.exportState()` sichert nun Position, aktuellen
Patrouillen-Wegpunkt, Betriebszustand und bereits erkannte Verstöße.
`AsteroidSecurityDrone.fromCheckpoint()` baut eine neue, unabhängige Drohne
auf und prüft Version, Scanradius, Patrouillengröße, Koordinaten und doppelte
Beobachtungskennungen. Der Beobachtungsbestand verhindert, dass derselbe
aktive Kontakt beim Laden als neue Entdeckung erscheint.

Die Drohnenzustände sind damit als Adapter vorbereitet, aber noch nicht
mit der vollständigen Career-Session, lokalen Minern, Wirtschafts- oder
Kampfzuständen verbunden. Die Save/Load-Oberfläche bleibt deaktiviert.

## Lokale Miner und Bergbauereignisse (PR #310)

`NpcLocalMiningService.exportState()` erfasst Schiffspositionen, Zielasteroiden,
Scanfortschritt, Förderzyklus, Rückkehrpositionen nach Kämpfen und die zugehörigen
Bergbauereignis-Controller. Letztere sichern laufende Ereignisse, Pausen,
Erholungszeit, Ereigniszähler und den deterministischen RNG-Fortschritt.
`createNpcLocalMiningService(options, checkpoint)` validiert vor dem Aufbau
und erstellt eine neue Instanz, ohne bestehende lokale Miner zu mutieren.

Der Erzbestand verbleibt in den bereits persistenten Asteroidenfeld-/Claim-Daten,
die Ladung im Sektor-NPC-Snapshot. Alle drei müssen beim späteren vollständigen
Career-Restore **aus demselben Save** geladen werden, sonst kann doppelter
Abbau auftreten. Noch kein atomarer Gesamtrestore und keine Save/Load-UI.

## Noch zu erledigen vor einer Freigabe

1. Für Navigation, Player/Cargo, Economy/Markets, NPC-Routen, Crew/Loadouts,
   aktive Feld-Minerschiffe/Piraten/Drohnen, Kampagne und aktive Kämpfe
   `capture`/Validierung/`prepareFreshSession` ergänzen.
2. Die ganze Session aus dem Save **neu aufbauen** und erst dann auf sie
   umschalten. Laufende Kampf- oder Haftszene darf nicht nur kosmetisch
   erscheinen; ihre Domainzustände müssen erhalten sein.
3. Feld-/NPC-/Wirtschafts-Invarianten und IDs nach Restore querprüfen.
4. UI für Save/Load einschließlich Fehlerbehandlung erst aktivieren, wenn
   kein verpflichtender Abschnitt mehr fehlt.
5. Browser-Tests mit echtem Neustart und Checkpoints vor/nach Raubbau,
   Fahndung, Begleichung und Kampagne plus 90-/180-/365-Tage-CI.

**Nicht als vollständige Career-Persistenz oder abgeschlossene Issue #300
kennzeichnen**, solange diese Punkte fehlen.

## Navigation checkpoint (next slice)

`NavigationService.exportState()` now captures the private runtime instead of the
renderer snapshot: position, heading, current route with distance and momentum,
point destinations, pursuit target, route profile and threat revision. A new
`createNavigationService(..., checkpoint)` stages an isolated navigation runtime;
invalid sector IDs, unknown route destinations and impossible progress are rejected
before any live service can be modified. The route preview cache is rebuilt.

This does **not** yet install a complete career session, restore external NPC
pursuit targets, synchronize world/campaign selection, or enable save/load UI.
It must be composed with the remaining career adapters and tested after a real
browser restart before Issue #300 can be closed.

## Markt-Checkpoint (nach PR #310)

`captureCareerMarkets` erzeugt einen losgelösten Snapshot aller Marktbestände,
Nachfrage-, Produktions- und Preiswerte. `stageCareerMarkets` validiert die
vollständigen Markt-/Waren-IDs, die Struktur und die numerischen Werte, bevor
eine **frische** `EconomyMarketService`-Instanz zurückgegeben wird. Die
aktiven Marktobjekte werden bei Fehlern nicht verändert. Preise werden beim
Restore nicht neu berechnet, damit der gespeicherte Handelspreis bis zum
nächsten regulären Simulationsschritt erhalten bleibt.

Dies ist **nur** die Markt-Teilautorität. Wirtschaftsressourcen-Pools,
Import-/Verlustzähler, Handelsereignisse, ausstehende Geschäfte,
NPC-Handelsplanung und Markt-Intel müssen ebenfalls als konsistenter
Gesamtzustand gesichert werden. Noch keine Career-Save-Freigabe oder UI.

## Ressourcen-Pool-Checkpoint (Folgeschritt nach PR #311)

`EconomySimulationService.exportState()` erfasst Ressourcenziele, physische
Reserven, kumulierte Importe und dokumentierte Verluste zusammen mit dem
letzten Simulationstag und dem Zähler physischer Ressourcenentnahmen.
Ein versionierter Checkpoint wird vor dem Aufbau einer frischen
`EconomySimulationService`-Instanz streng gegen Warenkatalog und Seed
validiert. Wiederholtes `advanceDay` auf dem gespeicherten Tag darf die
Ressourcen nicht erneut verbuchen.

Dieser Adapter setzt voraus, dass Märkte, Player und NPC-Ladungen zum
**gleichen** Career-Snapshot gehören. Das wird hier noch nicht übergreifend
validiert; Handelsereignisse, offene Transaktionen und der gesamte
Career-Session-Restore bleiben offen. Keine Save/Load-UI.

## Architekturregel ab PR #318: Pflichtprüfung bei Feature-Änderungen

Jeder Branch mit Änderungen unter `src/` oder `resources/` muss in diesem Dokument
seine Auswirkungen auf den Career-Save nachprüfbar festhalten. Das gilt auch,
wenn keine zusätzlichen Save-Felder nötig sind: dann wird ausdrücklich
`keine Speicheränderung` mit Begründung protokolliert. Neue Domainmodule
unter `src/systems/` benötigen zusätzlich eine Zuordnung in
`docs/CAREER_PERSISTENCE_OWNERS.json`:

- `persisted`: autoritativer Zustand; Checkpoint-Adapter und Roundtrip-Test angeben.
- `derived`: ausschließlich aus gespeicherten Autoritäten rekonstruierbar; Begründung angeben.
- `transient`: bewusst nicht gespeicherter Zustand; Verlust beim Neustart begründen.

`scripts/check-career-persistence.cjs` läuft im Quick-/Full-Check und im
normalen Testlauf. Es verweigert neue unklassifizierte Domainmodule und
Branches ohne Save-Impact-Review. Bestehende Module sind zunächst nicht
vollständig im Registry inventarisiert; jede Änderung erfordert aber bereits
den Review. Die Prüfung beweist nicht automatisch korrekte Integration in
den Career-Snapshot: Für neue persistente Zustände bleiben Integrations- und
Restore-Tests zwingend.

### Persistence-Review (PR #318)

Architektur-/Qualitätsänderung, keine neue Gameplay-Autorität. Der bestehende
Career-Snapshot wird nicht verändert; **keine Speicheränderung**. Die neue
Prüfung erzwingt bei Folgefeatures den Save-Impact-Review und die explizite
Klassifikation neuer Domainmodule.

### Handelsereignisse und Marktmodifikatoren (Fortsetzung)

`MarketSituationService.exportState()` erfasst den zuletzt verarbeiteten Tag
und die noch aktiven Markt-Ereignisse mit Geltungsbereich und Warenmodifikatoren.
Der optionale Checkpoint beim Erzeugen eines neuen Services validiert
Häfen, Waren-IDs, eindeutige Ereignisse und Tagesgrenzen, ohne alte Tage
neu abzuspielen. Tests prüfen den Restore, deterministische Folgetage,
fehlende Aliase und ungültige Daten. Noch fehlt die wirtschaftsweite
atomare Session-Komposition, insbesondere Handelsaufträge/Transaktionen.

### Markt-Intel und historische Beobachtungen

`MarketIntelService.exportState()` sichert sowohl beobachtete Marktpreise
und -bestände als auch die begrenzte Historie, die für verzögerte Sensorberichte
benötigt wird. Beim Aufbau eines neuen Services werden Hafen-/Waren-IDs,
Tageswerte, Preise, Bestände und doppelte Referenzen vor Übernahme geprüft.
Der gespeicherte Kenntnisstand wird **nicht** aus Live-Märkten erneuert;
ansonsten würde Laden dem Spieler unverdiente Marktinformationen geben.
Die zugrunde liegende globale Career-Komposition bleibt offen.

### NPC-Handelszyklus und Tagesabrechnung

`NpcEconomyService.exportState()` hält den zuletzt verbuchten Wirtschaftstag
und die IDs der zugrunde liegenden NPC-Instanzen fest. Beim Neuaufbau wird
geprüft, dass alle NPCs aus dem passenden Sektorsnapshot stammen.
Der Restore startet weder die Marktkenntnis der NPCs neu noch berechnet er
bereits abgerechnete Betriebskosten/Produktionszyklen ein zweites Mal.
Die eigentlichen NPC-Handelspläne und Ladungen bleiben Teil der NPC-Zustände;
die gemeinsame atomare Composition mit Märkten und Ressourcen steht noch aus.

### Gemeinsame Wirtschaftsstaging-Gruppe

`career-economy-session.ts` setzt Marktbestände, Ressourcen-Pools,
Marktereignisse, Markt-Intel und NPC-Wirtschaftstag in einer isolierten
Wirtschafts-Servicegruppe zusammen. Ein defekter Teilcheckpoint führt zu
keiner Änderung an den bereits laufenden Wirtschaftsservices.
Der Player und die NPC-Liste müssen zuvor aus demselben Career-Snapshot
vorbereitet werden. Der Controller-Umschaltpunkt für eine vollständig
vorbereitete Career-Session ist **weiterhin nicht umgesetzt**; diese
Komposition allein ist daher noch kein nutzbarer Spielstand.

## Sektorhandel als gemeinsame Restore-Gruppe (nach PR #318)

`career-economy-integrity.ts` prüft vor dem Aufbau der Simulation die
Waren-/Marktkennungen, NPC-Fracht, Spielerfracht, autonome Handelsziele,
laufende Kauf-/Verkaufsaufträge, Nebenhandelspläne und NPC-Marktbeobachtungen.
Unbekannte Ressourcen und Handelsorte werden abgewiesen statt beim Laden
stillschweigend zurückgesetzt oder erneut ausgelöst zu werden.

`career-npc-economy-session.ts` führt den Sektor-NPC-Checkpoint mit den
Markt-, Pool-, Ereignis-, Intel- und NPC-Tagesabrechnungsständen zusammen.
Alle NPCs werden als neue Objekte validiert; diese Instanzen werden dann
auch im neuen Wirtschaftsdienst verwendet. Die ursprünglichen NPCs bleiben
selbst bei fehlerhaften Handelsaufträgen unverändert.

`career-commerce-session.ts` ergänzt die Spieler-Fracht und den Geldbeutel.
Der Spieler-Handelsservice wird erst erzeugt, nachdem die neue Marktinstanz
vorliegt. Ein anschließender Kauf verändert damit **denselben Markt**, den
auch die wiederhergestellte Wirtschaft und die NPC-Services benutzen.
Ein Regressionstest deckt den gemeinsamen Roundtrip, echte Kaufbuchung,
kaputte Handelsziele und fehlerhafte Spieler-Credits ab.

Dies ist noch **kein globaler Career-Swap**: Schiffsausrüstung, Crew, aktive
Felder, Recht, Haft, Kampf, Kampagnen und Welt müssen ebenfalls aus demselben
Snapshot aufbereitet und erst nach vollständiger Prüfung gemeinsam aktiviert
werden. Save/Load-UI bleibt gesperrt.

### Crew-Roster und Fortschritt (PR #319)

Der `CrewRosterService` kann mit `exportState()` Mitglieder einschließlich
Stations- und Kampffertigkeiten, Trainingsstunden, Verletzungen, Moral,
persönlicher Ausrüstung, Boarding-Ausrüstung sowie schiffsspezifischer
Stationsbesetzungen als versionierten Checkpoint erfassen.
`createCrewRosterService(profile, checkpoint)` validiert Identitäten,
Schiffs-/Stationskennungen, doppelte Zuordnungen und numerische Werte, bevor
es eine **neue** Roster-Instanz erzeugt. Fehler im Crew-Checkpoint verändern
nicht den bestehenden Roster. Dieser Adapter wird erst beim vollständigen
Career-Session-Staging mit Spieler/Schiffen installiert.

### Kampagnen-Receipts mit Aktivierungssperre (PR #319)

`career-campaign-session.ts` verwendet die vorhandenen versionierten
`CampaignSnapshot`- und `appliedActionIds`-Belege. Definitionen werden
beim Wiederaufbau geprüft; inkompatible oder fehlende Pakete verhindern die
Session-Vorbereitung. Vor dem globalen Session-Swap sperrt ein Action-Gate
sämtliche neuen Belohnungen und Spielweltaktionen. Erst nach erfolgreicher
Aktivierung dürfen neue Aktionen ausgeführt werden. Bereits quittierte
Belohnungen werden beim Restore nicht erneut angewendet. Das ist eine
vorbereitete Kampagnen-Teilautorität, noch keine Freigabe für einen
unvollständigen Spielstand.

## PR #319: Einheitliche 14-Domänen-Sitzung (Implementierungsstand)

**Neu implementiert (noch in Draft, ungeprüft):** Gemeinsamer Capture- und
Restore-Pfad (`career-full-session.ts`) für Navigation, Spieler (inklusive
Schmuggel, Handelsmandat und Ruf), Schiffe, Crew, Wirtschaft, NPCs, laufende
Blockaden/Patrouillen/Bergung, lokale Asteroidenfelder, Konzessionen, Recht,
Haft, Kampf, Kampagnen und dynamische Welt. `career-session-manager.ts`
verwendet den vorhandenen versionierten JSON-Store und installiert eine
vorbereitete Session erst nach vollständigem Build. Erneutes Laden eines
identischen Spielstands darf keine Buchungen oder Missionsbelohnungen
wiederholen.

**Wichtige Integrationsregeln:** Spielerhandel und Schiffe teilen denselben
Wallet; NPCs/Operationen teilen dieselben NPC-Instanzen, Markt- und
Ressourcenpool-Autoritäten. Erzbestände und Scanfortschritt werden vor den
lokalen Mining-Diensten rekonstruiert. Blockade-Kosten, Patrouillenprämien,
Notsignal-Belohnungen und Kampagnen-Aktionsbelege werden nicht erneut
vergeben. Der laufende Kampf sichert RNG-Fortschritt und interne
Physik-/Waffen-Zustände, nicht nur den Anzeige-Snapshot.

**Live-Controller-Anbindung im Draft:** `bootstrap.ts` kann einen geprüften
JSON-Spielstand vor dem Spielstart vollständig mit `prepareControllerCareer`
stagen. `createGameController` übernimmt dann diese Autoritäten für
Navigation, Markt, Spieler-Wallet, NPC-Sektor, Operations, Crew, Schiffe,
Asteroidenfelder, Kampagnen und laufendes Spieler-Raumgefecht, statt
jeweils neue Services zu erzeugen. Der Spielstand enthält das vollständige
Kapitänsprofil und den Restzähler des 180-Sekunden-Wirtschaftstags.

**Benutzeroberfläche im Draft:** Das Systemmenü bietet jetzt „Spielstand
speichern“; das Hauptmenü „Karriere fortsetzen“ bei vorhandenem,
struktur-validem Save. Im Spiel ist Speichern absichtlich auf den ruhenden
Orbit oder Hafen beschränkt und bei Flug, Tankstopp, Gefecht, taktischem
Boarding, Bergbau oder Wrackbergung gesperrt. Ungültige Spielstände verändern
keine laufende Session; ein vollständiger Browser-Neustart wird noch nicht
automatisiert getestet.

**Vor dem Merge offen:** Die reguläre CircleCI muss am endgültigen
Branch-Commit vollständig grün sein. Echte Browser-End-to-End-Tests müssen
Speichern, Neuladen und fortgesetzten NPC-/Missionsbetrieb überprüfen.
Insbesondere NPC-Schmuggel-Timer und lokale Randzustände sind noch auf
explizite Save-Abdeckung zu prüfen. Die backendseitige Sitzungsverwaltung
und der Browser-Neustart sind zwei unterschiedliche Integrationswege; die
UI bietet noch kein unterbrechungsfreies Laden in eine bereits aktive
Controller-Instanz.

**Gemeinsame Abnahme:** Die CircleCI-Fail-Diagnose führt nach einem roten
Qualitätsgate Formatierung, Lint, TypeScript, Dependency, Persistence-
Architekturprüfung, Tests und Build in einem Durchlauf weiter aus, damit
Fehler gesammelt statt schrittweise korrigiert werden können.

### Save/Load-Menü (PR nach #320)

**Keine Speicheränderung:** Die UI nutzt ausschließlich den vorhandenen lokalen
Career-Slot (`sojourn.career.v1`) und den bestehenden 14-Bereiche-Snapshot.
Das Hauptmenü stellt „Neues Spiel“, „Karriere fortsetzen“ und „Spiel laden“ bereit;
beide Ladeaktionen nutzen den bestehenden atomaren Staging-/Restore-Pfad.
Im Esc-Menü steht neben Speichern auch Laden. Das neue Spiel wird vollständig
validiert und vorbereitet, bevor die laufende Sitzung beendet wird. Vor Verlust
ungespeicherten Fortschritts wird ausdrücklich bestätigt. Mehrere Slots, ein
Datei-Import/Export und vollständige visuelle Browser-Neustarttests sind damit
**noch nicht** implementiert. Speichern bleibt auf ruhenden Orbit/Hafen
beschränkt.

### NPC-Orte außerhalb von Handelsmärkten (Save/Load-Bugfix)

**Keine Speicheränderung:** Die Economy-Integritätsprüfung unterscheidet
Weltorte für NPC-Positionen und Reiseziele von Standorten mit echten
Handelsmärkten. Sicherheitsdrohnen und andere NPCs an Asteroidenfeldern
werden beim Wiederherstellen nicht mehr als ungültige Wirtschaftsidentität
abgelehnt. Marktbeobachtungen werden weiterhin ausschließlich gegen
existierende Handelsmärkte validiert. Vorhandene Save-JSON-Daten bleiben
unverändert und werden nicht migriert.

### Bestätigungsdialoge im Systemmenü (UI-only, PR #323)

**Keine Speicheränderung:** Die bisherigen Browser-Bestätigungen für
„Spielstand laden“ und „Zum Hauptmenü“ werden durch Bestätigungsansichten
innerhalb des vorhandenen Systemmenüs ersetzt. Abbrechen führt weder den
Restore noch einen Session-Wechsel aus. Bestätigen ruft weiterhin dieselben
Controller-Callbacks auf; die atomare Staging-/Restore-Reihenfolge bleibt
unverändert. Save-Format, Slot, Domainservices und Laufzeit-Speichergrenzen
werden nicht verändert. Die Position und Bedienbarkeit der Auftragsoberfläche
werden unabhängig von der Persistenz überarbeitet.

### Wrackansprüche und wiederholte Bergung (PR nach #323)

Die vorhandenen 14 Career-Sektionen bleiben unverändert. Innerhalb der
Sektion `claims` wird optional der versionierte Datensatz `wreckClaims`
gespeichert. Er enthält Spieler- und NPC-Ansprüche mit Eigentümer und Ablauf,
sowie stabile Seeds, verbliebene Ressourcen, Scanstände und geborgene
Komponenten von Wrackfeldern. Ältere Saves ohne diesen Datensatz werden als
leeres Wrackregister eingelesen. Restore validiert die Registrierungen und
den Feldzustand vor dem atomaren Sitzungswechsel. Das System vergibt beim
Laden keine neuen Ansprüche oder Gebühren.

### Sternkarten-Eventfilter (UI-only, PR #325)

Die Kategorien Notsignal, Bergung und das Kampagnenjournal werden ausschließlich
in der Sternkartenoberfläche ein- oder ausgeblendet. Die Schiffsklasse bestimmt
lediglich die anfängliche Vorauswahl. Individuell gewählte Filter und Sortierung
werden als lokale UI-Präferenzen gespeichert und sind **kein Teil des Career-Snapshots**.
Die eigentlichen Ereignisse, Aufträge, Positionen, Weltzustände, NPCs und
Career-Restore-Abläufe bleiben unverändert. Ein nicht sichtbarer Listeneintrag
wird nicht aus der Simulation oder dem gespeicherten Spielstand entfernt.

### Eventliste: falsche Notsignale (UI-Korrektur)

Die Korrektur unterscheidet reine `missions: true`-Aktivitätsmetadaten einer Welt von tatsächlich vorhandenen Notfall- und Bergungsereignissen. Die Ereignisliste zeigt nur reale Wrack- und Notfallkontakte. Sie verändert weder den gespeicherten Weltzustand noch Event-Spawns, den Ankunftstrigger, Career-Slots oder den Restore-Ablauf. Vorhandene Spielstände bleiben unverändert lesbar.

Wenn ein wirkliches dynamisches Sektorsignal während des Anflugs abläuft oder durch NPCs erledigt wird, meldet die Ankunft nun ausdrücklich den erloschenen Kontakt. Diese Meldung ändert keine gespeicherten Event-IDs oder Statuswerte.

### Erweiterte Sternkarten-Ereignisfilter (UI-only)

Die Sternkarte liest bereits existierende, unveränderte Laufzeitzustände aus
Handelslagen, Konzessionsregistern, Patrouillenmandaten und Korsarenblockaden.
Ein Ereignisbericht startet keine zusätzliche Simulation und erstellt keinen
neuen Auftrag. Die Checkboxen, Sortierung und schiffsabhängigen Präferenzen
werden pro Schiffsklasse in der lokalen Browser-Speicherung gehalten, nicht
im Career-Snapshot. Ein erneutes Öffnen, ein Tick-Refresh oder ein Laden der
Webseite verändert die Auswahl nicht, soweit lokaler Speicher verfügbar ist.
Daher bleiben die 14 Career-Sektionen, Schema, Restore und NPC-Zustände
unverändert.

### Karten-Performance ohne Simulationsänderung (17. November 2026)

Die Sternkarte begrenzt aufwendige Markt- und Weltereignisberichte auf eine
Präsentationsfrequenz. Die Aktualisierungsraten der Canvas-Modelle für
Sternkarte, lokales Mining, Bergung und Kampf sind von den Simulationstakten
getrennt. Die Berechnung von Treibstoff-Zwischenstopps verwendet einen nur für
die einzelne Anfrage gültigen Teilstreckencache; eine laufende Reise startet
keine erneute Treibstoffprognose. Weder der persistierte Career-Snapshot noch
die Reiserouten, Ressourcen, NPC-Takte oder Kampfdaten werden in ihrem Schema
geändert. Auftragsbedienung bleibt auf Sternenkarte und Hafen begrenzt.

### Treibstoff-Routenoptimierung (17. November 2026, PR #329)

Vor der aufwendigen Berechnung einer möglichen Tankstopp-Teilstrecke prüft
`planFuelRoute` die minimale Luftlinienentfernung zwischen den tatsächlichen
An- und Abflugpositionen. Ist bereits dieser optimistische Treibstoffbedarf
nicht verfügbar, wird die Teilstrecke übersprungen. Die endgültige Planung
verwendet weiterhin die bisherigen Gefahrzonenrouten und Sicherheitsreserven.
Die Optimierung verändert weder das Career-Snapshot-Schema noch gespeicherte
Navigation, Treibstoffmengen, Reisefortschritt oder Restore-Semantik.

### Opt-in Browser-Performance-Diagnose (17. November 2026)

Mit `?perf=1` an der Spiel-URL werden ausschließlich im Arbeitsspeicher der
Browser-Sitzung Messwerte für Kartenrendering, Navigation, Treibstoffplanung,
Bergung und Kampf gesammelt. Das Diagnoseobjekt
`window.sojournPerf.report()` liefert aggregierte Dauerwerte, `.print()`
zeigt sie als Tabelle in der Browser-Konsole und `.reset()` setzt sie zurück.
Eine Long-Task-Beobachtung wird nur in unterstützten Browsern aktiviert.
Ohne URL-Parameter ist die Instrumentierung deaktiviert. Es werden keine
Messungen übertragen oder im Career-Spielstand gespeichert. Save/Load-Schema,
Simulationsfrequenzen und Gameplay bleiben unverändert.

### NPC-Neuplanung zu temporären Bergungszielen (17. November 2026)

Die NPC-Routen-Neuplanung prüft jetzt, ob das Reiseziel als regulärer
`WorldLocation` existiert. Temporäre Bergungs- oder Notsignal-IDs besitzen
zwar eigene Koordinaten, gehören aber nicht zu `world.locations` und dürfen
nicht an die Weltort-basierte Routenberechnung übergeben werden. In diesem Fall
bleibt die bereits begonnene NPC-Reise unverändert; eine Ausnahme während des
Simulations-Ticks wird vermieden. Save/Load-Format, NPC-Reisecheckpoint,
Treibstoffverbrauch und reguläre Piraten-Ausweichrouten bleiben unverändert.

### Career-Browser-Neustarttest (17. November 2026)

Ein separater Chromium-Test `scripts/browser-career-restart.cjs` prüft jetzt den
benutzerseitigen Weg über Charaktereditor, Spielstart, Systemmenü und den
bestehenden lokalen Career-Slot: im ruhenden Orbit speichern, das Dokument
vollständig neu laden, im Hauptmenü „Karriere fortsetzen“ wählen und die
neu gebildete Session erneut sichern. Version und alle 14 Pflichtsektionen,
Kapitän/Schiffsname, Wallet und Cargo, Schiffe, Rechtsakten, Ansprüche sowie
stabile NPC-Identitäten werden verglichen. Ein absichtlich beschädigter
localStorage-Eintrag muss beide Ladeaktionen im Hauptmenü deaktivieren.
Der Browser-Workflow `.github/workflows/career-browser-restart.yml` führt den
Test mit echtem Chromium bei relevanten Änderungen und manuell aus; bei
Fehlern wird ein Screenshot als CI-Artefakt angeboten.

Dieser Browser-Smoke ersetzt keine mehrtägige interaktive Spielsession und
prüft nicht automatisch sämtliche Einzelaktionen vor/nach jedem rechtlichen
Zustandsübergang. Mehrere Slots sowie Datei-Import/Export bleiben außerhalb
dieser Änderung. Das Save-Schema und der atomare Restore werden nicht geändert.

### NPC-Schmuggelzeitgeber im Career-Save (17. November 2026)

Die Zoll-/Schmuggelüberwachung verwendet nun optionale Zustandsfelder direkt
an den bestehenden Sektor-NPCs für die noch laufende Patrouillenprüfung, die
letzte tatsächlich erreichte Hafenposition und die verbleibende
Zoll-Abklingzeit. Da der Career-Save die autoritativen NPCs bereits gemeinsam
mit ihrem Inventar und Routenstatus speichert, werden diese Zeitgeber beim
Neustart nicht mehr zurückgesetzt. Beim Erzeugen des wiederhergestellten
Schmuggeldienstes wird außerdem der gespeicherte Wirtschaftstag als
Startwert verwendet, damit ein Laden nicht die bereits erfolgte tägliche
Verdachtsreduktion wiederholt. Ein Save ohne diese optionalen Felder bleibt
weiterhin lesbar. Die neuen Werte werden beim Stage auf Gültigkeit geprüft;
das bestehende versionierte 14-Sektionen-Schema bleibt unverändert.

### Laufende NPC-Bergung zu temporären Ereignis-IDs (17. November 2026)

Ein Browser-Neustarttest hat einen bestehenden Save-Abbruch während laufender
NPC-Bergung sichtbar gemacht. Ein Bergungsschiff kann zu einer temporären
`salvage-special-<Tag>-<ID>`- oder `salvage-distress-<Tag>-<ID>`-Position
reisen, die nicht in der regulären Weltort-Liste liegt. Die Career-NPC-Prüfung
lässt diese Kennung nun ausschließlich für den Bergungs-NPC mit übereinstimmender
`salvageEventId` zu; sie bleibt bei fremden/unverbundenen IDs strikt. Dies
gilt auch für die kurze Ankunftsphase am Ereignisort. Vorhandene atomare
Career-Sektionen, Treibstoffstände und geplante Routen werden nicht verändert.

### Initiale Sicherheitsdrohnen und Save-Validierung (17. November 2026)

Bei einem echten Chromium-Lauf ohne optionalen Medienbestand schlug das Speichern durch einen bereits vorhandenen Zustandsfehler fehl: Ein neu erzeugter Konzessions-Sicherheitsdrohnen-NPC erbte mit der kopierten Patrouillenvorlage deren Reise-, Kampf- und Orbitdaten. Die eigentliche lokale Drohne hat jedoch einen anderen Einsatzort, wodurch der NPC-Checkpoint die Aktivität zu Recht ablehnte. `registerSecurityDroneCombatants` entfernt nun diese geerbten temporären Bewegungszustände vor dem Einfügen der lokalen Drohne; die reguläre Validierung bleibt aktiv. Ein Regressionstest deckt den Fall ab, und der Browser-Neustarttest gibt bei einem Speicherfehler den sichtbaren Fehlertext aus.

Die aus der Patrouillenvorlage erzeugte lokale Konzessionsdrohne wird außerdem bei Fahndungs-Dispatches ausdrücklich ausgeschlossen: Für Meldungen dürfen nur echte Sektorpatrouillen zu anderen Orten fliegen, während die Drohne ihrem Feld zugeordnet bleibt. Der bestehende Offscreen-Rechtsintegrations-Test überprüft diese Trennung.

### Test-Schiffwechsler mit Mk-II-Ausstattung (18. November 2026)

Der ausdrücklich als Entwickler-Testfunktion gekennzeichnete Schiffwechsler
bestückt das ausgewählte Modell mit kompatiblen Mk-II-Komponenten, einer
Mk-III-Railgun am Bug und einem bedarfsgerechten Generator. Die Berechnung
hat keinen eigenen Laufzeitstatus: Die eingebauten Komponenten werden im
vorhandenen autoritativen `ShipLoadoutService` gespeichert. Dieser ist bereits
Teil der Career-Schiffssektion. Es entstehen weder neue Save-Felder noch
Versionsänderungen oder zusätzliche Belohnungen; reguläre Karriere- und
NPC-Startausrüstung bleiben unberührt. Der Mehrschiff-Regressionstest prüft
Hardpoint-Kompatibilität und ausreichende Energieversorgung.

### Wiederherstellung generierter Schiffssprites (18. November 2026)

Die 28 ursprünglich für Sojourn erstellten PNG-Sprites werden unverändert
als statische Medien unter ihren bisherigen Dateipfaden wieder bereitgestellt.
Es gibt keine Änderungen an der Schiffsauswahl, an Laufzeit- oder
Persistenzzuständen, Komponenten, Hardpoints, Datenmodellen oder
Career-Save-Schema. Der bestehende Fallback für fehlende Sprites bleibt erhalten.

### Developer-Testauswahl mit Hülle und Schild Mk III (18. November 2026)

Die ausschließlich im Entwickler-Schiffwechsler verwendete Komponentenbestückung
rüstet nun Hülle und Schild auf Mk III statt Mk II auf. Weitere Systeme bleiben
bei Mk II, der Bug erhält weiterhin die Mk-III-Railgun und der Generator
bleibt Mk III beziehungsweise ausreichend leistungsoptimiert. Dies ändert
weder die reguläre Starterausrüstung noch die NPC-Schiffe oder das Save-Schema.
Die bereits persistierte Komponentenbelegung bleibt autoritativ; ein erneuter
Test-Schiffswechsel ist reproduzierbar und wird für alle 28 Schiffe geprüft.

### Reisezielauswahl ohne langes Blockieren bei unmöglichen Tankrouten (18. November 2026)

Der Treibstoff-Routenplaner filtert offensichtlich unmögliche Reisen anhand
notwendiger geometrischer Treibstoff-/Geld-Untergrenzen sowie einer optimistischen
Tankstellen-Erreichbarkeitsprüfung, bevor er Gefahrzonenrouten berechnet.
Die verbleibende Suche priorisiert mittels zulässiger Luftlinienheuristik
(A*) erfolgversprechende Zwischenstopps. Kosten, tatsächliche Flugrouten,
Treibstoffverbrauch, Tarif und gespeicherte Navigationszustände bleiben
unverändert; die Filter dürfen eine tatsächlich erreichbare Reise nicht
ablehnen. Regressionstests prüfen insbesondere die Nichtausführung der
teuren Routenberechnung bei leeren Tanks.

### Sternkarten-Routenplanung und NPC-Bedrohungsaktualisierung (18. November 2026)

Die Gefahrzonenroutenplanung verwendet nun eine zulässige A*-Luftlinien-Untergrenze
und einen bereits gültigen Direktkurs als Kostengrenze. Kandidaten, die die
beste Route nicht mehr verbessern können, werden nicht mehr teuer auf
Gefahrenzonen abgetastet. Die Pfadkostenfunktion und die Tankstopp- und
Gefahrenregeln bleiben unverändert. Die Sternkarten-Treibstoffvorschau darf
bei ausschließlich beweglichen Bedrohungskontakten für maximal vier Sekunden
wiederverwendet werden. Beim tatsächlichen Flugstart wird eine neue Planung
mit dem aktuellen Bedrohungsstand erzwungen; Schiffswechsel, Tankstand,
Credits, Routenprofil oder Zielwechsel bleiben sofort cache-invalidierend.
Diese Maßnahmen ändern weder persistierte Routen noch das Savegame-Schema.

### Gefahrennebel-Atlas und Sternkarten-Diagnose (18. November 2026)

Die erste Sternkartenzeichnung darf beim Erzeugen des Gefahrennebel-Atlas
Pixel außerhalb der konservativen organischen Einflussgrenzen auslassen.
Dort ist der Farbwert mathematisch null: Die Berechnung der Wellendistortion,
Gefahrengradienten und Farbgewichte entfällt, während bestehende Nebelformen,
Farben und weiche Übergänge unverändert bleiben. Der Atlas und seine
Lebensdauer bleiben wie bisher gecacht. Opt-in-Messungen mit `?perf=1`
erfassen zusätzlich die Dauer der Abschnitte Hintergrund, Gefahrennebel,
Ortsymbole und NPC-Schiffe. Es entstehen keine Laufzeit-/Save-Felder,
keine Persistenzänderungen und keine Änderungen der Spielsimulation.

### Performance-Messung lokaler Karten und Gefahrennebel-Regionen (18. November 2026)

Beim Aufbau des bisherigen Gefahrennebel-Atlas werden nur die Regionen
auf organische Farbstärke geprüft, deren konservative unverworfene
Einflussgrenzen den Pixel tatsächlich enthalten. Das Raster und die
exakten Farbsamples bleiben unverändert; der vorhandene Objektpuffer wird
wiederverwendet, um unnötige Allokationen je Pixel zu vermeiden.
Die opt-in-Performance-Messung gliedert lokale Karten in Hintergrund,
Asteroiden-Hintergrundebene, echte Asteroiden, NPC-Schiffe und Spielerschiff.
Dies ändert weder die Regeln für Gefahrzonen noch die Simulation oder das
Persistenzformat.

### Gemeinsame Mining- und Bergungskarten für PvP (18. November 2026)

Die fünf bestehenden Duell-Kartenauswahlen nutzen denselben autoritativen
Mining- beziehungsweise Bergungsfeld-Generator wie die Kampagne. Nur die
optionalen Dichteparameter steuern die Anzahl generierter Objekte; für alle
regulären Karriereaufrufe bleibt das Standardverhalten exakt erhalten.
Eine gemeinsame Kampfarenen-Transformation übernimmt Position, Rotation,
Größe, Kollisionsradius, ID, Bewegungszustand und bei Wracks die 3D-Variante.
Die PvP-Auswahl verteilt oder skaliert nach dem Generieren keinerlei Objekte;
stattdessen werden sichere Startpositionen in der generierten Umgebung gesucht.
Auch Bergungskämpfe der Kampagne verwenden diesen Adapter für das tatsächlich
sichtbare Feld. Kampfphysik, Waffen und das bestehende taktische Kampf-HUD
bleiben dieselben. Spielstände und Persistenz-Schema ändern sich nicht.

### Eingebettete Mining-/Bergungskämpfe: Welt-Tick (PR #353)

**Keine Speicherformatänderung:** Die existierenden 14 Career-Sektionen,
Checkpoint-Versionen und Feld-IDs bleiben unverändert. Während des lokalen
1vs1 synchronisieren die Mining- und Bergungskarten die vom Kampfsystem
berechneten Positionen und Geschwindigkeiten ihrer physischen Objekte in die
bereits vorhandenen lokalen Feldzustände. Nicht am Duell beteiligte NPCs
laufen weiter; die beiden Duellschiffe werden dabei von der normalen
NPC-Bewegung ausgenommen. Kampfschaden, RNG und Duellzustand bleiben
weiterhin unter der bisherigen Combat-Autorität. Ein zusätzlicher
persistenter Koordinator oder ein neues Save-Feld wird nicht eingeführt.

**Restore-Risiko und Abnahme:** Die bereits bestehenden Feld-/NPC-Checkpoints
müssen die fortgeschriebenen Positionen und verbliebenen Wrackteile erfassen;
die bisherige Speicherung von aktiven Kämpfen und das Rückkehr-Synchronisieren
bleiben unverändert. Speicherung während einer aktiven lokalen Operation
bleibt entsprechend den vorhandenen Save-Gates gesperrt. Tests müssen
insbesondere zerstörte Feldobjekte, Duell-Rückkehrpositionen und eine erneute
Aufnahme der gewöhnlichen NPC-Arbeit nach Kampfende abdecken.

### Lokaler Pirat bleibt während eines Duells sichtbar (PR nach #353)

**Keine Speicheränderung:** Die lokale Piratenliste behält den aktiven
Duellgegner während des strategischen combatMovement-Zustands bei.
Die bisherige Kampf- und Rückkehrposition wird weiterhin mit den bestehenden
Checkpoint-Feldern erfasst; inaktive Kampfschiffe werden wie zuvor aus dem
Feld entfernt. Es gibt kein neues Save-Feld und keine neue Autorität.
Ein Regressionstest prüft die Sichtbarkeit und verhindert doppelte Bewegung.

### Kampfabschluss und lokale Gefechtsanzeigen (2026-11-18)

**Keine neuen Save-Felder:** Die Anzeige des Kampfergebnisses pausiert die laufende
Kampagnensimulation, bis der Spieler bestätigt. Eine kurze Begegnungssperre
nach dem Ergebnis verhindert unmittelbar neue Überfälle. Beide Flags sind
flüchtiger UI-/Sitzungszustand; abgeschlossene Gefechte bleiben wie bisher
über die bestehenden Schiffs- und NPC-Zustände gespeichert. Beim Laden werden
diese transienten Flags neu initialisiert. Die lokale Mining-/Bergungskarte
zeigt beim Gefecht dieselben Schild-, Hüllen-, Subsystem- und Waffenwerte
wie die eigenständige Raumkampfoberfläche. Keine Änderung am Save-Schema,
der 1vs1-Trefferberechnung, den Waffen oder der Arena-Persistenz.

### Lokale Piratenkontakte bei Hintergrundgefechten (2026-11-18)

**Keine Änderung des Save-Schemas:** Ein im Asteroidenfeld vorhandener Pirat
bleibt bei NPC-gegen-NPC-Kämpfen und während seiner Erholungsphase als
lokales Schiff erhalten. Der bisherige version-1-Checkpoint kann die
bestehende Schiffsposition auch im strategischen Kampfzustand sichern.
Ein separates Rückkehr-Spawn an der Kartenkante entfällt für diese Fälle.
Die lokale NPC-Verwaltung verändert während eines fremdverwalteten Kampfs
nicht die Kampfposition. Piraten werden im lokalen Renderer als KORSAR
markiert. Kein Eingriff in die 1vs1-Physik oder den Save-Vertrag.

### Korsaren-Navigation und Kampfanzeige (2026-11-18)

**Save-Schema unverändert:** Lokale Korsaren behalten ihre Positionen und
Kampfzustände im bestehenden Checkpoint. Der neue flankierende Wegpunkt ist
bewusst nur flüchtiger Flugzustand: Er wird nach dem Laden aus den vorhandenen
Asteroiden und dem aktiven Ziel neu berechnet. Dadurch bleiben alte Spielstände
kompatibel. Die Kampagnenkarten zeichnen Strategie-/Manövertext und Burst-
Schubleiste mit denselben Funktionen wie der eigenständige PvP-/Duellmodus.
Die Kampfschaden- und Schildsimulation erhält keine separaten Implementierungen.

### Gemeinsame Duell-Effekte in den lokalen Karten (2026-11-18)

**Kein neues Save-Feld:** Eigenständiges Duell, Mining- und Bergungsduell
verwenden weiterhin denselben strategischen Kampfzustand. Der Renderer in
den lokalen Karten liest für RCS, Antrieb und Burst-Schub unmittelbar die
vorhandenen transienten Combat-Snapshot-Felder. Die Kampfstrahlen benutzen
den beim Abschuss gespeicherten Ursprung und die gleichen Effektdauern und
Waffenfamilien-Renderer wie das eigenständige Duell. Ein Miner im aktiven
Kampf zeichnet keinen zuvor laufenden Abbaulaser weiter. Außerhalb von
Kämpfen bleiben Bergbau-Laser und Traktoroperationen unverändert.

### PvP-Kartengröße und gemeinsame Kampfszene (2026-11-18)

**Kein neues Save-Feld oder Versionswechsel:** Neue PvP-, Mining- und
Bergungsfelder verwenden den zentralen PvP-Weltmaßstab 4200 × 2600.
Die Feldbreite und -höhe bereits gespeicherter lokaler Welten sind weiterhin
Teil ihrer existierenden Checkpoints und werden beim Laden nicht stillschweigend
überschrieben oder umskaliert. Solche älteren Felder können deshalb ihre
bisherigen Maße 4400 × 2570 behalten, bis eine neue Feldinstanz erzeugt wird.

Bei aktiven 1vs1-Kämpfen verwenden beide Karriere-Lokalansichten nun denselben
`FleetNativeCombatRenderer` wie der eigenständige PvP-Modus, mit demselben
Combat-Snapshot und ohne zusätzliche Nicht-Kampf-NPC-Zeichenebenen. Außerhalb
des Duells bleiben Mining-/Bergungsoperationen, NPC-Simulation und die
bestehende Karriere-Persistenz unverändert. Eine PvP-kompatible Kamera
projiziert die normalen lokalen Operationsebenen; weder Kamera-Pan noch
Zoom werden in einem neuen Save-Feld gespeichert.

### Lokale NPC-/Drohnenrouten und PvP-Hindernisdeckung (2026-11-18)

**Kein neues Save-Feld:** Lokale Miner, Bergungsschiffe und Sicherheitsdrohnen
benutzen für Hindernisumfahrung eine gemeinsame, flüchtige Wegpunktlogik.
Gewählte Umwege werden in einer WeakMap an das jeweilige aktive Schiffsobjekt
gebunden und nach einem Laden aus der aktuellen Position, Zielposition und
den vorhandenen Feldhindernissen erneut berechnet. Die Checkpoint-Strukturen
für NPCs und Drohnen bleiben unverändert. Die neue Piratengrafikauswahl
verwendet weiterhin die drei bestehenden Klassen-IDs und deren Datenfelder.
Kampfstrahlen bleiben unter der bisherigen zentralen PvP-Kampfautorität.

### NPC-Miner bei wiederholten Kämpfen (2026-11-18)

**Keine neue Save-Version und keine neuen Felder.** Minerschiffe werden während
eines NPC-Gefechts und der anschließenden Erholungsphase nicht mehr aus der
persistierten lokalen Feldliste entfernt. Die vorhandene Instanz bleibt erhalten;
Arbeit und Arbeitsstrahlen sind bis zur Freigabe pausiert. Kampfteilnehmer werden
unverändert vom PvP-Kampfkern bewegt und beim Ende in die lokale Pose
zurückgeführt. Zusätzliche zivile Schiffe werden während des Kampfs nur als
Darstellungsebene über dem nativen PvP-Renderer gezeigt, ohne eine eigene
Simulation zu starten. Alte Minerschiff-Checkpoints bleiben weiterhin lesbar.

### Gemeinsame NPC-Arbeit, Duellpositionen und Kollisionen (2026-11-19)

Keine neue Save-Version. NPC-gegen-NPC-Kämpfe melden die Positionen ihrer
Kampfteilnehmer während des Gefechts an das vorhandene lokale Feld. Der
Kampfkern bleibt die einzige Bewegungsautorität; die lokalen Schiffsobjekte
werden anhand seiner Snapshots aktualisiert. Dritte Schiffe werden dem aktiven
PvP-Kampfkern lediglich als **flüchtige** physische Kontakte übergeben, ohne
zusätzliche Combatants oder neue Checkpoint-Felder. Die bestehenden Schiff-IDs,
Economy- und NPC-Mining-Zustände bleiben unverändert. Visuelle Erzbrocken der
NPC-Miner sind ausschließlich Darstellung und verändern keine wirtschaftlichen
Abbau- oder Cargo-Werte.

### Lokale Korsaren-A*-Routen und echte NPC-Erzaufnahme (2026-11-19)

Die vorhandenen Version-1-Spielstände bleiben lesbar. Die aktiven A*-Wegpunkte
der Korsaren werden in einem optionalen `routeState` am Piratenschiff
checkpointiert; ältere Spielstände ohne diesen Eintrag berechnen den Weg neu.
Eine Erzaufnahme-Anzeige existiert nur nach **tatsächlich akzeptiertem**
NPC-Abbau: `oreCollection` enthält Ressource und Restlaufzeit. Auch dieses
Feld ist optional und rückwärtskompatibel. Es gibt keine künstlichen vier
Traktorzielobjekte mehr. Laufende NPC-gegen-NPC-Gefechte sind schon zuvor im
strategischen Kampfzustand vorhanden; ihre Snapshot-FX sind abgeleitete
Darstellung und erzeugen keine weitere Welt-/Kampfautorität.

### FleetCombat-Testlabor und freie PvP-Duelle (19. November 2026)

**Keine Änderung des Save-Schemas:** Im Hauptmenü öffnet die bisherige PvP-Aktion
zwei getrennte Test-Tabs. Der freie 1vs1-Pfad verwendet weiterhin unverändert
`StrategicCombatService`, bestehende Duellarenen, Karten-Seed, Crew- und
Waffenkonfigurationen. Nur die kuratierten Testgefechte samt fest verdrahteten
Preset-Seeds und Analyse-UI entfallen. Die pro Duell zufällige Kartengenerierung
mit Seed bleibt erforderlich und erhalten.

Der neue FleetCombat-Tab erzeugt ausschließlich flüchtige Vorschaukonfigurationen
(zwei Fraktionen, gewählte Schiffszahlen, Karte, zufällige Modelle,
hardpointkompatible Mk-I-Waffen und Mk-I-Minen, Mk-IV-Reaktor). Diese Daten
werden **nicht** in Karriere-Spielständen gespeichert und verändern keine
NPC- oder Spielerzustände. Eine Mehrschiff-Simulation, ihre Checkpoints,
dynamische Gefechtsbeitritte und Zustandsübergänge werden hier ausdrücklich
noch nicht eingeführt; der FleetCombat-Start bleibt deaktiviert. Die
Persistenzentscheidung für den späteren FleetCombat-Service erfolgt
gesondert, bevor dieser mit der Kampagne verbunden wird.

## Sicherheitsdrohne: Kollisions- und Patrouillenrouting (PR #366)

Die bestehende `AsteroidSecurityDrone` verwendet weiterhin den versionierten
`SecurityDroneCheckpoint` (Version 1). Die neuen dynamischen Hindernisse
(Miner, Piraten und Spielerschiff) sind ausschließlich aus den bereits
persistierten Schiffswelten abgeleitet und werden bei jedem Simulationsschritt
neu übergeben. Ihre Kontaktpositionen werden **nicht** im Drohnen-Checkpoint
gespeichert: **keine Speicheränderung**. Der gespeicherte Wegpunkt und die
Routenpunkte bleiben beim Restore erhalten; bei neuen Hindernissen wird eine
blockierte Teilroute neu geplant. Die physische Bystander-Liste während eines
Kampfs ist ebenfalls ein abgeleiteter Laufzeitzustand, keine neue Autorität.

Der bestehende Checkpoint-Roundtrip wird durch
`tests/operations/asteroid-security-drone.test.cjs` geprüft. Die Bergungs- und
Wrackgebietsdrohne ist in diesem PR noch nicht als eigenständige Autorität
integriert; deren Persistenzvertrag ist vor einer Implementierung separat zu
prüfen.

## Salvage security drone checkpoint (2026-11-19)

The salvage/wreck security patrol now uses the shared `AsteroidSecurityDrone`
route authority with stable, deterministic patrol markers independent of
lootable wrecks. Its current position, active route, next waypoint and
operational state are persisted inside the existing version-1
`WreckClaimRegistry.fields[].drone` optional field. The value is verified by
`stageSecurityDroneCheckpoint` during Career restore; earlier saved fields
without a drone remain loadable. Local ship positions and moving wreck
obstacles are derived anew from their existing field authorities and are
not duplicated into this checkpoint. The scene writes the drone checkpoint
when unmounted; career saving only occurs in port or orbital mode, after
that unmount. The regression test covers navigation and a detached
registry roundtrip.

### Sicherheitsdrohnen-Sprite und Rotation (PR #367)

Das neue transparente Drohnenbild liegt unter `public/drones/` und ersetzt
nur die frühere geometrische Zeichenroutine. Die selbstständige Rotation
(360° je drei Sekunden) wird aus der bereits vorhandenen Szenenzeit
berechnet und erzeugt keine neue autoritative Zustandsvariable. Auch die
Darstellungsgröße von 26 Bildschirmpixeln ist rein visuell: **keine
Speicheränderung**. Position, Patrouillenroute und Konzessionszustand nutzen
unverändert die bestehenden Drohnen-/Wrack-Checkpoints.

## Drohnen-Weltzustand und Hintergrundbetrieb (2026-11-19)

Besuchte Bergungs-/Wrackkarten verwenden jetzt eine gemeinsame Drohneninstanz
für geladene Szenen und den Kampagnen-Hintergrundtick. Außerhalb der Karte
wird deren Wegpunktzustand mit begrenzten Schritten weiterbewegt und über
`WreckClaimRegistry.rememberDrone` im bestehenden optionalen Checkpoint
`fields[].drone` gespeichert. Bereits vorhandene Spielstände ohne diese
Daten werden weiterhin geladen. Nur zuvor besuchte dauerhafte Wrackfelder
werden beim Wiederherstellen wieder für Hintergrundpatrouillen geladen;
kurzlebige Ereigniswracks bleiben von der Ereignisverwaltung abhängig.

Die Routenberechnung nutzt für Drohnen eine begrenzte Sichtbarkeitsgraph-Suche
anstelle der großflächigen fünffachen A*-Rasterabfrage. Ein erfolgloser
Anflugversuch wird vorübergehend zurückgestellt; dieser rein transiente
Retry-Timer wird nicht gespeichert. Das Checkpointformat bleibt Version 1.

Rechtliche Meldungen bei erkannten Versuchen unbefugter Bergung gehen über
`SectorLegalRegistry.reportOffense` und deren vorhandene Idempotenzkennung.
Die normale Sperre fremder Wrackansprüche bleibt bestehen. Piratenduelle
benutzen die bestehende strategische Kampfsimulation.

## Sicherheitsdrohne: Kampfpose und Darstellung (2026-11-19)

In aktiven PvP-/NPC-Kämpfen ist die Position aus dem autoritativen
`StrategicCombatSnapshot` maßgeblich. Der lokale Drohnenzustand übernimmt
Position und Ausrichtung dieses Kampfteilnehmers, statt die Patrouillenroute
parallel zu simulieren. Das Checkpointformat der Sicherheitsdrohne bleibt
Version 1. Die zoomabhängige Darstellung des GC-87-R8-Sprites, dessen
Dauerrotation und die Unterdrückung doppelter Kampf-Overlays sind rein visuell
und benötigen keine zusätzlichen Spielstanddaten.

## Sicherheitsdrohne: Mk-III-Ausrüstung und Trümmerkontakt (2026-11-19)

Sicherheitsdrohnen übernehmen beim Start neuer Karrieren und beim Laden
bestehender Karrieren ein kompatibles Mk-III-Waffen-Loadout (alle aktiven
Hardpoints) sowie Hülle Mk III und Schild Mk III. Bei der Migration
bestehender NPC-Zustände bleibt das bisherige Verhältnis von Hüllen-HP
zu maximalen HP erhalten; der Schiffszustand verwendet weiterhin die
bestehende Sektoren-NPC-Persistenz. Die Aktualisierung ändert kein
Checkpointformat.

Kleine, nicht routenblockierende Trümmer lösen nun echte lokale
Kollisionskontakte aus und erhalten eine kurzzeitige Abstoßgeschwindigkeit.
Die sichtbare Schildkontakt-Animation (`shieldContactSeconds`) wird nur
zur Laufzeit berechnet und nicht gespeichert. Die Drohnenrotation dauert
acht Sekunden und ist ebenfalls rein visuell. Die Hintergrundkampf-
Trefferhistorie ist ein temporärer Renderer-Cache, kein Spielstandzustand.

## Security drone visual timing and combat effect cleanup (2026-11-19)

The security drone now renders at 18 screen pixels at normal zoom, retaining
camera-relative scaling; its rotation period is 16 seconds. Shield-hit arcs
are generated solely from the current authoritative strategic-combat
`shieldImpacts` entries and naturally expire at the combat effect lifetime.
No extra visual or checkpoint state is persisted. Finished NPC/player duels
no longer paint frozen beam/projectile/tractor-tether snapshots, since their
simulation clock stops at the winner transition. The existing career
checkpoint format and movement/weapon authorities are unchanged.

## Mining impacts and visual destruction effects (PR #372)

The mining beam contact inset, camera-scaled sparks and transparent dust are
render-only adjustments. The existing simulation-owned mining target, resource
extraction, laser activation and cargo checkpoint values remain unchanged.

The damage particle timelines and multi-stage ship/drone breakup visuals use
current combat hull integrity, existing combat snapshots, and transient
renderer-local timestamps. They are neither new combat authorities nor saved
entities. No new persistence field, save migration or checkpoint version is
required. These visuals must not change the PvP/career combat rules.

## Kampfwracks und Bergungsfelder (PR #373)

Ein zerstörtes Schiff in einem aktiven Bergungsfeld erzeugt ein neues
`SalvageWreck` mit eigener ID, einer von drei neutralen 3D-Rumpfformen und
verwertbaren Ressourcen. Der Wrackgenerator speichert selbst keinen Zustand,
sondern ergänzt das autoritative `SalvageField.wrecks`-Array. Damit verwenden
Spieler-Bergung, NPC-Bergung und Kollisionen dieselbe Objektinstanz.

**Persistenzgrenze:** Die neuen Kampfwracks überleben die Rückkehr aus dem
eingebetteten Kampf im aktuell laufenden Feld. Ein kompletter Karriere-
Save/Reload oder das Neuerzeugen eines verlassenen Felds ist hiermit
noch nicht garantiert. Für einen vollständigen Restore muss die erzeugte
Wrackliste samt abgebauten Mengen, IDs, Positionen und Varianten in den
Feld-Checkpoint aufgenommen werden. NPC-gegen-NPC-Gefechte und Kämpfe in
Minenfeldern erhalten noch keine entsprechende autoritative Wrackablage.

## Kampfruinen aus Minenfeldern und NPC-Gefechten (PR #374)

Die Career-Feldautorität verwaltet jetzt pro Sektor-Einsatzort dauerhaft
`combatWrecksByLocation`. Auch ein NPC-gegen-NPC-Gefecht im Hintergrund sowie ein
Spielerkampf in einem Minenfeld oder auf der Sternkarte kann ein Wrack hinterlassen.
Die `SalvageWreck`-Objekte werden von der Bergungsszene wiederverwendet und enthalten
stabile Kennungen, 3D-Varianten, Positionen und verbliebene Rohstoffmengen.
Bei Verlassen einer Bergungsszene werden abgebaute oder entfernte Kampfwracks
mit der Feldautorität abgeglichen.

Der optionale Checkpoint-Abschnitt ist rückwärtskompatibel mit älteren Saves.
Beim Laden wird die Wrackliste je Ort vor der Freigabe geprüft und geklont;
invaliden Koordinaten, unbekannten Varianten und übergroßen Listen wird
der Restore verweigert. Bergungsschiffe können ein vorhandenes Wrackfeld
auch an zuvor reinen Bergbaustandorten betreten.

## PvP-Testnavigation und Vollbilddarstellung (PR #375)

Die Modus-Auswahlleiste `1vs1 · PvP / FleetCombat · Test` ist reine
Darstellungslogik des Startmenüs. Beim Beginn eines Duells wird sie
ausgeblendet, nach Rückkehr zur Konfiguration wieder eingeblendet.
Der Zustand ist absichtlich flüchtig und wird weder im Karriere-Checkpoint
noch im Kampfsimulator gespeichert. Die Größenberechnung des
Lobby-Containers berücksichtigt die globale Systemkonsole, ohne
Kampfzustände, persistierte Karrieredaten oder FleetCombat-Konfigurationen
zu verändern.

## Kampfwracks: gemeinsame Bewegung und Auswahl (PR #376)

Die pro Einsatzort gespeicherten Kampfwracks übernehmen nun auch außerhalb
der Bergungsszene dieselbe physikalische Drift und 3D-Drehung wie Wracks in
Bergungsfeldern. Die Feldautorität aktualisiert ihre Positionen und
`rotation3d`-Werte auf dem Karriere-Tick, sodass der Save-Checkpoint
unmittelbar die aktuellen Posen erfasst. Während eines aktiven
Bergungseinsatzes oder eines eingebetteten Kampfes wird der separate Tick
für diesen Ort unterdrückt; die jeweils aktive Szenenphysik bleibt allein
zuständig. Minenfeld-Klickauswahl und deren Anzeigekarte sind rein flüchtiger
UI-Zustand und erweitern die Save-Struktur nicht.

## Physische Piratenkontakte im lokalen Bergbaufeld

Die Schildkontaktauflösung erweitert lediglich den vorhandenen, pro Feld
gespeicherten Live-Zustand der Piratenschiffe und Miner. Nach physischem
Kontakt werden betroffene Piraten-Routen verworfen, damit keine alte
Wegpunktliste die Kollisionskorrektur rückgängig macht; Miner mit Kontakt
planen ebenfalls neu. Die bestehenden Karriere-Checkpoints erfassen Position
und Route bereits. Es gibt weder ein zusätzliches persistentes Feld noch
eine neue Save-Version. Während des laufenden Kampfes bleibt der
Kampfsimulator alleinige Autorität über seine Beteiligten.

## Sicherheitsdrohne: lokale Schildkontakte und Darstellungsgröße

Die physische Schildkontaktprüfung nach dem Patrouillentick verändert
lediglich die bereits gespeicherte Drohnenposition und verwirft bei
Kontakt eine alte Route; dies wird durch den bestehenden
Sicherheitsdrohnen-Checkpoint erfasst. Die optische Größe ist reine
UI-Konfiguration. Keine neue Version oder Felder im Karriere-Save;
die bisherigen Sicherheits- und Kampfzustände bleiben kompatibel.

## Parallele native 1vs1-Duelle im PvP-Test (PR #381)

Der neue Zweifraktions-Test im FleetCombat-Reiter verwendet zwei unveränderte
`StrategicCombatService`-Duelle auf einer einzigen, gemeinsam integrierten
Arena. Die Testkoordinator-Instanz `parallel-native-duels.ts` hält den
flüchtigen Zeitpunkt und die Bystander-/Kollisionssicht, integriert Asteroiden
nur einmal pro Tick und reicht Originalkampf-Snapshots an das separate
FleetCombat-Zuschauerpanel weiter. Dieses benutzt vorhandene Visual-Bausteine,
jedoch nicht den normalen 1vs1-Renderer. Keiner dieser Werte gelangt in den
Karriere-Speicherpfad.

Die Standard-1vs1-Engine behält das bisherige Checkpointformat und den
normalen eigenen Asteroiden-Tick; die neue Option `sharedArenaPhysics` ist
standardmäßig deaktiviert und wird ausschließlich durch den PvP-Koordinator
aktiviert. Keine Änderung am Save-Schema, keine Datenmigration.

Die ursprünglich gesperrte Erweiterung auf 2 gegen 1 wird jetzt zusammen
mit allen Kombinationen von 1 bis 5 Schiffen im PvP-Test angeboten.
Ein gemeinsamer Verteidiger darf unter keinen Umständen zwei
Bewegungs-/Waffen-/Persistenzautoritäten bekommen.

### Variables Testflottenverhältnis (1–5 je Fraktion)

Der PvP-Koordinator erzeugt für jedes Schiff genau einen simulationsführenden
Kampfteilnehmer. Reguläre 1vs1-Paarungen verwenden die unveränderte Duelllogik;
überzählige Angreifer verwenden denselben Planungs-, Bewegungs- und Waffenpfad,
aber referenzieren den echten Verteidiger aus der Paarung. Dessen Zustand
wird nicht unabhängig kopiert oder ein zweites Mal als AI-Schiff getickt.
Der Unterstützer-Tick (`native-duel-support-tick.ts`) ist ausschließlich
flüchtige PvP-Testlogik. Keiner dieser Laufzeitverweise wird gespeichert;
Speicherformat, Wiederherstellung und Karriere-Autorität bleiben unverändert.

### Flottenwracks und gemeinsam benutzter Fluchtpunkt (PvP-Test)

Bei nativen Mehrschiffgefechten gehört der Fluchtpunkt der gemeinsamen Karte,
nicht den einzelnen Duellen. Erfolgreich entkommene Schiffe werden in der
flüchtigen Flottenkoordination als abwesend geführt und nicht mehr gezeichnet
oder als Kollisionshindernisse übergeben. Für zerstörte Schiffe entsteht
genau ein echtes Wrack als driftendes `CombatVisualAsteroid` im gemeinsamen
PvP-Feld. Das native Wrackmodell, Schiffszerfalls-Effekte, Rauch und Feuer
verwenden bestehende Rendering-Bausteine. Die Kampagnenfelder und deren
Wrack-Persistenz werden dadurch nicht verändert; alle neuen Wracks bleiben
auf die nur vorübergehend existierende PvP-Testarena beschränkt.

### Schutz des regulären 1vs1-Modus (PR #381)

Die Dateien `strategic-combat-renderer.ts`,
`strategic-combat-panel.ts`, `combat-damage-visual.ts` und
`combat-wreck-destruction-renderer.ts` entsprechen wieder bytegenau
dem Stand von `main`. Die Mehrschiffansicht verwendet stattdessen
`fleet-native-combat-renderer.ts`, `fleet-native-combat-panel.ts`
und eigene Ergänzungen für sichtbare Wracks und Schadenspartikel.
Die normale 1vs1-UI verwendet weiterhin ausschließlich ihre bisherigen
Dateien. Ein Regressionstest überprüft sowohl die Originaldateien
als auch die getrennte Verdrahtung und den unveränderten Default-Pfad
von `createStrategicCombatService` (ohne Fleet-Parameter).

Der Kampfdienst selbst bietet ausschließlich optionale PvP-Fleet-Parameter
mit unverändertem Standardwert. Normale 1vs1-Duelle integrieren ihre
Asteroiden weiterhin selbst und erzeugen unverändert zwei eigene
Combatant-Instanzen; nur der neue Fleet-Koordinator aktiviert
die gemeinsame Arena-/Zielreferenz-Unterstützung. Das
Karriere-Speicherschema bleibt unverändert.

### Native 1v2-Fortsetzung ohne Doppelautorität

Im flüchtigen FleetCombat-Koordinator können zwei Angreifer dasselbe
live referenzierte Ziel angreifen. Scheidet in einer 1v2-/2v1-Gruppe
der erste Gegner aus, kann der ursprüngliche Dienst ausschließlich im
PvP-Fleet-Modus den überlebenden Original-Combatant gegen den nächsten
noch lebenden Gegner weitersteuern; dieser hat bereits einen eigenen
nativen Dienst und wird nie ein zweites Mal als KI/Antrieb/Cooldown getickt.
Auch Fluchten bleiben nach dem Zielwechsel im temporären Fleet-Zustand
vermerkt. Die reguläre 1vs1-Simulation nutzt den unveränderten Standardpfad,
während der optionale Einseitentick ausschließlich flüchtige Simulation ist.
Es entstehen keine neuen Karriere-Speicherfelder und keine Migration.

### Allgemeine Flottenzielzuweisung (PvP-Test)

Die flüchtige FleetCombat-Koordination verwendet eine stabile
Schiffsinstanz pro Teilnehmer und führt keine zweite Kampf-Engine ein.
Sobald ein Kampf durch Zerstörung oder Flucht endet, wählt das
freigewordene Schiff einen räumlich nahen laufenden Kampf. Ist dort
ein befreundetes Schiff durch einen zusätzlichen Angreifer im Nachteil,
kann dieser zusätzliche Angreifer durch die Umschaltung seiner
vorhandenen einseitigen KI-Zielreferenz abgefangen werden. Paarungen,
die weiterlaufen, behalten ihre ursprüngliche physikalische
und taktische Autorität; fremde Schiffe werden weder geklont noch
doppelt bewegt oder mit doppelten Cooldowns versorgt.

Zerstörte und entflohene Schiffe bleiben in der ursprünglichen
temporären Flottenregistrierung erfasst, auch nach einem Zielwechsel.
Die reguläre 1vs1-UI, Kampagnen-Speicherung und die Karriere-
Checkpoint-Schemata werden dadurch nicht erweitert.

### FleetCombat-Rollenmarkierungen ohne persistente Autorität (PR #382)

Die getrennte PvP-FleetCombat-Ansicht zeigt für jede aktive 1vs1-Paarung
eine gemeinsame Kennung `D1` bis `D5`. Einseitig simulierte zusätzliche
oder nachrückende Schiffe erhalten stattdessen `+1` bis `+5`.
Aus aktuellen Treiber- und Zielreferenzen werden ausschließlich flüchtige
Anzeigeverbindungen abgeleitet; dabei entstehen weder neue Schiffsinstanzen
noch zusätzliche Bewegungsschritte oder KI-Entscheidungen.

Die Zielverbindungen können im FleetCombat-Test ausgeblendet werden,
ohne Simulation oder gespeicherten Zustand zu verändern. Der neue reine
Projektionshelfer `native-fleet-engagements.ts` ist als `derived`
klassifiziert. Die originalen 1vs1-Anzeigen, sämtliche
Karriere-Checkpoint-Schemata und der Wiederherstellungsablauf bleiben
unverändert.

### Nachrücken zum neuen FleetCombat-Hauptduell und Anzeigemenü

Fällt in einem temporären 1vs1 plus Zusatzangreifern der Hauptgegner
durch Zerstörung oder Flucht aus, bevorzugt der verbleibende Pilot einen
bereits gegen ihn kämpfenden Zusatzangreifer. Die Zielreferenz des
Originaldienstes wird auf das bereits existierende Schiff umgelenkt.
Wenn beide unveränderten KI-Eigentümer sich gegenseitig anvisieren,
wird diese Verbindung als neues Hauptduell dargestellt. Die beiden
Kampfservices bleiben ausnahmslos einseitige Treiber – keine Kopien,
kein zusätzlicher Physik-/KI-/Cooldown-Tick.

Das kleine FleetCombat-Anzeigemenü speichert ausschließlich
Browserpräferenzen (Linien, Rollen, Schiffsnamen, Manöver,
Boostanzeige, Duellübersicht, HUD und Meldungen) unter
`sojourn.fleet-combat.display.v1`. Es verändert keine taktischen
Eingaben und kein Karriere-Speicherschema. Das reguläre 1vs1
behält seine unveränderte separate Kampfoberfläche.

### Dynamische FleetCombat-Koordination in PvP und Kampagne (PR #384)

Der gemeinsame Einstieg `dynamic-fleet-combat.ts` verwendet denselben
nativen `StrategicCombatService` für die originale 1vs1-KI und die
einseitig gesteuerten zusätzlichen Teilnehmer. `career-fleet-encounter.ts`
übernimmt im laufenden Kampagnengefecht nahe NPCs (Patrouillen, Piraten,
Sicherheitsdrohnen), sofern der kurzfristige `fleet-conflict-manager.ts`
einen gültigen Feindkontakt meldet. Die Zielzuweisung und das Kampfbild
sind unabhängig davon, ob das Gefecht aus PvP oder der Kampagne stammt.

Der Fleet-Koordinator, seine aktuellen Zielreferenzen, die
Konfliktbeziehungen und beobachteten Angriffe sind **flüchtige**
Encounter-Daten. Die dauerhaften NPC-Rumpfwerte verbleiben im
bestehenden `SectorNpcState`; neue wirtschaftliche oder rechtliche
Besitzdaten werden nicht angelegt.

**Wichtige Einschränkung:** Aktuell serialisiert der vorhandene
Karriere-Kampfcheckpoint ausschließlich das ursprüngliche 1vs1-Duell.
Zusätzlich beigetretene Flottenteilnehmer, ihre Zielverbindungen und
vorübergehenden Feindschaften sind beim Laden eines laufenden
Mehrparteiengefechts **nicht vollständig wiederherstellbar**.
Ein vollständiger atomarer Fleet-Karrierecheckpoint samt Validierung
und Restore-Test ist für Save/Load-Parität weiterhin erforderlich.

### Zeitversetzte FleetCombat-Testkonfiguration (PvP)

Die neue Testlabor-Oberfläche verwaltet temporäre Einsatzgruppen
(Spieler, zivile NPCs, zwei Piratengruppen, Sicherheitsdrohnen) und
deren Einrückzeitpunkt ausschließlich in einer laufenden Testsitzung.
Diese Testlabordaten erzeugen **keine** zusätzlichen Karriere-
Save-Felder, Kontakte, Ausrüstung oder Spielerfraktionsbeziehungen.
Der gemeinsam verwendete `fleet-conflict-manager.ts` bleibt nur
für die Dauer des Testgefechts zuständig; die frühere Einschränkung
für Save/Load laufender Mehrparteiengefechte in der Kampagne gilt weiter.

### FleetCombat: echte GC-87-Drohnen und wiederhergestellte Duellverbindungen (2026-11-22)

Der neue, zustandslose Helfer `security-drone-weapon-loadout.ts` wird vom
bestehenden Kampagnen-Ausrüstungsdienst und vom PvP-FleetCombat-Testlabor
gemeinsam verwendet. Er wählt kompatible **Mk-III-Waffen pro aktivem
Schiffshardpoint**. Die Kampagne behält ihre bisherigen Mk-III-Schild-,
Hüllen- und Reaktor-Upgrades; das Testlabor verwendet dieselben Stufen und
die bestehende GC-87-Grafik über die `security-drone:`-Kennung.

**Persistenzentscheidung:** Die Änderung fügt keine neuen Karriere-Save-Felder,
Besitzer, Fraktionen oder gespeicherten Kampfobjekte hinzu. Bestehende
`SectorNpcState.installedComponents` und `hullHp` bleiben die maßgeblichen
Speicherwerte. Die Anpassung der temporären Duell-Verbindungslinien betrifft
nur den berechneten FleetCombat-Snapshot und wird nicht gespeichert.
Laufende Mehrparteiengefechte bleiben hinsichtlich des zusätzlichen
Fleet-Zustands weiterhin nicht vollständig checkpoint-/restore-fähig.

### Einheitliche native Kampfphysik und NPC-Weltzustand (PR #387)

Die Kampagne besitzt weiterhin die maßgeblichen `SectorNpcState`- und
`combatMovement`-Daten. Der gemeinsame native FleetCombat-Akteur
übernimmt bei Kampfbeginn Position, Flugrichtung und Geschwindigkeit,
wird während des Kampfes nur einmal physisch simuliert und synchronisiert
seine tatsächliche Bewegung auf den bestehenden NPC-Zustand zurück.
Die Umrechnung zwischen strategischen Sektorkoordinaten und lokalen
Kampfkoordinaten bleibt als temporärer Offset beim Encounter, ohne
neues Speicherfeld oder konkurrierende Bewegungsinstanz.

Für das PvP-Testlabor werden temporäre NPC-Profile aus den vorhandenen
`createSectorNpcEconomyStates`-Vorlagen kopiert. Ihre lokalen Miner
verwenden den bestehenden `createNpcLocalMiningService`, die
Sicherheitsdrohnen die vorhandene `AsteroidSecurityDrone`, beide mit
dem gemeinsamen Feld-Routing. Diese Daten werden **nicht** in der
Karriere persistiert und greifen nicht auf deren Wirtschaft zu.

Die bereits dokumentierte Save/Load-Grenze bleibt bestehen:
Zusätzliche Mehrparteien-Flottenakteure, kurzfristige Feindschaften
und ihre Zuordnungen sind noch nicht vollständig durch das
Karriere-Kampfcheckpoint erfasst. Die Änderungen in diesem Branch
beheben **nicht** diese separate Persistenzlücke.

Das Fleet-Labor hält das erzeugte Asteroiden- oder Wrackfeld für die gesamte Sitzung.
Arbeitsdienste buchen Fracht und Abflug über dieselben NPC-Wirtschaftstransaktionen wie
in der Karriere. Feldbestände, Fracht und Kamera des Labors sind sitzungsgebunden.
Die Karriere verwendet weiterhin ihre bestehenden Feld- und Wirtschaftseigentümer.

Scheidet der Spieler aus einem laufenden Mehrparteiengefecht aus, behält die
Kampagne sein letztes Kampfergebnis für Hüllenschaden, Position und Rückkehr.
Das Ergebnis gilt bis zur Auflösung des Gefechts und wird bei einem Zielwechsel
des überlebenden Gegners nicht überschrieben. Dieser Zwischenstand ist nur im
laufenden Gefecht verfügbar.

Patrouillenschiffe und Piraten verwenden im lokalen Feld denselben Verkehrsdienst.
Bestehende Feld-Checkpoints können weiterhin geladen werden. Die Liste der
Verkehrsschiffe kann zusätzlich reguläre Patrouillen enthalten. Die Rolle und
das Piratenabzeichen stammen aus dem zugehörigen Sektor-NPC. Gespeicherte Miner
prüfen ihren Abstand zum aktuellen Asteroiden, bevor Scan oder Abbau weiterlaufen.
Die Testaufstellung verwendet die Kampagnen-Gefechtsverwaltung im isolierten Feld.

Das FleetCombat-Testlabor startet eine isolierte Kampagnensitzung mit vorgegebener
Feldkarte und NPC-Aufstellung. Nur der Zeitplan der Ankünfte und der ausgelöste
Testangriff gehören zur Lobby. Das Testlabor bietet keinen Schreibzugriff auf
den Karriere-Spielstand. Die Kampagnen-Feldverwaltung besitzt auch die lokalen
Posen durchfliegender Frachter und zusätzlicher Begleitdrohnen. Beide werden
wie Patrouillen im bestehenden Verkehrs-Checkpoint erfasst.

Nach einem Feldgefecht behalten überlebende Schiffe im Feld ihre Position und
Geschwindigkeit im vorhandenen Verkehrs-Checkpoint. Sektor-NPCs übernehmen
wieder ihre lokale Tätigkeit. Entkommene Schiffe und kampfunfähige Besatzungen
verwenden die bestehenden Reise- und Bergungsdaten. Der Feld-Seed bestimmt
den Fluchtpunkt. Zeugen und die Liste der während eines laufenden Gefechts
entkommenen Schiffe gehören zur flüchtigen Gefechtssitzung.

Beim Nahscan und Abbau regeln NPC-Miner ihren Abstand zum driftenden Ziel
aus den vorhandenen Feldpositionen. Der Verkehrs-Checkpoint speichert weiterhin
Ziel-ID, Position, Arbeitsphase und Scanfortschritt.

Der Beitritt zu einem laufenden NPC-Gefecht überträgt dessen Laufzeitbesitz an den Spieler. Beteiligte NPCs und ihre Hull-Werte bleiben dieselben Karriereobjekte. Das Speicherformat bleibt unverändert.

### NPC-Feldkollisionen und native Gefechtsdarstellung (PR #390)

Kleine, nicht routenblockierende Trümmer werden von lokalen NPC-Minern
über dieselbe kontaktbasierte Impulsregel wie bei den Sicherheitsdrohnen
beiseitegeschoben. Ihre bereits vorhandenen Positionen und
`physics.velocity` werden weiterhin vom `AsteroidFieldWorld`-Checkpoint
gespeichert; die neuen `field-debris-contact.ts` und `npc-local-mining-contacts.ts` besitzen keinen eigenen
Zustand. Große Asteroiden bleiben solide Routenhindernisse.

Während nativer NPC-Gefechte besitzt ausschließlich der native
Kampfakteur die Bewegung. Die lokalen Miner-Kollisionen lassen diesen
Akteur aus; die Feldansicht kann vorhandene Kampfposen anhand derselben
NPC-ID darstellen, selbst bei einer vorübergehenden Übergabe aus der
Verkehrsliste. Diese Sichtdaten und die optionalen `?perf=1`-Messwerte
werden nicht persistiert. Weder Schema noch Save-Version, NPC-Identität,
Fracht- oder Wirtschaftszustand wurden verändert. Die bekannte
Save/Load-Grenze für zusätzliche Teilnehmer laufender Fleet-Gefechte
besteht weiterhin.

### Wiederherstellung eines Zweikampfs im gemeinsamen Flottenkoordinator

Ein bestehender Karriere-Kampfcheckpoint (Version 1) stellt weiterhin
beide Akteure, Arena, Kampfzustand und Zufallsfolge wieder her. Der
Kampagneneinstieg übernimmt den wiederhergestellten Dienst mitsamt diesem
Zustand als erstes Paar in den Flottenkoordinator. Dieser besitzt fortan
den Asteroidentick und ordnet den Positionsabgleich sowie spätere Beitritte
wie bei einem neu begonnenen Gefecht zu. Der ursprüngliche Auslöser und
zusätzliche Flottenteilnehmer fehlen im bestehenden Checkpoint-Format.
Für alte Speicherstände gilt daher der Spieler als Auslöser für die
Verstärkungslogik. Das Speicherformat bleibt bei Version 1.

### Kontakte im Flottengefecht und Speichersperre

Der Flottenkoordinator führt Rumpfkorrekturen und Greifhakenimpulse
pro Schiffspaar zusammen. Kontaktbuchungen pro Tick und visuelle
Zeitachsen sind flüchtig. Der aktive Spieler kann während eines
Raum- oder Entergefechts keine Karriere speichern oder aus dem
Einstellungsmenü laden. Version 1 und das Einlesen älterer
Spielstände außerhalb eines Gefechts bleiben kompatibel.

### Gemeinsame Körperwelt bei Feldgefechten

Gleichzeitige Begegnungen am selben Ort und mit demselben Feld-Seed
teilen sich die beweglichen Körper. Die Koordination verhindert einen
zweiten Drift-Tick und spiegelt Treffer, Traktorentnahmen und Verkehrsimpulse
zurück ins Feld. Der Koordinator, die Liste entfernter Körper und seine
Tick-Markierung sind flüchtig und bleiben außerhalb des Save-Formats.
Außerhalb von Gefechten gelten die bestehenden Asteroiden- und Wrackdaten.

Die finalen Positionen beendeter NPC-Feldgefechte werden im selben
Simulationsschritt an den Feldverkehr übergeben. Die Übergabeliste ist
flüchtig und wird beim nächsten Kampfschritt geleert. Das Save-Format
und die gespeicherten Felddaten ändern sich dadurch nicht.

## Kampfwracks: fünf visuelle Modelle (PR #391)

**Keine Speicheränderung.** Die fünf neuen Wrackvarianten ersetzen ausschließlich
geometrische Darstellungen zerstörter Schiffe. Das bestehende
`combatWreckVariant`-Feld bleibt als serialisierbare Zeichenkette erhalten;
ältere gespeicherte Werte (`miner`, `freighter`, `patrol`) werden beim
Rendern auf die neuen Silhouetten abgebildet. Physische Wrackobjekte,
Bergungsressourcen, Positionen, Drift und die Kampfautorität bleiben unverändert.
Die Trümmeranimation ist rein visuell abgeleitet und benötigt keinen
Checkpoint. Der Career-Snapshot-Vertrag erhält keine neuen Felder.

### Feldsimulation im FleetCombat-Test

Die Beschränkung auf das ausgewählte Feld gilt nur für den FleetCombat-Test.
Die Kampagne simuliert weiterhin alle bisherigen Felder. Die schnelleren
Geometrieprüfungen der Wegsuche ändern weder gespeicherte Routen noch deren
Format. Projektilskalierung und Performance-Messwerte sind reine Laufzeitdaten
und werden nicht gespeichert.

### Kampfwrack-Rotation und Nahansichtsdetails (2026-11-24)

**Keine Speicheränderung.** Die eigenständige visuelle Rotation und das
Taumeln einzelner Wrackfragmente werden ausschließlich aus der bestehenden
Wrackkennung, der Darstellungszeit und den vorhandenen Rotationswerten
abgeleitet. Es werden keine neuen physikalischen Körper und keine
zusätzlichen Save-Felder angelegt. Bergung, Treffer, Kollision und der
Career-Snapshot bleiben unverändert.

### Drohnenverstärkung in Feldgefechten

Eskortdrohnen können sichtbare Piraten auch während eines laufenden
Feldgefechts anfliegen. Der vorhandene Flottenkoordinator übernimmt den
Beitritt. Der Abfangkurs nutzt den bestehenden Routen- und Verkehrszustand.
Das Save-Format erhält keine neuen Felder.

### Automatische Enterkämpfe zwischen NPCs

Das Zeitfenster für gekoppelte NPC-Schiffe gehört dem laufenden Flottengefecht.
Die Kampfauflösung verwendet die vorhandenen Schiffsdaten und den Zufallsgenerator
des Duells. Das Zeitfenster wird nicht gespeichert. Für die resultierenden Hüllen
und Wracks gelten die bestehenden Regeln, das Save-Format bleibt gleich.

Die Rundum-Waffenwinkel und der kreisförmige Drohnenschild werden aus der
vorhandenen Drohnen-ID und Schiffsausrüstung abgeleitet. Die Sprite-Rotation
ist ein Darstellungseffekt. Dafür entstehen keine neuen Speicherfelder.

### FleetCombat-Wrackanzeige und visuelle Skalierung (2026-11-24)

**Keine Speicheränderung.** Native Flottenwracks aus dem gemeinsamen
Asteroiden-/Kampffeld werden auch bei benutzerdefiniertem Feldhintergrund
gezeichnet. Alle Kampfwracks werden rein visuell auf zwei Drittel ihrer
bisherigen Größe skaliert. Autoritative Position, Kollisionsradius,
Bergungsreichweite, gespeicherte Varianten, Schadenszustand und Drift
bleiben unverändert; die Darstellung erzeugt keine zusätzlichen Körper.

### Physische Kampfwracks in Bergbau- und FleetCombat-Feldern (2026-11-24)

**Keine neuen Save-Felder.** Gespeicherte Kampfwracks bleiben die bisherigen
`SalvageWreck`-Einträge mit unveränderten Rohstoffmengen. Die Bergbaukarte
verwendet für Schildkontakte, Asteroidenvermeidung und Routensuche dieselben
beweglichen Wrackkörper der Bergungssimulation. Kollisionsimpulse werden in
deren bestehende Position und Drift zurückgeschrieben, nicht in eine zweite
Kopie. Native FleetCombat-Wracks gelten als große, routenblockierende
Körper. Nur ihre physikalische Kategorie wird angepasst; Kollisionskörper,
Position, Bergungsressourcen und Speicherformat bleiben kompatibel.

### FleetCombat-Startaufstellung

Die Startaufstellung wird für das jeweilige FleetCombat-Testszenario aus
seinem Feld und der Teilnehmerliste berechnet. Sie wird nicht gespeichert.
Die normalen Einstiege in Kampagnenfelder nutzen dieselben Flugdienste mit
ihren bestehenden Startpositionen.

### Halbierte Kampfwrackdarstellung (2026-11-25)

**Keine Speicheränderung.** Die fünf Kampfwrackmodelle und ihre unabhängig taumelnden Fragmente werden ausschließlich beim Zeichnen von zwei Dritteln auf die Hälfte der ursprünglichen sichtbaren Größe reduziert. Physische Wrackradien, Kollision, Routenplanung, Bergungsreichweite, Rohstoffmengen und vorhandene Save-Felder bleiben unverändert.

Wracks aus laufenden Feldgefechten werden beim Abschuss in der bestehenden Feldwelt registriert. Größe, Position, Drift und Drehung bleiben beim Übergang erhalten und nutzen die vorhandenen Wrackdaten. Die Zuordnung zum zerstörten Schiff am Kollisionskörper gehört zur laufenden Kampfvisualisierung und wird nicht gespeichert.

### Feldsicherheit und Kampfwrack-Ablauf

Die Sektor-NPCs speichern die 180 Sekunden bis zur Ersatzdrohne über das bestehende Feld `combatRecoverySeconds`. Die Wiederankunft benutzt die vorhandenen Feldpositionen und Aufenthaltsdaten. Kampfwracks speichern optional ihre verbleibende Dauer über `remainingLifetimeSeconds` im vorhandenen Feld-Checkpoint. Ältere Kampfwracks beginnen beim ersten Tick mit zehn Minuten Restlaufzeit. Natürliche Wracks verwenden diesen Timer nicht.

Alte Konzessionen für Wracks aus Schiffszerstörungen werden beim Laden verworfen. Das bestehende Format für reguläre Bergungskonzessionen bleibt erhalten.

## Physischer Ressourcenkreislauf – Transaktionsgrundlage

Der bestehende EconomySimulationService kann Material in einem separaten Kampfwrack-Puffer
und in objektbezogenen physischen Beständen reservieren. Beide zählen zur Gesamtbilanz.
Funding, Entnahme und Rückgabe verändern weder Zielbestand noch externe Importe.
Optionale Checkpoint-Felder bleiben mit alten Pool-Snapshots kompatibel und werden validiert
und detached kopiert. Die Aktivierung an den Weltobjekten, die Wiederbefüllung regulärer
Felder und die Migration bestehender Feldbestände sind gesondert zu integrieren; ohne
Aktivierung bleibt die bisherige Allokation erhalten.

Asteroid physical stock includes uncollected mining chunks. The daily world balance records missing material as loss and refills only unclaimed, inactive, off-screen deposits from the existing reserve; restored stock entries are not registered twice.

Permanent salvage fields register existing material on first visit. Stored regular fields are refilled from the reserve on daily balance while off-screen and unclaimed. Components and temporary event wrecks are not regenerated by this balance.

New permanent career salvage fields use a deterministic regional-v1 seed and resource profile; previously stored seeds retain their old resource layout. All regular salvage fields are registered before background recovery. Daily NPC salvage reads the persistent field, respects claims, and skips the mounted scene to avoid double extraction. No new checkpoint owner is introduced.

Mounted sector salvage events and granted distress salvage rights commit their material from the existing reserve, including zero-stock entries. The daily balance returns remaining material from resolved or expired event stock IDs; event wrecks are never refilled by the permanent-field balance.

NPC event recovery uses the same event field, finite resource stock identifiers and funding path as player salvage. Existing component recovery is recorded on the shared wreck so it cannot be recovered twice. Remaining event material is returned on the daily expiry balance.

Daily reserve allocation now supplies the protected combat buffer before market production, capped at 20% of the current general reserve and five maximum-quality wrecks per material (145 steel, 60 machine-parts, 45 composite-plate). For resources with permanent field stocks, market production can use at most 65% of the remaining general reserve per day; the rest is available to the existing field balance. The first combat still bootstraps an uninitialized buffer from existing market material for compatibility; later wrecks never trigger emergency market consumption. All transfers use the existing checkpointed pools and do not change the target or imports.

Two additional permanent salvage locations occupy existing red pirate regions without modifying mining locations or danger-zone boundaries. Asteroid field checkpoints now optionally include detached mining chunks, validated against their original deposit and identity on restore. Chunk IDs continue above existing live IDs when mounting a scene. Loaded physical ore is reconciled before refill; old checkpoints without chunks remain readable.

The browser restore miner factory now forwards the same location/asteroid stock key as the new-game factory. Restored salvage patrol geometry uses the canonical regional field profile instead of generating legacy loot. Capture remembers the mounted salvage depletion and component state before composing the full career checkpoint; known permanent stock entries cap restored visible amounts without creating new material.

Player cargo provenance validation accepts static sector location IDs in addition to market IDs. Procedurally generated special-wreck and distress IDs remain valid historical origins after the event disappears; malformed event IDs and unknown ordinary locations are still rejected. No cargo quantities, prices or source identifiers are rewritten on load.

The resource balance report is derived from live markets, cargo and resource pools. It separates asteroid, permanent salvage, combat wreck, event and unclassified stock, and compares the sum against target plus imports minus recorded losses. Player and NPC customs confiscations now record exactly the material removed, including restored careers. No checkpoint schema change is required. NPC horizon diagnostics report discrepancies without silently balancing them away; controlled physical horizon tests require zero discrepancies.

Daily market production now recycles actual consumption plus up to 5% (rounded up) of the accumulated reserve above that day's consumption. Existing producers share this budget using their production weights; no new production sites or material are created. The combat-buffer priority and 65% daily cap for shared permanent-field resources remain unchanged. Raw ores without market producers remain available to physical field refill. No new persistent state or checkpoint version is required; existing saved reserve backlogs are returned gradually.

The economic horizon audit also runs a continuous 365-day headless NPC and physical field scenario at 180 simulated seconds per day, with intermediate reports at 90 and 180 days. It uses the existing career field world, local miner service, permanent salvage callbacks, NPC salvage events, and daily stock balance. The standard 33-ship economy, market transactions, customs and strategic combat continue in the same run. Material discrepancies are reported explicitly rather than corrected by the audit. The headless scenario does not mount player scenes or simulate local patrol/pirate collision traffic. It adds no persistent state or save schema changes.

NPC departure routing now uses the existing coordinate-based route planner when a ship is located at a dynamic salvage contact rather than a static world location. The selected fuel itinerary, destination berth and normal arrival logic remain unchanged. This corrects the mismatch between fuel quotation and actual route construction discovered by the integrated horizon audit. No checkpoint fields are introduced.

Mining-event bonus deposits in career fields now draw from the general reserve before becoming visible or collectible. Both local NPC mining factories and the player mining scene use the same bonus-funding callback. The asteroid claim registry optionally persists oreCapacities alongside remainingOre so discovered veins, including depleted ones, survive regeneration and save/load. Old checkpoints without oreCapacities retain their original generated capacities. Mining event losses continue to be reconciled during the daily field balance.

The integrated NPC audit supplies the actual world map to strategic encounters, so regional pirate restrictions and safe destination protections apply. Worker diagnostics identify per-ship location, phase, cargo, fuel and retirement; travel statistics track changes in successful runs across replacement generations rather than treating any historical trip as daily activity. When miners or salvagers have ended a work cycle and return to economic decision-making, they now sell remaining partial and mixed cargo before taking another work assignment. Active mining and salvage cycles still collect until their own exit condition. No new persistent state is required.

NPC continuity now retains the existing sector NPC slot IDs for cross-domain references and uses a replacement generation for a fresh ship and captain. Civilian losses return after 5–15 days, patrols after 3–10, pirates after 1–4; the civilian fund pays what it can and externalFunding records the remainder and refinancing. Civilian working capital is role-dependent (large cargo holds of 200 t or more use the higher threshold); three days below the threshold trigger capital restoration to three times the minimum. insolventSinceDay and refinancingCredits are optional sector NPC checkpoint fields; externalFunding is an optional population checkpoint field. New captains rebuild market knowledge. Ship upgrades and commercial purchases protect operating capital. Patrol contracts pay 2,800 CR per serviced-port arrival. Emergency refueling uses the existing wallet and ship fuel state: 500 CR call-out plus 30 CR per fuel unit, limited by actual cash and tank capacity. A stationary player can invoke the service from the star map; NPC routing uses it only if no ordinary feasible route exists from an unserviced location. No additional fuel or cargo state is stored.

Career worksite planning now treats `workLocationId` and `workResourceIds` as temporary worker assignments, not permanent occupation restrictions. Initial opening-scenario destinations are merely the first assignments. A completed or empty work cycle releases its assignment; `lastWorkLocationId` is an optional validated NPC checkpoint field used to discourage immediately revisiting the same field. The planner scores public regional resource profiles, personal market observations or reference prices, approximate return travel costs, risk tolerance, hull condition, competing workers and the value of the captain's own known concessions. Real route quotations reject unreachable outbound destinations. Daily review abandons depleted or very low-value NPC mining concessions and those of retired NPCs, never player claims. All local miner runtimes accept the full mobile mining roster; old local event checkpoints with a smaller roster remain readable and new event controllers are initialized deterministically. Existing physical stock ledgers and trade/side-trade state remain authoritative. The separate abstract economy fixtures without work planning keep their previous behavior; the career and integrated audit install the dynamic planner.

Worksite and concession valuation and worker side-trade forecasts now use the same age-based confidence function on personal market observations: 14 / (14 + age in game days), with a minimum weight of 0.25. The stored price, stock and observedDay remain unchanged; revisiting a market refreshes the observation. A side trade must still meet its ROI and profit thresholds after discounting the expected selling price, with full purchase costs retained. This is a conservative forecast, not live market access. Ordinary trade and cargo sales retain their existing age-dependent scoring. No new checkpoint state is required.

All civilian cargo carriers (freighters, miners, salvagers and patrols) now compare every cargo lot against known reachable sales markets. Route ranking accounts for estimated travel distance as well as net value and information age; freighters retain purchase-route evaluation. Resource workers retain one fixed work destination per side-trade decision, use ordinary cargo space only, and compare the actual fuel-aware outbound and onward route quotations with the direct work route. The detour is capped at 25% of the direct distance and 600 map-distance units, whichever is smaller; incremental fuel expense is deducted from the age-adjusted profit forecast. The onward quote conservatively assumes an empty tank and available refueling. Patrols sell existing cargo but do not buy goods speculatively (matching VOIDBOUND's resource-worker restriction); pirates retain their separate loot policy. No new saved state is introduced.

Trade and sale ranking retain the existing personality-dependent distance penalty; applying an additional universal distance divisor would suppress risk-tolerant long-distance trading. The scripted pirate resale regression uses a separate live pirate and fresh market fixture after the long-run audit, so retirement of simulated ships does not invalidate the transaction test. No checkpoint changes.

## Permanente Wrackfelder und Sicherheitsdrohnen (PR #405)

- Der bestehende `claims.wreckClaims`-Checkpoint erhält optionale `workers`- und
  `securityEscorts`-Daten pro Feld und Seed. Gespeichert werden lokale Position,
  Ausrichtung, Route und Arbeitsfortschritt; Hülle und Ersatzzeit verbleiben
  ausschließlich im sektorweiten NPC-Zustand.
- Ältere Spielstände ohne diese optionalen Daten initialisieren die lokalen
  Arbeits- und Patrouillenpositionen aus den vorhandenen NPC-Zuständen. Die
  GC-87-Ausrüstung wird außerhalb laufender Gefechte migriert.
- Permanente Wrackfelder teilen ihre Laufzeit beim Szenenwechsel; die abstrakte
  Ressourcenentnahme ist deaktiviert. Temporäre Ereignisfelder bleiben separat.
- Die vorhandene Versionsnummer bleibt unverändert. Die neuen optionalen
  Zustände werden bei der Validierung geprüft; Regressionstests müssen den
  neuen Save/Restore-Pfad bestätigen.

Wrackereignisse: zusätzlich gefundene Ressourcen werden aus dem bestehenden
Pool finanziert; Verluste werden sofort gebucht. Optionale `capacities` je
Wrack erhalten die tatsächlichen Lagerkapazitäten und neue Ressourcen-IDs beim
Laden. Alte Spielstände ohne `capacities` bleiben lesbar.

Die ausgelagerten Module für NPC-Verfolgung, NPC-Wirtschaftsvalidierung,
Piratengeometrie und Bergungs-Serviceverträge besitzen keine eigenen
Save-Register. Die bestehenden autoritativen NPC-, Kampf- und Feldzustände
bleiben unverändert zuständig. Alle fünf neuen Domainmodule sind im
Persistenz-Owner-Register einzeln klassifiziert.

## Laufzeitoptimierung und Mining-Verkehr (PR #405)

Die Navigationshindernisse sind aus vorhandenen Schiffspositionen und
Schildgeometrien abgeleitet und besitzen keinen eigenen Save-Zustand. Die
Bergungsphysik prüft ihren flüchtigen Körpercache anhand der aktuellen
Wrack-, Fragment- und Abschnittslisten einschließlich dynamischer Mitgliedschaft.
Unveränderte Körper und deren IDs werden wiederverwendet; beim Laden wird der
Cache aus den autoritativen Feldobjekten neu aufgebaut. Das Save-Format,
Integrationsschritte und die physische Kollisionsreaktion bleiben unverändert.

Die räumliche Vorauswahl der gemeinsamen Asteroiden-/Wrackkollisionen
verwendet numerische Zeilen- und Spaltenindizes statt String-Schlüsseln.
Kandidatenreihenfolge, Radien, Kontaktformeln und Integrationsschritte bleiben
unverändert. Nicht erreichbare Schildkontakte werden vor der Rotation
verworfen. Die temporären Indizes sind nicht Teil des Spielstands.

Die Hintergrund-Bergungsphysik fragt die bestehende Kampfzuständigkeit
ohne vollständigen Kampfsnapshot ab. Besitzprüfung, Feld/Seed-Zuordnung,
Simulationsreihenfolge, Zeitschritte und Save-Zustände bleiben unverändert.

Der Treibstoffplaner speichert unveränderliche Luftlinienabstände nur innerhalb
einer Anfrage und prüft einen finanzierbaren Direktflug vor der optimistischen
Tankstellensuche. Der A*-Routenplaner berechnet die identische untere Schranke
zum Ziel pro Knoten einmal. Suchreihenfolge, Kostenformeln, Gefahrenprofile,
Tankregeln und persistierte Routen bleiben unverändert. Keine neuen Save-Daten.

Die lokale Frachtanzeige hält ihre DOM-Zeilen bei gleicher Ressourcen-ID und
Reihenfolge montiert und schreibt nur geänderte Anzeigewerte. Diese rein
visuellen Referenzen besitzen keinen Spielzustand und werden nicht gespeichert.
Die zusätzlichen Messpunkte ändern keine Aktualisierungsintervalle.

Der gemeinsame prozedurale Renderer verwendet dieselbe gezeichnete Kontur
für Beleuchtung und Rand; der Clip wird vor dem Rand aufgehoben. Fertige
Asteroidensprites behalten keine zweite, unbenutzte Rohtextur. Die Änderung
betrifft ausschließlich flüchtige Darstellung, keine Geometrie der Physik,
Spielzustände oder Save-Daten.

Die gemeinsame Asteroidenintegration vermeidet temporäre Achsenobjekte bei
identischen Rand- und Impulsformeln. Der strategische Routenplaner verwendet
numerische Besuchsmarkierungen und unveränderte Gefahrenprüfungen. Die
Texturgenerierung berechnet dieselben Lattice-Werte pro Raster einmal.
Die Zeitverteilung autoritativer Feld-Ticks bleibt bis zu einer sicheren
modulübergreifenden Lösung unverändert. Keine neuen Save-Daten.

Lokale Rasterrouten speichern die Prüfung eines Gitterpunkts ausschließlich
innerhalb derselben synchronen Suche. Piraten wählen das nächste zulässige
Ziel ohne Render-Snapshots und Sortierung, bei identischer Priorität im
Gleichstand. Leere Kampfwracklisten erzeugen keinen temporären ID-Index.
Die autoritative Reihenfolge der Feld-Ticks und Save-Daten bleiben unverändert.

Der Kampagnenadapter übernimmt zerstörte Flottenakteure vor deren Ersatz.
Die Rumpfkonvertierung erhält die Lebendig/Tot-Grenze der nativen Engine.
Wracks nutzen bestehende persistierte Feldzustände und NPC-Ersatzgenerationen;
die Duplikatprüfung ist sitzungsgebunden. Kein neues Save-Schema.

## Zeitversetzte Feldsimulation (PR #406)

Die Mining-Hintergrundfelder werden in stabiler Feldreihenfolge innerhalb
des bestehenden 250-ms-Zyklus aktualisiert. Die Phase wird aus dem vorhandenen
persistierten `backgroundAccumulator` und der Feldreihenfolge abgeleitet.
Es entstehen keine zusätzlichen Checkpoint-Felder. Ältere Spielstände bleiben
lesbar; die Ausführungszeitpunkte innerhalb des Zyklus ändern sich.

Permanente Bergungsfelder werden innerhalb des bestehenden Sekundenzyklus
zeitversetzt aktualisiert. Der bisher flüchtige Bergungsakkumulator bleibt
flüchtig und beginnt nach dem Laden erneut bei null. Aktive Felder werden
weiterhin durch ihre lokale Laufzeit aktualisiert; die Hintergrundschritte
werden bei aktiver Szene übersprungen. Szenenwechsel können den Zeitpunkt
einzelner Hintergrundschritte innerhalb eines Zyklus verändern.

Die vier Mining-Teilschritte und die bisherigen Bergungs-Integrationsschritte
bleiben erhalten. Die geänderte Reihenfolge sektorweiter Ereignisse ist
durch Ressourcen-, Verlust- und Wrackbilanztests zu überprüfen. Die
Gefechtsindizes und Performance-Messpunkte sind rein flüchtig. Kein neues
Save-Schema und keine neuen Persistenz-Owner.

## Gemeinsame Navigationsgeometrie (PR #407)

Rotation, Streckenabstand, Kollisionsvorhersage und Schildabmessungen werden
in zustandslosen Kernfunktionen berechnet. Der Schildcache ist aus unveränderlichen
Schiffsdefinitionen ableitbar und enthält keine Live-Positionen. Kampftaktik,
Kontaktreaktionen, Bewegungszuständigkeit und gespeicherte Routen bleiben
unverändert. Keine neuen Checkpoint-Felder oder Persistenz-Owner.

Die feldbezogenen Verkehrsprovider lesen ausschließlich aktuelle Körper aus
den vorhandenen Mining- und Bergungsdiensten. Bei Szenenwechsel wird die
Spielerbindung gelöst; die Hintergrundquelle bleibt bestehen. Die Provider
sind aus dem Feldzustand ableitbar. Keine neuen Save-Daten. Die bisherige
Wegpunkt-Persistenz bleibt unverändert; geänderte Bergungsrouten erfordern
Wiederlade- und Langzeitregressionen.

Frachter, Patrouillen, Piraten und Sicherheitsdrohnen beziehen ihre
Navigationshindernisse aus der bestehenden Feldabfrage. Das Interzeptionsziel
bleibt von der regulären Hindernisprüfung ausgenommen, wo es das Manöver
erfordert. Die momentane Geschwindigkeit wird als abgeleitete Information
übergeben; sie ist kein zusätzlicher gespeicherter Zustand. Keine Änderung
an Kampfentscheidungen, Kollisionsreaktionen oder Integrationsintervallen.

Die gemeinsame Kontaktachse, Weltposition des Schildzentrums und bisherige
Kampfhüllenform sind reine Ableitungen ohne gespeicherten Zustand. Die
bestehenden Kontaktregeln, Grenzwerte und Zuständigkeiten bleiben erhalten.

Vorausschauende zivile Verkehrsprüfung verwendet nur die vorhandene
Route, Position und abgeleitete Geschwindigkeit. Ein wartendes Schiff
behält seinen gespeicherten Routenindex; kein neuer Timer, kein zweiter
Physikschritt und keine Änderung des Speicherformats.

Zivile Routen werden bei dauerhaftem Verkehrshindernis mit dem bestehenden
Routenplaner überprüft. Die Überprüfung der Spielerrouten ist wie die
bestehende Gefahrenprüfung flüchtig; NPC-Routen behalten ihre bisherigen
Checkpoint-Felder. Kein neuer persistenter Zustand.

Reguläre Miner- und Bergungsankünfte werden erst am freien vorhandenen
Feldtor materialisiert. Ein wartender NPC bleibt im vorhandenen Sektorstatus;
keine zusätzliche Warteschlange wird gespeichert. Explizite Startpositionen,
gespeicherte Arbeiter und Kampfrückkehrpositionen werden nicht verschoben.

Der Feldhindernisvertrag liegt unabhängig von den Routen- und
Verkehrsmodulen im Core. Damit besteht keine zyklische Importabhängigkeit.

Die zivile Vorfahrts- und Fortschrittsprüfung hält nur flüchtige Informationen
pro lebender Pose. Eine Ausweichposition wird nicht als zweite Position
geführt. Gespeicherte Routen und die reguläre Physik bleiben unverändert.

Die Ausweichpunkte werden auf die bekannten Feldgrenzen und realen
Routenhindernisse geprüft. Spieler-Autopilot und NPC-Feldfahrt verwenden
dieselbe Fortschritts- und Vorfahrtsentscheidung; der bestehende
Autopilot behält seine Bewegungsintegration und den Routenindex.

Begegnungsentscheidungen sind symmetrisch und nur per lebender Pose
referenziert. Wartezeit und Ausweichplanung sind flüchtig; beim Laden
werden sie aus den aktuellen Posen und Aufträgen neu aufgebaut.

Neutrale Kampfhindernisse verwenden die aus Schiffsdefinitionen abgeleitete
Schildgrundfläche und bisherige Hüllenkontaktregel. Native Kampfbeteiligte
bleiben Eigentümer ihrer Positionen und taktischen Radien; doppelte
Bystander-Einträge werden entfernt. Keine Änderung des Speicherformats.

Zivile Navigation und Kampf-Bystander-Abfrage lesen dieselbe flüchtige
feldgebundene Quelle lebender Schiffsposen. Die Bystander-Sicht kopiert
nur die momentane Position; sie ist keine zweite Bewegungsautorität.

Die Segmentprojektion für bestehende zivile und taktische Routen sowie
Drohnen-Sensorstrahlen ist eine zustandslose Core-Funktion. Die bisherigen
Kurze-Segment-Regeln und Kontaktgrenzen bleiben bei den jeweiligen Aufrufern.

Gemischte Schiffskontakte erhalten einen flüchtigen Korrektur-Handle auf
die lebende Feldpose. Der Feldbesitzer validiert ID, aktuelle Pose und
Kampfzustand vor der Positions- und Geschwindigkeitskorrektur. Der Handle
wird nicht gespeichert; die existierende Feldposition bleibt maßgeblich.

Die Geschwindigkeitskorrektur gemischter Kontakte respektiert die vorhandene
skalare Vorwärtsgeschwindigkeit ziviler Schiffe. Kein zusätzlicher
lateraler Geschwindigkeitszustand wird angelegt oder gespeichert.

Feldweite Kontaktzuständigkeit referenziert ausschließlich die lebenden
nativen Kampfschiffe. Paaransprüche werden pro Engagement-Schritt auf der
vorhandenen gemeinsamen Feldinstanz zurückgesetzt. Keine Save-Felder.

Feldweite Kontaktansprüche werden nur am expliziten Kampagnen-Schritt aktiviert.
Standalone-Flotten ohne diese Schrittgrenze behalten ihre lokale Paarliste.
Zerstörte oder entkommene native Actor-IDs sperren veraltete Feldspiegel.

Die native Flotten-Schrittfunktion delegiert die Hindernislisten an eine
separate Abfrage. Einzelne Kontaktpartner werden ohne temporäre Vollkarte
aufgelöst. Unveränderte Schrittgrenzen und Speicherzuständigkeiten.

Miner und bewaffnete Feldschiffe nutzen denselben definitionsgebundenen
Trümmerkontakt-Adapter. Der gemeinsame Festkörperfilter wird auch von
Sicherheitsdrohnen verwendet. Keine neuen Zustände oder Save-Felder.

Gemeinsame Kreis-Broadphase, Segmentprojektion und Zutrittsprüfung sind
zustandslos. Reguläre bewaffnete Feldankünfte nutzen dieselbe Zutrittsprüfung
wie Miner und Berger; explizite Kampf-Rückkehrposen bleiben erhalten.

Statische Festkörper werden nur innerhalb eines einzelnen Solver-Aufrufs
räumlich indiziert. Nach jeder Korrektur wird erneut gesucht, wobei die
bisherige Eingabereihenfolge erhalten bleibt. Keine persistenten Indizes.

Die Verkehrsrangfolge nutzt flüchtige Wartezeit-Buckets, keine neuen
Save-Felder. Save-/Load-Prüfung umfasst die vorhandenen Checkpoint-Tests
und einen realen Browser-Neustart. Die Feld-Kontaktliste wird nach
jedem Engagement-Schritt neu gebunden.

Bewegliche Schiffe am Ziel werden nur bei der geometrischen Routenplanung
als vorübergehende Belegung behandelt. Der tatsächliche Bewegungsschritt
prüft weiterhin alle Kontakte. Keine Änderung des Checkpointformats.

### Gemeinsame Projektregeln (PR #408)

Die gemeinsamen mathematischen, Handels-, Treibstoff- und Arbeiterfunktionen
besitzen keinen unabhängigen Zustand. Vorhandene Cargo-, Markt-, Schiffs- und
NPC-Checkpoints bleiben autoritativ; keine Änderung des Save-Schemas.

Die Zufallsgeneratoren bleiben pro Aufruf instanziiert; ihre bisherigen Seeds
und Wiederherstellungsverfahren bleiben erhalten. Keine neuen persistenten Daten.

Frachtraum bleibt im Spielerwirtschaftszustand und Komponentenbestand verankert.
Gemeinsame Kapazitätsberechnung ist abgeleitet; keine neuen Checkpoint-Felder.

Gemeinsame physische Ressourcentransfers speichern keinen separaten Zustand;
nicht angenommene Mengen gehen in den bestehenden Reservepool zurück.

Tankkapazität und Verbrauch werden aus der aufgelösten Schiffsdefinition
abgeleitet; bestehende Tank- und Schadensdaten bleiben im bisherigen Checkpoint.

Kampfaufbauten erhalten die nominelle Rumpflänge aus der Schiffsdefinition;
diese wird wie der übrige Setup beim Laden neu abgeleitet, nicht gespeichert.

Taktische Sensorparameter werden aus vorhandenen installierten Komponenten
abgeleitet. Keine Änderung der gespeicherten Sensor- oder Kontaktdaten.

Gemeinsame Worker-Scanfortschritte und Arbeitsbedingungen verwenden weiterhin
die existierenden lokalen Worker-Felder; keine neuen Checkpoint-Felder.

Piratenzugehörigkeit wird aus vorhandener Fraktions-ID oder Legacy-Markierung
abgeleitet; Schutzgeld nutzt weiterhin das bestehende Fraktionsfeld.

Schadensabsorption ist eine zustandslose Berechnung; Schild-, Rumpf- und
Subsystemzustände bleiben in den bestehenden Eigentümern und Checkpoints.

Simulationsschrittgrenzen bleiben unverändert (Kampf/Worker 0,08 s, lokale
Physik 0,05 s, Sektor 0,25 s). NPC-Ersatzvorlagen werden tief kopiert;
Wiederholungsaufrufe während laufender Erholung buchen keine weiteren Verluste.
Keine neuen gespeicherten Felder.

Die gemeinsamen NPC-Pose-Helfer erzeugen oder synchronisieren ausschließlich
Ansichten des bereits checkpointeten Sektor-NPC- und lokalen Worker-Zustands.
Sie besitzen keine eigene veränderliche Sammlung; die Position und der
Geschwindigkeitsvektor bleiben den vorhandenen Checkpoint-Eigentümern zugeordnet.
Der NPC-Salvage-Kontaktadapter delegiert an die bestehenden Schild- und
Bergungskontaktlöser und besitzt ebenfalls keinen zusätzlichen Save-Zustand.

### Gemeinsame Kontaktphysik (F03, in Arbeit)

Schiffs-Kontaktmasse wird aus vorhandener nominaler Länge und Shield-Hardpoints
abgeleitet; sie ist kein zusätzlich gespeicherter Wert. Asteroiden- und
Wrackmasse, Drift und Rotation bleiben bei den bereits checkpointeten
Feld-/Bergungsbesitzern. Combat-Feldkörper übernehmen `routeBlocking` aus diesem
Feldzustand; das optionale Feld ist eine Ableitung für den flüchtigen Combat-
Snapshot. Historische Snapshots ohne dieses Feld bleiben über den bisherigen
Kategoriefallback lesbar. Es entsteht keine zweite Save-Autorität und kein neues
Career-Save-Feld.

### Gemeinsame Flugphysik (F02)

Die neuen NPC-Piraten-Helfer werten vorhandene Sektor-NPC- und Drohnenwerte aus:
Verfügbarkeitsprädikate und Flugleistungsauflösung besitzen keinen eigenen
veränderlichen Zustand oder Checkpoint. Flugposition, Vektor und Manöverzustand
bleiben bei ihren bisherigen NPC-/Feld-Checkpoint-Eigentümern.

### Gemeinsame Kampfprofile (F06)

`ship-combat-profile.ts` leitet Kampfwerte aus vorhandenen Schiffsdefinitionen,
Komponenten und Crew-Fähigkeiten ab. Das Modul besitzt keine veränderliche
Laufzeit oder Checkpoint-Autorität. Der vorhandene Career-Combat-Checkpoint
behält Schild-/Hüllenzustand; Konfiguration wird beim Setup aus denselben
gespeicherten Besitzern neu berechnet. Keine Änderung des Save-Schemas.

### Gemeinsame Navigation (F04)

`local-space-route-flanks.ts` enthält zustandslose Geometrie- und
Flankensuchfunktionen. Die berechneten Wegpunkte werden von den bestehenden
Combat- und Feldschiff-Objekten gehalten; der neue Helfer erhält weder eine
eigene Save-Autorität noch zusätzliche Checkpoint-Felder. Bestehende
`routeState`-Besitzer und deren Wiederherstellung bleiben unverändert.

### 1v1-PvP-Testausrüstungen

Die voreingestellten Ausrüstungen für die beiden 1v1-PvP-Testschiffe sind
flüchtige Duel-Entwürfe aus dem Startbildschirm. Waffen, Minen und Komponenten
werden für das jeweilige Duell konfiguriert; sie ändern weder den Career-Snapshot
noch die gespeicherte Karriereausrüstung. Es entstehen keine zusätzlichen
Checkpoint-Felder und keine Save-Migration.

## F08 – Gemeinsame lokale Arbeitsgeometrie (Teilschritt)

`src/systems/local-space/local-space-work-geometry.ts` mit
`workSurfaceDistance`, `workPointFromDirection` und `withinWorkRange` enthält
zustandslose Geometrie für Arbeitspositionen. Spieler- und NPC-Mining sowie
Spieler- und NPC-Bergung verwenden dieselbe Berechnung für Oberflächenabstand
und Reichweitenprüfung. Zielradius, Standoff und Toleranz bleiben fachliche
Parameter. Die Funktionen besitzen keinen eigenen Zustand; es gibt keine
Änderung am Career-Snapshot, an Checkpoints oder am Save-Schema. Der gemeinsame
Schiffskörper-Renderer unter `src/ui/ships/field-ship-sprite.ts` zeichnet nur
Canvas-Pixel aus dem existierenden View-/Combat-Zustand und besitzt ebenfalls
keinen persistierbaren Zustand. NPC-Salvage speichert den laufenden Scan als
normierten Fortschritt weiter im vorhandenen NPC-Checkpoint. Die gemeinsame
Inspektionsdauer ändert die Restzeit laufender Scans beim Restore; der
gespeicherte Arbeitsakkumulator behält seine bestehende Eigentümerschaft und
wird mit der aus aktuellem Schiff, Komponenten und Crew berechneten gemeinsamen
Zyklusdauer fortgesetzt. Mining-NPC-Checkpoints bewahren ihren vorhandenen
`miningAccumulator` ebenfalls unverändert; die verbleibende Arbeit läuft nach
Restore mit der Zyklusdauer aus dem aktuellen Mining-Modul, der Laserzahl und
dem Crewfortschritt weiter. Save-Shape und Persistenzzuständigkeit bleiben
gleich.

Die lokale Spieler-Bergung bewahrt ihren laufenden Arbeitsauftrag nun über den
Combat-Eintritt und die Rückkehr innerhalb derselben aktiven Szene. Der
Combat-Ownership-Schalter ist flüchtige Laufzeitsteuerung; es wurde kein
zusätzlicher Career-Checkpoint, Save-Feld oder Restore-Pfad eingeführt.

## Flugkurskorrektur und Fluchtfeuer, 2026-11-29

Der lokale Autopilot übernimmt Zwischenwegpunkte im Vorbeiflug und behält den
bereits checkpointeten physischen Schiffsimpuls. Der verbleibende Kurs wird nur
aus der laufenden Route und Schiffsposition abgeleitet; dafür entstehen weder
neue gespeicherte Wegpunkt-/Fortschrittsfelder noch eine Änderung am
Career-Save-Schema. Die zivile Kursdarstellung ist ein View aus denselben
flüchtigen Routendaten.

Fliehende Combat-Schiffe verwenden die vorhandene Taktik- und Pose-Autorität.
Feuerberechtigung nutzt die bestehenden Waffen-Cooldowns, Reichweiten, Winkel
und Schussbahnprüfungen; es kommen keine gespeicherten Kampf- oder
Checkpoint-Felder hinzu. Der industrielle Traktorwurf behält die bestehenden
Schild- und Rollenbedingungen. Es gibt keine neue Schild- oder Wurf-Persistenz.

## Globale Pause und PvP-Testkarten (PR #415)

Der Pausenstatus ist flüchtige Controller-/UI-Laufzeitsteuerung und wird beim
Neustart auf „nicht pausiert“ zurückgesetzt. Er verändert weder den Career-
Snapshot noch Simulationswerte; während der Pause werden Simulationsschritte
ausgelassen, Eingaben und Szenendarstellung bleiben aktiv. PvP-Kartenvorgaben
sind flüchtige Test-Lobby-Auswahlen. Es entstehen keine neuen Speicherfelder,
Checkpoints oder Save-Migrationen.

## FleetCombat-Piratenauswahl im Testlabor

Die explizit konfigurierten FleetCombat-Testpiraten bleiben unabhängig von der
Gefahrenstufe der Testkarte aktiv. Die Ausnahme gilt nur für das temporäre
Testfeld; NPC-, Kampf- und Career-Snapshots sowie das Save-Schema ändern sich
nicht.

### Frachter: Frachtaufträge und Notsignale

Der optionale Freight-Checkpoint liegt in der bestehenden Player-Society-Sektion.
Er speichert aktive Auftragsmengen, Tagesangebote, verbrauchte IDs, Signalziel und
letztes Ergebnis. Auftragsfracht ist weiterhin normale, bilanzierte Spielerfracht;
kein zweites Lager. Veylan und Mercator nutzen das bestehende Rufregister. Alte
Spielstände ohne beide Haus-IDs werden mit neutralem Ruf migriert. Der Adapter
für erfolgreiche Marktverkäufe ist transient und wird nach dem Laden gebunden.
Tests prüfen reale Übertragung, Save-Roundtrip und einmaligen Rufwechsel.

Ein Frachtnotruf-Hinterhalt übergibt vorhandene Korsaren an dieselbe native
Flottenkampfinstanz; keine künstlichen NPCs oder zusätzlichen Kampfzustände.
Speichern während Gefechten bleibt gesperrt.

Der Frachtnotruf hält vorhandene NPCs über die normale isManaged-Policy bis zum
Ende des dreitägigen Angebots fest. Die NPC-Auswahl wird nicht erneut gewürfelt.

### Sichtbarkeit von Frachtaufträgen

Die Auftragsliste öffnet sich beim Frachter direkt im Frachtbereich. Die
Sternkarte leitet ihre Frachtmarkierungen und Notrufmeldungen aus demselben
bestehenden Freight-Checkpoint ab. Keine neuen persistierten Felder oder
Änderungen an der Warenbilanz. Der Browser-Neustarttest prüft zusätzlich die
Erzeugung realer Angebote in einer neuen Karriere.

### Gefahrennebel an festen Kartenorten

Reine Darstellungsänderung. Aus unveränderten festen Location-Koordinaten und
Gefahrenstufen werden weiche visuelle Kerne abgeleitet. Sie werden weder
serialisiert noch für Routenplanung, Piraten-KI oder Ressourcen verwendet.
Dynamische Wracks verändern den Nebelatlas nicht. Der Regressionstest prüft
alle festen Orte mitsamt ihren Symbolrändern; die bestehende Gefahrengeometrie
und der Spielstand bleiben unverändert.

## Wrackkonzessionsdiebstahl und gemeinsame Rechtslogik (PR #417)

**Keine Speicheränderung:** Das gemeinsame `SectorLegalRegistry.reportClaimTheft()`
erzeugt bei bestätigtem Diebstahl die bereits persistierten LegalCharge-Einträge
mit dem bestehenden Entschädigungsfaktor. Teilzahlungen, Gläubiger, Fahndung
und Vorfall-IDs für Mining bleiben im unveränderten Rechtsregister-Checkpoint.
Bergungsansprüche und verbleibende Wrackressourcen bleiben im bestehenden
WreckClaimRegistry-Checkpoint; geborgene Materialien und Komponenten
werden wie bisher in Spieler-/NPC-Fracht und Wirtschaft verbucht.

Die Beobachter-Callbacks und Sensor-Sichtprüfung sind abgeleiteter
Laufzeitzustand und werden beim Aufbau der Feldszene bzw. des Hintergrundfelds
neu gebunden. Ungesehene Bergungsdiebstähle erhalten in diesem Teilschritt
noch keinen nachträglichen Beweisdatensatz. Es gibt weder neue Domainmodule
noch eine Schema- oder Versionsänderung.

Der Bergungs-Collector ist ein zustandsloser Controller-Adapter; die
Initialpositionen im FleetCombat bleiben flüchtige Testdaten. Der Drohnen-
Regressionstest prüft tatsächliche Entnahmen, Sichtkontakt und NPC-Zahlungen.

Der Roundtrip in `tests/operations/legal-claims-settlement.test.cjs` prüft,
dass eine anteilig beglichene Bergungsforderung nach Wiederherstellung nur
noch den offenen Betrag überträgt und alte Vorfall-IDs nicht erneut abrechnet.

## Folge zu PR #417: persistente Beweise für Konzessionsdiebstahl

Der Rechtsregister-Checkpoint (Version 2) erhält die optionale Liste
`claimTheftEvidence` für tatsächlich entzogene, noch nicht bestätigte
Eigentumswerte. Bestehende Spielstände ohne diese Liste laden unverändert.
Der Vorfall bindet Feld, Ziel, unveränderliche Schiffs-ID und ursprünglichen
Gläubiger; auch nach Ablauf der Konzession bleibt die Forderungsgrundlage
erhalten. Ohne Sichtprüfung gibt es keine Forderung. Erst die Bestätigung
erzeugt über `reportClaimTheft()` die bestehende Entschädigung und entfernt
den offenen Beweis. Stabile Vorfall-IDs und die bestehende Rechtssequenz
verhindern Doppelabrechnung. Keine zusätzliche Save-Sektion oder Version.

Die lokale Szene und das Hintergrundfeld prüfen offene Vorfälle einmal pro
Simulationssekunde gegen die aktuellen physischen Schiffskörper desselben
Wrackfeldes und derselben Rumpfkennung. Die direkte Entnahme bleibt sofort
prüfbar. Eigentümer verwenden die vorhandene Scanner-/Crew-Formel und
Energie-/Modulprüfung; Wracks blockieren weiterhin die Sichtlinie.
Verweigert ein NPC die Zahlung, wird die vorhandene Fahndungslogik genutzt.
Ein sichtbarer NPC-Eigentümer oder eine Sicherheitsdrohne kann das bereits
vorhandene native NPC-Gefecht mit aktuellen Positionen, Winkeln und Impulsen
beginnen. Spieler-Eigentümer werden nicht automatisch in ein Gefecht gezwungen.
Scan-Takt und Gefechts-Callbacks sind flüchtige Laufzeitdaten. Mining behält
seinen bestehenden mengenbezogenen Beweis-Checkpoint; beide Berufe nutzen
das gemeinsame Rechtsregister, die gleiche Entschädigung und NPC-Zahlungslogik.

## Gemeinsame Routenfolge und Festkörperkontakt, 2026-11-30

NPC-Feldrouten verwenden den bestehenden Autopiloten samt dessen
Wegpunktfortschritt. Neue Routen enthalten den Startpunkt im bestehenden
`points`-Array; ältere Routen mit Index 0 bleiben lesbar. Die Combat-
Routenherkunft ist flüchtige Navigationssteuerung und kein neues Save-Feld.
Hindernisradius und Driftgeschwindigkeit werden aus vorhandenen Körperdaten
abgeleitet. Kontaktimpulse ändern die bereits checkpointeten Posen. Keine
Änderung der Career-Save-Version oder ein zusätzlicher Zustandsbesitzer.

Arbeitsziel-Refresh und die gemeinsame Kandidatensuche verwenden nur
vorhandene Routen-, Ziel- und Körperdaten. Ein nicht erreichbares Ziel
hat keine abgeschlossene Route; es entstehen keine neuen Save-Felder.
Der Spieler-Kollisionsimpuls wirkt auf den bestehenden XY-Vektor.

Der gemeinsame Router speichert weiterhin bestehende NPC-Routenpunkte
und Index. Combat behält seine bestehenden Restwegpunkte als transienten
Adapter; die Zielregion und Routenherkunft sind abgeleitete Flugdaten,
kein neues Career-Save-Feld. Bewegte Hindernisse verwenden die vorhandenen
autoritativen Posen. Keine Änderung der Save-Version. Die neue
Flucht-/Kontaktregression und der Career-Browser-Smoke sind noch nicht
ausgeführt.

## Gemeinsamer Schub und Recovery, 2026-12-01

Die gemeinsame Routenwiederholung speichert nur eine flüchtige Wartezeit pro
laufender Pose. Die aktiven Ziele und gespeicherten Routen behalten ihre
bisherigen Felder. Kontaktauflösung verwendet vorhandene Live-Posen statt
Drohnenkopien. Keine neue Save-Version oder Migration; Save/Load-Abnahme
für diesen Branch noch offen.

### F02 – gemeinsame Arbeitspositionshaltung (PR #421)

Mining und Bergung delegieren an den vorhandenen gemeinsamen
Positionshalter. Zielgeschwindigkeit/Drift ist ein abgeleiteter Eingabewert
des vorhandenen Feldkörpers, kein neuer Save-Owner. Keine Änderung des
Save-Schemas; unveränderter Restore-Vertrag. Multifield-Restore-Parität
bleibt ein offener Regressionstest.

### F02 – physische Ausfallautorität (PR #421)

Engine-/Power-Autorität ist ein abgeleiteter Befehlsparameter, kein neuer
Save-Owner. Combat nutzt die bestehenden Subsystem-/Brownout-Werte;
zivile Flugprofile akzeptieren dieselben Eingaben. Der bestehende
Kampfrückkehrvertrag besitzt keine dauerhafte zivile Subsystemquelle.
Keine Änderung der Save-Version oder des Reparaturverhaltens.

PR #421: `AsteroidFieldWorld` now captures optional per-asteroid motion (ID,
position, rotation, velocity and spin) in the existing field checkpoint. Ore
and scans remain owned by the claim registry. Restore validates identities
and finite motion, constructs patrol geometry from the seeded field and
restores live positions before worker creation. Older checkpoints without
motion retain the existing regeneration fallback; the save version stays 1.

## F05/F07 – Manöverzustand und Feldzuständigkeit, 2026-12-02

Der Manöver-Reset besitzt keine eigenen Zustandsdaten. Die bisherigen
Combat-Actor-Felder bleiben im vorhandenen Combat-Checkpoint.
Tick- und Kontaktansprüche, Live-Body-Bindings und Snapshot-Revisionen
sind flüchtige Laufzeitdaten. Der vorhandene Asteroid-Motion-Checkpoint
beschreibt die überlebenden Körper; entfernte IDs werden nicht erneut
generiert. Ältere Saves ohne Motion-Liste bleiben lesbar. Keine neue
Save-Version oder zusätzlicher persistenter Owner. Die erneute
Save/Load- und Regressionstest-Ausführung bleibt Bestandteil der CI.

F07: Geometry-only arena blockers use temporary immovable contact descriptions
in the existing contact solver. They own no additional checkpoint data;
existing arena obstacle IDs and positions remain the source of truth.
Installed tractor power remains part of the existing component loadout.

Combat plan metadata (02.12.2026): optional targetShielded and postureSince
belong to the existing CombatStrategyPlan owned by the combat actor. The
existing detached snapshot and captureCareerStrategicCombat JSON capture
already copy the complete plan; older version-1 saves may omit both values.
No alternate save schema. Missing metadata is established at the next review.

Autocannon visualAim (02.12.2026) is optional launch-event metadata on the
existing MutableProjectile. The native combat JSON checkpoint already copies
the projectile; legacy saves fall back to the original snapshot target.
No separate projectile authority or schema version is introduced.

Field traffic progress (02.12.2026): recovery timers and committed departure
are optional JSON state on the existing physical actor. Miner and armed
traffic checkpoints already copy their actor; the drone explicitly copies
this state. Pairwise object identity maps are transient. Legacy checkpoints
may omit progress. Multi-field reload parity remains a mandatory test.

## Berufsregister und Rangvorschau (PR #424)

Das Berufsregister liest bestehende, bereits persistierte Auftrags- und
Rufdaten. Der neue UI-Zugangsparameter `careerLevel` ist noch kein
persistenter Fortschrittswert; ohne autoritative Quelle gilt Rang 1.
Sperrstatus, ausgewählter Reiter und aufklappbare Vorschau sind abgeleitete
Darstellungsdaten. Bestehende Verpflichtungen bleiben abrechenbar.
Es gibt keine Änderung am Save-Schema oder einen neuen Save-Owner.
Die spätere echte Berufsprogression benötigt einen kanonischen Owner mit
Checkpoint und Restore-Regressionen.

Die Sternkarten-Sichtbarkeit und Auftragszugänge verwenden dieselbe reine
Rangprüfung wie die UI. Keine zusätzliche persistente Zustandsquelle.
Bereits angenommene Aufträge bleiben sichtbar; kein Save-Schema-Wechsel.

## Sicherheitsdienst (PR #424)

Der vorhandene PatrolCareerService besitzt Kontrollzähler, Tagesbelege und
eine optionale inspectionTargetId im bestehenden versionierten
CareerPatrolCheckpoint. Alte Saves bleiben gültig. Fracht, Geldstrafen und
Prämien nutzen bestehende NPC-, Spieler- und Ressourcen-Owner.

Die Kontrollbegegnung benutzt den normalen lokalen Kartendienst, die
gemeinsame Scan-Uhr, den normalen Ausgang und bestehende Feldnavigation.
Es gibt keinen eigenen Scan-Owner und keine separate Patrouillen-UI mehr.
Die lokale Kontaktpose und laufende Messung sind flüchtig. Der dynamische
Freiraum wird nicht als Asteroidenkonzession gespeichert. Speichern bleibt
während des lokalen Einsatzes wie bei den übrigen lokalen Szenen gesperrt.
Der Auftrag wird bei Abschluss oder Verlassen des Einsatzes beendet.
Die Regression prüft Auftragsidentität, Fracht, Auszahlung, den normalen
Ausgang, bestehende NPC-Navigation und die gemeinsame Messzeit.

Anhaltebefehl, Warnschusslaufzeit und lokale Befehlsphase sind flüchtige Zustände des bestehenden Kontrollauftrags; keine neue Save-Version oder Waffenzustandsquelle. Der gemeinsame Gefechtsdienst erzeugt einen einzelnen absichtlichen Fehlschuss ohne autonome Kampfticks. Nach erfolgter Eskalation greift die normale Gefechtsauflösung.

Funkpuls und Scan-Anflug sind flüchtige lokale Befehlszustände; Navigation und Scan-Uhr bleiben die vorhandenen Dienste.

Schiffskontakte nutzen dieselbe Schild-/Hüllenschadensverarbeitung wie Feldkontakte; kein zusätzlicher persistenter Schildzustand.

Runtime-Optionen wurden aus der Präsentationsschicht in einen gemeinsamen Controller-Helper extrahiert, ohne zusätzliche Autorität oder Save-Daten.

Die erste Abflugroute des Kontrollziels wird mit dem vorhandenen Routenworker vorbereitet. Der bestehende Feldautopilot übernimmt danach die Route. Die Vorbereitung bleibt flüchtig.

Der lokale Patrouillencontroller wurde in Feldinitialisierung und Einsatzsteuerung
aufgeteilt. Beide Module verwenden denselben flüchtigen Kontaktzustand;
Save-Schema, Zustandsautorität und Gameplay bleiben unverändert.

## Einheitliche Minenbestückung und Schadenswerte (PR #425)

Installierte Minenmodule behalten ihre bestehenden IDs und ihre bisherigen
Loadout-Slots. Neue Kampfaufbauten leiten zwei Minen je belegtem Slot aus
dem vorhandenen Loadout ab, identisch für Spieler, NPCs und PvP. Der laufende
Combat-Checkpoint bleibt Eigentümer von Minenvorrat, ausgelegten Minen und
Cooldowns; beim Restore wird bereits verbrauchte Munition nicht aufgefüllt.

Die Minendefinitionen verwenden die bisherigen nativen Kampfschadenswerte
als kanonische Werte. Historische Combat-Snapshots mit den optionalen
`combatShieldDamage`- und `combatHullDamage`-Feldern bleiben durch die
bestehende Fallback-Auflösung kompatibel. Leistungsboni neu aufgelöster
Module wirken auf den kanonischen Schaden. Keine neuen persistierten Felder,
kein neuer Save-Owner, keine Änderung der Save-Version. Die bestehenden
Career- und Combat-Regressionen sowie die neue Minenparitätsprüfung sind
Bestandteil des Quality Gates.

## Waffenlabor 03 – rein visuelle Effekte (PR #426)

Schuss- und Trefferanimationen leiten ihre Geometrie aus bestehenden
Kampfsnapshots, Ereigniszeiten und der Kameraskalierung ab. Die neuen
Renderer halten keinen persistenten Zustand. Schadenswerte, Munition,
Feuerrate, Flugbahnen und die vorhandene Checkpoint-Autorität bleiben
unverändert. Kein neues Save-Feld, keine Migration oder Save-Version.
Die visuellen Regressionen prüfen die Darstellung und das Ablaufen
von Effekten; bestehende Career-Regressionen bleiben unverändert.

## Waffen-VFX: bewegter Hardpoint und getrennte Impulse

Der laufende Ionenlaser liest seinen Ursprung bei der Snapshot-Erzeugung
vom bestehenden Waffen-Hardpoint des Schützen. Der physische Trefferpunkt
und die gespeicherte Abschussgeometrie bleiben unverändert. Railgun und
Ion Cannon zeichnen nur flüchtige Impulse bis zur bestehenden Trefferzeit.
Es entstehen keine persistierten Felder, Zustandsbesitzer oder Migrationen.

## Waffen-VFX: konstante Quermaße

Strahlwellenlänge, Queramplitude und Punktabstand sind feste Weltmaße;
Schussdistanz verändert nur die Position oder die Länge des Strahls.
Die bestehende Kameraskalierung bleibt erhalten. Keine Änderung von
Kampfsnapshots, Save-Feldern, Trefferzeiten oder Schadenswerten.

## Raketenstart: Ausstoß, Zündung und Beschleunigung

Der bestehende MutableProjectile enthält für neue Raketen eine optionale
missileAgeSeconds, die zusammen mit Position, Geschwindigkeit und TTL über
den vorhandenen nativen JSON-Kampfcheckpoint kopiert wird. Altstände ohne
Startuhr behalten ihre gespeicherte Geschwindigkeit und gelten als gezündet.
Die Uhr läuft nur mit der Simulation; der Snapshot übergibt sie an die
bestehende Darstellung. Keine neue Speicherautorität oder Schemaversion.

Replay-Regression: Die drei historischen SHA-256-Referenzen bleiben mit
der früheren Konstantgeschwindigkeit als isolierter Testvariante erhalten.
Der produktive Raketenflug wird für alle drei Seeds auf deterministische
Wiederholung geprüft; Seed 7 erhält zusätzlich die neue, im CI-Lauf
47290088808 ermittelte exakte Snapshot-Referenz. Keine Referenzprüfung
wird übersprungen; die alte Flugregel ist nur im Test verfügbar.

## Waffen-VFX: Fadenblitz und lokale Trefferanker

Schild- und Hüllentreffer speichern optional targetLocal am vorhandenen
Impact-Ereignis. Ein erfolgreicher Ionenlaser speichert denselben lokalen
Kontakt am vorhandenen Beam. Der native Kampfcheckpoint kopiert diese
Felder; Altstände ohne Anker verwenden weiterhin die Weltkoordinaten.
Kollision, Schaden und ursprüngliche Trefferposition bleiben unverändert.
Der historische Physik-Replay ignoriert ausschließlich das neue visuelle
Metadatum; ein separater Test prüft die Ankerprojektion.

Auch der Unified-Flight-Replay (Railgun/Autocannon) ignoriert ausschließlich
`targetLocal` im historischen Snapshot-Digest. Alle bestehenden SHA-256-Werte,
Bewegungsmetriken und Determinismusprüfungen bleiben unverändert.

## Minen-Sprites und visuelle Eigenbewegung (PR #431)

Die drei Minentypen erhalten statische PNG-Sprites. Rotation und begrenztes
Schweben werden rein visuell aus Minen-ID, Besitzer, Renderzeit und
Kameraskalierung abgeleitet. Der Bildcache ist flüchtig. Nicht identifizierte
Kontakte behalten ihre neutrale Darstellung; versteckte Minen bleiben
unsichtbar. Der bestehende Combat-Checkpoint bleibt unverändert Eigentümer
von Minenpositionen, Scharfschaltung, Verfolgung, Vorrat und Cooldowns.
Keine neuen Save-Felder, Zustandsbesitzer, Migrationen oder Save-Versionen.
Die Minen-UI-Regression prüft Asset-Zuordnung und Renderer-Anbindung.

## Gemischte Minenbestückung in PvP-Testmodi

Die drei Mk-I-Minenmodule im Duell und im FleetCombat-Testlabor sind flüchtige
Testausrüstung. Nur der nicht speicherbare Feldtest erstellt einen Loadout-Service
mit drei Minenplätzen. Karriere-Loadouts behalten ihren einzelnen Minenplatz;
Kampfsnapshots verwenden weiterhin die bestehenden Munitionsfelder und zwei
Minen pro Modul. Keine Save-Schema- oder Save-Version-Änderung.

## Flottenkampf, Drohnen und Minensicht (PR #433)

**Keine Speicheränderung:** Die Korrektur der Unterstützerketten arbeitet mit
den vorhandenen Combat-Actors, Zielreferenzen, Treibern und roten
Spielerverbindungen. Es entsteht kein zusätzlicher persistenter Owner.
Die Drohneneigenschaft wird aus der bestehenden Actor- bzw. Rumpf-ID
abgeleitet. Omnidirektionaler Schub verwendet die vorhandenen Flugzustände
und die gemeinsame Schubintegration. Position, Geschwindigkeit und
Manöverzustand verbleiben bei ihren bisherigen Kampf- und Feld-Ownern.
Die Entersperre ist eine aus der Drohneneigenschaft abgeleitete Regel für
neue Enterversuche; sie benötigt keine neuen Checkpoint-Felder.

Wrack- und Schadenseffekte lesen den bestehenden Kampf- bzw. Feldzustand.
Partikel und ihre Renderzeit bleiben flüchtig. Die Ansicht der Minen wird
für die Spielerseite aus den vorhandenen Minen- und Sensordaten abgeleitet;
der Combat-Checkpoint bleibt für Minenpositionen, Vorrat und Cooldowns
zuständig. Der erzwungene Abwurf wurde zurückgenommen, die bisherige
Korridor- und Fluchtlogik bleibt bestehen. Kein neues Save-Schema,
keine Migration und keine neue Save-Version. Die Funktions- und
Restore-Regressionen sind noch durch das Quality Gate zu bestätigen.

## Traktorstrahl: Hindernis und Reichweitenpuffer (PR #433)

Der bestehende native Combat-Actor speichert optional die ID des Schiffs,
das seinen Flucht-Traktorlock aufgebaut hat (`tractorLockSourceId`).
Nur die vorhandene Bewegungsautorität aktualisiert dieses Feld. Der native
JSON-Checkpoint kopiert es bereits mit dem Actor und validiert den optionalen
String. Altstände ohne das Feld beginnen mit normaler Erfassungsreichweite.
Ein Zielwechsel oder ein beendeter Lock verwirft die alte ID. Die Sichtprüfung
liest die vorhandenen physischen Feldkörper; keine zweite Positionsautorität,
kein zusätzlicher Save-Owner, keine Änderung der Save-Version. Die Regression
prüft Erfassung, Abbruch, erneute Erfassung und Restore im Reichweitenpuffer.

## Minen-Sichtbarkeit und FleetCombat-Diagnose

Die Mindestgröße identifizierter Minen-Sprites beträgt zwanzig Bildschirmpixel.
Der Durchmesser in Weltmetern, visuelle Rotation, Schweben und Sensorstatus
bleiben unverändert. Die FleetCombat-Diagnose zählt Abwürfe, Detonationen,
Restmunition und sichtbare Zeichenaufrufe ausschließlich im Test. Keine neuen
Runtime-Zustandsbesitzer, Save-Felder oder Migrationen.

## Austausch der Player-Rümpfe und Hardpoint-Editor (PR #435)

Die beiden Ersatzsprites verwenden unveränderte Schiffs-IDs und Assetpfade.
Katalogabmessungen, Pivot, Schildzentrum und Hardpoint-Positionen sind
statische Rumpfdefinitionen; sie werden aus dem vorhandenen Schiffskatalog
bezogen. Bestehende Saves behalten ihre Schiffs- und Waffen-Slot-IDs.
Die neuen Positionen beeinflussen die Geometrie neu aufgelöster Schiffe.
Es entstehen keine neuen Save-Felder, Zustandsbesitzer, Migrationen oder
Save-Versionen. Der Hardpoint-Editor bearbeitet weiterhin die vorhandenen
JSON-Dateien. Die Katalog-, Hardpoint- und Restore-Regressionen bleiben
Bestandteil des Quality Gates; die visuelle Abnahme steht aus.

## Schildreaktion bei Schiffskollisionen

Die vorhandenen Combat-Actors halten optional kurzlebige
`ramShieldImpacts` getrennt von Waffen- und Asteroidentreffern.
Diese Präsentationsdaten werden im Snapshot in die vorhandene
Schildtrefferliste integriert. Der bestehende JSON-Checkpoint kopiert
sie mit dem Actor; alte Saves ohne die optionale Liste bleiben gültig.
Kein zusätzlicher Save-Owner, keine Migration oder Schema-Version.
Die historische Replay-Prüfung entfernt ausschließlich die neuen
Schiffskontakt-Effekte aus dem Digest, ohne Referenzwerte zu ändern.
Schadensberechnung, Kontaktimpuls und Waffenereignisse bleiben unverändert.

## Patrol Player-03 – Ersatzsprite und Hardpoints (PR #440)

Die bestehende Rumpf-ID und der Assetpfad bleiben unverändert. Spritegröße,
Pivot, Schildzentrum und Hardpoint-Geometrie stammen aus den statischen
Rumpfdefinitionen. Die sechs Waffen-Slot-IDs und ihre Kompatibilität bleiben
bestehen. Drei Triebwerkspositionen ersetzen die bisherigen zwei; sie werden
wie bisher aus dem Schiffskatalog bezogen. Keine neuen Save-Felder,
Zustandsbesitzer, Migrationen oder Save-Versionen. Bestehende Spielstände
behalten ihre Schiffs- und Waffen-Slot-IDs. Die visuelle Abnahme und die
Career- und Combat-Regressionen bleiben Bestandteil der Prüfung.

## Logistikdepots – Kartenintegration

Drei statische Sektorstandorte nutzen die bestehenden Orts-IDs und die
vorhandene Navigation. Lokale Felder verwenden zwei der fünf nativen
Kampfkarten-Presets (Schrottfelder). Die bereits vorhandene Wrackfeld-
Seed- und Navigationsspeicherung bleibt zuständig; die Kulisse erzeugt
keine neuen wirtschaftlichen Ressourcen. Depotbestand, Auszahlung und
Konzessionen sind noch nicht implementiert; kein neues Save-Schema.

## Logistikdepots – lokale Anlieferung

Der bestehende Economy-Ressourcenpool hält eingelieferte Mengen als
physische Bestände unter stabilen Schlüsseln `depot-stock:<locationId>`.
Die bestehende Ressourcenpool-Checkpoint-Erfassung und staged Restore
speichern diese Bestände ohne neues Save-Feld oder Schemawechsel. Der
Spielerfracht- und Credit-Zustand bleibt in der vorhandenen Trade-Autorität.
Anlieferung verschiebt vorhandene legale, sichtbare Fracht; weder Poolziel
noch Reserve werden erhöht. Der Abgabepreis sinkt mit dem Bestand. Die
Ankaufszahlung nutzt zunächst das bestehende Markt-Wallet-Modell; eine
Depotkasse und die konzessionsgebundene Entnahme sind noch offen.

## Logistikdepots – NPC-Konzessionen und Entnahmen

Der bestehende NPC-Economy-Checkpoint besitzt optional den Zustand
`depotLogistics` (Loszähler, letzte Vergabe, Konzessionen, offene
Warenkosten und verbuchte Rückzahlungen). Der bestehende Ressourcenpool
speichert optional `depotCostBasis` pro physischem Depotschlüssel.
Alte Saves ohne diese Felder bleiben lesbar. Die Entnahme verschiebt
physische Bestände in den existierenden NPC-Frachtraum, ohne Reserven
oder Poolziele zu verändern; die tatsächlichen Ankaufskosten werden
anteilig beim Verkauf abgerechnet. Bei Verlust oder Zahlungsunfähigkeit
trägt das Depot den ungedeckten Anteil. Die Rückzahlungen werden
verbucht; eine auszahlungsbegrenzende Depotkasse ist noch offen.
Zwei Grundkonzessionen pro Depot, höchstens eine je Frachter, drei
positive Entnahmen, anschließende Neuvergabe an länger wartende
Bewerber, Ablauf nach sieben Tagen ohne Entnahme und ohne offene
Depotfracht. NPCs ohne verfügbare Depotware handeln regulär. Die
Anlieferung durch NPC-Arbeitsschiffe und Zusatzkonzessionen sind offen.

## Logistikdepots – wirtschaftlicher Kreislauf

Der NPC-Depot-Checkpoint enthält zusätzlich optional Depotkassen
(`cash`) und die Hysterese der Zusatzkonzessionen (`extraSlots`).
Startkapital pro Depot: 1.000.000 CR; Altstände ohne Kasse werden
initialisiert. Spieler- und NPC-Ankauf werden gegen dieselbe Kasse
abgerechnet, Rückzahlungen erhöhen diese Kasse. Bei fehlender Liquidität
wird nur finanzierbare Ware angenommen. Die Lagerkapazität bleibt offen.
NPC-Arbeitsschiffe vergleichen erwarteten Erlös pro Reiseaufwand mit
bekannten Absatzmärkten; keine erzwungene Depotanlieferung. Die tatsächliche
Depotfracht erhält beim Absatz einen Aufschlag von 5 Prozent auf den
Nettoerlös. Die Zusatzkonzessionen orientieren sich an durchschnittlicher
Frachtraumkapazität (zwei Grundfrachter pro Abholrunde); Schwellen 2/4,
Rücknahmeschwellen 1,5/3 Runden. Höchstens vier Konzessionen je Depot,
acht im Sektor, mindestens drei nicht konzessionierte Frachter soweit
vorhanden. Bestehende Zusatzkonzessionen laufen regulär aus. Es werden
keine neuen Ressourcen erzeugt. Sichtbare lokale NPC-Umschlagmanöver,
Spielerentnahme, vollständige Kartenvarianten und Langzeitbalancing offen.

## Logistikdepots – Spielerkonzessionen

Der optionale Antrag `playerRequest` und die reservierte Kennung
`player:logistics` benutzen die bestehende Depotkonzessionsliste im
NPC-Economy-Checkpoint. Keine zusätzlichen Konzessionsplätze. Die
bestehende Spielerfracht und Credits bleiben autoritativ; das gemeinsame
Depot-Ledger speichert die offenen Warenkosten. Der Verkaufshook wird
bei frischem Aufbau und staged Restore an die neue Spielerautorität
gebunden. Normale Marktverkäufe rechnen die Depotware zuerst ab und
weisen Bonus und Rückzahlung im tatsächlichen TradeResult aus. Bei
fehlender Fracht kann der Spieler am konzessionierten Depot die
fehlenden Warenkosten begleichen. Vor einer weiteren Entnahme muss
alte Depotfracht vollständig abgewickelt sein. Keine Ablieferung durch
Rollenwechsel, solange Depotfracht offen ist. Drei Entnahmen und sieben
Tage Nichtnutzung gelten ebenfalls für den Spieler. Keine neue Save-Version.

## Logistikdepots – alle nativen Kartenvarianten

Die Feldart folgt deterministisch dem vorhandenen Seed (fünf native
Duel-Presets). Natürliche Asteroiden in Depotfeldern besitzen keine
abbaubaren Ressourcen und sind keine weitere Wirtschaftspool-Autorität.
Sie werden wie andere Kulissenkörper beim Feldaufbau aus dem bestehenden
Seed erzeugt; laufende Kontakt- und Kampfzustände verwenden dieselben
Objektreferenzen. Die bisherige Save/Load-Regel für lokale Kulissen bleibt
unverändert, keine zusätzliche dauerhafte Positionserfassung. Depotfracht
und Konzessionen sind davon unabhängig und bleiben gespeichert.

### Local NPC depot visits

Depot approaches and departures use the existing salvage traffic runtime and worker checkpoint. The optional NPC autonomy visit phase is saved with the NPC; existing saves require no migration. Transfer requires physical arrival and two seconds in range; the departure phase prevents duplicate transactions after restoration. Background and mounted depot traffic share the canonical field. The local traffic and controlled long-run regression tests cover this path; the full career quality gate remains required.

### Depot-Checkpoint: Altstand und aktueller Roundtrip

Der Full-Session-Test erzeugt die Depotautorität mit denselben
Weltpositionen wie der staged Restore. Ein separater Altstand ohne
Depot-Checkpoint wird auf den aktuellen initialen Zustand migriert.
Der vollständige Vergleich aller Save-Domänen bleibt erhalten.

### Wirtschaftsaudit mit Depotbeständen

Die Ressourcenbilanz klassifiziert die vorhandenen Depot-Bestandsschlüssel
separat; die Gesamtmengenformel und gespeicherten Zustände bleiben unverändert.
Der physische 90/180/360/365-Tage-Test stellt den bestehenden NPC-Economy-
Checkpoint und die Depotbestände gemeinsam wieder her. Audit-Zähler
sind nur Testtelemetrie und werden nicht in Spielständen gespeichert.

### Logistikdepots – Stationssprite, Schild und Drift (PR #445)

Das Stationssprite und der Bildcache sind reine Präsentation. Die ovale
Kontaktgeometrie und die Stationsmasse werden aus der bestehenden Depot-ID
und dem Feldradius abgeleitet. Position, Driftgeschwindigkeit und Rotation
nutzen die bereits vorhandenen Wrackfeld- und Physikzustände. Der lokale
Physikcache rekonstruiert den Haltepunkt aus der jeweils übernommenen
Stationsposition; er ist keine zusätzliche persistente Zustandsautorität.
Neu erzeugte Felder erhalten eine deterministische Anfangsbewegung,
bestehende Feldzustände behalten ihre vorhandene Pose und Geschwindigkeit.
Die vorhandene Save/Load-Regel für lokale Kulissen bleibt bestehen.
Depotbestände, Kassen, Konzessionen und NPC-Transferphasen bleiben bei
ihren bisherigen Checkpoint-Ownern. Keine neue Save-Version oder Migration.
Die Depotfeld-Regression prüft Kontaktgeometrie, Drift und Kollisionsimpulse;
die bestehenden NPC-Transfer- und Restore-Regressionen bleiben unverändert.

### Wiederherstellung des organischen Gefahrennebels

Die Sternkarte verwendet wieder ausschließlich die festen Gefahrenregionen für den Nebelatlas. Lokale Farbkerne an Kartensymbolen entfallen; keine Änderung an Navigation, Gefahrenstufen, Depotzuständen oder Save-Schema.

### Logistikdepots – Maßstab und Umschlaganzeige

Der Depot-Feldradius beträgt 220 statt 110 Meter; Schild, Navigation und
Sprite verwenden denselben Feldradius. Die vorhandene Seed-Erzeugung
stellt die neuen Maße auch beim Wiederaufbau eines alten Feldes bereit.
Die Spieler-Umschlagphase und Abschlussmeldung sind flüchtige Zustände
der lokalen Szene; erst nach drei Sekunden wird die bestehende
wirtschaftliche Transaktion ausgeführt. Ein Abbruch verändert weder
Fracht noch Credits oder Konzessionen. NPCs nutzen ihren vorhandenen
gespeicherten Arbeitsakkumulator mit derselben Dauer. Der angezeigte
Warenwert wird aus der bestehenden Kostenbasis berechnet, ohne zusätzliche
Buchung oder Save-Felder. Keine neue Save-Version oder Migration.

### Logistikdepots – Sternkartenübersicht

Die Übersicht liest physische Depotbestände und den vorhandenen
NPC-Depot-Checkpoint. Mengen, Konzessionsstatus, Restentnahmen und
Ablauf werden abgeleitet; der Kurzzeitcache und die Meldung über die
Vergabe sind flüchtig. Keine neue Zustandsautorität, keine zusätzlichen
Save-Felder. Der freie Anflug und die bestehende Vergaberegel bleiben
unverändert.

### Fernbewerbung und Spielervorrang

Die Fernbewerbung verwendet die bestehende gespeicherte playerRequest-ID.
Bei einer freien Konzession wird der Spieler vor dem NPC-Losverfahren
berücksichtigt. Bestehende Konzessionen werden nicht entzogen. Es bleibt
bei einer Bewerbung beziehungsweise einer aktiven Konzession pro Spieler.
Nach der letzten Entnahme und Abrechnung ist eine erneute Bewerbung nötig.
NPCs prüfen vor dem Abflug weiterhin den tatsächlichen Depotbestand.
Keine neuen Save-Felder; die bestehenden Kapazitätsgrenzen bleiben erhalten.

### Logistikdepots – freie Felder und direkter Anflug

Alle drei Depotfelder werden aus ihrem vorhandenen Seed ohne natürliche
Asteroiden, Schrottkulisse oder zusätzliche Container aufgebaut. Die
bestehenden Feld-IDs und Maße bleiben erhalten, ebenso Depotbestände,
Konzessionen und die echte Kampfwrack-Autorität. Alte Kulissen werden
nicht erneut generiert; die vorhandene Wreck-Registry restauriert nur
noch vorhandene Kontakte. NPC-Anflugpunkte werden aus der aktuellen
Position relativ zum Depot abgeleitet, ohne neue Save-Felder. Die
bestehende Kollisionsphysik und der Transferzustand bleiben erhalten.

### Logistikdepots – Sicherheitsdrohnen

Die bestehende Drohnenregistrierung ergänzt je Depot eine Hauptdrohne
und die vorhandene Eskorte mit Suffix escort-2. Die alten Gefahrengrenzen
aller anderen Felder bleiben unverändert. Frischer Start und geladene
Karrieren verwenden dieselbe idempotente Registrierung; keine neue
Save-Version. Hauptdrohne, Eskorte, Kampf und Ersatz nutzen die bisherigen
NPC- und lokalen Feld-Checkpoint-Owner. Es wird keine neue Bewegungs-
oder Kampfinstanz eingeführt.

### Gemeinsame Feldnavigation – blockierte Ausweich- und Arbeitsziele

Die vorhandenen TrafficProgress- und RouteState-Checkpoints bleiben die
einzigen Autoritäten. Ein physisch blockierter Ausweichpunkt wird nach
zwei Sekunden neu bewertet; die vorhandenen Warte- und Blockadezähler
steuern den Wiederanlauf. Die bestehende Kollisionsphysik bleibt aktiv.
Miner suchen nach acht Sekunden ohne Fortschritt bei geringer Geschwindigkeit
einen anderen erreichbaren Arbeitspunkt mit dem gemeinsamen Routenplaner.
Falls dieser fehlt, prüfen sie bis zu acht alternative Erzasteroiden und
verlassen andernfalls das Feld regulär. Keine neuen Save-Felder oder IDs.

### Arbeitsziel-Recovery (Miner und Berger)

Optionaler `workRecovery`-Zustand an der vorhandenen lokalen NPC-Pose. Alte
Spielstände ohne Feld bleiben gültig; Ziel-ID, Fortschrittsmessung, Versuch
und abgelehnte IDs werden mit der Pose gespeichert. Ablehnungen gelten nur
für diesen Feldbesuch. Keine neue Save-Version oder zweite Navigationsautorität.

### Strategische Verfolgung und Rückkehr

Verfolgungszeit, Annäherungsfortschritt und kurze Wiederangriffssperren sind
flüchtige Daten des bestehenden Engagement-Runtimes. Nach einem Neustart
werden verwaiste Verfolgungszustände anhand der vorhandenen NPC-Kampfpose
bereinigt; aktive Gefechte bleiben unter ihrer bisherigen Autorität. Die
kostenpflichtige Notbetankung und der physische Rückflug aktualisieren die
bereits gespeicherten Credits, Treibstoff-, Reise- und Orbitdaten. Keine
neue Save-Version oder zusätzliche Zustandsautorität.

### Logistikdepots – Sofortzahlung und sektorweiter Preis

Neue Entnahmen belasten das bestehende Spieler- oder NPC-Guthaben sofort
und reduzieren die physische Depot-Kostenbasis proportional. Die bisherige
Konzessionsliste speichert die Herkunft der Bonusfracht weiterhin; neue
Lose haben keine offene Schuld (cost = 0). Der vorhandene repaid-Zähler
summiert nun Sofortzahlungen und noch nötige Alt-Abrechnungen. Beim Restore
wird das bisherige optionale cash-Feld verworfen; bereits unbezahlte
Alt-Lose behalten ihre offene Kostenbasis bis zur bisherigen Abrechnung.
Keine neue Save-Version oder weitere Zustandsautorität. Der neue
Pickup-Plan ist eine zustandslose Berechnung aus Bestand, Kostenbasis,
Kapazität und Guthaben. Preise für neue Einlagerungen sind 90 Prozent
des aktuellen Sektormittels, unabhängig vom Depotbestand. Bestehende
Einlagerungskosten werden nicht rückwirkend umbewertet. Rollenpreise,
Arbeitsgebietsbewertung und Audit-Telemetrie benötigen keine Save-Felder.
Regressionen prüfen Teilentnahme, Sofortzahlung, Herkunftsbonus,
Frachtverlust und Wiederherstellung älterer Checkpoints.

### Schiffsumgebung und Antriebsloop

Panoramafenster und Ionenantrieb sind reine Audio-Präsentation im bestehenden
GameAudioService. Umgebung und Haupttriebwerk haben getrennte Regler.
Der neue Browser-Einstellungswert engineVolume übernimmt bei alten
Einstellungen zunächst die Umgebungslautstärke. Schubzustand und Reisephase
werden nur gelesen; keine neuen Save-Felder. PvP (Spieler 1), FleetCombat und
Kampagne verwenden denselben Kampf-Audio-Aufruf; Pause und Kampfende
beenden die Schubgeräusche.

### Cockpit-RCS

Die Cockpit-Schleife und die zeitliche Drosselung schwacher Düsenimpulse sind
reine Präsentation. Der vorhandene RCS-Regler bleibt unverändert gespeichert.
Düsenaktivierung liest tatsächliche Steuerwerte; keine neuen Save-Felder.

### Experimentelle 3D-Sternkarte (PR #454)

Kartenmodus, Kameraorientierung, Zoom, Fokus, GPU-Ressourcen und
Oberflächencaches sind flüchtige Präsentationszustände. Planeten, Monde,
Positionen, Größen, Gefahrenregionen und Schiffe werden aus dem bestehenden
StarMapViewModel abgeleitet. Die Zielauswahl benutzt dieselben IDs und
Navigationsaktionen wie in den 2D-Modi. Keine neue Save-Version, keine
zusätzliche Simulationsautorität und keine Änderung an Checkpoint-Ownern.
Die Kamera- und Weltparitätstests prüfen die gemeinsame Projektion und
alle vorhandenen Himmelskörper.

### 3D-Sternkarte – räumliche Kartenobjekte

Die räumliche Projektion von Stationen, Depotmarkern, Ringen, Asteroiden
und Wrackmarkern verwendet ausschließlich bestehende Objekt-IDs, Radien,
Layouts und Seeds. Die zusätzlichen Höhenwerte und Sprite-Schichten sind
rein visuell; sie ändern keine Weltkoordinaten, Anflugpunkte, lokalen
Feldzustände, Kollisionskörper oder Checkpoints. Keine neuen Save-Felder.

Schiffs-Rumpftiefe und Ausblendung außerhalb des Viewports sind reine
Darstellung. Originale Sprite-Pivots, Hardpoints, Ziel-IDs, Triebwerks-
effekte und Kollisionsgeometrien bleiben unverändert. Touch-Gesten
ändern ausschließlich den vorhandenen Kartenkamerazustand.

### 3D-Sternkarte – Renderbudget und Caches

Atlas-Seiten, Renderauflösung, GPU-Timer, Frame-Takt und Stations-/
Hintergrundcaches sind ausschließlich flüchtige Grafikzustände der
3D-Ansicht. Beide 2D-Modi benutzen weiterhin ihren bisherigen Renderpfad.
Culling überspringt nur Zeichenoperationen; Positions- und Auswahldaten
bleiben erhalten. Keine LOD-Stufen, keine Save- oder Simulationsänderung.

### 3D-Sternkarte – GPU-Arbeitsbudget und Speichergrenzen

GPU-Arbeitswarteschlange, Beleuchtungswinkel-Caches, RGBA-Speicherbudgets
und vorberechnete Shader-Konstanten sind ausschließlich flüchtige
Renderdaten. Bei ausstehenden Shader-Chargen bleibt die zuletzt berechnete
Oberfläche sichtbar; ohne Cache greift vorübergehend der bestehende
Ersatzrenderer. Keine neue Detailstufe oder Save-Autorität, keine Änderung
an Schiffs-Hardpoints, Weltpositionen, Navigation oder Spielständen.

### 3D-Sternkarte – sphärische Oberflächentexturen

Die festen Material- und Wolkenkarten werden deterministisch aus vorhandenen
Planeten-IDs und Biomen auf der GPU erzeugt. Wasser, Beleuchtung und Rotation
bleiben reine Darstellung. Die Texturen sind flüchtige Grafikressourcen
und werden beim Beenden des 3D-Renderers freigegeben. Keine Save-Felder,
keine neue Welt- oder Simulationsautorität, keine LOD-Stufen.

### 3D-Sternkarte – Perspektive und räumliche Bildkomposition

Perspektivische Kamera, Tiefenreihenfolge, räumlicher Sternenhintergrund,
Nebelprojektion, Orbitlinien und indirekte Planetenbeleuchtung sind nur
Darstellungszustände. Die Kamera verwendet eine invertierbare, begrenzte
perspektivische Projektion, ohne die strategische 2D-Welt zu verändern.
Gefahrenfarben werden aus vorhandener Geografie projiziert; zusätzliche
rote Nebelloben sind rein dekorativ. Keine neue Save-Autorität, keine
LOD-Stufen, unveränderte Navigation und lokale Einsatzkarten.

### Gemeinsame RCS-Effekte und langsame Stillstandsdrift (PR #463)

Düsenauswahl, Impulstakt und Cockpit-Sound lesen die vorhandenen
Schubsteuerwerte. Die optionale Kennung `rcsOnly` dient der Präsentation
kleiner Leerlaufimpulse; normale Geschwindigkeitsbefehle und
Auftragswechsel entfernen sie wieder. Sie ist keine neue
Checkpoint-Autorität.

Die lokale Stillstandsregelung verwendet die bestehende physische Pose
und den gemeinsamen Flugintegrator. Haltepunkt, Referenzwinkel und
Impulsplanung sind flüchtige Zustände der lokalen Spieler-Szene und
werden beim Eintritt in den Leerlauf neu initialisiert. Die vorhandenen
Positionen, Geschwindigkeiten, Heading- und Kampfzustände bleiben bei
ihren bisherigen Ownern. Keine neue Save-Version oder Migration;
exakte Impulsphasen müssen nicht über einen Neustart erhalten bleiben.
Aktiver Flug, Kampf-KI und präzise Arbeitspositionierung behalten ihre
bisherigen Bewegungsbefehle. Die erweiterten gemeinsamen Flug- und
RCS-Regressionen prüfen begrenzte Drift, Rückkehr zur normalen
Schubanzeige und die gemeinsame Effektauswahl.

Die Nachabstimmung der Leerlaufgeschwindigkeit, Winkelgrenzen,
Düsenpriorisierung und Impulsrichtung ändert nur die flüchtige
Leerlaufregelung beziehungsweise Effektauswahl. Weiterhin keine
zusätzlichen Save-Felder oder Migration.

### Inertial route following (09.12.2026)

Corner speed limits and lateral-leg decisions are derived from existing
route points, index, heading, velocity and hull performance on each tick.
There is no new persisted field, route owner, save version or migration.
The existing checkpoint retains physical pose and committed route progress.

Selective offset and tactical detour speed decisions are recomputed from the
existing physical actor, route points and ship performance. No new saved
state, transient route owner or checkpoint migration is introduced.

Regression containment for PR #464: CI 48489803517 detected divergence in
the omnidirectional drone trajectory after a multifield reload. Restored
the existing omni waypoint lifecycle and direct flight command policy.
No checkpoint schema changes or test expectation changes; restore
continuity must be confirmed on the new CI revision.

### Continuous cruise presentation and flight forecast (PR #467)

The optional `cruiseThrust` flag is derived presentation telemetry for the
current powered flight command. It is cleared on braking, power loss and
order reset; it is not a new checkpoint authority or required save field.
The shared swept-contact forecast advances a detached physical pose and
retains no state. Existing flight commands, route decisions, ship stats,
checkpoint owners and save versions remain unchanged.

### Inertial maneuver search foundation

The candidate planner evaluates detached physical poses and returns commands
and predicted positions. It is not connected to live navigation yet and owns
no saved state. Existing checkpoints, physical integrator and routes remain
unchanged.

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

LOD verification now exercises real remote miners, warm and visible handoffs,
worker restore during salvage, depot transfer idempotency, and the existing
integrated physical stock audit. The controller relevance helper is derived
application state and does not belong in the systems-only owner registry.

Player local navigation now prefers bow-first travel on longer orders. The
preference is a derived planning input, not a saved flag or a combat policy.

Combat command clocks now invalidate their transient maneuver when the tactical
order changes or power is lost; no checkpoint schema change is needed. Invalid
out-of-bounds field orders use the shared brake command rather than attempting
to reach an impossible coordinate. Regression diagnostics retain strict replay
references while the functional combat behavior is being verified.

CI 48648792953 confirmed the three inertial 1v1 replay digests twice per
scenario and all twelve seeded motion checks, so the exact native reference
was advanced deliberately. Previous c7eacd0 digests: front/broadside
`de7aa734c570dbc42b4128be72bf24bbde6b806b95e0c5d2e67ed8d8763bfa6b`, fast/slow
`d6dde1c3b681df51cf18d0ef319c571f5aeddee54b65847daeb419b172538eb0`, both front
`b56007db645d6ab615e999422898965dc1f5552487cc77ab099a7b6751371c0e`.
This does not certify ram, minefield or other failed combat regressions.

The 90/180/360-day integrated audit (run 48641999243, commit 7c2909d)
passed resource conservation, mining and salvage production, depot transfers
and wreck lifecycle. It does not certify subsequent combat or save changes.
A blocked traffic escape now uses the shared brake rather than falling back
to the original blocked destination. Scheduler tests cover both LOD cadences.

Player mining and salvage navigation adapters delegate to the same inertial
runtime without independent state. Salvage may enter work when within the
existing work radius at low speed rather than chase an exact drifting point.

Combat checkpoints now retain the active maneuver, elapsed command time,
contact-review cadence and recovery goal through the existing combatant
owner. Diagnostic counters and nonfinite forecast scores are excluded.
Old saves without the optional command state remain loadable. Invalid
command state is rejected before combat restoration. The deterministic
resume regression remains mandatory.

Mine corridor checks now evaluate the target relative to the stationary
mine deployment point, not the moving minelayer. Existing stock, cooldown,
and mine ownership remain authoritative. No save schema change is needed.
The focused audit additionally executes field traffic, scheduling and combat
checkpoint regressions independently of the formatting gate.

Field adapters reuse derived options rather than storing redundant values.
Abstract navigation respects the requested approach speed as well as the
fitted hull speed limit. No additional persistent state is introduced.

A moving salvage destination invalidates its old maneuver clock. Stationary
field traffic checks the first acceleration step against crossing bodies
before commanding thrust. The existing physical brake and traffic state
remain the only owners; no extra simulation body or checkpoint is created.

### Shared combat geometry and ram staging

The shared geometry types are compile-time contracts with no saved state.
Mining availability is derived from the fitted equipment at scene creation.
Ram restaging uses the existing approach state and hull geometry; no new
checkpoint fields, migrations or state owners are introduced.

### Committed ram impact

A final ram charge retains its tactical intent until physical contact or a
real abort condition. The optional stalledSeconds counter belongs to the
existing serialized ram approach, defaults to zero for older saves, and
measures consecutive lack of closing progress. The planner uses a derived
through-target objective during impact only; unrelated obstacle avoidance,
normal arrivals and collision damage remain with their existing owners.

### Dynamic threat assessment

Raid opportunity is derived from existing NPC hull, equipment, aggression,
cargo and available local security. No new saved fields or parallel combat
authority. Existing fleet conflict events own witnessed aggression.

### Cinematic camera 2.0 (PR #473)

The director's shot selection, predictive framing, camera profiles, event
cooldowns, impact shake and replay frame pool are transient presentation
state. They read existing combat snapshots without changing the simulation.
Camera settings belong to the current cinematic session and the original
tactical camera pose is restored when cinematic mode ends. Replay playback
does not pause or rewind live combat. No new save fields, checkpoint owners,
save version or migration are introduced. Camera regression tests cover
restoration, fleet framing, director profiles and critical hull events.

### Proximity-guided mines and detonation effects

The existing combat runtime owns the mine position, arming timer and remaining
propellant. Optional homingSpeed and homingHeading fields are included in
the same JSON checkpoint, as is optional mineBlast metadata on impact events.
Older checkpoints without these fields remain readable: an unset homing speed
means the mine has not acquired a target, and old saved mine definitions keep
their existing propellant budget until replaced by newly deployed catalog
mines. No additional checkpoint owner or save version is introduced. Visual
effect clocks and particles remain transient; physical mine state is not
recreated by the renderer. The mine homing and existing combat resume tests
cover the corresponding runtime behavior.

### Inertial travel effects (PR #482)

Forward and signed lateral cruise indicators are derived presentation telemetry.
They do not change the live acceleration, maneuver selection, collision forecast
or checkpoint schema. Existing physical controls and navigation checkpoints
remain authoritative; the optional travel indicators are regenerated by live
flight and cleared on braking or unavailable drive. No migration or new save
owner is introduced. Renderer and cockpit audio consume the same indicators.

### Tactical battery planning and tractor throw safety (PR #483)

The existing combat actor owns optional nextWeaponReviewAt, regularManeuver,
ramCooldownSeconds, and the optional failedAttempts counter on ramApproach.
Absent fields in old checkpoints use the existing default behavior. The
short tactical forecast is derived from current weapons and motion and is
not an additional persistent simulation. The same runtime checkpoint owns
the held payload (heldRock or heldMine) until release or cancellation.
These fields are optional for older checkpoints; no save version or new
persistence owner is introduced. Rendering snapshots omit the held payload
records and expose only detached presentation data. The existing navigation
checkpoint, physical motion and civilian navigation remain unchanged.

The combat snapshot now forwards the existing cruise presentation flags to
PvP, local combat and audio. They are derived effects, not applied thrust.
Replay physics digests deliberately exclude these two presentation flags.
The tactical replay baseline was remeasured in CI 48875389285 after the
intent changes; deterministic repeat, finite state, arena bounds, twelve
seeded motion regressions and dense-field clearance remained mandatory.
Prior strict hashes remain in git history.

The tactical maneuver selector also accepts optional flank and cover labels.
It compares a short two-stage forecast without persisting forecast actors
or commanding a second navigation system. Existing committed passages,
explicit retreat and minefield orders retain their priority.

The second tactical baseline (CI 48877905724, 9af039c) includes the
defensive options and two-stage forecast. All three combined seeds
reproduced exactly, as did the three weapon-duel digests; all twelve
weapon-duel motion regressions passed. Only the exact references are
updated. Incomplete geometry-only test actors use the original intent
fallback rather than forecasting weapons that are not installed.

Aligned opposite broadside passages retain their established commitment when
the firing lanes are ready and no defensive override is active. Throw
prediction rejects missing motion telemetry instead of assuming safe release.
Neither correction introduces persistent state or changes the save schema.

### NPC crew and tactical boarding

NPC crew are deterministic projections of the saved captain identity, existing
proficiency and current ship stations. Members start with identical personal
gear and skills; independent NPC injury/training state is not introduced yet.
The optional nextBoardingReviewAt clock belongs to the existing serialized
combat actor and is validated and cleared on retarget. Old saves omit it.
Boarding units and repair budget are derived setup inputs, rebuilt on load.

The first navigation audit 48953150391 retained all three unified flight replay
hashes and passed the twelve seeded movement scenarios. Combined weapon/mine
replays changed with the intended removal of automatic grapples for equal crews;
strict replacement hashes are taken from the repeated seeded CI simulations.

### Assigned NPC rosters and boarding preparation

NPC crew definitions now live on the existing sector NPC, populated at initial
ship assignment, replacement and hull upgrade. Legacy rosters are derived
during sector initialization; saved initial rosters are rebuilt from captain
and ship on staging. No separate crew progression state or new save version.
The optional boardingApproach target and start time belong to the existing
combat actor checkpoint. They are validated, cancelled on target changes or
hook launch and use the same inertial navigation as normal combat.

### Manual duel configuration and CI consolidation

Remove the campaign-profile selector and its setup shortcut only from 1vs1.
Manual duels retain the shared captain-derived boarding crew. FleetCombat
keeps campaign NPC templates, assigned crew and all existing combat rules.
No persistent career state or save schema changes. The required quality gate
still runs all normal project tests, integrated economy smoke and the build;
redundant workflow diagnostics remain manually dispatchable.

## Render-Lebenszyklus und Lichtmodus (PR #489)

Der gemeinsame Wrackprojektor verrechnet die bestehende Helligkeit mit
Flächenfarben. Die Sternkarte gibt ihre eigenen Canvas-Raster, Texturen
und Bildlade-Callbacks beim Verlassen frei. Diese reinen Darstellungsdaten
sind nicht Teil der Karriere-Snapshots. Keine neue Save-Version, Migration,
Zustandsautorität oder Änderung an persistenten Schiffen, Fracht, NPCs,
Missionen und Feldzuständen. Die bisherigen Save/Reload-Tests bleiben aktiv.

Die weiteren Licht-Raster sind flüchtige Grafikdaten. Die Sperre für
mehrfach angeforderte Übergänge hält lediglich eine ausstehende
UI-Aktion fest; sie wird nach dem Wechsel auch bei Fehlern aufgehoben.
Keine zusätzliche persistente Eigenschaft oder Änderung der Save-Adapter.

### Beschaffungsaufträge und Auftragsrang im Schiffswechsel

FreightContractService verwaltet im bestehenden FreightCheckpoint v1 optional
`supply` für einen Rohstoff- oder Bergungsauftrag. Alte Stände ohne diesen
Eintrag bleiben gültig. Nur eingegangene Feldmengen zählen, die Fracht bleibt
beim Spieler. Der Auftrag speichert Ziel, Rolle, Menge, Fortschritt, feste
Vergütung und Frist. Die bestehende Sperrliste verhindert erneute Annahme
innerhalb derselben Angebotsperiode. Kopfgelder nutzen PatrolAssignment.
Der Testrang ist flüchtig und hat keinen Einfluss auf gespeicherte Dienstgrade.

Eilfracht verwendet die optionale absolute Frist `deadline` im vorhandenen
Frachtangebot. Verspätete Übergabe (`late`) zahlt einmalig die halbe Prämie.
Rückgabe (`returned`) bucht die Ware am Ursprung ohne Prämie zurück.

Ein NPC-Berger behält die Kennung des virtuellen Ausgangsortes bis zur
Rückkehr. So kann der Spielstand auch nach Erledigung des Signals während
des Rückflugs mit den bestehenden Ortsprüfungen geladen werden.

Die Wirtschaftsprüfung akzeptiert denselben bestätigten Ereignisort wie
die NPC-Routenprüfung. Ausrüstung und Betriebsdaten lediglich getesteter
Fremdrümpfe werden beim Speichern der eigenen Schiffe ausgelassen.

Dies gilt auch für Stationszuweisungen. Ein aktiver, nicht erworbener
Testrumpf darf keinen nicht ladbaren Spielstand über den regulären schreiben.

## Pod recovery at salvage rank 5

The existing sector salvage event checkpoint accepts the pod-recovery type.
A pending offer retains its location and field seed. After a successful exit,
the existing transfer stage retains the destination and pending credits until
delivery. The event is resolved and its credit balance cleared exactly once.
The two generated fleets, the active tractor timer and the oxygen clock live
only in the local scene. Career saves require a stationary orbit or port.
Temporary combatants never enter the sector population or ship ownership.
Coverage lives in tests/combat/pod-recovery-fleet.test.cjs.

### Relic hunt (salvage rank 6)

The sector event checkpoint accepts `relics`. Its field seed determines the
three recorder containers, the archive section and the modified component.
The wreck registry restores inspected contacts and component status by wreck
ID. The clue count is derived from distinct inspected recorders. No separate
quest counter or reward inventory is serialized. The recovered module uses
the existing loose component inventory and its cargo reservation. Saves
remain restricted to stationary orbit or port. Regression coverage lives in
`tests/salvage/relic-hunt.test.cjs`.

### Patrol dispatch and civilian escorts

The four test careers now end at level six. Test levels remain session-only.
The patrol checkpoint accepts an escort assignment targeting an existing
civilian freighter. It stores elapsed protection time in clearSeconds using
the same deadline, status and settlement fields as a bounty. Existing route
and bounty saves remain valid. Customs uses the existing inspection state.
Pirate pursuit and distress interception reference live sector chases only.
No sector ship is cloned or transferred. Regression tests cover resuming
an escort, losing the target and settling once in tests/operations/patrol-dispatch.test.cjs.

### Field work, house mandates and market intelligence

The freight checkpoint stores the optional mandate flag on active contracts
and a paid intelligence flag for the current three-day board. The report
is calculated from current market data. Freight shortage orders use the
existing supply slot and settle against real cargo. Mining field orders
store the assigned field and per-asteroid contributions in that same slot.
Their reports award credits without removing ore. Field references are
validated separately from physical goods. Existing saves without these
optional fields keep their former behavior. Regression coverage is in
tests/operations/freight-contracts.test.cjs.

### Seventh test rank and multi-stage assignments

The session test selector supports rank seven for all four ship roles.
Rank progression is still undecided. Mining and salvage expeditions store
both sites and unique evidence keys on the supply order. The logistics
chain stores the next market, commodity, quantity and reward until the
first handover. The second handover uses the original deadline and order
ID. Only the current leg may pay out. All deliveries use existing cargo
and market settlement. The patrol checkpoint stores the defeated pirate
ID and uninterrupted orbit time on a military assignment. These optional
fields leave previous saves valid. Tests in tests/operations/expeditions.test.cjs
exercise reload and settlement across all four careers.

## Direkter Enterkampf im 1-vs-1-Testmodus

Die beiden ausgewählten Duell-Setups liefern ihre vorhandenen Crew-Templates
an die gemeinsame taktische Engine. Die Seiten erhalten getrennte IDs.
Der Testkampf hat keine Career-Settlement- oder Speicheroperationen; die
Checkpoint-Schaltflächen sind ausschließlich in diesem Modus ausgeblendet.
Beim Beenden wird die unveränderte Duell-Konfiguration wieder angezeigt.
Keine neue Save-Version, Migration oder persistente Zustandsautorität.

## Modulare 3D-Enterkampfwände und Bodenbeläge (PR #497)

Die Wand- und Bodengeometrien, Texturen, Rohrvarianten, Kamera und Animationen
sind flüchtige Grafikdaten. Optionale statische `wallVisuals`-Angaben sind reine
Darstellungsoptionen der Map-Definition; ältere Snapshots ohne diese Angaben
verwenden weiterhin die Standardgeometrien. Die logischen Wandfelder,
Türzustände, Kollisionsregeln, Kampfauswertung und Career-Checkpoints bleiben
unverändert. Keine neue Save-Version oder Migration erforderlich.

### Überarbeitete Enterkampf-Deckpläne

Die 13 Karten behalten ihre IDs. Neue Begegnungen verwenden die neuen Maße und
Deckpläne. Bereits gespeicherte Begegnungen laden weiterhin ihre vollständige
Map aus dem vorhandenen Snapshot, einschließlich alter Wand-, Tür- und
Einheitenkoordinaten. Optionale Boden- und Wanddarstellungen besitzen einen
Fallback; keine Save-Migration oder Änderung der Zustandsautorität.

### Einzelrückzug und Pfeilerdeckung

Reguläre Enterkämpfe erhalten ein Extraktionsschott. Der optionale Zustand
`withdrawn` bleibt pro Einheit im taktischen Snapshot erhalten; Lebenspunkte
und Crew-Identität bleiben unverändert. Evakuierte Einheiten sind nicht mehr
Teil der taktischen Aktionen oder Feldbelegung. Alte Snapshots ohne diese
Eigenschaft bleiben gültig. Neue Pfeiler und Extraktionsanker sind statische
Map-Daten. Wrackkarten behalten vorerst ihren bisherigen Rückzug.

### Rechtwinklige Deckgeometrie

Neue Begegnungen verwenden gemeinsame rechtwinklige Wandsegmente und eine
rechteckige Deckfläche. Die Geometrie ist statischer Teil der Map im bereits
vorhandenen taktischen Snapshot. Ältere Karten ohne Segmente nutzen weiterhin
ihre Hexfeld-Wände. Keine Änderung der Crew-, Sektor- oder Karriere-Autorität.

### Angreifergebundene Extraktion

Alle neuen Decks besitzen einen Extraktionsanker auf beiden möglichen
Angreiferseiten. Pro Begegnung wird nur das Schott des tatsächlichen Angreifers
angezeigt. Das bestehende `allowRetreat` unterscheidet Spielerangriff und
Verteidigung; `withdrawn` bleibt pro Figur gespeichert, auch für Gegner.
Der Ausgang `retreat` löst weiterhin den Enterkampf und setzt den Raumkampf fort.
Keine neue Save-Version. Die 1-vs-1-Auswahl ist flüchtige Lobby-Konfiguration.

### Ausgelagerte Enterkampfmodule

Die Angriffsauflösung und der Aufbau des Begegnungszustands sind abgeleitete
Hilfsfunktionen ohne eigene Speicherautorität. Beide sind im Owner-Register
als `derived` klassifiziert. Der bestehende taktische Snapshot bleibt für
Einheitenzustand, Zufallsfolge, Türen und Kampfausgang maßgeblich; keine neue
Save-Version oder Migration erforderlich.

### Spielerporträts

Alle fünf bestehenden Porträt-IDs werden auf ihre jeweiligen WebP-Dateien
abgebildet. Gespeicherte IDs, Profilstruktur und Crew-Identitäten bleiben
unverändert; keine Save-Migration erforderlich.

### Local Autopilot toggle (2026-12-15)

Manual input is transient and leased only to the live selected physical actor.
It is not a new physical-pose, equipment or save owner. The existing position,
velocity and heading remain authoritative. Restored/new sessions default to
Autopilot on; pressed keys, camera state and input leases are not serialized.

Audit follow-up: input leases are released on controller destruction, and fleet
ownership changes resolve the current live player actor. No save schema change.

### Budget Fleet Combat

The PvP editor holds only transient, detached ship drafts. Starting an encounter checks
both budgets and creates unique native fleet instances; no campaign wallet,
ship ownership, crew ownership or inventory is mutated. Team membership uses
the existing native fleet team keys, independent of who authored the roster.
Future campaign ownership, orders and multiplayer roster transport are separate
integrations, not a new independent career save schema.

### Local AI Bridge (PvP development only)

The new Fleet PvP · AI Bridge tab is independent of the original 1vs1 and
FleetCombat · Test lobbies, including their original configurations and navigation.
The Vite-only loopback bridge owns transient connection credentials and one
pending request. No persistent data or arbitrary file access is exposed.
Fleet configuration and optional weapon multipliers affect copied PvP setups
only, using the existing canonical budget validation; no catalog or Career Save
mutation. The current/last diagnostic battle, sampled weapon decisions and
browser errors are bounded transient UI state. Full native diagnostic exports
observe existing combat checkpoints without altering RNG or simulation state.

The WebMCP transport registers only page-local tools during the active bridge
lease, invokes the same existing read/command dispatcher, and retains one detached
read capture per dataset until the next capture or revocation. No new gameplay
state owner or Career Save fields are created.

## Fleet PvP: Ollama-Beobachter (PR #503)

Der externe, optionale Test-Beobachter arbeitet mit kurzlebigen, abgeleiteten
Snapshots und strukturierter Modellausgabe. Keine neue Gameplay-Autorität:
er sendet keine Befehle und speichert weder Token noch Career-Zustand.
Die extrahierte native Waffenfreigabe ist zustandslos. Keine Save-Migration.

## Externe KI-Erfahrungsdatenbank (Fleet PvP AI Bridge)

Die SQLite-Datei des Ollama-Agenten ist eine optionale, externe
Test-Erfahrungsdatenbank; kein Career-Save und keine zweite Eigentums-,
Fracht- oder Kreditautorität. Flottenentwürfe nutzen ausschliesslich
die vorhandene lokale PvP-Budgetlobby. Plan- und Gefechts-IDs sind
flüchtige Test-Metadaten. Die Bewegungsmessung arbeitet auf kopierten
Posen ohne Änderung der Laufzeitphysik. Keine Save-Migration.

## Schiffsausbau I–III

`ShipOwnershipService` bleibt die Autorität für bezahlte Rumpfausbauten und
gewählte Designs. Das Progression-Checkpoint trägt optional `upgrades` (pro
besessener stabiler Schiff-ID: `stage`, optional `designId`). Ein Ausbau belastet
die vorhandene Kreditautorität und verändert weder die Schiff-ID noch die
installierten Komponenten oder Crew-Zuordnungen. Designwechsel sind auf die
gleiche Rolle und Länge beschränkt und werden bei inkompatiblen Einbauplätzen
abgewiesen. Beim Restore werden Ausbaustufe, Design und Ausrüstung gemeinsam
validiert; Betriebsstoffkapazität wird anhand des ausgebauten Rumpfs geprüft.
Ältere Checkpoints ohne `upgrades` übernehmen die kleinste Stufe, die zu ihren
bereits eingebauten Modulen passt (neutrales Standard-Hülle-I-Modul ausgenommen).
Die bisherigen NPC-IDs mit `-mk4` bleiben lesbar; neue NPC-Ausbaustufen werden
über eindeutig auflösbare `-upgrade-2` / `-upgrade-3` Modell-IDs im bestehenden
NPC-Checkpoint repräsentiert. Das individuelle NPC-Identitätsfeld bleibt gleich.
Die bestehenden spezialisierten Piraten- und Drohnenprofile werden nicht
automatisch in kaufbare Spieler-Ausbaustufen konvertiert.

Die zusätzliche Regelmatrix und der erweiterte Modulkatalog fließen in den
Ollama-Katalog-Hash ein. Alte Lerndaten bleiben gespeichert, werden aber für
den neuen Katalog nicht als aktuelle Kampferfahrung verwendet.

## Schiffsinsignien

Die ausgewählte Symbolzelle (0–99) und RGB-Hexfarbe sind ein Teil des
unveränderlichen Spielerprofils. Der vorhandene Player-Checkpoint erfasst eine
abgelöste Kopie; der bestehende validierende Profil-Restore übernimmt das
Symbol. Alte Spielstände ohne Insignie erhalten das Standardwappen ohne
Schemawechsel. Die Insignie am aktiven Schiffsmodell ist eine aus dem Profil
erneut abgeleitete Darstellung, kein eigener Ausrüstungs- oder Speicherzustand.
NPC-Wappen leiten sich aus bestehender Piratengruppe, Patrouillenrolle und
Handelsmandat ab. Im lokalen PvP und Budget-Flottenkampf sind Wappen
flüchtige Lobbyparameter (ein Wappen pro Team); sie ändern keine Kampfregeln,
Budgetwerte oder KI-Planungsdaten.

### Zoomskalierung der Schiffsinsignien

Die Symbolgröße wird ausschließlich aus der dargestellten Rumpfgeometrie
abgeleitet. Keine Änderung gespeicherter Profile, NPC-Zustände oder Save-Schemata.

## Integrierter Ollama-Planer (Fleet PvP)

Die Verbindungspräferenzen (lokale Adresse, Port und Modell) sind reine
Anwendungseinstellungen im Browser, getrennt vom versionierten Career Save.
Die Bridge-Sitzung, Prozess-ID, Zugriffstoken, Planungsphase, Zeitmessung und
Konsolenausgabe sind flüchtig und werden beim Verlassen der Sitzung verworfen.
Der Planer verwendet die bestehende PvP-Budgetvalidierung und die bestehende
externe SQLite-Erfahrungsdatenbank; keine zweite Gameplay-Autorität.
Die Ausrüstung von Team A bleibt unabhängig vom noch nicht gestarteten
KI-Entwurf editierbar. Kein Career-Checkpoint und keine Save-Migration.

### Vorauswahl gültiger KI-Flottenentwürfe

Die Kandidaten sind aus dem aktuellen Schiffskatalog, den vorhandenen
Einbau- und Energiebeschränkungen sowie dem PvP-Budget abgeleitete,
flüchtige Vorschauen. Ollama entscheidet über die Auswahl und Anzahl;
die bestehende Prüfung beim Anwenden bleibt maßgeblich.
Fehlgeschlagene Modellauswahlen können als technische Hinweise in der
bereits vorhandenen externen SQLite-Erfahrungsdatenbank gespeichert werden.
Diese Hinweise sind keine Gefechtsergebnisse und ändern weder den Career
Save noch die Zustandsautorität. Keine Save-Migration.

### Schrittweise KI-Flottenwahl und Umbau

Flottenauswahl und Umbauvorschauen bleiben rein flüchtige PvP-Planungsdaten.
Die KI wählt nummerierte, bezahlbare Schiffsgruppen und einzelne kompatible
Modulwechsel; Restbudget und freie Schiffsplätze kommen aus der vorhandenen
Budgetlobby. Die endgültige Flotte wird weiterhin atomar validiert und erst
dann angewendet. Keine zusätzliche Spielzustandsautorität oder Save-Migration.

### Optionaler Groq-Anbieter

Anbieter- und Modellwahl sind reine Browser-Anwendungspräferenzen. Der
Groq-API-Key bleibt im Arbeitsspeicher des lokalen Entwicklungsservers und
wird ausschließlich für Groq-Anfragen bzw. als Prozessumgebungsvariable an
den Planer übergeben. Er gehört weder zum Career Save noch zum SQLite-
Erfahrungsspeicher. Flottenwahl, Validierung und Gefechtserfassung bleiben
unverändert; keine Save-Migration.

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

### Kapselwache und NPC-Rettungsmission

Das Rang-5-Gefecht erzeugt fünf Angreifer und sechs Verteidiger. Der zivile
Berger ist ein extern gesteuertes Kampfziel, kein zusätzlicher physischer
Flottenakteur. Die Kapselwache und Zielzuordnung werden ausschließlich aus
dem Feldzustand abgeleitet. Die lokale Szene bleibt transient.

NPCs verwenden dieselbe Ereignis-ID, denselben Seed und die bestehenden
NPC-Auftrags-/Routenfelder. Das zulässige Muster für virtuelle NPC-Zielorte
erfasst nun auch `salvage-special-pod-<day>-<serial>`. Die LOD-Auflösung
schreibt den Hüllenschaden in den vorhandenen NPC-Zustand; der Übergabehafen,
der Anspruch und die ausstehende Belohnung bleiben im bisherigen
Ereignis-Checkpoint. Kein neues Speicherformat. Die Belohnung kann nur
durch den berechtigten Auftragnehmer und einmalig am Ziel ausgezahlt werden.
Tests: `tests/combat/pod-recovery-fleet.test.cjs`,
`tests/combat/pod-recovery-npc.test.cjs`.

### Optionale Spielerflotten-Vorauswahl

Die Empfehlung erzeugt ausschließlich flüchtige PvP-Lobbyentwürfe und
ersetzt Team A erst auf ausdrücklichen Klick. Das vorhandene Budget- und
Ausrüstungsmodell bleibt maßgeblich; Team B und dessen Planung bleiben
unverändert. Kein neuer Zustand im Career Save, keine Migration.

### 2026-12-18 – Fleet AI planning checkpoints (transient)

The fleet lobby owns the active planning session and currently accepted revision ID. These are transient PvP lobby values, cleared on launch or configuration changes and excluded from Career Save snapshots. Each accepted revision is stored in the existing AI experience database; no new persistent gameplay owner or save schema is introduced.

### Emergency salvage boarding

The emergency salvage signal is saved by the existing sector salvage event
checkpoint. Its deck, components, pirates and time limit are derived from the
event seed. The boarding briefing and tactical encounter are transient; Career
Save and tactical checkpoints are unavailable during the encounter. On exit,
only secured or evacuated components are stored through the existing component
inventory owner, defeated pirate equipment uses the existing crew equipment
inventory, and actual participating crew injuries/losses are settled through
the crew roster. The signal is resolved once before loot is granted.

## Boarding-Trooper und UAL-Animationen (PR #516)

Die beiden Trooper-Modelle, die separat geladenen UAL-Animationsclips und
Waffenmodelle sind statische Assets beziehungsweise flüchtige Darstellung.
Die Revolverdarstellung ändert keine gespeicherten Waffen-IDs oder Kampfwerte.
Animationszustand, Waffenhand und Mündungsposition werden aus der laufenden
Szene abgeleitet. Bestehende taktische Snapshots und Career-Checkpoints bleiben
maßgeblich; keine neue Speicherautorität, Save-Version oder Migration.

## Persönliche Waffenfamilien und 3D-Zuordnung (PR #518)

Die technisch gespeicherten IDs und numerischen Kampfprofile bleiben unverändert.
Die Waffenfamilien Bolter, Nadelgewehr, Plasmagewehr, Meltergewehr und kurzes
Kettenschwert erhalten neue Anzeigenamen entsprechend den Sojourn-Modellen.
Vier nicht passende Fernkampfprofile werden aus dem aktiven Katalog genommen,
bleiben aber für bestehende IDs und Salvage-Varianten vollständig auflösbar.
Keine Migration von Crew-Ausrüstung oder Checkpoints, kein neuer State-Owner.
Die Modelldatei, Grifftransformation und Animationszuordnung sind statische
Präsentationsdaten; die Auswahl wird bei jeder Erstellung eines Boarding-Actors
aus dem vorhandenen Ausrüstungsprofil abgeleitet.

## Enterkampf-Balancing der Standardwaffen (PR #518)

Die Grundtrefferchancen und vier persönliche Waffenprofile sind statische
Kampfregeln. Neue Begegnungen erhalten die aktualisierten Waffenwerte; es
werden keine Ausrüstungs-IDs, HP, Rüstungswerte oder persistenten Felder
migriert. Bestehende taktische Checkpoints bleiben lesbar und behalten ihre
gespeicherten Waffenprofile; die Trefferformel gilt zur Laufzeit. Keine neue
Save-Version und kein neuer State-Owner.

## 1vs1-Enterkampfkonfiguration (PR #518)

Die individuellen Testtrupp-Ausrüstungen und Rüstungsfarben gehören ausschließlich
zur flüchtigen lokalen PvP-Lobby. Sie überschreiben beim Start Kopien der
bestehenden Crew-Templates, ohne Crew-Roster, Schiffsgefechte oder Karriere zu
verändern. Die rein optische Farbe wird optional im taktischen Snapshot
transportiert; direkte PvP-Gefechte haben weiterhin keine Checkpoints.
Keine Änderung am Career-Save-Schema und keine Migration.

Player customs inspections retain the pursuit or combat phase in the existing player society checkpoint. Pursuit progress (initial distance, elapsed and idle seconds, closest distance) is shared with the existing strategic chase; restore rebinds the outcome callback to the saved NPC movement without resetting its pose or clock. An unavailable patrol ends the pursuit without confiscation. A restored active player combat retains its customs context; if the combat is unavailable the inspection ends without inventing a capture. Only an actual catch or defeat by the patrol runs confiscation, and the result phase prevents duplicate settlement.

NPC customs pursuits additionally retain their original patrol ID, detected evidence, response and chase clock on the authoritative smuggler. A reload rebinds the existing physical chase without another random roll. Confiscation records only the cargo still present at the actual catch, not unrelated transfers during pursuit. Background NPC fleet combats are not serialized by the existing Career Save implementation; a saved customs combat is interrupted without a fabricated victory or seizure.

Multi-ship customs settlement keeps the original inspector and detected smuggler IDs when the player joins an existing NPC field fight. The encounter reference is transient, just like the existing NPC fleet combat; the saved smuggling checkpoint remains authoritative. Only an explicit surrender or boarding victory of the original inspector over the smuggler confiscates cargo in an NPC fleet battle. An unrelated pirate victory or a destroyed smuggler does not. Player combat incapacitation in a multi-ship encounter does not establish a customs capture without an explicit surrender or boarding result against the original patrol. Existing witness and reinforcement policy is unchanged (no dedicated customs reinforcement).

## Space combat outcomes and fleet presentation

The existing strategic combat checkpoint stores mutual destruction as
`winner: 'draw'` with reason `destruction`. Previous results remain valid.
No separate inventory transaction is stored. The background fleet resolver
only transfers pirate loot after destruction or surrender with a living victor.
Spectator focus, HUD time and the visible mine event identities are
transient projections. The engagement plan
only orders initial actors and introduces no new persistent state.

## Space combat target changes

The existing strategic combat runtime owns optional pending volleys after
a fleet target change. Each stores the original source and target IDs, side,
last aim, live projectiles, mines and released throws. The existing combat
checkpoint captures these as detached JSON. Staging validates the optional
groups before restore. Older checkpoints omit them. Actor references are
looked up in the fleet each frame. A single duel checkpoint does not restore
an entire fleet roster. Impact events and frame subdivisions are derived.
The fleet-ordnance regression exercises JSON round-trip and malformed input.

## Space combat package 3

No new save keys. The combatant still owns the active pass, maneuver,
last observed enemy HP and progress time, stalled posture and facing.
Mixed batteries now observe damage between strategic reviews. The
existing combat checkpoint continues to capture those fields. Intercept
points are calculated from the current actors. Audit counters exist
only in the diagnostic script and are never restored into a session.

## Space combat package 4

The cinematic session owns transient shot selection, approach predictions,
missile tracking and replay timing. It derives these from the current battle
and buffered frames. Restoring a battle starts fresh camera tracking. No
combat checkpoint field, save version or domain owner changes.

## Space combat package 5

The viewport keeps a transient damage comparison, listener and radio line.
The audio service releases the optional Web Audio context on disposal.
All effects derive from combat snapshots and the camera. No gameplay owner,
Career field or save version changes. The existing ambience slider also
controls hit and destruction sounds.

### PR #524 combat follow-up

Existing runtime checkpoints carry optional asteroidKind and initialRotation
on tractor payloads, including pending volleys. Fleet ordnance tests round-trip
both fields. Older records fall back to a resource body and zero rotation.
Mine contacts consume the runtime mine and use existing impact events.
Emergency performance derives from engine and power state. Camera focus,
route planning caches, radio cooldowns and sound buffers are transient.
No new save version or independent equipment owner.

### Package 5 text radio after 3fb758e

Radio message history, reply windows and channel timers are local to the
viewport. Fleet snapshots carry a detached radioTeams lookup derived from
existing team keys. No commands, faction assignments or saved fields change.

### Moving mining and salvage targets after 823f04c

Lead points, relative speeds and range checks derive from the current
field bodies. Reacquiring a distress target reuses resumeWorkElapsed.
No additional persistent state, field owner or save migration.

Follow-up after 18662e9 reuses the salvage hold controller without
adding state to either the field or the ship.

## Hardpoint-Kalibrierung (PR #526)

Nur X/Y-Koordinaten bestehender Triebwerks-, RCS- und Scheinwerferpunkte
wurden angepasst. Statische Definitionen werden beim Laden neu abgeleitet.
IDs, Checkpoint-Schema und Save-Version bleiben unverändert. Keine Migration
oder neue Zustandsautorität erforderlich.

### NPC forward travel and ambient field effects

Civilian field orders and misaligned NPC pursuit or escape select the existing
forward-travel preference from the current route and ship heading. Saved
position, velocity, heading, navigation mode and combat progress retain their
existing owners and formats. No new state or migration is required.

Ambient flight particles, asteroid gas and animated dust layers are transient
rendering effects derived from field seeds, time and the existing scene
geometry. Their cached density sprites and animation phases have no gameplay
or collision authority and are not included in Career Save checkpoints.

Dust wakes are bounded, transient world-space presentation samples. A ship's
existing position and thrust are read to displace and entrain nearby visual
dust. Wake age, cached sprites and retained dust density are not saved and do
not affect flight, targeting, collision or visibility rules.

The forward-travel integration limits the preference to longer field routes
outside precision approaches and traffic escape maneuvers. It remains a
derived command policy with no additional checkpoint fields.

Die seit dem Wolkenaustritt zurückgelegte Strecke ist ebenfalls rein
visueller, flüchtiger Renderzustand. Die Staubspur wird räumlich auf 60 m
begrenzt; keine Änderung am Save-Format.

### Combat impact audio samples

Shield and hull sample buffers are transient Web Audio presentation resources.
They are decoded from bundled OGG files on audio unlock and are not gameplay
state. The existing volume preference, combat events and Career save schema
are unchanged. No additional checkpoint fields or migration are required.

### Tactical spacing and powered RCS

The 60% powered RCS acceleration is a derived static flight parameter. Work
station and precision speed/throttle limits remain separate order parameters.
Combat spacing and escape preferences are derived each planning tick from
the existing actor and target. Forecast samples and projected cooldown clocks
are transient; the existing navigation checkpoint retains the selected command
and elapsed time. No schema or save version changes.

### Directional combat posture and minefield follow-up

Weapon alignment and predicted mine corridor are derived from existing
mounted weapons, strategy, cooldowns and pose at planning time. The existing
navigation order/checkpoint owns the selected command. No fields or save
schema changes.

### Defensive reaction to committed ram

Incoming ram risk and the detached charging-opponent forecast are derived
from existing movement state, armor and ram phase. The existing navigation
order and checkpoint own the replacement command; no new state fields,
snapshot owner, save schema or migration.

### Shared flight and combat rendering performance (PR #533)

The existing inertial navigation checkpoint retains its selected maneuver,
forecast trajectory, elapsed time and other saved fields. Combat may skip
materializing the unused presentation path; the underlying checkpoint is
unchanged. The expanded search retains the original candidate order and
selection semantics. Reused enemy forecasts are local to one tactical
preference, and weapon clocks remain independent for each candidate.

Static hull overlays, projected dust and wake samples, and per-frame ship
geometry are transient rendering caches. They are rebuilt from existing
state and are never serialized. No new gameplay owner, checkpoint field,
save version or migration is required. Navigation checkpoint parity and
strict combat replay tests retain their existing expected behavior.

The follow-up separates pure candidate construction into its registered
`derived` module and moves the frame cache to `FleetNativeShipSprites`.
Neither is a new state owner; the same commands and projections are reused.

### Damage smoke and hull impact variation

Combat and distress damage renderers share a cached, procedural smoke-wisp
atlas with the existing ambient dust texture generator. Vent velocity, puff
size, opacity, sprite selection and age are presentation-only. Hull-hit audio
adds bounded per-voice pitch/playback-rate and high-shelf variation to the
existing decoded OGG. Shield and destruction voice settings are unchanged.
No gameplay state, damage law, save field or schema is added or modified.

Damage-particle visibility uses the shared transformed canvas bounds test;
particle aging, emission, cap and ordering are retained. The visibility
predicate and compacted presentation arrays are transient, not saved.

### Crew combat radio

The combat setup projects the existing, available roster and station assignments
into deeply frozen presentation-only radio crew metadata. For synthetic duels
and NPC rosters without manual station assignments the existing crew order is
mapped to the ship's station list. The runtime snapshot reuses this immutable
projection rather than allocating a second crew roster each frame. It is
reconstructed when the combat setup is created/restored; no combat checkpoint
or career save field changes. Radio event cursors, cooldowns, chosen dialogue
variants, portrait load state and window minimization are transient viewport
state. The independent full-hide setting uses the existing display preference
storage, not Career Save. The actual damage, weapons and simulation RNG remain
unchanged.

### Portrait presets and expendable combat debris

Portrait presets only initialize the existing captainName and shipName
draft fields. User edits use the unchanged PlayerProfile persistence path.
The combat-only throwProtected flag is derived from the native field
owner (salvage target or asteroid deposits), not a new persistent property.
The existing field owner and resource inventories remain authoritative.
Radio sides and current opponent are transient viewport presentation.

### Wiederkehrende Kapitäne aus der Charakterauswahl

Neue Karrieren erzeugen ausschließlich die vier nicht gewählten Porträt-IDs
als stabile `career-captain-1` bis `career-captain-5`-Identitäten in der
vorhandenen Sektor-NPC-Liste. Startort, Credits, Rumpf, Beruf, Ausrüstung,
Autonomie und Fahrtfortschritt verwenden den bestehenden NPC-Checkpoint.
Die bevorzugte Werftanschaffung und das Kontaktporträt werden aus der
Identität abgeleitet; kein zusätzlicher Fortschrittszähler und keine
Save-Schemaänderung. Bei einem Schiffsverlust bleibt der Charakter als
Überlebender erhalten und die vorhandene Versicherungs-/Ersatzlogik
beschafft den zuletzt erreichten Rumpftyp. Alte Karrieren werden
unverändert geladen; die Initialisierung findet nur beim Neustart statt.

### Zielnachführung und Boost beim Rammen (PR #538)

Der kürzere Vorhalt im Endanflug wird aus der bestehenden Position,
Geschwindigkeit und Drehbewegung des Zielschiffs abgeleitet. Die frühere
Neuplanung innerhalb von 300 m nutzt denselben Navigationszustand mit
bereits vorhandenem Manöver, Zeitablauf und Sicherheitsprüfungen. Der
Boost-Start wird aus der vorhandenen Geschwindigkeit, Ladung und
Rammphase berechnet. Es gibt keinen zusätzlichen Timer, keine neue
Rammphase und keine zweite Flugautorität. Die bestehenden Zustands- und
Checkpoint-Schnittstellen bleiben unverändert; ältere Spielstände
benötigen weder eine Migration noch eine neue Save-Version. Nach dem
Laden gilt die aktualisierte Steuerungsentscheidung aus den vorhandenen
Zuständen. Der Regressionstest für 18 Endanflüge prüft die tatsächliche
Kontaktgeometrie; die bestehenden Navigations- und Career-Checkpoint-Tests
prüfen weiterhin die unveränderten Persistenzschnittstellen.

### Waffenlabor 04 – sechs neue Waffeneffekte (2026-12-31)

Die sechs ausgewählten Waffen erhalten rein visuelle Schuss- und
Kontaktanimationen im gemeinsamen Renderer. Alle Treffer, Projektilpositionen,
Schildkontakte und Phasen werden aus den bestehenden Snapshots und
Animationsuhren abgeleitet. Keine zusätzlichen gespeicherten Zustände,
kein neuer Schadens- oder Flugpfad und keine Save-Migration.

### Eigenständiges Tutorial-System

Die unveränderliche Szenario-Konfiguration liefert Basiswelt, Hafenprofile,
Startpopulation und Kampagnenpakete an dieselben Controller und Fachservices.
Die Tutorial-Karte ist keine temporäre Missionswelt der Hauptkarriere.
Der bestehende NPC-Checkpoint enthält die Basiswelt-ID; die Wiederherstellung
wählt damit vor dem atomaren Staging dieselben Szenariodaten aus.
Der bestehende Hauptspiel-Slot `sojourn.career.v1` bleibt unverändert;
die Tutorial-Karriere nutzt denselben Save-Vertrag unter
`sojourn.career.v1.tutorial-system`. Keine Übertragung von Fortschritt,
Waren, Ausrüstung, NPC-Zuständen oder Credits zwischen den Slots.
Die Depotkonzessionen werden gegen die tatsächlich vorhandenen Depot-IDs
geprüft, nicht gegen eine zweite Logistikimplementation. Feldaufträge und
Expeditionen verwenden die aktive Basiswelt auch bei der Save-Validierung.
Gefängnis und Wurmlochgenerator sind zunächst statische Orte;
Transitfreigabe und Tutorialhandlung haben noch keine Zustände.

### Ambient tractor-debris replenishment (PR #540)

The original field generators provide a derived, cloned template of only the
non-resource asteroid debris and non-lootable salvage fragments eligible for
the existing tractor throw. The templates are rebuilt before asteroid-motion
restore and at permanent salvage generation; they are weakly associated with
the authoritative field objects, not a second simulation or save schema.
Leaving a player field for the star map, or visiting it again, adds missing
eligible IDs at clear seeded or nearby positions only if combat does not own it. Remounts of the same scene, boarding
returns, special-event salvage and active NPC/player engagements do not
replenish. Existing bodies, mining chunks, claims, wreck inventories, combat
wreck lifetimes and held/thrown mines are not modified. The mining checkpoint
continues to preserve removal until the next eligible visit; the existing
permanent-salvage geometry is derived on career load. No version change.
