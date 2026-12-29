import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const onRender = process.env.RENDER === "true";
const cache = globalThis as unknown as { dbPool?: pg.Pool; dbLocal?: Promise<PGlite> };

export function postgresConfig(connectionString: string): pg.PoolConfig {
  const config: pg.PoolConfig = { connectionString, max: 5 };
  if (needsExternalSsl(connectionString)) {
    config.ssl = { rejectUnauthorized: false };
  }
  return config;
}

export function needsExternalSsl(connectionString: string): boolean {
  try {
    const url = new URL(connectionString);
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") return false;
    if (!host.includes(".")) return false;
    return true;
  } catch {
    return false;
  }
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const url = process.env.DATABASE_URL?.trim() ?? databaseUrl;
  if (url !== "") {
    cache.dbPool ??= new pg.Pool(postgresConfig(url));
    return (await cache.dbPool.query(text, params)).rows as T[];
  }
  if (process.env.RENDER === "true" || onRender) {
    throw new Error("DATABASE_URL is required when RENDER=true");
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return (await (await cache.dbLocal).query<T>(text, params)).rows;
}

async function startLocal(): Promise<PGlite> {
  const memory = process.env.VITEST === "true" || process.env.HOITO_DB === "memory";
  const db = new PGlite(memory || process.env.NODE_ENV === "production" ? undefined : ".pglite");
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name),
    );
    const files = (await readdir("migrations").catch(() => [])).filter((file) => file.endsWith(".sql")).sort();
    for (const file of files.filter((name) => !done.has(name))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
