Warning: truncated output (original token count: 27813)
Total output lines: 1747

# Career-Persistenz: sichere Grundlage (Issue #300, PR 3)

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
der 1vs1-Trefferberechnung, …7813 tokens truncated…eines laufenden Gefechts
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
