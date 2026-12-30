import { AsyncLocalStorage } from "node:async_hooks";

export type DataScope = "production" | "preview";

const storage = new AsyncLocalStorage<DataScope>();

export function runWithScope<T>(scope: DataScope, task: () => Promise<T>): Promise<T> {
  return storage.run(scope, task);
}

export function currentScope(): DataScope {
  return storage.getStore() ?? "production";
}

export function table(
  name:
    | "app_meta"
    | "employees"
    | "access_links"
    | "sites"
    | "entries"
    | "admin_link"
    | "link_attempts"
    | "driver_link"
    | "site_photos",
): string {
  return currentScope() === "preview" ? `preview_${name}` : name;
}
