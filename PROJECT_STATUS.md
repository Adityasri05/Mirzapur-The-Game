# Mirzapur AI Studio playtest

This build uses the second AI Studio export as its baseline. It uses the export’s missions, furniture reservations, collision layers, vehicle occupancy, traffic AI, and world streaming. Character and vehicle renderers use locally bundled glTF assets.

## Play on Windows

Extract the complete ZIP and open **Play Mirzapur.cmd**. The launcher uses Node.js to serve the compiled game at [127.0.0.1:4175](http://127.0.0.1:4175/). Leave its window open while playing. If the preview is already running on that port, open the same URL in Chrome.

Choose **New Game**, then **Start Mission**. In Main Chowk, use **WASD** to move, **Space** to jump, **J** to attack, **K** to block, **C** to dodge, and **E** to talk. The Hero Cruiser is parked to the right of the tea stall. Press **F** near a vehicle to enter or exit. Use **W/S** to accelerate and brake or reverse, **A/D** to steer, and **Space** for the handbrake.

## Visual changes

- Skinned characters share the AI Studio export’s live animation state. Walk loops and authored jumping, landing, attack, reaction, and sitting poses transition on the same skeleton.
- Every road vehicle class uses an imported model. Traffic, pursuit vehicles, the parked fleet, and the player share the renderer. Visible drivers use the occupancy records and per-vehicle seat, handlebar, steering-wheel and pedal positions.
- The bazaar has recessed stock displays and counters alongside the export’s signs and awnings. Seated NPCs use the existing furniture reservations and seat heights. Stools use a modeled asset.
- Procedural character and vehicle visuals remain available while model assets load or when an asset fails. Three stock character archetypes are reused across the cast. This pass covers the road fleet, with decor such as river boats outside the drivable roster.

## Asset sources

| Bundled assets | Source | License |
| --- | --- | --- |
| `walker.glb`, `crowd.glb` | [Tevy Casual Walker](https://tevy.dev/models/casual-walker) | CC0 1.0 |
| `elder.glb` | [Tevy Dog Walker](https://tevy.dev/models/dog-walker) | CC0 1.0 |
| `hiker.glb` | [Tevy Hiker](https://tevy.dev/models/hiker) | CC0 1.0 |
| `cruiser.glb` | [Tevy Cruiser Motorcycle](https://tevy.dev/models/cruiser-motorcycle) | CC0 1.0 |
| `scooter.glb` | [Tevy Motor Scooter](https://tevy.dev/models/motor-scooter) | CC0 1.0 |
| `auto.glb` | [Grab3D Tuk-Tuk](https://grab3d.com/models/vehicles/tuk-tuk/) | CC0 1.0 |
| `sedan.glb` | [Tevy Family Sedan](https://tevy.dev/models/family-sedan) | CC0 1.0 |
| `suv.glb` | [Tevy Mid-Size SUV](https://tevy.dev/models/suv) | CC0 1.0 |
| `jeep.glb` | [Tevy Off-Road 4x4](https://tevy.dev/models/offroad-4x4) | CC0 1.0 |
| `pickup.glb` | [Tevy Crew-Cab Pickup](https://tevy.dev/models/pickup-truck) | CC0 1.0 |
| `truck.glb` | [Tevy Cargo Hauler](https://tevy.dev/models/cargo-hauler-van) | CC0 1.0 |
| `stool.glb` | [Tevy Food Stall Stool](https://tevy.dev/models/food-stall-stool) | CC0 1.0 |

The original AI-generated shop atlas lives at `public/assets/bazaar/shop-interiors.jpg`. The four panels depict a kirana grocer, tailor, repair shop, and sweet shop.

## Development and verification

Run `npm ci`, `npm run lint`, and `npm run build`. Use `npm run dev` for local development. The production build reports a large JavaScript chunk. Chrome playtesting covered walking and riding in Main Chowk. See README.md for the latest changes and performance notes.
