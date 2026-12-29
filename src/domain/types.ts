export const WORK_TYPES = [
  "Vihertyö / Kausihoito",
  "Nurmikonleikkuu",
  "Istutukset / kitkentä",
  "Pensasleikkaus",
  "Kuorikatteen levitys",
  "Konetyö",
] as const;

export type WorkType = (typeof WORK_TYPES)[number];

export const QUICK_HOURS = [1, 2, 3, 4, 6, 8] as const;

export const HOUR_STEP = 0.5;
export const HOUR_MIN = 0.5;
export const HOUR_MAX = 16;

export type Site = {
  id: string;
  name: string;
  address: string;
  district: string;
  latitude: number;
  longitude: number;
  /** Seasonal contract hours. Remaining = contractHours − sum of entries. */
  contractHours: number;
  /**
   * Manual circle color on the red → green spectrum.
   * 0 = red (needs a visit), 1 = green. null = automatic from the last entry.
   */
  manualColor: number | null;
  mulchBags: number;
  /** YYYY-MM-DD, or empty when Easoft has no due date. */
  mulchDueDate: string;
  mulchDelivered: boolean;
  mulchNotes: string;
  /** Easoft order number, empty for a site added in the app. */
  orderNumber: string;
  billedHours2026: number | null;
  loggedHours2026: number | null;
  billedOctDecAlv0: number | null;
  billed2026TotalAlv0: number | null;
  /** YYYY-MM-DD of the latest Easoft time entry. */
  lastLoggedDate: string;
  geocodeNote: string;
};

export type TimeEntry = {
  id: string;
  siteId: string;
  workerId: string;
  workerName: string;
  /** Work day, YYYY-MM-DD */
  date: string;
  workType: string;
  hours: number;
  lunch: boolean;
  description: string;
  /** When the entry was logged. Drives the circle color. */
  createdAt: string;
};

/** Document stored locally today and shaped so a future API can store the same JSON. */
export type AppState = {
  version: 4;
  sites: Site[];
  entries: TimeEntry[];
  preferredWorkerId: string | null;
};
