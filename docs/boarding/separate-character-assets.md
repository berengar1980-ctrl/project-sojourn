# Separate Enterkampf-Assets (Workshop V0.14)

Der vorhandene 3D-Enterkampf bleibt unverändert aktiv, solange der optionale
Katalog `public/boarding/character-assets.json` fehlt. Kampagne und PvP benutzen
weiterhin dieselbe Szene und dieselben taktischen Regeln.

## Dateien

Exportiere in Workshop V0.14 die Charaktere in Bindepose, die Waffen mit
Griffdaten und die gemeinsame Bibliothek. Lege die Dateien beispielsweise so ab:

```text
public/boarding/
  character-assets.json
  characters/patrol.glb
  characters/boarding.glb
  animations/humanoid_male.glb
  weapons/rifle.glb
  weapons/melee.glb
```

Der Katalog enthält Pfade relativ zu `public/boarding/`:

```json
{
  "schema": 1,
  "default": "patrol",
  "characters": {
    "patrol": {
      "model": "characters/patrol.glb",
      "animations": "animations/humanoid_male.glb",
      "rifle": "weapons/rifle.glb",
      "melee": "weapons/melee.glb"
    },
    "boarding": {
      "model": "characters/boarding.glb",
      "animations": "animations/humanoid_male.glb",
      "rifle": "weapons/rifle.glb",
      "melee": "weapons/melee.glb"
    }
  },
  "byTeam": {
    "player": "patrol",
    "enemy": "boarding"
  },
  "byUnit": {}
}
```

`byUnit` kann eine konkrete Einheiten-ID einem Charakter zuordnen und hat
Vorrang vor `byTeam`. Ohne Zuordnung wird der Standardcharakter verwendet.
Weibliche Charaktere benötigen die weibliche Referenzbibliothek. Die
Knochenhierarchie und Namen müssen übereinstimmen. Unterschiedliche
Schulterbreiten werden über lokale Bindepose-Deltas berücksichtigt.

Die alten Präsentationsnamen werden auf vorhandene Workshop-Clips abgebildet.
Die Zuordnung kann je Charakter durch das optionale Objekt `clips` angepasst
werden (zum Beispiel `"Slash_Machete": "UAL1_Sword_Attack"`). Die standardmäßig
verwendeten Animationen sind keine exakten Kopien der V49-Sequenzen.
Separate Waffen werden am Handknochen befestigt; die im Workshop gespeicherten
Griffdaten bleiben erhalten. Zweite Griffpunkte sind Metadaten, keine aktive IK.

Die neuen Assets müssen noch ins Repository gelegt und im Spiel visuell geprüft
werden. Ohne Katalog oder bei einem fehlerhaften Katalog fällt der Loader auf die
vorhandene V49-GLB zurück.
