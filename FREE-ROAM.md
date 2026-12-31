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
