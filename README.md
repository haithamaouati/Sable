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
Only new ground scores. Next pillar: 1, or centered 2 plus streak (up to 4) plus 1 for dead center. Skipping ahead: 4, or 6 centered. Rotating goals add 5 to 12. At 1000 the sanctuary appears, and misses no longer end the run.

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

## Offline
`sw.js` fetches game files from the network first and falls back to the cache offline. Needs HTTPS or localhost, and one online visit first.

## Developer mode
Triple-tap the credit icon to unlock it, then start a run and open Dev. Those runs never change saved Best or lineage.

## Difficulty
After Act I the center window narrows (9 to 5 units) and widths and spacing vary. Crosswind applies in rain, wind or snow and from Act III, shown by chevrons above Sable.
