import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createSeasonState } from "../src/domain/seed";
import type { AppState, DeliveryStop, Site, TimeEntry, UnloadCircle } from "../src/domain/types";
import { sql } from "./db";
import { currentScope, table } from "./scope";

export type EmployeeRecord = {
  id: string;
  name: string;
  firstName: string;
  access: boolean;
};

export type BootstrapSiteInput = Partial<Site> & {
  name?: unknown;
  address?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  contractHours?: unknown;
};

export type BootstrapEmployeeInput = {
  slug?: unknown;
  name?: unknown;
};

export type BootstrapResult = {
  adminLink: string;
  employees: { slug: string; name: string; link: string }[];
};

type LinkRow = {
  employee_id: string;
  active: boolean;
};

type EmployeeRow = {
  id: string;
  name: string;
  first_name: string;
};

const ready = globalThis as unknown as { hoitoReady?: Partial<Record<string, Promise<void>>> };

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newToken(): string {
  return randomBytes(18).toString("base64url");
}

export function secretsMatch(provided: string, expected: string): boolean {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function ensureStore(): Promise<void> {
  const scope = currentScope();
  ready.hoitoReady ??= {};
  ready.hoitoReady[scope] ??= seedStore().catch((error: unknown) => {
    if (ready.hoitoReady) ready.hoitoReady[scope] = undefined;
    throw error;
  });
  await ready.hoitoReady[scope];
}

async function seedStore(): Promise<void> {
  await sql("select 1");
  const seeded = await sql<{ value: string }>(`select value from ${table("app_meta")} where key = $1`, ["seeded"]);
  if (seeded[0]?.value === "1") return;

  await sql(
    `insert into ${table("app_meta")} (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value`,
    ["seeded", "1"],
  );
}

const LINK_FAILURE_LIMIT = 8;
const LINK_FAILURE_WINDOW_MS = 15 * 60 * 1000;

export async function adminFromLink(token: string): Promise<boolean> {
  const rows = await sql<{ token_hash: string }>(`select token_hash from ${table("admin_link")} where id = 1 and token_hash = $1`, [
    hashToken(token),
  ]);
  return rows.length > 0;
}

export async function adminLinkReady(): Promise<boolean> {
  const rows = await sql<{ id: number }>(`select id from ${table("admin_link")} where id = 1`);
  return rows.length > 0;
}

/** Creates the owner link only when none exists. Returns the plaintext once. */
export async function ensureAdminLink(): Promise<string | null> {
  if (await adminLinkReady()) return null;
  const token = newToken();
  await sql(
    `insert into ${table("admin_link")} (id, token_hash, updated_at) values (1, $1, now()) on conflict (id) do nothing`,
    [hashToken(token)],
  );
  return (await adminFromLink(token)) ? token : null;
}

export async function renewAdminLink(): Promise<string> {
  const token = newToken();
  await sql(
    `insert into ${table("admin_link")} (id, token_hash, updated_at) values (1, $1, now())
     on conflict (id) do update set token_hash = excluded.token_hash, updated_at = now()`,
    [hashToken(token)],
  );
  return token;
}

export async function driverFromLink(token: string): Promise<boolean> {
  const rows = await sql<{ token_hash: string }>(`select token_hash from ${table("driver_link")} where id = 1 and token_hash = $1`, [
    hashToken(token),
  ]);
  return rows.length > 0;
}

export async function driverLinkReady(): Promise<boolean> {
  const rows = await sql<{ id: number }>(`select id from ${table("driver_link")} where id = 1`);
  return rows.length > 0;
}

export async function renewDriverLink(): Promise<string> {
  const token = newToken();
  await sql(
    `insert into ${table("driver_link")} (id, token_hash, updated_at) values (1, $1, now())
     on conflict (id) do update set token_hash = excluded.token_hash, updated_at = now()`,
    [hashToken(token)],
  );
  return token;
}

export async function listDriverStops(): Promise<DeliveryStop[]> {
  const state = await loadState();
  return state.sites
    .filter((site) => site.mulchBags > 0)
    .map((site) => ({
      id: site.id,
      name: site.name,
      address: site.address,
      bags: site.mulchBags,
      wishDate: site.mulchDueDate,
      latitude: site.latitude,
      longitude: site.longitude,
      delivered: site.mulchDelivered,
      deliveredBags: site.mulchDeliveredBags,
      deliveredDate: site.mulchDeliveredDate,
      notes: site.mulchNotes,
      unloadPhoto: site.unloadPhoto === true,
      unloadCircle: site.unloadCircle ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "fi"));
}

export async function linkGuessBlocked(ip: string): Promise<boolean> {
  const rows = await sql<{ failures: number; window_start: string | Date }>(
    `select failures, window_start from ${table("link_attempts")} where ip_hash = $1`,
    [hashToken(ip || "unknown")],
  );
  const row = rows[0];
  if (!row) return false;
  const started = new Date(row.window_start).getTime();
  if (!Number.isFinite(started) || Date.now() - started > LINK_FAILURE_WINDOW_MS) return false;
  return Number(row.failures) >= LINK_FAILURE_LIMIT;
}

export async function recordLinkFailure(ip: string): Promise<void> {
  const key = hashToken(ip || "unknown");
  const rows = await sql<{ failures: number; window_start: string | Date }>(
    `select failures, window_start from ${table("link_attempts")} where ip_hash = $1`,
    [key],
  );
  const row = rows[0];
  const started = row ? new Date(row.window_start).getTime() : Number.NaN;
  const expired = !row || !Number.isFinite(started) || Date.now() - started > LINK_FAILURE_WINDOW_MS;
  if (expired) {
    await sql(
      `insert into ${table("link_attempts")} (ip_hash, failures, window_start) values ($1, 1, now())
       on conflict (ip_hash) do update set failures = 1, window_start = now()`,
      [key],
    );
    return;
  }
  await sql(`update ${table("link_attempts")} set failures = failures + 1 where ip_hash = $1`, [key]);
}

export async function workerFromLink(token: string): Promise<EmployeeRow | null> {
  const rows = await sql<EmployeeRow>(
    `select employees.id, employees.name, employees.first_name
     from ${table("access_links")} access_links
     join ${table("employees")} employees on employees.id = access_links.employee_id
     where access_links.token_hash = $1 and access_links.active = true`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function listEmployees(): Promise<EmployeeRecord[]> {
  const employees = await sql<EmployeeRow>(`select id, name, first_name from ${table("employees")} order by name`);
  const links = await sql<LinkRow>(`select employee_id, active from ${table("access_links")}`);
  const byId = new Map(links.map((link) => [link.employee_id, link]));
  return employees.map((employee) => ({
    id: employee.id,
    name: employee.name,
    firstName: employee.first_name,
    access: byId.get(employee.id)?.active === true,
  }));
}

export async function addEmployee(name: string, firstName: string): Promise<EmployeeRecord> {
  const trimmed = name.trim();
  const first = firstName.trim() || trimmed.split(/\s+/)[0] || trimmed;
  if (!trimmed) throw new Error("Kirjoita työntekijän nimi.");
  const base = slugify(trimmed);
  let id = base || "tyontekija";
  let suffix = 2;
  while ((await sql(`select id from ${table("employees")} where id = $1`, [id])).length > 0) {
    id = `${base}-${suffix}`;
    suffix += 1;
  }
  await sql(`insert into ${table("employees")} (id, name, first_name) values ($1, $2, $3)`, [id, trimmed, first]);
  return { id, name: trimmed, firstName: first, access: false };
}

export async function upsertEmployee(slug: string, name: string): Promise<EmployeeRecord> {
  const id = slugify(slug);
  const trimmed = name.trim();
  if (!id) throw new Error("Työntekijän tunnus puuttuu.");
  if (!trimmed) throw new Error("Kirjoita työntekijän nimi.");
  const first = trimmed.split(/\s+/)[0] || trimmed;
  await sql(
    `insert into ${table("employees")} (id, name, first_name) values ($1, $2, $3)
     on conflict (id) do update set name = excluded.name, first_name = excluded.first_name`,
    [id, trimmed, first],
  );
  return { id, name: trimmed, firstName: first, access: false };
}

export async function grantAccess(employeeId: string): Promise<string> {
  await requireEmployee(employeeId);
  const token = newToken();
  await sql(
    `insert into ${table("access_links")} (employee_id, token_hash, token, active, updated_at)
     values ($1, $2, '', true, now())
     on conflict (employee_id) do update
     set token_hash = excluded.token_hash, token = '', active = true, updated_at = now()`,
    [employeeId, hashToken(token)],
  );
  return token;
}

export async function revokeAccess(employeeId: string): Promise<void> {
  await requireEmployee(employeeId);
  await sql(`update ${table("access_links")} set active = false, token = '', updated_at = now() where employee_id = $1`, [
    employeeId,
  ]);
}

export async function loadState(): Promise<AppState> {
  const sites = await sql<{ data: Site | string }>(`select data from ${table("sites")}`);
  const entries = await sql<{ data: TimeEntry | string }>(`select data from ${table("entries")}`);
  const photos = await sql<{ site_id: string; circle: UnloadCircle | string | null }>(
    `select site_id, circle from ${table("site_photos")}`,
  );
  const photoBySite = new Map(photos.map((row) => [row.site_id, row]));
  return {
    version: 4,
    sites: sites.map((row) => {
      const site = parseJson<Site>(row.data);
      const photo = photoBySite.get(site.id);
      return {
        ...site,
        mulchDeliveredBags: site.mulchDeliveredBags ?? null,
        mulchDeliveredDate: site.mulchDeliveredDate ?? "",
        unloadPhoto: Boolean(photo),
        unloadCircle: photo?.circle ? parseJson<UnloadCircle>(photo.circle) : null,
      };
    }),
    entries: entries.map((row) => parseJson<TimeEntry>(row.data)),
    preferredWorkerId: null,
  };
}

export async function getSitePhoto(siteId: string): Promise<{ image: Buffer; circle: UnloadCircle | null } | null> {
  const rows = await sql<{ image: Buffer | Uint8Array; circle: UnloadCircle | string | null }>(
    `select image, circle from ${table("site_photos")} where site_id = $1`,
    [siteId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    image: Buffer.isBuffer(row.image) ? row.image : Buffer.from(row.image),
    circle: row.circle ? parseJson<UnloadCircle>(row.circle) : null,
  };
}

export async function saveSitePhoto(siteId: string, image: Buffer, circle: UnloadCircle | null): Promise<void> {
  await sql(
    `insert into ${table("site_photos")} (site_id, image, circle, updated_at) values ($1, $2, $3::jsonb, now())
     on conflict (site_id) do update set image = excluded.image, circle = excluded.circle, updated_at = now()`,
    [siteId, image, circle ? JSON.stringify(circle) : null],
  );
  const site = await getSite(siteId);
  if (site) await saveSite({ ...site, unloadPhoto: true, unloadCircle: circle });
}

export async function deleteSitePhoto(siteId: string): Promise<void> {
  await sql(`delete from ${table("site_photos")} where site_id = $1`, [siteId]);
  const site = await getSite(siteId);
  if (site) await saveSite({ ...site, unloadPhoto: false, unloadCircle: null });
}

export async function addEntry(entry: TimeEntry): Promise<void> {
  await sql(`insert into ${table("entries")} (id, site_id, worker_id, data) values ($1, $2, $3, $4::jsonb)`, [
    entry.id,
    entry.siteId,
    entry.workerId,
    JSON.stringify(entry),
  ]);
  await clearManualColor(entry.siteId);
}

export async function updateEntry(entry: TimeEntry): Promise<void> {
  await sql(`update ${table("entries")} set site_id = $2, worker_id = $3, data = $4::jsonb where id = $1`, [
    entry.id,
    entry.siteId,
    entry.workerId,
    JSON.stringify(entry),
  ]);
  await clearManualColor(entry.siteId);
}

export async function deleteEntry(entryId: string): Promise<TimeEntry | null> {
  const rows = await sql<{ data: TimeEntry | string }>(`select data from ${table("entries")} where id = $1`, [entryId]);
  if (!rows[0]) return null;
  await sql(`delete from ${table("entries")} where id = $1`, [entryId]);
  return parseJson<TimeEntry>(rows[0].data);
}

export async function getEntry(entryId: string): Promise<TimeEntry | null> {
  const rows = await sql<{ data: TimeEntry | string }>(`select data from ${table("entries")} where id = $1`, [entryId]);
  return rows[0] ? parseJson<TimeEntry>(rows[0].data) : null;
}

export async function saveSite(site: Site): Promise<void> {
  await sql(
    `insert into ${table("sites")} (id, data) values ($1, $2::jsonb) on conflict (id) do update set data = excluded.data`,
    [site.id, JSON.stringify(site)],
  );
}

export async function getSite(siteId: string): Promise<Site | null> {
  const rows = await sql<{ data: Site | string }>(`select data from ${table("sites")} where id = $1`, [siteId]);
  return rows[0] ? parseJson<Site>(rows[0].data) : null;
}

export async function deleteSite(siteId: string): Promise<void> {
  await sql(`delete from ${table("entries")} where site_id = $1`, [siteId]);
  await sql(`delete from ${table("sites")} where id = $1`, [siteId]);
}

export async function resetSeason(): Promise<void> {
  await sql(`delete from ${table("entries")}`);
  await sql(`delete from ${table("sites")}`);
  const snapshot = await sql<{ value: string }>(`select value from ${table("app_meta")} where key = $1`, ["bootstrap_sites"]);
  const sites = snapshot[0]?.value ? parseJson<Site[]>(snapshot[0].value) : createSeasonState().sites;
  for (const site of sites) {
    await sql(`insert into ${table("sites")} (id, data) values ($1, $2::jsonb)`, [site.id, JSON.stringify(site)]);
  }
}

export async function importState(state: AppState): Promise<boolean> {
  const count = await sql<{ count: string }>(`select count(*)::text as count from ${table("entries")}`);
  if (count[0]?.count !== "0") return false;
  for (const site of state.sites) {
    await saveSite(site);
  }
  for (const entry of state.entries) {
    await sql(
      `insert into ${table("entries")} (id, site_id, worker_id, data) values ($1, $2, $3, $4::jsonb) on conflict (id) do nothing`,
      [entry.id, entry.siteId, entry.workerId, JSON.stringify(entry)],
    );
  }
  return true;
}

export async function bootstrapCompleted(): Promise<boolean> {
  const rows = await sql<{ value: string }>(`select value from ${table("app_meta")} where key = $1`, ["bootstrapped"]);
  return rows[0]?.value === "1";
}

export async function bootstrapStore(
  baseUrl: string,
  sites: BootstrapSiteInput[],
  employees: BootstrapEmployeeInput[],
): Promise<BootstrapResult> {
  if (await bootstrapCompleted()) {
    throw new Error("Bootstrap on jo tehty.");
  }
  const origin = normalizeBaseUrl(baseUrl);
  const savedSites: Site[] = [];
  for (const input of sites) {
    const site = siteFromBootstrap(input);
    await saveSite(site);
    savedSites.push(site);
  }

  const issued: { slug: string; name: string; link: string }[] = [];
  for (const input of employees) {
    const slug = typeof input.slug === "string" ? input.slug : "";
    const name = typeof input.name === "string" ? input.name : "";
    const employee = await upsertEmployee(slug, name);
    const token = await grantAccess(employee.id);
    issued.push({ slug: employee.id, name: employee.name, link: personalUrl(origin, token) });
  }

  const adminToken = await renewAdminLink();
  await sql(
    `insert into ${table("app_meta")} (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value`,
    ["bootstrap_sites", JSON.stringify(savedSites)],
  );
  await sql(
    `insert into ${table("app_meta")} (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value`,
    ["bootstrapped", "1"],
  );
  return { adminLink: personalUrl(origin, adminToken), employees: issued };
}

export function siteFromBootstrap(input: BootstrapSiteInput): Site {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const address = typeof input.address === "string" ? input.address.trim() : "";
  const latitude = Number(input.latitude);
  const longitude = Number(input.longitude);
  const contractHours = Number(input.contractHours);
  if (!name || !address) throw new Error("Kohteelta puuttuu nimi tai osoite.");
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error("Kohteen sijainti puuttuu.");
  if (!(contractHours > 0)) throw new Error("Kohteen sopimustunnit puuttuvat.");
  const id = typeof input.id === "string" && input.id.trim() ? input.id.trim() : `kohde-${slugify(name) || "uusi"}`;
  return {
    id,
    name,
    address,
    district: typeof input.district === "string" ? input.district : "",
    latitude,
    longitude,
    contractHours,
    manualColor: typeof input.manualColor === "number" ? input.manualColor : null,
    mulchBags: typeof input.mulchBags === "number" ? Math.max(0, Math.round(input.mulchBags)) : 0,
    mulchDueDate: typeof input.mulchDueDate === "string" ? input.mulchDueDate : "",
    mulchDelivered: input.mulchDelivered === true,
    mulchDeliveredBags: typeof input.mulchDeliveredBags === "number" ? Math.max(0, Math.round(input.mulchDeliveredBags)) : null,
    mulchDeliveredDate: typeof input.mulchDeliveredDate === "string" ? input.mulchDeliveredDate : "",
    mulchNotes: typeof input.mulchNotes === "string" ? input.mulchNotes : "",
    unloadPhoto: false,
    unloadCircle: null,
    orderNumber: typeof input.orderNumber === "string" ? input.orderNumber : "",
    billedHours2026: typeof input.billedHours2026 === "number" ? input.billedHours2026 : null,
    loggedHours2026: typeof input.loggedHours2026 === "number" ? input.loggedHours2026 : null,
    billedOctDecAlv0: typeof input.billedOctDecAlv0 === "number" ? input.billedOctDecAlv0 : null,
    billed2026TotalAlv0: typeof input.billed2026TotalAlv0 === "number" ? input.billed2026TotalAlv0 : null,
    lastLoggedDate: typeof input.lastLoggedDate === "string" ? input.lastLoggedDate : "",
    geocodeNote: typeof input.geocodeNote === "string" ? input.geocodeNote : "",
  };
}

function personalUrl(baseUrl: string, token: string): string {
  const url = new URL(baseUrl);
  url.searchParams.set("k", token);
  return url.toString();
}

function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim();
  if (!trimmed) throw new Error("baseUrl puuttuu.");
  const url = new URL(trimmed);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("baseUrl on virheellinen.");
  return url.toString();
}

function slugify(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase("fi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

async function clearManualColor(siteId: string): Promise<void> {
  const site = await getSite(siteId);
  if (!site || site.manualColor === null) return;
  await saveSite({ ...site, manualColor: null });
}

async function requireEmployee(employeeId: string): Promise<void> {
  const rows = await sql(`select id from ${table("employees")} where id = $1`, [employeeId]);
  if (rows.length === 0) throw new Error("Työntekijää ei löytynyt.");
}

function parseJson<T>(value: T | string): T {
  return typeof value === "string" ? (JSON.parse(value) as T) : value;
}
