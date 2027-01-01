# Verbindliche Architektur: gemeinsame lokale Flugphysik und Feldsimulation

Stand: 27.11.2026. Arbeitsbranch: `refactor/unified-field-flight-physics`.

Dieses Dokument ist der Arbeitsvertrag für die Umsetzung und die Übergabe an
neue Chats. Vor jeder Änderung vollständig lesen. Nicht als erledigt melden,
was nur analysiert, extrahiert oder teilweise migriert wurde.

## Ausgangspunkt und Referenzhierarchie

- Basis: Main nach PR #408, Commit `6babc77e520d5c30f49f6876fc325dd110a7d02a`.
- Sicherung vor #407/#408: `backup/pre-refactoring-2026-11-27`, Commit
  `ef2f3ac5f917cc61782079ad94c9e8ae56a43c4c`. Kein echter Tag angelegt.
- Priorität 1: PvP 1vs1 um PR #400, Main-Commit
  `3d15b80a3cbed44167e2a4afba4a3ff50f7286af`.
- Priorität 2: FleetCombat desselben historischen Stands.
- Priorität 3: zivile Kampagne (Asteroiden- und Wrackfelder), wenn die
  höher priorisierte Referenz eine Mechanik nicht enthält oder nicht geeignet ist.

Bei jeder Regel die gewählte Quelle und Abweichungen begründen. Kein globaler
Rollback auf #400; spätere Features und Fehlerkorrekturen bleiben erhalten.
Explizite Nutzeranforderungen (z. B. kleine Trümmer verdrängen statt abprallen)
haben Vorrang vor historischen Fehlern. Bei widersprüchlichen Spielregeln ohne
eindeutige Vorgabe Entscheidung offen dokumentieren, nicht stillschweigend ändern.

### Befund zum Start

Bytegleich zwischen #400 und neuem Main: `combat-inertial-thrust.ts`,
`strategic-combat-movement.ts`, `combat-ram-targeting.ts`,
`combat-route-steering.ts`, `combat-contact-response.ts`.
Die Kollisionsreaktion auf Asteroiden änderte sich in #402 (vor #407/#408);
eine stärkere Rückstoßwirkung ist plausibel, aber nicht dynamisch nachgewiesen.
Die Kampfrouten änderten sich mathematisch kaum; die Rammzielberechnung ist
bereits in #400 enthalten. Historisch heißt daher nicht automatisch fehlerfrei.

## Geltungsbereich

Lokale Karten: PvP 1vs1, FleetCombat, Kampagnenkampf und zivile Kampagne in
Asteroiden- und Wrackfeldern; Spieler, Miner, Berger, Frachter, Piraten,
Patrouillen, Drohnen und physische Feldobjekte. Auch Hintergrundsimulation
derselben Felder und Übergänge zwischen Kampf und Arbeit.

Sternkartenwirtschaft, Handel, übergeordnete Kampagnenlogik und globale
Navigation sind nicht Gegenstand dieses Arbeitsbranches. Bestehende Missionen,
Save/Load, Wirtschaftskreislauf und Ressourcenbestände dürfen nicht regressieren.

## Zielarchitektur

```text
Spielerauftrag       NPC-Auftrag       Kampftaktik
       |                  |                  |
       +------------------+------------------+
                          |
               Gemeinsame Navigation
              Route, Hindernisse, Prognose
                          |
              Gemeinsame Flugsteuerung
              Drehen, Schub, RCS, Bremsen
                          |
                 Eine einzige Physik
        Vektor, Masse, Trägheit, Impuls, Kontakt
                          |
             Ein autoritativer Feldzustand
              Schiffe, Asteroiden, Wracks
```

Die KI entscheidet WAS zu tun ist; Navigation und Flugsteuerung bestimmen
WIE. Der physische Integrator ist der einzige reguläre Besitzer der
Positions-, Geschwindigkeits- und Drehintegration. Kontaktauflösung,
physische Constraints, initiale Platzierung und staged Restore dürfen
Zustände nur über klar definierte Zuständigkeiten ändern. Kein Teleportieren
oder sofortiges Nullsetzen als normales Flugmanöver. Keine zweite Physik für
Spieler, NPC, Drohne, Bergung, Mining oder Kampf. Dieselben Eingaben
einschließlich Schiffsparametern, Crew, Zustand, Flugauftrag und Zeitschritt
müssen dieselben physischen Ergebnisse liefern.

Taktische Ziele, zivile Vorfahrt, Arbeitsreichweite, Boost-Freigabe,
Rammabsicht, Sensoraufträge, Waffenwinkel und unterschiedliche Ausrüstung
dürfen als explizite Eingaben/Policies variieren; sie dürfen keine verdeckte
zweite Physik etablieren. Parallel laufende native 1vs1 bleiben bestehen.
Jeder Actor und Feldkörper wird genau einmal pro vorgesehenem Teilzeitschritt
integriert; Paar-/Phasenbesitz verhindert doppelte Kontakte und Schäden.

## Was ausdrücklich nicht gewünscht ist

- Keine neue Engine, keine parallele Ersatzengine und keine neue Schicht, die
  die alten alternativen Implementierungen unverändert weiterbetreibt.
- Keine bloße Zusammenführung von Hilfsfunktionen als fertige Vereinheitlichung.
- Kein Modus-Flag, das bei identischen Bedingungen eine andere Physik auswählt.
- Keine direkten Positionsänderungen in KI, Wegpunktlogik oder Arbeiterlogik.
- Kein Verlust von Features, Crew-Boni, Waffenverhalten, RCS, Boost, Rückwärtsflug,
  Positionshaltung, Enter-/Traktor-/Rammmechanik, Mining-/Bergungsereignissen.
- Kein ungeprüftes Ändern von Kampfbalance, Schadenswerten, Ticks, RNG,
  Missionsabläufen oder Ressourcenmengen zur Behebung von Tests.
- Keine großen fachfremden Erweiterungen oder unnötigen Adapter/Manager.
- Keine abgeschwächten, gelöschten oder auf das neue Fehlverhalten umgeschriebenen
  Tests, nur damit CI grün wird. Geänderte Erwartungen müssen fachlich begründet
  und durch erlaubte Verhaltensänderungen gedeckt sein.
- Kein Merge ohne ausdrückliche Freigabe und grüne erforderliche Prüfungen
  des tatsächlichen PR-Heads. Keine falsche Fertigmeldung.

## Verbindliche Phasenentscheidung – 01.12.2026

Nutzerentscheidung: Erst die gemeinsame Architektur vollständig umsetzen,
dann den vereinheitlichten Branch einfrieren und unter identischen
Ausgangsbedingungen gegen Main vergleichen. Kampfsimulation ist dynamisch;
abweichende historische Gefechtsverläufe sind zulässig, wenn fachlich
begründet. Keine parallelen Implementierungen zurückholen. Die
Referenzhierarchie bleibt 1vs1 → FleetCombat → Kampagne. Echte Defekte
und funktionale Regressionen bleiben zu beheben.

Implementierungsabschluss und endgültige Abnahme sind getrennt. Nach
geschlossenen Implementierungsarbeiten mit belegten zielgerichteten Tests
zum nächsten Paket wechseln. Keine wiederholten generischen Paketaudits.
Der abschließende Gesamt-Audit und Main-Vergleich finden einmal nach
F01–F08 statt. Die bisherigen Checkboxen dokumentieren die endgültige
Abnahme, nicht den Beginn des nächsten Pakets. Historische Replay-Hashes
werden unverändert aufbewahrt. Nur im Architektur-PR #421 werden die
exakten Hashabweichungen vorübergehend protokolliert statt als Fehler
gewertet; alle übrigen Assertions einschließlich Determinismus,
gültiger Physik, Bewegungsqualität und Missionsregressionen bleiben
verbindlich. Standard-/Main-Tests sind weiterhin strikt. Vor Abschluss
der Vergleichsphase die temporäre Ausnahme entfernen. Kein Merge vorher.

## Arbeitspakete und verbindliche Abnahme-Checkliste

Die Paket-IDs sind stabil. Der Status steht je Paket in der Checkliste.
Abhaken erst nach Erfüllung sämtlicher Kriterien des jeweiligen Pakets und
Eintrag der Nachweise in den Nachweisblock. Teilfortschritt wird im Arbeitslog
festgehalten, nicht mit einem Haken. Reihenfolge grundsätzlich F01 bis F08;
Abhängigkeiten können gemeinsame kleine Migrationsschritte erfordern.

### F01 – Physischer Schiffszustand

- [x] F01 Gemeinsamer physischer Schiffszustand

PvP als Referenz: Position, vollständiger XY-Geschwindigkeitsvektor,
Ausrichtung, Drehgeschwindigkeit, RCS-/Schubzustand. Geschwindigkeit ist
abgeleitet (vorzeichenbehafteter Längsanteil nur als Projektion); keine zweite
autoritative Geschwindigkeit. Schiffsmasse und physische Abmessungen zentral
aus Definitionen, soweit vorhanden. Fehlende Parameter vor Festlegung prüfen.

Inventar: `src/core/local-space-types.ts` (LocalShipState),
`src/systems/combat/strategic-combat-types.ts` (MutableCombatant),
`src/systems/local-space/local-space-ship-velocity.ts`, NPC-Feldzustände,
Drohnenzustand und Feldbrücken. Vorher alle Konstruktoren, Schreibstellen,
Checkpoints, Snapshots und Restore-Aufrufer erfassen. Ein gemeinsamer Vertrag,
keine dauerhaft parallelen Vektoren oder abgeschnittene seitliche Geschwindigkeit
bei Kampfbeitritt/-ende. Save-Owner und Migration/staged Restore prüfen.

Abnahme: Start-/Endzustände und Geschwindigkeitsvektoren bei Moduswechsel,
Save/Load und parallelen Duellen bleiben korrekt. Alte Zustandskonvertierungen
sind gelöscht oder nachweislich reine Daten-/UI-Adapter.

### F02 – Gemeinsame Flugsteuerung und Triebwerksphysik

- [ ] F02 Gemeinsame Flugsteuerung und Triebwerksphysik

Referenz: `src/systems/combat/combat-inertial-thrust.ts` (applyInertialThrust)
und `strategic-combat-movement.ts` (performCombatThrust), #400.
`src/systems/ships/ship-stats.ts` liefert bereits gemeinsame Bewegungswerte.

Übernehmen/extrahieren statt neu erfinden: Drehung, Hauptschub, Beschleunigung,
Trägheit, Verzögerung/Gegenschub, RCS-Translation, Boost/Ramp, Traktorassistenz,
Drift bei Energie-/Triebwerksausfall und Feldgrenzen. PvP-Konstanten zunächst
bewahren; fehlende Rückwärtskorrektur, Stationshaltung und präzises Stoppen
aus der zivilen Referenz als Befehle an dieselbe Physik überführen.
Auftragsbefehle können Zielausrichtung und Bewegungsrichtung unabhängig
vorgeben, ebenso Zieldrehung und Sollgeschwindigkeit/Stop.

Ablösekandidaten: `local-space-autopilot.ts` (advanceForwardRoute,
advanceReverseCorrection, faceAutopilotTarget, resetAutopilotMotion),
`field-ship-routing.ts` (moveFieldShip), `npc-worker-primitives.ts`
(moveToward), lokale Stationshaltung, Miner-/Berger-Arbeitspositionierung,
Piraten-/Patrouillen-/Drohnenbewegung, Distress-Navigation.
Jede verbleibende Schreibstelle erfassen und begründen. Taktische
Waffenausrichtung, Boost-Entscheidung und zivilen Auftrag nicht entfernen.

Abnahme: gemeinsamer Integrator und gemeinsame Flugsteuerung in allen Modi;
kein eigener ziviler Integrator mehr. Gleiches Schiff bei gleichem Befehl:
gleiche Beschleunigungs-, Brems-, Dreh-, RCS- und Driftkurve einschließlich
Rückwärtsfahrt, Stoppen, Positionshaltung, Boost, Traktor und Ausfall.
Präzises Anfliegen ohne Positionssprünge; RCS-Anzeige folgt echter Bewegung.

### F03 – Kollisionsphysik und Hindernisklassifizierung

- [ ] F03 Gemeinsame Kontaktphysik und Hindernisklassifizierung

Nutzerziel: kleine Asteroiden und Wrackteile werden verdrängt, das Schiff
verliert dabei nicht abrupt seine Fahrt; keine Routenumwege um kleine Trümmer.
Große Asteroiden und massive Wracks bleiben Hindernisse; das Schiff verliert
abhängig vom Massenverhältnis und Kontakt Geschwindigkeit oder prallt ab.
Masse, Trägheitsmoment, Kontur, Rotation und `routeBlocking` sind unabhängig
vom Modus; nicht aufgrund von `kind` beim Kampfbeitritt neu festlegen.
Ressourceninhalt ist nicht dasselbe wie physische Hinderniseigenschaft.

Grundlagen: PvP-Kontaktgeometrie und vorhandene massenabhängige Impulsrechnung
in `local-space-collision.ts` (resolvePairImpulse, separatePair), bestehende
compound-contact-/Schild-/Hüllengeometrie. Schild- und Hüllenkontakt können
unterschiedliche Formen und Schadensparameter haben; ein Impuls-/Kontaktkern.

Ablösekandidaten: `combat-asteroid-contacts.ts` (zusätzlicher massenunabhängiger
Rückstoß), `combat-asteroid-motion.ts` (Masse-/Trägheitsmultiplikation),
`field-debris-contact.ts`, `security-drone-debris-contact.ts`,
`security-drone-solid-contact.ts`, `combat-bystander-contacts.ts`,
`combat-contact-response.ts`, `ship-shield-collision.ts`,
`distress-ramming-physics.ts`, `salvage-shield-contact.ts`.
Nicht blind Dateien löschen: fachliche Kontaktgeometrie, Schadensparameter,
Feedback, Paaransprüche und Arbeitseffekte erhalten.

Abnahme: identische Kontakte in allen Modi, kleine/massive Körper, gleiche
Masse, stehende und bewegte Partner, schräge Kontakte (Tangentialbewegung),
Schild an/aus, Drohnen, Rammen, Wracks, Kettenkontakte, Grenzen, keine
Doppelimpulse und kein zusätzlicher Schaden beim Moduswechsel.

F03-Audit, 28.11.2026 (in Arbeit): Asteroid-gegen-Asteroid nutzt bereits
`local-space-collision.ts` in Kampagne und Combat. Der Combat-Adapter veränderte
aber Ressourcenmassen beim Moduswechsel, teilte die Felsreaktion zusätzlich
durch eine Art-Widerstandszahl und wendete auf das Schiff einen festen Faktor
`1.15` an. Die zivile Schildauflösung übertrug Impuls nur auf den Fels; freie
Feldtrümmer verwendeten einen festen Mindestkick `5`/Faktor `1.15`.
Schiffkontakte nutzten `pushWeight` oder getrennte Impulsregeln.

Massenentscheidung nach Nutzerfreigabe, 28.11.2026: `ShipDefinition` hat keine
Rumpfmasse. Die gemeinsame effektive 2D-Schiffsmasse wird daher aus der
strukturierten metrischen Rumpfellipse berechnet:
`π × combatHullRadii.radiusX × combatHullRadii.radiusY × 5.8`. Die Referenzdichte
`5.8` stammt aus den natürlichen Ressourcenasteroiden des bestehenden
Feldgenerators. Länge und Schild-Hardpoints/Geometrie kommen aus den Schiffs-
und Schirmdaten; Bildpixel oder Silhouetten werden nicht ausgewertet. Die
Formel gilt für Spieler, NPCs und Kampfadapter gleichermaßen. Asteroiden behalten
ihre vorhandene, material-/wrackabhängige Masse, Schwerpunkt-, Rotations- und
Trägheitsdaten; ein Kontaktimpuls ändert auch ihre Rotation am Kontaktpunkt.
Schiffe führen keine separate physische Spin-Geschwindigkeit, daher erzeugt
dieses Paket keine neue Drehmechanik für Schiffe.

F03-Umsetzung, noch nicht abgenommen: ein gemeinsamer Kern verteilt Trennung
und Normalimpuls nach inverser Masse. Kampagne, PvP, Feld-NPCs, leichte Trümmer,
Schiffs-Paare, gemischte PvP/Feldkontakte, Drohnen und die kinematische
Distress-Rammaktion verwenden denselben Kern. Leichtes Material wird aus seiner
vorhandenen Masse verdrängt und überträgt den Gegenimpuls auf das Schiff;
massive Körper bewegen das Schiff stärker. `routeBlocking` wird als physische
Eigenschaft vom Feld in Combat kopiert; `kind` bleibt Material-/Darstellungs-
information. Nur historische Combat-Snapshots ohne das neue optionale Feld
verwenden den Legacy-Fallback. Kampf- und zivile Schadensparameter,
Schild-/Hüllenfeedback, Ramm-Cooldown und Paaranspruch bleiben getrennte
Gameplay-Policies und werden nicht doppelt ausgelöst.

Abnahme am 28.11.2026: `npm run format:check`, `npm run lint`,
`npm run typecheck`, `npm run deps:check`, `npm run persistence:check`,
Quick Suite (410/410) und `npm run build` bestanden. Der neue direkte
Produktionspfadvergleich deckt identische zivile und Combat-Asteroidenkontakte,
Schiff-/Felsposition und XY-Geschwindigkeit sowie Tangentialerhaltung ab;
weitere vorhandene Regressionen decken Schilde, Drohnen, NPCs, Wracks,
Salvage, Navigation, Grenzen, Paaransprüche und Checkpoints ab. Der historische
PvP-1vs1-Replay-Hash blieb exakt; die F03-Massen-/Kontaktregressionen und beide
GitHub-Actions-Workflows auf PR-Head `e3346c047b44fe8daf9bdd605bf321ea2ea552fd`
bestätigen die Abnahme. Die unveränderten Schadens-/Feedback-Policies und die
gemeinsame Feldkörperklassifizierung wurden ebenfalls durch die vollständige
Regressionstests geprüft.

### F04 – Gemeinsame Navigation

- [ ] F04 Gemeinsame Navigation und Hindernisvermeidung

PvP `combat-asteroid-routing.ts` / `combat-route-steering.ts` als bevorzugte
Grundlage für den schnellen Flankenversuch; vorhandene zivile Gittersuche in
`local-space-navigation.ts` bleibt gemeinsamer Fallback bei komplexen
Hindernissen, nicht als paralleler Modusplaner.
Einheitliche Hindernis-/Konturabfrage, Sicherheitsabstände anhand realer
Geometrie, Prognose mit tatsächlichem Vektor und Bremsweg, gebundene
Ausweichwegpunkte, Fortschrittsüberwachung, sichere blockierte Routen.
Ein gemeinsamer Planer darf unterschiedliche Suchverfahren nach Situation
wählen; weder PvP noch ziviler Modus dürfen eigene Ersatzphysik besitzen.

Ablösekandidaten: `field-ship-routing.ts`, `local-space-autopilot-hazards.ts`,
`field-traffic-priority.ts`, `local-space-wreck-navigation.ts`,
`salvage-work-navigation.ts`.
Zivile Vorfahrt und taktische Absicht sind Policies. Absichtlicher Rammkurs
darf das Ziel, nicht andere Hindernisse, aus der Vermeidung ausschließen.
Tor-/Ausflugregeln, Arbeitsabstände und Zielbelegung erhalten.

Abnahme: freie, dichte und blockierte Felder, bewegte Hindernisse, Gegenverkehr,
Ausfahrt, kleine Trümmer ohne Detour, große Hindernisse sicher umfliegen.
Kein Durchreichen einer erwiesenermaßen blockierten Endroute; weniger
ungewollte Großkörperkontakte ohne Verschlechterung von Flugleistung.

F04-Audit und Implementierung, 28.11.2026 (abgenommen): Die PvP-Zwei-
Flanken-/10-Hop-Suche ist jetzt der gemeinsame schnelle erste Versuch in
`local-space-navigation.ts`; komplexe Felder fallen auf dessen gemeinsame
44-m-A*-Suche zurück. Combat behält persistente taktische Routenbindung,
verwendet aber denselben Planer und gemeinsame Segmentgeometrie. Fehlgeschlagene
Routen ergeben keine Gerade durch ein Hindernis. Combat projiziert reale
Asteroidenvektoren bis zum aus Schiffsgeschwindigkeit und Beschleunigung
berechneten Bremszeitpunkt. Feld-NPCs verwenden den gemeinsamen Segmentcheck;
Patrol behält den begrenzten Sichtgraphen als Performance-Ausnahme. Verkehr
behält Vorfahrt und relative Swept-Step-Regeln. Der zivile Autopilot behält
Crew-/Sensorwarnungen und seine Zeit-bis-Kreuzung-Gefahrenpolicy. Salvage plant
Distress-Wrack und Verkehr jetzt gemeinsam; die Einzelkreis-Implementierung
`distress-navigation.ts` ist entfernt. Die identischen Kampf-/Zivilpfade,
bewegte Hindernisse, blockierten Ziele, Combat-Dichte und Distress-/Verkehrs-
Kombination werden durch Produktionspfadtests verglichen.

Wiederaufnahme am 28.11.2026: Der Route-Planer wurde in
`local-space-route-flanks.ts` aufgeteilt, damit das Navigationsmodul unter der
500-Zeilen-Grenze bleibt. Salvage akzeptiert jetzt auch einen vom Planer als
`compromised` markierten, aber tatsächlich geplanten A*-Weg statt bei jeder
reduzierten Sicherheitsmarge die Anfahrt neu zu starten. Die erste gemeinsame
A*-Combat-Variante veränderte den historischen #400-Replay und verhinderte im
dichten Asteroidenfeld einen Angriffsdurchflug. Die Ursache war nachweislich
der abweichende Combat-Anflugpfad. Combat verwendet nun den bereits gemeinsam
genutzten PvP-Flanken-/10-Hop-Algorithmus und gemeinsame Segmentgeometrie;
bewegte Asteroiden werden für die Planung weiterhin mit ihrem echten Vektor
projiziert. Die Notausweichflanke bleibt erhalten. Damit bestehen der
Combined-Battle-Replay (alle drei Seeds), der dichte Asteroidenkampf und der
neue Combat-/Zivil-Routenparitätstest.

Lokale Abnahme am 28.11.2026: `npm run check:quick` bestanden — Format, Lint,
Typecheck, Dependency- und Persistenzprüfung sowie 411/411 Tests. `npm run
build` bestanden; Vite meldet weiterhin die bestehende Chunk-Warnung für das
1,22-MB-JavaScript-Bundle. Nach der Aktualisierung dieses Arbeitsnachweises
bestanden `npm run format:check`, `git diff --check` und der
Architektur-Dokumentationstest. Die erste CI-Runde fand die fehlende
Persistenzklassifizierung für `local-space-route-flanks.ts`; die Einstufung
als `derived` und der Persistenz-Auswirkungsvermerk sind ergänzt. Auf PR #410
bestand der korrigierte Stand `a3983b83` Quality Gate Run 1974 mit Format,
Lint, TypeScript, Dependency- und Persistenzprüfung, 411/411 Tests,
Drei-Tage-Wirtschaftssmoke und Produktionsbuild. Career-Browser-Restart Run
1189 bestand ebenfalls. Damit sind die F04-Abnahmepfade lokal und in CI grün;
F04 ist abgenommen. Der Build enthält weiterhin die bekannte Vite-Warnung
zum 1,22-MB-JavaScript-Bundle. Kein Merge nach Main.

### F05 – Kampftaktik und Manöver

- [ ] F05 Kampfmanöver und Rammverhalten

PvP #400 zuerst: Frontal-/Breitseitenangriff, Angriffspassagen, Distanzkampf,
Flucht, Minen, Traktor, Entermanöver und Waffenwinkel erhalten.
`combat-flight-intent.ts`, `combat-ram-targeting.ts`,
`combat-route-steering.ts`, `strategic-combat-movement.ts` prüfen.
Rammen gezielt verbessern: Abfangen statt endloser Verfolgung; bei Bedarf
Seitwärtsgeschwindigkeit abbauen, RCS-Ausrichtung, Abfangkurs festlegen,
Schub geben, nach verfehltem Anflug neu ausrichten. Keine alternative
Rammphysik. Historische Taktik nicht pauschal austauschen.

Abnahme: Replays für alle bestehenden Taktiken plus beidseitiges Rammen,
manövrierendes Ziel, Hindernisse, Abbruch und erneuten Ansatz. Messen:
Treffer/Rammquote, Dauer des Kreisflugs, Kollisionen mit großen Hindernissen,
Zeit in Waffenreichweite, Waffennutzung, Flucht und Entererfolg.
Unbeabsichtigte Balanceänderungen separat ausweisen.

F05-Implementierung und Replay-Nachweis vom 28.11.2026: Ein Ramm-Anflug, der
acht Sekunden lang ohne Nahkontakt bleibt oder im Nahbereich unter 25 m/s
radialer Schließgeschwindigkeit festhängt, gibt seinen Impact-Lock auf,
wechselt die Anflugseite und erhält drei Sekunden zum Neu-Ausrichten. Die
vorhandene Flugphysik und Ramm-Schadensregel bleiben unverändert;
`combat-ram-approach-replay.test.cjs` misst beidseitige Angriffe, bewegtes Ziel,
physisches Großasteroid-Hindernis, Wiederholungen, Nahkontakt-Stillstand und
Rammquote. Seed 123: bilateral 2 Anflüge je Schiff, 1 Kontakt, 0.25 Kontakte je
Anflug; bewegtes Ziel 3/3 Kontakte (Quote 1.00); Hindernis 4/5 (Quote 0.80),
24.29 m minimale Asteroidenfreiheit und 0 Kontaktframes. Alle Szenarien blieben
unter 20 s Stillstand im Nahbereich und hatten keine ungültigen Frames. Der
60-s-Kampfbasislauf misst außerdem Bewegung, Angriffspassagen, Waffenreichweite
und Feuerphasen; die Flucht-, Minen-, Traktor-, Waffen- und Boardingregressionen
laufen im Projekttestgate. F05 ist nach bestandenem PR-Head-Quality-Gate und
Browser-Restart-Smoke vom 28.11.2026 abgenommen.

### F06 – Gemeinsame Schiffs-, Crew- und Systemparameter

- [x] F06 Gemeinsame Schiffs- und Systemparameter

Ein Konfigurationspfad aus Rumpf, Komponenten, Crew, Schäden und Energie.
Bestehende `ship-stats.ts`, `ship-runtime.ts`, Crew-Skill-Formeln und
`combatSensorStats` verwenden. Separate Aufbaupfade in
`game-controller-combat.ts`, `npc-combatant-setup.ts`,
`duel-combatant-setup.ts` ablösen/reduzieren. Gleiche Crew-Werte wirken gleich,
NPCs dürfen andere Werte haben. Schilde, Schildregen/-sperren, Hülle,
gerichtete Panzerung, Schadensüberlauf je Schadensart, Waffen/Minen,
Sensoren, Subsysteme und Energieüberlastung/-ausfall prüfen.
Doppelte Schadenswerte und Initialisierung klären; keine stillen Balanceänderungen.
PvP-Regeln bevorzugen; fehlende Mechaniken aus nächster Referenz ergänzen.

Abnahme: gleiche Ausrüstung/Crew ergibt gleiche Werte und Auswirkungen;
Schild-/Hüllenzustand bleibt über Kampfgrenzen erhalten. Treffer und
Ausfallregeln über dieselben Funktionen; bewusst abweichende Parameter
dokumentiert. Keine neue zweite Komponenten- oder Crew-Berechnung.

### F07 – Ein autoritativer physischer Feldzustand

- [ ] F07 Gemeinsamer Feldzustand und einmaliger Tick

Kampf ist eine Auftrags-/Taktikänderung innerhalb eines Feldes, kein
Wechsel in eine unabhängig simulierte physische Kopie. Bestehende native
1vs1 und Fleet-Koordination behalten. `field-combat-arena.ts`,
`combat-asteroid-motion.ts`, `parallel-native-duels.ts`,
`native-fleet-advance.ts`, `field-contact-authority.ts`, Feldbrücken,
`salvage-container-motion.ts` und Wreck-Lifecycle prüfen.
Gemeinsame Referenzen statt gegenseitiger Zustandskonvertierungen,
wo tatsächlich möglich. Beobachtende UI-Snapshots bleiben erlaubt.

Abnahme: Position, Geschwindigkeitsvektor, Rotation, Masse, Objekt-ID,
Ressourcen, Schild und Hülle bleiben bei Kampfbeitritt/-ende erhalten.
Ein Teilzeitschritt pro Actor/Körper, ein Paarimpuls je Kontaktphase,
auch bei parallelen und unabhängigen Gefechten. Aktives und nicht
angezeigtes Feld gleich behandeln; zerstörte/geworfene Objekte dürfen
nicht wieder erscheinen. Kampfwracks behalten Bergungsfähigkeit und Zustand.
Checkpoint und Restore mit bestehender Persistenzarchitektur.

