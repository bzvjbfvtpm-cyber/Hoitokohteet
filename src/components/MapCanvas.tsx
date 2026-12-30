import { useEffect, useRef, useState } from "react";
import * as L from "leaflet";
import { clusterByProximity, clusterCentroid, clusterHours, reddestPosition, ringGradient } from "../domain/cluster";
import { remainingHours, siteAppearance } from "../domain/metrics";
import { formatHoursNumber, formatHoursShort } from "../domain/format";
import type { Site, TimeEntry } from "../domain/types";
import { markerTextColor, spectrumColor } from "../domain/color";
import { pinSize, renderPin } from "../map/pins";

export type MapFocus = { latitude: number; longitude: number; token: number };

type MapCanvasProps = {
  sites: Site[];
  entries: TimeEntry[];
  selectedId: string | null;
  placing: boolean;
  now: Date;
  focus: MapFocus | null;
  fitToken: number;
  draftPoint: { latitude: number; longitude: number } | null;
  onSelect: (siteId: string) => void;
  onPickCluster: (siteIds: string[]) => void;
  onPlace: (latitude: number, longitude: number) => void;
};

const OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

function fitToSites(map: L.Map, sites: Site[], fitting: { current: boolean }) {
  if (sites.length === 0) return;
  map.invalidateSize();
  const size = map.getSize();
  if (size.x < 40 || size.y < 40) return;
  const bounds = L.latLngBounds(sites.map((site) => [site.latitude, site.longitude] as [number, number]));
  const narrow = size.x < 700;
  fitting.current = true;
  map.fitBounds(bounds, {
    paddingTopLeft: narrow ? [28, 36] : [48, 64],
    paddingBottomRight: narrow ? [28, 156] : [48, 150],
    maxZoom: 13,
    animate: false,
  });
  fitting.current = false;
}

