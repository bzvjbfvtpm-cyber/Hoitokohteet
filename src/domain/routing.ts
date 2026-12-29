const LINK_KEY = "hoito-link";

export function readWorkerToken(search: string): string | null {
  const token = new URLSearchParams(search).get("k");
  return token && token.trim() ? token.trim() : null;
}

/** Keep the personal link for this tab, then remove it from the address so map tiles do not receive it. */
export function captureWorkerLink(): void {
  const token = readWorkerToken(window.location.search);
  if (!token) return;
  sessionStorage.setItem(LINK_KEY, token);
  const url = new URL(window.location.href);
  url.searchParams.delete("k");
  const next = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(null, "", next);
}

export function currentWorkerToken(): string | null {
  return readWorkerToken(window.location.search) ?? sessionStorage.getItem(LINK_KEY);
}
