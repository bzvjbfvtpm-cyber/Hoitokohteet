import { currentWorkerToken } from "../domain/routing";
import type { AppState, DeliveryStop, Site, TimeEntry } from "../domain/types";

const STORAGE_KEY = "tvr-hoitokohteet-v4";

export type SessionWorker = {
  id: string;
  name: string;
  firstName: string;
};

export type AdminEmployee = SessionWorker & {
  access: boolean;
};

export type Session =
  | {
      role: "admin";
      employees: AdminEmployee[];
      adminLinkReady: boolean;
      issuedAdminToken: string | null;
      driverLinkReady: boolean;
    }
  | { role: "employee"; worker: SessionWorker }
  | { role: "driver"; label: string };

function linkHeaders(): HeadersInit {
  const token = currentWorkerToken();
  return token ? { "x-hoito-link": token } : {};
}

function withLinkToken(path: string): string {
  const token = currentWorkerToken();
  if (!token) return path;
  const url = new URL(path, "http://hoito.local");
  url.searchParams.set("k", token);
  return `${url.pathname}${url.search}`;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(withLinkToken(path), {
    ...init,
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...linkHeaders(),
      ...init.headers,
    },
  });
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error || "Pyyntö epäonnistui.");
  }
  return body;
}

export async function loadSession(): Promise<Session> {
  return request<Session>("/api/session");
}

export async function loadState(): Promise<AppState> {
  return request<AppState>("/api/state");
}

export async function saveEntry(input: {
  siteId: string;
  workerId?: string;
  date: string;
  workType: string;
  hours: number;
  lunch: boolean;
  description: string;
  arrivalTime?: string;
  departureTime?: string;
}): Promise<AppState> {
  return request<AppState>("/api/entries", { method: "POST", body: JSON.stringify(input) });
}

export async function patchEntry(
  entry: Pick<TimeEntry, "id" | "date" | "workType" | "hours" | "lunch" | "description"> & {
    arrivalTime?: string;
    departureTime?: string;
  },
): Promise<AppState> {
  return request<AppState>("/api/entries", { method: "PATCH", body: JSON.stringify(entry) });
}

export async function removeEntry(entryId: string): Promise<AppState> {
  return request<AppState>(`/api/entries?id=${encodeURIComponent(entryId)}`, { method: "DELETE" });
}

export async function patchSite(site: Partial<Site> & { id: string }): Promise<AppState> {
  return request<AppState>("/api/sites", { method: "PATCH", body: JSON.stringify(site) });
}

export async function saveUnloadPhoto(
  siteId: string,
  imageBase64: string,
  circle: { x: number; y: number; r: number } | null,
): Promise<AppState> {
  return request<AppState>("/api/photo", {
    method: "PUT",
    body: JSON.stringify({ siteId, imageBase64, circle }),
  });
}

export async function removeUnloadPhoto(siteId: string): Promise<AppState> {
  return request<AppState>(`/api/photo?siteId=${encodeURIComponent(siteId)}`, { method: "DELETE" });
}

export async function createSite(site: Site): Promise<AppState> {
  return request<AppState>("/api/sites", { method: "POST", body: JSON.stringify(site) });
}

export async function removeSite(siteId: string): Promise<AppState> {
  return request<AppState>(`/api/sites?id=${encodeURIComponent(siteId)}`, { method: "DELETE" });
}

export async function resetSites(): Promise<AppState> {
  return request<AppState>("/api/reset", { method: "POST" });
}

export async function importLocalHistory(): Promise<AppState | null> {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const local = JSON.parse(raw) as { entries?: unknown };
    if (!Array.isArray(local.entries) || local.entries.length === 0) return null;
    const result = await request<{ imported: boolean; state: AppState }>("/api/import", {
      method: "POST",
      body: raw,
    });
    return result.imported ? result.state : null;
  } catch {
    return null;
  }
}

export async function addEmployee(name: string): Promise<AdminEmployee[]> {
  const result = await request<{ employees: AdminEmployee[] }>("/api/admin/employees", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
  return result.employees;
}

export async function changeAccess(
  employeeId: string,
  action: "grant" | "renew" | "revoke",
): Promise<{ employees: AdminEmployee[]; issuedToken: string | null }> {
  const result = await request<{ employees: AdminEmployee[]; issuedToken?: string }>("/api/admin/access", {
    method: "POST",
    body: JSON.stringify({ employeeId, action }),
  });
  return { employees: result.employees, issuedToken: result.issuedToken ?? null };
}

export async function renewAdminLink(): Promise<string> {
  const result = await request<{ issuedAdminToken: string }>("/api/admin/owner-link", { method: "POST" });
  return result.issuedAdminToken;
}

export async function renewDriverLink(): Promise<string> {
  const result = await request<{ issuedDriverToken: string }>("/api/admin/driver-link", { method: "POST" });
  return result.issuedDriverToken;
}

export async function loadDriverStops(): Promise<DeliveryStop[]> {
  const result = await request<{ stops: DeliveryStop[] }>("/api/driver/stops");
  return result.stops;
}

export async function setDriverStopDelivered(
  stopId: string,
  delivered: boolean,
  deliveredBags?: number,
): Promise<DeliveryStop[]> {
  const result = await request<{ stops: DeliveryStop[] }>("/api/driver/stops", {
    method: "PATCH",
    body: JSON.stringify({ id: stopId, delivered, deliveredBags }),
  });
  return result.stops;
}

export function personalLink(token: string): string {
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("k", token);
  return url.toString();
}
