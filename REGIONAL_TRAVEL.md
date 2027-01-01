# Travel around Mirzapur

Open **M** and look for the four railway stops in Fast Travel. Use the stop order below to plan a trip.

| Stop | Next train stop | Nearby destinations |
| --- | --- | --- |
| Vindhya South | Purab Junction | District Magistrate Office and south helipad |
| Purab Junction | North Campus | East Police Station |
| North Campus | Pashchim Road | Mirzapur College and north helipad |
| Pashchim Road | Vindhya South | West Police Station |

## Rail and air

Press **T** at the platform or the far gate of the airport terminal. Stay nearby to board automatically when the next vehicle arrives. Walking away cancels the request. Each stop has 12 seconds for boarding and the next stop is 48 simulation seconds away. Each trip ends at the next station. Press **T** again to continue. Flights connect East Airport in the southeast and West Airport in the northwest. Both are independent Fast Travel destinations. A marked approach road also links each airport to its nearest station. Walk straight through the passenger terminal to Gate 1.

## Helicopters

Press **T** near a helipad, then hold **Space** to climb. Climb above 18 metres to leave the pad and above 65 metres to cross the city. Use **W/S** for forward and reverse and **A/D** to turn. Descend with **Left Shift** over either helipad and press **T** below two metres to exit. Flight is confined to the inner side of the mountains.

## Neighbourhoods

The houses stand across the tracks from the platform. Use the marked crossing when the barrier is open. **E** knocks at a private door. A household admits visitors during visiting hours when an adult is home. Try 7–8 AM or 7–8 PM in game time. Chowk House is your own home.

## Development checks

Run `node_modules/.bin/tsx.cmd check-regional.ts` to verify the schedule, stop positions, route continuity, passenger assignments and entry rules. After a production build run `$env:REGIONAL="1"; node check-chrome.mjs` in PowerShell to exercise helicopter landing and journeys by plane and train in Chrome. Clear the variable to run the original Chrome suite.

The regional buildings share hall and house layouts. Scheduled passengers are represented on the platform and at the gate. There are no walkable passenger cabins. Families use household schedules and do not yet follow persistent citywide work routes.
