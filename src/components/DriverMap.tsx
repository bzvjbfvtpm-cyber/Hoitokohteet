"use client";

import { useEffect, useRef, useState } from "react";
import * as L from "leaflet";
import { clusterByProximity } from "../domain/cluster";
import { remainingNeed } from "../domain/delivery";
import type { DeliveryStop } from "../domain/types";
import { escapeHtml } from "../map/pins";

const BALL = 48;

type DriverMapProps = {
  stops: DeliveryStop[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onPickCluster: (ids: string[]) => void;
};

function ballHtml(options: {
  testId: string;
  siteId?: string;
  siteIds?: string[];
  label: string;
  remaining: number;
  selected: boolean;
}): string {
  const tone = options.remaining >= 1 ? "is-needed" : "is-done";
  const selected = options.selected ? " is-selected" : "";
  const site = options.siteId ? ` data-site-id="${escapeHtml(options.siteId)}"` : "";
  const ids = options.siteIds ? ` data-site-ids="${escapeHtml(options.siteIds.join(","))}"` : "";
  return `<div class="driver-ball ${tone}${selected}" data-testid="${options.testId}"${site}${ids}>${escapeHtml(options.label)}</div>`;
}

export function DriverMap({ stops, selectedId, onSelect, onPickCluster }: DriverMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const stopsRef = useRef(stops);
  const selectedRef = useRef(selectedId);
  const onSelectRef = useRef(onSelect);
  const onPickClusterRef = useRef(onPickCluster);
  const fittedKey = useRef("");
  const [layoutToken, setLayoutToken] = useState(0);
  stopsRef.current = stops;
  selectedRef.current = selectedId;
  onSelectRef.current = onSelect;
  onPickClusterRef.current = onPickCluster;

  useEffect(() => {
    const element = containerRef.current;
    if (!element || mapRef.current) return;
    const map = L.map(element, {
      zoomControl: true,
      attributionControl: true,
      tapTolerance: 20,
    });
    map.zoomControl.setPosition("topleft");
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      referrerPolicy: "strict-origin",
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    map.setView([61.5, 23.76], 12);
    const relayout = () => setLayoutToken((token) => token + 1);
    map.on("zoomend", relayout);
    map.on("moveend", relayout);
    mapRef.current = map;
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
      relayout();
    });
    observer.observe(element);
    requestAnimationFrame(() => map.invalidateSize());
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markersRef.current.clear();
      fittedKey.current = "";
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.invalidateSize();
    const currentStops = stopsRef.current;
    const seen = new Set<string>();
    const projected = currentStops.map((stop) => {
      const point = map.latLngToContainerPoint([stop.latitude, stop.longitude]);
      return { id: stop.id, x: point.x, y: point.y };
    });
    // Merge as soon as the balls touch, so two circles never overlap on screen.
    const groups = clusterByProximity(projected, BALL, 1);
    const byId = new Map(currentStops.map((stop) => [stop.id, stop]));

    const upsert = (
      markerId: string,
      latitude: number,
      longitude: number,
      html: string,
      title: string,
      selected: boolean,
      onClick: () => void,
    ) => {
      seen.add(markerId);
      const icon = L.divIcon({
        className: "driver-ball-icon",
        html,
        iconSize: [BALL, BALL],
        iconAnchor: [BALL / 2, BALL / 2],
      });
      let marker = markersRef.current.get(markerId);
      if (!marker) {
        marker = L.marker([latitude, longitude], {
          icon,
          keyboard: true,
          title,
          bubblingMouseEvents: false,
          // A tap focuses the marker. The default focus pan fires moveend at the map edge and cancels the click.
          autoPanOnFocus: false,
        });
        marker.addTo(map);
        markersRef.current.set(markerId, marker);
      } else {
        marker.setLatLng([latitude, longitude]);
        if (marker.getElement()?.innerHTML !== html) marker.setIcon(icon);
      }
      marker.off("click");
      marker.on("click", (event) => {
        L.DomEvent.stopPropagation(event);
        if (event.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
        onClick();
      });
      marker.setZIndexOffset(selected ? 800 : 0);
    };

    for (const group of groups) {
      const members = group.map((id) => byId.get(id)).filter((stop): stop is DeliveryStop => Boolean(stop));
      if (members.length === 0) continue;
      if (members.length === 1) {
        const stop = members[0]!;
        const remaining = remainingNeed(stop);
        upsert(
          stop.id,
          stop.latitude,
          stop.longitude,
          ballHtml({
            testId: "driver-marker",
            siteId: stop.id,
            label: String(remaining),
            remaining,
            selected: stop.id === selectedRef.current,
          }),
          stop.name,
          stop.id === selectedRef.current,
          () => onSelectRef.current(stop.id),
        );
        continue;
      }
      const remaining = members.reduce((sum, stop) => sum + remainingNeed(stop), 0);
      const latitude = members.reduce((sum, stop) => sum + stop.latitude, 0) / members.length;
      const longitude = members.reduce((sum, stop) => sum + stop.longitude, 0) / members.length;
      const ids = members.map((stop) => stop.id);
      upsert(
        `cluster:${ids.join(",")}`,
        latitude,
        longitude,
        ballHtml({
          testId: "driver-cluster",
          siteIds: ids,
          label: String(remaining),
          remaining,
          selected: ids.includes(selectedRef.current ?? ""),
        }),
        `${members.length} kohdetta`,
        ids.includes(selectedRef.current ?? ""),
        () => onPickClusterRef.current(ids),
      );
    }

    for (const [id, marker] of markersRef.current) {
      if (!seen.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    const fitKey = currentStops.map((stop) => stop.id).join(",");
    if (currentStops.length > 0 && fittedKey.current !== fitKey) {
      const bounds = L.latLngBounds(currentStops.map((stop) => [stop.latitude, stop.longitude] as [number, number]));
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14, animate: false });
      fittedKey.current = fitKey;
    }
  }, [stops, selectedId, layoutToken]);

  return <div className="driver-map" ref={containerRef} data-testid="driver-map" />;
}
