export type DeliveryNeed = {
  bags: number;
  delivered: boolean;
  deliveredBags: number | null;
};

/** Bags still needed at the site. Undelivered sites keep the wished count. */
export function remainingNeed(stop: DeliveryNeed): number {
  if (!stop.delivered) return Math.max(0, stop.bags);
  const delivered = stop.deliveredBags ?? stop.bags;
  return Math.max(0, stop.bags - delivered);
}
