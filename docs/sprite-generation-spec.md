# Sprite Generation Spec - Prehistoric to Middle Ages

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

Prompts (append the global team color sentence to each):

- villager: use the style anchor prompt. For carry-walk: "carrying a bundle on one shoulder."
- club_fighter: "Isometric pixel art game sprite of a prehistoric warrior, stocky and muscular, wearing a rough fur loincloth and shoulder pelt, wielding a heavy wooden club with knots, magenta headband and magenta body-paint stripes on the arms. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- rock_thrower: "Isometric pixel art game sprite of a prehistoric hunter, wiry build, leather wrap clothing, a pouch of stones at the hip, holding a fist-sized rock ready to throw, magenta headband and magenta waist sash. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."

### 4.2 Stone era

| ID | Name | Role | Extra animations |
|---|---|---|---|
| spear_fighter | Spear Fighter | melee spear (pierce), beats clubs, maces and horsemen | none |
| chieftain | Chieftain | hero unit | cast (8), used for war cry |

Prompts (append the team color sentence to each):

- spear_fighter: "Isometric pixel art game sprite of a stone age warrior, leather tunic with a hide cape, holding a long wooden spear with a knapped flint tip, magenta headband and magenta cape lining. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- chieftain: 72 × 72 canvas. "Isometric pixel art game sprite of a stone age chieftain, tall and imposing, wearing a large bear-pelt cloak and a necklace of teeth, wielding a polished stone mace, feathered crown, magenta banner-strip tied to the shoulder and magenta face paint. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background." Cast animation: "raising the mace and shouting a war cry."

### 4.3 Stone era additions

| ID | Name | Role | Extra animations |
|---|---|---|---|
| slinger | Slinger | cheap ranged, good against archers and throwers | none |
| brute | Sampson | building smasher, buildings only (72 × 72) | none |
| war_dog | Canine Scout | fast scout with no attack, spots stealthy Vikings (Prehistoric era) | none |

Prompts (append the team color sentence to each):

- slinger: "Isometric pixel art game sprite of a stone age slinger, lean build, short hide tunic, whirling a leather sling overhead, a bag of stones at the hip, magenta headband and magenta sling cord. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- brute: 72 × 72 canvas. "Isometric pixel art game sprite of a huge stone age brute, hulking and broad-shouldered, bare-chested with a fur kilt, carrying a massive log club studded with stones, magenta war paint across the face and a magenta arm wrap. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- war_dog: "Isometric pixel art game sprite of a lean hunting dog with a short brindle coat, pricked ears and a spiked leather collar, trotting with its nose up, a magenta collar band. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."

### 4.4 Copper era

| ID | Name | Role | Extra animations |
|---|---|---|---|
| mace_fighter | Mace Fighter | melee (upgrades the Club Fighter) | none |
| bowman | Bowman | ranged, first foot archer (Copper era) | none |
| horseman | Horseman | fast cavalry (96 × 96) | none |
| priest | Priest | converts enemy units | cast (8) |

- mace_fighter: "Isometric pixel art game sprite of a copper age warrior, linen tunic with a leather belt, a round copper-headed mace, a small wicker shield, magenta tunic trim and magenta headband. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- bowman: "Isometric pixel art game sprite of a copper age archer, linen tunic and leather bracers, a reflex wooden bow, a full quiver, magenta tunic hem and magenta arm band. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- horseman: 96 × 96 canvas. "Isometric pixel art game sprite of a copper age rider on a small sturdy horse, bareback on a blanket, holding a short spear, magenta saddle blanket and magenta headband on the rider. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- priest: "Isometric pixel art game sprite of a copper age priest in a long white linen robe and tall hat, holding a staff topped with a copper sun disc, magenta sash and magenta hat band. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
  Cast animation: "raising the staff, golden rays streaming toward the target."

### 4.5 Bronze era

| ID | Name | Role | Extra animations |
|---|---|---|---|
| phalanx | Phalanx | spear and shield (upgrades the Spear Fighter) | none |
| short_sword | Short Sword | sword and shield (upgrades the Mace Fighter) | none |
| javelin_thrower | Javelin Thrower | thrower (upgrades the Rock Thrower) | none |
| lancer | Bronze Cavalry | pierce cavalry, rides down swords and javelins (96 × 96) | none |
| chariot_archer | Chariot Archer | mounted archer (96 × 96) | none |
| war_elephant | War Elephant | very tough, crushes buildings (128 × 128) | none |
| ram | Ram | siege, buildings only (96 × 96) | none |
| catapult | Catapult | siege with splash (96 × 96) | none |
| general | General | hero, Shield Wall (72 × 72) | cast (8) |

