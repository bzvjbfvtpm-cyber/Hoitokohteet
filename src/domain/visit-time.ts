export const TIME_STEP_MINUTES = 15;

export function parseClock(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatClock(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 45, totalMinutes));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function roundMinutesToStep(totalMinutes: number, step = TIME_STEP_MINUTES): number {
  return Math.round(totalMinutes / step) * step;
}

export function roundClock(value: string, step = TIME_STEP_MINUTES): string | null {
  const minutes = parseClock(value);
  if (minutes === null) return null;
  return formatClock(roundMinutesToStep(minutes, step));
}

export function hoursBetween(arrival: string, departure: string): number | null {
  const start = parseClock(arrival);
  const end = parseClock(departure);
  if (start === null || end === null || end < start) return null;
  return Math.round(((end - start) / 60) * 100) / 100;
}

export function defaultVisitTimes(now = new Date(), visitHours = 2): { arrival: string; departure: string } {
  const current = now.getHours() * 60 + now.getMinutes();
  let departure = roundMinutesToStep(current);
  if (departure > 23 * 60 + 45) departure = 23 * 60 + 45;
  if (departure < TIME_STEP_MINUTES) departure = TIME_STEP_MINUTES;
  let arrival = departure - Math.round(visitHours * 60);
  if (arrival < 0) {
    arrival = 0;
    if (departure <= arrival) departure = TIME_STEP_MINUTES;
  }
  return { arrival: formatClock(arrival), departure: formatClock(departure) };
}

export function timesFromHours(hours: number, departure = "16:00"): { arrival: string; departure: string } {
  const end = parseClock(departure) ?? 16 * 60;
  const start = Math.max(0, end - Math.round(hours * 60));
  return { arrival: formatClock(start), departure: formatClock(end) };
}
