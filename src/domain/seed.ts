import type { AppState } from "./types";

/** Public copy starts empty. Sites are loaded into the database at runtime. */
export function createSeasonState(_now = new Date()): AppState {
  return {
    version: 4,
    sites: [],
    entries: [],
    preferredWorkerId: null,
  };
}

export const SEASON_DISTRICTS: string[] = [];
