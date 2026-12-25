// Pure fixed-step simulation. No DOM or rendering code.
export const STEP = 1 / 120, G = 1600, SIZE = 28, POWER = 7.2, VMAX = 1100;
export const CENTER = 9, DEAD_CENTER = 3, GOAL = 1000;

const rng = seed => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function launchVelocity(dx, dy) {
  let vx = -dx * POWER, vy = -dy * POWER;
  const k = Math.min(1, VMAX / (Math.hypot(vx, vy) || 1));
  return { vx: vx * k, vy: vy * k };
}

export class Sim {
  constructor(seed = Date.now()) {
    this.rand = rng(seed >>> 0);
    this.t = this.clock = this.gain = 0;
    this.speed = 1;
    this.test = false; // debug: every scoring jump is worth 100
    this.pillars = [{ x: 0, bx: 0, top: 0, base: 0, vamp: 0, vrate: 0, w: 100, amp: 0, rate: 0, phase: 0 }];
    this.cur = this.reached = this.score = this.streak = 0;
    this.sanctuary = this.home = null;
    this.grow();
    this.reset();
  }
  // Motion has its own clock so speeding up never makes a pillar jump.
  phaseAt(t) { return this.clock + (t - this.t) * this.speed; }
  xAt(p, t) { return p.bx + p.amp * this.gain * Math.sin(this.phaseAt(t) * p.rate + p.phase); }
  topAt(p, t) { return p.base + p.vamp * this.gain * Math.sin(this.phaseAt(t) * p.vrate + p.phase); }
  grow() {
    while (this.pillars.length < this.cur + 6 && !this.sanctuary) {
      const n = this.pillars.length, prev = this.pillars[n - 1];
      if (this.score >= GOAL) {
        // One wide, still pillar ends the journey. Nothing is generated past it.
        const s = { bx: prev.bx + 270, top: prev.base, base: prev.base, w: 220, amp: 0, vamp: 0, rate: 0, vrate: 0, phase: 0 };
        s.x = s.bx;
        this.pillars.push(this.sanctuary = s);
        break;
      }
      // Limits keep every jump well inside the maximum launch range.
      const rise = Math.min(40 + n * 4, 130);
      // A pillar either sways or rises, never both.
      const roll = this.rand(), lifting = roll < 0.45, moving = !lifting && roll < 0.65;
      const p = {
        bx: prev.bx + 160 + this.rand() * 110 + Math.min(n, 25) * 4,
        base: Math.max(-170, Math.min(170, prev.base + (this.rand() * 2 - 1) * rise)),
        vamp: lifting ? 40 : 0,
        vrate: 0.8 + this.rand() * 0.5,
        w: Math.max(54, 96 - n * 1.3 - this.rand() * 10),
        amp: moving ? 30 : 0,
        rate: 0.9 + this.rand() * 0.6,
        phase: this.rand() * Math.PI * 2
      };
      p.x = this.xAt(p, this.t);
      p.top = this.topAt(p, this.t);
      this.pillars.push(p);
    }
  }
  // A new generation starts on the couple's own pillar, between the two parents.
  continueCycle(elderFemale) {
    const home = this.sanctuary ?? this.pillars[this.cur];
    Object.assign(this, { pillars: [home], cur: 0, reached: 0, score: 0, streak: 0, sanctuary: null, home, elder: elderFemale, gain: 0 });
    this.grow();
    Object.assign(this, { x: home.x - 23, y: home.top, vx: 0, vy: 0, state: 'idle' });
  }
  reset() {
    const p = this.pillars[this.cur];
    Object.assign(this, { x: p.x, y: p.top, vx: 0, vy: 0, state: 'idle' });
  }
  launch({ vx, vy }) {
    if (this.state !== 'idle' || vy > -80) return false;
    Object.assign(this, { vx, vy, state: 'air' });
    return true;
  }
  step() {
    // Still below 100; from 35% strength at 100 to full at 1000, eased in.
    const goal = this.test || this.score < 100 ? 0 : 0.35 + 0.65 * Math.min(1, (this.score - 100) / 900);
    this.gain += Math.max(-0.3 * STEP, Math.min(0.3 * STEP, goal - this.gain));
    this.speed = 1 + this.gain * 0.5;
    this.clock += STEP * this.speed;
    this.t += STEP;
    for (const p of this.pillars) { p.was = p.top; p.x = this.xAt(p, this.t); p.top = this.topAt(p, this.t); }
    if (this.state !== 'air') return null;
    const prevY = this.y, prevX = this.x, half = SIZE / 2;
    this.vy += G * STEP;
    this.x += this.vx * STEP;
    this.y += this.vy * STEP;
    for (let i = 0; i < this.pillars.length; i++) {
      const p = this.pillars[i], dx = this.x - p.x;
      if (this.vy > 0 && prevY <= p.was && this.y >= p.top && Math.abs(dx) < p.w / 2 + half * 0.7) return this.land(i, dx);
      if (this.y > p.top + 4 && Math.abs(dx) < p.w / 2 + half) {
        this.x = p.x + (prevX < p.x ? -1 : 1) * (p.w / 2 + half);
        this.vx = 0;
      }
    }
    if (this.y > 560) { this.state = 'dead'; return { type: 'fall' }; }
    return null;
  }
  // Scoring applies only to new ground (beyond the furthest pillar reached):
  //   next pillar, centered:   1 + streak bonus (max 4) + 1 if dead center
  //   next pillar, off center: 0, streak unchanged
  //   exactly two ahead (skip): 3, plus 2 if centered; off center keeps streak
  //   anything else:           0, streak unchanged
  land(i, dx) {
    const jump = i - this.cur, fresh = i > this.reached, p = this.pillars[i];
    const off = Math.abs(dx), center = fresh && (jump === 1 || jump === 2) && off <= CENTER;
    const skip = fresh && jump === 2;
    if (center) this.streak++;
    let points = 0;
    if (skip) points = 3 + (center ? 2 : 0);
    else if (center) points = 1 + Math.min(this.streak - 1, 4) + (off <= DEAD_CENTER ? 1 : 0);
    if (this.test && points) points = 100;
    this.score += points;
    this.reached = Math.max(this.reached, i);
    this.cur = i;
    Object.assign(p, { bx: p.x, amp: 0, base: p.top, vamp: 0 });
    Object.assign(this, { y: p.top, vx: 0, vy: 0, state: 'idle' });
    if (this.score >= GOAL && !this.sanctuary) this.pillars.length = i + 2;
    this.grow();
    const accuracy = Math.max(0, 1 - off / (p.w / 2 + SIZE * 0.35));
    return { type: 'land', center, skip, points, accuracy, edge: off > p.w / 2 - 5, dx, pillar: i, reunion: p === this.sanctuary };
  }
}
