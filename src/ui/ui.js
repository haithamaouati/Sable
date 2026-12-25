export const $ = id => document.getElementById(id);

export function refresh({ best, muted }, sim, mode) {
  $('menu').hidden = mode !== 'menu';
  $('reset').hidden = mode === 'play';
  $('hud').hidden = mode !== 'play';
  $('over').hidden = mode !== 'over';
  // Credits and the weather switcher belong to Home only.
  $('credits').hidden = $('sky').hidden = mode !== 'menu';
  document.querySelector('header').hidden = mode === 'reunion';
  if (mode !== 'reunion') $('dawn').hidden = true;
  $('mute').setAttribute('aria-pressed', muted);
  $('best').textContent = $('hudBest').textContent = best;
  $('score').textContent = sim.score;
  $('streak').hidden = sim.streak < 2;
  $('streak').textContent = `STREAK x${sim.streak}`;
}
