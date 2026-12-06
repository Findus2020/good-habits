const pad = (n) => String(n).padStart(2, '0');

export function toKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(k, n) {
  const d = fromKey(k);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

export function todayKey() {
  return toKey(new Date());
}

/** Montag = 0 … Sonntag = 6 */
export function weekdayIndex(k) {
  return (fromKey(k).getDay() + 6) % 7;
}

export function formatLong(k) {
  return fromKey(k).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatShort(k) {
  return fromKey(k).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function relativeLabel(k) {
  const t = todayKey();
  if (k === t) return 'Heute';
  if (k === addDays(t, -1)) return 'Gestern';
  if (k === addDays(t, -2)) return 'Vorgestern';
  return fromKey(k).toLocaleDateString('de-DE', { weekday: 'long' });
}
