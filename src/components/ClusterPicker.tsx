import { formatHoursShort } from "../domain/format";
import { remainingHours, siteAppearance } from "../domain/metrics";
import type { Site, TimeEntry } from "../domain/types";

type ClusterPickerProps = {
  sites: Site[];
  entries: TimeEntry[];
  now: Date;
  onSelect: (siteId: string) => void;
  onClose: () => void;
};

export function ClusterPicker({ sites, entries, now, onSelect, onClose }: ClusterPickerProps) {
  return (
    <div className="sheet-root">
      <button type="button" className="drawer-backdrop" aria-label="Sulje kohdevalinta" onClick={onClose} />
      <div className="sheet cluster-sheet" role="dialog" aria-modal="true" aria-labelledby="cluster-title" data-testid="cluster-picker">
        <div className="drawer-handle" aria-hidden="true" />
        <div className="sheet-head">
          <h2 id="cluster-title">Kohteet tässä kohdassa</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Sulje">
            ×
          </button>
        </div>
        <div className="sheet-list">
          {sites.map((site) => {
            const look = siteAppearance(site, entries, now);
            return (
              <button key={site.id} type="button" className="sheet-item" onClick={() => onSelect(site.id)}>
                <span className="dot" style={{ background: look.fill, ["--ring" as string]: look.ring }} />
                <span>
                  <span className="p-name">{site.name}</span>
                  <span className="p-meta">
                    {formatHoursShort(remainingHours(site, entries))}
                    {site.mulchDelivered ? " · kuorikesäkit toimitettu" : " · kuorikesäkit toimittamatta"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
