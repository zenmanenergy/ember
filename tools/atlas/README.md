# Sprite atlas tool

Packs the PixelLab exports in art-source/ for the game.

```
npm run atlas
npm run atlas -- --sample
```

| Option | What it does |
|---|---|
| --src DIR | Where the raw exports are (default art-source) |
| --out DIR | Where the packed art goes (default Client/public/assets) |
| --page N | Largest atlas page in pixels (default 2048) |
| --sample | Generates simple test art in a temporary folder and packs that instead. Handy for checking the game's sprite drawing before any real art exists. Never touches art-source |
| --strict | Exits with code 1 if there are any warnings |

Run it after adding or changing art, then commit what it wrote in Client/public/assets (atlas-N.png, atlas-N.json, manifest.json and ui/). The server doesn't run it; the deploy builds whatever is committed.

## What it does

1. Reads every PNG in art-source/, named as in docs/sprite-generation-spec.md section 10.
2. Cuts animations into frames:
   - a strip, frames left to right: units/villager/villager_walk_se.png
   - a grid (the spec's canvas size, read left to right, top to bottom)
   - one sheet for all 8 directions, a row per direction in the order s, se, e, ne, n, nw, w, sw: units/villager/villager_walk.png
   - a single picture for one-direction animations: animals/deer/deer_carcass.png
   Frame counts come from the spec (walk 8, attack 6 and so on). Empty frames at the end of a padded sheet are dropped.
3. Splits out the team color. Pixels in magenta (#FF00FF, with its #CC00CC shadow and #FF66FF highlight shades) become a grey mask; the game tints the mask with each player's color and draws it over the sprite. Rubble, animals, resources, terrain and effects have no team color.
4. Trims the empty border off every frame and packs them all into atlas pages (Pixi spritesheet JSON plus PNG), with 2 px between frames so they don't bleed into each other when zoomed.
5. Works out where each sprite touches the ground (its anchor):
   - units, animals and resources: the bottom of the soft shadow under them, from the standing frame facing s
   - buildings: from the footprint, since the spec puts the footprint diamond's bottom corner at the bottom of the canvas
   - terrain: the tile center
   To override one, add art-source/anchors.json, for example { "villager": [0.5, 0.88] } (fractions of the canvas width and height).
6. Copies UI icons to Client/public/assets/ui/ at 64 × 64 (the HUD shows them as plain images).
7. Writes manifest.json: what was packed, frame counts, frame rates, anchors.

Then it prints a coverage report (how many units, buildings, terrain types, effects and icons from the spec are done) and any warnings: wrong canvas sizes, frame counts that don't match the spec, names it doesn't recognise, magenta in art that shouldn't have team color, team-colored art with no magenta.

## In the game

The game loads manifest.json at startup. Anything with art uses it; anything without keeps its placeholder drawing, so art can be added a piece at a time. If a direction is missing the mirror direction is flipped (only w drawn: e uses it flipped), and missing animations fall back to related ones (chop, mine, forage and build fall back to attack, carry-walk to walk, cast to attack).

Building art is looked up by era first: the Hut in the Stone era uses hut_e2, then hut_e1, then hut. Under construction it shows _found below half built and _half above; damaged below half health shows _dmg; rubble shows _rubble. Palisade segments use palisade_ne or palisade_nw for straight runs and palisade_post elsewhere.

Resources use their stages (full above two thirds, half above one third, low below), trees leave a _stump when cut down, and trees pick tree_pine or tree_oak per tile. Resource variations are numbered: resources/tree_pine_full_1.png, tree_pine_full_2.png.

## Files

| File | What it is |
|---|---|
| run.ts | The command line |
| build.ts | Reads, slices, splits, packs and writes |
| lib.ts | Pixel helpers: crop, trim, team-color split, frame sizes, packing |
| spec.ts | The sprite spec's lists (ids, frame counts, canvas sizes, effects). Keep it in step with docs/sprite-generation-spec.md |
| sample-art.ts | The generated test art |
| test/ | Tests (part of npm test) |

The manifest format and frame names are in Client/src/assets/art-manifest.ts, shared with the game.