export function MapCanvas({
  sites,
  entries,
  selectedId,
  placing,
  now,
  focus,
  fitToken,
  draftPoint,
  onSelect,
  onPickCluster,
  onPlace,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const draftMarkerRef = useRef<L.Marker | null>(null);
  const fittedToken = useRef<number | null>(null);
  const userMoved = useRef(false);
  const fitting = useRef(false);
  const seenFocus = useRef<number | null>(null);
  const clusterMembers = useRef<Map<string, string[]>>(new Map());
  const sitesRef = useRef(sites);
  const fitSites = useRef(sites);
  const onSelectRef = useRef(onSelect);
  const onPickClusterRef = useRef(onPickCluster);
  const onPlaceRef = useRef(onPlace);
  const placingRef = useRef(placing);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(12);
  const [layoutToken, setLayoutToken] = useState(0);

  sitesRef.current = sites;
  fitSites.current = sites;
  onSelectRef.current = onSelect;
  onPickClusterRef.current = onPickCluster;
  onPlaceRef.current = onPlace;
  placingRef.current = placing;

  useEffect(() => {
    const element = containerRef.current;
    if (!element || mapRef.current) return;
    const map = L.map(element, {
      zoomControl: true,
      minZoom: 9,
      maxZoom: 18,
      zoomSnap: 0,
      attributionControl: true,
    });
    map.zoomControl.setPosition("topleft");
    map.setView([61.4978, 23.76], 12);

    L.tileLayer(OSM, {
      maxZoom: 19,
      referrerPolicy: "strict-origin",
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    const syncView = () => {
      setZoom(map.getZoom());
      setLayoutToken((token) => token + 1);
    };
    map.on("zoomend", syncView);
    map.on("moveend", syncView);
    map.on("dragstart", () => {
      userMoved.current = true;
    });
    map.on("zoomstart", () => {
      if (!fitting.current) userMoved.current = true;
    });
    map.on("click", (event) => {
      if (!placingRef.current) return;
      onPlaceRef.current(event.latlng.lat, event.latlng.lng);
    });

    mapRef.current = map;
    setZoom(map.getZoom());
    setReady(true);
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
      if (!userMoved.current) fitToSites(map, fitSites.current, fitting);
      setLayoutToken((token) => token + 1);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markersRef.current.clear();
      draftMarkerRef.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.getContainer().classList.toggle("is-placing", placing);
  }, [placing, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || sites.length === 0) return;
    if (fittedToken.current === fitToken) return;
    userMoved.current = false;
    fitToSites(map, sites, fitting);
    fittedToken.current = fitToken;
  }, [ready, fitToken, sites]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !focus || seenFocus.current === focus.token) return;
    seenFocus.current = focus.token;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.flyTo([focus.latitude, focus.longitude], Math.max(map.getZoom(), 14), { duration: reduce ? 0 : 0.55 });
  }, [focus, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const seen = new Set<string>();
    const size = pinSize(zoom);
    const projected = sites.map((site) => {
      const point = map.latLngToContainerPoint([site.latitude, site.longitude]);
      return { id: site.id, x: point.x, y: point.y };
    });
    const groups = clusterByProximity(projected, size);
    const siteById = new Map(sites.map((site) => [site.id, site]));
    clusterMembers.current = new Map();

    const upsert = (
      markerId: string,
      latitude: number,
      longitude: number,
      html: string,
      markerSize: number,
      title: string,
      selected: boolean,
      onClick: () => void,
    ) => {
      seen.add(markerId);
      const icon = L.divIcon({
        className: "hoito-pin",
        html,
        iconSize: [markerSize, markerSize],
        iconAnchor: [markerSize / 2, markerSize / 2],
      });
      let marker = markersRef.current.get(markerId);
      if (!marker) {
        marker = L.marker([latitude, longitude], { icon, keyboard: true, title, autoPanOnFocus: false });
        marker.on("click", (event) => {
          L.DomEvent.stopPropagation(event);
          if (event.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
          if (placingRef.current) return;
          onClick();
        });
        marker.addTo(map);
        markersRef.current.set(markerId, marker);
      } else {
        if (marker.getElement()?.innerHTML !== html) marker.setIcon(icon);
        marker.setLatLng([latitude, longitude]);
        marker.options.title = title;
        marker.getElement()?.setAttribute("title", title);
      }
      marker.setZIndexOffset(selected ? 800 : 0);
    };

    for (const group of groups) {
      const members = group.map((id) => siteById.get(id)).filter((site): site is Site => Boolean(site));
      if (members.length === 1) {
        const site = members[0]!;
        const selected = site.id === selectedId;
        const look = siteAppearance(site, entries, now);
        const remaining = remainingHours(site, entries);
        const html = renderPin({
          variant: "hours",
          size,
          fill: look.fill,
          ring: look.ring,
          ringBackground: look.ring,
          ink: markerTextColor(look.fill),
          number: formatHoursNumber(remaining),
          unit: "h",
          manual: look.manual,
          selected,
          siteId: site.id,
        });
        upsert(
          site.id,
          site.latitude,
          site.longitude,
          html,
          size,
          `${site.name}. ${formatHoursShort(remaining)} jäljellä.`,
          selected,
          () => onSelectRef.current(site.id),
        );
        continue;
      }

      const markerId = `cluster:${group.join(",")}`;
      clusterMembers.current.set(markerId, group);
      const center = clusterCentroid(members);
      const hours = clusterHours(members.map((site) => remainingHours(site, entries)));
      const looks = members.map((site) => siteAppearance(site, entries, now));
      const fill = spectrumColor(reddestPosition(looks.map((look) => look.position)));
      const clusterSize = size + 4;
      const html = renderPin({
        variant: "hours",
        size: clusterSize,
        fill,
        ring: looks.some((look) => look.ring !== looks[0]?.ring) ? "#ffffff" : (looks[0]?.ring ?? "#c62828"),
        ringBackground: ringGradient(members.map((site) => site.mulchDelivered)),
        ink: markerTextColor(fill),
        number: formatHoursNumber(hours),
        unit: "h",
        selected: members.some((site) => site.id === selectedId),
        clusterIds: group,
      });
      upsert(
        markerId,
        center.latitude,
        center.longitude,
        html,
        clusterSize,
        `${members.length} kohdetta. ${formatHoursShort(hours)} jäljellä.`,
        members.some((site) => site.id === selectedId),
        () => {
          const ids = clusterMembers.current.get(markerId) ?? group;
          const clustered = ids
            .map((id) => sitesRef.current.find((site) => site.id === id))
            .filter((site): site is Site => Boolean(site));
          if (clustered.length < 2) return;
          const currentZoom = map.getZoom();
          if (currentZoom < 16) {
            let target = currentZoom;
            let separated = false;
            while (target < 16) {
              target += 1;
              const nextSize = pinSize(target);
              const projectedNext = clustered.map((site) => {
                const point = map.project([site.latitude, site.longitude], target);
                return { id: site.id, x: point.x, y: point.y };
              });
              const stillTogether = clusterByProximity(projectedNext, nextSize).some((next) => next.length === clustered.length);
              if (!stillTogether) {
                separated = true;
                break;
              }
            }
            if (separated) {
              const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
              const spot = clusterCentroid(clustered);
              map.flyTo([spot.latitude, spot.longitude], target, { duration: reduce ? 0 : 0.55 });
              return;
            }
          }
          onPickClusterRef.current(ids);
        },
      );
    }

    for (const [id, marker] of markersRef.current) {
      if (!seen.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }
  }, [ready, sites, entries, selectedId, zoom, now, layoutToken]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!draftPoint) {
      draftMarkerRef.current?.remove();
      draftMarkerRef.current = null;
      return;
    }
    const size = pinSize(zoom);
    const icon = L.divIcon({
      className: "hoito-pin",
      html: renderPin({
        variant: "hours",
        size,
        fill: "#ffffff",
        ring: "#365e27",
        ink: "#1e3316",
        number: "Uusi",
        unit: "",
        selected: true,
      }),
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
    if (!draftMarkerRef.current) {
      draftMarkerRef.current = L.marker([draftPoint.latitude, draftPoint.longitude], {
        icon,
        interactive: false,
        keyboard: false,
        zIndexOffset: 900,
      }).addTo(map);
    } else {
      draftMarkerRef.current.setIcon(icon);
      draftMarkerRef.current.setLatLng([draftPoint.latitude, draftPoint.longitude]);
    }
  }, [draftPoint, ready, zoom]);

  return <div ref={containerRef} className="map-canvas" data-testid="map" />;
}
