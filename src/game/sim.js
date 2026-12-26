// Pure fixed-step simulation. No DOM or rendering code.
export const STEP = 1 / 120, G = 1600, SIZE = 28, POWER = 7.2, VMAX = 1100;
export const CENTER = 9, DEAD_CENTER = 3, GOAL = 1000;

// Short goals that rotate inside a long run: label, count, reward.
export const QUESTS = [['Land', 5, 5], ['Centers in a row', 3, 10], ['Skip leaps', 2, 12], ['Dead centers', 2, 12]];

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
    this.test = this.boost = this.frozen = false; // debug flags: unrecorded run, +100 jumps, still pillars
    this.pillars = [{ x: 0, bx: 0, top: 0, base: 0, vamp: 0, vrate: 0, w: 100, amp: 0, rate: 0, phase: 0 }];
    this.cur = this.reached = this.score = this.streak = 0;
    this.sanctuary = this.home = null;
    this.season = this.quest = this.progress = 0;
    this.grow();
    this.reset();
  }
  // Motion has its own clock so speeding up never makes a pillar jump.
  phaseAt(t) { return this.clock + (t - this.t) * this.speed; }
  // Acts: 0 Solitude, 1 Distant Echo, 2 Seasonal Trial, 3 Threshold.
  get act() { return Math.min(3, Math.floor(this.score / 250)); }
  // Center tolerance narrows from 9 units to 5 after Act I.
  get tolerance() { return Math.max(5, 9 - Math.max(0, this.score - 250) / 187); }
  // Crosswind in storms and from Act III: fixed for each pillar, so the preview stays true.
  get wind() {
    if (this.frozen || this.act === 0 || (this.act === 1 && !this.storm)) return 0; // never in Act I
    return Math.sin(this.cur * 2.4 + 1) * (this.act === 3 ? 45 : 90);
  }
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
        w: Math.max(54, 96 - n * 1.3 - this.rand() * 10) + (this.act === 2 ? 18 : 0), // wider skip targets
        amp: moving ? 30 : 0,
        rate: 0.9 + this.rand() * 0.6,
        phase: this.rand() * Math.PI * 2
      };
      // After Act I: a narrow target every 5th pillar, a wide one every 7th, uneven spacing.
      if (this.act > 0) {
        if (n % 7 === 0) p.w += 26; else if (n % 5 === 0) p.w = Math.max(46, p.w * 0.78);
        p.bx += n % 2 ? 25 : -15;
      }
      p.phase = n * 2.2 + p.phase * 0.1; // neighbors move out of step
      if (p.vamp) p.vamp = 30 + Math.min(10, n / 6);
      p.x = this.xAt(p, this.t);
      p.top = this.topAt(p, this.t);
      this.pillars.push(p);
    }
  }
  // A new generation starts on the couple's own pillar, between the two parents.
  continueCycle(elderFemale) {
    const home = this.sanctuary ?? this.pillars[this.cur];
    Object.assign(this, { pillars: [home], cur: 0, reached: 0, score: 0, streak: 0, sanctuary: null, home, elder: elderFemale, gain: 0, season: 0, quest: 0, progress: 0 });
    this.grow();
    Object.assign(this, { x: home.x - 23, y: home.top, vx: 0, vy: 0, state: 'idle' });
  }
  // Debug only: jump to a score and rebuild everything ahead.
  warp(score) {
    this.pillars.length = this.cur + 1;
    Object.assign(this, { score, reached: this.cur, streak: 0, sanctuary: null, season: score / 200 });
    this.grow();
    this.reset();
  }
  reset() {
    const p = this.pillars[this.cur];
    Object.assign(this, { x: p.x, y: p.top, vx: 0, vy: 0, state: 'idle' });
  }
  launch({ vx, vy }) {
    if (this.state !== 'idle' || vy > -80) return false;
    Object.assign(this, { vx, vy, state: 'air', drift: this.wind });
    return true;
  }
  step() {
    // Still below 100; from 35% strength at 100 to full at 1000, eased in.
    const goal = this.frozen || this.score < 100 ? 0 : (0.35 + 0.65 * Math.min(1, (this.score - 100) / 900)) * (this.act === 3 ? 0.6 : 1);
    this.gain += Math.max(-0.3 * STEP, Math.min(0.3 * STEP, goal - this.gain));
    this.speed = 1 + this.gain * 0.5;
    this.clock += STEP * this.speed;
    this.t += STEP;
    const first = Math.max(0, this.cur - 3); // older pillars are off screen
    for (const p of this.pillars.slice(first)) { p.was = p.top; p.x = this.xAt(p, this.t); p.top = this.topAt(p, this.t); }
    if (this.state !== 'air') return null;
    const prevY = this.y, prevX = this.x, half = SIZE / 2;
    this.vy += G * STEP;
    this.vx += this.drift * STEP;
    this.x += this.vx * STEP;
    this.y += this.vy * STEP;
    for (let i = first; i < this.pillars.length; i++) {
      const p = this.pillars[i], dx = this.x - p.x;
      if (this.vy > 0 && prevY <= p.was && this.y >= p.top && Math.abs(dx) < p.w / 2 + half * 0.7) return this.land(i, dx);
      if (this.y > p.top + 4 && Math.abs(dx) < p.w / 2 + half) {
        this.x = p.x + (prevX < p.x ? -1 : 1) * (p.w / 2 + half);
        this.vx = 0;
      }
    }
    if (this.y > this.pillars[this.cur].top + 380) {
      // Once the sanctuary is in sight, a miss cannot end the journey.
      if (this.sanctuary) { this.reset(); return { type: 'retry' }; }
      this.state = 'dead';
      return { type: 'fall' };
    }
    return null;
  }
  // Only new ground scores:
  //   next pillar: 1, or when centered 2 + streak bonus (max 4) + 1 if dead center
  //   skipping ahead: 4, or 6 when centered
  // Off center resets the streak. Finished quests add their reward.
  land(i, dx) {
    const jump = i - this.cur, fresh = i > this.reached, p = this.pillars[i];
    const off = Math.abs(dx), center = fresh && off <= this.tolerance, skip = fresh && jump >= 2;
    if (fresh) this.streak = center ? this.streak + 1 : 0;
    let points = 0;
    if (skip) points = center ? 6 : 4;
    else if (fresh) points = center ? 2 + Math.min(this.streak - 1, 4) + (off <= DEAD_CENTER ? 1 : 0) : 1;
    let bonus = 0;
    if (fresh) {
      const [, need, reward] = QUESTS[this.quest % QUESTS.length], kind = this.quest % QUESTS.length;
      if (kind === 0 || (kind === 2 && skip) || (kind === 3 && off <= DEAD_CENTER) || (kind === 1 && center)) this.progress++;
      else if (kind === 1) this.progress = 0;
      if (this.progress >= need) { bonus = reward; this.quest++; this.progress = 0; }
    }
    points += bonus;
    if (this.boost && points) points = 100;
    this.score += points;
    // Seasons turn faster during the trial.
    this.season += Math.max(0, i - this.reached) / (this.act === 2 ? 5 : 8);
    this.reached = Math.max(this.reached, i);
    this.cur = i;
    Object.assign(p, { bx: p.x, amp: 0, base: p.top, vamp: 0 });
    Object.assign(this, { y: p.top, vx: 0, vy: 0, state: 'idle' });
    if (this.score >= GOAL && !this.sanctuary) this.pillars.length = i + 2;
    this.grow();
    const accuracy = Math.max(0, 1 - off / (p.w / 2 + SIZE * 0.35));
    return { type: 'land', bonus, center, skip, points, accuracy, edge: off > p.w / 2 - 5, dx, pillar: i, reunion: p === this.sanctuary };
  }
}
