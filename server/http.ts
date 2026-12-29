import { getIdentity } from "../cursor/identity";
import { createId } from "../src/domain/format";
import type { Site, TimeEntry } from "../src/domain/types";
import { validateSiteDraft, validateTimeEntry } from "../src/domain/validation";
import { sanitizeState } from "../src/data/repository";
import { isAdminIdentity, linkOnlyAuth } from "./admin";
import { runWithScope } from "./scope";
import {
  addEmployee,
  addEntry,
  adminFromLink,
  adminLinkReady,
  bootstrapStore,
  deleteEntry,
  deleteSite,
  ensureAdminLink,
  ensureStore,
  getEntry,
  getSite,
  grantAccess,
  importState,
  linkGuessBlocked,
  listEmployees,
  loadState,
  recordLinkFailure,
  renewAdminLink,
  resetSeason,
  revokeAccess,
  saveSite,
  secretsMatch,
  updateEntry,
  workerFromLink,
  type BootstrapEmployeeInput,
  type BootstrapSiteInput,
} from "./store";

type Actor =
  | { role: "admin" }
  | { role: "employee"; id: string; name: string; firstName: string }
  | { role: "denied"; status: number; error: string };

export async function handleApi(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (path === "/api/health" && request.method === "GET") {
    return json({ ok: true });
  }

  if (path === "/api/bootstrap" && request.method === "POST") {
    return handleBootstrap(request);
  }

  if (linkOnlyAuth()) {
    return runWithScope("production", () => handleScopedApi(request, null));
  }

  const identity = await getIdentity(request);
  const scope = identity.verified && identity.stage === "preview" ? "preview" : "production";
  return runWithScope(scope, () => handleScopedApi(request, identity));
}