- phalanx: "Isometric pixel art game sprite of a bronze age hoplite, bronze crested helmet, round bronze shield, a long spear held level, linen cuirass, magenta shield emblem and magenta helmet crest. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- short_sword: "Isometric pixel art game sprite of a bronze age swordsman, bronze helmet, rectangular wooden shield, a short leaf-shaped bronze sword, leather kilt, magenta shield face and magenta kilt trim. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- javelin_thrower: "Isometric pixel art game sprite of a bronze age skirmisher, light linen tunic, carrying three javelins, arm drawn back to throw, magenta tunic and magenta headband. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- lancer: 96 × 96 canvas. "Isometric pixel art game sprite of a bronze age horseman with a long lance couched under the arm, bronze helmet, scale vest, magenta saddle cloth and magenta lance pennant. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- chariot_archer: 96 × 96 canvas. "Isometric pixel art game sprite of a two-wheeled bronze age chariot pulled by one horse, a driver and an archer drawing a bow, magenta chariot side panels. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- war_elephant: 128 × 128 canvas. "Isometric pixel art game sprite of an armored war elephant with a wooden howdah on its back, bronze tusk caps, a rider with a goad, magenta caparison cloth draped over its sides. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- ram: 96 × 96 canvas. "Isometric pixel art game sprite of a wheeled wooden battering ram under a sloped hide-covered roof, a heavy log with a bronze head, magenta cloth on the roof. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- catapult: 96 × 96 canvas. "Isometric pixel art game sprite of a wooden torsion catapult on a sturdy frame, a throwing arm with a sling cup holding a boulder, rope coils, magenta pennant on the frame. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- general: 72 × 72 canvas. "Isometric pixel art game sprite of a bronze age general, tall crested helmet, polished bronze breastplate, a long cloak, a sword raised, magenta cloak and magenta crest. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
  Cast animation: "raising the shield high, a pale blue ring spreading around him."

### 4.6 Dark era

| ID | Name | Role | Extra animations |
|---|---|---|---|
| raider | Viking | stealthy raider, arrows barely hurt it | none |
| pilum_thrower | Pilum Thrower | thrower (upgrades the Javelin Thrower) | none |
| composite_bow | Composite Bow | ranged (upgrades the Bowman) | none |
| crossbowman | Crossbow | slow, hard-hitting ranged | none |
| cataphract | Cataphract | armored horseman (upgrades the Horseman, 96 × 96) | none |
| prophet | Prophet | Plague | cast (8) |

- raider: "Isometric pixel art game sprite of a dark age raider in a mail shirt and round helmet with a nose guard, a large round wooden shield, a hand axe, magenta shield paint. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- pilum_thrower: "Isometric pixel art game sprite of a dark age soldier with an iron-shanked heavy javelin raised to throw, a curved rectangular shield on his back, magenta tunic. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- composite_bow: "Isometric pixel art game sprite of a dark age archer in a padded coat and fur hat, a recurved composite bow of horn and wood, magenta coat trim and magenta hat band. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- crossbowman: "Isometric pixel art game sprite of a dark age crossbowman in a padded gambeson and kettle helmet, a heavy wooden crossbow, a bolt quiver at the hip, magenta gambeson panels. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- cataphract: 96 × 96 canvas. "Isometric pixel art game sprite of a heavily armored horseman, both rider and horse covered in scale armor, a long lance, magenta plume and magenta horse cloth. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- prophet: "Isometric pixel art game sprite of a gaunt dark age prophet in a ragged hooded robe, a crooked staff, a sickly green haze around the hands, magenta robe lining. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
  Cast animation: "pointing the staff, a green cloud rolling out toward the target."

### 4.7 Middle era

| ID | Name | Role | Extra animations |
|---|---|---|---|
| pikeman | Pikeman | anti-cavalry | none |
| long_sword | Long Sword | sword (upgrades the Short Sword) | none |
| long_bow | Long Bow | longest-range archer (upgrades the Composite Bow) | none |
| knight | Knight | armored cavalry (upgrades the Bronze Cavalry, 96 × 96) | none |
| cavalry_archer | Cavalry Archer | mounted archer (upgrades the Chariot Archer, 96 × 96) | none |
| heavy_ram | Heavy Ram | siege (upgrades the Ram, 96 × 96) | none |
| trebuchet | Trebuchet | long-range siege with splash (128 × 128) | none |
| king | King | hero, Rally (72 × 72) | cast (8) |

- pikeman: "Isometric pixel art game sprite of a medieval pikeman in a steel cap and padded jack, holding a very long pike angled forward, magenta jack and magenta cap band. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- long_sword: "Isometric pixel art game sprite of a medieval man-at-arms in chain mail and a great helm, a kite shield and a long straight sword, magenta surcoat and magenta shield. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- long_bow: "Isometric pixel art game sprite of a medieval longbowman in a green hood and leather jerkin, a tall yew longbow drawn, arrows stuck in the ground at his feet, magenta hood lining and magenta belt. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- knight: 96 × 96 canvas. "Isometric pixel art game sprite of a medieval knight in full plate on a barded warhorse, a lance and heater shield, magenta surcoat and magenta horse caparison. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- cavalry_archer: 96 × 96 canvas. "Isometric pixel art game sprite of a medieval mounted archer on a light horse, lamellar armor, shooting a short bow from the saddle, magenta saddle cloth and magenta coat. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- heavy_ram: 96 × 96 canvas. "Isometric pixel art game sprite of a large covered battering ram with an iron-capped log hanging from chains under a plank roof on six wheels, magenta banner on top. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- trebuchet: 128 × 128 canvas. "Isometric pixel art game sprite of a tall wooden counterweight trebuchet, a heavy box of stones on one end of the arm, a sling on the other, magenta banners on the frame. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- king: 72 × 72 canvas. "Isometric pixel art game sprite of a medieval king in plate armor with a gold crown and a fur-trimmed cloak, a raised sword, magenta cloak and magenta tabard. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
  Cast animation: "raising the sword overhead, a golden burst spreading around him."

---

### 4.7b Units added to match Empire Earth

