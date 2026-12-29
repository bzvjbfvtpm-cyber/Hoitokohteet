import { beforeAll, describe, expect, it } from "vitest";
import { isAdminIdentity, linkOnlyAuth } from "./admin";
import { handleApi } from "./http";
import { ensureStore, listEmployees, loadState } from "./store";
import { runWithScope } from "./scope";

const SECRET = "test-bootstrap-secret";

function api(path: string, init: RequestInit = {}, token?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set("x-hoito-link", token);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  const url = token ? `http://127.0.0.1${path}${path.includes("?") ? "&" : "?"}k=${encodeURIComponent(token)}` : `http://127.0.0.1${path}`;
  return handleApi(new Request(url, { ...init, headers }));
}

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

function tokenFromLink(link: string): string {
  return new URL(link).searchParams.get("k") ?? "";
}

describe("personal access", () => {
  let adminToken = "";
  let demoA = "";
  let demoB = "";

  beforeAll(async () => {
    process.env.HOITO_DB = "memory";
    process.env.HOITO_LINK_ONLY = "1";
    process.env.HOITO_BOOTSTRAP_SECRET = SECRET;
    await runWithScope("production", () => ensureStore());
    const bootstrap = await handleApi(
      new Request("http://127.0.0.1/api/bootstrap", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bootstrap-secret": SECRET },
        body: JSON.stringify({
          baseUrl: "https://hoito.example",
          sites: [
            {
              id: "demo-piha-1",
              name: "Demo-piha 1",
              address: "Esimerkkikatu 1",
              district: "Demo",
              latitude: 61.5,
              longitude: 23.76,
              contractHours: 40,
            },
          ],
          employees: [
            { slug: "demo-a", name: "Demo Tekijä A" },
            { slug: "demo-b", name: "Demo Tekijä B" },
            { slug: "demo-c", name: "Demo Tekijä C" },
          ],
        }),
      }),
    );
    expect(bootstrap.status).toBe(200);
    const body = await json<{ adminLink: string; employees: { slug: string; link: string }[] }>(bootstrap);
    adminToken = tokenFromLink(body.adminLink);
    demoA = tokenFromLink(body.employees.find((employee) => employee.slug === "demo-a")?.link ?? "");
    demoB = tokenFromLink(body.employees.find((employee) => employee.slug === "demo-b")?.link ?? "");
    expect(adminToken && demoA && demoB).toBeTruthy();
  });

  it("does not treat a signed-in person as administrator in link-only mode", () => {
    expect(linkOnlyAuth()).toBe(true);
    const person = {
      verified: true as const,
      kind: "person" as const,
      userId: 12,
      simulated: false,
      token: "",
      sub: "user:12",
      email: "",
      emailVerified: false,
      name: "",
      idp: { provider: "cursor" as const, sub: "12" },
      stage: "production" as const,
      expiresAt: new Date(),
      claims: {},
      appVisibility: "private" as const,
    };
    expect(isAdminIdentity(person)).toBe(false);
    expect(isAdminIdentity({ verified: false, reason: "missing_header" })).toBe(false);
  });

  it("opens admin with the owner token and lists bootstrapped employees", async () => {
    const session = await api("/api/session", {}, adminToken);
    expect(session.status).toBe(200);
    const body = await json<{ role: string; employees: { id: string; name: string; access: boolean }[] }>(session);
    expect(body.role).toBe("admin");
    expect(body.employees.map((employee) => employee.id).sort()).toEqual(["demo-a", "demo-b", "demo-c"]);
    expect(body.employees.every((employee) => employee.access)).toBe(true);
    expect(JSON.stringify(body)).not.toContain("issuedToken");
  });

  it("records hours under the employee whose link was used", async () => {
    const state = await runWithScope("production", () => loadState());
    const siteId = state.sites[0]?.id;
    expect(siteId).toBe("demo-piha-1");

    const aSave = await api(
      "/api/entries",
      {
        method: "POST",
        body: JSON.stringify({
          siteId,
          workerId: "demo-b",
          date: "2026-12-20",
          workType: "Nurmikonleikkuu",
          hours: 2,
          lunch: false,
          description: "Tekijä A leikkasi nurmikon.",
        }),
      },
      demoA,
    );
    expect(aSave.status).toBe(200);
    const afterA = await json<{ entries: { workerId: string; workerName: string; description: string }[] }>(aSave);
    expect(afterA.entries.some((entry) => entry.workerId === "demo-a" && entry.workerName === "Demo Tekijä A")).toBe(true);
    expect(afterA.entries.some((entry) => entry.description === "Tekijä A leikkasi nurmikon." && entry.workerId === "demo-b")).toBe(
      false,
    );

    const bSave = await api(
      "/api/entries",
      {
        method: "POST",
        body: JSON.stringify({
          siteId,
          date: "2026-12-21",
          workType: "Pensasleikkaus",
          hours: 1.5,
          description: "Tekijä B leikkasi pensaat.",
        }),
      },
      demoB,
    );
    expect(bSave.status).toBe(200);
    const afterB = await json<{ entries: { id: string; workerId: string }[] }>(bSave);
    const entryA = afterB.entries.find((entry) => entry.workerId === "demo-a");
    const entryB = afterB.entries.find((entry) => entry.workerId === "demo-b");
    expect(entryA && entryB).toBeTruthy();

    const forbidden = await api(`/api/entries?id=${encodeURIComponent(entryB?.id ?? "")}`, { method: "DELETE" }, demoA);
    expect(forbidden.status).toBe(403);

    const adminView = await api("/api/state", {}, adminToken);
    const shared = await json<{ entries: { workerId: string }[]; sites: unknown[] }>(adminView);
    expect(shared.sites).toHaveLength(1);
    expect(shared.entries.some((entry) => entry.workerId === "demo-a")).toBe(true);
    expect(shared.entries.some((entry) => entry.workerId === "demo-b")).toBe(true);
  });

  it("rejects invalid and revoked links", async () => {
    const invalid = await api("/api/session", {}, "ei-voimassa");
    expect(invalid.status).toBe(403);
    expect(await json<{ error: string }>(invalid)).toEqual({ error: "Linkki ei ole voimassa." });

    const revoke = await api(
      "/api/admin/access",
      {
        method: "POST",
        body: JSON.stringify({ employeeId: "demo-c", action: "revoke" }),
      },
      adminToken,
    );
    expect(revoke.status).toBe(200);

    const employeeAdmin = await api(
      "/api/admin/employees",
      {
        method: "POST",
        body: JSON.stringify({ name: "Ei kuulu" }),
      },
      demoA,
    );
    expect(employeeAdmin.status).toBe(403);
    const employees = await runWithScope("production", () => listEmployees());
    expect(employees.find((employee) => employee.id === "demo-c")?.access).toBe(false);
  });
});
