# R10.8 road physics

Baseline a70b97b. Run check-dynamics.ts with tsx. Each run uses a fresh Rapier
world with the game compound bodies, CCD, gravity, friction and damping. The
400 m dry, flat test uses 60 Hz input and samples horizontal distance travelled.
Old parameters are retained in the test. This isolates physics from Chrome
frame pacing. Braking is a service-brake stop from each version's own top speed.

| Class | Old km/h | New km/h | New stopping distance (m) |
| --- | ---: | ---: | ---: |
| Motorcycle | 70.1 | 111.5 | 36.4 |
| Scooter | 49.6 | 79.1 | 21.7 |
| Auto | 46.7 | 61.1 | 15.7 |
| Sedan | 82.7 | 143.9 | 57.9 |
| SUV | 79.1 | 129.5 | 52.4 |
| Jeep | 68.3 | 107.9 | 38.1 |
| Pickup | 64.7 | 104.3 | 40.4 |
| Truck | 52.1 | 86.3 | 34.9 |

At 6 m/s and each class limit, check a 5 cm barrier, parked car, pedestrian
capsule, animal box, approaching kinematic car and an 18 cm side clearance.
80 blocking and 16 clearance cases passed. This test does not simulate NPC AI,
crossing pedestrians, visual fit, streaming, or every prop in the world.

Chrome 159, Windows Intel UHD ANGLE D3D11, isolated profiles. FLEET_QA=1
with check-first-session.mjs exercised the eight classes on the airport road
using F, W, H, Space, F, F and exit. BENCH=streets with check-chrome.mjs
measured 19 to 20 fps at the stall and 34 to 40 at Mohalla during development.
P95 75 to 74 and 40 to 39 ms. A 527 ms stall remained. The draw counts
at the stall differed so no causal performance claim follows from these samples.

Motor and horn effects are generated locally by original Web Audio code.
The teal Mohalla rickshaw has an electric motor. No external recordings or
new models were imported. Eye shading and geometry remain stylized.
