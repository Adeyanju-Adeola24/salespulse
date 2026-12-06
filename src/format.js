/**
 * SalesPulse - money and date helpers.
 *
 * Money is always integer kobo (1 naira = 100 kobo) so totals never drift.
 * Dates are always ISO 'YYYY-MM-DD' strings.
 */

export const NAIRA = '₦';

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Parse a money string into integer kobo.
 * Accepts '12,500', '₦12,500.00', ' 12500 ', '(1,200)' for negative.
 * Returns null when there is no usable number.
 */
export function parseMoney(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return Math.round(value * 100);
  }
  if (value === null || value === undefined) return null;

  let text = String(value).trim();
  if (!text) return null;

  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }

  text = text.replace(/[^\d.,-]/g, '');
  if (!text || !/\d/.test(text)) return null;

  if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1);
  }

  // keep only the first dot as the decimal separator
  const firstDot = text.indexOf('.');
  if (firstDot !== -1) {
    text = text.slice(0, firstDot + 1) + text.slice(firstDot + 1).replace(/\./g, '');
  }
  text = text.replace(/,/g, '');

  const parts = text.split('.');
  const whole = parts[0] === '' ? '0' : parts[0];
  let frac = parts[1] || '';
  if (frac.length > 2) frac = frac.slice(0, 2);
  frac = frac.padEnd(2, '0');

  const kobo = Number(whole) * 100 + Number(frac);
  if (!Number.isFinite(kobo)) return null;
  return negative ? -kobo : kobo;
}

/** Format integer kobo as '₦12,500.00'. */
export function formatMoney(kobo, { symbol = NAIRA, decimals = 2 } = {}) {
  const value = Number(kobo || 0);
  const negative = value < 0;
  const abs = Math.abs(value);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const body = decimals ? grouped + '.' + frac : grouped;
  return (negative ? '-' : '') + symbol + body;
}

/** Format integer kobo without decimals, for headline figures. */
export function formatMoneyShort(kobo) {
  return formatMoney(kobo, { decimals: 0 });
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function isRealDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

/**
 * Parse a date into 'YYYY-MM-DD'.
 * Accepts YYYY-MM-DD, YYYY/MM/DD, DD/MM/YYYY and DD-MM-YYYY.
 * Returns null for anything it cannot trust.
 */
export function parseDate(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;

  // an ISO timestamp: use the date part only
  const isoLike = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoLike) {
    const [, y, m, d] = isoLike;
    if (!isRealDate(Number(y), Number(m), Number(d))) return null;
    return `${y}-${m}-${d}`;
  }

  let m = text.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/);
  if (m) {
    const [, y, mo, d] = m;
    if (!isRealDate(Number(y), Number(mo), Number(d))) return null;
    return `${y}-${pad(mo)}-${pad(d)}`;
  }

  m = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) {
    const [, d, mo, y] = m;
    if (!isRealDate(Number(y), Number(mo), Number(d))) return null;
    return `${y}-${pad(mo)}-${pad(d)}`;
  }

  return null;
}

/** '2026-12-06' -> 'Sun 06 Dec 2026'. */
export function formatDateLabel(iso) {
  if (!iso) return 'unknown';
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return `${WEEKDAYS_SHORT[date.getUTCDay()]} ${pad(d)} ${MONTHS_SHORT[m - 1]} ${y}`;
}

/** '2026-12-06' -> 'Sunday'. */
export function weekdayOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** Human friendly number: 12500 -> '12.5k'. */
export function formatCount(n) {
  const value = Number(n || 0);
  if (value >= 1_000_000) return (value / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'm';
  if (value >= 1000) return (value / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(value);
}

/** Percentage with no decimals, guarding against division by zero. */
export function percent(part, whole) {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}
