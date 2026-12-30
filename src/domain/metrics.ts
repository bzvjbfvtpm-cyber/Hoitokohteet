import {
  BAGS_DELIVERED_FILL,
  BAGS_OPEN_FILL,
  DELIVERED_RING,
  UNDELIVERED_RING,
  markerTextColor,
  spectrumColor,
  spectrumPosition,
  visitBand,
  type VisitBand,
} from "./color";
import { daysSinceTimestamp } from "./format";
import type { Site, TimeEntry } from "./types";

export type Appearance = {
  days: number | null;
  band: VisitBand;
  manual: boolean;
  /** 0 red → 1 green */
  position: number;
  fill: string;
  ink: string;
  ring: string;
};

export function entriesForSite(entries: TimeEntry[], siteId: string): TimeEntry[] {
  return entries
    .filter((entry) => entry.siteId === siteId)
    .slice()
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
}

export function usedHours(entries: TimeEntry[], siteId: string): number {
  const total = entries.reduce((sum, entry) => (entry.siteId === siteId ? sum + entry.hours : sum), 0);
  return Math.round(total * 100) / 100;
}

export function remainingHours(site: Site, entries: TimeEntry[]): number {
  return Math.round((site.contractHours - usedHours(entries, site.id)) * 100) / 100;
}

export function lastVisitDate(site: Site, entries: TimeEntry[]): string {
  const latest = lastEntry(entries, site.id);
  if (latest?.date) return latest.date;
  return site.lastLoggedDate;
}

export function lastEntry(entries: TimeEntry[], siteId: string): TimeEntry | null {
  return entriesForSite(entries, siteId)[0] ?? null;
}

export function daysSinceLastVisit(site: Site, entries: TimeEntry[], now = new Date()): number | null {
  const latest = lastEntry(entries, site.id);
  const fromEntry = latest ? daysSinceTimestamp(latest.createdAt, now) : null;
  const fromEasoft = site.lastLoggedDate ? daysSinceTimestamp(`${site.lastLoggedDate}T12:00:00`, now) : null;
  if (fromEntry === null) return fromEasoft;
  if (fromEasoft === null) return fromEntry;
  return Math.min(fromEntry, fromEasoft);
}

export function siteAppearance(site: Site, entries: TimeEntry[], now = new Date()): Appearance {
  const days = daysSinceLastVisit(site, entries, now);
  const manual = site.manualColor !== null;
  const position = site.manualColor ?? spectrumPosition(days);
  const fill = spectrumColor(position);
  return {
    days,
    band: visitBand(days),
    manual,
    position,
    fill,
    ink: markerTextColor(fill),
    ring: site.mulchDelivered ? DELIVERED_RING : UNDELIVERED_RING,
  };
}

export function bagsAppearance(site: Site): { fill: string; ink: string; ring: string } {
  const fill = site.mulchDelivered ? BAGS_DELIVERED_FILL : BAGS_OPEN_FILL;
  return {
    fill,
    ink: markerTextColor(fill),
    ring: site.mulchDelivered ? DELIVERED_RING : UNDELIVERED_RING,
  };
}

export function compareByUrgency(a: Site, b: Site, entries: TimeEntry[], now: Date): number {
  const daysA = daysSinceLastVisit(a, entries, now);
  const daysB = daysSinceLastVisit(b, entries, now);
  const scoreA = daysA === null ? 9999 : daysA;
  const scoreB = daysB === null ? 9999 : daysB;
  if (scoreA !== scoreB) return scoreB - scoreA;
  return a.name.localeCompare(b.name, "fi");
}

export function compareByDue(a: Site, b: Site): number {
  if (a.mulchDelivered !== b.mulchDelivered) return a.mulchDelivered ? 1 : -1;
  if (a.mulchDueDate !== b.mulchDueDate) return a.mulchDueDate < b.mulchDueDate ? -1 : 1;
  return a.name.localeCompare(b.name, "fi");
}
