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
- Keine abgeschwächten, gelöschten oder auf