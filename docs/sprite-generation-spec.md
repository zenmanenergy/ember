# Sprite Generation Spec - Prehistoric and Stone Eras

Game: Ember
Target tool: PixelLab (isometric pixel art, 8-direction characters, animations, tilesets, map objects)
Alternative: Meshy (see section 9)

All designs here are original. Don't reference any existing game, character or brand in prompts.

---

## 1. Workflow

1. Generate the style anchor first (section 3). Don't move on until you like it.
2. Use the style anchor as the style reference image for every other asset, so everything matches.
3. Characters: use PixelLab's character creator with 8 directions, then add animations from its animation tools.
4. Terrain: use the isometric tileset tool.
5. Buildings, resources, props: use the map object / isometric object tool, single direction.
6. Export everything as PNG with transparent backgrounds into art-source/, using the file names in this spec. A script in tools/atlas slices and packs them for the game.

---

## 2. Global rules (apply to every asset)

- Projection: isometric, camera looking down at about 30°, 2:1 tile diamonds.
- Tile size: 64 × 32 pixels (one ground diamond).
- Light: from the top-left. Shadows fall to the bottom-right.
- Outline: thin dark outline, slightly darker than the object's own colors (not pure black).
- Palette: earthy and warm. Browns, ochres, muted greens, bone white, slate grey. Saturated colors only for team color and effects.
- Background: transparent.
- Ground shadow: a soft oval shadow under every unit and object, drawn in the sprite.
- Detail level: readable at 100% zoom. Silhouettes must be distinct per unit type, since players identify units mostly by shape.
- Directions: s, se, e, ne, n, nw, w, sw. "s" faces the camera (toward the bottom of the screen).

### Team color (important)

