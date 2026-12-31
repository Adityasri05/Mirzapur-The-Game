# Mirzapur UE5 layout preview

The web game runs in Three.js. This optional Unreal Editor tool builds a full-scale layout for checking street widths, sight lines, and furniture clearances. It does not port gameplay, models or materials.

1. From the game root run `node_modules/.bin/tsx.cmd unreal/export.ts` after layout changes.
2. In UE5 enable Python Editor Script Plugin and open an empty test level.
3. Run `import_layout.py` as a Python script in the editor. It reads the adjacent layout.json and adds actors under Mirzapur. It does not save the level.

Each unit cube is one metre before scaling. North is +X and east is +Y. Chowk House's separate indoor layout is staged 50 m above the origin for inspection. The city preview uses axis-aligned building bounds and flat road strips. Terrain, bridges, animations, vehicles, decorations and lighting require separate authoring.
