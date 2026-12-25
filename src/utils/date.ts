import type { DateFormatOption } from '../types/studyflow';

export const DEFAULT_TIMEZONE = 'Asia/Taipei';

/** Returns today's date as YYYY-MM-DD in Asia/Taipei (or provided timezone). */
export function getTodayISO(timezone = DEFAULT_TIMEZONE): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
}

/** Formats YYYY-MM-DD to YYYY/MM/DD (or selected format). */
export function formatDate(iso?: string | null, format: DateFormatOption = 'YYYY/MM/DD'): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const [y, m, d] = iso.split('-');
  if (format === 'YYYY-MM-DD') return `${y}-${m}-${d}`;
  if (format === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
  return `${y}/${m}/${d}`;
}

/** Formats YYYY-MM-DD as MM/DD short label for compact cards. */
export function formatShortDate(iso?: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [, m, d] = iso.split('-');
  return `${m}/${d}`;
}

/** Returns YYYY-MM-DD plus N days (pure UTC date arithmetic). */
export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/** Returns Monday of the week containing the given YYYY-MM-DD date. */
export function getWeekStartISO(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun .. 6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/** Returns weekday label in Traditional Chinese for YYYY-MM-DD. */
export function getWeekdayZh(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return ['週日', '週一', '週二', '週三', '週四', '週五', '週六'][dt.getUTCDay()];
}

/** Generates a 42-day grid for calendar month view starting on Monday. */
export function getMonthGridDays(year: number, monthIndex: number): { iso: string; day: number; inMonth: boolean }[] {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const startDay = first.getUTCDay();
  const offset = startDay === 0 ? -6 : 1 - startDay;
  const cells: { iso: string; day: number; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(Date.UTC(year, monthIndex, 1 + offset + i));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth();
    const d = dt.getUTCDate();
    cells.push({
      iso: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      day: d,
      inMonth: m === monthIndex,
    });
  }
  return cells;
}

/** Format total minutes into e.g. 2h 30m or 45m. */
export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m} 分鐘`;
  if (m === 0) return `${h} 小時`;
  return `${h} 小時 ${m} 分`;
}

/** Generate Firestore-safe unique ID matching ^[a-zA-Z0-9_-]+$. */
export function generateId(prefix = 'id'): string {
  let rand = '';
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(8);
    globalThis.crypto.getRandomValues(bytes);
    rand = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
  } else {
    rand = Math.random().toString(36).slice(2, 12);
  }
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/** Validates current date is valid YYYY-MM-DD. */
export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Returns Taiwan display date header e.g. 2026/12/20 週日 */
export function getTodayDisplay(timezone = DEFAULT_TIMEZONE, format: DateFormatOption = 'YYYY/MM/DD'): string {
  const iso = getTodayISO(timezone);
  return `${formatDate(iso, format)} ${getWeekdayZh(iso)}`;
}