Every player-owned unit and building has team-colored parts drawn in pure magenta (#FF00FF and two shades: #CC00CC for shadow, #FF66FF for highlight). The game swaps magenta for each player's color at runtime.

- Units: magenta headband plus a magenta waist sash or body paint stripes.
- Buildings: magenta banners, painted hides or cloth strips.
- Nothing else in any sprite may use magenta or pink.

Add this sentence to every unit and building prompt:
"Team-color accents in pure bright magenta (#FF00FF); no other pink or magenta anywhere."

---

## 3. Style anchor (generate first)

Asset: villager, facing south, standing idle, 64 × 64 canvas.

Prompt:
"Isometric pixel art game sprite of a prehistoric villager, lean adult in a simple brown fur tunic and leather wraps on the legs, barefoot, holding a small stone hand-axe, short tousled dark hair, bright magenta headband and magenta waist sash. Earthy warm palette, light from the top-left, thin dark outline, soft oval ground shadow, transparent background. Clean readable silhouette for a real-time strategy game. Team-color accents in pure bright magenta (#FF00FF); no other pink or magenta anywhere."

Use this image as the style reference for everything below.

---

## 4. Units

Canvas: 64 × 64 unless noted. Character height about 36-40 px for humans.
All units: 8 directions.

Animation frame counts (use these for every unit unless noted):

| Animation | Frames | Loop |
|---|---|---|
| idle | 4 | yes |
| walk | 8 | yes |
| attack | 6 | yes |
| death | 6 | no (last frame held, then fades in code) |

### 4.1 Prehistoric era

| ID | Name | Role | Extra animations |
|---|---|---|---|
| villager | Villager | worker | chop (6), mine (6), forage (6), build (6), carry-walk (8) |
| club_fighter | Club Fighter | basic melee | none |
| rock_thrower | Rock Thrower | basic ranged | none |
| runner | Runner | fast scout | none |

Prompts (append the global team color sentence to each):

- villager: use the style anchor prompt. For carry-walk: "carrying a bundle on one shoulder."
- club_fighter: "Isometric pixel art game sprite of a prehistoric warrior, stocky and muscular, wearing a rough fur loincloth and shoulder pelt, wielding a heavy wooden club with knots, magenta headband and magenta body-paint stripes on the arms. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- rock_thrower: "Isometric pixel art game sprite of a prehistoric hunter, wiry build, leather wrap clothing, a pouch of stones at the hip, holding a fist-sized rock ready to throw, magenta headband and magenta waist sash. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- runner: "Isometric pixel art game sprite of a prehistoric scout, very slim and light, minimal clothing of a short hide skirt, long hair tied back, carrying a short throwing stick, magenta headband and long trailing magenta sash. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."

### 4.2 Stone era

| ID | Name | Role | Extra animations |
|---|---|---|---|
| spear_fighter | Spear Fighter | melee, bonus vs large animals and hero | none |
| axe_warrior | Axe Warrior | heavy melee | none |
| bow_hunter | Bow Hunter | ranged | none |
| shaman | Shaman | support (heals, calls a lightning strike) | cast (8) |
| chieftain | Chieftain | hero unit | cast (8), used for war cry |

Prompts (append the team color sentence to each):

- spear_fighter: "Isometric pixel art game sprite of a stone age warrior, leather tunic with a hide cape, holding a long wooden spear with a knapped flint tip, magenta headband and magenta cape lining. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- axe_warrior: "Isometric pixel art game sprite of a stone age heavy warrior, broad build, layered hide armor with bone plates on the shoulders, wielding a large hafted stone axe, magenta war paint stripes across the chest and a magenta headband. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- bow_hunter: "Isometric pixel art game sprite of a stone age archer, lean build, fitted leather clothing, a quiver of feathered arrows on the back, holding a simple wooden longbow, magenta headband and magenta arm band. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- shaman: "Isometric pixel art game sprite of a stone age shaman, elder figure in a long fur robe, antler headdress, carrying a staff topped with feathers and small bones, glowing faintly, magenta face paint and magenta cords hanging from the staff. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background." Cast animation: "raising the staff overhead with a burst of pale blue light."
- chieftain: 72 × 72 canvas. "Isometric pixel art game sprite of a stone age chieftain, tall and imposing, wearing a large bear-pelt cloak and a necklace of teeth, wielding a polished stone mace, feathered crown, magenta banner-strip tied to the shoulder and magenta face paint. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background." Cast animation: "raising the mace and shouting a war cry."

---

## 5. Animals (neutral, no team color)

8 directions, animations idle (4), walk (8), death (6). Hostile animals also need attack (6).

| ID | Name | Canvas | Behavior | Prompt |
|---|---|---|---|---|
| deer | Deer | 64 × 64 | flees, huntable | "Isometric pixel art game sprite of a red deer with small antlers, natural brown coat, light from the top-left, thin dark outline, soft ground shadow, transparent background." |
| boar | Wild Boar | 64 × 64 | fights back, huntable | "Isometric pixel art game sprite of a wild boar, dark bristly fur, small curved tusks, light from the top-left, thin dark outline, soft ground shadow, transparent background." Needs attack. |
| mammoth | Mammoth | 128 × 128 | big food source, fights back | "Isometric pixel art game sprite of a woolly mammoth, shaggy reddish-brown fur, long curved tusks, huge and heavy, light from the top-left, thin dark outline, soft ground shadow, transparent background." Needs attack. |
| wolf | Wolf | 64 × 64 | hostile, roams | "Isometric pixel art game sprite of a grey wolf, lean and alert, light from the top-left, thin dark outline, soft ground shadow, transparent background." Needs attack. |

Carcasses: one single-direction sprite per animal for the hunted-and-being-gathered state ("deer carcass lying on its side", etc.).

---

## 6. Buildings

Single direction (isometric buildings don't rotate). Footprint is in tiles.
Canvas sizes: 2 × 2 = 128 × 128, 3 × 3 = 192 × 192, 4 × 4 = 256 × 256.
The base of the building must fill exactly its footprint diamond, centered at the bottom of the canvas.

Every building needs these states:

| State | File suffix | Notes |
|---|---|---|
| foundation | _found | outline stakes and cleared ground |
| half built | _half | frame/skeleton partly built |
| complete | _done | normal look |
| damaged | _dmg | torn hides, broken parts (smoke/fire is added in code) |
| rubble | _rubble | flattened remains, no team color |

Prompt template:
"Isometric pixel art game building, [description], footprint exactly [N]×[N] isometric tiles, viewed from the standard isometric angle, light from the top-left, thin dark outline, transparent background. [State description]. Team-color accents in pure bright magenta (#FF00FF); no other pink or magenta anywhere."

### 6.1 Prehistoric era buildings

| ID | Name | Footprint | Description |
|---|---|---|---|
| hearth_e1 | Hearth | 3 × 3 | "a large central fire pit ringed with stones, surrounded by three hide tents on wooden poles, drying racks with pelts, magenta painted hides on the tents" |
| hut_e1 | Hut | 2 × 2 | "a small dome hut made of bent branches covered in hides and grass, a magenta hide hanging over the doorway" |
| stockpile_e1 | Stockpile | 2 × 2 | "a storage area with stacked logs, piled stones and woven baskets of berries, a magenta cloth tied to a marker pole" |
| warrior_camp_e1 | Warrior Camp | 3 × 3 | "a clearing ringed by sharpened stakes, a weapon rack with clubs, a training post wrapped in hide, a magenta banner on a tall pole" |
| garden_e1 | Garden | 2 × 2 | "a small flat plot of dark tilled soil in neat rows of green sprouts and wild grain, a low fence of woven sticks, a short stake with a magenta rag" |

### 6.2 Stone era buildings

The Hearth, Hut, Stockpile, Garden and Warrior Camp get upgraded looks in the Stone era (same IDs with _e2).

| ID | Name | Footprint | Description |
|---|---|---|---|
| hearth_e2 | Hearth | 3 × 3 | "a long thatched-roof longhouse of timber and mud, smoke hole in the roof, a stone fire ring at the entrance, magenta banners at both ends" |
| hut_e2 | Hut | 2 × 2 | "a round house with mud-and-wattle walls and a conical thatched roof, magenta cloth over the door" |
| stockpile_e2 | Stockpile | 2 × 2 | "a thatched open-sided storage shelter on posts, sorted piles of logs, cut stone and clay pots of grain, magenta marker cloth" |
| warrior_camp_e2 | Warrior Camp | 3 × 3 | "a wooden palisade compound with a thatched shelter, racks of spears and axes, a magenta war banner" |
| garden_e2 | Garden | 2 × 2 | "a tidy plot of tilled rows with ripe grain and beans, a woven wattle fence, a clay water pot, a magenta rag on a stake" |
| hunter_lodge | Hunter's Lodge | 3 × 3 | "a timber lodge with antlers mounted above the door, archery targets of stuffed hide, quivers hanging on posts, magenta banner" |
| shrine | Shrine | 2 × 2 | "a small circle of carved wooden posts around a flat altar stone with a smoking bowl, bones and feathers hung from the posts, magenta ribbons on the posts" |
| watchtower | Watchtower | 2 × 2 | "a tall wooden lookout tower lashed together from logs, a thatched platform roof on top, a ladder, a magenta pennant flying from the top" |
| stone_circle | Stone Circle (monument) | 4 × 4 | "a ring of tall rough standing stones with lintel stones on top, a large flat stone at the center, torches, magenta banners on two of the stones" |

### 6.3 Walls

| ID | Footprint | Description |
|---|---|---|
| palisade_ne | 1 × 1 | "sharpened log palisade wall segment running from bottom-left to top-right" |
| palisade_nw | 1 × 1 | "sharpened log palisade wall segment running from bottom-right to top-left" |
| palisade_post | 1 × 1 | "single thick log post, used as a wall corner or end" |
| palisade_gate_ne / _nw | 2 × 1 | "palisade gate with two log doors, both orientations, open and closed versions" |

Walls only need _done, _dmg and _rubble states, plus a _found version.

---

## 7. Terrain and resources

### 7.1 Terrain tileset

Use the isometric tileset tool, 64 × 32 tiles. Generate each base terrain with transitions to grass:

| ID | Description |
|---|---|
| grass | short green-gold grass, a few variations |
| dirt | packed brown earth |
| sand | pale riverbank sand |
| shallow_water | clear shallow water over pebbles (walkable) |
| deep_water | dark blue water (not walkable) |
| rocky | grey stony ground |
| forest_floor | darker soil with leaf litter (goes under trees) |

Each terrain: 4 plain variations so large areas don't look tiled.

### 7.2 Resources (single direction, no team color)

Each resource needs depletion stages: full, half, low.

| ID | Canvas | Description |
|---|---|---|
| tree_pine | 64 × 128 | "tall pine tree" (3 variations, plus a stump) |
| tree_oak | 96 × 128 | "broad leafy oak tree" (3 variations, plus a stump) |
| berry_bush | 64 × 64 | "low bush with red berries" (full, half, empty) |
| stone_outcrop | 128 × 96 | "cluster of grey boulders and flint" (full, half, low) |
| fish_shoal | 64 × 32 | "ripples and fish shadows in shallow water", 4-frame loop (food, for later fishing boats) |

### 7.3 Decorations (no gameplay effect)

Rocks, grass tufts, flowers, fallen logs, animal bones, puddles. 3-4 variations each, 32 × 32 to 64 × 64.

---

## 8. Projectiles, effects and UI

### Projectiles (single sprite pointing east, rotated in code)

| ID | Canvas | Description |
|---|---|---|
| rock | 16 × 16 | small thrown rock |
| arrow | 24 × 8 | flint-tipped arrow |
| spear | 32 × 8 | thrown spear |

### Effects (animated, no direction)

| ID | Canvas | Frames | Description |
|---|---|---|---|
| dust_puff | 32 × 32 | 6 | footstep/impact dust |
| hit_spark | 32 × 32 | 4 | small impact flash |
| blood_hit | 32 × 32 | 4 | small, not gory, a few dark red drops |
| building_fire | 64 × 64 | 8 loop | flames for damaged buildings |
| smoke | 64 × 64 | 8 loop | grey smoke column |
| lightning | 64 × 192 | 6 | shaman lightning strike |
| heal_glow | 48 × 48 | 8 | soft green sparkles rising |
| era_up_burst | 128 × 128 | 10 | golden ring burst at the Hearth when advancing eras |
| construct_dust | 64 × 64 | 6 loop | dust while building |

### UI icons (64 × 64, front-facing, no isometric angle, simple dark background square)

- Resources: food, wood, stone, population.
- One portrait icon per unit and building listed above (generated from their south-facing sprite).
- Commands: move, attack, stop, gather, build, repair, set rally point, advance era, delete.
- Era emblems: prehistoric (a hand print), stone (a flint spearhead).

---

## 9. Alternative: Meshy workflow

Meshy generates textured 3D models from text, auto-rigs humanoids and four-legged animals, and applies preset animations, exported as GLB or FBX. That route gives a smoother, more 3D look (closer to the original Empire Earth feel) but needs one extra step: a Blender script that renders each animation from 8 isometric camera angles into sprite sheets. That script can be fully automated, with no hand modeling.

To use Meshy instead, take each unit prompt above, remove "isometric pixel art game sprite" and "transparent background", and add: "low-poly stylized game character, T-pose, single object." Keep the magenta team-color parts, since they'll be swapped at runtime the same way.

Suggested approach: start with PixelLab for the proof of concept, and consider Meshy for a later visual upgrade.

---

## 10. File naming

```
art-source/
  units/<id>/<id>_<animation>_<direction>.png        e.g. units/club_fighter/club_fighter_walk_se.png
  animals/<id>/<id>_<animation>_<direction>.png
  buildings/<id>/<id>_<state>.png                    e.g. buildings/hut_e1/hut_e1_done.png
  terrain/<id>_<variation>.png
  resources/<id>_<stage>.png
  fx/<id>.png                                        (sprite strip, frames left to right)
  projectiles/<id>.png                               (pointing east)
  ui/<id>.png
```

PixelLab sprite sheets can be dropped in as exported. The atlas tool slices them based on frame size and the frame counts in this spec:

- One file per direction: a strip of frames left to right (or a grid of the canvas size).
- One file for all directions, units/<id>/<id>_<animation>.png: a row per direction in the order s, se, e, ne, n, nw, w, sw.
- Resource variations are numbered: resources/tree_pine_full_1.png, tree_pine_full_2.png, tree_pine_stump.png.
- Terrain can be single tiles (terrain/grass_1.png) or one sheet of 64 × 32 tiles (terrain/grass.png).
- Transitions between terrains aren't used yet; only the plain variations are.

Run npm run atlas to pack everything (see tools/atlas/README.md). It reports which assets from this spec are still missing, and warns about wrong sizes, frame counts and stray magenta. Anything not drawn yet keeps its placeholder shape in the game, so art can be added a piece at a time, starting with the order below.

---

## 11. Asset count for the first build

| Group | Items |
|---|---|
| Units | 9 (4 prehistoric, 5 stone) |
| Animals | 4 + 4 carcasses |
| Buildings | 14 + 6 wall pieces |
| Terrain | 7 types × 4 variations + transitions |
| Resources | 5 types with stages and variations |
| Effects | 9 |
| Projectiles | 3 |
| UI icons | about 45 |

Order of generation for the earliest playable build: style anchor, villager, club_fighter, rock_thrower, grass, hearth_e1, hut_e1, stockpile_e1, garden_e1, warrior_camp_e1, tree_pine, berry_bush, stone_outcrop, deer. Everything else can be placeholder shapes until it's generated.
