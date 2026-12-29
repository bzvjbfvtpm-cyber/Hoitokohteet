import { useMemo, useState } from "react";
import { formatDaysAgo, formatHoursShort } from "../domain/format";
import { compareByUrgency, daysSinceLastVisit, remainingHours, siteAppearance } from "../domain/metrics";
import type { Site, TimeEntry } from "../domain/types";

type SiteListProps = {
  sites: Site[];
  entries: TimeEntry[];
  now: Date;
  onSelect: (site: Site) => void;
  onAdd: () => void;
  onReset: () => void;
  onClose: () => void;
  admin: boolean;
};

export function SiteList({ sites, entries, now, onSelect, onAdd, onReset, onClose, admin }: SiteListProps) {
  const [query, setQuery] = useState("");
  const rows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("fi");
    return sites
      .filter((site) => {
        if (!needle) return true;
        const haystack = `${site.name} ${site.address} ${site.district} ${site.orderNumber}`.toLocaleLowerCase("fi");
        return haystack.includes(needle);
      })
      .sort((a, b) => compareByUrgency(a, b, entries, now));
  }, [sites, entries, now, query]);

  return (
    <div className="sheet-root">
      <button type="button" className="drawer-backdrop" aria-label="Sulje luettelo" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="list-title">
        <div className="drawer-handle" aria-hidden="true" />
        <div className="sheet-head">
          <h2 id="list-title">Hoitokohteet</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Sulje">
            ×
          </button>
        </div>
        {admin ? (
          <button type="button" className="btn-ghost" onClick={onAdd}>
            Lisää kohde
          </button>
        ) : null}
        <label className="lbl" htmlFor="site-search">
          Hae kohdetta
        </label>
        <input
          id="site-search"
          className="site-search"
          type="search"
          value={query}
          placeholder="Nimi, osoite tai tilausnumero"
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="sheet-list">
          {rows.length === 0 ? <p className="empty">Ei osumia.</p> : null}
          {rows.map((site) => {
            const look = siteAppearance(site, entries, now);
            const days = daysSinceLastVisit(site, entries, now);
            return (
              <button key={site.id} type="button" className="sheet-item" onClick={() => onSelect(site)}>
                <span className="dot" style={{ background: look.fill, ["--ring" as string]: look.ring }} />
                <span>
                  <span className="p-name">{site.name}</span>
                  <span className="p-meta">
                    {site.district}
                    {` · ${formatHoursShort(remainingHours(site, entries))} · ${formatDaysAgo(days)}`}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        {admin ? (
          <button type="button" className="link-quiet reset-link" onClick={onReset}>
            Palauta kohteet
          </button>
        ) : null}
      </div>
    </div>
  );
}
