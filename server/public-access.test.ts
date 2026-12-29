import { beforeAll, describe, expect, it, vi } from "vitest";
import { handleApi } from "./http";
import { ensureStore } from "./store";
import { runWithScope } from "./scope";

vi.mock("../cursor/identity", () => ({
  getIdentity: async () => ({
    verified: true,
    kind: "person",
    userId: 12,
    simulated: true,
    token: "",
    sub: "user:12",
    email: "dev@example.com",
    emailVerified: false,
    name: "Dev Viewer",
    stage: "production",
    expiresAt: new Date(),
    claims: {},
    appVisibility: "private",
  }),
}));

const SECRET = "public-bootstrap-secret";

function api(path: string, init: RequestInit = {}, token?: string, ip = "203.0.113.10"): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("x-forwarded-for", ip);
  if (token) headers.set("x-hoito-link", token);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  const suffix = token ? `${path.includes("?") ? "&" : "?"}k=${encodeURIComponent(token)}` : "";
  return handleApi(new Request(`http://127.0.0.1${path}${suffix}`, { ...init, headers }));
}

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

function tokenFromLink(link: string): string {
  return new URL(link).searchParams.get("k") ?? "";
}

describe("access without a signed-in viewer", () => {
  let employeeToken = "";
  let adminToken = "";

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
          employees: [{ slug: "demo-b", name: "Demo Tekijä B" }],
        }),
      }),
    );
    expect(bootstrap.status).toBe(200);
    const body = await json<{ adminLink: string; employees: { slug: string; link: string }[] }>(bootstrap);
    adminToken = tokenFromLink(body.adminLink);
    employeeToken = tokenFromLink(body.employees[0]?.link ?? "");
  });

  it("returns health without a token and without site data", async () => {
    const health = await handleApi(new Request("http://127.0.0.1/api/health"));
    expect(health.status).toBe(200);
    expect(await json<{ ok: boolean }>(health)).toEqual({ ok: true });
  });

  it("returns no site, hour, or name data without a valid token", async () => {
    const session = await api("/api/session");
    expect(session.status).toBe(403);
    const sessionBody = await json<Record<string, unknown>>(session);
    expect(sessionBody).toEqual({ error: "Ei käyttöoikeutta." });
    expect(JSON.stringify(sessionBody)).not.toMatch(/Demo-piha|sites|employees/);

    for (const path of ["/api/state", "/api/entries", "/api/sites", "/api/admin/employees", "/api/admin/access"]) {
      const response = await api(path, path === "/api/state" ? {} : { method: "POST", body: "{}" });
      expect(response.status).toBe(403);
      const body = await response.text();
      expect(body).not.toMatch(/Demo-piha|Demo Tekijä|contractHours/);
    }
  });

  it("opens the employee workspace with a personal link and keeps admin closed", async () => {
    const session = await api("/api/session", {}, employeeToken);
    expect(session.status).toBe(200);
    const body = await json<{ role: string; worker: { id: string; name: string } }>(session);
    expect(body.role).toBe("employee");
    expect(body.worker.id).toBe("demo-b");
    expect(body.worker.name).toBe("Demo Tekijä B");

    const state = await api("/api/state", {}, employeeToken);
    expect(state.status).toBe(200);
    const loaded = await json<{ sites: unknown[] }>(state);
    expect(loaded.sites.length).toBeGreaterThan(0);

    const admin = await api(
      "/api/admin/access",
      { method: "POST", body: JSON.stringify({ employeeId: "demo-b", action: "renew" }) },
      employeeToken,
    );
    expect(admin.status).toBe(403);
  });

  it("opens admin only with the owner link", async () => {
    const session = await api("/api/session", {}, adminToken);
    expect(session.status).toBe(200);
    const body = await json<{ role: string; employees: { id: string }[] }>(session);
    expect(body.role).toBe("admin");
    expect(body.employees.some((employee) => employee.id === "demo-b")).toBe(true);

    const renewed = await api(
      "/api/admin/access",
      { method: "POST", body: JSON.stringify({ employeeId: "demo-b", action: "renew" }) },
      adminToken,
    );
    expect(renewed.status).toBe(200);
    const renewedBody = await json<{ issuedToken: string }>(renewed);
    employeeToken = renewedBody.issuedToken;
  });

  it("rate limits repeated invalid links before looking the token up", async () => {
    const ip = "203.0.113.77";
    let last = 0;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const response = await api("/api/session", {}, `arvaus-${attempt}`, ip);
      last = response.status;
      expect(response.status).toBe(403);
    }
    const blocked = await api("/api/session", {}, "arvaus-loppu", ip);
    expect(last).toBe(403);
    expect(blocked.status).toBe(429);
    expect(await json<{ error: string }>(blocked)).toEqual({ error: "Liian monta yritystä. Odota hetki." });

    const blockedValid = await api("/api/session", {}, adminToken, ip);
    expect(blockedValid.status).toBe(429);

    const other = await api("/api/session", {}, "arvaus-muu", "203.0.113.78");
    expect(other.status).toBe(403);
  });
});
