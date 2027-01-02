# R9 audit follow-up

**Release decision** Further playtesting required. All 27 findings and 63 acceptance checks are tracked below. The development owner for this pass is Astra. Open means not yet tested. Partial identifies a scoped change or check with remaining acceptance work. Reproduced means observed or source-confirmed. Blocked means the stated equipment or access is missing.

## Public R10.3 and launch follow-up

The public bundle index-BggefWKp.js served MZ-R10.3 after 4a2914c. Both Chrome 159.0.8154.113 and Edge 159.0.4402.78 reported the Intel D3D11 renderer and passed the opening conversation, restart, reload and ₹1,700 continuity check. The forced no-WebGL check timed out once before passing on retry. [Chrome](qa/chrome-r10.jpg) and [Edge](qa/edge-r10.jpg) show the resumed session.

R10.4 adds a static loading message, defers the optional font stylesheet and requests spawn model preloads only with WebGL. Chrome on localhost with WebGL disabled reported 10,536,244 resource transfer bytes before deferring models and 4,929,014 after. These are sums of PerformanceResourceTiming transferSize entries at the fallback check, excluding the HTML and with external fonts disabled by the local test server. First contentful paint was 1,324 ms after the change. This is not a throttled network test or a measure of time to playable graphics.

## Local R10.3 route

Chrome on Intel UHD, local index-loLzLGxl.js, automated short samples in an isolated QA profile. The initial run hit an input target error. These figures are from the passing rerun after fixing the handler. No sampled frame exceeded 250 ms. Transitions and sustained play are outside the samples.

| Location | FPS | p95 ms |
|---|---:|---:|
| Tea stall walk and stop | 15 | 92 |
| Main Chowk idle | 16 | 80 |
| Ganga Ghat | 35 | 37 |
| Public School | 23 | 52 |
| Mohalla Door | 18 | 75 |
| Chowk House street | 14 | 105 |
| Interior | 60 | 21 |

Tea stall snapshot reported 1,094 draws and 1,055k triangles. The map and gold home marker passed. Cook, eat, bathe, study, play, sleep and house exit passed. Forest Trail loaded with zero active civilian NPCs. No claim of smooth outdoor gameplay. The separate check-retry.ts test drives store transitions directly and verifies the ₹2,500 reward once and saved vehicle state. It does not exercise the physical delivery route.

## Evidence and scope

- GitHub and local main began at d7ea0fd. Public index-COfsw6U9.js included crosswalk walkers, Sudha, and save feedback under the old R9 label. The independent audit inspected index-BNfELtWu.js. Generated asset names differ between Vercel and local builds.
- Windows headless Chrome 159.0.8154.113, Intel UHD Graphics 0x4628, ANGLE D3D11, default graphics settings, 1280 × 720 window. Audio muted. Each run has a fresh profile and keeps the same origin and profile across reload.
- R10.1 e69d8a7. Forced no-WebGL at 683 × 384. The old Tab path reached Mute. After the fix Tab reached Day, 9 options exposed pressed state and Escape restored Settings. [Settings capture](qa/settings.jpg). Launch with WebGL on the public build reached Start Mission but the synthetic Enter test stalled there.
- R10.2 1b4510e. Local index-CChbdEyu.js and public index-ULM-PSAu.js. Enter to start, walk forward to Pappu, E, choice 2, close and repeat, open map, pause, save, stub cancel and accept for restart, reload and Continue. The fresh profile kept ₹1,700 and 100 health, 5 m from the objective. [Approach](qa/approach.jpg), [payment](qa/reward.jpg), [after reload](qa/restored.jpg). The test stubs confirm to check control flow. Native confirmation rendering remains to be checked.
- Run node check-first-session.mjs after building. NO_GL=1 exercises the fallback. QA_LIVE=1 selects the public Vercel site. Run node check-chrome.mjs separately for the local route with test teleports. Run npx tsx check-session.ts for storage and vehicle checks. No CORS bypass or access to the player's profile is needed.

