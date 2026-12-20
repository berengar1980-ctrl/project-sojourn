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
  aliases for idle, movement, attack and death. No dedicated hit clip was
  confirmed; a short idle is used instead.
- Existing sidearm, rifle, shotgun and breacher profiles use blaster, rifle,
  shotgun and pulse rifle visuals. Existing personal weapon profiles also map to
  the Las Gun, Mass Driver, Chaingun, Flamer and Lucifer Cannon as provisional
  visual equivalents, including salvage variants. No new gameplay equipment is added. Melee uses a Pain Saw as a
  provisional visual regardless of the existing melee profile.
- The V6 size ratios and shotgun/flamer starting orientations are used; other weapons use a provisional common -90° Y rotation for the MD3 long axis. Exact
  grip placement and character facing still need a visual playtest. Weapon models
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
