import { DELIVERED_RING, UNDELIVERED_RING } from "./color";

export type ClusterPoint = { id: string; x: number; y: number };

/** Merge when centers are close enough that one circle would hide the other. */
export const MERGE_RATIO = 0.65;

export function mergeDistance(diameter: number): number {
  return diameter * MERGE_RATIO;
}

export function clusterByProximity(points: ClusterPoint[], diameter: number, ratio = MERGE_RATIO): string[][] {
  const threshold = diameter * ratio;
  const parent = points.map((_, index) => index);
  const find = (index: number): number => {
    let current = index;
    while (parent[current] !== current) {
      const next = parent[current];
      if (next === undefined) break;
      parent[current] = parent[next] ?? next;
      current = next;
    }
    return current;
  };
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const a = points[i];
      const b = points[j];
      if (!a || !b) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) <= threshold) parent[find(j)] = find(i);
    }
  }
  const groups = new Map<number, string[]>();
  points.forEach((point, index) => {
    const root = find(index);
    const group = groups.get(root) ?? [];
    group.push(point.id);
    groups.set(root, group);
  });
  return [...groups.values()].map((group) => group.slice().sort((a, b) => a.localeCompare(b)));
}

export function clusterHours(hours: number[]): number {
  const total = hours.reduce((sum, value) => sum + value, 0);
  return Math.round(total * 10) / 10;
}

/** Spectrum position 0 is the reddest. The lowest position wins. */
export function reddestPosition(positions: number[]): number {
  if (positions.length === 0) return 0;
  return Math.min(...positions);
}

export type RingSegment = { delivered: boolean; startDeg: number; endDeg: number; color: string };

export function ringSegments(delivered: boolean[]): RingSegment[] {
  const ordered = delivered.slice().sort((a, b) => Number(b) - Number(a));
  const slice = ordered.length === 0 ? 360 : 360 / ordered.length;
  return ordered.map((flag, index) => ({
    delivered: flag,
    startDeg: index * slice,
    endDeg: (index + 1) * slice,
    color: flag ? DELIVERED_RING : UNDELIVERED_RING,
  }));
}

/** White divider between ring segments, in degrees. Wide enough to read on a phone, still a hairline beside each share. */
export const RING_DIVIDER_DEG = 4.2;

export function ringDividerDeg(segmentCount: number): number {
  if (segmentCount <= 1) return 0;
  return Math.min(RING_DIVIDER_DEG, 360 / segmentCount / 8);
}

export function ringGradient(delivered: boolean[]): string {
  const segments = ringSegments(delivered);
  if (segments.length <= 1) return segments[0]?.color ?? UNDELIVERED_RING;
  const hair = ringDividerDeg(segments.length);
  const parts: string[] = [];
  for (const segment of segments) {
    parts.push(`#ffffff ${segment.startDeg}deg ${segment.startDeg + hair}deg`);
    parts.push(`${segment.color} ${segment.startDeg + hair}deg ${segment.endDeg}deg`);
  }
  return `conic-gradient(${parts.join(", ")})`;
}

export function clusterCentroid(points: { latitude: number; longitude: number }[]): { latitude: number; longitude: number } {
  const latitude = points.reduce((sum, point) => sum + point.latitude, 0) / points.length;
  const longitude = points.reduce((sum, point) => sum + point.longitude, 0) / points.length;
  return { latitude, longitude };
}
