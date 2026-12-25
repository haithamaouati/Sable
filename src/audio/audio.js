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
    nodes = { dirge, sub, airGain, filter, tone, pluck, thud, chime };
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
