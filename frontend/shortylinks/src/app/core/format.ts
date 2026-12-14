/**
 * Date and text helpers. The API sends LocalDateTime strings with no timezone
 * (e.g. 2026-12-14T10:15:30.123456); they are read as local time.
 */

export function parseLocal(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  // JS only reliably parses up to 3 fractional digits.
  const trimmed = iso.replace(/(\.\d{3})\d+/, '$1');
  const d = new Date(trimmed);
  return isNaN(d.getTime()) ? null : d;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DDTHH:mm` for an <input type="datetime-local">. */
export function toInputValue(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** `YYYY-MM-DDTHH:mm:ss` local, as the API expects. */
export function toApiDateTime(d: Date): string {
  return `${toInputValue(d)}:00`;
}

/** `YYYY-MM-DD` local, the key format of `clicksByDay`. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const timeSecFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const shortDateFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const longDateFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function formatTime(d: Date): string {
  return timeFmt.format(d);
}

/** "Today, 10:15 AM" / "Dec 1, 10:15 AM" / "Dec 1, 2025, 10:15 AM". */
export function formatWhen(d: Date | null, now = new Date()): string {
  if (!d) return '—';
  if (isSameDay(d, now)) return `Today, ${formatTime(d)}`;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (isSameDay(d, y)) return `Yesterday, ${formatTime(d)}`;
  const date = d.getFullYear() === now.getFullYear() ? shortDateFmt.format(d) : longDateFmt.format(d);
  return `${date}, ${formatTime(d)}`;
}

/** "Dec 21, 2026, 10:15 AM". */
export function formatFull(d: Date | null): string {
  if (!d) return '—';
  return `${longDateFmt.format(d)}, ${formatTime(d)}`;
}

export function formatShortDate(d: Date, withYear = false): string {
  return (withYear ? longDateFmt : shortDateFmt).format(d);
}

/** "Dec 14, 10:58:41" for click tables. */
export function formatStamp(d: Date | null): string {
  if (!d) return '—';
  return `${shortDateFmt.format(d)}, ${timeSecFmt.format(d)}`;
}

function plural(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** Rough distance, e.g. "7 days", "1 hour", "12 min". */
export function distance(ms: number): string {
  const abs = Math.abs(ms);
  const min = Math.round(abs / 60000);
  if (min < 1) return 'less than a minute';
  if (min < 60) return `${min} min`;
  const hr = Math.round(abs / 3600000);
  if (hr < 24) return plural(hr, 'hour');
  const days = Math.round(abs / 86400000);
  if (days < 60) return plural(days, 'day');
  return plural(Math.round(days / 30), 'month');
}

/** "in 7 days" / "4 days ago" / "just now". */
export function relative(d: Date | null, now = new Date()): string {
  if (!d) return '';
  const ms = d.getTime() - now.getTime();
  if (Math.abs(ms) < 45000) return 'just now';
  return ms > 0 ? `in ${distance(ms)}` : `${distance(ms)} ago`;
}

export function mmss(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

export function stripScheme(url: string): string {
  return url.replace(/^https?:\/\//i, '');
}

export function hourLabel(h: number): string {
  const suffix = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${suffix}`;
}

export interface ParsedAgent {
  browser: string;
  os: string;
  mobile: boolean;
}

/** Small user-agent parser: enough for "Chrome 131 · Windows 11". */
export function parseUserAgent(ua: string | null | undefined): ParsedAgent {
  if (!ua) return { browser: 'Unknown browser', os: 'Unknown OS', mobile: false };
  const v = (re: RegExp) => ua.match(re)?.[1]?.split('.')[0];
  let browser = 'Unknown browser';
  if (/curl\//i.test(ua)) browser = `curl ${v(/curl\/([\d.]+)/i) ?? ''}`.trim();
  else if (/bot|crawl|spider|preview/i.test(ua)) browser = 'Bot';
  else if (/Edg(e|A|iOS)?\//.test(ua)) browser = `Edge ${v(/Edg(?:e|A|iOS)?\/([\d.]+)/) ?? ''}`.trim();
  else if (/OPR\//.test(ua)) browser = `Opera ${v(/OPR\/([\d.]+)/) ?? ''}`.trim();
  else if (/SamsungBrowser\//.test(ua)) browser = `Samsung Internet ${v(/SamsungBrowser\/([\d.]+)/) ?? ''}`.trim();
  else if (/Firefox\/|FxiOS\//.test(ua)) browser = `Firefox ${v(/(?:Firefox|FxiOS)\/([\d.]+)/) ?? ''}`.trim();
  else if (/Chrome\/|CriOS\//.test(ua)) browser = `Chrome ${v(/(?:Chrome|CriOS)\/([\d.]+)/) ?? ''}`.trim();
  else if (/Safari\//.test(ua)) browser = `Safari ${v(/Version\/([\d.]+)/) ?? ''}`.trim();
  else if (/PostmanRuntime/i.test(ua)) browser = 'Postman';

  let os = 'Unknown OS';
  if (/Windows NT 10/.test(ua)) os = 'Windows 10/11';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/iPhone|iPad|iPod/.test(ua)) os = `iOS ${v(/OS (\d+)[_\d]* like Mac/) ?? ''}`.trim();
  else if (/Android/.test(ua)) os = `Android ${v(/Android ([\d.]+)/) ?? ''}`.trim();
  else if (/Mac OS X/.test(ua)) os = 'macOS';
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Linux/.test(ua)) os = /Ubuntu/.test(ua) ? 'Ubuntu' : 'Linux';

  const mobile = /Mobi|Android|iPhone|iPad|iPod/.test(ua);
  return { browser, os, mobile };
}

/** Hostname of a referrer URL, or the raw value if it isn't one. */
export function referrerHost(ref: string): string {
  try {
    return new URL(ref).hostname.replace(/^www\./, '');
  } catch {
    return ref;
  }
}