| ID | Name | Role | Extra animations |
|---|---|---|---|
| stone_thrower | Stone Thrower | anti-unit siege with splash (Bronze, 96 × 96) | none |
| siege_tower | Siege Tower | carries soldiers over walls (Bronze, 128 × 128); no attack animation | none |
| elephant_archer | Elephant Archer | very tough mounted archer (Bronze, 128 × 128) | none |
| barbarian | Barbarian | axe infantry that kills archers (Dark) | none |
| persian_cavalry | Persian Cavalry | mounted javelin thrower (Dark, 96 × 96) | none |
| marshal | Marshal | hero, Battle Cry (Dark, 72 × 72) | cast (8) |
| ballista | Ballista | bolt-throwing siege (Middle, 96 × 96) | none |
| heavy_siege_tower | Heavy Siege Tower | bigger siege tower (Middle, 128 × 128); no attack animation | none |

- stone_thrower: 96 × 96 canvas. "Isometric pixel art game sprite of a small wooden traction stone thrower on a low frame, a long arm with a sling holding several fist-sized stones, magenta pennant on the frame. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- siege_tower: 128 × 128 canvas. "Isometric pixel art game sprite of a tall wheeled wooden siege tower covered in wet hides, a drawbridge folded up at the top, magenta banner on the roof. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- elephant_archer: 128 × 128 canvas. "Isometric pixel art game sprite of a big elephant carrying a wooden tower with two archers drawing bows, a driver on the neck, magenta caparison cloth. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- barbarian: "Isometric pixel art game sprite of a dark age barbarian warrior, bare arms, fur cloak, a big two-handed axe, braided hair, magenta tunic and magenta arm bands. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- persian_cavalry: 96 × 96 canvas. "Isometric pixel art game sprite of a light horseman in a quilted coat and pointed cap, holding a javelin ready to throw, two more in a quiver, magenta saddle cloth. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- marshal: 72 × 72 canvas. "Isometric pixel art game sprite of a dark age war leader in a mail coat and a fur-trimmed cloak, horn at the belt, a banner pole in one hand, magenta cloak and magenta banner. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
  Cast animation: "blowing the horn, a dark red ring spreading outward."
- ballista: 96 × 96 canvas. "Isometric pixel art game sprite of a wheeled giant crossbow on a timber frame, a heavy iron-tipped bolt loaded, winch handles at the back, magenta pennant. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- heavy_siege_tower: 128 × 128 canvas. "Isometric pixel art game sprite of a taller iron-plated siege tower on six wheels, a drawbridge at the top, arrow slits, magenta banners on the roof. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."

### 4.7c Renaissance to World War I

Gunpowder units hold their weapon at the ready in idle and fire with a small muzzle flash in the attack animation. Tanks and guns use the same 8 directions; tanks have no walk cycle beyond the tracks moving.

| ID | Name | Role | Extra animations |
|---|---|---|---|
| arquebus | Arquebus | first gun infantry (Renaissance) | none |
| royal_cuirassier | Royal Cuirassier | armored horseman (Renaissance, 96 × 96) | none |
| carabineer | Carabineer | mounted gunman (Renaissance, 96 × 96) | none |
| basilisk | Basilisk | long-range cannon with splash (Renaissance, 128 × 128) | none |
| culverin | Culverin | light field cannon (Renaissance, 96 × 96) | none |
| halberdier | Halberdier | pike line, beats horsemen (Imperial) | none |
| musketeer | Musketeer | gun line (Imperial) | none |
| hand_cannoneer | Hand Cannoneer | short-range gun with splash (Imperial) | none |
| elite_guard | Elite Guard | heavy gun infantry (Imperial) | none |
| sharpshooter | Sharpshooter | long-range rifleman (Imperial) | none |
| bombard | Bombard | heavy siege cannon (Imperial, 128 × 128) | none |
| conqueror | Conqueror | mounted hero (Imperial, 96 × 96) | cast (8) |
| grand_marshal | Grand Marshal | mounted hero (Imperial, 96 × 96) | cast (8) |
| grenadier | Grenadier | gun line (Industrial) | none |
| partisan | Partisan | anti-gunner infantry (Industrial) | none |
| imperial_cuirassier | Imperial Cuirassier | heavy horseman (Industrial, 96 × 96) | none |
| dragoon | Dragoon | mounted gunman (Industrial, 96 × 96) | none |
| serpentine | Serpentine | long-range cannon (Industrial, 128 × 128) | none |
| bronze_cannon | Bronze Cannon | field cannon (Industrial, 96 × 96) | none |
| doughboy | Doughboy | rifle infantry (WW1) | none |
| trench_mortar | Trench Mortar | crew-served mortar with splash (WW1) | none |
| machine_gun | Machine Gun | crew-served machine gun (WW1) | none |
| grenade_launcher | Grenade Launcher | splash infantry (WW1) | none |
| sniper | Sniper | long-range rifleman (WW1) | none |
| light_tank | Light Tank | fast tank (WW1, 128 × 128) | none |
| heavy_tank | Heavy Tank | slow, heavily armored tank (WW1, 128 × 128) | none |
| at_gun | AT Gun | anti-tank gun (WW1, 96 × 96) | none |
| howitzer | Howitzer | long-range artillery (WW1, 128 × 128) | none |
| artillery | Field Artillery | heavy artillery (WW1, 128 × 128) | none |
| flak_halftrack | Flak Halftrack | anti-aircraft halftrack, only shoots planes (WW1, 96 × 96) | none |
| war_hero | War Hero | foot hero (WW1, 96 × 96) | cast (8) |
| field_general | Field General | mounted hero (WW1, 96 × 96) | cast (8) |

