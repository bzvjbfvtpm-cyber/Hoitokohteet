import type { Identity } from "../cursor/identity";

export function linkOnlyAuth(): boolean {
  return process.env.RENDER === "true" || process.env.HOITO_LINK_ONLY === "1";
}

/**
 * Administrator access from platform sign-in. Disabled in link-only mode.
 * An employee link is resolved before this check, so a worker link never becomes administrator access.
 */
export function isAdminIdentity(identity: Identity): boolean {
  if (linkOnlyAuth()) return false;
  if (!identity.verified || identity.kind !== "person") return false;
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  if (!published) return identity.userId === 0;
  return identity.appVisibility === "private" && identity.userId > 0;
}
