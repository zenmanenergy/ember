# Pathfinding

- grid.ts - passability grid (one cell per tile) and straight-line clearance checks
- pathfinder.ts - A* over the grid (8 directions, no cutting corners) plus string-pulling smoothing, which gives straight, any-angle paths. Searches are limited by a node budget so results are deterministic.
- Regions: grid.ts labels connected open areas (straight steps only), knows their sizes, and finds the way out of a pocket (a tiny area that only touches a bigger one through a diagonal gap)