- arquebus: "Isometric pixel art game sprite of a renaissance soldier in a morion helmet and padded doublet holding a long matchlock arquebus, a forked rest at his side, magenta sash. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- royal_cuirassier: 96 × 96 canvas. "Isometric pixel art game sprite of a horseman in a polished steel breastplate and open helmet with a long sword, on an armored horse, magenta saddle cloth and plume. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- carabineer: 96 × 96 canvas. "Isometric pixel art game sprite of a light horseman in a buff coat and broad hat holding a short carbine, magenta saddle cloth. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- basilisk: 128 × 128 canvas. "Isometric pixel art game sprite of a very long bronze siege cannon on a heavy wooden carriage with big spoked wheels, a pile of stone balls beside it, magenta pennant. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- culverin: 96 × 96 canvas. "Isometric pixel art game sprite of a slender iron field cannon on a light two-wheeled carriage, a rammer leaning on it, magenta pennant. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- halberdier: "Isometric pixel art game sprite of a soldier in a steel breastplate and morion holding a tall halberd with an axe blade and spike, magenta striped sleeves. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- musketeer: "Isometric pixel art game sprite of a soldier in a wide-brimmed hat, long coat and bandolier holding a flintlock musket, magenta coat. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- hand_cannoneer: "Isometric pixel art game sprite of a soldier carrying a short heavy hand cannon on his shoulder, a slow match burning, magenta tunic. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- elite_guard: "Isometric pixel art game sprite of a tall guardsman in a bearskin hat and long coat with a musket and fixed bayonet, magenta coat. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- sharpshooter: "Isometric pixel art game sprite of a rifleman in a green jacket and shako kneeling with a long rifle, magenta cuffs and collar. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- bombard: 128 × 128 canvas. "Isometric pixel art game sprite of a huge squat iron bombard cannon on a timber bed with a wide mouth, big stone balls stacked by it, magenta pennant. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- conqueror: 96 × 96 canvas. "Isometric pixel art game sprite of a commander in plate armor and a plumed helmet on a barded warhorse, a raised sword, magenta cloak and plume. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- grand_marshal: 96 × 96 canvas. "Isometric pixel art game sprite of a general in a long coat with gold braid and a bicorne hat on a grey horse, a baton in hand, magenta sash. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- grenadier: "Isometric pixel art game sprite of a soldier in a mitre cap and coat with a musket and a grenade pouch, magenta coat. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- partisan: "Isometric pixel art game sprite of an irregular fighter in a peasant coat and cap holding a long partisan spear, magenta scarf. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- imperial_cuirassier: 96 × 96 canvas. "Isometric pixel art game sprite of a heavy horseman in a shining cuirass and crested helmet with a straight sword, magenta saddle cloth and horsehair crest. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- dragoon: 96 × 96 canvas. "Isometric pixel art game sprite of a mounted infantryman in a helmet and coat with a short musket across the saddle, magenta coat. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- serpentine: 128 × 128 canvas. "Isometric pixel art game sprite of a long thin iron cannon on a tall two-wheeled carriage with a trail, magenta pennant. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- bronze_cannon: 96 × 96 canvas. "Isometric pixel art game sprite of a polished bronze napoleonic field cannon on a two-wheeled carriage, magenta pennant. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- doughboy: "Isometric pixel art game sprite of a world war one infantryman in a flat steel helmet, khaki uniform and puttees holding a bolt-action rifle, magenta armband. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- trench_mortar: "Isometric pixel art game sprite of a two-man world war one crew with a stubby mortar tube on a base plate, shells in a crate, magenta armbands. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- machine_gun: "Isometric pixel art game sprite of a two-man world war one crew behind a water-cooled machine gun on a tripod with an ammunition belt, magenta armbands. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- grenade_launcher: "Isometric pixel art game sprite of a world war one soldier with a rifle fitted with a cup grenade launcher, grenades on his belt, magenta armband. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- sniper: "Isometric pixel art game sprite of a world war one sniper lying prone with a scoped rifle, a scrim net over his helmet, magenta armband. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- light_tank: 128 × 128 canvas. "Isometric pixel art game sprite of a small world war one light tank with a round turret and short gun, riveted armor and tracks, magenta stripe on the turret. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- heavy_tank: 128 × 128 canvas. "Isometric pixel art game sprite of a large rhomboid world war one heavy tank with tracks running all the way round and side gun sponsons, riveted armor, magenta stripe on the hull. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- at_gun: 96 × 96 canvas. "Isometric pixel art game sprite of a low world war one anti-tank gun with a gun shield on two wheels and split trails, magenta stripe on the shield. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- howitzer: 128 × 128 canvas. "Isometric pixel art game sprite of a world war one howitzer with a short thick barrel raised high on a two-wheeled carriage with a gun shield, magenta stripe on the shield. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- artillery: 128 × 128 canvas. "Isometric pixel art game sprite of a big world war one field gun with a long barrel, large wooden wheels and a gun shield, shells stacked beside it, magenta stripe on the shield. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- flak_halftrack: 96 × 96 canvas. "Isometric pixel art game sprite of a world war one half-track truck with wheels at the front and tracks at the back carrying an anti-aircraft gun pointed at the sky, magenta stripe on the doors. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- war_hero: 96 × 96 canvas. "Isometric pixel art game sprite of a decorated world war one officer in a peaked cap and greatcoat holding a pistol and a whistle, medals on his chest, magenta armband. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
- field_general: 96 × 96 canvas. "Isometric pixel art game sprite of a world war one general in a peaked cap and riding coat on a horse, binoculars at the chest, magenta saddle cloth. Earthy palette, light from the top-left, thin dark outline, soft ground shadow, transparent background."
  Hero cast animations (conqueror, grand_marshal, war_hero, field_general): "raising a hand or sword, a golden ring spreading outward."

### 4.7d Planes

