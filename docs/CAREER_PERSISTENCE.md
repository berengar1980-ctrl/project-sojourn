Warning: truncated output (original token count: 28086)
Total output lines: 1770

# Career-Persistenz: sichere Grundlage (Issue #300, PR 3)

## Spieler-Zielwechsel im Flottenkampf

Manuelle Zielbefehle und rote Rückverbindungen leben ausschließlich im
aktuellen `ParallelNativeDuels`-Kampf. Sie referenzieren die vorhandenen
Combat-Actors und werden beim Ende des Gefechts verworfen. Es kommt kein
Career-Checkpoint-Feld und keine Änderung am Save-Schema hinzu.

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
werden als lokale UI-Präferenzen gespe…16086 tokens truncated…ield. New captains rebuild market knowledge. Ship upgrades and commercial purchases protect operating capital. Patrol contracts pay 2,800 CR per serviced-port arrival. Emergency refueling uses the existing wallet and ship fuel state: 500 CR call-out plus 30 CR per fuel unit, limited by actual cash and tank capacity. A stationary player can invoke the service from the star map; NPC routing uses it only if no ordinary feasible route exists from an unserviced location. No additional fuel or cargo state is stored.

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
