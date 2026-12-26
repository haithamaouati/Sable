import * as Tone from 'https://cdn.jsdelivr.net/npm/tone@15.0.4/+esm';

const PENTA = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6'];
let nodes = null, muted = false;

export async function unlock() {
  try {
    await Tone.start();
    if (nodes) return;
    const out = Tone.getDestination();
    out.volume.value = muted ? -80 : -4;
    // Aim bed: low-passed pink air plus a quiet open fifth, silent until pulled.
    const airGain = new Tone.Gain(0).toDestination();
    const filter = new Tone.Filter(220, 'lowpass').connect(airGain);
    new Tone.Noise('pink').connect(filter).start();
    const tone = new Tone.Gain(0).toDestination();
    for (const f of [110, 164.8]) new Tone.Oscillator(f, 'sine').connect(tone).start();
    const wind = new Tone.Filter(260, 'lowpass').toDestination();
    new Tone.Noise({ type: 'brown', volume: -38, fadeIn: 2 }).connect(wind).start();
    const pluck = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.008, decay: 0.28, sustain: 0, release: 0.3 }, volume: -14 }).toDestination();
    const low = new Tone.Filter(320, 'lowpass').toDestination();
    const thud = new Tone.MembraneSynth({ pitchDecay: 0.025, octaves: 3, envelope: { attack: 0.006, decay: 0.22, sustain: 0, release: 0.2 }, volume: -10 }).connect(low);
    const chime = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'sine' }, envelope: { attack: 0.02, decay: 0.6, sustain: 0, release: 1 }, volume: -16 }).toDestination();
    const tail = new Tone.Filter(520, 'lowpass').toDestination();
    const dirge = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.06, decay: 0.9, sustain: 0.1, release: 1.8 }, volume: -15 }).connect(tail);
    const sub = new Tone.Synth({ oscillator: { type: 'sine' }, envelope: { attack: 0.5, decay: 1.2, sustain: 0, release: 1.5 }, volume: -12 }).toDestination();
    const layer = node => { const g = new Tone.Gain(0).toDestination(); node.connect(g); return g; };
    const hiss = (type, filter) => { new Tone.Noise(type).connect(filter).start(); return filter; };
    const rainGain = layer(hiss('white', new Tone.Filter(1800, 'bandpass')));
    const gust = new Tone.Filter({ frequency: 420, type: 'bandpass', Q: 1.2 });
    new Tone.LFO(0.07, 260, 700).connect(gust.frequency).start();
    const windGain = layer(hiss('pink', gust));
    const rustle = new Tone.Gain(0.5);
    new Tone.LFO(0.35, 0.05, 1).connect(rustle.gain).start();
    hiss('white', new Tone.Filter(3800, 'highpass')).connect(rustle);
    const leafGain = layer(rustle);
    const drone = new Tone.Gain(0).toDestination();
    for (const f of [146.8, 220.3]) new Tone.Oscillator(f, 'sine').connect(drone).start();
    const drop = new Tone.Synth({ oscillator: { type: 'sine' }, envelope: { attack: 0.004, decay: 0.07, sustain: 0, release: 0.05 }, volume: -30 }).toDestination();
    nodes = { rainGain, windGain, leafGain, drone, drop, dirge, sub, airGain, filter, tone, pluck, thud, chime };
  } catch { /* the game stays playable without audio */ }
}

export function setMuted(value) {
  muted = value;
  if (nodes) Tone.getDestination().volume.rampTo(muted ? -80 : -4, 0.08);
}
export function tension(p) {
  if (!nodes) return;
  nodes.airGain.gain.rampTo(p * 0.05, 0.18);
  nodes.tone.gain.rampTo(p * p * 0.022, 0.18);
  nodes.filter.frequency.rampTo(220 + p * 280, 0.18);
}
export function leap() {
  nodes?.pluck.triggerAttackRelease(['G4', 'D5'], '16n');
}
export function landing(perfect, streak) {
  if (!nodes) return;
  nodes.thud.triggerAttackRelease('G1', '16n');
  if (!perfect) return;
  const i = Math.min(streak - 1, PENTA.length - 3), now = Tone.now();
  nodes.chime.triggerAttackRelease(PENTA[i], '4n', now + 0.04);
  if (streak > 1) nodes.chime.triggerAttackRelease(PENTA[i + 2], '4n', now + 0.13);
}
export function loss() {
  if (!nodes) return;
  const now = Tone.now();
  ['A3', 'F3', 'D3'].forEach((note, i) => nodes.dirge.triggerAttackRelease(note, '4n', now + i * 0.38));
  nodes.sub.triggerAttackRelease('D2', 1.6, now + 0.2);
}
// Crossfades the background bed. Pass null to fade it out (fall, hidden tab).
export function ambience(climate, level = 1) {
  if (!nodes) return;
  const kind = climate?.kind, warm = climate && climate.season < 2 && kind !== 'rain';
  const to = (gain, value) => gain.gain.rampTo(value * level, climate ? 2.5 : 1.2);
  to(nodes.rainGain, kind === 'rain' ? 0.035 : 0);
  to(nodes.windGain, kind === 'wind' || kind === 'snow' ? 0.09 : kind === 'blossom' ? 0.025 : 0);
  if (level < 1) nodes.windGain.gain.rampTo(0.05, 1.5); // milestone: the wind shifts
  to(nodes.leafGain, kind === 'leaves' ? 0.014 : 0);
  to(nodes.drone, warm ? 0.008 : 0);
  if (kind === 'rain' && Math.random() < 0.6) nodes.drop.triggerAttackRelease(900 + Math.random() * 900, 0.04, Tone.now() + Math.random() * 0.2);
}
// A low breath in, then a softer breath out. Muting is handled by the master volume.
let snoring = null, lastSnore = -10;
export function snore() {
  if (!nodes || muted || Tone.now() - lastSnore < 2.4) return;
  if (!snoring) {
    const filter = new Tone.Filter(340, 'lowpass').toDestination();
    const breath = new Tone.NoiseSynth({ noise: { type: 'brown' }, envelope: { attack: 0.6, decay: 0.5, sustain: 0, release: 0.3 }, volume: -20 }).connect(filter);
    const hum = new Tone.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: 0.55, decay: 0.55, sustain: 0, release: 0.4 }, volume: -19 }).connect(filter);
    snoring = { breath, hum };
  }
  lastSnore = Tone.now();
  snoring.breath.triggerAttackRelease(0.8, lastSnore, 1);
  snoring.hum.triggerAttackRelease('E2', 0.8, lastSnore);
  snoring.breath.triggerAttackRelease(0.8, lastSnore + 1.2, 0.5);
}
// Rising air for the sky entry.
let rush = null;
export function swell() {
  if (!nodes || muted) return;
  if (!rush) {
    const filter = new Tone.Filter(700, 'lowpass').toDestination();
    rush = new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 1.2, decay: 0.5, sustain: 0, release: 0.3 }, volume: -22 }).connect(filter);
  }
  rush.triggerAttackRelease(1.4);
}
