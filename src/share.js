const clean = text => String(text ?? '').replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '').trim().slice(0, 20);
const whole = v => /^\d{1,6}$/.test(v ?? '') ? Number(v) : null;

// Order is always date, name, score. Incoming values are display only.
const validDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '') && !Number.isNaN(Date.parse(v));
const today = () => {
  const d = new Date(), two = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

export function readShared() {
  const q = new URLSearchParams(location.search);
  const date = q.get('date'), score = whole(q.get('score'));
  if (!validDate(date) || score === null) return null;
  return { date, name: clean(q.get('name')) || 'Someone', score };
}

export async function shareScore(player, score) {
  const date = today(), name = clean(player) || 'Sable';
  const url = new URL(location.pathname, location.origin);
  url.search = new URLSearchParams([['date', date], ['name', name], ['score', String(score)]]);
  const text = `${date} \u00b7 ${name} \u00b7 ${score}`;
  if (navigator.share) {
    try { await navigator.share({ title: 'Sable', text, url: url.href }); return ''; }
    catch (err) { if (err.name === 'AbortError') return ''; }
  }
  try { await navigator.clipboard.writeText(`${text}\n${url.href}`); return 'Link copied'; }
  catch { return url.href; }
}
