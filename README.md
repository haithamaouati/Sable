# Sable

Precision slingshot jumping for mobile browsers, rebuilt from Monohop.

## Run
ES modules need a server (opening index.html as a file will not work):

    python -m http.server 8000

Then open http://localhost:8000. Libraries load from jsDelivr, so the first load needs internet.

## Architecture
- `src/game/sim.js`: fixed-step (120 Hz) simulation with seeded level generation, no DOM.
- `src/game/render.js`: PixiJS drawing, camera, parallax and palettes.
- `src/audio`, `src/storage.js`, `src/ui`, `src/main.js`: sound, best score and mute, HUD and wiring.

PixiJS v8 was chosen over Phaser because the physics is custom, so only a light 2D renderer is needed and the UI stays in HTML. GSAP handles tweening. Tone.js handles synthesis.

## Rules
Only new ground scores. Centered next pillar (within 9 units): 1, plus up to 4 streak, plus 1 within 3 units. Landing exactly two pillars ahead: 3, plus 2 if centered. Everything else scores 0 and keeps the streak. A fall ends the run. At 1000 (`GOAL` in `src/game/sim.js`) a wide sanctuary pillar appears where the partner waits. Afterwards, Continue picks the next generation (male is dark, female is white) and Replay sends the partner away.

Share links: `?date=YYYY-MM-DD&name=...&score=...`

## Test mode and motion
Tap the Sable icon in the Home credit three times quickly to toggle +100 per scoring jump. Test runs keep pillars still, never change Best and cannot be shared. Pillars stay still below 100, then move more as the score climbs.

## Stages
Heights, gaps and widths vary with progress, and some pillars rise, fall or sway once the score reaches 100. Weather follows the stage (leaves, rain, wind, snow) or can be picked or turned off.

## Storage
Only the best score (`sable_best`) and mute state (`sable_muted`) are kept in localStorage.

## Mobile test checklist
- iOS Safari: sound starts after the first tap. Check notch insets.
- Android Chrome: no pull-to-refresh while dragging.
- Both: rotate mid-run, double-tap, background the tab.

## Deploy
Replace the placeholder URL everywhere (GNU sed or Termux):

    sed -i "s#https://YOUR-DOMAIN.example/sable/#https://your.real/url/#g" index.html robots.txt sitemap.xml

Crawlers read `robots.txt` only at the domain root. On a GitHub project page, submit the sitemap in Search Console instead.
