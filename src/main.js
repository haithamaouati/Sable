import { Sim, STEP, QUESTS, launchVelocity } from './game/sim.js';
import { createRenderer } from './game/render.js';
import * as audio from './audio/audio.js';
import * as store from './storage.js';
import { readShared, shareScore } from './share.js';
import { $, refresh } from './ui/ui.js';
import { goOffline } from './pwa.js';

const data = store.load();
// Test runs keep their own throwaway lineage, so saved records stay honest.
const trial = { gen: 1, stars: 0 };
let boost = false, moving = true, leaps = 0, barsTimer, bannerTimer;
const ACTS = [['Solitude', 'Find your rhythm'], ['Distant Echo', 'Moving pillars & skip leaps'], ['Seasonal Trial', 'Swift seasons, wider leaps'], ['Threshold', 'Calm air leads to the sanctuary']];
function cine(seconds, zoom, pan) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  view.cine(seconds, zoom, pan);
  $('bars').classList.add('on'); beatUntil = performance.now() + seconds * 1000; // also ducks the ambience
  clearTimeout(barsTimer); barsTimer = setTimeout(() => $('bars').classList.remove('on'), seconds * 1000);
}
function endCine() { clearTimeout(barsTimer); $('bars').classList.remove('on'); view.cine(0.3); beatUntil = 0; }
function announce() {
  const i = sim.act, el = $('banner');
  el.textContent = `ACT ${roman(i + 1)} \u00b7 ${ACTS[i][0].toUpperCase()} \u2014 ${ACTS[i][1]}`;
  el.hidden = true; void el.offsetWidth; el.hidden = false;
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { el.hidden = true; }, 2600);
}
let echo = data.best, beatUntil = 0;
const roman = n => [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].reduce((out, [v, r]) => { while (n >= v) { out += r; n -= v; } return out; }, '');
let sim = new Sim(), mode = 'menu', drag = null, weather = 'auto';
let test = false, combo = 0, landAt = -Infinity, launchAt = 0, taps = 0, lastTap = 0;
let overTimer, resetTimer, noteTimer, dawnTimer;
audio.setMuted(data.muted);
const view = await createRenderer($('stage'), matchMedia('(prefers-reduced-motion: reduce)').matches);

const openDrawer = open => { $('drawer').classList.toggle('open', open); $('dev').setAttribute('aria-expanded', open); };
const sync = () => { refresh(data, sim, mode); $('share').hidden = sim.test;
  const line0 = test ? trial : data;
  $('gen').textContent = `Gen ${roman(line0.gen)}`;
  const [goal, need, reward] = QUESTS[sim.quest % QUESTS.length];
  $('hudGen').textContent = `${goal} ${sim.progress}/${need} \u00b7 +${reward}`;
  $('actName').textContent = `Act ${roman(sim.act + 1)}`;
  $('fill').style.width = `${Math.min(100, sim.score / 10)}%`;
  $('dev').hidden = !(test && mode === 'play');
  if ($('dev').hidden) openDrawer(false);
  view.legacy(line0.stars, echo); };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Haptics stay silent when muted, with reduced motion, or where unsupported (iOS Safari).
const buzz = ms => { if (!data.muted && !calm.matches) try { navigator.vibrate?.(ms); } catch { /* blocked */ } };
const cancel = () => { drag = null; audio.tension(0); };

function note(text) {
  clearTimeout(noteTimer);
  $('toast').textContent = text;
  $('toast').style.opacity = 1;
  noteTimer = setTimeout(() => { $('toast').style.opacity = 0; }, 3000);
}

// Quality and score only; Sable never speaks.
function callout(event) {
  const word = sim.test ? '' : event.bonus ? 'GOAL' : event.skip ? 'SKIP' : combo > 2 ? 'COMBO' : Math.abs(event.dx) <= 3 ? 'EXCELLENT' : 'CLEAN';
  const el = $('callout'), at = view.anchor(sim);
  el.textContent = `${word} +${event.points}`.trim();
  el.style.left = `${Math.max(70, Math.min(innerWidth - 70, at.x))}px`;
  el.style.top = `${Math.max(90, at.y - at.r - 16)}px`;
  el.hidden = false;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
}

function reunite() {
  mode = 'reunion'; cancel(); view.reunion(true); cine(2.2, 0.16);
  (sim.test ? trial : data).stars++; store.persist(data);
  dawnTimer = setTimeout(() => { $('choice').hidden = false; $('genders').hidden = true; $('dawn').hidden = false; }, 3600);
}
function fail() {
  mode = 'dying'; cancel();
  view.emote('fall'); view.eclipse(true); audio.loss(); buzz(35); cine(1.6, 0.08);
  $('result').textContent = sim.test ? `Score ${sim.score}. Debug run, Best unchanged.` : `Score ${sim.score}. Best ${data.best}.`;
  overTimer = setTimeout(() => { mode = 'over'; sync(); }, 900);
}

