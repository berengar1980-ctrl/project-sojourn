# Project Sojourn – Feature-Paritätsmatrix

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

## Aktuell wichtigste Lücken / Entscheidungsblö