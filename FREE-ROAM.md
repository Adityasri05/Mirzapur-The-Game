# Mirzapur free-roam update

## Finding locations
Open the map with **M**. The destination list includes hospitals, petrol pumps, cinemas, parks, restaurants, the library and both schools. Choose a destination, then use its travel button. Approach a venue on foot and use **E** at the entrance. The new public services use outdoor interaction points. School practice and library study each advance the clock by an hour and restore up to 25 HP.

## Houses and vehicles
Look for a residential door beneath a balcony in Main Chowk or in a residential lane. Press **E** to enter, then **E** at the marked door to leave. The five town residences and generated lane homes share two furnished interiors. A test door is at x -24, z 16.2. The Vindhya Tourer and Ganga Scrambler are motorcycle variants with different equipment on the existing chassis. Try the pair at x -51.4, z -14 and -17. Use **F** to mount or dismount.

## Contacts and wildlife
A direct running collision can knock down both pedestrians. A hard hit on a traffic scooter or motorcycle stops it while the rider falls, gets up and remounts. Animal attacks can now be fatal. Choose **Respawn at Jan Seva Hospital** to return outside with full health. The dead state does not replace a save.

## Local verification
Use the project Node environment. Install dependencies with npm ci and run npm run lint and npm run build. Check gameplay with the following PowerShell commands from the project root.

    foreach ($suite in 'life','reserve','chowk','impacts','world','vehicles','streets') {
      node_modules/.bin/tsx.cmd "check-$suite.ts"
      if ($LASTEXITCODE -ne 0) { throw "Failed $suite" }
    }
    node check-chrome.mjs

The last command serves dist on a temporary loopback port and runs an isolated Chrome profile. Set CHROME_PATH if Chrome is outside its standard Windows location. It tests travel, movement, home entry and exit, animal death and hospital recovery. Its short frame samples depend on hardware, OS load and caching. They exclude most fast-travel loading time. For manual checks use **?dev=1** and **F2** to access Tea Stall Spawn, Ganga Ghat, Public School, Mohalla Door and Forest Trail.

### Frame pacing baseline

Run `node check-chrome.mjs` against the production build. Each sample begins after a 3.4 second travel delay and lasts at least four seconds. The first two routes hold W for 1.2 seconds during sampling. The next two stay still. PASS covers gameplay checks only. Review frames over 33.3 ms and stalls of 250 ms or longer separately.

One 1280×720 headless Chrome run on game revision 4e0e4d9 gave these results.

| Route | FPS | P95 ms | Worst ms | Stalls |
| --- | ---: | ---: | ---: | ---: |
| Tea Stall Spawn | 28 | 49 | 69 | 0 |
| Ganga Ghat | 55 | 25 | 43 | 0 |
| Public School | 23 | 62 | 155 | 0 |
| Mohalla Door | 5 | 875 | 1534 | 2 |

To investigate the longest stall, follow the same route and record a Chrome Performance trace at Mohalla Door before entering the house (x −24, z 16.2, yaw 180°). Compare repeated runs on the same hardware with unchanged graphics and traffic. The short sample alone cannot identify a CPU or GPU cause.

### Chowk House

From the tea stall head west to the first Old Quarters house at x −24, z 16.2. Use E at the Chowk House sign. Walk up to the stove to cook and then to the dining table to eat. Use E by the bed to sleep eight hours or under the shower to bathe. At the living-room desk, study beside the book or start the reflex game at the monitor. Press E again when it turns green. Meals, study and PC points are session-only. Shops along the lanes are exterior scenery.

Run `node_modules/.bin/tsx.cmd check-house.ts` to test home actions and recovery of vehicles parked on the Chowk road.

### Chrome route and Unreal layout

Run `node check-chrome.mjs` for local production assets or `node check-route.mjs` for the Vercel deployment. The latter needs network access. Both use a fresh Chrome profile and the same test routine. It opens the map and checks the gold house marker, samples Chowk House outdoors and indoors, and uses F2 station positioning plus normal E interactions for the six activities. The browser PC check exercises an early press. The separate check-house test also exercises a successful press. Frame samples exclude most of the loading and travel transitions.

See [UE5 layout preview](unreal/README.md) for the optional development export. Changes in the Unreal preview do not alter the deployed game.
