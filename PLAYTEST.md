# Mirzapur playtest

## Biggest remaining issue

Main Chowk feels choppy on Intel UHD graphics. The first walk submitted 627 draw calls and about 676,000 triangles per frame. Measure actor rendering and street geometry separately before changing scene density. A trial drawing the sky after opaque geometry left the walking result at 16 FPS and was discarded.

| Area | FPS | 95th percentile frame time |
| --- | ---: | ---: |
| Tea stall walk and stop | 16 | 73 ms |
| Main Chowk settled | 17 | 72 ms |
| Ganga Ghat walk and stop | 44 | 28 ms |
| Public School idle | 31 | 40 ms |
| Mohalla Door idle | 23 | 60 ms |
| Chowk House street | 25 | 53 ms |
| Interior | 60 | 19 ms |

These are short samples from headless Chrome at a 1280 by 720 window size on Windows, using the local production build. No sampled frame reached 250 ms. Loading and transitions are outside these samples. They cannot rule out long-session freezes.

## Player-facing checks

- The opening view should face the stall. Walk forward and press E when prompted. Pappu should answer even with another speaker nearby. Ordinary steps and light bumps should leave health at 100.
- Take the delivery advance. Close and reopen the conversation. It should resume at the answer, without another offer. Save from pause, reload and press Enter. Expect ₹1,700 and 100 health.
- Check the map and gold home marker. Verify cooking, eating, bathing, studying, gaming, sleeping and leaving the house.
- Storage failure should preserve the previous save. Train and aircraft saves should use their boarding points.

## Repeat locally

Build with Vite first. Run one browser test at a time with Chrome installed. Set CHROME_PATH when its executable is outside the default Windows location.

    npx tsx check-session.ts
    node check-first-session.mjs
    node check-chrome.mjs

The browser routes use temporary profiles. This pass does not cover every mission branch, real-time audio quality, mobile devices or a full campaign playthrough.