| ID | Priority | State | Reproduction and expected behavior | Actual result, change or remaining evidence |
|---|---|---|---|---|
| LIVE-01 | P0 | Reproduced | Disable WebGL and retry | Disabled state and actionable guidance. R10.1 short title and desktop label. No phone or Firefox test. |
| LIVE-02 | P1 | Partial | Open Settings, Tab, Escape | Focus leaked to Mute. R10.1 moved focus to Day and restored Settings. Other overlays share guard, full keyboard matrix pending. |
| LIVE-03 | P2 | Partial | Inspect disabled button at narrow width | R10.1 shortened label and scrollable title. Original exact width pending. |
| LIVE-04 | P1 | Partial | Inspect range names and selection | R10.1 Chrome reported Audio volume and 9 pressed controls. Check screen reader output. |
| LIVE-05 | P2 | Partial | Enable stats without renderer | R10.1 hides monitor until playing and sampling. Needs visual retest. |
| LIVE-06 | P2 | Partial | Read footer and discover controls | R10.1 F enters or exits a vehicle. Full tutorial pending. |
| CODE-01 | P0 | Partial | Try starting with touch only | R10.1 explicitly requires desktop keyboard and mouse. Touch unsupported. |
| CODE-02 | P0 | Partial | Cancel then accept restart and reload | R10.2 returned to start with ₹1700 and 100 HP. Fleet replacement removed. check-retry passed a simulated mission B restart with saved car damage and fuel. Drive and reload pending. |
| CODE-03 | P1 | Partial | Approach through wall and exit in tight spaces | R10.3 checks wall and height and refuses blocked exits. Full transition animation pending. |
| CODE-04 | P1 | Partial | Compare gait and action clips across rigs | R10.3 walk rate uses configured speed. Retargeting and foot placement pending. |
| CODE-05 | P1 | Partial | Inspect moving vehicle pivots | check-vehicles passed geometry checks. Seat and door footage pending. |
| CODE-06 | P1 | Partial | Compare throttle and coast by vehicle | R10.3 synthesis changes. Chrome muted, no listening verdict. |
| CODE-07 | P1 | Partial | Sample residential traffic | R10.3 adds 58 directions with slow two-wheelers and pedestrian braking. Junction continuity pending. |
| CODE-08 | P1 | Reproduced | Inspect entry resources | R10.4 moved seven upfront preloads to six after GPU detection. Local R10.3 JS 4.58 MB raw. Cold transfer timing pending. |
| CODE-09 | P1 | Partial | Corrupt primary save then reload | R10.2 previous valid slot and quota tests passed. Travel and interior save explanation added. |
| CODE-10 | P1 | Partial | Traverse outer boundary | check-world and check-regional passed. Continuous drive pending. |
| CODE-11 | P1 | Partial | Verify passenger and pilot roles | Rail and air scripted. Safe boarding checks passed. Full journeys pending. |
| CODE-12 | P1 | Partial | Open Settings at 683 by 384 | R10.1 scrollable panel visible. Check Done after zoom. |
| CODE-13 | P2 | Partial | Select Night and start new game | R10.2 uses selected hour. Visual verification pending. |
| CODE-14 | P2 | Partial | Count mount sound triggers | R10.2 removed second call. Audio playback pending. |
| REG-01 | P0 | Partial | Push against vehicles from all angles | 71 automated transport approaches. Dynamic matrix pending. |
| REG-02 | P1 | Partial | Compare slow bump and hard hit | check-impacts passed. Capture runtime fall and recovery. |
| REG-03 | P1 | Open | Inspect 20 moving drivers per district | Pending hands-on check. |
| REG-04 | P1 | Partial | Enter moving and parked vehicles | R10.3 entry visibility checks. Full matrix pending. |
| REG-05 | P1 | Open | Record rider hands and feet while steering | Pending hands-on check. |
| REG-06 | P1 | Partial | Walk from roads to homes | Street tests cover 54 lanes and 245 homes. Frontage walks pending. |
| REG-07 | P1 | Open | Inspect art and sound across lighting states | Pending hands-on check. |
| A01 | P1 | Partial | Walk and sprint diagonally | Walk to tea stall passed. Sprint and diagonal speed pending. |
| A02 | P1 | Open | Jump curbs and slopes without double jump | Pending hands-on check. |
| A03 | P1 | Open | Rotate camera near walls and vehicles | Pending hands-on check. |
| A04 | P1 | Partial | Check blended pose transitions | See CODE-04 |
| A05 | P1 | Partial | Check contact severity and recovery | See REG-01 and REG-02 |
| A06 | P1 | Open | Cross thresholds and stairs and escape obstructions | Pending hands-on check. |
| A07 | P2 | Partial | Inspect population diversity | d7ea0fd contains expanded roster and procedural garments. Rig review pending. |
| A08 | P2 | Open | Swim ashore and disembark safely | Pending hands-on check. |
| A09 | P1 | Partial | Blur during movement then resume | Existing blur reset and tab pause. R10.1 clears held keys at overlays. Retest needed. |
| B01 | P1 | Open | Connect eight districts by normal driving | Pending hands-on check. |
| B02 | P1 | Open | Walk to five doors per district | Pending hands-on check. |
| B03 | P1 | Open | Review Indian street frontage by district | Pending hands-on check. |
| B04 | P1 | Open | Inspect terrain seams and water boundaries | Pending hands-on check. |
| B05 | P1 | Partial | Map marker alignment and detours | Map opened in Chrome. Detours pending. |
| B06 | P1 | Partial | Drive across streaming boundaries | See CODE-10 |
| B07 | P2 | Open | Recognize landmarks from near and far | Pending hands-on check. |
| B08 | P2 | Partial | Inspect interiors and locked feedback | Automated door checks passed. Full business access pending. |
| B09 | P1 | Open | Inspect weather lighting and traction | Pending hands-on check. |
| C01 | P1 | Partial | Observe crowd avoidance in alleys | check-street-life passed route endpoint checks. Crowd traversal pending. |
| C02 | P1 | Partial | Follow resident schedules | d7ea0fd includes work breaks. Full day untested. |
| C03 | P1 | Open | Measure chair and bench contact | Pending hands-on check. |
| C04 | P1 | Open | Check all driver types and LOD switches | Pending hands-on check. |
| C05 | P1 | Partial | Watch lanes braking and signals | See CODE-07 and check-chowk |
| C06 | P1 | Partial | Compare horn bump and impact reactions | Street fight and disengagement tests passed. Horn pending. |
| C07 | P2 | Partial | Check repeated dialogue choices | Pappu resumed paid dialogue once. Other speakers pending. |
| C08 | P2 | Partial | Inspect occupations and clothing | See A07 |
| D01 | P1 | Partial | Drive every category and re-enter | See CODE-03 |
| D02 | P1 | Open | Compare bike lean and truck braking | Pending hands-on check. |
| D03 | P1 | Open | Check grip on gravel wet roads and slopes | Pending hands-on check. |
| D04 | P1 | Open | Record cockpit seats steering and wheels | Pending hands-on check. |
| D05 | P1 | Partial | Exit beside wall or crowded curb | R10.3 checks all eight categories at two angles in simulation. Footage pending. |
| D06 | P1 | Open | Recover from fuel loss and wreck | Pending hands-on check. |
| D07 | P1 | Partial | Listen to engines horn and tyres | See CODE-06 |
| D08 | P2 | Open | Inspect body panels lights and registration | Pending hands-on check. |
| D09 | P1 | Partial | Keep claimed vehicle after district change | Fleet retained by restart logic. Long drive and reload pending. |
| D10 | P1 | Partial | Check rail air and helicopter roles | See CODE-11 |
| E01 | P0 | Partial | Complete tea stall to estate and return | R10.2 public play reached paid dialogue. Delivery and return pending. |
| E02 | P1 | Partial | Reload and re-enter dialogue | Opening interaction and reload passed. Wrong vehicle pending. |
| E03 | P1 | Open | Compare journal and destination status | Pending hands-on check. |
| E04 | P1 | Partial | Fail timed mission and retry | See CODE-02 |
| E05 | P1 | Partial | Fight disengage and recover | check-street-life passed. Player feedback pending. |
| E06 | P1 | Open | Test wanted levels and escapes | Pending hands-on check. |
| E07 | P1 | Partial | Resume paid conversation | R10.2 ₹1700 after restart. Later branches pending. |
| E08 | P2 | Open | Compare purchases and rewards | Pending hands-on check. |
| E09 | P2 | Open | Explore independent side activities | Pending hands-on check. |
| E10 | P1 | Partial | Test accessible controls | See LIVE-02 through LIVE-06. Remapping pending. |
| F01 | P1 | Open | Inspect HUD at laptop desktop and zoom widths | Pending hands-on check. |
| F02 | P1 | Partial | Verify correct action prompts | Pappu selected correctly. Vehicle and special transport pending. |
| F03 | P2 | Partial | Navigate pause map and journal | Pause and map opened. Journal pending. |
| F04 | P1 | Partial | Navigate confirmations by keyboard | See LIVE-02 and CODE-02. Test real browser confirmation UI separately. |
| F05 | P1 | Blocked | Listen to directional audio | Isolated Chrome uses mute. Headphone listening needed. |
| F06 | P2 | Partial | Read no-renderer menu | Short label and existing logo visible. Preview pending. |
| G01 | P0 | Partial | Run GPU browser matrix | Chrome 159 Intel UHD D3D11 verified. Edge passed on Intel UHD. Firefox and discrete GPU pending. |
| G02 | P0 | Open | Measure throttled start and transferred bytes | Pending hands-on check. |
| G03 | P1 | Open | Record two-minute samples across four routes | Pending hands-on check. |
| G04 | P1 | Open | Profile CPU and GPU under load | Pending hands-on check. |
| G05 | P0 | Open | Run continuous 30 to 60 minute soak | Pending hands-on check. |
| G06 | P0 | Partial | Test save corruption and continuity | See CODE-09 and E07. Full travel and legacy matrix pending. |
| G07 | P1 | Open | Switch tabs while driving and check timers and audio | Pending hands-on check. |
| G08 | P1 | Open | Simulate missing GLB and failed decoder | Pending hands-on check. |
| G09 | P1 | Partial | Zoom and resize overlays | See CODE-12 |
| G10 | P1 | Partial | Identify release and verify provenance | Public build checked. License and privacy review pending. |
| G11 | P1 | Partial | Isolate developer actions | R10.3 prefixes developer save slots. Further route audit pending. |