Planes are drawn from above at a slight isometric angle, as if seen from the ground camera, with no ground shadow (the game draws the shadow and lifts the plane). Idle is the plane parked with propeller still; walk is flying with the propeller spinning (a blur disc); attack is firing (muzzle flashes on the wings) or, for the bomber, the bomb bay open; death is the plane breaking up in smoke. Team color goes on the wing roundels and tail.

| ID | Name | Role | Extra animations |
|---|---|---|---|
| fighter | Fighter | biplane that only attacks planes (WW1, 96 × 96) | none |
| fighter_bomber | Fighter-Bomber | biplane that attacks planes and ground (WW1, 96 × 96) | none |
| bomber | Bomber | big twin-engine biplane, carries 8 bombs (WW1, 128 × 128) | none |

- fighter: 96 × 96 canvas. "Isometric pixel art game sprite of a small single-seat world war one biplane fighter with twin machine guns over the engine, fabric wings, magenta roundels on the wings and a magenta tail. Earthy palette, light from the top-left, thin dark outline, transparent background."
- fighter_bomber: 96 × 96 canvas. "Isometric pixel art game sprite of a two-seat world war one biplane with a rear gunner and small bombs under the lower wing, magenta roundels on the wings and a magenta tail. Earthy palette, light from the top-left, thin dark outline, transparent background."
- bomber: 128 × 128 canvas. "Isometric pixel art game sprite of a large twin-engine world war one biplane bomber with a long wingspan, a gunner in the nose, bombs under the fuselage, magenta roundels on the wings and a magenta tail. Earthy palette, light from the top-left, thin dark outline, transparent background."

### 4.8 Ships

Ships face the same 8 directions as other units and sit on the water: draw the waterline at the bottom of the canvas with a little wake, and no ground shadow. Canvas 96 × 96 (fishing boat 64 × 64). Team color goes on the sail band and the deck trim.

| ID | Name | Role | Extra animations |
|---|---|---|---|
| fishing_boat | Fishing Boat | fishes the shoals (Stone era); no attack animation | forage (6): casting the net |
| transport | Transport | carries 10 land units (Copper era); no attack animation | none |
| war_raft | War Raft | first warship, a few archers on a raft (Copper era) | none |
| galley | Galley, Galley 2, Galley 3 | EE galley: beats battleships, land units and buildings (three steps, one sprite each: galley, galley_2, galley_3) | none |
| frigate | Frigate, Frigate 2, Frigate 3 | EE frigate: beats galleys (frigate, frigate_2, frigate_3) | none |
| battleship | Battleship, Battleship 2, Battleship 3 | EE battleship: heavy stone thrower that beats frigates and buildings (battleship, battleship_2, battleship_3) | none |
| frigate_4 to frigate_7 | Frigate 4 to 6, Armored Cruiser | later frigates: sail (4, 5), steam (6), armored cruiser (7, 128 × 128) | none |
| galley_4 to galley_6 | Galleon, Imperial Galleon, Royal Galleon | later galleys, all under sail | none |
| battleship_4 to battleship_7 | Ship of the Line, Imperial Ship of the Line, Ironclad, Dreadnought | later battleships (128 × 128): sail (4, 5), steam (6, 7) | none |
| submarine | Submarine | WW1 submarine: beats battleships, can't be hit by them | none |
| aa_cruiser | AA Cruiser | WW1 cruiser that only shoots planes (128 × 128) | none |

- fishing_boat: 64 × 64 canvas. "Isometric pixel art game sprite of a small wooden fishing boat with one short mast and a square sail, a net hanging over the side, a fisherman in the stern, magenta band on the sail, sitting on calm water with a small wake. Earthy palette, light from the top-left, thin dark outline, transparent background."
- transport: "Isometric pixel art game sprite of a broad wooden cargo ship with a deep hull, one mast and a square sail, crates and a covered hold on deck, magenta band on the sail and magenta deck trim, sitting on water with a small wake. Earthy palette, light from the top-left, thin dark outline, transparent background."
- galley: "Isometric pixel art game sprite of an ancient oared galley with one mast and a square sail, a row of oars along the side, archers behind a wooden rail, magenta band on the sail and magenta deck trim, sitting on water with a small wake. Earthy palette, light from the top-left, thin dark outline, transparent background."
- war_raft: "Isometric pixel art game sprite of a lashed log raft with a small square sail, three archers behind a low wicker screen, magenta band on the sail, sitting on water with a small wake. Earthy palette, light from the top-left, thin dark outline, transparent background."
- frigate: "Isometric pixel art game sprite of a fast ancient warship with two banks of oars, a bronze ram at the bow, a painted eye on the prow, magenta band on the sail and magenta trim, sitting on water with a small wake. Earthy palette, light from the top-left, thin dark outline, transparent background."
- battleship: "Isometric pixel art game sprite of a broad heavy warship with a stone-throwing engine on the foredeck and a raised stern castle, magenta band on the sail and magenta trim, sitting on water with a small wake. Earthy palette, light from the top-left, thin dark outline, transparent background."
- fishing_boat_2 (Bronze-era upgrade) uses the fishing_boat prompt with "larger, with a second net boom" added; transport_2 and transport_3 use the transport prompt with "larger, with a second mast" and "larger still, with a raised deck house" added.
- Steps 2 and 3 of each ship (galley_2, frigate_3 and so on) use the same prompt with "larger, with a second mast" (step 2) and "larger still, with iron-bound rails and banners" (step 3) added.
- Later ships ("sitting on water with a small wake. Earthy palette, light from the top-left, thin dark outline, transparent background." ends each prompt):
  - galley_4: "a three-masted galleon with a high stern castle and a row of gun ports, magenta sails band and magenta trim"; galley_5 and galley_6: the same, "larger, with gilded stern carvings" and "larger still, with two gun decks".
  - frigate_4: "a sleek three-masted frigate with one gun deck, magenta band on the sails"; frigate_5: the same, "larger, with copper-sheathed hull"; frigate_6: "a steam frigate with a funnel between two masts and a paddle wheel, magenta band on the funnel"; frigate_7 (128 × 128): "an armored cruiser with two funnels and turrets fore and aft, magenta band on the funnels".
  - battleship_4: "a big three-decker ship of the line with rows of gun ports, magenta band on the sails"; battleship_5: the same, "larger, with gilded carvings"; battleship_6: "a low black ironclad with a single funnel and a gun turret, magenta band on the funnel"; battleship_7: "a huge grey dreadnought with three big gun turrets, tripod masts and two funnels, magenta bands on the funnels".
  - submarine: "a world war one submarine on the surface, a small conning tower and a deck gun, low in the water, magenta number on the tower".
  - aa_cruiser: "a grey world war one cruiser with anti-aircraft guns pointed at the sky, magenta band on the funnel".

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
| hearth_e1 | Town Center | 3 × 3 | "a large central fire pit ringed with stones, surrounded by three hide tents on wooden poles, drying racks with pelts, magenta painted hides on the tents" |
| hut_e1 | House | 2 × 2 | "a small dome hut made of bent branches covered in hides and grass, a magenta hide hanging over the doorway" |
| stockpile_e1 | Stockpile | 2 × 2 | "a storage area with stacked logs, piled stones and woven baskets of berries, a magenta cloth tied to a marker pole" |
| warrior_camp_e1 | Barracks | 3 × 3 | "a clearing ringed by sharpened stakes, a weapon rack with clubs, a training post wrapped in hide, a magenta banner on a tall pole" |
| garden_e1 | Garden | 2 × 2 | "a small flat plot of dark tilled soil in neat rows of green sprouts and wild grain, a low fence of woven sticks, a short stake with a magenta rag" |

