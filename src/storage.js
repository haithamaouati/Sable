const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

export function load() {
  const old = get('sable_save_v1')?.match(/"bestScore":(\d+)/)?.[1];
  const best = Math.max(Number(get('sable_best')) || 0, Number(old) || 0);
  if (old) { set('sable_best', best); try { localStorage.removeItem('sable_save_v1'); } catch {} }
  return { best, muted: get('sable_muted') === '1', gender: get('sable_gender') === 'female' ? 'female' : 'male', gen: Number(get('sable_gen')) || 1, stars: Number(get('sable_stars')) || 0 };
}
export function persist({ best, muted, gender, gen, stars }) {
  set('sable_gen', gen); set('sable_stars', stars);
  set('sable_gender', gender);
  set('sable_best', best);
  set('sable_muted', muted ? '1' : '0');
}
