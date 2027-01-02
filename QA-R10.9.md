# R10.9 field checks

Tested against R10.8 commit 3733339. Windows Chrome 159 headless, ANGLE
Intel UHD D3D11, isolated temporary profiles. No installs or player saves used.

## Reproduce

Run npm run lint and npm run build. Run each check-*.ts using the project tsx.
Set BENCH=streets for node check-chrome.mjs. Run node check-first-session.mjs
with RIVER_QA=1 for crossing and Ganga captures, FLEET_QA=1 for the fleet,
no flags for the first interaction and QA_LIVE=1 for the public site.
The local scenarios use developer positioning followed by browser inputs.
The public test enters from the title screen.

## Measurements

Four-second walk and stop samples, 1280 by 720 Chrome window. The release
candidate used index-CYNgJuts.js. Identical profile setup, variable visible
traffic and loading state. No graphics or traffic settings were reduced.

| Place | FPS | p95 ms | Longest ms | Draw calls | Triangles |
|---|---:|---:|---:|---:|---:|
| Tea stall | 15 | 87 | 88 | 1056 | 1192k |
| Mohalla | 28 | 51 | 64 | 402 | 326k |
| West bridge | 59 | 21 | 35 | 103 | 306k |
| East bridge | 60 | 21 | 34 | 42 | 173k |
| Ganga Ghat | 50 | 25 | 43 | 219 | 392k |

Tea stall and Mohalla varied from 13–27 and 23–38 FPS during development.
The fresh R10.7 baseline was 19 and 34 FPS, with a 551 ms stall at the
tea stall. The final short samples had zero frames at or above 250 ms.
They do not demonstrate sustained 60 FPS, a performance gain or a freeze fix.

## Coverage and limits

- Checked both bridges on foot and swam from the river onto the ghat.
  Reviewed screenshots of approach roads, terrace access and markings.
  Added a north-bank connector and moved perimeter buildings off approach roads.
- Clearance checks cover 100 chunks, 625 collider footprints, 608 structure
  and potential awning footprints, 17 perimeter buildings with roof extents,
  32 regional homes and nine core houses/shops against mapped roads.
  This does not certify every piece of street furniture or mesh triangle.
- All eight fleet categories exercised with Chrome during this phase.
  Physics course and impact tests include 80 contacts and 16 close passes.
- Added 24 daytime residents across eight districts. Simulation checks cover
  schedules, speech pool diversity, flight, knockdown and recovery. A vendor
  moving out of range during the first interaction was caught in Chrome.
  The counter is now staffed through the break cycle.
- Ambient speech uses device synthesis, a distance-based level at onset,
  subtitles, mute and X to skip. No direction panning in Web Speech.
  This Chrome profile exposed zero Hindi voices. Mock tests verify voice
  selection and cancellation only. Audible Hindi speech is unverified.