### 6.2 Stone era buildings

The Town Center, House, Stockpile, Garden and Barracks get upgraded looks in the Stone era (same IDs with _e2).

| ID | Name | Footprint | Description |
|---|---|---|---|
| hearth_e2 | Town Center | 3 × 3 | "a long thatched-roof longhouse of timber and mud, smoke hole in the roof, a stone fire ring at the entrance, magenta banners at both ends" |
| hut_e2 | House | 2 × 2 | "a round house with mud-and-wattle walls and a conical thatched roof, magenta cloth over the door" |
| stockpile_e2 | Stockpile | 2 × 2 | "a thatched open-sided storage shelter on posts, sorted piles of logs, cut stone and clay pots of grain, magenta marker cloth" |
| warrior_camp_e2 | Barracks | 3 × 3 | "a wooden palisade compound with a thatched shelter, racks of spears and axes, a magenta war banner" |
| garden_e2 | Garden | 2 × 2 | "a tidy plot of tilled rows with ripe grain and beans, a woven wattle fence, a clay water pot, a magenta rag on a stake" |
| hunter_lodge | Archery Range | 3 × 3 | "a timber lodge with antlers mounted above the door, archery targets of stuffed hide, quivers hanging on posts, magenta banner" |
| shrine | Temple | 2 × 2 | "a small circle of carved wooden posts around a flat altar stone with a smoking bowl, bones and feathers hung from the posts, magenta ribbons on the posts" |
| watchtower | Tower | 2 × 2 | "a tall wooden lookout tower lashed together from logs, a thatched platform roof on top, a ladder, a magenta pennant flying from the top" |

### 6.3 Copper era and later buildings

These keep one look in every era for now.

| ID | Name | Footprint | Description |
|---|---|---|---|
| stable | Stable | 3 × 3 | "a timber stable with a thatched roof, open stalls with hay, a fenced paddock with a horse trough, magenta banner over the door" |
| healing_house | Hospital | 2 × 2 | "a whitewashed mud-brick house with a flat roof, herbs drying under the eaves, clay jars by the door, a magenta cloth over the doorway" |
| siege_workshop | Siege Factory | 3 × 3 | "an open-sided timber workshop with a half-built catapult frame, stacked logs, rope coils and tools, a magenta pennant on a pole" |
| tank_factory | Tank Factory | 3 × 3 | "a brick industrial workshop with a saw-tooth roof, a big sliding door with a tank half inside, a crane, magenta flag on the roof" |
| airport | Airport | 4 × 4 | "a grass airfield with a strip of packed earth, a wooden hangar with a curved roof, a windsock, fuel drums, magenta flag on the hangar"; parked planes are drawn on top of it, so leave the strip clear |
| aa_gun | AA Gun | 1 × 1 | "a sandbagged emplacement with an anti-aircraft gun pointed at the sky, ammunition boxes, a magenta pennant" |
| dock | Dock | 3 × 3 | "a timber pier on posts over the water's edge with a thatched boat shed, a wooden crane with a hanging crate, coiled ropes, a magenta flag on the shed roof" (built on the coast: the water side is the south-east and south-west edges in the default view, but the game turns nothing, so keep it readable from any side) |

### 6.3b Towns, farms and wonders

