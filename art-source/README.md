# Art source

Raw PNG exports from PixelLab go here, in the folders and with the file names in docs/sprite-generation-spec.md (section 10). Then run npm run atlas to pack them for the game, and commit both these files and what the tool wrote in Client/public/assets.

```
art-source/
  units/<id>/<id>_<animation>_<direction>.png    or <id>_<animation>.png with a row per direction
  animals/<id>/<id>_<animation>_<direction>.png  and <id>_carcass.png
  buildings/<id>/<id>_<state>.png                states: found, half, done, dmg, rubble
  terrain/<id>_<variation>.png                   64 × 32 tiles, or one <id>.png sheet of tiles
  resources/<id>_<stage>.png                     or <id>_<stage>_<variation>.png
  fx/<id>.png                                    frames left to right
  projectiles/<id>.png                           pointing east
  ui/<id>.png                                    64 × 64
  anchors.json                                   optional ground-point overrides (see tools/atlas/README.md)
```

Don't put packed atlases here.
