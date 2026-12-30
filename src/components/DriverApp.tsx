"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { loadDriverStops, setDriverStopDelivered } from "../data/api";
import { formatFullDate } from "../domain/format";
import type { DeliveryStop } from "../domain/types";
import { UnloadPhoto } from "./UnloadPhoto";

const DriverMap = dynamic(() => import("./DriverMap").then((mod) => mod.DriverMap), { ssr: false });

export function DriverApp() {
  const [stops, setStops] = useState<DeliveryStop[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bags, setBags] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const selected = stops?.find((stop) => stop.id === selectedId) ?? null;

  useEffect(() => {
    void loadDriverStops()
      .then(setStops)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Lataus epäonnistui."));
  }, []);

  useEffect(() => {
    if (!selected) return;
    setBags(selected.delivered ? (selected.deliveredBags ?? selected.bags) : selected.bags);
  }, [selected]);

  async function mark(delivered: boolean) {
    if (!selected) return;
    try {
      const next = await setDriverStopDelivered(selected.id, delivered, bags);
      setStops(next);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Tallennus epäonnistui.");
    }
  }

  return (
    <div className="driver-shell">
      <header className="driver-top">
        <h1>Kuoriketoimitus</h1>
        <p>Kartalla näkyvät kohteet, säkkimäärä ja toivottu toimitusajankohta.</p>
      </header>
      {error ? <p className="confirm is-error">{error}</p> : null}
      {stops && stops.length === 0 ? <p className="empty driver-top">Ei toimitettavia kohteita.</p> : null}
      <DriverMap stops={stops ?? []} selectedId={selectedId} onSelect={setSelectedId} />
      {selected ? (
        <section className="driver-stop" data-testid="driver-stop">
          <button type="button" className="icon-btn driver-close" onClick={() => setSelectedId(null)} aria-label="Sulje">
            ×
          </button>
          <h2>{selected.name}</h2>
          <p>{selected.address}</p>
          {selected.notes ? <p data-testid="driver-notes">{selected.notes}</p> : null}
          <p>Toivottu määrä: {selected.bags} kpl</p>
          <p data-testid="driver-wish">
            Toivottu toimitusajankohta: {selected.wishDate ? formatFullDate(selected.wishDate) : "Ei toivetta"}
          </p>
          {selected.delivered ? (
            <p data-testid="driver-delivered">
              Toimitettu {selected.deliveredBags ?? selected.bags} kpl
              {selected.deliveredDate ? ` ${formatFullDate(selected.deliveredDate)}` : ""}
            </p>
          ) : null}
          <div className="bag-stepper">
            <button type="button" className="btn-step" aria-label="Vähennä toimitettuja säkkejä" onClick={() => setBags((n) => Math.max(0, n - 1))}>
              −
            </button>
            <div>
              <strong data-testid="driver-bags">{bags} kpl</strong>
              <span>toimitettu määrä</span>
            </div>
            <button type="button" className="btn-step" aria-label="Lisää toimitettuja säkkejä" onClick={() => setBags((n) => n + 1)}>
              +
            </button>
          </div>
          {selected.delivered ? (
            <button type="button" className="btn-undo" data-testid="driver-undo" onClick={() => void mark(false)}>
              Peru toimitus
            </button>
          ) : (
            <button type="button" className="btn-deliver" data-testid="driver-deliver" onClick={() => void mark(true)}>
              Toimitettu
            </button>
          )}
          <div className="purku-box" data-testid="purkupaikka">
            <h3>Purkupaikka</h3>
            {selected.unloadPhoto ? (
              <UnloadPhoto siteId={selected.id} circle={selected.unloadCircle} />
            ) : (
              <p>Purkupaikan kuvaa ei ole.</p>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