## R10.5 character and chai counter follow-up

Windows, headless Chrome 159.0.8154.113, Intel UHD 0x4628 ANGLE D3D11,
1280 by 720 window. Isolated temporary profiles. Local production build.
Run CHOWK_ONLY=1 node check-chrome.mjs for the three four-second samples.
Each cell gives FPS followed by p95 frame time in ms.

| Build | Walk and stop | Settled | Idle repeat |
| --- | --- | --- | --- |
| 357480a | 14 / 97 | 15 / 91 | 15 / 88 |
| cf1c9b9 | 15 / 88 | 15 / 90 | 14 / 90 |
| R10.5 index-lBY8sf55.js | 22 / 57 | 27 / 50 | 28 / 45 |

G03/G04 partial. Final snapshot 1051 draws and 1053k triangles. Traffic,
camera and streaming state vary across runs. These samples do not isolate
a speedup, demonstrate sustained 60 FPS or cover the airport or soak test.

- E01/E04/G06 partial. Local check-first-session.mjs passed approach,
  conversation, reward, map, save, cancelled and confirmed restart, reload
  and Continue at 100 health and ₹1,700. The full delivery remains open.
- LIVE-01/02/04. Forced WebGL failure showed the short fallback, labeled
  settings and returned keyboard focus at 683 by 384.
