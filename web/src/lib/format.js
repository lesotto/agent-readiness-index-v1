export const usd = (n, digits) => {
  if (n == null || isNaN(n)) return '—';
  const d = digits != null ? digits : Math.abs(n) < 1 && n !== 0 ? 3 : Math.abs(n) < 100 ? 2 : 0;
  return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
};
export const num = (n) => (n == null || isNaN(n) ? '—' : Number(n).toLocaleString('en-US'));
export const date = (s) => {
  if (!s) return '';
  if (!/^\d{4}-\d{2}(-\d{2})?([T ][\d:.]+Z?)?$/.test(String(s).trim())) return String(s);
  const d = new Date(String(s).trim().length === 7 ? s + '-01' : s);
  if (isNaN(d)) return s;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
};
export const dateTime = (s) => {
  if (!s) return '';
  const d = new Date(s);
  if (isNaN(d)) return s;
  return d.toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' });
};
export const gradeOf = (score) => (score == null ? '—' : score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F');
export const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
