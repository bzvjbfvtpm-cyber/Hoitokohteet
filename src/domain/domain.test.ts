import { describe, expect, it } from "vitest";
import {
  contrastRatio,
  markerTextColor,
  spectrumColor,
  spectrumPosition,
  urgencyColor,
  visitBand,
} from "./color";
import { remainingNeed } from "./delivery";
import {
  addDays,
  circleHours,
  clampHours,
  daysSinceTimestamp,
  directionsUrl,
  formatDaysAgo,
  formatEasoftHours,
  formatEuro,
  formatFullDate,
  formatHoursDecimal,
  formatHoursNumber,
  formatHoursShort,
  formatHoursWords,
  formatShortDate,
  nextAnnual,
} from "./format";
import { daysSinceLastVisit, remainingHours, siteAppearance } from "./metrics";
import { reducer } from "./reducer";
import { readWorkerToken } from "./routing";
import { createSeasonState } from "./seed";
import type { Site } from "./types";
import { validateSiteDraft, validateTimeEntry } from "./validation";
import { sha256Hex } from "./sha256";
import { workerById, workerFromToken } from "./workers";
import { defaultVisitTimes, hoursBetween } from "./visit-time";
import { createLocalStorageRepository, sanitizeState, STORAGE_KEY, type KeyValueStorage } from "../data/repository";
import { clusterByProximity, clusterHours, reddestPosition, ringDividerDeg, ringGradient, ringSegments } from "./cluster";
import { escapeHtml, renderPin } from "../map/pins";

const NOW = new Date(2026, 11, 18, 15, 0, 0);

function demoSite(overrides: Partial<Site> = {}): Site {
  return {
    id: "demo-piha-1",
    name: "Demo-piha 1",
    address: "Esimerkkikatu 1",
    district: "Demo",
    latitude: 61.5,
    longitude: 23.76,
    contractHours: 40,
    manualColor: null,
    mulchBags: 0,
    mulchDueDate: "",
    mulchDelivered: false,
    mulchDeliveredBags: null,
    mulchDeliveredDate: "",
    mulchNotes: "",
    unloadPhoto: false,
    unloadCircle: null,
    orderNumber: "",
    billedHours2026: null,
    loggedHours2026: null,
    billedOctDecAlv0: null,
    billed2026TotalAlv0: null,
    lastLoggedDate: "2026-11-13",
    geocodeNote: "",
    ...overrides,
  };
}

function memory(): KeyValueStorage & { raw: Map<string, string> } {
  const raw = new Map<string, string>();
  return {
    raw,
    getItem: (key) => raw.get(key) ?? null,
    setItem: (key, value) => {
      raw.set(key, value);
    },
  };
}

