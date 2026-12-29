export type VisitBand = "green" | "yellow" | "orange" | "red";

type Rgb = { r: number; g: number; b: number };

/** t = 0 is red (needs a visit), t = 1 is green (recently visited / ok). */
const SPECTRUM: { t: number; color: string }[] = [
  { t: 0, color: "#9f1d16" },
  { t: 0.14, color: "#c62828" },
  { t: 0.24, color: "#ef6c00" },
  { t: 0.36, color: "#f08a10" },
  { t: 0.5, color: "#f2c21a" },
  { t: 0.62, color: "#f0c818" },
  { t: 0.84, color: "#2a7428" },
  { t: 1, color: "#1f7a32" },
];

/** Calendar days since the last logged visit → position on the spectrum. */
const DAY_STOPS: { day: number; t: number }[] = [
  { day: 0, t: 1 },
  { day: 4, t: 0.84 },
  { day: 5, t: 0.62 },
  { day: 9, t: 0.5 },
  { day: 10, t: 0.36 },
  { day: 14, t: 0.24 },
  { day: 15, t: 0.14 },
  { day: 30, t: 0 },
];

export const DELIVERED_RING = "#146c2e";
export const UNDELIVERED_RING = "#c62828";
export const BAGS_DELIVERED_FILL = "#1b5e20";
export const BAGS_OPEN_FILL = "#c62828";

export function parseHex(hex: string): Rgb {
  const value = hex.replace("#", "");
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

export function toHex({ r, g, b }: Rgb): string {
  const channel = (n: number) =>
    Math.round(Math.min(255, Math.max(0, n)))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

export function mixHex(from: string, to: string, amount: number): string {
  const a = parseHex(from);
  const b = parseHex(to);
  const t = Math.min(1, Math.max(0, amount));
  return toHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

function interpolate(stops: { t: number; color: string }[], position: number): string {
  const x = Math.min(1, Math.max(0, position));
  if (x <= stops[0].t) return stops[0].color;
  const last = stops[stops.length - 1];
  if (x >= last.t) return last.color;
  for (let index = 0; index < stops.length - 1; index += 1) {
    const start = stops[index];
    const end = stops[index + 1];
    if (x >= start.t && x <= end.t) {
      const span = end.t - start.t;
      const amount = span === 0 ? 0 : (x - start.t) / span;
      return mixHex(start.color, end.color, amount);
    }
  }
  return last.color;
}

/** 0 red → 1 green, shared by the slider and the automatic fill. */
export function spectrumColor(position: number): string {
  return interpolate(SPECTRUM, position);
}

export function spectrumPosition(days: number | null): number {
  if (days === null) return 0;
  const day = Math.max(0, days);
  if (day <= DAY_STOPS[0].day) return DAY_STOPS[0].t;
  const last = DAY_STOPS[DAY_STOPS.length - 1];
  if (day >= last.day) return last.t;
  for (let index = 0; index < DAY_STOPS.length - 1; index += 1) {
    const start = DAY_STOPS[index];
    const end = DAY_STOPS[index + 1];
    if (day >= start.day && day <= end.day) {
      const span = end.day - start.day;
      const amount = span === 0 ? 0 : (day - start.day) / span;
      return start.t + (end.t - start.t) * amount;
    }
  }
  return last.t;
}

export function urgencyColor(days: number | null): string {
  return spectrumColor(spectrumPosition(days));
}

export function visitBand(days: number | null): VisitBand {
  if (days === null || days >= 15) return "red";
  if (days >= 10) return "orange";
  if (days >= 5) return "yellow";
  return "green";
}

export function bandLabel(days: number | null): string {
  switch (visitBand(days)) {
    case "green":
      return "käyty äskettäin";
    case "yellow":
      return "alkaa olla ajankohtainen";
    case "orange":
      return "käynti tulossa";
    case "red":
      return days === null ? "ei käyntejä" : "kaipaa käyntiä";
  }
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  const linear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrastRatio(background: string, foreground: string): number {
  const left = relativeLuminance(background);
  const right = relativeLuminance(foreground);
  const lighter = Math.max(left, right);
  const darker = Math.min(left, right);
  return (lighter + 0.05) / (darker + 0.05);
}

export function markerTextColor(background: string): "#14210e" | "#ffffff" {
  const dark = "#14210e";
  const light = "#ffffff";
  return contrastRatio(background, dark) >= contrastRatio(background, light) ? dark : light;
}

export function spectrumGradientCss(direction: "aging" | "recovery"): string {
  const stops =
    direction === "recovery"
      ? SPECTRUM.map((stop) => ({ color: stop.color, at: stop.t }))
      : SPECTRUM.map((stop) => ({ color: stop.color, at: 1 - stop.t }));
  stops.sort((a, b) => a.at - b.at);
  const parts = stops.map((stop) => `${stop.color} ${Math.round(stop.at * 1000) / 10}%`);
  return `linear-gradient(90deg, ${parts.join(", ")})`;
}

export function clampColor(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
}