function handle(event) {
  if (event.type === 'land') {
    const side = Math.sign(event.dx) || 1;
    view.squash(1.2 + event.accuracy * 0.15, 0.8 - event.accuracy * 0.1); view.shake();
    if (event.center) buzz(14);
    audio.landing(event.center, sim.streak);
    view.plume(sim.x, sim.y, event.accuracy);
    view.emote(event.edge ? 'wobble' : event.center || event.skip ? 'joy' : 'calm', side);
    if (event.center) view.perfect(sim.pillars[event.pillar], sim.streak);
    // Momentum is visual only: scoring jumps within 4.5 s of the last landing.
    const now = performance.now();
    combo = event.points ? (now - landAt <= 4500 ? combo + 1 : 1) : 0;
    landAt = now;
    if (event.points) callout(event);
    // Test runs never change the saved Best.
    if (!sim.test) data.best = Math.max(data.best, sim.score);
    view.setSeason(sim.season);
    leaps++;
    if (sim.score < 1000 && sim.act > Math.min(3, Math.floor((sim.score - event.points) / 250))) { announce(); view.breath(); } // no camera move while the player may be aiming
    store.persist(data);
    if (event.reunion) reunite();
  } else if (event.type === 'retry') {
    view.emote('wobble'); note('The sanctuary waits. Try again.');
  } else {
    fail();
  }
  sync();
}

function restart(next) {
  clearTimeout(overTimer); clearTimeout(dawnTimer); cancel(); $('name').blur();
  sim = new Sim(); sim.test = test; sim.boost = boost; sim.frozen = !moving; leaps = 0;
  $('banner').hidden = true; view.skipDrop(); mode = next; echo = data.best; beatUntil = 0;
  view.kin(data.gender === 'female');
  combo = 0; landAt = -Infinity; $('callout').hidden = true;
  view.eclipse(false); view.reunion(false); view.rest(next === 'menu'); view.setSeason(0); sync();
}

const canvas = view.canvas;
const aiming = () => mode === 'play' && sim.state === 'idle' && drag?.pulled ? drag : null;
canvas.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button > 0 || drag) return;
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId); view.skipDrop();
  if (performance.now() < entering) { entering = 0; endCine(); }
  const at = view.anchor(sim);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, pulled: false, onSable: Math.hypot(e.clientX - at.x, e.clientY - at.y) <= at.r, since: e.timeStamp };
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== drag?.id) return;
  drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y;
  const length = Math.hypot(drag.dx, drag.dy);
  if (length > 14 && !drag.pulled) { drag.pulled = true; if (mode === 'play') buzz(6); }
  if (aiming()) audio.tension(Math.min(length / 150, 1));
});
canvas.addEventListener('pointerup', e => {
  if (e.pointerId !== drag?.id) return;
  const { dx, dy, pulled, onSable, since } = drag;
  cancel();
  if (!pulled) {
    if (sim.state !== 'idle') return;
    if (onSable && e.timeStamp - since < 500 && mode === 'menu') { view.snore(); audio.snore(); }
    else if (onSable && e.timeStamp - since < 500) { view.emote('greet');
      if (data.gender === 'female') view.squash(1.05, 0.96); else view.squash(1.12, 0.9); }
    return;
  }
  if (mode === 'play' && Math.hypot(dx, dy) > 14 && sim.launch(launchVelocity(dx, dy))) { view.squash(0.78, 1.25); view.emote('leap'); audio.leap(); launchAt = performance.now(); }
});
canvas.addEventListener('pointercancel', cancel);
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; cancel(); } });
$('dev').onclick = () => openDrawer($('dev').getAttribute('aria-expanded') !== 'true');
const ready = () => test && mode === 'play' && sim.state === 'idle';
$('scores').onclick = e => {
  const score = e.target.dataset.score;
  if (score === undefined || !ready()) return;
  cancel(); sim.warp(Number(score)); view.setSeason(sim.season); sync(); announce();
};
$('boost').onchange = e => { boost = sim.boost = e.target.checked; };
$('motion').onchange = e => { moving = e.target.checked; sim.frozen = !moving; };
$('season').onchange = e => view.force(e.target.value === '' ? null : Number(e.target.value));
$('weather').onchange = e => { weather = e.target.value; };
$('doFall').onclick = () => { if (ready()) { fail(); sync(); } };
$('doReunion').onclick = () => {
  if (!ready()) return;
  sim.warp(1000); sim.cur = sim.pillars.indexOf(sim.sanctuary); sim.reset();
  reunite(); sync();
};
$('doReset').onclick = () => { trial.gen = 1; trial.stars = 0; sync(); note('Test legacy reset'); };
// Debug cheat: three quick taps on the credit icon.
$('sable').onclick = e => {
  e.stopPropagation();
  
  const now = performance.now();
  taps = now - lastTap <= 700 ? taps + 1 : 1;
  lastTap = now;
  if (taps < 3) return;
  taps = 0; test = !test; sim.test = test;
  if (!test) { boost = false; moving = true; sim.boost = sim.frozen = false; view.force(null); weather = 'auto'; }
  sync();
  note(test ? 'Developer mode unlocked' : 'Developer mode off');
};
document.addEventListener('touchmove', e => { if (!e.target.closest('#over, #drawer')) e.preventDefault(); }, { passive: false });
for (const type of ['contextmenu', 'dblclick', 'gesturestart']) document.addEventListener(type, e => { if (e.target.id !== 'name') e.preventDefault(); });
for (const type of ['pointerup', 'click', 'keydown']) addEventListener(type, () => audio.unlock(), { capture: true });

