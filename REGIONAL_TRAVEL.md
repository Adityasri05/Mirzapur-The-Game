# Travel around Mirzapur

Open **M** for Fast Travel or take one of the three approach roads from the city. The transport hubs sit inside the wildlife forest, with hills beyond the forest.

| Destination | Access | Service |
| --- | --- | --- |
| Vindhya South | South approach | Train to North Campus via the western line |
| North Campus | North approach | Train to Vindhya South via the western line |
| Mirzapur Airport | East approach, through the terminal to Gate 1 | Scenic flight returning to the same airport |

Press **T** at the platform or gate and stay nearby to board. Walking away cancels the request. Boarding lasts 12 simulation seconds, followed by 48 seconds of travel. The train returns to each platform every two minutes. Flights depart every minute.

Stay on the platform side of the train. The doors slide open during the stop. Press **T** from the platform to board. At the airport, board from Gate 1. The aircraft and train have solid exteriors and boarding switches to the ride camera.

## Helicopters

Press **T** near a helipad, then hold **Space** to climb. Climb above 18 metres to leave the pad and above 65 metres to cross the city. Use **W/S** for forward and reverse and **A/D** to turn. Descend with **Left Shift** over either helipad and press **T** below two metres to exit. Flight is confined to the inner side of the mountains.

## Neighbourhoods

The houses stand across the tracks from the platform. Use the marked crossing when the barrier is open. **E** knocks at a private door. A household admits visitors during visiting hours when an adult is home. Try 7–8 AM or 7–8 PM in game time. Chowk House is your own home.

## Development checks

Run `node_modules/.bin/tsx.cmd check-transport.ts` for the Rapier collision tests. The suite checks player, NPC and sedan collision groups against all eight road vehicle classes and the three regional vehicle types. It also checks the moving train, engine and coach offsets, landing gear, rotated parking footprints and clear boarding points. These tests exercise physics shapes directly. The Chrome route below checks boarding and arrivals in the running game.

Run `node_modules/.bin/tsx.cmd check-regional.ts` to verify the schedule, stop positions, route continuity, passenger assignments and entry rules. After a production build run `$env:REGIONAL="1"; node check-chrome.mjs` in PowerShell to exercise helicopter landing and journeys by plane and train in Chrome. Clear the variable to run the original Chrome suite.

The regional buildings share hall and house layouts. Scheduled passengers are represented on the platform and at the gate. There are no walkable passenger cabins. Families use household schedules and do not yet follow persistent citywide work routes.
