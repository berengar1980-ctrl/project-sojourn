# Local Unvanquished boarding preview

The existing boarding scene optionally loads the converted V6 assets supplied by the
player. No rules, inventory, career saves, or weapon statistics are changed. The
standard Quaternius/UAL bundle remains the fallback if the local bundle is absent
or fails to load.

## Install on your PC

Extract `Sojourn_Character_Viewer_V6.zip` first. From the Sojourn repository:

```cmd
npm run boarding:import -- "C:\Users\timob\Downloads\Sojourn_Character_Viewer_V6"
npm run dev
```

Set the path to the actual extracted directory. Enter a boarding fight. The
scene status identifies the local bundle. The imported directory is ignored by
Git; remove it to restore the normal models. Do not publish a production build
containing these assets until the individual model/texture/animation license and
attribution requirements are verified.

## Current behavior and limitations

- Character geometry and animation files are separate; weapon models are separate.
- Original source clips are retained, and the existing boarding controller uses
  aliases for idle, movement, attack and death. Hits use a short procedural
  recoil of the active weapon stance so the grip remains unchanged.
- All ten imported models are linked to existing gameplay profiles. Legacy IDs
  stay stable, but the old Bolter, needle rifle, plasma gun, melta gun and short
  chainsword are shown as heavy machine gun, precision rifle, pulse rifle, heavy
  energy cannon and motorized combat saw respectively. No duplicate combat
  profiles or changed combat stats.
- The active ranged catalog excludes bolt pistol, melta pistol, hand flamer and
  needle pistol. Existing saves and salvage variants still resolve their stats;
  in the local renderer those retired items have no weapon mesh. Unknown IDs
  likewise do not silently select a rifle.
- Starter knife profiles now display as a new original Sojourn boarding sword,
  retaining their stable IDs and original stats. Sword profiles share the blade
  geometry. The motorized saw and breaching tool still use the Pain Saw model.
- The sword attack uses the player's exported animation from the Sojourn
  keyframe editor (1.75 seconds, 11 authored poses). It is stored as
  `src/data/boarding/sojourn-sword-attack.json` and played directly on the
  Unvanquished rig; the initial pose is also the sword stance. Static tracks
  are stored once without changing their motion. The previous runtime
  retargeting is no longer needed. Saw attacks retain the native six-cycle
  attack; unmatched melee profiles retain a provisional movement and no mesh.
- Model size, rotation, pose and attack are resolved centrally from the selected
  profile. Team roles and combat mechanics are unchanged.
- The V6 size ratios and shotgun/flamer starting orientations are used; other weapons use a provisional common -90° Y rotation for the MD3 long axis. Exact
  grip placement and character facing still need a visual playtest. Export
  `weapon_grips_v6.json` from Viewer V6 and place it beside `character_v3.glb`
  before importing to apply calibrated local socket positions, quaternions and scale. Weapon models
  are static. No new IK, reload clips, bare hands or body-shape editor yet.
- Player and enemy use the same local character geometry; existing team markers
  distinguish them.
- No external asset URLs are required at runtime.

## Source and redistribution

Original project: https://unvanquished.net/

- https://github.com/UnvanquishedAssets/res-players_src.dpkdir
- https://github.com/UnvanquishedAssets/res-weapons_src.dpkdir
- https://wiki.unvanquished.net/wiki/Credits/Media
- https://wiki.unvanquished.net/wiki/Licenses/Media

The upstream credits list several generations and licenses. The exact revisions
and per-asset attribution of the V6 conversions have not been verified. This is
a local preview integration only, not a redistribution approval. Keep the
original source notes included in the archive.