### F08 – Lokale Arbeit, Traktor, Andocken und Darstellung

- [x] F08 Gemeinsame lokale Arbeit und Darstellung

Mining und Bergung: Spieler/NPC teilen physische Anfahrt, Scanzeit und
Reichweiten, Arbeitsposition, Stationshaltung, Werkzeug-/Crew-Berechnung,
Arbeitszyklen, Ertrag, Ressourcenaufnahme, Kampfunterbrechung/-fortsetzung
und vollen Frachtraum. Unterschiedliche Werkzeuge, Erträge und Events bleiben
als fachliche Parameter. Traktor, Werfen, Abschleppen, Greifhaken und Andocken:
gemeinsame Kraft-/Constraint-Grundlage; Waffen- und Missionsregeln erhalten.
`distress-tow-physics.ts`, `combat-grapple-physics.ts`, Traktorpfade,
Mining-/Salvage-Services und NPC-Worker prüfen.

Darstellung: gemeinsame vorhandene Schiffs-, Schild-, Treffer-, RCS-,
Haupttriebwerks-, Wrack-, Asteroiden-, Drohnen-, Scan-, Kamera- und
Selektionsrenderer nutzen; keine neue Renderer-Engine. Feldspezifische
Overlays bleiben. Effekte werden aus tatsächlichem physischem Zustand
abgeleitet, nicht aus einer zweiten simulierten Bewegung.

Abnahme: gleiche Werkzeug-/Crew-Eingaben und Arbeitsbedingungen ergeben
gleiche Leistung; Ressourcenbilanz bleibt korrekt. Abbruch/Weiterarbeit,
Distress-/Abschlepp-/Enterabläufe und vollständige betroffene Missionen prüfen.
Keine verschwundenen Effekte, keine Skalierungs-/Zoomregression.

## Bereits gemeinsame Grundlagen: behalten, nicht neu bauen

Native 1vs1-Kampfschritte, Fleet-Koordination paralleler Duelle, native
Waffenverarbeitung, gemeinsame Asteroiden-/Wrackgeneratoren, Rock-to-Rock-Löser,
Schild-/Kontaktgeometrie, Feldverkehrsabfragen, Paarzuständigkeit,
Schiffsdefinitionen/Hardpoints, Crew-Bonusformeln, taktische Sensorwerte,
gemeinsame Mathematik und RNG, bestehende Renderer, Tests, Persistenzregeln.
Sie sind nicht automatisch ein Nachweis, dass alle Aufrufer vereinheitlicht sind.

## Verbindlicher Arbeits- und Prüfprozess

Vor jedem Paket: Ist-Aufrufer und direkte Zustands-Schreibstellen inventarisieren;
Quellreferenz und Zielregel festlegen; vorhandene Features und bewusste
Ausnahmen dokumentieren; Baseline-Replays/Tests sichern. Kein Implementieren
auf bloßen Annahmen. Nach jedem Paket die ursprünglichen Implementierungen
wirklich ersetzen/entfernen und sämtliche Aufrufer erneut prüfen.

### Verbindliche Endabnahme und Chat-Übergabe (ab PR #421)

Diese Regeln gelten für alle späteren Sitzungen und Folge-PRs derselben
Architektur. Sie ergänzen die Paketkriterien und ersetzen keine Tests.
Ein Chatwechsel ist kein Anlass, abgeschlossene Migrationen neu zu
beginnen oder unvollständige Migrationen als fertig zu behandeln.

1. **Vollständiges Inventar:** Vor weiterer Migration die tatsächlichen
   produktiven Navigations-, Steuerungs-, Integrations- und Kontaktpfade
   einschließlich aller Aufrufer und Zustands-Schreibstellen erfassen.
   Für jeden Eintrag Datei/Funktion, Modus, Schiffstyp, kanonischen
   Zielpfad, verbleibende Ausnahme, Status und Nachweis festhalten.
   Auch Drohnen, zivile NPCs, Hintergrundfelder, parallele Gefechte und
   Restore berücksichtigen. Keine unbelegte Vollständigkeitsbehauptung.
2. **Implementierung statt Helper-Extraktion:** Die alten konkurrierenden
   Steuerungs- und Physikpfade wirklich ablösen. Gemeinsame Mathematik
   unter zwei selbständigen Reglern genügt nicht. Erlaubte Unterschiede
   sind explizite Auftrags-, Taktik-, Ausrüstungs- und Gameplay-Policies;
   keine andere physische Antwort bei identischen Eingaben. Jede
   verbleibende Ausnahme begründen und mit einem Test absichern.
3. **Ausführbare Architekturgrenzen:** Die vorhandenen AST-/Architekturtests
   auf alle betroffenen Zustands-Schreibstellen, Routen-/Steuerungs- und
   Kontaktzuständigkeiten ausweiten. Reine Stringsuche, Allowlist ohne
   Begründung und bloße Unit-Tests zentraler Helper reichen nicht.
   Ein neuer unabhängiger Moduspfad muss einen Testfehler auslösen.
4. **Verhaltensabnahme:** Die Produktionspfade mit identischen Eingaben
   über die vollständige Vergleichsmatrix prüfen. Historische Replays,
   aktuelle Main-Regressionen, vollständige Arbeits-/Kampfabläufe,
   Save/Load, Ressourcenbilanz und Performance nachweisen. Absichtliche
   Verhaltensänderungen mit fachlicher Begründung ausweisen; keine
   geänderten Sollwerte allein zur Beseitigung roter Tests.
5. **Separater Gesamtaudit:** Nach der Implementierung einen eigenen
   Review-Durchgang über Inventar, Quellcode, verbliebene Alternativpfade
   und Testabdeckung durchführen. Jede Abweichung einem konkreten
   Arbeitspunkt zuordnen. Dieser Gesamtaudit erfolgt nach F01–F08; erst
   danach und mit grünen erforderlichen Prüfungen des finalen PR-Stands
   erfolgt die endgültige Abnahme. Er blockiert nicht den Wechsel zum
   nächsten Implementierungspaket.
6. **Dauerhafter Abschlussnachweis:** Status unterscheiden:
   offen, implementiert (unverifiziert), integriert, verifiziert,
   abgenommen. Die sechs Nachweisschlüssel unten bleiben verpflichtend;
   zusätzlich muss die vollständige Inventarliste für das Paket geschlossen
   sein. Historische CI-Nachweise sind keine Abnahme eines veränderten Pfads.
   Ein Paket nur bei konkretem neuem Codebefund, Regression oder geänderter
   Anforderung erneut öffnen; Anlass, betroffenen Pfad und fehlenden
   Nachweis festhalten. Keine erneute Grundsatzmigration ohne Befund.

Bei jeder Übergabe im Arbeitslog aktualisieren: Branch/Commit, Main-Basis,
letzte tatsächlich ausgeführte CI mit Ergebnis, noch offene Implementierung,
noch offene Abnahme, erlaubte Ausnahmen, Blocker und nächster konkreter
Arbeitsschritt. Alte Nachweise bleiben historisch; der aktuelle Status hat
Vorrang. Keine fachfremden Erweiterungen, keine Wiederholung bereits
nachweislich erledigter Arbeit, keine Fertigmeldung bei fehlendem Nachweis.
Der Nutzer muss die Architekturvorgaben nicht erneut formulieren.

### Drei unabhängige Nachweise

1. Architektur: gemeinsame Produktionsfunktion benennen, alle Modi und
   Aufrufer belegen, entfernte bzw. reduzierte Implementierungen benennen.
   Erlaubte Adapter dürfen nur Eingaben/Outputs übersetzen, keine Physik.
2. Verhalten: deterministische Vergleichstests mit gleichen Schiffs- und
   Crew-Werten, Position, Geschwindigkeit, Umgebung, Auftrag, dt und Seed
   in PvP, FleetCombat, Kampagnenkampf und zivilem Feld; Spieler und NPC,
   Mining und Wrackfeld. Physikwerte mit begründeter Toleranz vergleichen,
   keine reine Stringsuche oder alleiniger Unit-Test des Helpers.
3. Regression: #400-Replays (unveränderte Regeln) und aktuelle Main-Baseline
   (spätere Features) vergleichen. Absichtliche Änderungen separat bewerten.
   Reale Missions-/Arbeitsabläufe, Persistenz, Ressourcen und Performance
   prüfen. Quality Gate, Browser-Restart sowie passende integrierte
   Simulationen auf dem tatsächlichen Head. Bei CI-Fehlern Logs zuerst.

Vergleichsmatrix: Beschleunigen, Bremsen, Drehen, RCS, Rückwärtsfahrt,
Positionshaltung, Boost, Ausfall, kleine/große Körper, Schiffskontakte,
Flanken/Passagen/Flucht/Rammen/Entern, Arbeitsanflug, Kampfwechsel und Restore.
Alle betroffenen Fälle müssen jeweils aus den tatsächlichen Produktionspfaden
laufen. Gleicher Input und dt, keine taktisch unterschiedlichen Befehle
fälschlich als Physikabweichung werten. Zusätzlich eine Vollständigkeitsprüfung
der Schreibstellen (AST bzw. gezielte Codeprüfung) gegen eine begründete
Allowlist einführen; mit F02 als ausführbarer Architekturtest.
Die Liste darf keine alten Modusintegratoren dauerhaft freistellen.

F02-Schreibstellenreview: Schiffs-Translation darf nur der gemeinsame
`src/core/ship-flight-physics.ts`-Integrator ausführen. Gemeinsame
Velocitieschreibstellen in `local-space-ship-velocity.ts` sind
Koordinatentransformationen/Reset, keine Integration. Route-Rollback,
Waypoint-Endzustand, Arbeitsstopp/Tod und Feld-/Combat-Übergänge setzen
Zustände kontrolliert zurück oder übertragen sie. Kontaktdateien dürfen
Positionen trennen und Impulse anwenden; sie ersetzen keine Flugsteuerung.
`tests/architecture/shared-flight-integrator-boundary.test.cjs` durchsucht
TypeScript-ASTs nach weiterer Positionintegration mit Geschwindigkeit/Tempo und
Zeitschritt und prüft die zentralen Aufrufer. Seine konkreten Ausnahmen sind
nur Nicht-Schiff-Körper: geworfene Asteroiden in
`combat-tractor-asteroid-throw.ts` sowie Miningchunks in
`mining-chunk-service.ts`; sie bleiben für F03 separat klassifiziert und
stellen keine Schiffsbewegungs- oder Modusausnahme dar.

### Produktivcode-Bilanz

Baseline ist Main nach #408. Pro Paket und kumulativ erfassen:

```sh
git diff --numstat 6babc77e520d5c30f49f6876fc325dd110a7d02a...HEAD -- src/
git diff --stat 6babc77e520d5c30f49f6876fc325dd110a7d02a...HEAD -- src/
```

Tests, Dokumentation und Prüfskripte getrennt ausweisen. Ziel ist möglichst
wenig doppelte Implementierung und langfristiger Nettoabbau des Produktivcodes,
keine willkürliche Löschquote. Neue zentrale Implementierungen nur wenn nötig;
temporäre Adapter mit Entfernungskriterium. Nettozuwachs pro Paket erklären,
keine fertig gemeldete Migration mit alten Alternativpfaden. Am Ende tatsächliche
entfernte Funktionen/Dateien, neue Zeilen, gelöschte Zeilen, Netto ausweisen.

### Nachweise pro abgehaktem Paket

Für jedes fertige Paket muss je eine Zeile pro Schlüssel eingetragen werden
(z. B. F01). Der automatische Dokumentcheck verlangt diese sechs Nachweise,
verifiziert aber nicht ihre fachliche Wahrheit. Testpfad muss existieren.
Die sechs Schlüssel sind:

- code: Gemeinsame Produktionspfade und Funktionen, alle Modus-Aufrufer.
- removed: Entfernte Implementierungen, verbleibende Adapter und Begründung.
- test: Mindestens ein konkreter Pfad unter tests/ mit Endung .test.cjs.
- ci: Tatsächliche erfolgreiche CI mit Commit/Run und relevanten Tests.
- loc: Produktivcode additions/deletions/netto sowie Begründung.
- parity: Verhaltensvergleich, Feature-/Save-Erhalt, erlaubte Ausnahmen.

Format der Nachweiszeilen: `- F01 code: ...` usw. Keine Platzhalter,
keine erfundenen Nachweise, keine Haken bei bloß grünem Build.
Die Testpfadprüfung ist nur ein Mindestschutz; die tatsächlichen
Verhaltenstests und Architektur-Tests sind zwingend.

## Nachweisblock

- F01 code: `PhysicalShipState` ist der gemeinsame Positions-, Heading- und XY-Geschwindigkeitsvertrag; `ManeuveringShipState` ergänzt Dreh-/Schubzustand. Spieler, Combatants, Feld-NPCs und Drohne nutzen ihn; Übergänge und Restore übernehmen Vektoren vollständig.
- F01 removed: redundante autoritative Geschwindigkeit sowie lokale NPC-Pose-/Cruise- und Salvage-Kontaktduplikate entfernt; verbleibende `speed`-Werte sind abgeleitete Anzeige-/Datenadapter.
- F01 test: `tests/persistence/career-combat-runtime.test.cjs` und `tests/persistence/career-npc-checkpoint.test.cjs` prüfen Kampf-/NPC-Checkpoint-Restore; lokale Quick Suite bestand mit 405 Tests.
- F01 ci: PR-Head `cc81314df011c9e62b10b6a86d5e435d74210008`; GitHub Actions Quality Gate Run 1966 (`46114558950`) und Career Browser Restart Run 1181 (`46114558937`) beide erfolgreich.
- F01 loc: gegen Baseline `6babc77e520d5c30f49f6876fc325dd110a7d02a`: 851 additions, 390 deletions, netto +461 `src/`-Zeilen. Zuwachs kommt aus dem gemeinsamen Zustandsvertrag und staged Save-/NPC-Migration; die alten skalaren Speicherstellen werden entfernt.
- F01 parity: PvP-/Feldwechsel und Save/Load übertragen XY-Geschwindigkeit, Heading und Bewegungszustand; historische skalare Checkpoints werden migriert. Feature-Parity-Review vom 28.11.2026 bestätigt keine Änderung am Status der 241 historischen Feature-IDs; die lokale Vergleichssuite und beide PR-Head-Workflows sind grün.
- F02 code: `src/core/ship-flight-physics.ts` ist der einzige gemeinsame Schiffs-Flugintegrator für Beschleunigung, Bremsen/Gegenschub, Drehung, RCS, Boost-Rampe, Sollgeschwindigkeit, Drift und Grenzen. PvP (`combat-inertial-thrust.ts`, `strategic-combat-movement.ts`), ziviler Autopilot, Feldrouten, Stationshaltung, Mining-/Salvage-Arbeitsposition, Kampagnen-NPC-Kampf und Drohne delegieren an ihn; gemeinsame Schiffswerte stammen aus `ship-stats.ts`.
- F02 removed: zivile eigene Vorwärts-/Rückwärts-Integrationsschleifen, doppelte lokale `moveToward`-/`turnToward`-Helfer und der nicht mehr benötigte lokale Displacement-Adapter wurden entfernt. Routen-, Verkehrs-, Arbeits- und Taktikcode bleibt als Befehls-/Policy-Adapter; Zustandsübertragungen, Kontaktkorrektur und initiale Platzierung bleiben begründete Nicht-Integrations-Schreibstellen.
- F02 test: `tests/combat/shared-flight-integrator-parity.test.cjs`, `tests/combat/campaign-npc-flight-parity.test.cjs`, `tests/combat/shared-flight-commands.test.cjs` und `tests/architecture/shared-flight-integrator-boundary.test.cjs`; vollständige lokale Quick Suite 409/409, inklusive unverändertem historischen PvP-Replay-Hash.
- F02 ci: PR-Head `829f218899895822351ff6f4950944afa89c8de6`; GitHub Actions Sojourn Quality Gate Run 1968 (`46122731660`) und Career Browser Restart Smoke Run 1183 (`46122731636`) beide erfolgreich. Der vorherige Quality-Gate-Lauf 1967 scheiterte ausschließlich an fehlender Klassifikation der neuen zustandslosen Helper; Eigentümerregister und Review wurden ergänzt und der erfolgreiche Lauf bestätigt den Fix.
- F02 loc: gegen F02-Basis `cc81314df011c9e62b10b6a86d5e435d74210008`: 828 additions, 440 deletions, netto +388 `src/`-Zeilen. Darin 169 Zeilen gemeinsamer Kern; Nettozuwachs erklärt sich durch gemeinsame Steuerungslogik und die neu abgedeckten Modusadapter. Redundante Integrations-/Bewegungshelfer wurden gelöscht; kein zweiter Flugintegrator verbleibt.
- F02 parity: der historische PvP-Trace bleibt exakt; die tatsächlichen PvP-/Local-Space- und PvP-/Kampagnen-NPC-Produktionspfade matchen Beschleunigung, Heading, XY-Geschwindigkeit und Drehung. Ergänzende Prüfungen decken RCS-Anzeige und Rückwärtskorrektur, Boost, Traktorassistenz/-limit, präzises Stoppen, Drift und Feldgrenzen ab. Persistenzschema und bestehende Kampagnen-, Mining-, Bergungs-, Drohnen- und Kampf-Features bleiben erhalten; AST-Audit-Ausnahmen sind ausschließlich geworfene Asteroiden und Miningchunks.
- F03 code: `src/core/contact-impulse.ts` verteilt Trennung und Normalimpuls nach inverser Masse; `src/core/ship-contact-mass.ts` berechnet Schiffskontaktmasse aus metrischer Rumpfellipse und der bestehenden Referenzdichte 5.8. Lokale Asteroiden, Combat-Asteroiden, Schilde, Schiffs-Paare, Feld-NPCs, Drohnen, Trümmer und Distress-Rammen delegieren an denselben Impulskern. `routeBlocking`, physische Masse, Rotation und Kontur werden über den Kampfbeitritt getragen; Bildpixel bleiben unberücksichtigt.
- F03 removed: der feste Combat-Schiffskick `1.15`, feste Mindestkicks freier Trümmer, artabhängige Widerstandsdivision und redundante getrennte Normalimpulse für Schiff/Fels wurden entfernt. Redundante gewichtete Schiffstrennung wurde durch gemeinsamen inversen Masseanteil ersetzt; der ungenutzte Winkelabstand-Helfer entfiel. Materialdichte, Rotationsimpuls am Kontaktpunkt und vorhandene Gameplay-/Schadens-/Feedback-Policies bleiben erhalten.
- F03 test: `tests/combat/shared-asteroid-contact-parity.test.cjs` führt denselben generierten Asteroiden durch zivile `resolveLocalWreckContacts` und Combat `resolveCombatAsteroidContacts` und vergleicht Schiff-/Asteroidenposition und XY-Geschwindigkeit numerisch; zusätzlich prüft es Tangentialerhaltung und den Massenverhältniseffekt. `npm run check:quick` bestand lokal mit 410/410 Tests; `npm run build` bestand.
- F03 ci: PR-Head `e3346c047b44fe8daf9bdd605bf321ea2ea552fd`; GitHub Actions Sojourn Quality Gate Run 1971 (`46129168075`) und Career browser restart smoke Run 1186 (`46129168068`) beide erfolgreich. Der Quality Gate enthielt Format, Lint, Typecheck, Dependency- und Persistenzprüfung, alle Projekttests, integrierten Drei-Tage-Wirtschaftssmoke und Produktionsbuild; der Browser-Smoke prüfte Save, Neuladen und Fortsetzen.
- F03 loc: gegen F03-Basis `11cb5c94410218fdd73f81acbb672afc02de2aea`: 575 hinzugefügte, 394 entfernte und netto 181 `src/`-Zeilen. Das neue gemeinsame Kontakt-/Massenmodell ersetzt mehrere separate Kick-, Reibungs- und Trennungswege; die Nettozeilen bilden die nun modeübergreifenden Adapter und Erhaltungsprüfungen ab.
- F03 parity: PvP-1vs1, Fleet-/Combat-Asteroiden und zivile Feldkontakte verwenden dieselben metrischen Körperdaten und denselben Kontaktkern. Der historische PvP-1vs1-Replay-Hash bleibt exakt. Der Produktionspfadvergleich bestätigt identische Ergebnisse für denselben Feldkontakt; vorhandene Schild-, Drohnen-, Schiff-, Wrack-, Ramm-, Navigations- und Checkpoint-Regressionsprüfungen blieben grün. Keine neue Schadensauslösung beim Moduswechsel.
- F04 code: `planFlankWaypoint`, `fastFlankRoute`, `planPointRoute` und `routeSegmentClear` teilen die Route- und Hindernisgeometrie. Combat, Feldschiffe, Verkehr und Salvage verwenden gemeinsame Routenplanung; Taktik, Vorfahrt, Ausfahrt und Arbeitsabstand bleiben Aufrufer-Policies.
- F04 removed: die eigenständigen Combat-Flanken-/Blocker-Geometrien und `src/systems/salvage/distress-navigation.ts` wurden entfernt. Die begrenzte Patrol-Sichtgraph-Suche bleibt als dokumentierte Performance-Ausnahme; zivile Alarm-/Zeit-bis-Kreuzung-Policies bleiben erhalten.
- F04 test: `tests/navigation/unified-flight-route-parity.test.cjs`, `tests/combat/combat-combined-battle-replay.test.cjs`, `tests/combat/combat-dense-asteroid-interception.test.cjs`, `tests/navigation/field-traffic-stress.test.cjs` und `tests/salvage/distress-operational-fixes.test.cjs`; GitHub-Testsuite bestand mit 411/411.
- F04 ci: PR-Head `a3983b833e5492a5cadf2f68e518513b0a6c8b85`; Sojourn Quality Gate Run 1974 (`46146017092`) und Career browser restart smoke Run 1189 (`46146017121`) erfolgreich. Persistenzprüfung, alle Tests, Drei-Tage-Wirtschaftssmoke, Build und Save-/Browser-Neustart/Weiterlaufen bestanden.
- F04 loc: gegenüber F04-Basis `39bb82fc8a3b417b010f77a2b2a0b4d46b655894`: 438 `src/`-Zeilen hinzugefügt, 225 entfernt, netto +213. Gemeinsame Route-Geometrie und Salvage-Arbeitspositionen ersetzen getrennte Pfade; der begrenzte Patrol-Algorithmus bleibt aus Performancegründen.
- F04 parity: der historische #400 Replay-Trace bleibt auf allen drei Seeds exakt; dichte Asteroidenkämpfe behalten Angriffspassagen. Identische Combat-/Zivilgeometrie, bewegte Hindernisse, blockierte Ziele, Verkehr, Ausfahrt und Distress-Salvage sind durch Produktionspfad- und Regressionstests abgedeckt. Neue Geometrie führt keine Save-Autorität ein.
- F05 code: `combat-ram-targeting.ts` beendet einen festgefahrenen Impact-Anflug nach acht Sekunden ohne Nahkontakt oder bei radialem Nahkontakt-Stillstand unter 25 m/s, löst den Intercept-Lock, wechselt die Flankenseite und lässt den Kurs drei Sekunden neu ausrichten. Es werden keine zweite Rammphysik und keine Balanceparameter eingeführt.
- F05 removed: Der unbeschränkte direkte Intercept-Lock ist durch den begrenzten Anflug mit Flankenwechsel ersetzt. Keine bestehende Waffentaktik, Flugphysik oder Kontakt-/Schadensregel wurde entfernt; es bleibt kein paralleler Ramm- oder Steuerungspfad.
- F05 test: `tests/combat/combat-ai-ram-boost-activation.test.cjs` prüft Abbruch/Seitenwechsel; `tests/combat/combat-ram-approach-replay.test.cjs` misst bilaterale, bewegte und asteroidenblockierte Anflüge samt Wiederholung und Kontakten. Der 60-s-`combat-motion-baseline.cjs`-Lauf erfasst Passagen, Reichweite und Feuerphasen. Flucht, Minen, Traktor, Waffenwinkel, Treffer und Boarding bleiben durch bestehende Regressionen abgedeckt.
- F05 local: Seed 123 ergab bilateral 2/2 Anflüge je Seite und 1 Rammkontakt (0.25 Kontakte/Anflug), am bewegten Ziel 3 Kontakte bei 3 Anflügen, am Asteroiden 4 Kontakte bei 5 Anflügen. Der Hindernisfall hielt 24.29 m Freiraum, ohne Kontaktframes. Nahkontakt-Stillstand blieb je Schiff unter 20 s; alle drei Simulationen hatten 0 ungültige Frames.
- F05 ci: PR-Head `cc3c3f21628944cf98f9084d333784cddcb6319f`; Quality Gate Run 1976 (`46151374716`) und Career Browser Restart Smoke (`46151374737`) beide erfolgreich.
- F05 loc: gegenüber F04-Basis `ca9a45ff085e5725fa0b09de700a28cb4f7c7782`: 92 `src/`-Zeilen hinzugefügt, 19 entfernt, netto +73; der Ablauf bleibt in den kanonischen Ramm-Intent-/Zielmodulen.
- F05 parity: `combat-unified-flight-replay.test.cjs` besteht mit identischen historischen Hashes für die drei PvP-1vs1-Loadouts und vier Seeds. Lokales `npm run check:quick` bestand mit 412/412 Tests; `npm run build` und beide Workflows des aktuellen PR-Heads bestanden. Der bekannte Vite-Chunkgrößenhinweis bleibt.
- F06 code: `resolveShipCombatProfile` in `src/systems/ships/ship-combat-profile.ts` ist die gemeinsame Quelle für Rumpf-/Komponentenwerte, Crew-Kampfeffekte, gerichtete Panzerung, Bewegung, Sensoren, Energie und Traktorparameter. `game-controller-combat.ts`, `npc-combatant-setup.ts` und `duel-combatant-setup.ts` liefern nur noch Modusidentität, Zustand und explizite NPC-/Drohnenregeln.
- F06 removed: Die drei Setup-Pfade enthalten keine eigenen parallelen Berechnungen mehr für Schild-/Hüllenhöchstwerte, Panzerung, Crew-Kampfwerte, Bewegung, taktische Sensoren, Powerbudget oder Traktorwerte. Gemeinsamer Treffer-/Überlauf-/Subsystemschaden und Combat-Checkpoint bleiben in den vorhandenen zentralen Combat-Funktionen.
- F06 test: `tests/combat/combat-campaign-duel-parity.test.cjs` prüft alle drei Profil-Aufrufer; `tests/combat/combat-campaign-preset-parity.test.cjs` vergleicht Kampagnenpresets in PvP und FleetCombat; `tests/combat/combat-duel-power-ram-misses.test.cjs`, `tests/combat/unified-native-world-handoff.test.cjs` und `tests/persistence/career-combat-runtime.test.cjs` decken Power-/Subsystemausfall sowie Kampfzustand und Checkpoint-Fortsetzung ab.
- F06 ci: PR-Head `f32fc6694c55639fde10b60c120bc097b1b7c0f3`; Quality Gate Run 1980 (`46158033631`) und Career Browser Restart Smoke Run 1195 (`46158033635`) beide erfolgreich. Das Gate bestand Persistenzprüfung, 412/412 Tests, Drei-Tage-Wirtschaftssmoke und Build; der Neustarttest speicherte, lud den Browser neu und setzte fort.
- F06 loc: gegenüber F05-Commit `7f10aaa9aec04b455a11323939003f7f0718df12`: 127 `src/`-Zeilen hinzugefügt, 100 entfernt, netto +27. Der gemeinsame Resolver umfasst 54 Zeilen; die drei Aufrufer gaben insgesamt 100 Zeilen doppelter Berechnung ab.
- F06 parity: gleiche Installationen und Crew-Skillwerte durchlaufen dieselben Formeln in Player-, NPC- und Duell-Setups; NPC-Aggression bleibt deren explizite Skillquelle und Drohnen behalten radiale Panzerung. Engineering-Schildstärke wirkt nun auch im Standalone-Duell nach derselben Crew-Formel wie in der Kampagne. Schild-/Hüllenzustand bleibt im vorhandenen Combat-Checkpoint. Schildregeneration bleibt die bestehende lokale Zeitregel; sie wird nicht in den Kampf übertragen oder im Zahlenwert geändert.
- F07 code: `beginFieldCombatStep` in `field-contact-authority.ts` koordiniert Tick-/Kontaktansprüche für geteilte Feldkörper; `strategic-combat-runtime-snapshot.ts` trennt Beobachter-Snapshots vom Live-Owner. Mining- und Salvage-Services übergeben Ist-Schild und -Hülle an Kampf und zurück. Feld- und Bergungsbrücken spiegeln Pose und entfernte Kampfwracks in den Karriere-Feldowner.
- F07 removed: unabhängige Kampf-Snapshot-Referenzen auf Live-Körper und Blocker sowie getrennte Step-Claim-Resets wurden durch isolierte Snapshots und die gemeinsame Feld-Step-Grenze ersetzt. Es verbleibt kein zusätzlicher Save-Owner; der Career-Spielstand verwendet die bestehenden Feld- und Combat-Checkpointadapter.
- F07 test: `tests/combat/field-contact-authority.test.cjs`, `tests/operations/field-tick-scheduling.test.cjs`, `tests/operations/multifield-world-reload.test.cjs`, `tests/persistence/career-field-world-session.test.cjs`, `tests/salvage/salvage-combat-field-return.test.cjs` und `tests/combat/embedded-combat-world-continuity.test.cjs` prüfen Owner-Identität, Tick-Grenze, parallele Felder, Restore und Wrackentfernung.
- F07 ci: Quality Gate Run 1990 (`46178599268`) und Career Browser Restart Smoke Run 1205 (`46178599193`) auf PR-Head `f068d3bb2d5d42bcdbcfc2514200d5b250e1dfe0` beide erfolgreich. Das Gate bestand Format, Lint, TypeScript, Abhängigkeits-/Persistenzprüfungen, vollständige Testsuite, Drei-Tage-Wirtschaftssmoke und Produktionsbuild. Lokales `npm run check` bestand ebenfalls mit 412/412 Tests; Browser-Smoke prüfte Speichern, Neustart und Fortsetzen.
- F07 loc: gegenüber F07-Basis `cb8c37b6f4a1dc2879175171ce08e379ecf85e6f`: 176 `src/`-Zeilen hinzugefügt, 51 entfernt, netto +125. Der Zuwachs liegt im entkoppelten Combat-Snapshot, den aktuellen Schild-/Hüllenzuständen und expliziten Owner-Brücken; doppelte Step-Claims und abweichende Zustandsübergaben entfallen.
- F07 parity: aktive Mining- und Bergungskämpfe sowie Hintergrund- und Parallelduelle teilen Feldkörper und Step-Grenze. Ist-Zustände und Maximal-Kapazitäten bleiben getrennt, zerstörte/geworfene Kampfwracks bleiben entfernt, und der Career-Spielstand erhält bestehende Ressourcen und IDs ohne Schemaänderung.
- F08 code: `salvage-local-space-service.ts` pausiert die Salvage-Arbeitsphase während Combat, bewahrt den Arbeitsfortschritt und plant nach Combat-Ende den Anflug neu; `salvage-work-navigation.ts` bestimmt das gültige Wiederaufnahmeziel.
- F08 removed: der Combat-Pose-Abgleich verwirft aktive Bergungsaufträge nicht mehr durch `finishIdle()`; ein transienter Ownership-Flag verhindert, dass der lokale Salvage-Tick während Combat die Combat-Pose überschreibt.
- F08 test: `tests/salvage/salvage-local-space-loop.test.cjs` prüft pausierten Arbeitsfortschritt und erfolgreiche Fortsetzung bis zur Bergung; `tests/salvage/salvage-combat-field-return.test.cjs` prüft den Combat-Rückweg und Wrackkontinuität.
- F08 ci: Kein neuer GitHub-Workflow gestartet; lokales `npm run check:quick` bestand mit 417/417 Tests und `npm run build` war erfolgreich.
- F08 loc: Gegen `origin/main` umfasst der F08-Branch 1.553 hinzugefügte und 730 entfernte `src/`-Zeilen, netto +823; darin gemeinsame Salvage-/Mining-Geometrie, Bewegung, Combat-Kontinuität und Produktionsdarstellungsadapter.
- F08 parity: Salvage-Aufträge behalten Phase und Teilfortschritt bei einem Combat-Wechsel; die Rückkehr übernimmt die Combat-Pose und routet den Spieler zurück zum gültigen Arbeitsziel, ohne Save-Schema oder Persistenzautorität zu ändern.

