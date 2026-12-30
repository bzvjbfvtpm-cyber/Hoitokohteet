import { createSeasonState } from "../domain/seed";
import type { AppState, Site, TimeEntry } from "../domain/types";
import { workerById } from "../domain/workers";

export const STORAGE_KEY = "tvr-hoitokohteet-v4";

/**
 * Persistence seam. The UI only talks to this interface.
 * Swap `createLocalStorageRepository` for an HTTP implementation when a backend exists:
 *
 *   async load() {
 *     const response = await fetch("/api/hoitokohteet");
 *     return sanitizeState(await response.json());
 *   }
 *   async save(state) {
 *     await fetch("/api/hoitokohteet", {
 *       method: "PUT",
 *       headers: { "content-type": "application/json" },
 *       body: JSON.stringify(state),
 *     });
 *   }
 */
export interface HoitokohdeRepository {
  load(): Promise<AppState>;
  save(state: AppState): Promise<void>;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeCircle(value: unknown): { x: number; y: number; r: number } | null {
  if (!isRecord(value)) return null;
  const x = value.x;
  const y = value.y;
  const r = value.r;
  if (typeof x !== "number" || typeof y !== "number" || typeof r !== "number") return null;
  if (![x, y, r].every((item) => Number.isFinite(item))) return null;
  return {
    x: Math.min(1, Math.max(0, x)),
    y: Math.min(1, Math.max(0, y)),
    r: Math.min(1, Math.max(0.02, r)),
  };
}

function normalizeSite(value: unknown): Site | null {
  if (!isRecord(value)) return null;
  const id = value.id;
  const name = value.name;
  const address = value.address;
  const district = value.district;
  const latitude = value.latitude;
  const longitude = value.longitude;
  const contractHours = value.contractHours;
  const mulchDueDate = value.mulchDueDate;
  if (typeof id !== "string" || !id) return null;
  if (typeof name !== "string" || typeof address !== "string" || typeof district !== "string") return null;
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (typeof contractHours !== "number" || !Number.isFinite(contractHours)) return null;
  if (typeof mulchDueDate !== "string") return null;
  if (mulchDueDate !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(mulchDueDate)) return null;
  const manual = value.manualColor;
  const manualColor =
    manual === null || manual === undefined
      ? null
      : typeof manual === "number" && manual >= 0 && manual <= 1
        ? manual
        : null;
  const bags = value.mulchBags;
  const optionalNumber = (field: unknown): number | null =>
    typeof field === "number" && Number.isFinite(field) ? field : null;
  const lastLoggedDate = typeof value.lastLoggedDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.lastLoggedDate)
    ? value.lastLoggedDate
    : "";
  return {
    id,
    name,
    address,
    district,
    latitude,
    longitude,
    contractHours,
    manualColor,
    mulchBags: typeof bags === "number" && Number.isFinite(bags) ? Math.max(0, Math.round(bags)) : 0,
    mulchDueDate,
    mulchDelivered: value.mulchDelivered === true,
    mulchDeliveredBags:
      typeof value.mulchDeliveredBags === "number" && Number.isFinite(value.mulchDeliveredBags)
        ? Math.max(0, Math.round(value.mulchDeliveredBags))
        : null,
    mulchDeliveredDate:
      typeof value.mulchDeliveredDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.mulchDeliveredDate)
        ? value.mulchDeliveredDate
        : "",
    mulchNotes: typeof value.mulchNotes === "string" ? value.mulchNotes : "",
    unloadPhoto: value.unloadPhoto === true,
    unloadCircle: normalizeCircle(value.unloadCircle),
    orderNumber: typeof value.orderNumber === "string" ? value.orderNumber : "",
    billedHours2026: optionalNumber(value.billedHours2026),
    loggedHours2026: optionalNumber(value.loggedHours2026),
    billedOctDecAlv0: optionalNumber(value.billedOctDecAlv0),
    billed2026TotalAlv0: optionalNumber(value.billed2026TotalAlv0),
    lastLoggedDate,
    geocodeNote: typeof value.geocodeNote === "string" ? value.geocodeNote : "",
  };
}

function normalizeEntry(value: unknown): TimeEntry | null {
  if (!isRecord(value)) return null;
  const id = value.id;
  const siteId = value.siteId;
  const workerId = value.workerId;
  const date = value.date;
  const workType = value.workType;
  const hours = value.hours;
  const description = value.description;
  const createdAt = value.createdAt;
  if (typeof id !== "string" || typeof siteId !== "string") return null;
  if (typeof workerId !== "string" || typeof value.workerName !== "string") return null;
  const worker = workerById(workerId);
  const workerName = worker?.name ?? (typeof value.workerName === "string" ? value.workerName : "");
  if (!workerName) return null;
  if (typeof date !== "string" || typeof workType !== "string") return null;
  if (typeof hours !== "number" || !Number.isFinite(hours) || hours <= 0) return null;
  if (typeof description !== "string" || typeof createdAt !== "string") return null;
  const arrivalTime = typeof value.arrivalTime === "string" && /^\d{2}:\d{2}$/.test(value.arrivalTime) ? value.arrivalTime : undefined;
  const departureTime =
    typeof value.departureTime === "string" && /^\d{2}:\d{2}$/.test(value.departureTime) ? value.departureTime : undefined;
  return {
    id,
    siteId,
    workerId: worker?.id ?? workerId,
    workerName,
    date,
    workType,
    hours,
    lunch: value.lunch === true,
    description,
    createdAt,
    arrivalTime,
    departureTime,
  };
}

export function sanitizeState(input: unknown, now = new Date()): AppState {
  if (!isRecord(input) || input.version !== 4) return createSeasonState(now);
  if (!Array.isArray(input.sites) || !Array.isArray(input.entries)) return createSeasonState(now);
  const sites = input.sites.map(normalizeSite).filter((site): site is Site => site !== null);
  const siteIds = new Set(sites.map((site) => site.id));
  const entries = input.entries
    .map(normalizeEntry)
    .filter((entry): entry is TimeEntry => entry !== null && siteIds.has(entry.siteId));
  const preferred = input.preferredWorkerId;
  return {
    version: 4,
    sites,
    entries,
    preferredWorkerId: typeof preferred === "string" && preferred ? preferred : null,
  };
}

export function createLocalStorageRepository(
  storage: KeyValueStorage = localStorage,
  now: () => Date = () => new Date(),
): HoitokohdeRepository {
  return {
    async load() {
      try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return createSeasonState(now());
        return sanitizeState(JSON.parse(raw) as unknown, now());
      } catch {
        return createSeasonState(now());
      }
    },
    async save(state) {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
    },
  };
}