const disarm = () => { clearTimeout(resetTimer); $('reset').querySelector('span').hidden = true; };
$('reset').onclick = () => {
  const label = $('reset').querySelector('span');
  if (label.hidden) { label.hidden = false; resetTimer = setTimeout(disarm, 3000); return; }
  disarm(); data.best = 0; store.persist(data); sync(); note('Best score reset');
};
$('home').onclick = () => { disarm(); restart('menu'); };
let entering = 0;
const begin = () => { restart('play'); view.drop(); cine(1.9, 0.14); audio.swell(); announce(); entering = performance.now() + 1900; };
$('play').onclick = () => { disarm(); begin(); };
$('again').onclick = () => restart('play'); // instant retry, no intro
$('continue').onclick = () => { $('choice').hidden = true; $('genders').hidden = false; };
// The chosen hatchling grows in the nest, then begins its own search.
for (const button of $('genders').querySelectorAll('button')) button.onclick = () => {
  const elder = data.gender === 'female', female = button.dataset.g === 'female';
  data.gender = button.dataset.g; store.persist(data); $('dawn').hidden = true;
  view.hatch(female); cine(2.2, 0.16);
  dawnTimer = setTimeout(() => {
    sim.continueCycle(elder);
    (sim.test ? trial : data).gen++; store.persist(data); echo = data.best;
    mode = 'play'; combo = 0; landAt = -Infinity;
    view.kin(female); view.reunion(false); view.setSeason(0); sync();
  }, 7000);
};
// The partner leaves as light, and the search starts again.
$('replay').onclick = () => { $('dawn').hidden = true; view.depart(); cine(2.2, 0, 180); dawnTimer = setTimeout(() => restart('play'), 4400); };
$('share').onclick = async () => {
  const message = await shareScore($('name').value, sim.score);
  if (message) note(message);
};
$('name').onblur = () => dispatchEvent(new Event('resize'));
$('name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('mute').onclick = () => { data.muted = !data.muted; audio.setMuted(data.muted); store.persist(data); sync(); };
const SKIES = ['auto', 'blossom', 'clear', 'rain', 'leaves', 'snow', 'wind', 'off'];
$('sky').onclick = () => {
  weather = SKIES[(SKIES.indexOf(weather) + 1) % SKIES.length];
  $('sky').title = `Weather: ${weather}`; $('sky').setAttribute('aria-label', `Weather: ${weather}`);
  note(`Weather: ${weather}`);
};

function showShared() {
  const s = readShared();
  $('shared').hidden = !s;
  if (s) $('shared').textContent = `${s.date} \u00b7 ${s.name} \u00b7 ${s.score}`;
}

let last = performance.now(), acc = 0, heard = 0;
requestAnimationFrame(function frame(now) {
  requestAnimationFrame(frame); // scheduled first, so one bad frame cannot freeze the game
  acc += Math.min((now - last) / 1000, 0.1); last = now;
  for (; acc >= STEP; acc -= STEP) {
    // The menu also advances time so pillars and predictions stay in step.
    const event = sim.step();
    if (event && mode === 'play') handle(event);
  }
  if (now - heard > 300) { heard = now; if (!drag) sim.storm = ['rain', 'wind', 'snow'].includes(view.climate().kind); audio.ambience(mode === 'dying' || mode === 'over' || document.hidden ? null : view.climate(), now < beatUntil ? 0.35 : 1); }
  const aim = aiming();
  const coach = mode === 'play' && sim.act === 0 && leaps < 3 && !drag && sim.state === 'idle';
  view.hint(coach); $('hint').hidden = !coach;
  if (coach) { const at = view.anchor(sim); $('hint').style.left = `${Math.max(90, at.x)}px`; $('hint').style.top = `${at.y + at.r}px`; }
  view.reticle(mode === 'play' ? drag : null);
  const held = mode === 'play' && combo > 1 ? Math.min(combo - 1, 4) / 4 : 0;
  view.surge(held * (aim ? 1 : Math.max(0, 1 - (now - landAt) / 4500)));
  view.draw(sim, aim, aim && launchVelocity(aim.dx, aim.dy), now / 1000, weather);
});
addEventListener('visibilitychange', () => { if (document.hidden) { cancel(); audio.ambience(null); }
  audio.setMuted(document.hidden || data.muted); // silence every layer in the background
});
view.kin(data.gender === 'female');
showShared();
view.rest(true);
sync();
goOffline();
