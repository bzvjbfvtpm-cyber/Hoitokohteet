import { clampColor } from "./color";
import { round1 } from "./format";
import { createSeasonState } from "./seed";
import type { AppState, Site, TimeEntry } from "./types";

export type Action =
  | { type: "hydrate"; state: AppState }
  | { type: "setPreferredWorker"; workerId: string | null }
  | { type: "addEntry"; entry: TimeEntry }
  | { type: "deleteEntry"; entryId: string }
  | { type: "setManualColor"; siteId: string; value: number }
  | { type: "clearManualColor"; siteId: string }
  | { type: "setMulchDelivered"; siteId: string; delivered: boolean }
  | {
      type: "updateMulch";
      siteId: string;
      mulchBags: number;
      mulchDueDate: string;
      mulchNotes: string;
    }
  | { type: "upsertSite"; site: Site }
  | { type: "deleteSite"; siteId: string }
  | { type: "resetDemo"; now?: Date };

function mapSite(state: AppState, siteId: string, update: (site: Site) => Site): AppState {
  return {
    ...state,
    sites: state.sites.map((site) => (site.id === siteId ? update(site) : site)),
  };
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "hydrate":
      return action.state;
    case "setPreferredWorker":
      return { ...state, preferredWorkerId: action.workerId };
    case "addEntry":
      return {
        ...state,
        entries: [...state.entries, action.entry],
        preferredWorkerId: action.entry.workerId,
        sites: state.sites.map((site) =>
          site.id === action.entry.siteId ? { ...site, manualColor: null } : site,
        ),
      };
    case "deleteEntry":
      return { ...state, entries: state.entries.filter((entry) => entry.id !== action.entryId) };
    case "setManualColor":
      return mapSite(state, action.siteId, (site) => ({ ...site, manualColor: clampColor(action.value) }));
    case "clearManualColor":
      return mapSite(state, action.siteId, (site) => ({ ...site, manualColor: null }));
    case "setMulchDelivered":
      return mapSite(state, action.siteId, (site) => ({ ...site, mulchDelivered: action.delivered }));
    case "updateMulch":
      return mapSite(state, action.siteId, (site) => ({
        ...site,
        mulchBags: Math.max(0, Math.round(action.mulchBags)),
        mulchDueDate: action.mulchDueDate,
        mulchNotes: action.mulchNotes,
      }));
    case "upsertSite": {
      const site = { ...action.site, contractHours: round1(action.site.contractHours) };
      const exists = state.sites.some((item) => item.id === site.id);
      return {
        ...state,
        sites: exists ? state.sites.map((item) => (item.id === site.id ? site : item)) : [...state.sites, site],
      };
    }
    case "deleteSite":
      return {
        ...state,
        sites: state.sites.filter((site) => site.id !== action.siteId),
        entries: state.entries.filter((entry) => entry.siteId !== action.siteId),
      };
    case "resetDemo":
      return createSeasonState(action.now ?? new Date());
    default:
      return state;
  }
}