async function handleBootstrap(request: Request): Promise<Response> {
  const expected = process.env.HOITO_BOOTSTRAP_SECRET?.trim() ?? "";
  if (!expected) return json({ error: "Bootstrap ei ole käytössä." }, 404);
  const provided = request.headers.get("x-bootstrap-secret")?.trim() ?? "";
  if (!provided || !secretsMatch(provided, expected)) {
    return json({ error: "Ei käyttöoikeutta." }, 403);
  }

  try {
    return await runWithScope("production", async () => {
      await ensureStore();
      const body = await readJson(request);
      const baseUrl = text(body.baseUrl);
      const sites = Array.isArray(body.sites) ? (body.sites as BootstrapSiteInput[]) : null;
      const employees = Array.isArray(body.employees) ? (body.employees as BootstrapEmployeeInput[]) : null;
      if (!baseUrl || !sites || !employees) {
        return json({ error: "Anna baseUrl, sites ja employees." }, 400);
      }
      const result = await bootstrapStore(baseUrl, sites, employees);
      return json(result);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Palvelinvirhe.";
    const status = message === "Bootstrap on jo tehty." ? 409 : 400;
    return json({ error: message }, status);
  }
}

async function handleScopedApi(
  request: Request,
  identity: Awaited<ReturnType<typeof getIdentity>> | null,
): Promise<Response> {
  try {
    await ensureStore();
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const actor = await resolveActor(request, identity);

    if (path === "/api/session" && request.method === "GET") {
      if (actor.role === "denied") return json({ error: actor.error }, actor.status);
      if (actor.role === "admin") {
        const issuedAdminToken = linkOnlyAuth() ? null : await ensureAdminLink();
        return json({
          role: "admin",
          employees: await listEmployees(),
          adminLinkReady: issuedAdminToken !== null || (await adminLinkReady()),
          issuedAdminToken,
        });
      }
      return json({
        role: "employee",
        worker: { id: actor.id, name: actor.name, firstName: actor.firstName },
      });
    }

    if (actor.role === "denied") return json({ error: actor.error }, actor.status);

    if (path === "/api/state" && request.method === "GET") {
      return json(await loadState());
    }

    if (path === "/api/entries" && request.method === "POST") {
      const body = await readJson(request);
      const siteId = text(body.siteId);
      const site = siteId ? await getSite(siteId) : null;
      if (!site) return json({ error: "Kohdetta ei löytynyt." }, 404);
      const worker = await workerForWrite(actor, text(body.workerId));
      if (!worker) return json({ error: "Valitse tekijä." }, 400);
      const draft = {
        workerId: worker.id,
        workType: text(body.workType),
        date: text(body.date),
        hours: Number(body.hours),
        description: text(body.description),
      };
      const invalid = validateTimeEntry(draft);
      if (invalid) return json({ error: invalid }, 400);
      const entry: TimeEntry = {
        id: createId("tunti"),
        siteId: site.id,
        workerId: worker.id,
        workerName: worker.name,
        date: draft.date,
        workType: draft.workType,
        hours: draft.hours,
        lunch: body.lunch === true,
        description: draft.description.trim(),
        createdAt: new Date().toISOString(),
      };
      await addEntry(entry);
      return json(await loadState());
    }

    if (path === "/api/entries" && request.method === "PATCH") {
      const body = await readJson(request);
      const existing = await getEntry(text(body.id));
      if (!existing) return json({ error: "Kirjausta ei löytynyt." }, 404);
      if (actor.role === "employee" && existing.workerId !== actor.id) {
        return json({ error: "Voit muokata vain omia kirjauksiasi." }, 403);
      }
      const draft = {
        workerId: existing.workerId,
        workType: text(body.workType) || existing.workType,
        date: text(body.date) || existing.date,
        hours: body.hours === undefined ? existing.hours : Number(body.hours),
        description: text(body.description) || existing.description,
      };
      const invalid = validateTimeEntry(draft);
      if (invalid) return json({ error: invalid }, 400);
      await updateEntry({
        ...existing,
        date: draft.date,
        workType: draft.workType,
        hours: draft.hours,
        lunch: body.lunch === undefined ? existing.lunch : body.lunch === true,
        description: draft.description.trim(),
      });
      return json(await loadState());
    }

    if (path === "/api/entries" && request.method === "DELETE") {
      const id = url.searchParams.get("id") ?? "";
      const existing = await getEntry(id);
      if (!existing) return json({ error: "Kirjausta ei löytynyt." }, 404);
      if (actor.role === "employee" && existing.workerId !== actor.id) {
        return json({ error: "Voit poistaa vain omia kirjauksiasi." }, 403);
      }
      await deleteEntry(id);
      return json(await loadState());
    }

    if (path === "/api/sites" && request.method === "PATCH") {
      const body = await readJson(request);
      const site = await getSite(text(body.id));
      if (!site) return json({ error: "Kohdetta ei löytynyt." }, 404);
      if (actor.role === "employee") {
        const next = { ...site };
        if (typeof body.mulchDelivered === "boolean") next.mulchDelivered = body.mulchDelivered;
        if (body.manualColor === null) next.manualColor = null;
        else if (typeof body.manualColor === "number" && body.manualColor >= 0 && body.manualColor <= 1) {
          next.manualColor = body.manualColor;
        }
        await saveSite(next);
        return json(await loadState());
      }
      const saved = siteFromBody(body, site);
      const invalid = validateSiteDraft({
        name: saved.name,
        address: saved.address,
        contractHours: saved.contractHours,
        latitude: saved.latitude,
        longitude: saved.longitude,
      });
      if (invalid) return json({ error: invalid }, 400);
      await saveSite(saved);
      return json(await loadState());
    }

    if (actor.role !== "admin") return json({ error: "Ei käyttöoikeutta." }, 403);

    if (path === "/api/sites" && request.method === "POST") {
      const body = await readJson(request);
      const site = siteFromBody(body, null);
      const invalid = validateSiteDraft({
        name: site.name,
        address: site.address,
        contractHours: site.contractHours,
        latitude: site.latitude,
        longitude: site.longitude,
      });
      if (invalid) return json({ error: invalid }, 400);
      await saveSite(site);
      return json(await loadState());
    }

    if (path === "/api/sites" && request.method === "DELETE") {
      const id = url.searchParams.get("id") ?? "";
      if (!(await getSite(id))) return json({ error: "Kohdetta ei löytynyt." }, 404);
      await deleteSite(id);
      return json(await loadState());
    }

    if (path === "/api/reset" && request.method === "POST") {
      await resetSeason();
      return json(await loadState());
    }

    if (path === "/api/import" && request.method === "POST") {
      const imported = await importState(sanitizeState(await request.json()));
      return json({ imported, state: await loadState() });
    }

    if (path === "/api/admin/employees" && request.method === "POST") {
      const body = await readJson(request);
      try {
        const employee = await addEmployee(text(body.name), text(body.firstName));
        return json({ employee, employees: await listEmployees() });
      } catch (error) {
        return json({ error: error instanceof Error ? error.message : "Tallennus epäonnistui." }, 400);
      }
    }

    if (path === "/api/admin/owner-link" && request.method === "POST") {
      const issuedAdminToken = await renewAdminLink();
      return json({ issuedAdminToken, adminLinkReady: true });
    }

    if (path === "/api/admin/access" && request.method === "POST") {
      const body = await readJson(request);
      const employeeId = text(body.employeeId);
      const action = text(body.action);
      try {
        if (action === "grant" || action === "renew") {
          const issuedToken = await grantAccess(employeeId);
          return json({ employees: await listEmployees(), issuedToken, employeeId });
        }
        if (action === "revoke") await revokeAccess(employeeId);
        else return json({ error: "Tuntematon toiminto." }, 400);
        return json({ employees: await listEmployees() });
      } catch (error) {
        return json({ error: error instanceof Error ? error.message : "Toiminto epäonnistui." }, 400);
      }
    }

    return json({ error: "Tuntematon pyyntö." }, 404);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Palvelinvirhe.";
    return json({ error: message }, 500);
  }
}

async function resolveActor(
  request: Request,
  identity: Awaited<ReturnType<typeof getIdentity>> | null,
): Promise<Actor> {
  const token = tokenFromRequest(request);
  if (token) {
    const ip = clientIp(request);
    if (await linkGuessBlocked(ip)) {
      return { role: "denied", status: 429, error: "Liian monta yritystä. Odota hetki." };
    }
    if (await adminFromLink(token)) return { role: "admin" };
    const worker = await workerFromLink(token);
    if (worker) return { role: "employee", id: worker.id, name: worker.name, firstName: worker.first_name };
    await recordLinkFailure(ip);
    return { role: "denied", status: 403, error: "Linkki ei ole voimassa." };
  }

  if (linkOnlyAuth() || !identity || !isAdminIdentity(identity)) {
    return { role: "denied", status: 403, error: "Ei käyttöoikeutta." };
  }
  return { role: "admin" };
}

function tokenFromRequest(request: Request): string {
  const url = new URL(request.url);
  const queryToken = url.searchParams.get("k")?.trim() ?? "";
  if (queryToken) return queryToken;
  return request.headers.get("x-hoito-link")?.trim() ?? "";
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}

async function workerForWrite(
  actor: Actor,
  requestedId: string,
): Promise<{ id: string; name: string } | null> {
  if (actor.role === "employee") return { id: actor.id, name: actor.name };
  if (actor.role !== "admin" || !requestedId) return null;
  const employees = await listEmployees();
  const employee = employees.find((item) => item.id === requestedId);
  return employee ? { id: employee.id, name: employee.name } : null;
}

function siteFromBody(body: Record<string, unknown>, existing: Site | null): Site {
  const bags = Number(body.mulchBags);
  return {
    id: text(body.id) || existing?.id || createId("kohde"),
    name: text(body.name) || existing?.name || "",
    address: text(body.address) || existing?.address || "",
    district: text(body.district) || existing?.district || "",
    latitude: numberOr(body.latitude, existing?.latitude ?? Number.NaN),
    longitude: numberOr(body.longitude, existing?.longitude ?? Number.NaN),
    contractHours: numberOr(body.contractHours, existing?.contractHours ?? 0),
    manualColor: existing?.manualColor ?? null,
    mulchBags: Number.isFinite(bags) ? Math.max(0, Math.round(bags)) : (existing?.mulchBags ?? 0),
    mulchDueDate: text(body.mulchDueDate) || existing?.mulchDueDate || "",
    mulchDelivered: typeof body.mulchDelivered === "boolean" ? body.mulchDelivered : (existing?.mulchDelivered ?? false),
    mulchNotes: typeof body.mulchNotes === "string" ? body.mulchNotes : (existing?.mulchNotes ?? ""),
    orderNumber: existing?.orderNumber ?? "",
    billedHours2026: existing?.billedHours2026 ?? null,
    loggedHours2026: existing?.loggedHours2026 ?? null,
    billedOctDecAlv0: existing?.billedOctDecAlv0 ?? null,
    billed2026TotalAlv0: existing?.billed2026TotalAlv0 ?? null,
    lastLoggedDate: existing?.lastLoggedDate ?? "",
    geocodeNote: existing?.geocodeNote ?? "",
  };
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const value = (await request.json()) as unknown;
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