| ID | Name | Footprint | Description |
|---|---|---|---|
| settlement | Settlement | 3 × 3 | "a small cluster of hide tents around a fire ring, a storage rack of logs, a magenta pennant on a pole" |
| capitol | Capitol | 3 × 3 | "a large stone hall with columns, a tiled roof and wide steps, banners on either side, magenta banners and magenta roof trim" |
| granary | Granary | 3 × 3 | "a round raised mud-brick storehouse with a conical thatched roof, sacks of grain at the door, a ladder, magenta cloth over the door" |
| farm | Farm | 2 × 2 | "a tilled field of grain in neat rows with a low wattle fence, a scarecrow with a magenta scarf" (three looks: freshly sown, growing, ripe) |
| university | University | 3 × 3 | "a stone building with a colonnaded front, a small dome, scrolls and an astrolabe on the steps, magenta banners" |
| fortress | Fortress | 3 × 3 | "a square stone keep with corner towers, crenellated walls and a gatehouse, magenta flags on the towers" |
| tower_of_babylon | Tower of Babylon | 4 × 4 | "a stepped brick ziggurat with a shrine on top and stairs up the front, glazed blue tiles, magenta banners on the top terrace" |
| temple_of_zeus | Temple of Zeus | 4 × 4 | "a great marble temple with tall columns and a pediment, a huge seated statue visible inside, magenta cloth hangings between the columns" |
| library_of_alexandria | Library of Alexandria | 4 × 4 | "a long colonnaded hall with shelves of scrolls under a portico, a courtyard garden, magenta awnings" |
| pharos_lighthouse | Pharos Lighthouse | 4 × 4 | "a tall three-tiered white stone lighthouse with a fire burning at the top, on a square base, magenta pennants" |
| coliseum | Coliseum | 4 × 4 | "an oval stone arena with tiers of arches, the sand floor showing inside, magenta awnings over the top tier" |
| ishtar_gates | Ishtar Gates | 4 × 4 | "a massive arched gate in a thick wall of deep blue glazed bricks with golden animal reliefs, crenellations, magenta banners" |

The Town Center keeps the hearth ID (hearth_e1, hearth_e2 and so on).

### 6.4 Walls

| ID | Footprint | Description |
|---|---|---|
| palisade_ne | 1 × 1 | "sharpened log palisade wall segment running from bottom-left to top-right" |
| palisade_nw | 1 × 1 | "sharpened log palisade wall segment running from bottom-right to top-left" |
| palisade_post | 1 × 1 | "single thick log post, used as a wall corner or end" |
| palisade_gate_ne / _nw | 2 × 1 | "palisade gate with two log doors, both orientations, open and closed versions" (not used yet) |
| stone_wall_ne | 1 × 1 | "fitted grey stone wall segment with a walkway on top, running from bottom-left to top-right" |
| stone_wall_nw | 1 × 1 | "fitted grey stone wall segment with a walkway on top, running from bottom-right to top-left" |
| stone_wall_post | 1 × 1 | "square stone tower stub, used as a wall corner or end" |
| gate_ne / gate_nw | 1 × 1 | "stone gateway with heavy wooden doors banded in iron, a magenta banner above the arch, both orientations" |

Walls only need _done, _dmg and _rubble states, plus a _found version.

---

## 7. Terrain and resources

### 7.1 Terrain tiles

Each tile is one flat isometric diamond, 64 × 32 pixels, filling the canvas edge to edge (the corners outside the diamond transparent). The game picks one of 4 variations per tile at random and draws neighbouring tiles of different terrain side by side with no blending, so:

- Make each variation seamless: any variation must sit next to any other (and next to itself) with no visible seam.
- Keep the edges of the diamond plain and evenly colored. Put details (pebbles, tufts, cracks) toward the middle so the joins between tiles don't show.
- No transition tiles: the game doesn't use them.
- Flat ground only: no objects, no shadows, no light falloff toward an edge. Water is a still picture (no animation).
- No team color.

Files: terrain/<id>_1.png to terrain/<id>_4.png, or one terrain/<id>.png sheet of four 64 × 32 tiles side by side.

Prompt for each (put the description in): "Isometric pixel art ground tile, a single flat 64 × 32 diamond seen from the standard isometric angle, <description>, seamless with copies of itself on every edge, even color at the edges, earthy palette, no objects, no shadows, transparent outside the diamond."

| ID | Where it appears | Description for the prompt |
|---|---|---|
| grass | most of the map | "short green-gold grass with a few darker blades" |
| dirt | worn paths and open ground | "packed brown earth with a few small pebbles" |
| sand | shores, around water | "pale riverbank sand with faint ripples" |
| shallow_water | along shores; walkable, and boats can sail it | "clear shallow water over pebbles and sand, light blue-green, a few light glints" |
| deep_water | lakes and sea; boats only | "dark blue deep water with gentle wave highlights" |
| rocky | high ground | "grey stony ground with scattered flat rocks and gravel" |
| forest_floor | under woods | "dark soil with fallen leaves and pine needles" |

### 7.2 Resources (one direction, no team color)

Trees, bushes and deposits stand on the ground, drawn at the same angle and light as the units, with the base where the ground shadow is (the game lines the bottom of the shadow up with the center of the tile). The game shows a stage by how much is left: full (more than two thirds), half (more than a third), low, then the last stage when it runs out (stump for trees, empty for berry bushes; deposits and fish simply disappear). A stage with no picture falls back to the one before it, so half and low are optional; without a stump or empty picture the spot just clears.

Variations: draw more than one of each stage as <id>_<stage>_1.png, <id>_<stage>_2.png and so on; the game picks one per spot, so a forest of 3 pine variations doesn't look copied. Trees use tree_pine or tree_oak at random per tile.