function project(latitude: number, longitude: number, zoom: number): { x: number; y: number } {
  const scale = 256 * 2 ** zoom;
  const x = ((longitude + 180) / 360) * scale;
  const sin = Math.sin((latitude * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

describe("colors", () => {
  it("moves smoothly from green toward red as days pass", () => {
    let previous = spectrumPosition(0);
    for (let day = 1; day <= 40; day += 1) {
      const next = spectrumPosition(day);
      expect(next).toBeLessThanOrEqual(previous + 1e-9);
      previous = next;
    }
    expect(spectrumPosition(0)).toBe(1);
    expect(spectrumPosition(30)).toBe(0);
    expect(spectrumPosition(null)).toBe(0);
  });

  it("uses the day bands from the legend", () => {
    expect(visitBand(0)).toBe("green");
    expect(visitBand(4)).toBe("green");
    expect(visitBand(5)).toBe("yellow");
    expect(visitBand(9)).toBe("yellow");
    expect(visitBand(10)).toBe("orange");
    expect(visitBand(14)).toBe("orange");
    expect(visitBand(15)).toBe("red");
    expect(visitBand(40)).toBe("red");
    expect(visitBand(null)).toBe("red");
  });

  it("paints those bands green, yellow, orange, and red", () => {
    const channel = (hex: string) => {
      const value = hex.replace("#", "");
      return {
        r: Number.parseInt(value.slice(0, 2), 16),
        g: Number.parseInt(value.slice(2, 4), 16),
        b: Number.parseInt(value.slice(4, 6), 16),
      };
    };
    const green = channel(urgencyColor(2));
    expect(green.g).toBeGreaterThan(green.r);
    expect(green.g).toBeGreaterThan(green.b);
    const yellow = channel(urgencyColor(7));
    expect(yellow.r).toBeGreaterThan(200);
    expect(yellow.g).toBeGreaterThan(160);
    expect(yellow.b).toBeLessThan(80);
    const orange = channel(urgencyColor(12));
    expect(orange.r).toBeGreaterThan(200);
    expect(orange.g).toBeGreaterThan(80);
    expect(orange.g).toBeLessThan(180);
    expect(orange.b).toBeLessThan(80);
    const red = channel(urgencyColor(20));
    expect(red.r).toBeGreaterThan(150);
    expect(red.g).toBeLessThan(90);
    expect(red.b).toBeLessThan(90);
  });

  it("keeps marker text readable on the spectrum", () => {
    const samples = Array.from({ length: 31 }, (_, day) => urgencyColor(day));
    for (let step = 0; step <= 20; step += 1) samples.push(spectrumColor(step / 20));
    for (const fill of samples) {
      const ink = markerTextColor(fill);
      expect(contrastRatio(fill, ink)).toBeGreaterThanOrEqual(4);
    }
  });
});

describe("formatting", () => {
  it("formats Finnish hours and dates", () => {
    expect(formatHoursNumber(12.5)).toBe("12,5");
    expect(formatHoursShort(8)).toBe("8 h");
    expect(formatHoursShort(12.5)).toBe("12,5 h");
    expect(formatHoursShort(-2)).toBe("−2 h");
    expect(formatHoursWords(8)).toBe("8 h");
    expect(formatHoursWords(2.5)).toBe("2 h 30 min");
    expect(formatHoursWords(2.25)).toBe("2 h 15 min");
    expect(formatHoursWords(0.5)).toBe("30 min");
    expect(formatHoursDecimal(2.5)).toBe("2,50 h");
    expect(formatShortDate("2027-05-15")).toBe("15.5.");
    expect(formatFullDate("2026-12-18")).toBe("18.12.2026");
    expect(formatDaysAgo(0)).toBe("Tänään");
    expect(formatDaysAgo(1)).toBe("Eilen");
    expect(formatDaysAgo(6)).toBe("6 pv sitten");
    expect(formatDaysAgo(null)).toBe("Ei käyntejä");
    expect(clampHours(0.2)).toBe(0.25);
    expect(clampHours(2.24)).toBe(2.25);
    expect(clampHours(20)).toBe(16);
  });

  it("rounds circle hours and formats Easoft amounts", () => {
    expect(circleHours(49.25)).toBe(49);
    expect(circleHours(81.25)).toBe(81);
    expect(circleHours(134.25)).toBe(134);
    expect(circleHours(17.5)).toBe(17.5);
    expect(circleHours(29.75)).toBe(30);
    expect(formatEasoftHours(49.25)).toBe("49,25 h");
    expect(formatEasoftHours(34.5)).toBe("34,5 h");
    expect(formatEasoftHours(40)).toBe("40 h");
    expect(formatEuro(3919).replace(/\s/g, " ")).toBe("3 919,00 €");
  });

  it("counts calendar days and builds a directions link", () => {
    const yesterday = new Date(2026, 11, 17, 9, 30, 0);
    expect(daysSinceTimestamp(yesterday.toISOString(), NOW)).toBe(1);
    expect(addDays("2026-12-18", 148)).toBe("2027-05-15");
    expect(nextAnnual(NOW, 5, 15)).toBe("2027-05-15");
    expect(directionsUrl(61.5, 23.76)).toContain("61.500000%2C23.760000");
    expect(directionsUrl(61.5, 23.76)).toContain("google.com/maps/dir/");
  });
});

describe("visit times", () => {
  it("counts quarter-hour visits and keeps departure on or after arrival", () => {
    expect(hoursBetween("08:00", "10:15")).toBe(2.25);
    expect(hoursBetween("10:15", "08:00")).toBeNull();
    const defaults = defaultVisitTimes(new Date(2026, 11, 18, 14, 7, 0));
    expect(defaults.departure).toBe("14:00");
    expect(defaults.arrival).toBe("12:00");
  });
});

describe("empty public seed", () => {
  const state = createSeasonState(NOW);

  it("starts with no sites or entries", () => {
    expect(state.version).toBe(4);
    expect(state.sites).toHaveLength(0);
    expect(state.entries).toHaveLength(0);
  });

  it("uses the last booking date for the automatic circle color", () => {
    const site = demoSite();
    expect(daysSinceLastVisit(site, [], NOW)).toBe(35);
    expect(siteAppearance(site, [], NOW).band).toBe("red");
    const recent = { ...site, lastLoggedDate: "2026-12-16" };
    expect(daysSinceLastVisit(recent, [], NOW)).toBe(2);
    expect(siteAppearance(recent, [], NOW).band).toBe("green");
    expect(siteAppearance(site, [], NOW).ring).toBe("#c62828");
    expect(siteAppearance({ ...site, mulchDelivered: true }, [], NOW).ring).toBe("#146c2e");
    expect(remainingHours(site, [])).toBe(40);
  });
});

describe("time entries and overrides", () => {
  it("deducts hours, refreshes the visit, and clears a manual color", () => {
    let state = { ...createSeasonState(NOW), sites: [demoSite()] };
    const before = state.sites[0]!;
    state = reducer(state, { type: "setManualColor", siteId: before.id, value: 0.2 });
    const previous = remainingHours(before, state.entries);
    state = reducer(state, {
      type: "addEntry",
      entry: {
        id: "new-1",
        siteId: before.id,
        workerId: "demo-a",
        workerName: "Demo Työntekijä",
        date: "2026-12-18",
        workType: "Nurmikonleikkuu",
        hours: 2,
        lunch: true,
        description: "Nurmikko leikattu rinteen alta.",
        createdAt: NOW.toISOString(),
      },
    });
    const after = state.sites.find((site) => site.id === before.id);
    expect(after?.manualColor).toBeNull();
    expect(remainingHours(after!, state.entries)).toBeCloseTo(previous - 2);
    expect(daysSinceLastVisit(after!, state.entries, NOW)).toBe(0);
    expect(siteAppearance(after!, state.entries, NOW).band).toBe("green");
    expect(state.preferredWorkerId).toBe("demo-a");

    state = reducer(state, { type: "deleteEntry", entryId: "new-1" });
    const restored = state.sites.find((site) => site.id === before.id);
    expect(remainingHours(restored!, state.entries)).toBeCloseTo(previous);
    expect(daysSinceLastVisit(restored!, state.entries, NOW)).toBe(35);
  });

  it("stores a manual color and a mulch delivery on the shared site", () => {
    let state = { ...createSeasonState(NOW), sites: [demoSite()] };
    const siteId = "demo-piha-1";
    state = reducer(state, { type: "setManualColor", siteId, value: 1.4 });
    expect(state.sites.find((site) => site.id === siteId)?.manualColor).toBe(1);
    state = reducer(state, { type: "setManualColor", siteId, value: 0 });
    expect(state.sites.find((site) => site.id === siteId)?.manualColor).toBe(0);
    state = reducer(state, { type: "clearManualColor", siteId });
    expect(state.sites.find((site) => site.id === siteId)?.manualColor).toBeNull();
    expect(state.sites.find((site) => site.id === siteId)?.mulchDelivered).toBe(false);
    state = reducer(state, { type: "setMulchDelivered", siteId, delivered: true });
    expect(state.sites.find((site) => site.id === siteId)?.mulchDelivered).toBe(true);
    state = reducer(state, {
      type: "updateMulch",
      siteId,
      mulchBags: 6.4,
      mulchDueDate: "2027-05-15",
      mulchNotes: "Portin viereen.",
    });
    const site = state.sites.find((item) => item.id === siteId);
    expect(site?.mulchBags).toBe(6);
    expect(site?.mulchDueDate).toBe("2027-05-15");
  });

  it("resets back to the empty public seed", () => {
    let state = { ...createSeasonState(NOW), sites: [demoSite()] };
    state = reducer(state, { type: "deleteSite", siteId: "demo-piha-1" });
    expect(state.sites).toHaveLength(0);
    state = reducer(state, { type: "upsertSite", site: demoSite() });
    expect(state.sites).toHaveLength(1);
    state = reducer(state, { type: "resetDemo", now: NOW });
    expect(state.sites).toHaveLength(0);
  });
});

describe("validation, routing, and storage", () => {
  it("requires worker, work type, and description", () => {
    expect(validateTimeEntry({ workerId: null, workType: "Konetyö", date: "2026-12-18", hours: 2, description: "Ok" })).toMatch(/tekijä/i);
    expect(validateTimeEntry({ workerId: "demo-a", workType: "", date: "2026-12-18", hours: 2, description: "Ok" })).toMatch(/työlaji/i);
    expect(validateTimeEntry({ workerId: "demo-a", workType: "Konetyö", date: "2026-12-18", hours: 2, description: "  " })).toMatch(/kuvaus/i);
    expect(validateTimeEntry({ workerId: "demo-a", workType: "Konetyö", date: "2026-12-18", hours: 2, description: "Leikattu" })).toBeNull();
    expect(validateSiteDraft({ name: "", address: "Katu 1", contractHours: 10, latitude: 61.5, longitude: 23.7 })).toMatch(/nimi/i);
  });

  it("reads the personal worker link", () => {
    expect(readWorkerToken("?k=personal-link")).toBe("personal-link");
    expect(readWorkerToken("?k=")).toBeNull();
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(workerFromToken("txr4a9gfy")).toBeNull();
    expect(workerFromToken("missing")).toBeNull();
    expect(workerFromToken(null)).toBeNull();
    expect(workerById("demo-a")).toBeNull();
    expect(createSeasonState(NOW).sites).toHaveLength(0);
  });

  it("persists demo state and ignores an older cache version", async () => {
    const store = memory();
    store.setItem(
      "tvr-hoitokohteet-v3",
      JSON.stringify({
        version: 3,
        sites: [{ id: "old-site", orderNumber: "old", name: "Vanha kohde" }],
        entries: [],
      }),
    );
    const repo = createLocalStorageRepository(store, () => NOW);
    const fresh = await repo.load();
    expect(STORAGE_KEY).toBe("tvr-hoitokohteet-v4");
    expect(fresh.sites).toHaveLength(0);
    const saved = { ...fresh, sites: [demoSite()] };
    saved.sites[0] = { ...saved.sites[0]!, manualColor: 0, name: "Muokattu kohde" };
    await repo.save(saved);
    const again = await repo.load();
    expect(again.sites[0]?.name).toBe("Muokattu kohde");
    expect(again.sites[0]?.manualColor).toBe(0);
    store.setItem(STORAGE_KEY, "{");
    const recovered = await repo.load();
    expect(recovered.sites).toHaveLength(0);
    expect(sanitizeState({ version: 3, sites: [], entries: [] }, NOW).sites).toHaveLength(0);
  });

  it("escapes marker text", () => {
    const html = renderPin({
      variant: "hours",
      size: 64,
      fill: "#1f7a32",
      ring: "#146c2e",
      ringBackground: "#146c2e",
      ink: "#ffffff",
      number: "<12,5>",
      unit: "h",
      siteId: "demo-piha-1",
      manual: true,
    });
    expect(html).toContain("&lt;12,5&gt;");
    expect(html).not.toContain("<12,5>");
    expect(html).toContain('data-site-id="demo-piha-1"');
    expect(html).toContain("background:#146c2e");
    expect(html).toContain("pin-badge");
    expect(html).toContain(">!<");
    expect(html).toContain('aria-label="Väri säädetty käsin"');
    expect(escapeHtml(`"&"`)).toBe("&quot;&amp;&quot;");
  });

  it("merges circles that would hide each other and leaves partial overlaps separate", () => {
    const diameter = 36;
    const groups = clusterByProximity(
      [
        { id: "a", x: 100, y: 100 },
        { id: "b", x: 110, y: 104 },
        { id: "c", x: 160, y: 100 },
        { id: "d", x: 400, y: 400 },
      ],
      diameter,
    );
    const merged = groups.find((group) => group.includes("a"));
    expect(merged).toEqual(["a", "b"]);
    expect(groups.some((group) => group.length === 1 && group[0] === "c")).toBe(true);
    expect(groups.some((group) => group.length === 1 && group[0] === "d")).toBe(true);
  });

  it("sums cluster hours, picks the reddest fill, and splits the ring into equal segments", () => {
    expect(clusterHours([49, 81.25, 17.5])).toBe(147.8);
    expect(reddestPosition([0.8, 0.2, 0.55])).toBe(0.2);
    const segments = ringSegments([true, false, true, false]);
    expect(segments).toHaveLength(4);
    expect(segments.map((segment) => segment.endDeg - segment.startDeg)).toEqual([90, 90, 90, 90]);
    expect(segments.map((segment) => segment.delivered)).toEqual([true, true, false, false]);
    expect(ringDividerDeg(2)).toBe(4.2);
    expect(ringDividerDeg(7)).toBe(4.2);
    expect(ringDividerDeg(20)).toBeLessThan(4.2);
    expect(ringGradient([true, false])).toContain("conic-gradient");
    expect(ringGradient([true, false])).toContain("#ffffff 0deg 4.2deg");
    expect(ringGradient([true, false])).toContain("#146c2e");
    expect(ringGradient([true, false])).toContain("#c62828");
    expect(ringSegments([false, false, true]).map((segment) => segment.endDeg - segment.startDeg)).toEqual([120, 120, 120]);
    const clusterHtml = renderPin({
      variant: "hours",
      size: 40,
      fill: "#9f1d16",
      ring: "#ffffff",
      ringBackground: ringGradient([true, false, true]),
      ink: "#ffffff",
      number: "56,5",
      unit: "h",
      clusterIds: ["a", "b", "c"],
    });
    expect(clusterHtml).toContain('data-testid="cluster-marker"');
    expect(clusterHtml).toContain("conic-gradient");
    expect(clusterHtml).toContain("is-cluster");
  });

  it("clusters nearby demo sites at city zoom and keeps distant sites apart", () => {
    const sites = [
      demoSite({ id: "demo-a", latitude: 61.4843, longitude: 23.7615 }),
      demoSite({ id: "demo-b", latitude: 61.48431, longitude: 23.76151 }),
      demoSite({ id: "demo-c", latitude: 61.44, longitude: 23.87 }),
    ];
    const zoom = 12;
    const projected = sites.map((site) => {
      const point = project(site.latitude, site.longitude, zoom);
      return { id: site.id, x: point.x, y: point.y };
    });
    const groups = clusterByProximity(projected, 36);
    const nearby = groups.find((group) => group.includes("demo-a"));
    expect(nearby).toEqual(["demo-a", "demo-b"]);
    expect(groups.some((group) => group.length === 1 && group[0] === "demo-c")).toBe(true);
  });

  it("merges driver balls as soon as their circles touch", () => {
    const touching = clusterByProximity(
      [
        { id: "a", x: 0, y: 0 },
        { id: "b", x: 48, y: 0 },
      ],
      48,
      1,
    );
    const apart = clusterByProximity(
      [
        { id: "a", x: 0, y: 0 },
        { id: "b", x: 49, y: 0 },
      ],
      48,
      1,
    );
    expect(touching).toEqual([["a", "b"]]);
    expect(apart).toHaveLength(2);
  });

  it("counts remaining mulch bags from the wished amount and the delivered amount", () => {
    expect(remainingNeed({ bags: 4, delivered: false, deliveredBags: null })).toBe(4);
    expect(remainingNeed({ bags: 4, delivered: true, deliveredBags: 1 })).toBe(3);
    expect(remainingNeed({ bags: 4, delivered: true, deliveredBags: 4 })).toBe(0);
    expect(remainingNeed({ bags: 0, delivered: false, deliveredBags: null })).toBe(0);
  });
});
