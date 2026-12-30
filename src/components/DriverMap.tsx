"use client";

import { useEffect, useRef } from "react";
import * as L from "leaflet";
import type { DeliveryStop } from "../domain/types";
import { escapeHtml } from "../map/pins";

type DriverMapProps = {
  stops: DeliveryStop[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

export function DriverMap({ stops, selectedId, onSelect }: DriverMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: true, attributionControl: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    }).addTo(map);
    map.setView([61.5, 23.76], 12);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const seen = new Set<string>();
    for (const stop of stops) {
      seen.add(stop.id);
      const selected = stop.id === selectedId;
      const html = `<div class="pin pin-bags${selected ? " is-selected" : ""}" data-testid="driver-marker" data-site-id="${escapeHtml(stop.id)}" style="--size:42px;--fill:${stop.delivered ? "#1b5e20" : "#c62828"};--ring:${stop.delivered ? "#146c2e" : "#c62828"};--ink:#ffffff;--halo:#14210e;--num:0.32">
        <div class="pin-ring"><div class="pin-fill"><span class="pin-num">${escapeHtml(String(stop.bags))}</span><span class="pin-unit">kpl</span></div></div>
      </div>`;
      const icon = L.divIcon({ className: "hoito-pin", html, iconSize: [42, 42], iconAnchor: [21, 21] });
      const existing = markersRef.current.get(stop.id);
      if (existing) {
        existing.setLatLng([stop.latitude, stop.longitude]);
        existing.setIcon(icon);
      } else {
        const marker = L.marker([stop.latitude, stop.longitude], { icon, title: stop.name });
        marker.on("click", () => onSelectRef.current(stop.id));
        marker.addTo(map);
        markersRef.current.set(stop.id, marker);
      }
    }
    for (const [id, marker] of markersRef.current) {
      if (!seen.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }
    if (stops.length > 0) {
      const bounds = L.latLngBounds(stops.map((stop) => [stop.latitude, stop.longitude] as [number, number]));
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14, animate: false });
    }
  }, [stops, selectedId]);

  return <div className="driver-map" ref={containerRef} />;
}