Prompt for each (put the description in): "Isometric pixel art game sprite of <description>, standing on the ground with a soft shadow at its base. Earthy palette, light from the top-left, thin dark outline, transparent background."

| ID | Canvas | Stages | Description for the prompt |
|---|---|---|---|
| tree_pine | 64 × 128 | full (3 variations), stump | "a tall pine tree with layered dark green needles and a straight brown trunk"; stump: "a cut pine stump with a pale top and a few wood chips" |
| tree_oak | 96 × 128 | full (3 variations), stump | "a broad leafy oak tree with a round green crown and a thick trunk"; stump: "a wide cut oak stump with a pale ringed top and a few wood chips" |
| berry_bush | 64 × 64 | full, half, empty | full: "a low round green bush covered in red berries"; half: "the same bush with only a few berries left"; empty: "the same bush, bare of berries" |
| stone_outcrop | 128 × 96 | full, half, low | full: "a cluster of large grey boulders and flint"; half: "a smaller cluster with broken chunks"; low: "a few scattered grey stones" |
| gold_mine | 128 × 96 | full, half, low | full: "a rocky outcrop with glinting gold veins and nuggets"; half and low: the same, smaller each time |
| iron_mine | 128 × 96 | full, half, low | full: "dark reddish rocks with rusty iron ore seams"; half and low: the same, smaller each time |
| fish_shoal | 64 × 32 | full | "ripples on dark blue water with the shadows of a few fish, flat on the water" (a still picture, drawn on top of the water tile, no shadow) |

Deer, boar, mammoths and wolves are animals (section 5), not resources.

### 7.3 Decorations

The game doesn't draw decorations (rocks, tufts, flowers and so on) yet, so skip them for now.

---

## 8. Projectiles, effects and UI

### Projectiles (single sprite pointing east, rotated in code)

| ID | Canvas | Description |
|---|---|---|
| rock | 16 × 16 | small thrown rock |
| arrow | 24 × 8 | flint-tipped arrow |
| spear | 32 × 8 | thrown spear |
| bullet | 8 × 4 | a short bright tracer streak (guns) |
| shell | 16 × 8 | a dark cannon ball or artillery shell |
| bomb | 16 × 16 | a falling finned bomb, nose down (drawn without rotation) |

### Effects (animated, no direction)

| ID | Canvas | Frames | Description |
|---|---|---|---|
| dust_puff | 32 × 32 | 6 | footstep/impact dust |
| hit_spark | 32 × 32 | 4 | small impact flash |
| blood_hit | 32 × 32 | 4 | small, not gory, a few dark red drops |
| building_fire | 64 × 64 | 8 loop | flames for damaged buildings |
| smoke | 64 × 64 | 8 loop | grey smoke column |
| heal_glow | 48 × 48 | 8 | soft green sparkles rising |
| era_up_burst | 128 × 128 | 10 | golden ring burst at the Town Center when advancing eras |
| construct_dust | 64 × 64 | 6 loop | dust while building |
| convert_rays | 64 × 64 | 8 | golden rays falling on a converted unit |
| shield_ring | 96 × 96 | 8 | pale blue ring spreading out (Shield Wall) |
| plague_cloud | 96 × 96 | 8 loop | sickly green haze drifting low over the ground |
| rally_burst | 96 × 96 | 8 | golden burst spreading out (Rally) |
| splash_impact | 64 × 64 | 6 | dust and debris where a catapult or trebuchet stone lands |

### UI icons (64 × 64, front-facing, no isometric angle, simple dark background square)

- Resources: food, wood, stone, gold, iron, population.
- One portrait icon per unit and building listed above (generated from their south-facing sprite).
- Commands: move, attack, stop, gather, build, repair, set rally point, advance era, delete, unload (transports).
- Improvements (named tech_improve_<stat>): hp (a heart with a plus), attack (a crossed sword and plus), speed (a winged boot), range (an arrow with a long trail).
- Research buttons look for tech_<tech id> (for example tech_upgrade_phalanx) and show their name as text when there's no icon, so per-tech icons are optional.
- Era emblems (era_1 to era_10, in this order): prehistoric (a hand print), stone (a flint spearhead), copper (a copper axe head), bronze (a bronze crested helmet), dark (a round shield with an iron boss), middle (a castle tower), renaissance (a matchlock gun), imperial (a bicorne hat), industrial (a cog wheel), ww1 (a biplane).
- Abilities (named ability_<id>): battle_cry (a horn with a dark red ring), warcry (an open shouting mouth), convert (a sun disc with rays), shield_wall (overlapping shields), plague (a green skull-shaped cloud), rally (a raised sword with a golden glow).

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

## 11. Asset count

| Group | First build | In all (Prehistoric to World War I) |
|---|---|---|
| Units | 9 (4 prehistoric, 5 stone) | 106 (sections 4.3-4.8) |
| Animals | 4 + 4 carcasses | 4 + 4 carcasses |
| Buildings | 15 + 6 wall pieces | 40 + 6 wall pieces |
| Terrain | 7 types × 4 variations | the same |
| Resources | 7 types: trees with 3 variations and a stump, the rest with 1 to 3 stages | the same |
| Effects | 9 | 13 |
| Projectiles | 3 | 6 |
| UI icons | about 45 | 176 (one per unit and building, plus commands, resources, eras, abilities and improvements) |

Order of generation for the earliest playable build: style anchor, villager, club_fighter, rock_thrower, grass, hearth_e1, hut_e1, stockpile_e1, garden_e1, warrior_camp_e1, tree_pine, berry_bush, stone_outcrop, deer. Everything else can be placeholder shapes until it's generated.
