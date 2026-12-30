export type PinModel = {
  variant: "hours" | "bags";
  size: number;
  fill: string;
  ring: string;
  ink: string;
  number: string;
  unit: string;
  due?: string;
  dueLate?: boolean;
  manual?: boolean;
  selected?: boolean;
  siteId?: string;
  clusterIds?: string[];
  ringBackground?: string;
};

export function pinSize(zoom: number): number {
  if (zoom >= 16) return 48;
  if (zoom >= 14) return 42;
  if (zoom >= 12) return 36;
  if (zoom >= 11) return 32;
  return 28;
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

function numberScale(text: string): number {
  if (text.length >= 5) return 0.24;
  if (text.length >= 4) return 0.27;
  return 0.34;
}

export function renderPin(pin: PinModel): string {
  const classes = [
    "pin",
    pin.variant === "bags" ? "pin-bags" : "pin-hours",
    pin.selected ? "is-selected" : "",
    pin.manual ? "is-manual" : "",
    pin.clusterIds ? "is-cluster" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const numberSize = numberScale(pin.number);
  const halo = pin.ink.toLowerCase() === "#ffffff" ? "#14210e" : "#ffffff";
  const testId = pin.clusterIds
    ? ` data-testid="cluster-marker" data-site-ids="${escapeHtml(pin.clusterIds.join(","))}"`
    : pin.siteId
      ? ` data-testid="marker" data-site-id="${escapeHtml(pin.siteId)}"`
      : ` data-testid="pin-preview"`;
  const ringBackground = pin.ringBackground ?? pin.ring;
  const due = pin.due
    ? `<span class="pin-due${pin.dueLate ? " is-late" : ""}">${escapeHtml(pin.due)}</span>`
    : "";
  const badge = pin.manual
    ? `<span class="pin-badge" title="Väri säädetty käsin" aria-label="Väri säädetty käsin">!</span>`
    : "";
  return `<div class="${classes}"${testId} style="--size:${pin.size}px;--fill:${escapeHtml(pin.fill)};--ring:${escapeHtml(pin.ring)};--ink:${escapeHtml(pin.ink)};--halo:${halo};--num:${numberSize}">
    <div class="pin-ring" style="background:${escapeHtml(ringBackground)}"><div class="pin-fill"><span class="pin-num">${escapeHtml(pin.number)}</span><span class="pin-unit">${escapeHtml(pin.unit)}</span></div>${badge}</div>
    ${due}
  </div>`;
}