## Arbeitslog und Übergabe an neue Chats

- 28.11.2026: F07 begonnen auf `refactor/unified-field-flight-f07`, Basis
  `cb8c37b6` (PR #410 auf Main). Der Audit fand, dass
  `runtimeSnapshot()` die Arena-Arrays und deren verschachtelte Positionen,
  Geschwindigkeiten und Physikobjekte direkt aus dem Combat-Owner zurückgab.
  Ein beobachtender UI-Snapshot konnte damit den autoritativen Feldzustand
  verändern. `strategic-combat-runtime-snapshot.ts` gibt Arena-Blocker und
  Körper nun als getrennte Snapshots zurück; der Verhaltensregressionstest in
  `tests/combat/duel-map-combat-parity.test.cjs` mutiert Position, beide
  Geschwindigkeitsvektoren, Schwerpunkt-Offset und Blockerposition und prüft,
  dass der Combat-Owner unverändert bleibt. Die Step-Grenze setzte bislang
  `world.advanced` im Flotten-Resolver separat von den Paar-/Actor-Claims
  zurück. `beginFieldCombatStep()` setzt nun den gemeinsamen Welt-Tick und
  diese Claims atomar pro Shared-World zurück. Der Verhaltenstest führt zwei
  unabhängige Flotten in wechselnder Scheduler-Reihenfolge aus und prüft den
  tatsächlichen Weg eines Feldkörpers über beide Aufrufe: genau ein
  0,01-s-Schritt je Feld-Step. Parallelduelle prüfen nun die gemeinsame
  Identität der Live-Körper getrennt von den entkoppelten Beobachter-Snapshots;
  der Feldkampf-Test fragt nach der Erschöpfung den aktuellen Owner ab statt
  einen zuvor gespeicherten UI-Snapshot. Restore-Regressionen halten ID,
  Masse, Schwerpunkt, Trägheitsmoment, Ressourcen und Pose eines Wracks fest.
  Geänderte Dateien:
  `src/systems/combat/strategic-combat-runtime-snapshot.ts`,
  `src/systems/combat/field-contact-authority.ts`,
  `src/systems/combat/star-map-engagement-fleet-resolution.ts`,
  `tests/combat/fleet-campaign-scenario.test.cjs`,
  `tests/combat/parallel-native-duels.test.cjs`,
  `tests/combat/parallel-native-wreck-escape.test.cjs`,
  `tests/combat/star-map-engagement.test.cjs`,
  `tests/combat/field-contact-authority.test.cjs`,
  `tests/combat/duel-map-combat-parity.test.cjs`,
  `tests/persistence/career-combat-runtime.test.cjs`,
  `tests/salvage/salvage-combat-field-return.test.cjs` und dieses Arbeitslog.
  Alle betroffenen gezielten Tests bestanden. `npm run format`,
  `npm run check:quick` (412/412) und `npm run build` bestanden; nur der
  bekannte Vite-Bundlegrößenhinweis bleibt. `git diff --check` ist sauber.
  Der erste Volltestlauf fand alte Snapshot-Identitätsannahmen; diese wurden
  mit getrennten Prüfungen auf Live-Owner-Identität und Snapshot-Isolation
  korrigiert. Branch-CI steht noch aus, da noch nicht gepusht. Kein Commit/PR.
  F07 bleibt offen: Kampfbeitritt/-ende, unabhängige Felder und vollständiger
  Restore-/Wrack-Lifecycle sind noch nicht abgenommen. Nächster Schritt:
  Feldkörper-Übergaben zwischen zivilem Owner und Combat weiter prüfen.

- 28.11.2026: F07-Fortsetzung prüft jetzt auch Schild-/Hüllenzustand beim
  Mining-Kampfeintritt. Bisher startete der Kampf mit vollen Schilden und der
  aktuellen Hülle als neuer Maximal-Kapazität; nach Kampfende wurde beides
  nicht in den Local-Space-Owner zurückgeschrieben. Setup und Combat-Actor
  führen aktuellen Wert und Maximal-Kapazität nun getrennt. Beim Eintritt wird
  der tatsächliche Mining-Zustand übernommen, beim normalen oder Boarding-
  Rückweg in denselben Owner synchronisiert und dort begrenzt. Geprüft durch
  `tests/local-space/engineering-shield-regeneration.test.cjs`,
  `tests/combat/duel-map-combat-parity.test.cjs` und
  `tests/combat/controller-combat-resolution.test.cjs`. Das Career-Schema
  bleibt unverändert; die Persistenz- und Feature-Paritätsreviews sind ergänzt.
  Auf lokalem Commit `88ddc730` bestanden Format, Lint, Typprüfung,
  Architektur-, Persistenz- und Paritätsprüfungen, die vollständige
  Quick-Suite (412/412) sowie der Produktionsbuild. Der erste Remote-Lauf auf
  dem vorherigen Zwischenstand scheiterte an der fehlenden
  Persistenz-Review-Notiz; der Browser-Restart-Smoke bestand. PR #411 bleibt
  offen, F07 ist weiterhin nicht abgenommen. Branch-Update und erneuter
  Quality-Gate-Lauf stehen noch aus.

- 28.11.2026: Derselbe Zustandsübergabefehler bestand im Bergungsfeld. Der
  Bergungs-Local-Space-Service hatte zwar Kollisionsschilde und Hülle, nutzte
  aber Standardwerte und übergab die Zustände nicht an den Kampf. Er verwendet
  nun dieselben Runtime-Systemwerte wie die Mining-Karte; beschädigte aktuelle
  Schild- und Hüllenwerte werden beim Kampfbeitritt und beim normalen oder
  Boarding-Rückweg synchronisiert. Die Maximalwerte bleiben getrennt und
  unverändert. Tests decken initiale Maximal-/Istwerte und Rückgabe nach dem
  Kampf ab. Career-Schema und historische Feature-IDs bleiben unverändert.

- 28.11.2026: F07 Restore-/Wrack-Lifecycle abgeschlossen. Kampfwrack-Entfernungen
  werden nun während eines aktiven Bergungsduells und nach dessen Ende direkt
  mit dem Karriere-Feldowner abgeglichen; derselbe Abgleich entfernt in Mining-
  Feldern Wracks, die nicht mehr in der Combat-Arena leben. Dadurch bleiben
  geworfene/zerstörte Körper nach Speichern und Restore entfernt. Unveränderte
  Wracklisten lösen keine unnötige Physik-Invalidierung aus. Regressionen in
  `tests/persistence/career-field-world-session.test.cjs` prüfen Bergungs- und
  Mining-Wrackentfernung über Restore. `npm run check` bestanden: Format, Lint,
  Typprüfung, Abhängigkeits-/Persistenz-Gates, Quick-Suite (412/412) und
  Produktionsbuild. Der vorhandene Vite-Hinweis zur Bundlegröße bleibt.

- 28.11.2026: F06 gemeinsames Schiffs-Kampfprofil umgesetzt und abgenommen. Player-, NPC- und
  Duell-Setup delegieren Rumpf-/Komponentenwerte, Crew-Kampfwerte, Bewegung,
  Sensoren, Energie, Traktor und Panzerung jetzt an
  `resolveShipCombatProfile` in `src/systems/ships/ship-combat-profile.ts`.
  Die separate NPC-Aggressionsabbildung und die Security-Drohnen-Schild-/Armor-
  Policies bleiben explizit erhalten. Engineering-Schildstärke wird nun auch
  im Standalone-Duell mit demselben Crew-Effekt berechnet wie in der Kampagne;
  das beseitigt die bisherige Setup-Abweichung bei identischer Crew. Der
  Combat-Damage-Kern und Career-Checkpoint führen Treffer, Überlauf,
  Subsystemausfälle sowie Schild-/Hüllenzustand bereits gemeinsam fort; lokale
  Schildregeneration bleibt eine eigene Zeit-/Betriebsregel und wird hier nicht
  balanceverändert. `tests/combat/combat-campaign-duel-parity.test.cjs` prüft
  alle drei gemeinsamen Setup-Aufrufer; Kampagnen-Preset-Tests vergleichen
  PvP und FleetCombat, `unified-native-world-handoff` und
  `career-combat-runtime` decken Fortsetzung/Checkpoint ab. Lokal bestanden:
  `npm run check:quick` (412/412), `npm run build`, gezielte PvP-/Fleet-Parität.
  Der erste PR-Quality-Gate-Lauf stoppte an der Owner-Klassifizierung; danach
  ist das neue Modul als `derived` eingetragen. Auf PR-Head
  `f32fc6694c55639fde10b60c120bc097b1b7c0f3` bestanden Quality Gate Run 1980
  (412/412, Drei-Tage-Wirtschaftssmoke und Build) sowie Browser-Restart Run
  1195 (Save, Neustart, Fortsetzen). F06 ist abgenommen. Build meldet nur den
  bekannten Vite-Chunkgrößenhinweis.

- 28.11.2026: F05-Audit und Replay-Implementierung. Audit von `combat-flight-intent.ts`,
  `combat-ram-targeting.ts`, `combat-route-steering.ts` und
  `strategic-combat-movement.ts`: bestehende Waffen-/Flucht-/Minen-/Traktor-/
  Boardingpfade und historische PvP-Replays bleiben erhalten. Der direkte
  Ramm-Intercept hatte keinen Abbruch bei blockiertem oder verfehltem Anflug;
  Nahbereichs-Stillstand konnte außerdem den Impact-Lock halten. Achtsekündiger
  Abort mit Flankenwechsel und kurzer Neu-Ausrichtung ergänzt und integrierte
  bilaterale, bewegte sowie physische Asteroiden-Replays samt Metriken ergänzt.
  Die historischen 1vs1-Hashes blieben exakt. Lokal `npm run check:quick`
  (412/412), Format, Lint, Typecheck, Dependency-/Persistenzprüfung und Build
  bestanden. PR-Head `cc3c3f21628944cf98f9084d333784cddcb6319f` bestand Quality
  Gate Run 1976 und Career Browser Restart Smoke; F05 ist abgenommen. Build
  meldet nur den vorhandenen Chunkgrößenhinweis.

- 28.11.2026: F04-Audit und Implementierung auf Basis der F03-Abnahme
  `39bb82fc8a3b417b010f77a2b2a0b4d46b655894`. PvP-Flankenversuch und zivile
  A*-Rückfallebene sind im gemeinsamen Punktplaner; Combat, Feldrouting und
  Salvage delegieren. Der einzelne Distress-Detour wurde entfernt. Gezielte
  Typ- und Produktionspfadtests bestehen; 410/411 Quick-Tests bestehen.
  Offen ist der historische #400-Kampftrace nach einer 1-cm-Abweichung bei
  einem Asteroidenmanöver. Der unveränderte F03-Combat-Routenpfad besteht den
  Kontrolllauf, deshalb bleibt diese F04-Verhaltensabweichung bis zur
  Ursachenentscheidung offen. Build besteht; GitHub Actions wurde für den
  uncommitteten Stand nicht ausgeführt. Kein Merge nach Main.
- 28.11.2026: Fortsetzung von F04. Der historische #400 Replay-Drift sowie
  der fehlende Angriffsdurchflug im dichten Asteroidenfeld wurden auf den
  abweichenden Combat-A*-Anflug zurückgeführt. Nach Rückkehr auf den gemeinsam
  genutzten PvP-Flanken-/10-Hop-Algorithmus bei gemeinsamer Segmentgeometrie
  bestehen beide Regressionen wieder. `npm run check:quick`: 411/411; darin
  Format, Lint, Typecheck, Dependency- und Persistenzprüfung. `npm run build`
  erfolgreich, mit bestehender 1,22-MB-Bundle-Warnung. Geänderte Pfade:
  Combat-/Local-Space-/Feldnavigation, Salvage-Routing und -Service,
  `tests/navigation/unified-flight-route-parity.test.cjs` sowie
  `tests/salvage/distress-operational-fixes.test.cjs`; entfernt:
  `src/systems/salvage/distress-navigation.ts`. Produktionsdiff der bereits
  getrackten `src/`-Dateien: 327 hinzugefügt, 225 entfernt; zusätzlich
  `local-space-route-flanks.ts` mit 111 Zeilen. Der lokale Commit
  `refactor: unify field flight routing` ist erstellt; der Remote-Branch
  steht noch auf `39bb82fc8a3b417b010f77a2b2a0b4d46b655894`, daher gibt es
  noch keinen GitHub-Actions-Lauf für F04. F04-Checklisteneintrag bleibt
  offen bis Branch-CI und Abschlussprüfung; kein Merge nach Main.
- 28.11.2026: PR #410 Quality Gate Run 1973 scheiterte nach erfolgreichen
  Format-, Lint-, TypeScript- und Dependency-Gates an der fehlenden
  Persistenzklassifizierung von `src/systems/local-space/local-space-route-flanks.ts`.
  Der Test-, Wirtschaftssmoke- und Build-Schritt wurde dadurch übersprungen.
  Browser-Restart Run 1188 bestand. Das Routingmodul ist als `derived`
  klassifiziert, `docs/CAREER_PERSISTENCE.md` dokumentiert die Save-Auswirkung;
  `npm run persistence:check` besteht lokal. Der Korrekturstand ist lokal
  committed, CI für ihn steht noch aus. F04 bleibt bis zum grünen Quality Gate
  offen; kein Merge nach Main.
- 28.11.2026: F04-Korrektur auf PR-Head `a3983b833e5492a5cadf2f68e518513b0a6c8b85`
  durch GitHub Actions abgenommen. Sojourn Quality Gate Run 1974 bestand
  Format, Lint, TypeScript, Dependency- und Persistenzprüfung, 411/411 Tests,
  den integrierten Drei-Tage-Wirtschaftssmoke und den Produktionsbuild;
  Career browser restart smoke Run 1189 bestand Save, Browser-Neustart und
  Fortsetzen. F04 ist abgenommen und die Checkliste markiert. Es gibt weiterhin
  keinen Merge nach Main.
- 28.11.2026: F03 auf `refactor/unified-field-flight-physics` umgesetzt und
  nach lokaler Abnahme sowie erfolgreichen GitHub Actions auf PR-Head
  `e3346c047b44fe8daf9bdd605bf321ea2ea552fd` abgenommen. Feld-/Combat-
  Asteroiden, Schildkontakt, freie Trümmer, Schiffspaare, gemischte
  PvP/Feldbystander, Drohnenkontakte und Distress-Rammen den gemeinsamen
  Impuls-/Trennungskern `src/core/contact-impulse.ts`. Die effektive
  Schiffsmasse wird in `src/core/ship-contact-mass.ts` einheitlich aus
  metrischer Rumpfellipse und vorhandener Referenzdichte 5.8 berechnet; keine
  Bildpixel. Feldkörper tragen `routeBlocking` durch die native Combat-Brücke;
  Legacy-Combat-Snapshots haben einen begrenzten Fallback. Redundante feste
  Schiffskicks, asteroidische Widerstandsdivision und manche getrennte
  Schiff-/Trümmerimpulse wurden entfernt; Material-/Schadens-/Feedback-Policies,
  Rotationsimpuls, Cooldowns und Feld-Checkpoint-Owner bleiben bestehen. Der
  echte Pfadvergleich `tests/combat/shared-asteroid-contact-parity.test.cjs`
  führt denselben generierten Körper durch zivile `resolveLocalWreckContacts`
  und Combat `resolveCombatAsteroidContacts` und vergleicht Schiff und Fels
  numerisch, einschließlich Tangentialerhaltung. Nach Korrektur eines alten
  skalaren Navigationstest-Fixtures besteht die vollständige Quick Suite mit
  410/410; Format, Lint, Typecheck, Dependency- und Persistenzcheck sowie Build
  waren ebenfalls grün. Source-Bilanz gegen F03-Basis: 575 hinzugefügt, 394
  entfernt, netto +181 Zeilen. GitHub Actions Sojourn Quality Gate Run 1971
  (`46129168075`) und Career browser restart smoke Run 1186 (`46129168068`)
  sind beide erfolgreich. Lokaler Build zeigt nur die bekannte große
  JavaScript-Bundle-Warnung. Kein Merge nach Main.
- 28.11.2026: F02 in Arbeit auf `refactor/unified-field-flight-physics`, Basis
  `cc81314df011c9e62b10b6a86d5e435d74210008`; kein Merge nach Main. Der
  gemeinsame `src/core/ship-flight-physics.ts`-Integrator besitzt jetzt
  Beschleunigungsantwort, Brems-/Gegenschub, Boost-Rampe, RCS-Multiplikator,
  Sollgeschwindigkeitslimit, Drehung, Drift und Feldgrenzen. PvP-1vs1 nutzt ihn
  mit unveränderter Operationsreihenfolge; ziviler Local-Space-Autopilot,
  Bergungs-/Mining-Anflug, Stationshaltung, lokale Miner/Berger/Piraten,
  kampagnenweite NPC-Kampfverfolgung (`npc-sector-combat-movement.ts`),
  Patrouillendrohne und NPC-Arbeitsanflug verwenden dieselben Kernfunktionen.
  Routen-/Taktikentscheidungen bleiben Auftragsadapter und besitzen keine
  eigene Integrationsschleife. `shipFlightBounds` vereinheitlicht Grenzen.
  `field-ship-routing.ts` wurde in Flugkommando, Verkehrsprüfung und
  Wegpunktabschluss zerlegt; zusätzliche Flight-/Availability-Adapter wurden
  aus zu großen Services extrahiert. Der historische 1vs1-Trace blieb exakt
  gleich; die neue Produktionspfad-Gegenprobe vergleicht Position, XY-Tempo,
  Heading und Drehgeschwindigkeit für Beschleunigen, Drehung, Bremsen und
  Grenzen. Ein gezielter Kommandotest prüft Boost-Rampe, Traktorlimit, RCS,
  Stop und Drift. `npm run format:check`, `npm run lint`, `npm run typecheck`,
  `npm run deps:check`, `npm run persistence:check` sowie Quick Suite (407/407)
  und Build bestanden, bevor der zusätzliche Sektor-NPC-/Mining-Arbeitspositions-
  pfad migriert wurde; diese Änderungen werden erneut verifiziert.
  `campaign-npc-flight-parity.test.cjs` vergleicht Kampagnenverfolgung/Flucht
  direkt mit dem PvP-Steuerungspfad. `shared-flight-integrator-boundary.test.cjs`
  fügt einen TypeScript-AST-Audit mit drei begründeten Nicht-Schiff-Ausnahmen
  hinzu. Nach Entfernung der sofortigen Mining-/Salvage-Zielausrichtung nutzen
  auch zivile Arbeitsdrehungen dieselbe Drehbegrenzung. Der abschließende lokale
  Gate-Lauf bestand: Format, Lint, Typecheck, Dependency-Architektur,
  Persistenzprüfung, Quick Suite (409/409) und Build. Die alte PvP-Replay-Prüfung
  bleibt exakt; Produktionspfadvergleiche prüfen Beschleunigen, Drehen, Bremsen,
  Grenzen, Kampagnen-Verfolgung/Flucht sowie RCS-Anzeige/Rückwärtskorrektur;
  Befehlsprüfungen decken Boost-Rampe, Traktorassistenz/-limit, Stop und Drift ab.
  `git diff --check` ist sauber. Die Produktivcode-Bilanz gegen den Branchstand
  vor F02 beträgt 828 hinzugefügte, 440 entfernte und netto 388 `src/`-Zeilen;
  die 169-zeilige gemeinsame Physik steht zusätzlichen Extraktionen und der
  Entfernung redundanter Flughelfer gegenüber. F02 wurde nach erfolgreichem
  GitHub-Actions-Nachweis auf PR-Head `829f218899895822351ff6f4950944afa89c8de6`
  abgenommen; die sechs Nachweiszeilen stehen im Nachweisblock. Quality Gate
  Run 1968 (`46122731660`) und Career Browser Restart Smoke Run 1183
  (`46122731636`) sind beide erfolgreich. Der vorherige Quality Gate Run 1967
  identifizierte exakt die fehlende Persistenzklassifikation für zwei neue
  zustandslose NPC-Piraten-Helper. Eigentümerregister und Review wurden ergänzt;
  `npm run persistence:check` und der vollständige neue PR-Head-Workflow sind
  anschließend grün. Kein Merge nach Main.
- GitHub-Actions-Nachweis auf `cdc8e940db16fe2b36e913136fb26f5eb580178b`:
  Quality Gate Run 1967 scheiterte im Schritt `persistence:check`, weil die
  neuen zustandslosen Module `npc-local-pirate-availability.ts` und
  `npc-local-pirate-flight.ts` im Eigentümerregister und Review fehlten. Format,
  Lint, Typecheck und Dependency-Architektur waren erfolgreich; Tests und Build
  wurden übersprungen. Ursache aus dem Joblog, nicht spekulativ. Die Klassifikation
  als abgeleitet ist ergänzt. Der nachfolgende PR-Head bestätigte den Fix:
  Quality Gate Run 1968 und Browser-Smoke Run 1183 waren auf `829f218` grün.
- 28.11.2026: F01 abgenommen nach tatsächlichen erfolgreichen GitHub-Actions-Läufen
  auf PR-Head `cc81314df011c9e62b10b6a86d5e435d74210008`: Quality Gate Run 1966
  (`46114558950`) und Career Browser Restart Run 1181 (`46114558937`). Beide
  Workflows sind grün. Der gemeinsame `PhysicalShipState` enthält
  Position, Heading, XY-Geschwindigkeit und Dreh-/Schubzustand. `speed` ist
  überall abgeleitet; lokale Spieleranzeige nutzt die signierte
  Vorwärtsprojektion, Kampfsnapshot und NPC-Reisewert die Vektormagnitude.
  Feldkampf startet und endet mit vollständig kopierten Bewegungswerten.
  Checkpoint-Restore normalisiert ältere skalare Saves in Vektoren und ergänzt
  fehlende Manövrierwerte mit null: Combat-, Sektor-NPC-, lokale Piraten-,
  Miner- und Drohnenstände. Ein Verhaltensvergleich entdeckte und behob die
  seitliche Drift-Dämpfung beim Combat-Rücklauf nach dem Stationshalt-Reset.
  Tests verifizieren den Combat→Local-Space-Rundlauf, Checkpoint-Parität,
  parallele Duelle und Alt-Save-Migration. `npm run check:quick` lief mit 405
  Tests und null Fehlern; `npm run build` lief erfolgreich. Vite meldete die
  bestehende Warnung zum 1,2-MB-JavaScript-Bundle. Der F01-Code und zwei
  Status-/Nachweiskommits liegen auf `refactor/unified-field-flight-physics`;
  Main blieb unverändert. Draft-PR #410 startete GitHub Actions.
  Produktionsquellstand dieses Commits gegenüber seinem Branch-Parent: 851
  hinzugefügt, 390 entfernt, netto +461 Zeilen. Dieser Zuwachs ist die
  gemeinsame Zustands-/Save-Migration und extrahierte Helfer; kein
  Paketabschluss. Für F03 blieb zunächst die Massenregel offen: `ShipDefinition`
  hat keine Hull-Masse und Collision-`pushWeight` ist kein bestätigtes Maß;
  keine Masse oder Rotationsinertie erfunden. Die Entscheidung vom 28.11.2026
  ist im F03-Audit oben dokumentiert: metrische Rumpfellipse mit vorhandener
  Ressourcen-Referenzdichte, ohne Bildauswertung oder neue Schiffsspin-Mechanik.
- 27.11.2026: F01 in Bearbeitung, noch nicht abgenommen. `PhysicalShipState`
  vereinheitlicht Position, Heading und XY-Geschwindigkeitsvektor;
  `ManeuveringShipState` ergänzt gemeinsame Dreh- und Schubfelder für
  bewegungsfähige Schiffe. Spieler-
  Local-Space, native Combatants, NPC-Sektor-Kampfzustände, lokale Miner,
  Bergungsschiffe, Piraten und Sicherheitsdrohne führen ihre Translation nun
  als Vektor; `speed` wird daraus abgeleitet. Feldkampf- und zivile
  Checkpoint-Übergänge übertragen den Vektor. Ältere NPC- und Drohnen-Checkpoints
  ohne Vektor werden aus Heading und bisheriger Geschwindigkeit migriert.
  `moveFieldShip` schreibt den Vektor statt eines separaten Skalars.
  Gemeinsame NPC-Pose-/Cruise-Speed-Helfer und Salvage-Kontaktauflösung aus den
  Services extrahiert; alle betroffenen Services bleiben unter der
  500-Zeilen-Grenze. Combat-Checkpoint-Restore akzeptiert historische
  Skalarzustände und überführt sie beim Laden in Vektoren. Produktionscode-Diff
  seit Branch-HEAD bis hier: 493 hinzugefügt, 372 entfernt, netto +121 Zeilen.
  Vergleichs-/Regressionstests: `tests/combat/shared-physical-velocity.test.cjs`,
  `tests/persistence/career-local-pirate-checkpoint.test.cjs`,
  `tests/persistence/career-local-miner-checkpoint.test.cjs`,
  `tests/operations/local-pirate-shared-routing.test.cjs`,
  `tests/local-space/local-combat-pirate-visibility.test.cjs`,
  `tests/local-space/local-pirate-background-continuity.test.cjs`,
  `tests/operations/background-drone-security.test.cjs`,
  `tests/operations/security-drone-solid-contacts.test.cjs`,
  `tests/operations/security-drone-debris-shield-mk3.test.cjs`,
  `tests/persistence/career-security-drone.test.cjs` und
  `tests/combat/security-drone-combat-pose-visual.test.cjs` liefen erfolgreich.
  Typecheck, Lint, Dependency-/Persistence-Check sowie gezielte Combat-, NPC-,
  Salvage-, Piraten- und Drohnen-Checkpoint-Tests liefen erfolgreich. Im
  Folgeeintrag vom 28.11.2026 stehen der aktuelle Gesamtlauf und Build.
  Inventarprüfung:
  `ShipDefinition` enthält nominale Länge, aber keine Hull-Masse; die bisherige
  Collision-`pushWeight`-Policy ist kein nachgewiesenes Massenmaß. Keine neue
  Masse oder Rotationsinertie erfunden. Offene Abnahmebedingung: tatsächliche
  Branch-CI. Keine zentrale Hull-Masse vorhanden; eine Massenregel wird nicht
  ohne Mechanikentscheidung ergänzt.
- 27.11.2026: PR #408 gemergt; Main 6babc77 geprüft. PR #409 ist ein
  separater Audit-PR, nicht Produktionsbasis. Sicherungsbranch vorhanden.
- Historische Referenz #400 identifiziert; erste statische Vergleiche erfolgt.
- Nächster Schritt: GitHub-Actions-Quality-Gate und Career-Browser-Restarttest
  auf dem aktuellen PR-Head prüfen; F01 bleibt bis zu deren erfolgreichem
  Abschluss offen.
- 28.11.2026: Der freigegebene Push der zwei F01-Commits wurde auf genau diesen
  Branch übertragen; Remote-Vergleich: zwei Commits vor dem vorherigen HEAD,
  keine Abweichung hinter dem Branch-Parent. Die lokalen Commit-IDs wurden bei
  der GitHub-Übertragung neu erzeugt, die Code- und Dokumenttrees entsprechen
  den Änderungen. Erster Pflicht-Preflight fand die fehlenden
  Persistenzklassifizierungen von `npc-local-physical-pose.ts` und
  `npc-local-salvage-contacts.ts`; beide zustandslosen Module sind als
  `derived` klassifiziert, die Persistenzfolgen in `CAREER_PERSISTENCE.md`
  dokumentiert. Danach bestanden `npm run persistence:check`, `npm run
format:check`, `npm run check:quick` (405/405) und `npm run build`; der Build
  meldet weiterhin die bestehende Chunk-Warnung. GitHub-Actions-Run 1179
  (Career-Browser-Restart) war erfolgreich. Run 1964 (Quality Gate) lief auf
  Head `9034b571` und erreichte 404 bestandene Tests; allein
  `tests/quality/feature-parity.test.cjs` schlug fehl, weil der erforderliche
  Review-Log-Eintrag in `docs/SOJOURN_FEATURE_PARITY.md` fehlte. Dieser
  fachliche Nachweis ist ergänzt; kein Test wurde abgeschwächt. Run 1965
  stoppte anschließend bei Prettier: die lange Paritätsdatei war bei ihrer
  GitHub-Tree-Übertragung durch eine gekürzte Kommandoausgabe beschädigt.
  Lokal ist die vollständige formatierte Datei aus dem committed Branch-Stand
  wiederhergestellt; `tests/quality/feature-parity.test.cjs` besteht. Die
  vollständige Datei wird erneut übertragen. AGENTS.md ist an den aktiven
  Anbieter GitHub Actions angepasst. F01 bleibt offen, bis der aktualisierte
  PR-Head beide Workflows erfolgreich beendet. F02 beginnt erst danach.
- Bei jedem Arbeitsstand ergänzen: Datum, Commit/PR, Paket, konkret geänderte
  Dateien/Funktionen, entfernte Pfade, offene Aufrufer, neue/entfernte src-Zeilen,
  tatsächlich gelaufene Tests, CI-Ergebnis, Risiken und nächster Schritt.
  Nicht gelaufene Prüfungen ausdrücklich als nicht geprüft markieren.
- Neuer Chat: zuerst AGENTS.md und dieses Dokument lesen, Branch/HEAD/CI
  verifizieren, Nachweisblock und letzten Logeintrag prüfen, am nächsten
  offenen Schritt weiterarbeiten. Nicht eigenmächtig Main oder Backup ändern.

Weiterhin gelten `docs/ARCHITECTURE.md`, `docs/COMBAT_AI_TARGET_ARCHITECTURE.md`,
`docs/CAREER_PERSISTENCE.md`, `docs/SOJOURN_FEATURE_PARITY.md` und AGENTS.md.
Bei Konflikten zwischen alter Feature-Parität und diesem Auftrag die
konkrete Differenz dokumentieren, nicht verdeckt alte Unterschiede bewahren.

#### F08-Implementierungsstand (Teilschritt, 2026-11-28)

Spieler- und NPC-Mining sowie Spieler- und NPC-Bergung delegieren ihre lokalen
Arbeitsabstände und Zielpunkte an `workSurfaceDistance`,
`workPointFromDirection` und `withinWorkRange` in
`local-space-work-geometry.ts`. Der Navigationsplaner verwendet dieselben
Arbeitsdistanz- und Anflugpunktfunktionen. Die bestehenden Radius-, Standoff- und
Diagnose-Toleranzwerte bleiben erhalten. Das beseitigt doppelte
Geometrieformeln. Für die Darstellung verwenden normales lokales Spiel und
Combat nun denselben `drawFieldShipSprite`-Pfad für Schiffskörper, Licht,
Hardpoint-Offset und den Sprite-Lade-Fallback. NPC- und Spielerschiffe im
normalen Feld sowie native Combat-Schiffe delegieren an diesen Renderer;
Kampfzustands-Alpha, Thruster, Schilde, Schadensfeedback und Szenen-Overlays
bleiben getrennte Darstellungsparameter. `tests/ui/field-combat-ship-sprite-parity.test.cjs`
vergleicht die Zeichenaufrufe für geladenen Sprite und Lade-Fallback. Damit ist eine weitere konkrete
Körperdarstellungs-Doppelung entfernt, aber die Darstellung insgesamt noch
nicht abgenommen. Der F08-Haken bleibt offen, bis Leistung, Zug-/Schlepp-
Constraints, Scan-/Arbeits-Effekte, Zoom und alle betroffenen Szenen
einschließlich Combat und normalem lokalem Spiel verglichen sind.

F08-Fortsetzung, 28.11.2026, Branch `refactor/unified-field-flight-f08`, PR #413:
Der erste Quality-Gate-Lauf auf PR-Head `695d1919` schlug beim bestehenden
Architekturtest fehl, weil `local-space-navigation.ts` durch die neuen Helfer
über 500 Zeilen wuchs; die übrigen 411 Tests bestanden. Die Geometrie liegt nun
in `local-space-work-geometry.ts`, im Navigationsmodul verbleiben 473 Zeilen.
Zusätzlich verwenden lokale Spieler-/NPC-Schiffe und native Combat-Schiffe
`drawFieldShipSprite` für Sprite, Pivot-Offset, Beleuchtung und Lade-Fallback.
`tests/ui/field-combat-ship-sprite-parity.test.cjs` vergleicht beide echten
Zeichenaufrufe; vorhandene Rendering-Verträge wurden auf den neuen gemeinsamen
Eigentümer umgestellt. Arbeits- und Kampf-Overlays bleiben getrennte Policies.
Quellenänderung dieses Teilschritts: 64 Zeilen hinzugefügt, 91 entfernt,
netto -27 `src/`-Zeilen. Lokal bestanden `npm run check:quick` mit 413/413
Tests und `npm run build`; `git diff --check` ist sauber. Der Build meldet die
bereits bestehende Vite-Warnung zum 1,22-MB-Bundle. Die CI-Prüfung des
aktualisierten PR-Heads steht noch aus. Nächster Schritt: CI auf dem neuen Head,
danach Arbeitszyklen/Leistung und Zug-/Schlepp-Constraints untersuchen.

Fortsetzung derselben F08-Arbeitslinie: Mining-Scans behalten die gemeinsame
5-s-Dauer für Spieler und NPC. Wrackinspektionen verwenden nun auch auf dem
NPC-Salvage-Pfad dieselbe `INSPECTION_SECONDS`-Regel (2,8 s) wie der Spieler;
die separate 3-s-Distress-Diagnose bleibt eine eigene Missionsregel. Die
Produktionspfade werden in `tests/salvage/real-salvager-action.test.cjs` und
`tests/salvage/npc-salvage-traffic.test.cjs` zeitlich verglichen. Beide Tests
bestanden gezielt lokal. NPC- und Spieler-Salvage nutzen außerdem dieselbe
Crew-Arbeitszeit- und Ertragsformel: reale installierte Komponenten bestimmen
die Ausrüstungsausbeute, die Salvage-Crew bestimmt Ausbeute und Zyklusdauer.
Der erste tatsächliche NPC-Bergungszyklus wird numerisch mit dem gemeinsamen
Zyklus verglichen. Ein noch laufender NPC-Scan-Checkpoint speichert weiterhin
normierten Fortschritt; nach Restore läuft nur dessen Restzeit mit der
gemeinsamen 2,8-s-Regel. Das Save-Schema bleibt unverändert. Vollständiges
Für den Salvage-Abgleich bestanden `npm run check:quick` mit 413/413 Tests und
`npm run build`; die CI dieses PR-Heads war ebenfalls erfolgreich. In der
Fortsetzung teilen Spieler-Mining und NPC-Mining die Zyklus- und
Ertragsrundungsfunktionen. Die NPC-Zyklusdauer berücksichtigt das echte
Mining-Loadout samt physischer Laserzahl und den Crewfortschritt; die Menge
berücksichtigt dieselbe Mining-Ausbeutungsformel wie der Spieler. Die
NPC-Mining-Regression prüft den ersten realen Arbeitszyklus und die angefragte
Fördermenge, die Ship-Integration prüft den gemeinsamen Helfer im Spielerpfad.
Mining- und Salvage-Akkumulatoren behalten ihren vorhandenen Checkpoint-Besitz;
Save-Schema oder Runtime-Checkpoint wurden nicht erweitert. `npm run check:quick`
bestanden mit 413/413 Tests; `npm run build`, `npm run format:check` und
`git diff --check` bestanden ebenfalls. Der Build weist weiterhin auf das
bereits bestehende 1,22-MB-JS-Bundle hin. CI für den Mining-Commit steht nach
Veröffentlichung noch aus.

Fortsetzung: Distress-Schleppung und Combat-Greifhaken verwenden nun
`core/tether-geometry.ts` für denselben Kabelvektor und dieselbe
Mindestdistanz. Die tatsächlichen Schleppkräfte auf Wracks, symmetrischen
Grapple-Impulse auf zwei Schiffe, Seilverkürzung und Dockinggrenzen bleiben
unterschiedliche Mechanikparameter. Bestehende Tests prüfen weiter Trägheit,
Tension, Impulserhaltung und Andockverhalten; neue direkte Geometrieassertions
liegen in denselben Testpfaden. Das Save-Owner-Register führt die Mining-
Berechnungshelfer als abgeleitet und zustandslos; die reine Core-Tethergeometrie
besitzt ebenfalls keinen Checkpoint. Der vorherige Mining-PR-Head `97f52dc4`
scheiterte ausschließlich an den fehlenden Mining-Einträgen im Owner-Register.
Diese sind nun ergänzt. Für den vorherigen Mining-/Tether-Stand bestanden
Persistenzprüfung, `npm run check:quick` (413/413), Build, Formatprüfung und
`git diff --check`. Scan-Renderer und gemeinsamer Einstiegsausschnitt bestehen
nun auch den vollständigen lokalen Quality Gate mit 414/414 Tests und den
Produktionsbuild. Formatprüfung, Typecheck und `git diff --check` bestehen
ebenfalls. Der Build weist weiterhin auf das bekannte große JS-Bundle hin. CI
für diesen neuesten Kamerastand steht nach Veröffentlichung noch aus.

Fortsetzung: Spieler-Mining, NPC-Mining, Spieler-Bergung und NPC-Bergung
verwenden denselben `drawTargetDetailScanAtWorld`-Pfad. Position und Radius
werden über die aktuelle Szenenkamera projiziert und skaliert. Damit hat
NPC-Mining denselben Detail-Sweep und Zoombezug wie die anderen Zielscans; die
eigene 5-s-Scanzeit und separate Distress-Diagnose bleiben unverändert.

Mining und Bergung benutzen außerdem dieselbe `PvPMapCamera` und denselben
Zoomfaktor. Der Ersteinstieg zentriert jetzt beide Szenen mit
`centerLocalFieldCamera` auf das Spielerschiff, nachdem die Feldgröße eingepasst
wurde. Ein neuer Regressionstest prüft mehrere unterschiedliche Weltpositionen
und beide Szenenpfade. Nach Combat-Rückkehr wird die lokale Szene neu aufgebaut;
ihr Renderer zentriert den ersten Ausschnitt auf die aktuelle Spielerposition.
Der Kamera-Regressionstest deckt beide lokalen Szenen ab, der Feld-Rückkehrtest
erhält den aktuellen Zustand.

Nächster Darstellungsabgleich: normale Mining- und Bergungsszenen delegieren
NPC-Auswahlringe und Namenszüge an `field-ship-annotations.ts`. Damit sind
Farbe, Schrift, Textposition und Zoomschwelle für beide lokalen Modi identisch.
`tests/ui/field-scene-annotation-parity.test.cjs` prüft den gemeinsamen
Zeichenpfad und die Sichtbarkeit an der Schwelle. Der vollständige lokale
Quality Gate besteht mit 415/415 Tests, einschließlich Formatierung, Lint,
Typecheck, Abhängigkeits- und Persistenzprüfung. Der Produktionsbuild besteht;
die bereits bekannte große-Bundle-Warnung bleibt. Kamerastand `8b2e5a0e` und
Annotation-Stand `9cd5e8c8` bestehen beide die GitHub-CI.

Die Bergungsansicht zeichnet das Spielerschiff nun ebenfalls über
`drawFieldShipSprite`, wie Mining, lokale NPCs und Combat. Dadurch entfallen die
separate Pivot-/Licht-Zeichenroutine und der fehlende Sprite-Lade-Fallback in
`salvage-space-renderer.ts`. Der Fallback und die geladenen Sprites bleiben
durch `tests/ui/field-combat-ship-sprite-parity.test.cjs` abgedeckt, das jetzt
auch beide normalen Spieleransichten auf denselben Renderer festlegt. Für
diesen Folgeschritt bestanden gezielte UI-Tests, `npm run check:quick`
(415/415), Build, Formatprüfung und `git diff --check`. Die CI des vorigen
Annotation-Commits `9cd5e8c8` ist erfolgreich; dieser Bergungsrenderer-Commit
ist noch zu publizieren.

Die doppelte Spieler-Schiffsprojektion in Mining und Bergung ist durch
`projectFieldShipGeometry` in `field-ship-sprite.ts` ersetzt. Beide Renderer
verwenden so dieselbe Kameraprojektion, Weltlänge, Heading und das tatsächliche
Sprite-Seitenverhältnis; während des Bildladens greift derselbe View-Model-
Fallback. `tests/ui/field-combat-ship-sprite-parity.test.cjs` prüft geladene
Sprites und den Fallback. Ein vorhandener lokaler Rendering-Vertrag wurde auf
den neuen Funktionsbesitzer umgestellt. Nach dieser Korrektur bestehen der
vollständige Quality Gate mit 415/415 Tests und der Produktionsbuild.

Distress-Abschleppen und Combat-Greifhaken delegieren jetzt die Verlängerung
und die Zugkraft an `core/tether-constraint.ts`. Das gemeinsame Hilfsmodul
erhält die existierenden unterschiedlichen Geschwindigkeitsantworten als
`signed` bzw. `separation-only` und übernimmt die bisherigen Federstärken,
Dämpfung und Kraftgrenzen unverändert. `tests/core/tether-constraint.test.cjs`
prüft beide Richtungen, entlastete Kabel und die Kraftdeckel. Bestehende
Distress- und Grapple-Physiktests bestehen gezielt. Der vollständige Quality
Gate besteht nun mit 416/416 Tests und der Produktionsbuild besteht; die
bekannte Bundle-Warnung bleibt.

Der Combat-Traktorimpuls nutzt ebenfalls `tetherAxis` für Distanz und
Impulsrichtung. Reichweite, Abwehr-/Abfangentscheidung, Cooldown und
Geschwindigkeitsimpuls bleiben Combat-Regeln.

Greifhaken-Flug und Seilbefestigung verwenden `tetherAxis` auch für die
Seillänge. Die bisherigen Mindestlängen von 92 m beim Start und 140 m beim
erfolgreichen Einhaken bleiben bestehen.

Auch die Startreichweite der Distress-Schleppung und das gemeinsame
Spieler-/Wrack-Fenster am Ausgang verwenden `tetherAxis` für ihre Distanztests.
Die bisherigen Grenzwerte bleiben unverändert.

Alle drei Pfade projizieren die Relativgeschwindigkeit nun zusätzlich über
`relativeVelocity` und `projectTetherRadialVelocity` auf dieselbe Tether-Normale;
die Combat-Andockprüfung nutzt außerdem `relativeSpeed`. Dadurch messen
Distress-Schleppung, Combat-Greifhaken und Combat-Traktorimpuls das radiale
Tempo in derselben Orientierung; ihre Kraft-, Richtungs- und Taktikregeln
bleiben erhalten. Die Regressionstests prüfen die gemeinsame Projektion.

Mininglaser, Mining-Traktor und beide Bergungswerkzeuge zeichnen ihre
zweischichtige Strahlgeometrie nun über `drawWorkBeam` in
`ui/local-operations/work-beam-visual.ts`. Werkzeugfarben, Pulswerte,
Strahlbreiten und die wandernde Bergungs-Innenlinie bleiben Aufruferparameter.
Partikel, Abbaueinschlag und Ressourcenfarbe sind weiterhin werkzeugspezifisch.
`tests/ui/work-beam-rendering-parity.test.cjs` prüft gemeinsame Zeichnung und
erhaltene Paletten/Animation.

NPC-Schiffkörper in Mining- und Bergungsfeldern teilen jetzt außerdem
`drawFieldNpcShipBase`: Projektion, untere/obere Engine-Effekte, Sprite,
Combat-Schildtreffer und Combat-Telemetrie laufen durch denselben Zeichenpfad.
Job-spezifische Thrusterprofile, Piratenmarkierungen, Auswahlringe,
Arbeitsanzeigen und NPC-Kämpfe bleiben Szenenparameter bzw. Szenen-Overlays.

Die Namenszüge verwenden in normalen lokalen Feldern und Combat jetzt außerdem
dieselbe Schrift, Ausrichtung und Bildschirmposition über `drawFieldShipName`.
Combat behält die Großschreibung und den Hüllenzustand-Farbton; normale
Feldnamen behalten ihre Zoomschwelle.

Distress-Schleppung und Combat-Greifhaken verwenden nun auch denselben
`drawTetherLine`- und `drawGrappleHook`-Renderer. Gewölbte Wrackleine,
Startstrichelung, Combat-Traktor-Glow und Fehlschuss-Effekt bleiben
kontextbezogene Parameter.

Das geschleppte Distress-Schiff verwendet jetzt ebenfalls `drawFieldShipSprite`
und `projectFieldShipGeometry`. Sprite-Pivot, Hardpoint-Licht, nominaler Maßstab
und Lade-Fallback entsprechen damit den Schiffen in Mining, Bergung und Combat;
seine reduzierte Deckkraft bleibt erhalten.

Der Lade-Fallback ist nun ebenfalls vereinheitlicht: Spieler- und
NPC-Schiffkörper in Mining, Bergung und Combat beziehen `FIELD_SHIP_FALLBACK_COLOR`
aus dem gemeinsamen Schiffsrenderer.

NPC-Schiffe in Mining und Bergung verwenden jetzt zusätzlich
`projectFieldShipGeometry`, wie Spieler- und geschleppte Schiffe. Dadurch
kommen Bildschirmposition, Maßstab, Heading und Seitenverhältnis aus demselben
Pfad; bei geladenem Sprite gilt dessen tatsächliches Seitenverhältnis, während
des Ladens bleibt das View-Model-Seitenverhältnis der Fallback. Die vorherige
NPC-Sonderberechnung ist entfernt.

Normale Feldschiffe und native 1vs1-/Flotten-Combat-Schiffe erzeugen ihre
Bildschirmgeometrie nun beide über `createShipScreenGeometry`. Die Szenen
liefern weiterhin ihre jeweils eigene Kamera-Projektion und Maßstabsberechnung;
Rumpfbreite, Bildseitenverhältnis und Heading werden anschließend gemeinsam
abgeleitet. Der minimale Aspect-Floor und die spezielle Drohnenbreite bleiben
Combat-Regeln.

NPC-Bergungsschiffe halten ihre Arbeitsposition nun mit der gemeinsamen
beschleunigungsbegrenzten Flugsteuerung an einem bewegten Wrack. Arbeitsabstand,
Scanfortschritt und Ressourcenzyklus pausieren außerhalb der gemeinsamen
Bergungsreichweite und setzen bei Rückkehr fort. Das Arbeitsziel verwendet den
Spieler-Standoff von 105 m; bisheriges abruptes Geschwindigkeits-Nullsetzen ist
entfernt. Auch die Spieler-Inspektion, Ressourcen- und Komponentenbergung
zählen Fortschritt nur innerhalb der Reichweite; Strahlvisuals enden dort
ebenfalls. Tests decken Drift, Nachführen, Pausieren und Fortsetzen ab.

Die Spieler-Bergung führt Anflugrouten jetzt regelmäßig auf die aktuelle
Arbeitsposition eines driftenden Wracks nach. Damit verfolgen Route und
beschleunigungsbegrenzte Stationshaltung dasselbe bewegte Ziel; vorher konnte
die Route am alten Wrackpunkt enden und der Arbeitszyklus dauerhaft pausieren.
Die gemeinsame Bergungsreichweite berücksichtigt die dabei entstehende kleine
Regelabweichung, ohne den Arbeitsabstand von 105 m zu ändern.

F08-Abnahme: Spieler/NPC-Mining und -Bergung teilen jetzt Geometrie,
Arbeitsreichweite, Zyklen und Crew-/Ertragsberechnung; Bergungsanflug und
Stationshaltung folgen driftenden Wracks. Tether-Geometrie/-Constraints und
Schiffs-, Scan-, Arbeitsstrahl-, Auswahl-, Kamera- und Zoomdarstellung sind
für normale lokale Felder sowie Combat auf gemeinsame Produktionspfade
abgeglichen. Ein aktiver Bergungsauftrag pausiert während Combat und wird bei
der Rückkehr mit seinem Fortschritt fortgesetzt; Anflugrouten werden vom
Combat-Endpunkt neu geplant. `npm run check:quick` besteht mit 417/417 Tests;
`npm run build` besteht. Offen bleibt die bereits bekannte Warnung zum großen
JS-Bundle.

#### Fehlerkorrekturen nach F08, 2026-11-29

Der lokale Autopilot behandelt Zwischenpunkte nun als Kursfortschritt statt
als Parkpositionen. Er übernimmt einen Zwischenpunkt im Vorbeiflug, behält
seinen physischen Impuls und nutzt weiterhin den gemeinsamen Flugregler; nur
der Zielpunkt wird wie zuvor abgebremst. Die zivile Routenanzeige blendet den
bereits zurückgelegten Abschnitt aus, zeigt bei Abweichung den Rückführbogen
und rundet sichtbare Ecken. In Combat wird diese zivile Routenanzeige nicht
verwendet. Combat- und zivile Routengeometrie bleiben dadurch unverändert.

Fliehende Combat-Schiffe behalten ihre Fluchtsteuerung und dürfen mit Waffen
feuern, deren bestehende Reichweiten-, Winkel- und Schussbahnprüfung einen
Treffer zulässt; die Waffensteuerung dreht das Schiff dafür nicht zum Gegner.
Asteroiden-/Wrackwürfe bleiben auf den bestehenden industriellen
Traktor-Rollencheck beschränkt und setzen weiterhin vollständig abgesenkte
Schilde voraus. Es gibt keinen Schild-Absenkbefehl für den Wurf.

#### Wiederaufnahme F02–F04, 2026-11-30: Kreisflug und Großkörperkontakte

Basis `eb305511` (Main nach #418), Branch
`fix/shared-field-route-following-and-contacts`. Der Fix vom 29.11. aus
`d8b102e0` wird wiederverwendet: Der lokale Autopilot besitzt die gemeinsame
zivile Routenbewegung; `moveFieldShip` delegiert nach seiner Auftrags- und
Verkehrsentscheidung an diesen Pfad. Combat verwendet dieselbe
Wegpunktfortschrittsgeometrie und den gemeinsamen Punktplaner mit begrenztem
Suchbudget. Der bisherige Patrol-Algorithmus verbleibt als Suchverfahren im
gemeinsamen Planer, nicht als separater Drohnen-Flugregler. Der zusätzliche
Drohnen-Segmentcheck ist entfernt. Mining, Bergung, Piraten und Drohnen
übergeben über denselben Adapter physischen Radius und Drift; fehlende
Geschwindigkeit bedeutet ein stationäres Hindernis. Drohnen-Festkörperkontakte
verwenden die vorhandene Schild-Asteroiden-Auflösung; die Rückprallregel
für routenblockierende Körper nutzt 0,10 ohne zusätzlichen Energiebonus.
Kleine nichtblockierende Trümmer behalten ihre bisherigen Parameter.
Kampf-Taktik, Crew-Erkennung und Schiffspaar-Autorität bleiben erhalten.

Neue Verhaltensassertionen prüfen statische und driftende Hindernisse,
durchgängige NPC-Wegpunktfolge und gleiche Impulse an massiven Asteroiden.
Die vollständige Verhaltensparität aller Karten, historischer Replay,
Formatierung, Lint, Typecheck, Persistenz-/Dependency-Gates und Build sind
noch nicht geprüft: In dieser Sitzung ist kein lokaler Git-Checkout
verfügbar. Dieser Stand ist ein unverified Implementierungsentwurf, keine
erneute Abnahme der Pakete. Keine Änderung an Main; kein Merge ohne Freigabe.

#### Erweiterter Auftragsaudit, 2026-11-30, PR #421

Mining-/Scan-Anflug und Bergung delegieren die Arbeitszielkandidaten an
`planWorkApproachRoute` in der bestehenden Navigation. Jeder Kandidat nutzt
`planPointRoute`; der Zielasteroid bleibt ein physisches Hindernis. Ein
unerreichbarer Arbeitsort liefert keine Route statt eines ungeprüften
Direktkurses. Leere Routen sind keine Ankunft; der Autopilot bremst. Mining
prüft den Arbeitsabstand zum driftenden Ziel im bestehenden 0,65-s-Review;
Bergung behält den letzten Anflugwinkel statt die Schiffsposition als
wechselnde Referenz zu nutzen. Der Spieler-Kontakt verwendet den autoritativen
Geschwindigkeitsvektor statt einer Kopie. Bestehende NPC-Checkpoint-Felder
bleiben unverändert.

Der Audit zeigt weitere offene Pfade: Piraten besitzen vor Combat eine
eigene Zielhalte-Toleranz und eine direkte Positionskorrektur
(`resolvePirateCollisions`); Drohnen-Verfolgung, NPC-Bergung und Combat
verwenden unterschiedliche Zielrefresh-Toleranzen. Diese müssen noch
fachlich auf gemeinsame Auftrags-/Fortschrittslogik migriert und gegen
bewegte Ziele, Abfangkurs, Flucht, Rammen sowie FleetCombat getestet werden.
Nicht als vollständige Vereinheitlichung abgenommen.

Erster CI-Head `5d373c9e`: Quality Gate 46515984208 scheiterte bei
Prettier (drei Dateien); Browser-Smoke 46515984351 scheiterte beim Build
an TS2300, doppelter Import von `solidFieldRockObstacles` im Piratenservice.
Der doppelte Import wurde entfernt und die drei gemeldeten Formatstellen
wurden angepasst, jedoch noch nicht mit Prettier lokal verifiziert.
Neue Tests: unerreichbarer Arbeitsort und Bremsen ohne falsche Ankunft.
Kein lokal ausgeführter Test, kein bestätigter Build, kein Merge.

#### Gemeinsame Routenverfolgung und Ausflug, 2026-11-30, PR #421

Die bisherige Kampf-Sonderregel verhinderte Routenerneuerung während der
Flucht. `combatRouteHeading` delegiert jetzt die Routenbindung und
Wegpunktfortschritte an `fieldRouteTarget`. Der bestehende Combat-Zustand
ist nur ein Datenadapter; keine eigene Flankensuche oder feste
Refresh-Schwelle. Alle Punktplaneraufrufe verwenden die gleiche Sequenz
Flankenversuch, begrenzter Sichtgraph, Gittersuche. Patrouillen- und
Grid-Parameter bleiben vorerst API-kompatibel ohne Auswahl einer anderen
Suchphysik. Ausflug ist ein Zielbereich um den unveränderten sichtbaren
Marker; der gemeinsame Router sucht bei blockierter Mitte erreichbare
Punkte innerhalb der 90-m-Ankunftszone. Unpassierbare Routen beauftragen
Bremsen statt Durchflug. Die taktische Deckung und der separate
Pursuer-Ausweichvektor überschreiben den Fluchtweg nicht mehr;
Verfolger und übrige Flottenschiffe sind lebende Hindernisse mit
Geschwindigkeit. Ein ausgefallener Traktor blockiert den Ausflug nicht.
Die gemeinsame Schwelle für bewegte Ziele beträgt 12 m; wenn möglich
bleibt der gültige Zwischenweg erhalten und nur das Ende wird aktualisiert.
Piraten und Drohnen übergeben ihr tatsächliches Ziel statt einer separaten
70-m-Haltepolicy. Die Überlappungs-Abfahrt nutzt dieselbe monotone
Kreisgeometrie in Sichtgraph, Verkehr und Routenrevalidierung.

Mining-NPCs und freie Piraten nutzen jetzt die gemeinsame physische
Schildauflösung für große Körper und Trümmer; ihre separate feste
Positionskorrektur wurde entfernt. Piraten behalten beim Schiffskontakt
den erhaltenen Gegenimpuls. Bergung verwendet den autoritativen XY-Vektor
bei der Schildauflösung. Feste Distress-Objekte, Paarbesitz, Waffenhaltung,
Rammabsicht und Traktor-/Ausfallregeln bleiben fachliche Eingaben.

Neue Regressionen prüfen die Reparatur einer Fluchtroute nach
Hinderniswechsel, erreichbare Randpunkte eines blockierten Gates,
identische Regionrouten bei identischen Geometrie-/Zeitschrittparametern,
echte FleetCombat-Ausflugvollendung und ausgefallenen Traktor.
Bestehende Vollfeld-Fluchttests prüfen sechs Seeds in Asteroiden- und
Wrackkarten. Alle Prüfungen stehen noch aus; lokaler Checkout scheitert
weiterhin an DNS. Vollständige Abnahme erfordert zusätzlich den
historischen Combat-Replay, Crew-/Taktiktests, echte Kampagnenanflüge und
Flotten-/PvP-Szenarien je Schiffsklasse sowie Performance-Prüfung dichter
Felder. Player- und NPC-Routenverwaltung sowie taktische Thrust-Policies
sind noch nicht als vollständig identisch nachgewiesen. Kein Merge.

#### Gemeinsamer Schub, Paarimpuls und Routenrecovery, 2026-12-01, PR #421

Combat und lokaler Autopilot delegieren Heading-Drosselung und RCS an
`applySteeredShipThrust`; Beschleunigung, Boost und Trägheit verbleiben im
bestehenden Integrator. Basis sind die Combat-Schubregeln; zivile Stopps,
Waffenhaltung und Arbeitsaufträge bleiben fachliche Eingaben. Paarimpulse
und orientierte Hüll-/Schildgeometrie verwenden gemeinsame Kernfunktionen.
Die historische Combat-Hüllkontaktgrenze für Rammen bleibt erhalten;
Schildkontakt und Hüllkontakt sind weiterhin unterschiedliche Kontaktformen,
nicht als identische Kontaktgrenze abgenommen. Freie Drohnenpaare nutzen
Live-Posen statt kopierter Piratenkörper; statische Hindernisse bleiben
statische Kontakte. Combat, Feldschiffe und zivile Routenreparatur verwenden
`field-route-lifecycle.ts`. Die Wiederholungssperre bei fehlendem Pfad ist
flüchtig. Ein Spielerziel bleibt auch ohne Route erhalten; erkannter
Festkörperkontakt löst eine neue Planung aus. Arbeiter und Combat verwenden
denselben 90-m-Ausflugsbereich; der sichtbare Ausgang bleibt unverändert.

Neue Regressionen: katalogisierte Spieler-, Mk4-, Piraten- und Drohnenhüllen
mit identischen Bewegungsparametern, reziproker Live-Drohnenkontakt,
Routenwiederholung und blockierter ziviler Ausgang. F02/F03/F04/F05/F07 sind
für diese Änderung erneut offen: lokale Ausführung und aktueller CI-Nachweis
fehlen. Historische Nachweise oben sind keine Abnahme dieses Commits.
Insbesondere bleiben historische Replay-, vollständige Szenario-, Crew-,
System-, Save/Load- und Dichte-/Performance-Tests erforderlich. Keine
Änderung der Save-Version. Kein Merge.

### PR #421 – Integration nach #417, 01.12.2026

Main `f66e26fa` wurde mit beiden Rechts-/Bergungsänderungen übernommen. Der
CI-Stand `78de0d7d` bestand Format, Lint, Typecheck, Architektur, Persistenz
und Browser-Restart, aber nur 404/420 Projekttests. Die fehlgeschlagenen
Mining-/Verkehrsregressionen zeigen unter anderem einen Widerspruch zwischen
48-m-Arbeitsabstand und 65-m-Reisemarge sowie nicht weitergereichte registrierte
Feldgrenzen. Die Reparatur begrenzt die Anfahrt auf die Arbeitsmarge, erhält
solide Körper und verwendet die registrierten Grenzen im gemeinsamen Autopilot.
Die historische Cover-Priorität bleibt erhalten; reine Combat-Telemetrie wird
nicht als neue physische Steuerung in den Replay eingeführt. Veraltete
Quelltextwachen werden auf den tatsächlichen gemeinsamen Pfad umgestellt;
die alten Replay-Hashes und dynamischen Erfolgskriterien bleiben unverändert.
Die erneute Abnahme aller Modi steht aus.

### Verbindlicher Übergabestand nach #419, 01.12.2026

Geprüfter Funktionsstand: `9c05c63d`, Main `7f6de50e`.
#417 und #419 sind übernommen. Quality Gate Run `46726869734`:
Prettier, Lint, TypeScript, Abhängigkeits- und Persistenzprüfung bestanden;
414/420 Projekttests bestanden. Career Browser Restart Run
`46726869558` bestanden. Wirtschaftssmoke und Quality-Gate-Build wurden
wegen der Testfehler nicht ausgeführt. Die sechs konkreten offenen Befunde
sind Breitseitensteuerung bei Hindernissen, historischer Combined-Battle-
Replay, Hintergrund-Mining, Multifield-Restore-Parität, zu großes
`npc-local-mining-service.ts` und Wiederaufnahme der Bergung nach Combat.

F02, F03, F04, F05 und F07 bleiben offen. F08 hat historische Abnahme,
aber die aktuellen Mining-/Bergungsregressionen verhindern eine aktuelle
Abnahme dieser betroffenen Pfade. F01/F06 sind historisch abgenommen;
die aktuelle Gesamtparität ist damit nicht automatisch belegt.
Die vollständige Produktionspfad-Inventur und der separate Endaudit
nach obigem Vertrag stehen aus. Keine neue Gesamtfreigabe. Die temporäre
CI-Diagnose muss vor dem finalen Stand entfernt werden. Lokaler Checkout
und lokale Testausführung sind weiterhin nicht verfügbar.

Nächster konkreter Schritt: die sechs tatsächlichen Fehlbefunde anhand
der CI-Logs beheben und dann die noch offenen Implementierungspfade anhand
des kumulativen Inventars abschließen. Keine erneute pauschale Migration
bereits nachweislich gemeinsamer Module. Keine Änderung der Save-Version.

### F02 – Arbeitspositionsregler, 01.12.2026

Ausgangsstand `f988b3dd`. CI `46732185675` scheiterte am zusätzlichen
Leerabsatz in dieser Dokumentation; Diagnose bestätigte die vier bekannten
Laufzeitregressionen. Der Bergungs-Trace zeigt konkret: Abstand zum
driftenden Wrack steigt von 123 auf 131 m (Wrackdrift rund 3,43 m/s,
Fallback-Regler 0,48 m/s²). Der Fortschritt pausiert außerhalb der Reichweite.

Kumulatives F02-Inventar, erster Quellcode-Durchgang:

| Produktionspfad                                             | Aufrufer / Rolle                                       | Status / verbleibende Arbeit                                                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `ship-flight-physics.ts`                                    | alle Hüllen                                            | gemeinsame Integration und Drehung; erhalten                                                                    |
| `combat-inertial-thrust.ts`, `strategic-combat-movement.ts` | PvP, Fleet, Kampagne                                   | gemeinsamer Schub; Taktik, Boost, Traktor und Ausfall als Eingaben; Telemetrie-Sonderpfad noch prüfen           |
| `local-space-autopilot.ts`                                  | Spieler, Feldarbeiter                                  | gemeinsamer Vorwärtsschub; Rückwärtskorrektur, Ziel-Snap, Traffic-Rollback und Stop-Reset noch prüfen           |
| `field-ship-routing.ts`                                     | Miner, Berger, Frachter, Piraten, Patrouillen, Drohnen | delegiert an Autopilot; Routen-/Gate-Recovery F04                                                               |
| `local-space-station-keeping.ts`                            | Idle, alle Arbeitsregler                               | gemeinsamer Regler; relative Sollgeschwindigkeit inklusive Drift, begrenzte Beschleunigung                      |
| `local-space-mining-formation.ts`                           | Spieler-Mining                                         | eigener Geschwindigkeitsregler entfernt; Zieloffset und Trümmerausweichziel bleiben Auftragsentscheidung        |
| `npc-mining-targets.ts`                                     | NPC-Miner, auch Hintergrund                            | eigener radialer Geschwindigkeitsregler entfernt; Arbeitsreichweite/Phasen bleiben Policy                       |
| `salvage-work-navigation.ts`                                | Spieler- und NPC-Berger                                | gemeinsamer Positionshalter inklusive Wrackdrift; Fallback-Beschleunigung der Arbeit auf 30 m/s² vor RCS-Faktor |
| `npc-sector-combat-movement.ts`                             | globale Sternkarte                                     | nutzt Core; globale Navigation außerhalb F02                                                                    |
| `distress-tow-physics.ts`                                   | geschlepptes Wrack                                     | Kraft-/Constraint-Integration, kein gesteuertes Schiff; F03/F08 prüfen                                          |

Historische Arbeitskorrekturgrenzen bleiben explizite Eingaben:
Spieler-Mining 5,7 m/s, NPC-Mining 16 m/s, Bergung 8 m/s und Idle
0,8 m/s (relative Korrektur, nicht Driftgeschwindigkeit). Die
Längs-/Queranzeigen des Positionshalters folgen der tatsächlichen
Geschwindigkeitsänderung. Keine neue Integration oder Save-State-Felder.
Noch offen: Arbeitsparameter bei identischen Aufträgen und Ausrüstung
fachlich abgleichen; vollständiger Aufrufer- und Schreibstellen-Audit,
insbesondere Reset/Übergang/Restore und Power-Ausfall.

Der AST-Guard verlangt echte Aufrufe des Positionshalters in Mining/Salvage
und verbietet dort direkte alternative Velocity-Commands. Ein dynamischer
Test prüft Driftverfolgung, begrenzte Beschleunigung und Nullschub bei
übereinstimmender Geschwindigkeit. Bestehende Bergungs-/Mining-/Save-Tests
bleiben unverändert. Implementiert, unverifiziert; lokaler Checkout fehlt.
F02 bleibt offen.

Fortsetzung F02, Stand `2495311e`: CI-Diagnose `46734194073` bestätigt
die Korrektur des bisherigen Bergungsfehlers:
`tests/salvage/salvage-local-space-loop.test.cjs` besteht einschließlich
Kampfrückkehr und Wiederaufnahme der Ressourcengewinnung. NPC-Mining,
Trümmerkontakte und Verkehrs-Stresstest bestehen ebenfalls im gezielten
Diagnoselauf. Die gemeldete Tabellenformatierung wurde anhand des
tatsächlichen Prettier-Patches korrigiert.

Zusätzlicher konkreter F02-Schreibstellenbefund:
`npc-worker-primitives.ts/advanceWorkerScan` setzte beim Miner nach
jedem physischen Positionshaltungsschritt die Geschwindigkeit auf null.
Bergung besaß dafür eine Sonderoption. Beide Aufrufer verwenden jetzt
dieselbe rein fachliche Scanfortschrittsfunktion ohne Velocity-Schreibzugriff;
auch der redundante Reset beim Mining-Anflugende entfällt. Scanzeit,
Ressourcen und Ereignisse bleiben unverändert. Der neue Test schützt den
Live-Vektor. Vollständige F02-Abnahme weiterhin ausstehend; keine Freigabe.

### F02 – Stop, Rückwärtsfahrt und physische Zielankunft

Fortsetzung ab `f10d2a98`. Quality Gate `46734702688` erreichte
414/420 Tests; Browser-Restart bestand. Neu aufgetretene Befunde:
Mining-Formationsanzeige und Field-Worker-Gate. Bergungsfortsetzung und
Modulgrößenprüfung bestehen wieder. Bestehende Replay-, Hintergrund-Mining-
und Restore-Befunde bleiben offen.

Rückwärtskorrektur delegiert an den gemeinsamen Schubregler mit expliziter
Translationsstärke. Leere Routen, blockierte Schritte, Zielausrichtung und
Idle in Bergung verwenden den gemeinsamen Bremsbefehl. Auftragswechsel
löschen nicht mehr den Geschwindigkeitsvektor. Der Verkehrspfad prüft einen
isolierten Integrationsvorschlag vor dem Commit; bei Verwerfen wird genau
ein begrenzter Bremsbefehl integriert. Unvermeidbare Kontakte bleiben
Aufgabe des Kontaktlösers. Zielankunft ist eine physische Toleranz (0,5 m,
0,1 m/s), kein Positions-Snap. Mining richtet erst im Folgetick aus statt
im Ankunftstick nochmals zu integrieren. Der AST-Guard und der dynamische
Routentest prüfen diese Regeln. Implementiert, unverifiziert; F02 bleibt
offen. Keine neue persistierte Variable.

### F02 – physische Ausfallautorität

Ausgangsstand `11a94af1`: noch kein CI-Lauf für diesen Commit; letzter
ausgewerteter Stand `f10d2a98`, Quality Gate `46734702688` (414/420).
Die bestehende Combat-Zuständigkeit für Subsysteme und Brownouts bleibt
erhalten. `combatFlightAuthority` bildet daraus den gemeinsamen physischen
Befehlsparameter. Haupttriebwerksausfall erlaubt weiterhin RCS-Drehung,
aber keine Translation durch Schub; totaler Energieausfall sperrt beide.
Der Core besitzt genau einen unpowered Driftpfad. Autopilot (vorwärts,
rückwärts, Stop, Zielausrichtung) und Arbeitspositionierung akzeptieren
dieselbe explizite Autorität über das Flugprofil. Gesundes Kampfverhalten
und die historischen Replay-Sollwerte bleiben unverändert.

Der neue Produktionspfad-Vergleich führt denselben beschädigten Hull
durch Combat-Thrust und Autopilot, einschließlich Drehung bei fehlendem
Haupttriebwerk, vollständigem Energieausfall, Position, Geschwindigkeit
und Schubindikatoren. Der Core-Test prüft Ausfall beim Bremsen. Der
Verkehrs-Commit erhält die existierenden Vektorobjekte für Live-Kontakte.
Die unbenutzte Idle-Adapter-Eingabe wurde entfernt.

Wichtig: Zivile Kampagnenobjekte besitzen bisher keine fortdauernde
Engine-HP-/Brownout-Quelle. Der Rückkehrvertrag überträgt Pose, Hülle
und Schild, nicht Subsysteme. Die gemeinsame physische Antwort ist
implementiert; eine neue dauerhafte zivile Ausfallmechanik wäre eine
eigene fachliche Zustands-/Reparaturentscheidung mit Save-Owner.
Sie wird hier nicht stillschweigend eingeführt. Kein neuer Save-State.
F02 noch nicht abgenommen: volle Produktionspfad-Matrix, historische
Replays und finaler Schreibstellen-Audit fehlen; lokaler Checkout fehlt.

### F02 – identische Mining-Arbeitssteuerung

Fortsetzung ab `5fd0bd09`. Der NPC-Miner ruft jetzt die vorhandene
`advanceMiningFormation` des Spielers direkt auf. Eigene Turn-/Schubwerte
(16 m/s, Vollschub) sind entfernt; relative Korrekturgrenze entspricht
der bisherigen Spielerformation (5,7 m/s, RCS-Faktor 0,4, Drehfaktor 0,35).
Die konkrete Arbeitsposition und der Abbruch außerhalb der Arbeitsreichweite
bleiben Auftragspolitik. Beide Pfade berücksichtigen die tatsächliche
Schildgeometrie, Drift und anfliegende Trümmer. Fallback-Beschleunigung 30
m/s² für beide; reale Hüllen-/Crew-/Drive-Werte haben weiterhin Vorrang.
Die getrennte Rückrechnung der Arbeits-/Stop-Anzeige entfällt durch
`recordShipAcceleration` im Core; Gegen- und Querschub beim Bremsen
entsprechen jetzt der tatsächlichen Geschwindigkeitsänderung.

Die zwei zuletzt belegten veralteten Testverträge werden auf die neue
physische Zuständigkeit aktualisiert (Mining-Formation und Scan-Reset).
Der Produktionspfad-Test vergleicht Spieler- und NPC-Mining bei identischem
Hull, Offset, Drift, Feldgrenzen und Leistung in beiden Richtungen,
einschließlich Geschwindigkeit und Schub; Gate-Test fordert unveränderte
Scanzeit und erhaltenen Geschwindigkeitsvektor. Kein historischer
Replay-Hash verändert. Der alte Mining-Anfahrtsfehler liegt laut Trace
noch vor der Arbeitsphase und wird in F04 separat abgearbeitet.
Der Abschluss-Audit und die neue CI fehlen weiterhin. Kein Save-Schema
verändert. F02 bleibt offen.

### CI-Fehlerbehebung, PR #421, 01.12.2026

Der exakte Prettier-Patch aus Run `46739182074` wurde als `7ac1079c`
übernommen; Prettier, ESLint, Typecheck, Abhängigkeits- und Persistenzprüfung
bestanden auf Run `46741077225` vor der funktionalen Korrektur. Bewegte
Asteroiden sind keine Verkehrsteilnehmer mit Vorfahrt; sie bleiben in der
Geometrie und den physischen Kontaktprüfungen enthalten. Eine blockierte
Kampfroute ist ein Bremsbefehl und keine gültige Zielausrichtung; bei nahen
Hindernissen bleibt die Ausnahme für ausgerichtete Frontwaffen erhalten,
aber nicht für die Breitseite. Der bestehende Feldcheckpoint erfasst jetzt
auch die durch Kontakte veränderte Asteroidenpose inklusive Drift und Spin.
Keine Änderung der Save-Version. Die bestehenden Replay-Sollwerte und
Verhaltenstests bleiben erhalten. Die funktionalen Korrekturen sind bis zum
neuen CI-Nachweis unverifiziert; F02/F03/F04/F05/F07 bleiben offen.

Fortsetzung: Run `46742037191` bestätigt Breitseitenpriorität und
Multifield-Restore; der Miner steht 11,3 m vor dem Sollpunkt. Die
Anfahrt darf bei physisch erreichter Arbeitsreichweite und kleiner
Relativgeschwindigkeit in den gemeinsamen Arbeitsregler übergehen,
ohne Positions-/Velocity-Snap. Die Konstruktor-Komplexität wird durch
eine extrahierte Drohneninitialisierung gesenkt. Die veraltete
Quelltextprüfung zur Waffenhaltung prüft nun dynamisch die Frontwaffen-,
Breitseiten- und Blockierungsregeln. Der historische Replay divergiert
zuerst in Tick 16 ausschließlich in der Angreifer-Bewegung. Temporäre
Diagnostik vergleicht alle drei Seeds inklusive interner Routen und
Kandidaten-Digests; die eigentlichen historischen Sollwerte bleiben
bis zum geprüften Nachweis unverändert. Kein Merge, F02 bleibt offen.

### F02 – Flugprofil, Befehlsmodifikatoren und Telemetrie

Ausgangsstand `d372f8dd`: Quality Gate `46742990442`, 414/420;
Prettier, Lint, Typecheck, Architektur und Browser-Restart bestanden.
Konkrete Befunde: zivile NPC-Profile ignorierten die bisherige
Kampf-Pilotenfertigkeit; Drohnenpatrouillen verwendeten eigene Festwerte.
Steered-Thrust hatte einen Combat-Telemetrie-Bypass; normaler Speedcap
war 100 % zivil und 105 % Combat. Idle-Störungen überschrieben den
Velocity-Vektor bei Mount und während der Stationshaltung.

Korrekturen: gemeinsame NPC-Profilauflösung einschließlich vorhandener
Fertigkeit und Ausrüstung, GC-87-Flugprofil aus echter Definition und
Operator (Default bei Standalone-Tests). Gemeinsame Boost-/Traktor-
Befehlsmodifikatoren und 105-%-Cap gemäß historischer PvP-Referenz im
Core. Energieverbrauch, Aufladung und Rampe sind zustandslose Funktionen
über dem vorhandenen Boost-Owner; Combat liefert weiterhin seine
taktische Aktivierung. Der zivile Autopilot akzeptiert explizite
transiente Maneuver-Befehle, Terminalbremsen/Rückwärtsfahrt deaktivieren
Boost. Kein neuer persistenter ziviler Boost-Tank oder automatischer
Boost-Auftrag. Tatsächlich gelieferte Beschleunigung wird im Core vor
Kontakt-/Grenzkorrektur als Längs-/Querschub erfasst, kein Combat-Opt-out
und keine redundante Stop-/Arbeitsregler-Telemetrie. Idle-Störungen
liefern Sollgeschwindigkeit an denselben Regler; kein Velocity-Reset
beim Mount. Mining-/Salvage-Kampfübergabe übernimmt Längsschub ebenfalls.

Tests ergänzen NPC-Profilparität, Boost-/Traktorparität in den echten
Adaptern, Schub und Überspeed sowie Idle-Mount/Ausfall. Die vollständigen
historischen Snapshot-Hashes können sich durch korrekte Telemetrie
ändern; keine Sollwertänderung ohne gesonderten Verlaufvergleich.
Noch offen: zivile Boost-Aktivierungs-/Persistenzpolitik (kein bisheriger
Owner), vollständige Renderer-/Übergabeprüfung, weitere Schreibstellen,
alle Produktionspfade und neue CI. F02 bleibt offen.

Fortsetzung: alle lokalen Mining-/Salvage-Spieler- und NPC-Views reichen
die vorhandenen physischen Manöverwerte durch; Feld- und Fleet-/Duel-
Renderer nutzen dieselbe Exhaust-/RCS-Funktion und dieselben Hardpoints.
Geschwindigkeitsabhängige Ersatzberechnungen und auftragsspezifische
Mindestglows entfallen. Unverifizierte UI-Werte werden als Nullschub
dargestellt. Kein zusätzlicher persistierter Zustand. Ein Regressionstest
prüft explizit Vorwärts-, Gegen- und Seitenschub statt Bewegungsgeschwindigkeit.

CI `46746286924`: neuer Flug-/Boost-/NPC-Paritätsvergleich, Shared-Commands,
Miner-Hintergrundbetrieb, Multifield-Reload und Browser-Smoke bestanden.
Prettier-Patch übernommen; drei Komplexitätsverletzungen durch gemeinsame
View-/Command-Parameterauflösung beseitigt. Veraltete Idle-Quelltextprüfung
auf den realen gemeinsamen Regler umgestellt; dynamischer Test prüft die
wiederkehrende, beschleunigungsbegrenzte Störung. Replay-Sollwerte bleiben
unverändert: Tick 0 divergiert in der absichtlich korrigierten Telemetrie,
Routingabweichungen sind gesondert zu prüfen. Neue CI ausstehend.

### F03 – Nachaudit 01.12.2026

Konkrete Abweichungen: GC-87-Feldmasse war Kreisfläche des Schildes statt
derselben Rumpfellipse wie Combat; rotierende Kontaktpunkte wurden zwar
zur Impact-Erkennung, aber nicht vollständig zur Impulsberechnung benutzt;
Asteroid-Paare hatten noch getrennte Impuls-/Trennungsformeln. Salvage-
Sections ohne Wreck-Wrapper wurden als leichte Teile klassifiziert,
Spin-Z ging bei Cache-Neuaufbau/Combat-Rückkehr verloren. Combat hielt
Legacy-Winkelgeschwindigkeit und Navigationsproxy bei Kontakt nicht synchron.

Korrekturen: gleicher Core-Impuls mit optionaler relativer
Kontaktpunktgeschwindigkeit und rotatorischem Inversmassenterm; beide
rotierenden Körper erhalten Drehimpuls vor räumlicher Trennung, auch
Asteroid-Paare verwenden den gemeinsamen Trennungs-/Impulskern. GC-87
verwendet den kanonischen Rumpfmassenwert. Salvage übernimmt lokale
Masse, Trägheit, Kontaktkontur und Hindernisklassifizierung beim
Combat-Beitritt; Spin-Z wird am vorhandenen Owner publiziert. Dieselbe
Combat-Publikation für Bewegung/Kontakt aktualisiert auch Blocker und
Legacy-Spin. Regressionen prüfen die Masse, Oberflächengeschwindigkeit
und Section-Spin beim Wiederaufbau/Combat-Return. Keine Änderung der
historischen Replay-Referenzen. Offen bleiben Schild-/Hüllenauswahl in
allen Produktionspfaden, feste Hindernisse, Distress-Gegenimpuls,
Kontakt-Claims für Kettenkontakte und vollständige CI. F03 bleibt offen.

Weiterer F03-Korrekturblock: gemischte Feld-/Combat-Kontakte verwenden
ebenfalls dieselbe GC-87-Rumpfmasse. Feste Hindernisse stoppen die
normale Geschwindigkeitskomponente über den gemeinsamen Impulskern,
Tangentialbewegung bleibt erhalten. Distress-Rammen übernimmt jetzt
tatsächliche Player-Pose/Velocity/Masse und wendet den reziproken
Paarimpuls auch während des reinen Effekt-Cooldowns an. Der Havarist
behält seine vorhandene Kreis-Massenapproximation (keine gespeicherte
ShipDefinition im Event-Wreck). Player-Rock-Kontakte in Mining,
Salvage und Combat wählen bei leerem Schild dieselbe Rumpfkontur; die
Masse bleibt unabhängig von der aktuellen Schildladung. Separater
Test für Legacy-Sections und ungeschützten Rockkontakt. Offen bleiben
die vollständige Schiff-Schiff-/Bystander-Geometrie-/Schildzustands-
Parität und Kontakt-Claims über alle Modi, historische Replays, CI.

Zwischendiagnostik `46747704249`: die drei F02-Komplexitätsfehler und
der Idle-Regressionscheck sind nicht mehr fehlgeschlagen. Die zwei
historischen Replay-Assertions bleiben offen. Neuer F03-Komplexitätsfehler
in der Salvage-Rückgabe: gemeinsame Reconcile-Funktion für alle drei
vorhandenen Body-Owner statt dreier Schleifen. Exakter CI-Formatpatch
übernommen. Vollständige Abnahme des neuen Heads steht aus.

Weiterer F03-Schritt: aktive Schild-/Rumpfellipse und Paartrennung
(0,01 m, historischer Combat-Wert) aus dem gemeinsamen Core für freie,
native und gemischte Schiffspaare. Registered ShipDefinition ist auch
im Combat-Geometry-Fallback maßgeblich; Name nur für alte Fixtures.
Spieler-Schildstatus wird aus dem bestehenden Systems-Owner an
Mining-/Salvage-/Pirate-/Live-Registry-Kontakte weitergegeben, kein
neuer persistierter Zustand. Freie NPCs behalten die bisherige volle
Schildannahme (kein ziviler Schild-HP-Owner). Paritätsregression prüft
Pose/Velocity bei identischen Paaren mit aktivem und leerem Schild.
Historische Ramm-Schadensformel unverändert; aktiver Kontakt statt
unsichtbarer Rumpfgrenze. Vollständige Ramm-/Replay-/Claims-Prüfung
und CI weiterhin offen.

CI `46749066556` am Head `c2574016`: Prettier meldete sieben
Dateien; exakter generierter Patch übernommen. Temporäre Diagnose
meldet keine Lint-/Typecheck-Fehler; die zwei historischen Replay-
Assertions bleiben rot. Die gezielten bisherigen Tests ersetzen keine
Vollabnahme. F03-Tests sind jetzt zusätzlich explizit in der temporären
Fehlerdiagnostik enthalten, damit neue Kontaktregressionen auch bei
frühen Gate-Fehlern sichtbar werden. Keine Referenz-Hashes geändert.

### F03 – Mehrfachkontakte / Zuständigkeit

Der Produktionspfad ruft nach Thrust (auch bei Energieausfall) und nach
Schiff-/Bystander-Separation den Rock-Solver auf. Die zweite Phase ist
für Kettenkontakte notwendig. Beide Phasen nutzen nun dieselbe
Asteroid-Impact-Claim pro Ship/Rock-Paar und Substep. Native Fleet
verwendet denselben Claim für alle Dienste eines Frames; getrennte
Campaign-Gefechte am selben FieldWorld verwenden dessen vorhandene
Step-Authority. Standalone-Duel hat einen lokalen Claim je Substep.
Ship/Rock- und Ship/Ship-Identitäten bleiben getrennt. Nur tatsächlich
schließende Kontakte beanspruchen einen Impact. Ein wieder geschlossenes
Paar darf geometrisch getrennt und seine Normalgeschwindigkeit ohne
Restitution korrigiert werden, erzeugt aber keinen erneuten Energie-Kick,
Schaden oder Effekt im selben Step. Andere Paare und der nächste Step
bleiben unbeschränkt. Keine zweite Physik, kein persistierter Claim-State.
Regressionsfälle prüfen Doppelimpuls/Schaden, Kettenpaar, Tick-Reset und
FieldWorld-Isolation. Bestehende Hull-Claims bleiben erhalten; zivile
Step-Owner und vollständige Produktionspfadmatrix weiter auditieren.
Historische Hashes nicht geändert; neue CI-Abnahme ausstehend.

Zusätzlicher ziviler Doppelpfad: Havarist wurde nach dem tatsächlichen
reziproken Distress-Rammimpuls im NPC-Salvage-Kontaktschritt nochmals
als unendlich schwere Barriere gegen den Spieler aufgelöst. Expliziter
Pair-Filter am bestehenden Obstacle-Solver reserviert nur dieses
Player/Wreck-Paar für den vorhandenen Ramm-/Tow-Owner. Andere Paare
bleiben aktiv. Distress-Player nutzt jetzt dieselbe aktive orientierte
Schild-/Rumpfellipse und Paartrennung wie der Schiffskontakt statt
Maximalradius-Kreis; Havarist bleibt wie bisher kreisförmig, mangels
eigener ShipDefinition. Dynamischer Regressionstest prüft ausschließliche
Zuständigkeit und weiterhin aktive übrige Hindernisse. Keine neue
persistierte Entität; Mixed-Combat/Event-Owner-Abgleich gehört weiterhin
in den F07-Audit. CI ausstehend.

Abnahme-Iteration `7068d434`, CI `46750454927`: Browser-Build und
Save/Reload grün; 34/37 gezielte Tests bestanden, einschließlich
Doppelimpact, gemischte Kontakt-Authority, aktive Schild/Rumpf-Paare,
Rammen, feste Hindernisse, Drohnenmasse, Flug-/Boost-Parität, Mining und
Multifield. Ein Format- und drei Lint-Fehler behoben (reine Extraktion
von Claim-/Player-Bindings, Testvariable umbenannt). Wrack-Spin-Test
hatte zwei isolierte TypeScript-Modul-Caches: die Combat-Invalidierung
traf nicht den im Test gelesenen Cache. Fixture injiziert jetzt den
identischen tatsächlichen Owner, keine Änderung der Physik zum Bestehen
des Tests. Unshielded-Fixture erzwingt echte Überlappung. Historische
kombinierte Replays: Main reproduziert alle drei Original-Hashes;
Branch-Differenz ab Tick 0 nur Längsschub. Weitere temporäre Diagnose
trennt korrigierte Telemetrie von erster Gameplay-Divergenz und führt
auch die vollständigen zwölf No-Obstacle-Bewegungsprüfungen aus.
Keine Hashes geändert, vollständige Abnahme noch offen.

Abnahmestand `3cf11b78`, CI `46751377567`: 35/37 gezielte Tests,
alle F03-Kontakttests inkl. Spin-/Cache-Test, F02-Commands und
Flugparität grün, Browser-Build/Save/Reload grün. Lint, Typecheck,
Dependency-/Persistence-Gates in Diagnose ohne Fehler. Ein exakter
Prettier-Hunk übernommen. Historische Replays: alle alten Hashes
reproduzieren auf Main; sechs No-Obstacle-Läufe (fast vs slow,
both front, je drei Seeds, je 1000 Ticks) sind gameplay-identisch
nach Ausschluss der korrigierten Längs-/Querschub-Telemetrie; zwölf
Bewegungsprüfungen in temporärer Diagnose bestanden. Front vs
Broadside weicht erstmals bei Tick 72/195/72 ab; aktive
Schildkontaktprognose als Ursache noch gesondert nachweisen.
Kombinierte Replays: erstmals Tick 16 Gameplay-Abweichung in
Angreifer-Route (bei Rückzug alter Umweg über x=1000,y=971, neues
Ziel x=-77.6). Das ist kein zulässiges Rebaseline-Kriterium.
Gemeinsamer Route-Lifecycle verwirft bei umgekehrtem Zielvektor
alte Route und validiert aktualisierte Endpunkte gegen Bounds;
Combat begrenzt nur taktische Ziele, nicht den sichtbaren Exit.
Regressionsfall prüft alten Umweg, neuen Gegenkurs und Bounds in
beiden Adaptern. Neue CI nötig, historische Hashes unverändert.

### Übergabe nach Phasenentscheidung, 01.12.2026

Basis Main `64211ddb`, geprüfter Head `a05733ac`, CI `46754981167`:
35/37 gezielte Tests grün. Alle gezielten F02-/F03-Physiktests und
die Zielumkehr-/Bounds-Regression grün; Browser-Build und echter
Save/Reload `46754981153` grün. Zwei historische Hash-Assertions
rot, Prettier-Hunk übernommen. Erste Gameplay-Abweichung der
kombinierten Replays jetzt Tick 57 (vorher Tick 16), Front/Broadside
Tick 72/195/72; sechs 1000-Tick-Läufe identisch bis auf Schubtelemetrie.
Zwölf Bewegungsqualitätsprüfungen im Diagnose-Replay bestanden.
Historische Hashes bleiben unverändert.

F02: Implementierung der gemeinsamen Befehle, Profile, Boost-/Traktor-
Modifikatoren, Schub-/RCS-Telemetrie und Arbeitspositionierung ist
umgesetzt und durch die genannten Produktionspfadtests belegt.
Letzter konkreter Befund: GC-87 wartete bei fehlender Route 1,5 s
ohne physische Integration. Die Wartephase verwendet jetzt den
gemeinsamen Brake-Command; neuer Regressionstest vergleicht den
echten Drone-Tick mit dem Core. Nachweis der neuen Änderung per CI.
Kein automatischer ziviler Boost-Auftrag erfunden: Auftragspolitik
F04/F05, dauerhafter System-/Ladezustand und Schadensübergang F06/F07.
Keine weiteren pauschalen F02-Implementierungsaufträge.

F03: Gemeinsamer Impuls-/Trennungskern, Kontaktmasse, tangentiale
Geschwindigkeit, Rotations-/Wrackzustand, aktive Geometrie, feste
Hindernisse, Rammen, Ketten- und Doppelkontakte sind implementiert
und die gezielten Kontaktregressionen grün. Keine weitere bekannte
separate physische Impulsformel zu migrieren. Verbleibende
Besitzfrage: ein Actor/Körper pro Tick, ziviler/Combat-Übergang,
bewegte echte Gegenkörper statt kinematischer Route-Proxies und
Schild-/Hüllenzustandsübergabe sind konkret F07/F06 zugeordnet,
nicht ein unbestimmter erneuter F03-Audit. Aktive Schildkontur
gegenüber historischer Hull-only-Schiffskollision ist eine
dokumentierte Gameplay-Änderung für den späteren Main-Vergleich.
Keine ungeprüfte Rückkehr zu einer parallelen Geometrie.

Implementierungsstatus: F02/F03 auf Abschlussstand, F02-Drohnenfix
noch ohne neue CI; nächste Implementierung F04. Endabnahme-Checkboxen
bleiben bis zum vereinbarten Gesamtvergleich offen; das ist keine
erneute F02/F03-Aufgabenliste. Konkrete neue Fehler beheben, nicht
wieder von vorne beginnen. F04 erhält auch die Präzisionsanflug-
Assertion: 0,5 m Restdistanz und 0,1 m/s Restgeschwindigkeit statt
erzwungenem Positions-Snap. F07 erhält den früher konkret beobachteten
Restore-Befund bei entfernten Asteroiden
(`career-field-world-session.test.cjs`), keine verdeckte Ausnahme.
Die Architekturphase protokolliert Replay-Digests mit unveränderten
Referenzwerten, hält Determinismus und sämtliche Verhaltensassertions
aktiv und lässt das vollständige Projektgate laufen.

### F02/F03 – Implementierungsabschluss nach CI 46760299678

Geprüfter Head `963d7d39`: Browser-Build und echter Save/Reload
(Run `46760299670`) bestanden. Quality Gate scheiterte ausschließlich
im regulären Prettier-Schritt, bevor die vollständige Suite lief.
Exakten Formatierungshunk des Drone-Patrol-Zweigs übernommen. Nach
CI-Formatierung: Prettier, ESLint, TypeScript, Dependency- und
Persistence-Gate erfolgreich; 35/37 gezielte Tests grün. Insbesondere
der neue Drone-Wartephasen-Brake-Test und alle gezielten F03-Kontakttests
bestanden. Die beiden roten Tests in der Fehlerdiagnostik waren die
historischen Hashvergleiche (dort noch im Strict-Modus); die separaten
Report-Replays bestätigten Determinismus und Bewegungsassertions.
Diagnose nutzt künftig dieselbe explizit auf PR #421 begrenzte
Report-Policy wie die reguläre Suite. Keine Referenz-Hashes geändert.

F02 und F03: Implementierung abgeschlossen, gezielte Tests bestätigt.
Keine weitere pauschale Paketprüfung; konkrete neue Regressionen
beheben. F04 ist der nächste Implementierungsschritt. Vollständiges
Projektgate auf dem Folgecommit noch ausstehend; finale Abnahme und
Kampfvergleich erfolgen gemäß Phasenentscheidung nach F08. Die
Abnahme-Checkboxen bleiben bis dahin offen. Keine Merge-Freigabe.

### F06/F08 – gezielter Abschlussblock, 02.12.2026

Nutzer hat F06 und F08 vor F04/F05/F07 priorisiert. Vollständiges
Gate `46761118675` auf `5030dc85`: Prettier, Lint, Typecheck,
Dependencies und Persistence bestanden, 411/420 Tests grün. Browser
Restart `46761118849` grün. Konkrete F06/F08-Befunde:

- F06: `ship-runtime.ts` filterte gültige Mine-/Traktor-Komponenten
  aus dem Kampagnen-Loadout, obwohl PvP sie berücksichtigt. Beide
  Komponententypen erhalten; Tierprüfung bleibt unverändert. Gemeinsame
  Maximalwerte von Hülle und Schild in vorhandenem `ship-stats.ts`
  statt doppelter identischer Formel in Runtime und Combat-Profil.
  Beschädigter NPC übergibt neben Rest-HP die kanonische Maximalhülle.
  Keine neue Balanceformel; bestehende Rack-Stückzahlen bleiben
  unverändert. Test nutzt reale Loadouts, die tatsächlichen Profil-
  Aufrufer und den nativen Combat-Konstruktor.
- F08: die beiden alten Rendering-Quelltextassertions erwarteten
  entfernte Geschwindigkeits-Ersatzglows und alte Renderer-Methoden.
  Produktionsadapter mit aufgezeichneten Exhaust-/Glow-/RCS-Calls
  getestet: ziviler NPC, Spieler und Kampf mit identischem Schub,
  beide Hardpoint-Layer, Boost, Drift und Gegenschub. Bestehende
  Beam-, Sprite- und Effektprüfungen bleiben. Idle-Vertrag folgt dem
  gemeinsamen Störungsregler, dessen dynamischer Test bereits grün war.
- F06/F07-Grenze: Feld-World-Law-Fixtures lieferten unvollständige
  LocalSpaceSnapshots ohne den vorgeschriebenen Shield-State.
  Fixtures enthalten nun aktiven und leeren Schild; kein stiller
  Produktionsfallback, kein neuer State-Owner. Player-Combat-Condition
  wird bereits durch servicedPlayerCombatant übernommen.
- F03/F07-Nachweis: bewegte Blocker dynamisch mit dem tatsächlichen
  Integrator geprüft statt altem if/continue-String. GC-87-Debris-Test
  prüft den realen, reziprok verschobenen Drone/Rock-Abstand und
  Gegenimpuls statt der alten starren Drone-Position.

Andere bekannte rote Tests: `combat-ram-approach-replay` (F05),
`combat-visible-collider` (F03/F07 physische vs visuelle Radien),
`career-field-world-session` und `career-local-miner-checkpoint`
(F07 Restore/Fixture). Diese bleiben konkrete Arbeitspunkte, kein
erneutes pauschales F02/F03-Audit. F06/F08-Korrekturblock integriert,
CI für die neuen Änderungen steht aus. Keine historischen Replay-
Hashes geändert, kein Merge. Kein lokaler Checkout verfügbar.

### F06/F08 – Implementierungsabschluss nach CI 46766412561

Head `1dfa2040`, Main-Basis `64211ddb`: reguläres Gate am
Prettier-Schritt gestoppt (zwei Testdateien). Exakten CI-Formatpatch
übernommen. Nach Formatierung bestanden Prettier, ESLint, TypeScript,
Dependency-/Persistence-Gates und alle 43 gezielten Tests. Darunter
Campaign/Duel-Profilparität, Campaign-Preset-Parität, Beam-/RCS-
Renderadapter, lokale Darstellung, Mk3-Drohne und World-Law-Integration.
F02/F03-Regressionsprüfungen ebenfalls grün. Browser-Build und echter
Save/Reload im Run `46766412605` bestanden. Historische Replay-
Abweichungen werden wie vereinbart protokolliert, alle funktionalen
Assertions bleiben aktiv.

F06 und F08: Implementierung abgeschlossen, gezielte Tests bestätigt.
Keine weiteren pauschalen Paketprüfungen. Nächster Schritt F04; danach
F05 und F07. Die vier zuletzt konkret offenen Fehler aus dem vollen
Gate `46761118675` (Ramm-Anlauf, Collider-Radien, zwei Restore-Fälle)
bleiben zugeordnet. Vollständiges Projektgate auf dem Folgecommit
noch ausstehend; Gesamtabnahme und Main-Vergleich nach Abschluss
der Implementierung. Kein Merge.

### F04 – gemeinsame Routenprüfung und Fortschritt, 02.12.2026

Ausgangsstand `830e445c`, Main `64211ddb`, Browser-Restart
`46818444762` grün; Quality Gate `46818444757` beim Beginn bis
Prettier, Lint, Typecheck, Dependency- und Persistence-Gate grün,
volle Suite noch laufend. Kein spekulativer Fix eines nicht
verfügbaren CI-Fehlerlogs.

Konkrete F04-Lücken im bereits vorhandenen gemeinsamen Planer:
Combat und Route-Lifecycle berechneten die aktuelle/projizierte
Blockierung getrennt. Der Point-Planer ersetzte bei Prognose die
aktuelle Geometrie, wodurch eine scheinbar freie direkte Route
später im Lifecycle abgelehnt wurde. Der Grid-Fallback ersetzte
Grid-Endpunkte durch reale Ziele ohne abschließende Segment- und
Bounds-Prüfung. Spieler/NPC-Autopilot nutzte Solltempo für die
Wegpunkt-Capture, Combat die tatsächliche Geschwindigkeit; zivile
Speed-Adapter können außerdem signierte Längsgeschwindigkeit liefern.
Stationäre Verkehrsprüfung übersah Hindernisse ohne Velocity-Feld.

Korrekturen: `fieldRouteLegClear` in vorhandener Core-Geometrie
für Combat, Lifecycle und stationären Review; tatsächliche und
prognostizierte Hindernispositionen im selben bestehenden Suchgraphen,
keine zweite Route. Flanken-/Grid-Segmentcheck nutzt dieselbe
Kontaktgeometrie (physische Trennung bei bestehender Überlappung
erlaubt). Grid-Ergebnis muss vor Rückgabe sämtliche Segmente und
Bounds erfüllen; reduzierte Sicherheitsmarge bleibt der bestehende
explizite Compromised-Vertrag, keine neue ungeprüfte Gerade.
`routePhysicalSpeed` für identische Capture-Eingaben im Lifecycle
und Autopilot. Bremsprognoseformel im Core aus PvP übernommen.
Verkehrsvorfahrt und Crew-Sensor-Reaktion bleiben Auftragspolitik.

Produktionspfade: Kampf/Fleet/Kampagne `combatRouteHeading` →
`fieldRouteTarget`; NPCs/Patrol/Drone `moveFieldShip` →
`fieldRouteTarget` und `advanceAutopilotRoute`; zivile Spieler
Mining/Salvage `reviewFieldTrafficRoute` → `fieldRouteTarget`
bei Neuplanung, `advanceAutopilotRoute` bei Ausführung; Erstplanung
und Arbeitszielauswahl bleiben `planPointRoute`/
`planWorkApproachRoute`. Kein Umbau der Sternkarten-Navigation.

Neue Regressionen: aktuell blockierter, prognostisch freier Kurs
muss als echte sichere Umfahrung geplant werden, identische
Lifecycle-/Planner-Punkte, Rückwärts-/Quergeschwindigkeits-Capture,
stationärer Blocker ohne Vektor. Zusätzliche komplette Escape-,
Traffic-, und Salvage-Tests in CI-Diagnose. Verbleibend: konkrete
zivile Review-/Retry- und Bewegungsprognose-Policies im bestehenden
Lifecycle weiter zusammenführen und Testresultate auswerten.
Neue CI ausstehend; F04 nicht als abgeschlossen markiert.
Historische Hashes unverändert, kein Merge.

F04-Fortsetzung: ziviler NPC-Router übernimmt dieselbe physische
Bremsprognose aus PvP (aktuelle XY-Geschwindigkeit, tatsächliche
Beschleunigung, 0,4–3 s). Registrierte Verkehrsschiffe behalten
Vorfahrt/Swept-Step-Policy; ein Fels oder ein feindlicher Pursuer
ohne Traffic-Intent wird vorausprojiziert. Keine zusätzliche
Flugsteuerung oder separates Suchverfahren. Der Player-Review
adaptiert jetzt seine vorhandene Route und ihren Index an denselben
Lifecycle statt eines eigenen Stationary-Blocker-Prüfers. Bewegte
Hindernisse behalten Sensor-/Verkehrs-Reaktionspolicy; blockierte
Arbeitsziele behalten die bisherige Wartepolicy. Der Lifecycle
entscheidet Bounds, Blockierung und Replan; der Autopilot besitzt
die Fortschrittsänderung der Spielerroute. Tests: realer NPC
plant einen vorher noch freien Kurs bei vorhergesagtem
Felsdurchgang um; Player behält gültige Route unverändert und
repariert out-of-bounds gespeicherte Wegpunkte.

F04-Implementierung in den beiden Änderungsblöcken integriert,
nicht verifiziert. Der Vorgänger-Gate `46818444757` wurde durch
neuen Push nach grünen statischen Checks im vollen Testlauf
abgebrochen. Neues Gate erforderlich; keine unbestätigte
Fertigmeldung. Auswertung der Escape-/Traffic-/Work-Regressionen
und konkrete Fehlerkorrektur als nächster Schritt. Kein Merge.

### F04 – gezielte CI-Nachweise, 02.12.2026

Head `8df698ef`, Quality Gate `46819813441`: Prettier stoppte
am regulären Gate; exakten Format-Patch für sieben Dateien
übernommen. Nach Formatierung: statische Gates grün,
47 gezielte Tests grün, ein veralteter Quelltext-Guard rot
(`combat-asteroid-ai-impact-regression`, erwartete den abgelösten
Aufruf circleRouteLegClear statt fieldRouteLegClear). Guard auf
bestehenden gemeinsamen Aufruf aktualisiert, keine Verhaltensassertion
entfernt. Die dynamischen Routenparitäts-, Forecast-, Traffic-,
NPC-Mining-/Salvage-, Gate- und vollständigen Escape-Regressionen
bestanden, einschließlich der sechs prozeduralen Fluchtfelder und
Pursuer-Clearance. Browser-Start/Save/Reload `46819813496` grün.
F04-Implementierung abgeschlossen, dynamische gezielte Nachweise
bestätigt. Vollständiges Gate auf Folgecommit ausstehend; nächste
Implementierung F05, danach F07. Historische Replay-Abweichungen
bleiben im vereinbarten Vergleichsblock. Kein Merge.

### F05 – gemeinsame Manöverabsicht und Übergänge, 02.12.2026

Ausgangshead `7372cc55`, Main `64211ddb`. F04-Diagnose
`46819813441` mit 47/48 gezielten Tests (ein alter String-Guard,
korrigiert). Neues Gate `46820672904` vor Beginn statisch grün,
Gesamttests noch laufend. Der frühere volle Run `46761118675`
meldete konkret in `combat-ram-approach-replay.test.cjs:164`
"both stalled charges re-stage". Keine historische Replay-Hash-
Änderung und keine neue Balanceannahme.

F05-Produktionspfade: PvP `createStrategicCombatService` →
`tickStrategicCombat` → `moveCombatant`; FleetCombat treibt
dieselben nativen Services mit eindeutigen Actor-Drivern, Kampagne
nutzt CareerFleetEncounter und dieselben Services. Manöverwahl
`chooseCombatFlightIntent`, Strategieplanung, Waffenposture,
Boost, Mine, Traktor und Enterentscheidung bleiben native Pfade.

Konkrete Korrekturen:

- Ein gemeinsamer `resetCombatManeuverPlan` ersetzt duplizierte
  Resetlisten beim Taktikbefehl und Fleet-Retarget. Ebenfalls bei
  Übergabe des vorhandenen Angreifers an neuen Fleet-Driver,
  Rückkehr aus Boarding und AI-Fight/Flee-Übergang. Alte Ramm-/
  Pass-/Routen- und gegnerbezogene Fortschrittsbindung verfällt;
  Pose, Schaden, Boost-Ladung und Waffencooldowns bleiben live.
- Ramm-Retry bleibt unter 160 m als bestehender Ansatz zulässig,
  unter unveränderten Risiko-/Gesundheitsregeln. Der Flanken-
  Controller darf während der vorgesehenen Ausrichtungszeit
  nicht wieder auf Impact schalten. Kein alternativer Ramm-
  Integrator oder neue Schadens-/Boostformel.
- Die Routenwahl übernimmt nun das tatsächliche Abfangziel
  der bisherigen Pursuit-/Intercept-Formel. Seitliche
  Intercept-/Orbitabsichten behalten ihre Richtung, statt
  unabhängig davon zur aktuellen Gegnerposition geroutet zu
  werden. Der gebundene Pass und Rammziel behalten Vorrang;
  bei Kollisions-Evasion wird der neue Richtungswunsch geroutet.
  Keine neuen Waffen-, Range- oder KI-Balanceparameter.

Tests: erzwungene nahe Retry-Realignment und erneuter Impact,
tatsächlicher Intent→Router-Datentransfer für Abfangen/Orbit/
Annäherung, nativer Fleet-Retarget und manueller Taktikbefehl
mit unveränderter physischer Geschwindigkeit und Boost-Ladung.
Ramm-Replay protokolliert jetzt alle drei Messszenarien vor
Assertions, damit ein früher Fehler spätere Werte nicht verbirgt.
Alle bisherigen Replay-Verhaltensassertions bleiben aktiv.
Gezielte CI-Auswahl um F05-/Fleet-/Dense-Field-Tests ergänzt.
F05 integriert, noch nicht testbestätigt; genaue Ramm-Replay-
Ergebnisse und ggf. konkreter Restfix stehen aus. Keine
Kampfqualitäts-Neuabstimmung vor Abschluss F07. Kein Merge.

### F05 – Replay-Vertrag und CI-Korrektur, 02.12.2026

Head `84f9ff34`, Gate `46821622026`: regulär Prettier rot
(fehlende Leerzeile in dieser Dokumentation); exakten Patch
übernommen. Nach Formatierung statische Gates grün, 55/56
gezielte Tests grün. Neue Manöver-/Fleet-/Retry-Tests und
Dense-Field-Interception bestanden. Einziger roter gezielter
Test: `combat-ram-approach-replay.test.cjs:167`, bisheriger
Vertrag verlangt zwingend Retry-Frames auch bei tatsächlichem
Kontakt und frischem Angriff. Gemessene Werte des alten Vertrags:

| Szenario      | Anläufe A/B | Kontakte | Retry-Frames A/B | Stillstand A/B (s) | Felskontaktframes |
| ------------- | ----------- | -------- | ---------------- | ------------------ | ----------------- |
| Beidseitig    | 2/2         | 2        | 0/0              | 9.20/9.20          | 0                 |
| Bewegtes Ziel | 2/0         | 3        | 0/0              | 11.52/11.52        | 0                 |
| Hindernis     | 6/0         | 5        | 90/0             | 15.92/15.92        | 0                 |

Alle Frames gültig, Hindernisfall mindestens 22,70 m
Abstand zur Felsoberfläche. Kontaktzahl umfasst auch
nicht aktiv gerammte Kollisionen: Quotient heißt daher
contactsPerAttempt, nicht Trefferwahrscheinlichkeit.
Replay-Vertrag prüft nun frische Anläufe, physische Kontakte,
maximal 8,08 s zusammenhängenden Stillstand in Impact,
weiterhin weniger als 20 s gesamten Nahbereichsstillstand,
Felsfreiheit und echte Retry-Frames im blockierten Szenario.
Der separate erzwungene Retry-Test prüft Abbruch,
Seitenwechsel, Ausrichtungszeit und erneute Impact-Phase.
Keine Produktionsphysik geändert; keine alten Hashes
geändert. Folge-CI für erweiterten Testvertrag erforderlich.
Kein Merge, F07 erst nach konkreter F05-Testbestätigung.

### F05 – Implementierungsabschluss nach CI 46822571977

Head `9b15acad`: reguläres Gate nur am Prettier-Schritt gestoppt.
Exakten Format-Patch für den Ramm-Replay-Test übernommen.
Nach Formatierung alle 56 gezielten Tests einschließlich des
korrigierten Ramm-Replays bestanden; Dependency-Gate mit 695
Modulen ohne Zyklen oder Layer-Verstöße bestanden. Browser-Build
und realer Save/Reload im Run `46822571950` grün.
Längster zusammenhängender Stillstand in Impact: bilateral 0,40 s,
bewegtes Ziel 0 s, Hindernis 1,20 s; Grenze 8,08 s. Alle drei
Szenarien erfüllen die Kontakt-, Wiederanlauf- und Sicherheits-
assertions. Dense-Field-Interception ebenfalls grün.
F05-Implementierung abgeschlossen, gezielte Tests bestätigt.
Keine weitere pauschale Paketprüfung. Nächster Schritt F07.
Gesamtes Projektgate auf Folgecommit und abschließender Main-
Vergleich bleiben ausstehend. Kein Merge.

### F07 – Feldübergänge und Persistenz, 02.12.2026

Ausgangshead `c62f66e`, Main `64211ddb`, F05 gezielte
56/56 bestätigt. Gate `46823514361` beim Beginn bis
Prettier, Lint, Typecheck und Dependencies grün, Persistence-
Gate rot; Diagnose noch laufend. Kein spekulativer Fix
dieses neuen Gate-Fehlers ohne Log. Älterer Volltest
`46761118675` meldete Restore bei entfernten Asteroiden
und unvollständiges Miner-Physics-Fixture sowie
abweichenden Visible-Collider-Test.

Erster F07-Block: Mining und aktive/hintergründige
Salvage-Controller schrieben Verkehrsimpulse bisher in
isolierte Combat-Beobachter-Snapshots. Jetzt eine vorhandene
Engagement-Owner-Schnittstelle syncFieldCombatTraffic:
gleicher physischer Sync-Adapter schreibt auf getArena()
des zuständigen nativen Feldencounters, invalidiert
Snapshot-Revision. Keine neue Kampf- oder Feldkopie.
Auch Mining-Kampfwracks werden berücksichtigt.
Checkpoint-Refresh akzeptiert die gespeicherte Survivor-
Roster als Teilmenge der ursprünglichen Asteroiden; unbekannte
und doppelte IDs bleiben Fehler, fehlende Legacy-Liste
behält bisheriges Verhalten. Bereits extrahierte Chunks
werden weiterhin vor der Roster-Reduktion gegen Original-
Ressourcen geprüft. Tests für Teilmenge, leeres Feld,
unbekannte und doppelte IDs. Miner-Fixture erhält die
erforderliche Physik. Visible-Collider-Assertion unterscheidet
natürliche Kontur (Zeichenradius) und physisches Salvage-Disk-
Profil statt beide mit visueller Größe gleichzusetzen.

Erster Block integriert; weitere konkrete F07-Arbeiten:
Actor-Tick-Claims, physische Body-Referenzen an den
Übergängen, Kontaktsnapshot bei Schildbruch, Tests der
Live-Owner-Schnittstelle und vollständiger Gate-Nachweis.
F07 bleibt offen. Kein Merge.

F07-Fortsetzung: konkretes Persistence-Gate-Log
`143262802743` meldete ausschließlich fehlende Owner-
Klassifizierung von `combat-maneuver-state.ts`.
Bestehendes Register und Impact-Review aktualisiert,
keine Schemaänderung. Feld-Step beansprucht zusätzlich
Actor-ID, Rammimpuls und Grapple je physischer Phase;
lokaler Fleet-Frame nutzt dieselben Ansprüche ohne
Campaign-World. Normale Bewegungs-/Waffenticks filtern
bereits beanspruchte Actor-IDs. Kontaktgeometrie wird vor
Ramm-Schaden erfasst, damit ein durch Schaden entladener
Schild den vorher bereits realen Kontakt nicht verschwinden
lässt. Die gemeinsame Impulsformel bleibt unverändert.
Mining-/Salvage-Adapter können originale LocalAsteroid-
Referenzen binden; der native Combat-Adapter nutzt diese
statt eines neuen physischen Objekts pro Aufruf. Bindung
ist transient; nach zivilem Roster-Refresh erfolgt Rebind
über Live-Owner, Beobachter-Snapshots bleiben kopiert.
Mining-Wrack-Cache wird nach Pose-/Spin-Übergabe
invalidiert, damit kein alter Zustand zurückgeschrieben
wird. Tests für die reale Mining-Body-Identität, Drift,
Impulsübernahme, einmaligen Tick und Schildbruch-Kontakt.
Weitere Verifikation der tatsächlichen Übergänge und
CI-Nachweise erforderlich; F07 noch nicht abgeschlossen.

### F07 – CI-Korrekturen nach Run 46824671636

Head `09f847b1`: Browser-Build und echter Save/Reload im Run
`46824671614` grün. Reguläres Gate am Prettier-Schritt gestoppt;
exakte Formatkorrekturen für sieben Dateien übernommen. Diagnose:
TypeScript, Dependencies und Persistence-Gate grün. 60/62 gezielte
Tests bestanden, einschließlich Live-Body-Identität, Actor-Claims,
Schildbruch-Kontakt, Miner-Checkpoint und Collider-Radien.
ESLint meldete einen Shadowing-Namen im neuen Restore-Test.
Architekturtest meldete 502 Zeilen in game-controller.ts; die zwei
Feld-Callbacks gehören fachlich in die bereits vorhandenen
salvageCombatWreckSyncOptions der Feldbrücke und wurden dorthin
verschoben (keine zusätzliche Callback-Implementierung).
Restore-Test scheiterte am Objektprototyp beim Vergleich des
normalisierten Checkpoints mit JSON.parse. Vergleich erfolgt nun
auf beiden Seiten im tatsächlichen JSON-Format, sämtliche Werte
und Survivor-IDs bleiben strikt geprüft. Keine Testgrenze gelockert.
Die neuen Änderungen und die restlichen Restore-Assertions müssen
noch durch die CI bestätigt werden. F07 bleibt bis dahin offen.
Kein Merge, keine historischen Hashes geändert.

### F07 – vollständiges Gate 46825694253, 02.12.2026

Head `9f44ab84`: Prettier, Lint, TypeScript, Dependencies und
Persistence grün; vollständige Tests 418/420, gezielte Tests 62/62.
Browser-Build und echter Save/Reload im Run `46825694268` grün.
Zwei neu sichtbar gewordene Volltest-Fehler konkret korrigiert:

- `spatial-combat.test.cjs:153`: Arena-Blocker ohne asteroidischen
  Live-Body wurden nur als Navigationshindernis behandelt. Der
  gemeinsame Shield-/Hull-Kontaktlöser erhält für solche festen
  Blocker eine flüchtige immovable Kontaktbeschreibung. Bereits
  vorhandene Body-IDs, entfernte IDs und ship:-Verkehr werden
  ausgeschlossen, kein zusätzlicher Impuls oder zweiter Integrator.
  Test für aktiven Schild und Hülle, unveränderte Blockerposition,
  auswärts gerichtete Geschwindigkeit. Bestehende 500-Step-
  Simulationsassertion bleibt unverändert.
- `ship-runtime-phase-2b.test.cjs:63`: F06 erhält das tatsächlich
  installierte Starter-Traktormodul. Baseline 27 statt 22 Power;
  Vergleich mit identischem Loadout ohne Traktor prüft weiterhin
  exakt 22 und fünf zusätzliche Power. Keine Änderung von Energie-
  formeln oder Komponentenwerten.

Alle F07-spezifischen Regressionen auf 9f44ab84 bestanden.
Neue Gesamt-CI muss die zwei konkreten Volltest-Fixes bestätigen;
keine weitere pauschale Paketprüfung oder historischen Hash-Änderung.
Kein Merge. Anschließend vereinbarter Main-Vergleich.

### F09 – Konsolidierung, 02.12.2026

Der gemeinsame Point-Planner nutzt den begrenzten Sichtgraphen aus
`field-patrol-route.ts` bereits für alle Aufträge als Suchfallback.
Dieser Algorithmus bleibt erhalten; er ist keine modusspezifische
Parallelimplementierung. Der wirkungslose Grid-/Patrol-Parameter
wird aus dem Lifecycle, Worker-Router und den bekannten Aufrufern
entfernt. Testaufrufe werden nur an die Signatur angepasst.
Keine Änderung an Flugphysik, Suchreihenfolge oder Testassertions.
Lokaler Checkout wegen DNS-Fehler nicht verfügbar; CI-Nachweis offen.
F09 bleibt offen: repositoryweite Aufrufer- und Redundanzprüfung,
weitere konkrete Konsolidierung und abschließende Codebilanz fehlen.
Kein Merge.

F09 weiterer Bereinigungsstand: gemeinsame Positionsintegration für Schub
und Drift mit unveränderter Randreaktion, kanonische Winkelmathematik,
gemeinsame Initialisierung der physischen Pose (vorzeichenbehaftete
Spieleranzeige bleibt erhalten), gemeinsame Combat-Kontaktmasse und
Wiederverwendung der Kontaktgeometrie im Paarlauf. CI ausstehend.
Die vollständige repositoryweite Bereinigung und finale Abnahme bleiben offen.

F09 Zustandsübergaben: gemeinsame Übernahme der Manöverwerte für
Mining-Spieler, Salvage-Spieler, NPCs und Drohnen; unveränderte
Fallback-Regeln bei fehlenden Werten. Feldverkehr und Combat verwenden
nun dieselbe Veröffentlichung der Asteroidenbewegung. Die Besitzer der
Simulation und die Save-Schemata bleiben unverändert. CI ausstehend.
Repositoryweite Totcodeanalyse und finale Vergleichsbilanz bleiben offen.

### F09 – Abschluss der konkret identifizierten Bereinigungen

Die drei vorherigen F09-Commits sind mit Quality Gate 46836594582
und Browser-Restart 46836594606 bestätigt. Letzte Alt-Schnittstellen
entfernt: wirkungsloses searchOrder, Tractor-Kompatibilitätswrapper,
Winkelwrapper sowie ehemalige lokale Geschwindigkeitsprojektionen,
Komponenten-Setter und Velocity-Reset. Die fachlichen Adapter für
Handoffs, Verkehrspriorität und Snapshot-/Save-Übergaben bleiben erhalten.
Der PR-Diff vor diesem letzten Block ergibt +794 Produktionszeilen
gegenüber Main (vor F09 +839); dieser Block entfernt weitere 51 Zeilen.
Der CI-Nachweis dieses Blocks steht aus. Die Aufruferprüfung stützt sich
auf den PR-Diff und gezielte Quelltexte; die vollständige repositoryweite
Suche war durch das Werkzeuglimit nicht möglich. Die bestehenden TypeScript-
und Verhaltenstests bleiben unverändert. Kein Merge. Nach grünem Gate
folgt der vereinbarte Main-Verhaltensvergleich, keine erneute pauschale
F09-Prüfschleife; konkrete Fehler werden bei Bedarf korrigiert.

### PvP-Verhaltenskorrekturen – erster gezielter Block, 02.12.2026

Main-Referenz und manueller Spieltest: unproduktiver Kreisflug, statischer
Schusswechsel und beeinträchtigte Angriffspassagen. CI 46840173273 meldet
bei drei Front/Breitseite-Replays eine erste echte Bewegungsabweichung
nach ca. 5,8 bzw. 15,7 s; sechs andere Duelle sind im gemeinsamen
80-s-Präfix bis auf Schubtelemetrie identisch. Die taktische Warnschwelle
war an den aktiven Schild statt die bisherige Hülle gekoppelt.

Gezielte Änderungen: taktische Hüllenvorhersage wie Main, unveränderte
physische Schildkontakte; optionale alternative taktische Ziele im
bestehenden gemeinsamen Router (keine zweite Suche), abgeschlossene
Alternativen werden nicht zu permanenten Haltepunkten; Waffenausrichtung
bei gültiger Ausweichroute wieder wie Main; bei geänderter Waffenposition
wird ausschließlich der alte Manöverplan verworfen. Waffenbewertung,
12-m-Zielaktualisierung, Rammregeln und Flugphysik bleiben unverändert.
Die bestehende Mindestdistanz max(155 m, 0.62 * Sollkampfdistanz) gilt
weiterhin für normale Annäherung außerhalb priorisierter Passagen,
Flucht-, Verfolgungs- und Rammmanöver. Kein künstlicher Distanzzwang.
Keine neuen persistenten Felder. F09: 418/420 Tests auf 76c60e57;
die beiden nachweislich entfernten Test-Schnittstellen werden durch
Prüfungen derselben kanonischen Funktionen ersetzt, keine schwächeren
Assertions. Neue gezielte Regressionstests; lokaler Preflight nicht
verfügbar, CI und erneuter Gefechtsvergleich ausstehend. Kein Merge.

### PvP – Waffenposition und Nahkontakt, 02.12.2026

Manueller Screenshot: beide Schilde leer, beide Antriebe intakt, beide
3 m/s, beide Frontalangriff, keine Seitenwaffe abgefeuert. Der bisherige
permanente Traktor-Lock allein durch Ausrüstung und Reichweite wird
auf Fluchtinterdiktion begrenzt; Anzeige und Schub nutzen dieselbe Regel.
Taktische Einzelimpulse und der separate echte Grapple bleiben erhalten.
Nicht trennende Nahkontakte unter 155 m beenden eine reguläre Passage;
Rammen, Flucht und Verfolgung behalten ihre fachliche Priorität.
Schildverlust-Erfassung umfasst den ganzen Kampftick einschließlich
Kontakt und Asteroidenwurf. Keine neue Flugphysik oder persistente Felder.
CI 46846775413: 9/9 freie Duelle im 80-s-Präfix gleich; konkrete
Prettier-Diffs, zwei Complexity-Verstöße und überholte Corsair-Assertion
zur nun ausdrücklich erlaubten Breitseite korrigiert. Sicherheitsassertion
für ungesicherte Route bleibt streng. Neue Tests noch nicht ausgeführt.

Waffenstrategie: gemeinsame universelle Waffen tragen weiter zur Reichweiten-
und Feuerkraftbewertung bei; zwischen mehreren festen Ausrichtungen wird
nur die richtungsabhängige Mehrwirkung mit der Drehzeit und Wechselhysterese
bewertet. Wechsel der gegnerischen Schadensschicht erzwingt sofortige
Neubewertung ohne alte Hysterese; gleiches Plan- und Routenmodell bleibt.
Bei ausbleibendem tatsächlichem Abschuss der bevorzugten festen Waffen
(nach mindestens 12 s und Nachladezeit + 4 s) wird der Manöverplan bei der
regulären Review erneuert, auch wenn Universalwaffen Schaden verursachen.
Breitseite darf innerhalb ihrer nutzbaren Waffenreichweite ausrichten,
ohne auf ein zusätzliches reach_range-Phasenflag zu warten. Distanzgewinn
unter dem bestehenden Mindestabstand bleibt aktiv. Zwei optionale Felder
im vorhandenen CombatStrategyPlan, bestehender JSON-Checkpoint übernimmt
sie; keine zweite Zustandsautorität. Test mit Flux/Autocannon/HE und
Rail/Ion-Gegenkonfiguration, tatsächliche Abschüsse werden geprüft.
Die auf dem Screenshot abgeschnittenen Waffenstufen werden als Mk I
modelliert; kein Anspruch auf identische Arena oder Seed. CI ausstehend.

### Traktorvisualisierung, 02.12.2026

Effektpriorität: kind tractor vor family pulse_laser. Einheitlicher schmaler
Türkisstrahl mit gerichteten Impulsen für Abwehr/Abfangen, aktive
Fluchtinterdiktion, Greifhakenunterstützung, Objektwurf und Boost-Anker.
Pulse folgen im Snapshot den beteiligten Schiffen; Dauerverbindungen
werden ausschließlich aus dem realen Lock bzw. dem von der gemeinsamen
Flugphysik ausgewählten Anker projiziert. Der Boost-Anker ist eine
transiente WeakMap-Beobachtung des letzten Schubkommandos, keine neue
persistente Autorität. Snapshot-only Beam-IDs sind negativ und verändern
weder die RNG noch Waffenzähler oder Schaden. Bestehende gemeinsame
PvP/Fleet/Field-Renderer konsumieren dieselben Beam-Snapshots.
Keine Änderung an Schadenswerten, Flugkraft oder Traktorausrüstung.
Neue Tests für Typ-Priorität, Ablauf und Lock-Lebensdauer. Vorherige CI
46852017323 war noch rot (Formatierung und Complexity); neuer visueller
Block nicht lokal ausführbar. Kein Merge, CI-Verifikation ausstehend.

### Bewaffnungsbalance und Effektzuordnung, 02.12.2026

Benutzerentscheidung: universelle Waffen werden schwere Unterstützungswaffen
mit langen Cooldowns, feste Waffen liefern häufiger die Dauerfeuerkraft.
Mk I: Pulse 3 s/15+15, Ion Laser 5 s/30+1, Guided 5 s/15+24,
HE 6 s/2+35, Flux 1 s, Plasma 1.2 s, Ion Cannon 1.5 s, Autocannon 0.8 s;
Railgun 7.2 s und Front Repeater 0.2 s bleiben unverändert. Schadenswerte
sind Schild+Hülle. Bestehende Tier-Progression und Crew-Faktoren bleiben;
nominale Katalogwerte der verstärkten Familien proportional mitgeführt.
Keine zusätzliche Änderung der Feuerleitung oder Navigation in diesem Block.
Alle zehn Waffenfamilien auf Beam-, Projektil-, Tracer- und Impact-Dispatch
geprüft. Ion Laser und Ion Cannon teilen absichtlich den gewählten Ion-Impact.
Konkreter Darstellungsfehler: Autocannon zeichnete Tracer auf die aktuelle
Gegnerposition, selbst bei Vorhalt/Fehlschuss. Der Snapshot verwendet nun
den tatsächlichen Start-Zielpunkt des ballistischen Abschusses, ohne die
physische Flugrichtung oder den Schaden zu ändern. Legacy-Fallback bleibt.
Tests ergänzen die vereinbarten Mk-I-Werte und den Visual-Endpoint-Vertrag.
Vorherige CI 46854063794: Browser grün, Quality rot (Formatierung, Complexity).
Keine grüne Bestätigung für diesen Block, kein Merge.

### Allgemeine Feldnavigation – manueller Fleet-Test, 02.12.2026

Benutzer meldet festhängende/wechselnde freie Piraten UND nicht ankommenden
Spieler; nicht auf Piraten oder Kampf beschränkt. Quellcodebefunde:
Autopilot verwirft bei gesperrter Translation auch seine Drehung;
Recovery kannte nur Schiffsblocker, leere Spielerrouten übersprangen sie;
Patrouillenschleife rief bis zu acht physische Schritte pro Tick auf;
Kampf-Cover konnte einen validierten Wegpunkt übersteuern.
Änderungen in gemeinsamem Autopilot und bestehendem Traffic-Recovery:
Drehung bleibt erhalten, solid recovery nach 3 s, gebundener sicherer
Ausweichpunkt mit Feldgrenzen, Abschluss explizit, ursprünglicher Auftrag
bleibt bei leeren Routen erhalten (Mining und Salvage). NPC moveFieldShip
nutzt identische Recovery; Kampfadapter delegiert blockierte/stehende
Routen an denselben Controller. Keine zweite physische Integration.
Patrouille hält einen Zielpunkt und führt höchstens einen Flugschritt aus;
Waffenausrichtung und Taktikregeln bleiben unverändert. Neue Tests für
Abdrehen bei Kontakt und Recovery an Festkörpern. Der genaue Screenshot-
Seed ist unbekannt; integrierte Wiederholung und CI noch offen. Vorherige
Quality-Gate 46856995718 rot (Formatierung/Complexity), Browser smoke grün.

Ergänzung: freier Pirat blieb auch dann stehen, wenn kein Ziel existierte
oder onIntercept false lieferte. Beide Fälle delegieren jetzt an dieselbe
Patrouillen-Zielpolitik wie freie bewaffnete NPCs; Zielregion statt exakt
blockierbarem Mittelpunkt, gespeichertes RouteState bleibt einzige
Routenautorität. Keine separate Piratenbewegung. Recovery-Translation
beachtet auch beim Spieler ihre tatsächlichen Festkörper. Test für
abgelehnten Kampfbeginn ohne dauerhaften Stillstand hinzugefügt.

### CI-Korrektur, 02.12.2026

Quality 46860264584 / Job 143387479483: acht Prettier-Dateien, sieben
ESLint-Fehler, fünf fehlgeschlagene Diagnosetests. Typecheck, Dependency-
und Persistence-Gates sowie Browser-Smoke grün. Ramm-Replay: vorher
3 Kontakte bei Hindernis, neu 0 in 64 s; Recovery darf keine gültige
Route oder den expliziten Ramm-Retry verdrängen. Reload: Remote Miner 1
Position nach Handoffs divergiert; Recovery-Timer und Ausweichpunkt werden
als optionaler JSON-Zustand am vorhandenen physischen Actor gespeichert,
statt nur in einer WeakMap. Festkörper-Recovery nur bei niedriger Fahrt.
Patrouillenzielpolitik aus übergroßem Service in vorhandenes Flight-Modul
extrahiert. Zwei source-level Assertions auf neue Wegpunktpriorität
aktualisiert; physische Replay-/Reload-Assertions unverändert.
CI-Verifikation ausstehend; keine lokale GitHub-Verbindung (DNS).

CI 46864990483 / Job 143403885517: Prettier, ESLint, TypeScript,
Dependency-/Persistence-Gates und Browser-Smoke bestanden; 419/420 Tests
bestanden. Einziger Fehler: combat-damage-migration-baseline erwartete
noch die alten Schadenswerte. Die expliziten Referenzwerte der vier
freigegebenen Unterstützungswaffen (Pulse Laser, Guided Missile, Ion Laser,
HE Missile) für Mk I–VI an die genehmigte Balance angepasst. Keine Änderung
an Produktionswerten, Testtoleranzen, Minen oder Schadensauflösung.
Vollständiger neuer CI-Lauf und Build noch nicht bestätigt.

### Merge-Vorbereitung, 02.12.2026

Benutzer fordert Merge in main. CI 46866610800 auf c7eacd0: 420/420
Projekttests, Format, Lint, Typecheck, Dependency, Persistence,
Drei-Tage-Wirtschaftssimulation und Build grün; Browser 46866610676 grün.
Die historische Report-Ausnahme meldet sechs abweichende Hashes. Der
Verlaufvergleich in Job 143403885517 zeigt bei den drei kombinierten
Replays zuerst Schubtelemetrie, Strategiemetadaten und Rundungsdifferenzen;
bei neun offenen Duellen zuerst Strategiemetadaten und die freigegebene
Autocannon-CD 1.6 -> 0.8 s mit entsprechendem Strategiescore. Frühere
Vergleiche vor der Balanceänderung: 9/9 offene Duelle im 80-s-Präfix
identisch ohne Schubtelemetrie. Alle dynamischen Assertions und
Determinismuschecks bleiben unverändert. Kein Claim einer erneuten
manuellen Fleet-Abnahme: Screenshot-Seed unbekannt.

Die vorherigen historischen Referenzen bleiben hier archiviert (in der
Reihenfolge kombiniert Seed 7, 19, 1337; dann front vs broadside,
fast vs slow, both front). Neue strikte Referenzen stammen ausschließlich
aus dem grünen CI-Lauf 46866610800, nicht aus geschätzten Werten.

- Combined 7: historisch `d3b828fc26aa241214dec3739a6a80c3b5f7e30bd38c0b2b25fd32d40e65f5f6`; neu `69e413c638eaf40f7e50d766ec8f530acda867abbfe362890b549db9f601e6f0`.
- Combined 19: historisch `1c1b539e3b9f6a03b8951f62305e8fa374d2e82a3e161fde570c448f4dead49f`; neu `829e28ba41d4c4e7667652334ba9f940435731871c6a12b1d72db5c1427cbc17`.
- Combined 1337: historisch `8cfc04d473ddee560c8b954458b9907b9c4e42759f16d189b73c8e88893e11ad`; neu `0a5dee09cfe3930c48c1d399c079780c8bd8eae34c5d2b725f7f38f21bdac922`.
- Front vs broadside: historisch `1b44a6e65a54a478fff6b6edddb6efa69ca789ac949fbaf873f3c46bbfef6265`; neu `de7aa734c570dbc42b4128be72bf24bbde6b806b95e0c5d2e67ed8d8763bfa6b`.
- Fast vs slow: historisch `a23ed5a14cb0c967772abe0ec0b97662286e71c4da20eb5fdbc0428a23f2525a`; neu `d6dde1c3b681df51cf18d0ef319c571f5aeddee54b65847daeb419b172538eb0`.
- Both front: historisch `e9ce59e002b452c36c387b805ac0113279dc6f7eba5f7f4ea9ec067cb6a3f9a5`; neu `b56007db645d6ab615e999422898965dc1f5552487cc77ab099a7b6751371c0e`.

Report-Bypass im Helper und temporärer Workflow-Diagnoseblock entfernt.
Keine Produktionscodeänderung. Neuer strikter CI-Lauf vor Merge zwingend.

### PR #424 – Scan- und Kontaktmigration, 03.12.2026

Stand 311ae42: Quality 47184546597 und Diagnostics 47184546530 melden
424/426 erfolgreiche Tests. Browser-Smoke 47184547529 grün; TypeScript,
Lint und Format ohne Fehler. Zwei source-level Assertions erwarten noch
die vor der Migration vorhandenen direkten Aufrufe bzw. Scan-Literale.
Scan-Dauern, Fortschritt, Ergebnisfreigabe und tatsächlicher Kontakt mit
zusätzlichen Wrackkörpern werden nun auch dynamisch geprüft. Keine
Änderung an historischen Combat-Replays oder Produktionsphysik in dieser
CI-Korrektur. Erneute CI und integrierte Abnahme ausstehend; F02–F08 nicht
aufgrund von Helper-Reuse als abgeschlossen markiert.

### PR #433 – Flottenkorrekturen und Traktor-Lock, 04.12.2026

Die angeforderten Drohnenbefehle verwenden dieselbe Schubintegration wie
andere Schiffe; die omnidirektionale Translation ist ein aus dem Rumpf
abgeleiteter Eingabeparameter. Flotten-Zielkorrektur verwendet die
vorhandenen physischen Actors und ihre Treiber. Traktor-Interdiction
verwendet dieselbe Segment-/Festkörperprüfung wie Kampfwaffen, einschließlich
lebender Asteroidenpositionen. Die Lock-ID liegt beim bestehenden Actor,
nicht beim Renderer oder einer zweiten Physik. Der Reichweitenpuffer
beträgt 10 %; die normale Modulreichweite bleibt Erfassungsschwelle.
CI 47414317168: Format, Lint, TypeScript, Abhängigkeiten und Persistenz
bestanden; 429 Tests bestanden, Feature-Paritätsreview fehlte.
Neue Verhaltens- und Restore-Regressionen sowie endgültige CI-Abnahme
stehen aus. Historische Replay-Referenzen bleiben unverändert.

### Logistikdepots – gemischte lokale Felder, 06.12.2026 (PR #442)

Neue fachliche Anforderung: Depotkontakt in einem der fünf vorhandenen
Duel-Presets. Keine neue Flug- oder Kontaktphysik. Die optionalen
`SalvageField.nativeAsteroids` sind die Originalobjekte aus
`createDuelField` / `generateMiningSpace`; nur die abbaubaren Deposits
werden für reine Depotkulisse entfernt. `salvageFieldPhysicsBodies`
führt sie zusammen mit den bisherigen Wrackkörpern; `advanceFieldBodies`
bleibt der Integrator. Die Projektion zurück auf Wrackdaten betrifft nur
Wrackbesitzer, nicht die bereits autoritativen Asteroiden.
`nativeAsteroidCombatBody` wird sowohl im Mining- als auch im Depotfeld
verwendet, `syncMiningCombatField` reconciliert dieselben nativen Körper.
Der lokale Depot-Painter delegiert an den vorhandenen
`ProceduralSpaceBodyRenderer`. Kein zusätzlicher Kontakt- oder Bewegungstick.
Test: `tests/navigation/logistics-depot-field.test.cjs` prüft die fünf
Seeds, Körperidentität und fehlende zusätzliche Rohstoffe. Der bestehende
Architekturstatus wird nicht geändert. Integrierte CI und visuelle
Abnahme noch ausstehend; lokale NPC-Umschlagbewegungen bleiben offen.

### PR #442 – Depot-Regressionskorrektur

Quality 47665157394 auf d152383a: 435/441 Tests bestanden.
Unveränderte dynamische Körperlisten behalten auch bei zusätzlichen
stationären Kontakten ihre Array-Identität; native Asteroiden bleiben
in derselben autoritativen Körperliste. Keine Änderung der Flugphysik
oder der historischen Replay-Referenzen. Der bestehende Referenztest
bleibt unverändert. Erneute CI und integrierte Abnahme ausstehend.

Diagnostics 47667444772 auf 930b6771: alle sechs zuvor fehlgeschlagenen
Regressionstests sowie die Depot-Tests, TypeScript, Abhängigkeits- und
Persistenzprüfung bestanden. Die Duellauswahl wird ohne Verhaltensänderung
in die vorhandenen Combat-Controls ausgelagert, um die ESLint-Komplexität
des Controllers wieder einzuhalten. Der vollständige Quality Gate bleibt
erforderlich.

### 360-day audit follow-up (PR #443)

The integrated baseline showed full working miners stranded for the entire horizon
and depot visitors without completed collection. A full mining worker may now
enter the local roster for its exit leg rather than being excluded by cargo
capacity. Depot workers use the existing approach-route planner and salvage
station keeping, retaining all collision bodies. An active depot journey or
local visit protects the assigned lease from premature expiry. No teleportation,
extra physics authority, new save schema or price change. Regression tests cover
full-worker admission and concession retention. Horizon diagnostics now include
the actual local route, traffic and combat states. Integrated before/after
validation remains required.

### Inertial route following and lateral legs, 09.12.2026

New requirement: the displayed route must agree with local physical travel.
Identified defects: full-speed intermediate fly-through, early waypoint capture,
fixed geometric rounding and an additional renderer-only rounding pass.
The existing local autopilot derives corner speed limits and braking distance
from the hull's existing acceleration and turn rate. Sharp corners require a
physical stop; short transverse legs can retain the heading and use the
existing RCS translation command. Civilian NPC route advancement remains
owned by the same autopilot. The point planner preserves sharp grid corners;
the renderer draws the actual committed geometry without further smoothing.
No new physics or checkpoint authority. Existing native tactical combat
steering still needs integrated speed/strafe policy and replay validation;
this increment does not claim F01–F09 reacceptance or full combat parity.
Local checkout unavailable (DNS); all tests, formatting and integrated
collision/traffic performance are pending CI and in-game acceptance.

### Selective maneuver choice and tactical detours (PR #464)

User requires lateral maneuvers only where useful. The initial CI on
6d389317 failed ESLint (advanceAutopilotRoute: 110 lines and complexity
27); Prettier and browser restart smoke passed. Typecheck and full gate
were skipped. Extracted the route-step policy and moved the speed envelope,
corner angles and offset decision into existing shared field geometry.
Safe rounded routes are preferred; compact two-corner offsets are retained
as candidates. Lateral flight requires an approximately perpendicular leg,
restored onward heading, negligible forward momentum and at least 15%
estimated time advantage over forward travel plus both yaw maneuvers.
Tactical detours use the same speed envelope, a low fly-through floor and
closer waypoint capture; only an intercept with a validated direction can
request a lateral offset. Weapon-specific posture retains priority, and
ram, escape, mines, boundary and collision evasion do not request the new
sideways policy. Native combat still owns its existing physical tick;
no extra integrator or save field. Tests cover a complete offset, ordinary
long turn, fast-yaw rejection and momentum rejection. Historical replay
references unchanged; actual collision/replay comparison, formatting,
lint, full tests and build on this revision remain unverified. No merge.

### PR #464 – regression containment after full CI, 10.12.2026

Quality gate 48489803517 on 3d617a31: format, lint, TypeScript,
dependency and persistence architecture passed; 448 tests passed, eight
failed. The new selective lateral-route test passed. Failures: historical
combined replay, dense attack passage, obstructed ram, shared integrator
parity, reverse-correction source contract, blocked traffic step,
multifield drone reload, and two oversized modules in architecture test.
The broad tactical route envelope, capture and route-rounding changes are
withdrawn to the base revision. One existing planner remains authoritative.
Direct orders and omnidirectional hulls keep their existing command and
waypoint policy; the new braking/lateral policy applies to multi-leg
non-omnidirectional routes. Reverse translation still delegates to the
same fixed-heading command. Traffic helpers and route parameters are
extracted without a second physics tick; route display remains a polyline.
Historical replay hashes and all test criteria are unchanged. Tactical
integration and safe alternate-path search are explicitly open again.
The multifield reload and all remaining tests must be confirmed by CI;
no local build environment, no acceptance or merge.

### 13.12.2026 · Rettungskapsel im Flottengefecht

Der Rang-5-Einsatz nutzt createParallelNativeDuels mit sechs Paaren.
Die Flotte bewegt die Feldkörper einmal. syncSalvageCombatField überträgt
deren Zustand und der Bergungsdienst behält den Spielerflug. Der neutrale
Kontakt nimmt über firstObstacleHit und applyDamage Schaden. Die Traktorprüfung
nutzt hasClearTractorPath. Das Einsammeln entfernt die Kapsel aus der gemeinsamen
Körperliste. Keine Änderung der F01–F08-Abnahme. Der Test
tests/combat/pod-recovery-fleet.test.cjs prüft u. a. vier Kartenvarianten,
neutralen Beschuss und die Rückkehr zum Ausgang. Die grafische Abnahme steht aus.

### Optional player flight control (2026-12-15)

Autopilot on retains the existing navigation and tactical flight paths. Autopilot
off selects a shared manual command adapter for the live player actor in local
mining, salvage and combat, including 1vs1. It delegates translation, turning,
braking and drift to the canonical ship integrator; contact and weapon ownership
are unchanged. Civilian work/navigation orders are cancelled on manual takeover.
No star-map routing changes. Integrated source change; local build and in-game
acceptance pending, no claim of F01–F09 reacceptance.

Audit follow-up: preserve the existing Space pause shortcut (B brakes), avoid a
second local snapshot per frame, release the field input lease on controller
disposal and resolve the current player-owned fleet actor rather than the
original duel side. Direct base/head replay validation is required before merge.

### Budget-based PvP fleet entry

The new A/B budget lobby uses the existing native fleet coordinator
(`createParallelNativeDuels`), its team hostility policy and the shared native
combat panel. It supplies detached, uniquely identified ship setups from the
existing duel loadout adapter and canonical purchase prices, with one to six
ships per team. It does not change tactical AI, physics or save boundaries.
The original 1vs1 entry and campaign scenario laboratory remain available.

### AI Bridge: observational fire diagnostics

The read-only firing preview shares the actual native candidate gate and
`selectFireControlVolley` with `advanceRuntimeWeapons`, and does not advance
cooldowns, consume randomness or call weapons. Sampling is opt-in. The existing
1vs1 and FleetCombat engines remain authoritative. Optional experimental weapon
multipliers apply only to detached FleetCombat setup definitions before a test
starts. No movement, tactical policy, collision or projectile integration is
replaced. The seeded diagnostics test compares identical simulations with and
without observations, in addition to the existing weapon and architecture gates.

### Kapselwache im Rang-5-Einsatz

Die bestehende native Flottenkoordination erhält ausschließlich beim
Rettungseinsatz eine optionale Ziel-/Halteposten-Policy. Der zivile
Berger bleibt im Bergungsflugdienst integriert; die Flotte sieht einen
synchronisierten, extern gesteuerten Zielakteur ohne eigenen
Flug- oder Waffen-Tick. Der Wachposten nutzt die vorhandene Schub- und
Driftintegration. Treffer und Kontakte verwenden dieselben nativen
Pfade; Hüllen- und Schildzustand werden an den Bergungsdienst übergeben.
Die NPC-Sektorsimulation berechnet nur abstrakte Exposition und Salven
mit derselben generierten Aufstellung und Schadensfunktion, ohne
lokales Feld oder zusätzlichen Physiksolver. Keine neue F01–F09-Abnahme.

### Space combat corrections after #519

The dynamic entry uses the native 1–6 schedule for compatible teams and
plans connected arrivals for other hostility graphs. Independent conflicts
seed separate pairs in the same coordinator. Flight integration is unchanged.
Mutual destruction terminates both ordinary and coupled encounters without
a survivor. The fleet HUD and engine sound follow a live pair and the HUD
clock uses fleet time. Cinematic mine tracking compares the visible
detonations by time, side and detail within each rolling log window.
Regression coverage lives in dynamic-fleet-combat, combat-grapple-boarding,
npc-pirate-loot-victory and cinematic-camera. No new flight acceptance claim.

### Space combat package 2 after #520

Inventory update for F02–F05 and F07. The native fleet coordinator steps
detached flights once before actor updates. Target reassignment and driver
changes move released objects into the existing service runtime. Original
actors resolve through the fleet index. Native projectile, mine and throw
functions still own collision and damage. Held objects return to the field.
No extra movement or tractor cooldown tick is introduced. One impact
projection feeds effects and cinematic mine detection. The unused fleet
damage renderer, collision prediction wrapper, power predicate and repeater
timing constant were removed.

Local evidence on the working candidate includes the fleet-ordnance,
player-combat-target-switch, native-fleet-target-reassignment, combined
battle replay, unified native world handoff, cinematic camera and architecture
contract tests. Retain the prior acceptance checklist and historical hashes.
Visual review and integrated campaign restore remain separate from this
service-level checkpoint test. No new F01–F09 acceptance.

### Space combat package 3 after #521 · F05 evidence, 2026-12-22

Reference main 107ce10e. The service and fleet driver continue to use
reviewCombatStrategy and chooseCombatFlightIntent. Mixed bow and broadside
batteries can close inside the nominal rail range, aim past a moving target
and start a tangential run from a lined-up broadside. The pass is released
at its waypoint or on sustained separation. An ineffective attack can
trigger a recovery flank after 12 s without meaningful enemy HP loss.
The flank expires after six more seconds. This is a per-ship decision.
It does not coordinate opponents or prescribe damage. Pursuit and ram
targeting share the existing velocity and turn prediction with distinct
horizons. The ram impact, navigation, manual controls, power and weapons
remain under their existing owners. No additional persisted state or solver.

Run `node scripts/audit-combat-action.cjs 3 240` and repeat with
`stress` appended. Run the same script against the reference source.
The two patrol duel drafts use the first two catalog crews, seeds 1001–1003,
80 ms steps and a 240 s ceiling. Standard uses three guns, hull, engine,
armor and mines at the listed tier, stage 3, reactor IX, shield, tractor
and sensor I. Stress uses all six weapons, matching component tiers and
the first compatible hull stage. Both stress ships exceed the reactor
budget at every tier. The profiles are different scenarios, not a controlled
estimate of reactor effects. Each row gives the mean fight length in seconds
over three runs. These are exploratory samples of two builds.

| Mk  | Standard main | Standard P3 | Stress main | Stress P3 |
| --- | ------------: | ----------: | ----------: | --------: |
| 1   |        122.08 |       94.27 |       62.00 |     48.21 |
| 2   |         82.27 |       68.96 |       78.08 |     33.41 |
| 3   |        140.93 |      114.00 |       85.55 |     68.29 |
| 4   |         77.44 |       62.03 |       92.19 |     52.51 |
| 5   |         36.61 |       66.43 |       90.59 |     69.44 |
| 6   |         45.95 |       55.73 |       37.63 |     33.87 |
| 7   |         61.20 |       37.23 |       61.28 |     35.65 |
| 8   |         47.15 |       35.28 |       54.11 |     53.52 |
| 9   |         49.89 |       31.55 |       51.09 |     33.15 |

| Profile       | Mean duration | Mean longest gap | Worst gap | Passes/min | Drift s/min | Near misses | Ram windows | Ram contacts |
| ------------- | ------------: | ---------------: | --------: | ---------: | ----------: | ----------: | ----------: | -----------: |
| Standard main |         73.72 |             9.95 |      22.8 |       3.71 |        5.12 |          18 |          51 |           25 |
| Standard P3   |         62.83 |             9.51 |     25.44 |       5.02 |        7.24 |          17 |          43 |           30 |
| Stress main   |         68.06 |            13.77 |     33.76 |        3.1 |        4.12 |          16 |          16 |            4 |
| Stress P3     |         47.56 |             8.45 |     28.72 |       3.55 |        4.76 |          18 |          13 |            4 |

Gaps include the opening approach and end at any shield or hull loss.
A pass counts after 40 m separation from a minimum below 400 m without
hull contact. Below 100 m it also counts as a near miss. Drift sums ship
seconds in a committed pass above 25% of nominal speed sideways. Rates use
total battle time. Ram windows are continuous intervals with at least one
ram phase active. Impacts count distinct ram timestamps, not success odds.
The combat-intensive-action regression checks live drafts, pass geometry,
loss and recovery of progress and pursuit. Historical references are
unchanged. F02–F05 and F07 retain their prior checklist state. No general
fleet balance, cinematic camera or integrated flight acceptance is implied.

All 108 before/after runs ended in destruction before the cap. The
longest simultaneous slow streak in the standard series fell from 1.92
to 0.56 s. Damage gaps remain at Mk I seed 1002 (25.44 s) and Mk III
seed 1001 (23.36 s). Standard Mk V and VI took longer on average.
Revisit these cases with more seeds before drawing balance conclusions.
Stress Mk V seed 1003 still had 28.72 s without damage during repeated
power faults. No changes were made to reactor capacity or damage.

PR #522 at aaffb803, GitHub Actions job 157699123447, npm test:
501 passed, two failed. The star-map-engagement reproduction showed the
turret-only patrol taking too wide a pursuit course and missing the original
1000-step deadline. Turn prediction for pursuit now requires a directional
battery. Turret-only ships retain their original linear lead. Both audited
drafts have directional batteries. The local-exit-gate contract required
the gate vector in combat-flight-intent. Restored that placement without
changing the gate rule. Both original tests passed locally after the fix.
No test thresholds or historical hashes changed.

### Cinematic performance follow-up on #522

The impact clock and cinematic observer now consume only new serials.
The observer keeps previous health and ram timestamps instead of copying
entire ship views. The hidden combat panel skips HUD work after the live
renderer and defeat lifecycle run. No gameplay writes or new persistence.
The cinematic camera test exercises 120 unchanged frames, a rolling
window, an old target, a contact spark and reset. In a local Node sample
of 5000 observations of six unchanged duels with 64 impacts and 80 log
entries each, median event processing fell from 1744 ms to 307 ms over
three runs. This isolates event processing and excludes canvas painting,
simulation, GPU and browser frame timing. No change to F01–F09 acceptance.

### Cinematic camera package 4 after #522

Presentation only. CinematicSession supplies the existing combat snapshots
to CinematicDirector. ActionTracker samples relative positions and velocity
at most six times per second while looking for an action, with a three-second
linear horizon. It tracks selected subjects at render cadence. The forecast
is approximate and has no collision authority. Pass highlights require
observed separation after a close approach. New arrivals, escape, grapple,
tractor, broadside and salvo cues use existing state. Missile shots use
original ship IDs and projectile ID across retargets. Replay rate is a
presentation setting only. No F01–F09 status or gameplay state changes.

The cinematic-camera test covers predicted and receding crossings, action
selection, a confirmed near pass, missile identity, live mode, replay rate,
reset and restoration. Browser frame pacing and visual acceptance remain
open. The no-rescan regression for unchanged impact histories remains active.

### Combat presentation package 5 after #523

F01-F09 checklist unchanged. The shared native renderer feeds one presentation
per viewport in duel, fleet and embedded career encounters. No flight, hit or
wreck state writes. The listener samples current damage at up to 12 Hz and
selects one cue per sample. Concurrent or very short events can be omitted.
Camera and audio regression cases cover listener direction, repeated actors,
replay suppression, reset, mount selection and secondary flares. Frame pacing
and listening tests on target hardware remain open.

### Package 5 follow-up on db6d055, PR #524

F01–F09 checklist unchanged. Reopened powered main-drive failure for manual
input and waypoint movement. The shared inertial navigation runtime uses a
reduced performance envelope with no boost. A blackout keeps inertial drift.
Manual input, combat/local parity, a two-leg stop and the three strict combat
replays passed locally. Historical reference hashes remain unchanged.

The fleet contact precheck skips body construction in empty space. A possible
contact retains the complete solver and chain response. Blocker synchronization
uses a single ID index per pass. On Linux, seed 212, asteroid_field, 199 bodies,
two equal patrol teams without weapons, 240 steps at 1/60 s, first 40 discarded,
advance plus snapshot median / p95 in ms versus db6d055 were 3.04 / 6.74 to
2.00 / 5.76 for six and 6.26 / 14.18 to 3.14 / 10.82 for twelve. First ship
end coordinates matched in each pair. Rendering, armed battle frame pacing and
speaker playback on target hardware remain open.

Armed follow-up, same field and seed, 480 warm-up steps then 240 frames
with forward railguns and the patrol-60m-variant-01 replay setup. Impact,
beam or projectile state present on all 240 frames. Under concurrent test
load, twelve ships measured 11.10 / 29.12 to 4.54 / 16.09 ms median / p95.
Six ships measured 5.09 / 11.14 to 3.21 / 12.97 ms, so the tail did not
consistently improve. These timings exclude graphics. The campaign winch
test now provides neutral controls to both ships to isolate the hook from
powered RCS and retains its exact midpoint tolerance.

### Package 5 text radio after 3fb758e

F01–F09 checklist unchanged. CombatPresentation delegates text to CombatRadio.
The native fleet snapshot projects existing team keys for the renderer.
Events and wording are suppressed across camera changes until encounter reset.
Tests cover repeated damage, actual drive loss, ally identification, drone
silence and conditional replies. No change to flight, weapon or replay inputs.
Windows process startup unavailable during this follow-up. Verify via CI.

### Moving mining and salvage targets after 823f04c

F01–F09 checklist unchanged. Lead the approach to a moving work point
and match drift through the existing velocity command and turn integrator.
Mining scan and extraction share formation keeping and range checks.
Salvage handles targets faster than the old arrival limit. Manual routes
still require a stop. Regression coverage in mining-selection-runtime and
salvage-local-space-loop exercises spinning, receding targets through yield.
Windows process startup unavailable. Local preflight unverified, use CI.

F01–F09 follow-up after 18662e9. Both moving-target integration tests
passed. Salvage approach now reuses advanceSalvageWorkStationKeeping
directly so the work module retains its advancePositionKeeping boundary.

### NPC forward travel after 54ee8c09

F01–F09 checklist unchanged. Reopened the specific F04 regression of sustained
stern-first travel on ordinary local NPC routes and sector pursuit or escape.
Field routing now requests the same existing forward-travel preference as
player navigation. Sector pursuit and escape request it when the bow is more
than 60 degrees from the intended travel direction; aligned pursuit retains
its existing policy. Tactical combat posture, manual translation, obstacle
safety, braking, drift and the shared integrator are unchanged. No new
persistent state or physics owner.

A dedicated regression in campaign-npc-flight-parity drives civilian field
travel, pursuit and escape from an initially stern-first drift and asserts
forward travel after eight seconds. The existing aligned pursuit and escape
parity and checkpoint roundtrip tests, field-traffic-stress,
inertial-maneuver-planner and the architecture contract passed in the local
verification copy with the current planner and runtime overlaid. Local
checkout of the exact full main revision was blocked by the proxy; full
format, lint, dependency, persistence, test and build preflight remains
unverified locally. Verify on the PR head via CI; live-game acceptance
remains open.

Integration follow-up: the full local test run exposed an NPC salvage approach
regression with the unconditional forward-travel preference. Ordinary field
travel now prefers forward flight beyond 500 m, while shorter approach and
traffic escape maneuvers retain their established steering policy.
The original NPC salvage traffic lifecycle and the stern-first recovery
regression both passed with this correction. No new integrator or save field.

### F02/F04/F05 – tactical spacing and RCS (2026-12-27)

Base 68e1d298, branch feat/tactical-combat-spacing. The user explicitly
requests 60% powered RCS acceleration and tactical separation retaining
weapon arcs, including rear/lateral drift, crossing and full escape.
Manual input, inertial planner, core steered thrust and legacy lateral and
reverse corrections use the common acceleration constant in ship-flight-performance. Precision working
throttles and braking remain their prior explicit order policies.

Combat moveCombatant passes a transient preference to the existing
InertialNavigationRuntime for spacing and escape. All candidate commands
use the same advanceFlightManeuver, swept obstacle check and live execution.
The candidate sample score considers actual predicted headings, gun arcs,
line of sight, cooldowns, range and danger; direct exit progress remains
the escape objective. Mine trail direction follows actual movement.
No new physical state writes, checkpoint fields or class-specific solver.
Existing F01-F09 checklist unchanged; integrated live-game acceptance
remains open.

The strict combined and unified replay references intentionally change for the
new steering and RCS dynamics; the exact previous SHA-256 references remain in
base 68e1d298 (the two replay test files). Deterministic repeats, finite and
bounded poses, independent projectile laws and the twelve seeded stall limits
remain asserted. The ram ability fixture starts 50 m closer so the same ram
and forward-fire assertions test a viable approach against the improved evasion.
Degraded propulsion retains the existing shared emergency control rather than
applying powered tactical candidates to an engine-disabled ship.

Regression follow-up: the stronger translation exposed an oscillatory approach
to slowly drifting wrecks. Salvage now hands off to the existing shared work
positioning within its established relative-motion rendezvous envelope, rather
than waiting for almost zero absolute motion. The existing inspection deadline
assertions in both autopilot-main-parity and salvage-local-space-loop pass.

### F05 – directional weapon posture during engagement and minefield (PR #531)

The user's observed broadside and stern-first mine-layer regression reopens
the tactical selection, not the physical integrator. Previously only extend
and escape used the sampled maneuver utility, while minefield focus bypassed
directional aiming. The same preference now evaluates ordinary engagement
and minefield commands with actual mounted weapon groups, future directional
alignment during reload, live firing arcs and cooldowns. Mine corridor
prediction has one implementation in combat-tactical-maneuvers, shared by
deployment and the forecast. RCS, swept contact detection, explicit ram and
boarding, exit goals and immediate hazard avoidance retain their owners.
When the gun lane is blocked, route progress takes precedence over alignment.
No new physical or persistent state; existing navigation order invalidates
the old command when the selected posture changes.

Behavioral comparison against cd9b20b: a slow port-battery ship initially
misaligned against a moving target has 61 of 100 frames in arc versus 38.
A stern-first minelayer with a slow turn regains 32 of 100 frames in arc
(previously zero in the same sweep); an already aligned minelayer retains the
forward arc through 60 of 60 frames. Existing close-pass, asteroid priority
and dense detour assertions remain binding. Historical hashes are preserved
in cd9b20b; intentional replay changes retain strict deterministic checks and
the twelve motion limits. F01–F09 checklist unchanged; visual acceptance open.

### F05 – defensive reaction to a committed ram (PR #531)

The user's observed lateral-RCS broadside exposure during an enemy charge
reopens tactical utility, not flight physics. A nearby opposing impact phase
changes the existing navigation order immediately, invalidating a stale
spacing command. The existing maneuver search has additional full-engine
and turning candidates while its normal spacing and weapon objectives remain.
A detached opponent forecast runs the same command integrator using the
existing velocity-led intercept target and actual drive, boost and authority
parameters. The score weighs approaching contact using the canonical oriented
contact geometry, kinetic damage, directional exposure and armor; equally
imminent unavoidable contacts have a damage-informed tiebreaker. Swept
obstacle safety remains authoritative, and deliberate mutual ramming keeps
its own objective. The exit destination and manual flight remain unchanged.
There are no new ship-specific branches, save fields, or physical integrators.
The forecast applies to the opponent of the existing combat movement order;
it does not implement a separate multi-attacker threat selection policy.

The tactical spacing regression starts with an existing lateral command,
switches the opposing ram approach to impact, and verifies immediate
replanning. At 230 m a broadside exposure of 1.95 falls to 0.91 and modeled
impact damage from 49.30 to 21.46; at 380 m powered evasion reduces modeled
impact damage from 54.23 to 11.22. The charge is simulated with the same live
flight integrator and the defender may still be hit if outrun. Normal spacing
and directional fire tests retain their existing assertions. The previous PR
head 6564fa77 had completed successful GitHub quality runs. F01–F09 checklist
unchanged; live-game acceptance and balancing remain open.

### F04/F05 – shared-path performance follow-up (2026-12-29)

Base `9769a076`, branch `perf/shared-flight-and-combat-rendering`.
The compact background search retains its winner and evaluates only the
additional full-search drive offsets on expansion. Candidate order, previous
command bonus, forecast step, swept contacts, trajectory and physical integrator
are unchanged. Combat uses the same command clock without requesting a detached
presentation route; checkpoint and internal predictions remain intact. Ordinary
tactical opponent samples are reused inside one preference, with independent
weapon clocks and line-of-sight evaluations per candidate. Ram prediction and
order invalidation retain their existing owners.

Presentation caches one static hull overlay per sprite (animated flames still
render in original scar order), shares the frame-local projected dust clouds,
displacement lists and wake appearance between depth layers, skips individual
wisps only when their conservative transformed bounds are outside the canvas,
and reuses projected combatant geometry for the current draw. The caches are
transient and do not change game-state owners, save fields, particle density,
texture resolution, or F01–F09 acceptance status.

Local verification uses the changed files and exact base dependencies fetched
from GitHub. All 180 seeded planner outputs matched the baseline in the local
comparison, including the complete maneuver, score and trajectory. In the
mixed sample the number of forecasts fell from 22,640 to 17,412; isolated
wall-clock timing varied by scenario and did not establish a general speedup.
Navigation, simulation-only checkpoint parity, blocked search, presentation
cache tests, directional spacing and incoming ram tests passed. The combined
weapon, ram approach and unified flight replays passed with their existing
strict hashes and motion limits. Changed-file Prettier and ESLint passed. Full checkout preflight, integrated render timing,
and target-hardware visual acceptance remain open; use the PR quality gate.

Architecture follow-up after `cd6ca88d`: candidate construction is now
located in a derived helper module and frame projections in the existing
sprite manager. No search order, command evaluation or integrator changes.
The prior CI run passed navigation audit and autopilot parity plus 505 unit
test files, failing only the module-size and feature-parity gates. Local
navigation, tactical combat, frame-cache invalidation and presentation
regressions passed after the extraction; full updated CI remains pending.

### Crew combat radio follow-up after 605bf7e0

F01–F09 checklist unchanged. Identified presentation defect: the shared
CombatRadio treated any decrease in shield HP as hostile fire. It now consumes
new shield-impact provenance and the existing per-duel impact stream; unknown
damage uses neutral wording. No collision solver, damage calculation, flight
controller, gameplay RNG or effect/audio parameter is changed. The single
CombatPresentation/CinematicSession path is used by standalone duels, fleet
tests and the embedded mining/salvage renderer. The immutable crew projection
uses existing setup/roster data; the dialog and animated signal are viewport
only. Behavioral coverage: source distinction including fresh/stale impact
effects, assigned stations, personal five-line variants, cooldown and critical
priority, disabled/uncrewed ships, channel visibility and portrait fallback.

### Direct duel radio and expendable tractor payloads (PR #534 follow-up)

F05/F07: identified new user requirement replacing the radius-only payload
selection in `maybeLaunchTractorAsteroid`. Only small non-resource debris
(5–35 m nominal radius) is eligible; salvage targets receive derived
`throwProtected` metadata in the shared field projection, including small
lootable fragments and containers. Resource-class bodies, structural
sections, full wrecks and route blockers remain in the physical field.
Own armed mines retain their existing independent eligibility rules.
No changes to damage, throw trajectory, integrator or save schema.
Radio remains viewport-only, with player calls on the left and direct
opponent calls on the right, no other fleet transmitters; a target change
clears the old transmission. Character creation merely prepopulates the
existing editable profile fields.

### F04/F05 – terminal ram guidance (2026-12-30)

Base `56b00f1`, branch `fix/ram-terminal-guidance`. The user reports
charges starting too early and missing or abandoning their target at
the end. The existing impact phase led rotating hulls as if their
velocity rotated with them, held its maneuver for up to 0.6 s even
near contact and allowed boost at a fixed 450 m. In a controlled
production-path sweep of 18 committed charges against laterally
drifting targets, including independent positive and negative hull yaw,
main reached the contact envelope in 13 cases and restaged in five.

The ram lead now blends measured translational velocity into its
existing orbital forecast as distance decreases (fully linear inside
120 m, the original curved forecast from 280 m). The shared command
clock replans a committed impact within 300 m of the intercept after
0.16 s instead of 0.6 s. The existing fleet planning budget, swept
contact/obstacle checks and single physical integrator remain unchanged.
The boost launch range scales with normal ship speed and remaining
charge, preserving the finite burst for the terminal run; an ongoing
burst is still subject to the existing alignment and hazard checks.
No forced hit, damage, cooldown, physical authority, or save field
change. Retreat, engine failure, collisions and genuinely stalled
approaches retain their existing exit rules.

Controlled production-movement regression: 18/18 terminal contacts,
versus 13/18 on the base, without a second attempt. The integrated
64-second ram replays on the same fixtures record four bilateral
contacts (unchanged), four against the moving target (previously three),
and three around an asteroid (previously one); no asteroid contacts.
Strict combined-combat and unified-flight replay hashes, directional
ram defense, and autopilot production parity retain their previous
assertions. These are deterministic regression scenarios, not a
general gameplay hit-rate estimate. Visual acceptance and full fleet
performance measurement remain open; the F01–F09 checklist is unchanged.

Exploratory wider sweep (108 drift/rotation charges, three attacker
speeds, three starting distances, four target speeds and three yaw
choices): 60 to 76 first-attempt contacts; two formerly successful
cases miss in the new trace, while eighteen former misses reach contact.
Observed command-clock replans rise from 1,037 to 1,407 in this
ram-specific sweep (not a whole-game performance measurement). The
existing planning budget is retained; the increased cadence is limited
to committed terminal impact orders, not general combat navigation.

## 2026-12-31 – Waffenlabor 04 visual replacement

The selected six variant-B designs use the existing shared
`drawCombatBeamVisual`, `paintNativeProjectile`, and
`drawCombatImpactBatch` paths. Fleet, embedded duel, and local-space
renderers continue to consume the same authoritative combat snapshots.
The rail tracer decays over 245 ms independently of hit resolution;
plasma is drawn around the actual simulated projectile and its travelled
distance. Impact effects stay anchored at the physical contact, with
bounded screen-space sizes and separate shield/hull signatures.
The other four weapon families and mines keep their existing visual paths.
No new physics, timing authority, audio, or persistent state is introduced.
Weapon FX, scale, contact, missile, and embedded-combat regression tests
cover the common paths; interactive visual acceptance and full fleet
performance measurement remain open.

Production Canvas sample check: all 60 sampled shot, shield and hull
frames (five animation ages per signature) for Ion Cannon, Autocannon,
Guided Missile and HE Missile match the preceding renderer pixel for
pixel. The six selected signatures were also rendered in a comparison
gallery using the actual production drawing functions.

### F07 – Replenishment of expendable field debris (PR #540)

New user requirement: repeated tractor throws must not permanently empty
career asteroid and salvage fields. The existing F05 eligibility rule is now
shared with the field replenishment policy without changing throw selection,
cooldown, flight, impacts or damage. At field generation, a derived template
records only throwable, loot-free ambient bodies. When leaving a player field for the star map or visiting it again,
only missing template IDs are inserted, at clear positions away from the gate
and remaining obstacles. The authoritative native field arrays remain the
single source for both civilian and combat motion. No insertion occurs on a
same-field combat/boarding return or while any shared combat world owns the
field. Resource asteroids, salvageable wrecks, transient combat wrecks and
mines are never restored by this mechanism. Existing live body positions are
not reset; salvage physics adapters are invalidated only when the roster
actually changes. See the persistence note and the field-debris-replenishment
regression test. F01–F09 acceptance status is unchanged.
