import { beforeAll, describe, expect, it } from "vitest";
import { handleApi } from "./http";
import { ensureStore } from "./store";
import { runWithScope } from "./scope";
import { needsExternalSsl } from "./db";

const SECRET = "bootstrap-secret-value";

describe("bootstrap and database guards", () => {
  beforeAll(async () => {
    process.env.HOITO_DB = "memory";
    process.env.HOITO_LINK_ONLY = "1";
    await runWithScope("production", () => ensureStore());
  });

  it("disables bootstrap when the secret env is unset", async () => {
    delete process.env.HOITO_BOOTSTRAP_SECRET;
    const response = await handleApi(
      new Request("http://127.0.0.1/api/bootstrap", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bootstrap-secret": "anything" },
        body: JSON.stringify({ baseUrl: "https://hoito.example", sites: [], employees: [] }),
      }),
    );
    expect(response.status).toBe(404);
  });

  it("rejects a missing or wrong bootstrap secret", async () => {
    process.env.HOITO_BOOTSTRAP_SECRET = SECRET;
    const missing = await handleApi(
      new Request("http://127.0.0.1/api/bootstrap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ baseUrl: "https://hoito.example", sites: [], employees: [] }),
      }),
    );
    expect(missing.status).toBe(403);

    const wrong = await handleApi(
      new Request("http://127.0.0.1/api/bootstrap", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bootstrap-secret": "wrong-secret-value" },
        body: JSON.stringify({ baseUrl: "https://hoito.example", sites: [], employees: [] }),
      }),
    );
    expect(wrong.status).toBe(403);
  });

  it("upserts demo sites and employees and returns links once", async () => {
    process.env.HOITO_BOOTSTRAP_SECRET = SECRET;
    const response = await handleApi(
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
              contractHours: 12,
            },
          ],
          employees: [{ slug: "demo-a", name: "Demo Tekijä A" }],
        }),
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      adminLink: string;
      employees: { slug: string; name: string; link: string }[];
    };
    expect(body.adminLink).toMatch(/^https:\/\/hoito\.example\/?\?k=/);
    expect(body.employees).toHaveLength(1);
    expect(body.employees[0]?.slug).toBe("demo-a");
    expect(body.employees[0]?.link).toMatch(/[?&]k=/);

    const again = await handleApi(
      new Request("http://127.0.0.1/api/bootstrap", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bootstrap-secret": SECRET },
        body: JSON.stringify({
          baseUrl: "https://hoito.example",
          sites: [],
          employees: [],
        }),
      }),
    );
    expect(again.status).toBe(409);
  });

  it("requires DATABASE_URL on Render and uses SSL for external hosts", async () => {
    expect(needsExternalSsl("postgres://user:pass@localhost:5432/hoito")).toBe(false);
    expect(needsExternalSsl("postgres://user:pass@dpg-internal-a/hoito")).toBe(false);
    expect(needsExternalSsl("postgres://user:pass@dpg-example.frankfurt-postgres.render.com/hoito")).toBe(true);

    const previousRender = process.env.RENDER;
    const previousUrl = process.env.DATABASE_URL;
    process.env.RENDER = "true";
    delete process.env.DATABASE_URL;
    const { sql } = await import("./db");
    await expect(sql("select 1")).rejects.toThrow(/DATABASE_URL is required when RENDER=true/);
    if (previousRender === undefined) delete process.env.RENDER;
    else process.env.RENDER = previousRender;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  });
});
