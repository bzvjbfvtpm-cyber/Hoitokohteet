import { beforeAll, describe, expect, it } from "vitest";
import { handleApi } from "./http";
import { ensureStore } from "./store";
import { runWithScope } from "./scope";

const SECRET = "driver-bootstrap-secret";

function api(path: string, init: RequestInit = {}, token?: string): Promise<Response> {
  const headers = new Headers(init.headers);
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

describe("driver delivery view", () => {
  let adminToken = "";
  let driverToken = "";
  let employeeToken = "";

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
              mulchBags: 3,
            },
            {
              id: "demo-piha-2",
              name: "Demo-piha 2",
              address: "Esimerkkikatu 2",
              district: "Demo",
              latitude: 61.51,
              longitude: 23.77,
              contractHours: 20,
              mulchBags: 0,
            },
          ],
          employees: [{ slug: "demo-a", name: "Demo Tekijä A" }],
        }),
      }),
    );
    expect(bootstrap.status).toBe(200);
    const body = await json<{ adminLink: string; employees: { link: string }[] }>(bootstrap);
    adminToken = tokenFromLink(body.adminLink);
    employeeToken = tokenFromLink(body.employees[0]?.link ?? "");
    const issued = await api("/api/admin/driver-link", { method: "POST" }, adminToken);
    expect(issued.status).toBe(200);
    driverToken = (await json<{ issuedDriverToken: string }>(issued)).issuedDriverToken;
  });

  it("opens a driver session without worker or hour data", async () => {
    const session = await api("/api/session", {}, driverToken);
    expect(session.status).toBe(200);
    expect(await json(session)).toEqual({ role: "driver", label: "Kuoriketoimittaja" });
    const state = await api("/api/state", {}, driverToken);
    expect(state.status).toBe(403);
    const text = await state.text();
    expect(text).not.toMatch(/Demo Tekijä|contractHours|entries/);
  });

  it("lists every site and records delivered quantity and date", async () => {
    const listed = await api("/api/driver/stops", {}, driverToken);
    expect(listed.status).toBe(200);
    const body = await json<{ stops: { id: string; bags: number; wishDate: string }[] }>(listed);
    expect(body.stops.map((stop) => stop.id).sort()).toEqual(["demo-piha-1", "demo-piha-2"]);
    const withBags = body.stops.find((stop) => stop.id === "demo-piha-1");
    expect(withBags?.bags).toBe(3);
    expect(withBags?.wishDate).toBe("");
    expect(body.stops.find((stop) => stop.id === "demo-piha-2")?.bags).toBe(0);

    const employeeWish = await api(
      "/api/sites",
      { method: "PATCH", body: JSON.stringify({ id: "demo-piha-1", mulchBags: 4, mulchDueDate: "2027-05-12" }) },
      employeeToken,
    );
    expect(employeeWish.status).toBe(200);

    const delivered = await api(
      "/api/driver/stops",
      { method: "PATCH", body: JSON.stringify({ id: "demo-piha-1", delivered: true, deliveredBags: 3 }) },
      driverToken,
    );
    expect(delivered.status).toBe(200);
    const after = await json<{ stops: { id: string; delivered: boolean; deliveredBags: number | null; deliveredDate: string }[] }>(delivered);
    const deliveredStop = after.stops.find((stop) => stop.id === "demo-piha-1");
    expect(deliveredStop?.delivered).toBe(true);
    expect(deliveredStop?.deliveredBags).toBe(3);
    expect(deliveredStop?.deliveredDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const workerState = await api("/api/state", {}, employeeToken);
    const sites = await json<{ sites: { id: string; mulchDelivered: boolean; mulchDeliveredBags: number | null }[] }>(workerState);
    const site = sites.sites.find((item) => item.id === "demo-piha-1");
    expect(site?.mulchDelivered).toBe(true);
    expect(site?.mulchDeliveredBags).toBe(3);

    const undo = await api(
      "/api/driver/stops",
      { method: "PATCH", body: JSON.stringify({ id: "demo-piha-1", delivered: false }) },
      driverToken,
    );
    expect(undo.status).toBe(200);
    const undone = await json<{ stops: { id: string; delivered: boolean }[] }>(undo);
    expect(undone.stops.find((stop) => stop.id === "demo-piha-1")?.delivered).toBe(false);
  });

  it("stores an unloading photo in the database for token holders only", async () => {
    const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/aAAgBAQABPxA=", "base64");
    const saved = await api(
      "/api/photo",
      {
        method: "PUT",
        body: JSON.stringify({
          siteId: "demo-piha-1",
          imageBase64: jpeg.toString("base64"),
          circle: { x: 0.4, y: 0.5, r: 0.12 },
        }),
      },
      employeeToken,
    );
    expect(saved.status).toBe(200);
    const photo = await api("/api/photo?siteId=demo-piha-1", {}, driverToken);
    expect(photo.status).toBe(200);
    expect(photo.headers.get("content-type")).toBe("image/jpeg");
    const denied = await handleApi(new Request("http://127.0.0.1/api/photo?siteId=demo-piha-1"));
    expect(denied.status).toBe(403);
  });
});