- A04/A07/D01/D04/REG-05 partial. CAST_QA captured five faces, daytime,
  dusk, night, first and third person, actual cruiser entry and exit and
  eight staged driver poses. The counter initially retained baked fallback
  cups. After isolating stall batching, counter.jpg showed the new mug,
  tray, cups and kettle. Screenshots preceded the final NPC distance change.
- check-cast.ts decoded the four shipped rigs and ten counter meshes.
  Max neutral hand and foot target distances were 8 and 11 mm across
  the eight classes. Dynamic steering, pedal contact, clothing seams,
  entry transitions and full district coverage still need review.
- Runtime face changes reuse existing assets. The cloud chai asset is the
  only new Blender model in this release. New authored cast remains open.

## R10.6 portrait and street review

The new head is original Three.js geometry in systems/portrait.ts with
a shared vertex-colour PBR material, a per-mesh blink morph and cached
geometry. The walker retains its 55-bone skeleton. Facial movement follows
the head and blink, with no independent jaw or eye tracking on the new mesh.
Renu and Golu use the existing procedural body and animation system. The
elder and crowd GLBs and distant procedural heads still use earlier artwork.
No new Blender source was available for this batch.

Windows headless Chrome 159.0.8154.113, 1280 by 720 window, Intel UHD
0x4628 ANGLE D3D11. Each sample spans four seconds. Run CHOWK_ONLY=1
node check-chrome.mjs. The earlier R10.5 result was 22/27/28 FPS.
Replaying the old committed JS and CSS with the same local assets gave
lower rates during this session. Each entry is FPS / p95 frame time in ms.

