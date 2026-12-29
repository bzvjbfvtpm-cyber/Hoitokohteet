export type TimeEntryInput = {
  workerId: string | null;
  workType: string;
  date: string;
  hours: number;
  description: string;
};

/** Returns a Finnish error, or null when the entry can be saved. */
export function validateTimeEntry(input: TimeEntryInput): string | null {
  if (!input.workerId) return "Valitse tekijä.";
  if (!input.workType) return "Valitse työlaji.";
  if (!input.date || !(input.hours > 0)) return "Tarkista päivä ja tunnit.";
  if (!input.description.trim()) return "Kirjoita kuvaus (mitä tehtiin) ennen tallennusta.";
  return null;
}

export type SiteDraftInput = {
  name: string;
  address: string;
  contractHours: number;
  latitude: number;
  longitude: number;
};

export function validateSiteDraft(input: SiteDraftInput): string | null {
  if (!input.name.trim()) return "Kirjoita kohteen nimi.";
  if (!input.address.trim()) return "Kirjoita osoite.";
  if (!(input.contractHours > 0)) return "Sopimustuntien pitää olla suurempi kuin 0.";
  if (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) {
    return "Valitse sijainti kartalta.";
  }
  return null;
}
