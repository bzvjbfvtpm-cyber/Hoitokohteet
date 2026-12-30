export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function clampHours(value: number): number {
  const stepped = Math.round(value * 4) / 4;
  return Math.min(16, Math.max(0.25, stepped));
}

export function isoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, (month ?? 1) - 1, (day ?? 1) + days, 12, 0, 0, 0);
  return isoDate(date);
}

/** Next occurrence of a calendar day, including today. */
export function nextAnnual(now: Date, month: number, day: number): string {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let date = new Date(now.getFullYear(), month - 1, day, 12, 0, 0, 0);
  if (date < today) date = new Date(now.getFullYear() + 1, month - 1, day, 12, 0, 0, 0);
  return isoDate(date);
}

/** Calendar days from the earlier ISO date to `later`. Positive when `later` is after the date. */
export function daysBetween(earlierIso: string, later: Date): number {
  const [year, month, day] = earlierIso.split("-").map(Number);
  const start = new Date(year, (month ?? 1) - 1, day ?? 1);
  const end = new Date(later.getFullYear(), later.getMonth(), later.getDate());
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

export function daysSinceTimestamp(isoTimestamp: string, now = new Date()): number {
  return daysBetween(isoDate(new Date(isoTimestamp)), now);
}

export function daysUntil(iso: string, now = new Date()): number {
  return -daysBetween(iso, now);
}

export function formatFullDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  if (!year || !month || !day) return iso;
  return `${Number(day)}.${Number(month)}.${year}`;
}

/** Marker due date, e.g. 15.5. */
export function formatShortDate(iso: string): string {
  const [, month, day] = iso.split("-");
  if (!month || !day) return iso;
  return `${Number(day)}.${Number(month)}.`;
}

/**
 * Circle label: keep hours that already sit on a half-hour, otherwise round to a whole hour.
 * 49.25 → 49, 17.5 → 17.5, 29.75 → 30.
 */
export function circleHours(hours: number): number {
  const doubled = hours * 2;
  if (Math.abs(doubled - Math.round(doubled)) < 1e-6) return Math.round(doubled) / 2;
  return Math.round(hours);
}

export function formatEasoftHours(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  const text = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0$/, "").replace(".", ",");
  return `${text} h`;
}

export function formatEuro(value: number): string {
  return `${value.toLocaleString("fi-FI", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function formatHoursNumber(hours: number): string {
  const negative = hours < 0;
  const abs = Math.abs(Math.round(hours * 100) / 100);
  const text = Number.isInteger(abs)
    ? String(abs)
    : abs.toFixed(2).replace(/0$/, "").replace(".", ",");
  return negative ? `−${text}` : text;
}

export function formatHoursShort(hours: number): string {
  return `${formatHoursNumber(hours)} h`;
}

export function formatHoursWords(hours: number): string {
  const negative = hours < 0;
  const totalMin = Math.round(Math.abs(hours) * 60);
  const whole = Math.floor(totalMin / 60);
  const minutes = totalMin % 60;
  const sign = negative ? "−" : "";
  if (minutes === 0) return `${sign}${whole} h`;
  if (whole === 0) return `${sign}${minutes} min`;
  return `${sign}${whole} h ${minutes} min`;
}

export function formatHoursDecimal(hours: number): string {
  const negative = hours < 0;
  const abs = Math.abs(Math.round(hours * 100) / 100);
  return `${negative ? "−" : ""}${abs.toFixed(2).replace(".", ",")} h`;
}

export function formatDaysAgo(days: number | null): string {
  if (days === null) return "Ei käyntejä";
  if (days <= 0) return "Tänään";
  if (days === 1) return "Eilen";
  return `${days} pv sitten`;
}

export function formatDuePhrase(iso: string, now = new Date()): string {
  const until = daysUntil(iso, now);
  const full = formatFullDate(iso);
  if (until < 0) return `Myöhässä · piti olla ${full}`;
  if (until === 0) return `Mihin mennessä tänään (${formatShortDate(iso)})`;
  if (until === 1) return `Mihin mennessä huomenna (${full})`;
  return `Mihin mennessä ${full}`;
}

export function directionsUrl(latitude: number, longitude: number): string {
  const destination = `${latitude.toFixed(6)},${longitude.toFixed(6)}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=driving`;
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
