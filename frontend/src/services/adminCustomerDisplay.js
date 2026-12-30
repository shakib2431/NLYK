const ADMIN_TIME_ZONE = 'Asia/Kolkata';

export function adminDateKey(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ADMIN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type) => parts.find((item) => item.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function formatAdminDateTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Unknown';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: ADMIN_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function isInAdminDateRange(value, range, now = new Date()) {
  if (range === 'all') return true;
  const dateKey = adminDateKey(value);
  const todayKey = adminDateKey(now);
  if (!dateKey || !todayKey) return false;
  if (range === 'today') return dateKey === todayKey;
  if (range !== '7' && range !== '30') return false;

  const start = new Date(`${todayKey}T00:00:00.000Z`);
  start.setUTCDate(start.getUTCDate() - (Number(range) - 1));
  return dateKey >= start.toISOString().slice(0, 10) && dateKey <= todayKey;
}

export function sortCustomersByJoinedDate(customers) {
  return [...customers].sort((a, b) => {
    const first = Date.parse(a.created_at || '');
    const second = Date.parse(b.created_at || '');
    const firstValid = Number.isFinite(first);
    const secondValid = Number.isFinite(second);
    if (firstValid !== secondValid) return firstValid ? -1 : 1;
    return firstValid ? second - first : 0;
  });
}

export function maskCustomerEmail(value) {
  const email = String(value || '').trim();
  if (!email || email === '—') return email || '—';
  const at = email.lastIndexOf('@');
  if (at <= 0 || at === email.length - 1) return '***';
  return `${email[0]}***@${email.slice(at + 1)}`;
}

export function maskCustomerPhone(value) {
  const phone = String(value || '').trim();
  if (!phone || phone === '—') return phone || '—';
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 4 ? `***-***-${digits.slice(-4)}` : '***';
}