| Local bundle | Walk and stop | Settled | Idle repeat |
| --- | --- | --- | --- |
| R10.5 index-lBY8sf55 | 12 / 112 | 12 / 102 | 13 / 108 |
| R10.6 index-BNAe0Szx | 12 / 113 | 13 / 101 | 13 / 100 |
| R10.6 index-BHUfRseZ | 12 / 108 | 12 / 107 | 13 / 100 |

G03/G04 remain open. No samples reached 250 ms. Snapshot draw counts
and triangles differed with traffic and streaming (732 / 657k on R10.5
and 1011 / 1080k on the last run). These runs cannot establish sustained
performance. No changes to traffic count or render scale.

A07/C08 partial. CAST_PAIR=1 node check-first-session.mjs stages two
procedural residents in Main Chowk with different attire and poses.
Pair screenshots were taken before the final hair and neckline adjustments.
check-cast.ts tests separate mixers on cloned GLB rigs, independent blink
weights, geometry cache identity and neutral grip/pedal distances.
A04/C03/D04 partial. CAST_QA=1 node check-first-session.mjs captures
camera changes, day/dusk/night, cruiser entry and exit, five faces, action
poses and all eight driver poses. Only the cruiser has live F-key coverage
in this script. Full chunk reload continuity, foot contact, dynamic steering,
all-district lighting, vehicle interiors and sustained play remain open.

## R10.7 vehicle, navigation and sound checks

The client uses the existing road data and transport approaches. A cached
intersection graph routes custom pins on the atlas and radar. Solid lines
follow roads. Dashed connectors to the closest road can cross obstacles and
are not turn-by-turn walking instructions. Dynamic traffic and temporary
barricades are not included. The graph check covers seven destinations,
including the ghat, two stations, East Airport and neighbourhood streets.

The auto has a new chassis trim mesh and windshield. Registration plates
use a shared set of fictional designs. The eight underlying vehicle classes,
save schema compatibility and traffic density are retained.

Motor and horn audio is original Web Audio synthesis in motorSound.ts and
audio.ts. MOTOR_QA=1 node check-first-session.mjs renders one second per
class plus mute in Chrome using OfflineAudioContext. The 16 kHz mono review
file contains motorcycle, scooter, auto, sedan, SUV, jeep, pickup and truck
in that order. Measured peaks for the eight classes were 0.165–0.256 to
rounding across runs and mute was silent. The samples were auditioned.
This test does not measure speaker output, stereo direction or background
tab transitions. Samples still sound synthesized.

BENCH=streets node check-chrome.mjs uses fresh profiles with the F2 panel
closed during the four-second walk-and-stop samples. Local production
bundles ran consecutively on Windows Chrome 159.0.8154.113 at a 1280 by
720 window with Intel UHD ANGLE D3D11. Results are FPS / p95 frame time.

| Location | R10.6 d4079ff | R10.7 index-CnxDsBS_ |
| --- | --- | --- |
| Main Chowk tea stall | 12 / 102 ms | 13 / 107 ms |
| Mohalla Door | 21 / 69 ms | 20 / 69 ms |

G03 remains open. Scene contents varied. No frame reached 250 ms in these
samples. This does not rule out freezes in a long session.

FLEET_QA=1 node check-first-session.mjs uses a local dev profile. Originally
the QA button placed vehicles by the previous exit and could put the SUV
inside a building. There is now a building check and a localhost-only
fixture which stages parked vehicles on separate sections of Airport Road.
The player must use F to board. The first corrected run drove all eight
classes with W, used H and Space, and exited with F. This does not cover
every occupied vehicle, cargo variant, surrounding pedestrian or wall case.

The final run also required F re-entry and a second exit for each class.
All eight passed. The mission regression exercised the tea stall, ₹500
reward, pin placement and clearing, pause, manual save, restart cancellation
and confirmation, then reload and Continue with ₹1,700 and 100 health.
This covers the opening steps only. Lint, production build and all 17
check-*.ts suites passed.
