export type Worker = {
  id: string;
  name: string;
  firstName: string;
};

/** Public copy has no bundled employee names. The server loads employees at runtime. */
export const WORKERS: Worker[] = [];

export function workerById(id: string | null | undefined): Worker | null {
  if (!id) return null;
  return WORKERS.find((worker) => worker.id === id) ?? null;
}

/** Old client-side link codes no longer open the map. */
export function workerFromToken(_token: string | null | undefined): Worker | null {
  return null;
}
