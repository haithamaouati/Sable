import { Application, Graphics, Container, Sprite, Texture } from 'https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs';
import { gsap } from 'https://cdn.jsdelivr.net/npm/gsap@3.12.5/+esm';
import { G, SIZE, STEP } from './sim.js';

// sky, horizon, ink, cap, accent
// Seasons in order: spring, summer, autumn, winter. sky, horizon, ink, cap, accent.
const PALETTES = [
  [[96,132,120],[224,208,206],[26,44,40],[250,240,232],[240,150,176]],
  [[110,130,136],[236,208,164],[44,36,30],[255,240,212],[240,176,80]],
  [[138,82,100],[228,178,160],[52,26,38],[252,234,224],[240,160,120]],
  [[72,88,112],[190,200,214],[26,32,48],[240,242,246],[190,214,244]]
];
const hex = c => ((c[0] | 0) << 16) | ((c[1] | 0) << 8) | (c[2] | 0);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const mod = (a, n) => ((a % n) + n) % n;

function texture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  return Texture.from(c);
}
function gradient(ctx, coords, stops, w, h) {
  const g = coords.length === 4 ? ctx.createLinearGradient(...coords) : ctx.createRadialGradient(...coords);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
const alpha = a => `rgba(255,255,255,${a})`;
const radial = stops => texture(256, 256, (c, w, h) => gradient(c, [128, 128, 0, 128, 128, 128], stops, w, h));

// Same integration as the simulation, including pillar movement.
function predict(sim, v) {
  let { x, y } = sim, { vx, vy } = v;
  const path = [], half = SIZE / 2;
  for (let n = 1; n <= 300 && y < 560; n++) {
    const py = y, px = x;
    vy += G * STEP; x += vx * STEP; y += vy * STEP;
    for (let i = 0; i < sim.pillars.length; i++) {
      const p = sim.pillars[i], at = sim.xAt(p, sim.t + n * STEP), top = sim.topAt(p, sim.t + n * STEP), dx = x - at;
      if (vy > 0 && py <= sim.topAt(p, sim.t + (n - 1) * STEP) && y >= top && Math.abs(dx) < p.w / 2 + half * 0.7) return { path, hit: i, perfect: Math.abs(dx) <= 9, dx };
      if (y > top + 4 && Math.abs(dx) < p.w / 2 + half) { x = at + (px < at ? -1 : 1) * (p.w / 2 + half); vx = 0; }
    }
    if (n % 5 === 0) path.push([x, y - half]);
  }
  return { path, hit: -1 };
}

const OBSIDIAN = 0x0d0c13, LIGHT = 0xffffff;
const WEATHER = ['blossom', 'clear', 'leaves', 'snow'];
// Each particle has a depth z: nearer ones are larger, faster and follow the camera more.
function drawWeather(g, kind, w, h, t, tint, camX, caps, mark) {
  g.clear();
  const gust = Math.sin(t * 0.45) + Math.sin(t * 1.13) * 0.4;
  const count = { snow: 70, rain: 90, leaves: 14, wind: 7 }[kind] ?? 0;
  if (kind === 'rain') for (let i = 0; i < 4; i++) {
    const x = mod(i * w * 0.41 + t * (5 + i) - camX * 0.1, w + 220) - 160, y = h * (0.15 + (i % 2) * 0.07);
    g.roundRect(x, y, 130, 26, 3).roundRect(x + 24, y - 18, 62, 20, 3).roundRect(x + 72, y + 20, 80, 16, 3).fill({ color: 0x252b38, alpha: 0.26 });
  }
  if (kind === 'blossom') for (let i = 0; i < 22; i++) {
    const x = mod(i * 97 + t * (18 + i % 9) - camX * 0.2, w + 40) - 20, y = mod(i * 151 + t * (14 + i % 7) + Math.sin(t + i) * 18, h);
    g.ellipse(x, y, 3.5, 1 + Math.abs(Math.sin(t * 2 + i)) * 2).fill({ color: 0xffd5e0, alpha: 0.55 });
  }
  if (kind === 'clear') for (let i = 0; i < 4; i++) g.ellipse(mod(i * w * 0.37 + t * 6, w), h * (0.5 + i * 0.11), w * 0.45, 22).fill({ color: 0xffd9a0, alpha: 0.06 });
  for (let i = 0; i < count; i++) {
    const z = 0.35 + mod(i * 0.618, 1) * 0.65, seed = i * 137.5;
    const wrap = x => mod(x - camX * z * 0.35, w + 100) - 50;
    if (kind === 'rain') {
      const slant = 0.2 + gust * 0.05, len = 7 + z * 17;
      const y = mod(seed * 5 + t * (300 + z * 420), h + 40) - 20, x = wrap(seed * 3 - y * slant);
      g.moveTo(x, y).lineTo(x - len * slant, y + len).stroke({ color: tint, width: 0.5 + z * 0.7, alpha: 0.07 + z * 0.2, cap: 'round' });
    } else if (kind === 'snow') {
      const x = wrap(seed * 3 + Math.sin(t * (0.5 + z) + i) * 16 + gust * 22 * z);
      g.circle(x, mod(seed + t * (10 + z * 30), h), 0.6 + z * 1.9).fill({ color: 0xffffff, alpha: 0.14 + z * 0.26 });
    } else if (kind === 'leaves') {
      const x = wrap(seed * 3 + t * (14 + z * 26) + gust * 40 * z), y = mod(seed * 7 + t * (12 + z * 20) + Math.sin(t * 1.7 + i) * 24, h + 40) - 20;
      const turn = t * (0.5 + z) + i + Math.sin(t * 2 + i), len = 3 + z * 5, wide = 0.6 + Math.abs(Math.sin(t * 2.6 + i)) * len * 0.55;
      const c = Math.cos(turn), s = Math.sin(turn);
      g.moveTo(x - c * len, y - s * len).quadraticCurveTo(x - s * wide, y + c * wide, x + c * len, y + s * len)
        .quadraticCurveTo(x + s * wide, y - c * wide, x - c * len, y - s * len).fill({ color: OBSIDIAN, alpha: 0.1 + z * 0.22 });
    } else {
      const phase = mod(t * (0.16 + z * 0.1) + i * 0.29, 1), x = wrap(seed * 5 + phase * 260), y = mod(seed * 3, h * 0.6) + Math.sin(phase * 6 + i) * 6;
      g.moveTo(x, y).bezierCurveTo(x + 30 * z, y - 9, x + 70 * z, y + 7, x + 120 * z, y - 3)
        .stroke({ color: tint, width: 0.6 + z * 0.6, alpha: Math.sin(phase * Math.PI) ** 2 * 0.2, cap: 'round' });
    }
  }
  if (kind !== 'rain') return;
  const splash = (x, y, phase, size) => g.ellipse(x, y, 1 + phase * size, 0.4 + phase * size * 0.28).stroke({ color: mark, width: 1, alpha: (1 - phase) * 0.7 });
  caps.forEach((p, n) => {
    for (let k = 0; k < 3; k++) {
      const clock = t * 1.9 + k * 0.37 + n * 0.21;
      // Splashes stay inside the cap, including their largest radius.
      splash(p.x + (mod(Math.floor(clock) * 0.618 + k * 0.31, 1) - 0.5) * Math.max(0, p.w - 16), p.y + 1, mod(clock, 1), 6);
    }
  });
}

export async function createRenderer(host, still) {
  const app = new Application();
  const dpr = () => Math.min(devicePixelRatio || 1, 3);
  await app.init({ width: host.clientWidth, height: host.clientHeight, backgroundAlpha: 0, antialias: true, autoDensity: true, resolution: dpr(), roundPixels: false });
  host.append(app.canvas);
  const fit = () => {
    if (document.activeElement?.id === 'name') return; // ignore the on-screen keyboard
    const w = Math.round(window.visualViewport?.width ?? innerWidth), h = Math.round(window.visualViewport?.height ?? innerHeight);
    host.style.width = `${w}px`; host.style.height = `${h}px`;
    app.renderer.resize(w, h, dpr());
  };
  addEventListener('resize', fit);
  addEventListener('orientationchange', () => setTimeout(fit, 300));
  window.visualViewport?.addEventListener('resize', fit);
  fit();

  const glowTex = radial([[0, alpha(1)], [0.3, alpha(0.45)], [0.65, alpha(0.12)], [1, alpha(0)]]);
  const discTex = radial([[0, alpha(1)], [0.8, alpha(0.95)], [1, alpha(0)]]);
  const fadeTex = texture(4, 512, (c, w, h) => gradient(c, [0, 0, 0, h], [[0, alpha(1)], [0.45, alpha(0.55)], [1, alpha(0)]], w, h));
  const riseTex = texture(4, 512, (c, w, h) => gradient(c, [0, 0, 0, h], [[0, alpha(0)], [0.5, alpha(0.45)], [1, alpha(0.95)]], w, h));
  const pillarTex = texture(256, 512, (c, w, h) => {
    gradient(c, [0, 0, w, 0], [[0, '#c8c8c8'], [0.18, '#fff'], [0.6, '#d4d4d4'], [1, '#858585']], w, h);
    c.globalCompositeOperation = 'destination-in';
    gradient(c, [0, 0, 0, h], [[0, alpha(1)], [0.35, alpha(0.8)], [0.7, alpha(0.3)], [1, alpha(0)]], w, h);
  });

  const sprite = (parent, tex, anchor = 0.5) => {
    const s = new Sprite(tex);
    s.anchor.set(anchor);
    parent.addChild(s);
    return s;
  };
  const place = (s, x, y, w, h, tint, a) => { s.position.set(x, y); s.width = w; s.height = h; s.tint = tint; s.alpha = a; s.visible = true; };
  const pool = (parent, n, tex = glowTex) => Array.from({ length: n }, () => sprite(parent, tex));

  const back = new Container(), world = new Container(), front = new Container();
  app.stage.addChild(back, world, front);
  const halo = sprite(back, glowTex), sun = sprite(back, discTex);
  const skyline = pool(back, 12, fadeTex);
  skyline.forEach(s => s.anchor.set(0));
  const mist = pool(back, 4), bokeh = pool(back, 18);
  const columns = new Container(), fx = new Container(), line = new Graphics(), cube = new Container();
  world.addChild(columns, fx, line, cube);
  const beam = sprite(fx, fadeTex);
  beam.anchor.set(0.5, 0); beam.scale.y = -1;
  const ringGlow = sprite(fx, glowTex), trail = pool(fx, 14), dots = pool(fx, 30);
  const aura = sprite(cube, glowTex), body = new Graphics(), eyes = new Graphics();
  cube.addChild(body, eyes);
  const floor = sprite(front, riseTex, 0), drift = pool(front, 3), weather = new Graphics();
  front.addChild(weather);
  const contact = sprite(fx, glowTex);

  const pal = PALETTES[0].map(c => [...c]);
  const cam = { x: 90, y: 0, s: 0.8, shake: 0 }, pulse = { a: 0, x: 0, y: 0, size: 1 };
  const columnMap = new Map(), history = [];
  let css = '', run = null, lastTime = 0, hopPhase = 0, idleSince = 0;
  const year = { v: 0 };
  let snores = [];

  const dusk = { v: 0 }, sleep = { v: 0 }, grip = new Graphics();
  app.stage.addChild(grip);
  const shade = sprite(back, discTex);
  back.addChildAt(shade, 2);

  // Sable's projected shadow: a soft pool around a grounded footprint.
  function footprint() {
    const node = new Container(), soft = new Sprite(glowTex), core = new Graphics();
    soft.anchor.set(0.5); soft.width = 54; soft.height = 17; soft.tint = OBSIDIAN;
    core.roundRect(-13, -2.5, 26, 6, 3).fill({ color: 0xffffff, alpha: 0.75 });
    node.addChild(soft, core);
    return node;
  }
  function column(p) {
    const node = new Container(), shaft = new Sprite(pillarTex), cap = new Graphics(), mark = footprint();
    shaft.position.set(-p.w / 2, 5); shaft.width = p.w; shaft.height = 560;
    cap.roundRect(-p.w / 2 - 4, 0, p.w + 8, 10, 3).fill(0xffffff);
    mark.y = 3;
    node.addChild(shaft, cap, mark);
    columns.addChild(node);
    return { node, shaft, cap, mark };
  }
  const ghost = footprint();
  fx.addChild(ghost);
  let edgeSince = null, moodTimer = 0;
  const face = { crouch: 0, flutter: 0, wide: 0, joy: 0, tilt: 0, shake: 0, lift: 0, aura: 0 }, dawn = { v: 0 };
  const smoke = pool(fx, 28), vapor = pool(fx, 10), kinfolk = new Graphics();
  let farewell = null, since = 0;
  let burst = null, clock = 0;
  // Partner, nest, hearts and hatchling. Female is luminous, male is obsidian.
  let female = false, cubFemale = false;
  const cub = { v: 0 }, fly = { v: 0 };
  const nest = new Graphics(), young = new Graphics(), glints = new Graphics();
  const light = new Container(), lightGlow = sprite(light, glowTex), lightBody = new Graphics();
  light.addChild(lightBody);
  world.addChildAt(nest, world.getChildIndex(cube));
  function paint(g, white, size, lx = 0, ly = 0) {
    g.clear().roundRect(-size / 2, -size, size, size, size * 0.28).fill(white ? 0xffffff : OBSIDIAN).stroke({ color: white ? 0x8d8296 : 0xf3efe2, width: 1, alpha: 0.6 });
    for (const x of [-0.18, 0.18]) g.ellipse(x * size + lx, -size * 0.6 + ly, size * 0.085, size * 0.11).fill(white ? OBSIDIAN : 0xf3efe2);
  }
  function heart(g, x, y, r, color, a) {
    g.moveTo(x, y + r).bezierCurveTo(x - r * 2, y - r * 0.2, x - r * 0.8, y - r * 1.6, x, y - r * 0.5)
      .bezierCurveTo(x + r * 0.8, y - r * 1.6, x + r * 2, y - r * 0.2, x, y + r).fill({ color, alpha: a });
  }
  world.addChild(kinfolk, light, young, glints);
  light.visible = false;
  const wisps = pool(fx, 12);
  let power = 0;

  return {
    canvas: app.canvas,
    setSeason(v) { gsap.to(year, { v, duration: still ? 0 : 1.8, overwrite: true }); },
    snore() { snores.push(lastTime, lastTime + 0.3, lastTime + 0.6); },
    eclipse(on) { gsap.to(dusk, { v: on ? 1 : 0, duration: still ? 0 : 1.6, overwrite: true }); },
    surge(value) { power = value; },
    emote(kind, side = 1) {
      const rest = { crouch: 0, flutter: 0, wide: 0, joy: 0, tilt: 0, shake: 0, lift: 0, aura: 0 };
      const play = (move, duration = 1) => {
        gsap.killTweensOf(face);
        Object.assign(face, rest, move, still ? { shake: 0, lift: 0 } : {});
        gsap.to(face, { ...rest, duration, ease: 'power2.in' });
      };
      clearTimeout(moodTimer);
      // She is delicate and truly afraid at an edge; he startles, then gets excited.
      if (kind === 'greet' && female) return play({ flutter: 1, tilt: 0.09, lift: 3, aura: 8 }, 1.3);
      if (kind === 'wobble' && female) return play({ wide: 1.2, tilt: -0.22 * side, shake: 1.6, crouch: 6 }, 1.6);
      if (kind === 'wobble') {
        play({ wide: 1, tilt: -0.3 * side, shake: 0.5, crouch: 4 }, 0.5);
        moodTimer = setTimeout(() => play({ joy: 1, lift: 14, aura: 38, tilt: 0.3 }, 1.1), 350);
        return;
      }
      play({
        greet: { joy: 1, tilt: 0.22, lift: 9, aura: 14 },
        joy: { joy: 1, lift: 12, aura: 30 },
        calm: { tilt: -0.12 * side, wide: -0.5 },
        leap: { wide: 0.6, aura: 16 },
        fall: { wide: 1, shake: 0.6 }
      }[kind]);
    },
    plume(x, y, accuracy) { burst = { x, y, a: accuracy, start: clock }; },
    kin(isFemale) {
      female = isFemale;
    },
    hatch(isFemale) { cubFemale = isFemale; gsap.fromTo(cub, { v: 0.01 }, { v: 1, duration: still ? 0 : 3.2, ease: 'power1.inOut' }); },
    depart() { gsap.to(fly, { v: 1, duration: still ? 0 : 2.2, ease: 'power2.in' }); },
    reunion(on) {
      if (!on) { gsap.killTweensOf([cub, fly]); cub.v = fly.v = 0; } gsap.to(dawn, { v: on ? 1 : 0, duration: still ? 0 : on ? 3 : 0.8, overwrite: true }); },
    rest(on) { gsap.to(sleep, { v: on ? 1 : 0, duration: still ? 0 : on ? 0.9 : 0.25, overwrite: true }); },
    reticle(d) {
      grip.clear();
      if (!d) return;
      const pull = Math.min(Math.hypot(d.dx, d.dy) / 150, 1), r = 20 + pull * 10;
      grip.circle(d.x, d.y, r + pull * 14).fill({ color: 0xffffff, alpha: 0.05 + pull * 0.07 })
        .circle(d.x, d.y, r).stroke({ color: OBSIDIAN, width: 3, alpha: 0.35 })
        .circle(d.x, d.y, r).stroke({ color: 0xffffff, width: 1.2, alpha: 0.5 + pull * 0.4 })
        .circle(d.x, d.y, 3).fill({ color: 0xffffff, alpha: 0.9 });
      if (d.pulled) grip.moveTo(d.x, d.y).lineTo(d.x + d.dx, d.y + d.dy).stroke({ color: 0xffffff, width: 1, alpha: 0.35 })
        .circle(d.x + d.dx, d.y + d.dy, 6).fill({ color: 0xffffff, alpha: 0.3 });
    },
    squash(x, y) {
      gsap.killTweensOf(cube.scale);
      cube.scale.set(x, y);
      gsap.to(cube.scale, { x: 1, y: 1, duration: still ? 0 : 0.55, ease: 'elastic.out(1,0.45)' });
    },
    perfect(p, streak) {
      Object.assign(pulse, { a: 1, x: p.x, y: p.top, size: 1 + Math.min(streak, 6) * 0.2 });
      gsap.to(pulse, { a: 0, duration: 1.1, overwrite: true });
    },
    shake() { if (!still) gsap.fromTo(cam, { shake: 3 }, { shake: 0, duration: 0.25 }); },
    anchor(sim) {
      const p = world.toGlobal({ x: sim.x, y: sim.y - SIZE / 2 });
      return { x: p.x, y: p.y, r: Math.max(34, SIZE * cam.s) };
    },
    draw(sim, drag, v, time, mode) {
      const { width: w, height: h } = app.screen;
      const a = sim.pillars[sim.cur], b = sim.pillars[sim.cur + 1] ?? a;
      const ease = still ? 1 : 0.07, t = still ? 0 : time;
      // Frame current, next and skip-target pillars in any aspect ratio.
      const c2 = sim.pillars[sim.cur + 2] ?? b;
      const left = a.x - a.w / 2, right = c2.x + c2.w / 2;
      const bases = [a.base, b.base, c2.base], low0 = Math.min(...bases), high0 = Math.max(...bases);
      cam.x += ((left + right) / 2 - cam.x) * ease;
      cam.s += (Math.min(1.5, w / (right - left + 60), h / (430 + high0 - low0)) - cam.s) * ease;
      cam.y += ((low0 + high0) / 2 - cam.y) * ease;
      const e = dusk.v;
      const d = dawn.v;
      const dt = Math.min(0.05, Math.max(0, time - lastTime));
      lastTime = time;
      // Each season holds, then blends into the next over its last 40%.
      const step = Math.floor(year.v), f = Math.min(1, Math.max(0, (year.v - step - 0.6) / 0.4)), blend = f * f * (3 - 2 * f);
      pal.forEach((c, k) => { const next = mix(PALETTES[step % 4][k], PALETTES[(step + 1) % 4][k], blend); c[0] = next[0]; c[1] = next[1]; c[2] = next[2]; });
      const season = (step + Math.round(blend)) % 4;
      // Spring brings passing showers between the blossoms.
      const auto = season === 0 && mod(time, 30) > 18 ? 'rain' : WEATHER[season];
      const kind = still || d > 0.3 ? 'off' : mode === 'auto' ? auto : mode;
      clock = time;
      const [sky, low, ink, cap] = [mix(mix(pal[0], [3,2,7], e), [214,220,226], d), mix(mix(pal[1], [8,6,14], e), [252,240,222], d), pal[2], pal[3]].map(hex);
      const glow = hex(pal[4]);
      const shaftTint = hex(mix(mix(pal[2], pal[0], 0.28), [30,26,40], e));
      const next = [sky, low, ink, cap, glow].map(n => `#${n.toString(16).padStart(6, '0')}`);
      if (next.join() !== css) {
        css = next.join();
        ['sky', 'low', 'ink', 'cap', 'glow'].forEach((n, i) => document.documentElement.style.setProperty(`--${n}`, next[i]));
      }

      const r = Math.min(w, h) * 0.2;
      place(halo, w * 0.74, h * 0.3, r * 3.4, r * 3.4, glow, 0.45 * (1 - e));
      place(sun, w * 0.74, h * 0.3, r, r, cap, 0.75 + e * 0.2);
      place(shade, w * 0.74 + r * (1.1 - 0.9 * e), h * 0.3 - r * 0.12 * e, r, r, sky, Math.min(1, e * 1.5));
      skyline.forEach((s, i) => {
        const x = mod(i * 97 - cam.x * 0.12, w + 140) - 70, tall = h * (0.1 + ((i * 37) % 11) / 75);
        place(s, x, h * 0.72 - tall, 34 + (i % 3) * 18, h * 0.34, ink, 0.17 * (1 - e));
      });
      mist.forEach((s, i) => place(s, mod(i * w * 0.47 + t * (3 + i) - cam.x * 0.08, w * 1.8) - w * 0.4, h * (0.66 + (i % 2) * 0.09), w * 1.5, h * 0.2, low, 0.75 - e * 0.5));
      bokeh.forEach((s, i) => place(s, mod(i * 131 - cam.x * 0.25 + t * (4 + i % 5), w), mod(i * 89 - t * (3 + i % 6), h), 6 + i % 4 * 4, 6 + i % 4 * 4, cap, 0.22));
      place(floor, 0, h * (w > h ? 0.82 : 0.73), w, h * (w > h ? 0.18 : 0.27), low, 1);
      drift.forEach((s, i) => place(s, mod(i * w * 0.6 - t * (5 + i * 2) - cam.x * 0.2, w * 1.6) - w * 0.3, h * 0.93, w * 1.2, h * 0.19, low, 0.55));

      world.scale.set(cam.s);
      world.position.set(w / 2 - cam.x * cam.s + Math.sin(time * 70) * cam.shake, h * (w > h ? 0.7 : 0.66) - cam.y * cam.s);
      const caps = sim.pillars.slice(Math.max(0, sim.cur - 1)).map(p => ({ x: world.position.x + p.x * cam.s, y: world.position.y + p.top * cam.s, w: p.w * cam.s }));
      drawWeather(weather, kind, w, h, time, cap, cam.x * cam.s, caps, female ? 0xffffff : OBSIDIAN);

      if (sim !== run) {
        run = sim;
        columnMap.forEach(c => c.node.destroy({ children: true }));
        columnMap.clear(); history.length = 0;
      }
      for (const [p, c] of columnMap) if (!sim.pillars.includes(p)) { c.node.destroy({ children: true }); columnMap.delete(p); }
      sim.pillars.forEach((p, i) => {
        let c = columnMap.get(p);
        if (i < sim.cur - 3) { if (c) { c.node.destroy({ children: true }); columnMap.delete(p); } return; }
        if (!c) columnMap.set(p, c = column(p));
        c.node.position.set(p.x, p.top);
        c.shaft.tint = shaftTint; c.cap.tint = female ? 0x17131f : cap; // caps oppose the player's polarity
      });

      const aim = drag && v.vy < -80 ? predict(sim, v) : null;
      const target = sim.pillars[aim && aim.hit >= 0 ? aim.hit : sim.cur + 1] ?? a;
      const lit = aim && aim.hit > sim.cur;
      const beat = still ? 0.5 : 0.5 + Math.sin(time * 4) * 0.5;
      const mood = female ? LIGHT : OBSIDIAN;
      for (const node of [ghost, ...[...columnMap.values()].map(c => c.mark)]) for (const part of node.children) { part.tint = mood; }
      // Shadows mark the landing: they breathe on the next pillar and thin out near an edge.
      sim.pillars.forEach((p, i) => {
        const c = columnMap.get(p);
        if (!c) return;
        const next = i === sim.cur + 1;
        c.mark.visible = i > sim.cur && !(aim && aim.hit === i);
        c.mark.alpha = next ? 0.7 + beat * 0.3 : 0.35;
        c.mark.scale.set(next ? 0.95 + beat * 0.1 : 0.85);
      });
      ghost.visible = Boolean(lit);
      if (lit) {
        const edge = Math.max(0, Math.abs(aim.dx) / (target.w / 2 + 10) - 0.55) / 0.45;
        ghost.position.set(target.x + aim.dx, target.top + 3);
        ghost.scale.set((aim.perfect ? 1.2 : 1) * (1 - edge * 0.45), 1);
        ghost.rotation = Math.sign(aim.dx) * edge * 0.28;
        ghost.alpha = aim.perfect ? 1 : 0.8 - edge * (still ? 0.2 : 0.2 + Math.sin(time * 14) * 0.2);
      }
      ringGlow.visible = pulse.a > 0.01;
      if (ringGlow.visible) place(ringGlow, pulse.x, pulse.y + 4, (40 + (1 - pulse.a) * 90) * pulse.size, 12 + (1 - pulse.a) * 14, mood, pulse.a * 0.7);
      beam.visible = Boolean(lit) && aim.perfect;
      line.clear();
      if (beam.visible) { beam.anchor.set(0.5); beam.texture = glowTex; place(beam, target.x, target.top - 60, 40, 170, cap, 0.22); }

      dots.forEach(s => { s.visible = false; });
      if (aim) {
        const shown = aim.path.slice(0, 16);
        shown.forEach(([x, y], i) => {
          const fade = 1 - i / (shown.length + 2);
          place(dots[i], x, y, 10 + fade * 12, 10 + fade * 12, mood, fade * 0.45);
          line.circle(x, y, 1 + fade * 2.2).fill({ color: mood, alpha: 0.25 + fade * 0.6 }).circle(x, y, 0.8).fill({ color: cap, alpha: fade * 0.8 });
        });
      }

      if (sim.state === 'air') history.unshift([sim.x, sim.y - SIZE / 2]);
      else history.pop();
      history.length = Math.min(history.length, trail.length);
      trail.forEach(s => { s.visible = false; });
      if (!still) history.forEach(([x, y], i) => {
        const fade = 1 - i / trail.length;
        place(trail[i], x, y, 34 * fade, 34 * fade, mood, fade * 0.3);
        if (i % 4 === 3) line.roundRect(x - 12 * fade, y - 12 * fade, 24 * fade, 24 * fade, 7).fill({ color: mood, alpha: fade * 0.22 });
      });

      const under = sim.pillars.find(p => Math.abs(sim.x - p.x) < p.w / 2 + SIZE / 2 && p.top >= sim.y - 1);
      contact.visible = false;
      if (under) {
        const near = Math.max(0, 1 - (under.top - sim.y) / 220);
        place(contact, sim.x, under.top + 2, 30 + near * 26, 6 + near * 8, mood, near * 0.75);
      }

      const pull = drag ? Math.min(Math.hypot(drag.dx, drag.dy) / 150, 1) : 0;
      const stretch = sim.state === 'air' && !still ? Math.min(Math.abs(sim.vy) / 5000, 0.18) : 0;
      let tall = SIZE * (1 + stretch) - pull * 7 + (sim.state === 'idle' && !still ? Math.sin(time * 2.4) * 0.7 : 0);
      const wide = SIZE * (1 - stretch * 0.6) + pull * 4;
      if (drag) for (let i = 1; i <= 3; i++) {
        line.roundRect(sim.x + drag.dx * i * 0.14 - wide / 2, sim.y + drag.dy * i * 0.14 - tall, wide, tall, 8).fill({ color: mood, alpha: pull * (0.3 - i * 0.07) });
      }
      // Kinetic expression: tremble at an edge, lean in flight, and meet Light.
      const stand = sim.pillars[sim.cur], offset = sim.x - stand.x;
      const teeter = sim.state === 'idle' && d === 0 && Math.abs(offset) > stand.w / 2 - 5 ? Math.sign(offset) : 0;
      edgeSince = teeter ? edgeSince ?? time : null;
      const afraid = teeter && (female || time - edgeSince < 0.45), hyped = teeter && !afraid;
      const tremble = still ? 0 : Math.sin(time * (female ? 55 : 38)) * Math.max(face.shake, afraid ? (female ? 0.9 : 0.4) : 0);
      const bounce = hyped && !still ? Math.abs(Math.sin(time * 9)) * 6 : 0;
      tall -= face.crouch + (afraid ? 3 : 0);
      const meet = stand === sim.home ? 0 : Math.min(1, d * 1.4), bx = sim.x + (stand.x - 52 - sim.x) * meet;
      cube.position.set(bx + tremble * 1.6, sim.y - bounce - (sim.sanctuary && sim.x > sim.sanctuary.x - 10 ? Math.sin(meet * Math.PI) * 48 : 0) - Math.abs(Math.sin(face.lift / 12 * Math.PI)) * face.lift);
      cube.rotation = face.tilt + (afraid ? -teeter * 0.14 : hyped ? 0.14 : 0) + tremble * 0.05 + meet * 0.08 + (sim.state === 'air' && !still ? sim.vx / 5000 : 0);
      // The couple waits on the sanctuary pillar; their child matures between them.
      const home = sim.sanctuary ?? (sim.cur <= 3 ? sim.home : null);
      nest.clear(); glints.clear(); young.clear(); kinfolk.clear();
      light.visible = Boolean(home);
      for (const s of vapor) s.visible = false;
      if (home) {
        const t = home.top;
        if (sim.sanctuary) {
          const near = Math.max(0, 1 - Math.abs(home.x - sim.x) / 500);
          hopPhase += dt * (3 + near * 4);
          const hop = still ? 0 : Math.max(0, Math.abs(Math.sin(hopPhase)) * (2 + near * 10) * (1 - meet));
          // Departure takes the partner's own polarity: ink for him, white for her.
          const partnerDark = female, color = partnerDark ? OBSIDIAN : 0xffffff;
          const at = k => [home.x + 6 + k * k * 1100, t - Math.sin(Math.min(1, k * 1.4) * Math.PI / 2) * 230];
          const [px, py] = fly.v > 0 ? at(fly.v) : [home.x + 70 - 64 * meet, t - hop];
          light.position.set(px, py);
          light.rotation = fly.v > 0 ? 0.25 : -meet * 0.08;
          paint(lightBody, !partnerDark, SIZE);
          place(lightGlow, 0, -SIZE / 2, 90, 90, color, 0.7);
          if (fly.v > 0) vapor.forEach((s, i) => {
            const k = fly.v - i * 0.035;
            if (k < 0) return;
            const [x, y] = at(k), size = 46 - i * 3;
            place(s, x, y - SIZE / 2 + Math.sin(time * 6 + i) * i, size, size, color, 0.75 * (1 - i / 11));
          });
        } else {
          // Both parents turn their eyes and lean after the child, with a few small hops.
          if (farewell !== home) { farewell = home; since = time; }
          const age = time - since;
          const watch = (g, isWhite, px, phase) => {
            const hop = !still && age < 3.5 ? Math.abs(Math.sin(age * 7 + phase)) * 9 * (1 - age / 3.5) : 0;
            const gx = Math.max(-5, Math.min(5, (sim.x - px) / 30)), gy = Math.max(-4, Math.min(3, (sim.y - t) / 30));
            paint(g, isWhite, SIZE, gx, gy);
            g.rotation = gx * 0.025;
            return [px, t - hop];
          };
          // The former player keeps the left spot.
          const [ex, ey] = watch(kinfolk, sim.elder, home.x - 52, 0), [lx, ly] = watch(lightBody, !sim.elder, home.x + 6, 1.4);
          kinfolk.position.set(ex, ey); light.position.set(lx, ly); light.rotation = 0;
          place(lightGlow, 0, -SIZE / 2, 70, 70, sim.elder ? OBSIDIAN : 0xffffff, 0.45);
        }
        // Hearts rise, then gather into the newborn once a continuation is chosen.
        const bx = home.x - 23, gather = Math.min(1, cub.v / 0.45);
        if (sim.sanctuary && d > 0.5 && fly.v === 0 && gather < 1) for (let i = 0; i < 10; i++) {
          const life = mod(time * 0.28 + i / 10, 1), hx = bx + Math.sin(i * 2.3 + life * 5) * 20, hy = t - 38 - life * 110;
          heart(glints, hx + (bx - hx) * gather, hy + (t - 14 - hy) * gather, (4 + i % 3) * (1 - gather * 0.6), i % 2 ? OBSIDIAN : 0xffffff, Math.max(gather, Math.sin(life * Math.PI)) * (d - 0.5) * 2);
        }
        if (cub.v > 0.45) {
          const age = (cub.v - 0.45) / 0.55;
          glints.circle(bx, t - 14, 12 + age * 46).fill({ color: cubFemale ? 0xffffff : OBSIDIAN, alpha: 0.35 * (1 - age) });
          paint(young, cubFemale, SIZE * (0.25 + age * 0.75));
          young.position.set(bx, t - Math.abs(Math.sin(age * 9)) * 5 * (1 - age));
        }
      }

      smoke.forEach((s, i) => {
        const age = burst ? (time - burst.start - i * 0.018) / (0.6 + burst.a * 0.9) : 2;
        s.visible = Boolean(burst) && age >= 0 && age < 1 && i < 5 + Math.round(burst.a * 23);
        if (!s.visible) return;
        const side = mod(i * 0.618, 1) - 0.5, size = 8 + burst.a * 14 + age * 14;
        place(s, burst.x + side * 26 + Math.sin(age * 4 + i) * (4 + burst.a * 16) * age, burst.y - age * (24 + burst.a * 150) * (0.6 + mod(i * 0.37, 0.4)), size, size * 1.5, mood, (0.18 + burst.a * 0.55) * (1 - age));
      });
      const spread = 70 + pull * 14 + face.aura + power * 70 + (hyped ? 26 : 0);
      wisps.forEach((s, i) => {
        s.visible = power > 0.02 && !still;
        if (!s.visible) return;
        const life = mod(time * (0.6 + i % 3 * 0.2) + i / 12, 1), size = 12 + power * 22;
        place(s, cube.x + Math.sin(i * 2.4 + time * 2) * (14 + power * 20), cube.y - life * (30 + power * 70), size, size * 1.6, mood, power * 0.55 * (1 - life));
      });
      place(aura, 0, -tall / 2, spread, spread, mood, 0.45 * (1 - d * 0.8));
      body.clear().roundRect(-wide / 2, -tall, wide, tall, 8).fill(female ? 0xffffff : OBSIDIAN).stroke({ color: female ? OBSIDIAN : cap, width: 1, alpha: 0.5 })
        .roundRect(-wide / 2 + 4, -tall + 2.5, wide - 8, 3, 1.5).fill({ color: glow, alpha: 0.16 });
      const look = Math.max(-4, Math.min(4, (v ? v.vx : sim.vx) / 150));
      // After a short still beat in the rain, shake the water off.
      if (sim.state !== 'idle' || drag || kind !== 'rain' || sleep.v > 0.1) idleSince = time;
      const soaked = (time - idleSince) % 3.5;
      if (time - idleSince > 2 && soaked > 2 && soaked < 2.6) {
        const k = (soaked - 2) / 0.6;
        cube.rotation += Math.sin(time * 42) * 0.16 * (1 - k);
        for (let i = 0; i < 10; i++) {
          const a = Math.PI * (1 + i / 9);
          line.circle(sim.x + Math.cos(a) * (17 + k * 30), sim.y - 16 + Math.sin(a) * (15 + k * 22) + k * k * 26, 1.8).fill({ color: female ? 0xffffff : OBSIDIAN, alpha: 0.8 * (1 - k) });
        }
      }
      snores = snores.filter(start => time - start < 2.2);
      for (const start of snores) {
        const age = (time - start) / 2.2;
        if (age < 0) continue;
        const x = sim.x + 16 + age * 34 + Math.sin(age * 7) * 5, y = sim.y - 30 - age * 72, z = 3 + age * 6;
        for (const [width, a] of [[6, 0.18], [1.8, 0.85]]) line.moveTo(x - z, y - z).lineTo(x + z, y - z).lineTo(x - z, y + z).lineTo(x + z, y + z)
          .stroke({ color: female ? 0xffffff : OBSIDIAN, width, alpha: a * Math.sin(Math.min(1, age + 0.08) * Math.PI), cap: 'round', join: 'round' });
      }
      const wake = 1 - sleep.v;
      const aperture = (1 + face.wide * 0.55 + (sim.state === 'air' ? 0.25 : 0) + (afraid ? (female ? 0.8 : 0.5) : 0) - pull * 0.55) * (1 - face.flutter * Math.abs(Math.sin(time * 16)) * 0.8) * (time % 4.1 < 0.12 ? 0.2 : 1);
      const open = 3.1 * aperture * wake + 0.6 * sleep.v;
      const gaze = (look + meet * 3) * wake, ey = -tall * 0.6;
      eyes.clear();
      for (const x of [-5, 5]) {
        if (face.joy > 0.4 || d > 0.8) eyes.moveTo(x + gaze - 3, ey + 1).quadraticCurveTo(x + gaze, ey - 4, x + gaze + 3, ey + 1).stroke({ color: female ? OBSIDIAN : cap, width: 1.8, cap: 'round' });
        else eyes.roundRect(x + gaze - 2.4 - sleep.v, ey - open + sleep.v * 2, 4.8 + sleep.v * 2, open * 2, Math.min(2.4, open)).fill({ color: female ? OBSIDIAN : cap, alpha: 1 - sleep.v * 0.2 });
      }
    }
  };
}
