import { useState } from "react";
import { ColorSlider } from "./ColorSlider";
import { Drawer } from "./Drawer";
import { TimeEntryForm, type TimeEntryDraft } from "./TimeEntryForm";
import { spectrumPosition } from "../domain/color";
import {
  formatDaysAgo,
  formatDuePhrase,
  formatEasoftHours,
  formatEuro,
  formatFullDate,
  formatHoursDecimal,
  formatHoursShort,
} from "../domain/format";
import { daysSinceLastVisit, entriesForSite, remainingHours, siteAppearance } from "../domain/metrics";
import type { Site, TimeEntry } from "../domain/types";
import type { SessionWorker } from "../data/api";
import { cx } from "../cx";

type SiteDrawerProps = {
  site: Site;
  entries: TimeEntry[];
  now: Date;
  worker: SessionWorker | null;
  adminWorkers: SessionWorker[];
  canManageSite: boolean;
  onClose: () => void;
  onSubmit: (draft: TimeEntryDraft) => void;
  onDeleteEntry: (entryId: string) => void;
  onEditEntry: (entry: TimeEntry) => void;
  editing: TimeEntry | null;
  onCancelEdit: () => void;
  onColor: (value: number) => void;
  onResetColor: () => void;
  onToggleMulch: (delivered: boolean) => void;
  onEdit: () => void;
};

export function SiteDrawer({
  site,
  entries,
  now,
  worker,
  adminWorkers,
  canManageSite,
  onClose,
  onSubmit,
  onDeleteEntry,
  onEditEntry,
  editing,
  onCancelEdit,
  onColor,
  onResetColor,
  onToggleMulch,
  onEdit,
}: SiteDrawerProps) {
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const ownOnly = worker !== null;
  const siteEntries = entriesForSite(entries, site.id);
  const remaining = remainingHours(site, entries);
  const look = siteAppearance(site, entries, now);
  const days = daysSinceLastVisit(site, entries, now);
  const billedDiffers =
    site.billedHours2026 !== null &&
    site.loggedHours2026 !== null &&
    Math.abs(site.billedHours2026 - site.loggedHours2026) > 0.001;
  const yearTotalHigher =
    site.billedOctDecAlv0 !== null &&
    site.billed2026TotalAlv0 !== null &&
    site.billed2026TotalAlv0 - site.billedOctDecAlv0 > 0.001;

  return (
    <div className="drawer-slot">
      <Drawer labelledBy="site-title" testId="site-drawer" onClose={onClose}>
        <p className="site-district">{site.district}</p>
        {site.orderNumber ? <p className="order-number">Tilaus #{site.orderNumber}</p> : null}
        <h2 id="site-title" data-testid="site-name">
          {site.name}
        </h2>
        <p className="site-address">{site.address}</p>
        {site.billedHours2026 !== null || site.billedOctDecAlv0 !== null || site.lastLoggedDate ? (
          <section className="easoft-meta" data-testid="easoft-meta">
            {site.billedHours2026 !== null ? (
              <p>Kauden 2026 laskutetut tunnit (Easoft): {formatEasoftHours(site.billedHours2026)}</p>
            ) : null}
            {billedDiffers && site.loggedHours2026 !== null ? (
              <p>Kirjatut tunnit 2026: {formatEasoftHours(site.loggedHours2026)}</p>
            ) : null}
            {site.billedOctDecAlv0 !== null ? (
              <p>Laskutettu loka–joulu 2026 (alv 0 %): {formatEuro(site.billedOctDecAlv0)}</p>
            ) : null}
            {yearTotalHigher && site.billed2026TotalAlv0 !== null ? (
              <p>Laskutettu koko vuosi 2026 (alv 0 %): {formatEuro(site.billed2026TotalAlv0)}</p>
            ) : null}
            {site.lastLoggedDate ? <p>Viimeisin kirjaus (Easoft): {site.lastLoggedDate}</p> : null}
            {site.geocodeNote ? <p className="geocode-note">{site.geocodeNote}</p> : null}
          </section>
        ) : null}

        <div className="stat-grid">
          <div className="stat">
            <span className="stat-kicker">Jäljellä</span>
            <strong className={cx(remaining < 0 && "is-over")} data-testid="remaining">
              {formatHoursShort(remaining)}
            </strong>
            <span>sopimus {formatHoursShort(site.contractHours)}</span>
          </div>
          <div className="stat">
            <span className="stat-kicker">Viimeisin käynti</span>
            <strong>{formatDaysAgo(days)}</strong>
            <span>{look.manual ? "väri valittu käsin" : look.band === "red" ? "kaipaa huomiota" : "automaattinen väri"}</span>
          </div>
        </div>

        <section className="mulch-row">
          <div>
            <span className="lbl">Kuorikesäkit</span>
            <strong>
              {site.mulchBags > 0 ? `${site.mulchBags} kpl · ` : ""}
              {site.mulchDelivered ? "toimitettu" : "toimittamatta"}
            </strong>
            {site.mulchDueDate ? <span>{formatDuePhrase(site.mulchDueDate, now)}</span> : null}
          </div>
          <button
            type="button"
            className={site.mulchDelivered ? "btn-undo" : "btn-deliver"}
            data-testid="mulch-toggle"
            onClick={() => onToggleMulch(!site.mulchDelivered)}
          >
            {site.mulchDelivered ? "Peru toimitus" : "Merkitse toimitetuksi"}
          </button>
        </section>

        <ColorSlider
          manual={site.manualColor}
          autoPosition={spectrumPosition(days)}
          days={days}
          ring={look.ring}
          onChange={onColor}
          onReset={onResetColor}
        />

        <TimeEntryForm
          key={`${site.id}-${editing?.id ?? "new"}`}
          worker={worker}
          adminWorkers={adminWorkers}
          remaining={remaining}
          siteName={site.name}
          editing={editing}
          onSubmit={onSubmit}
          onCancelEdit={onCancelEdit}
        />

        <section className="entries-block">
          <h3>Kirjatut tunnit</h3>
          {siteEntries.length === 0 ? (
            <p className="empty">Ei kirjauksia.</p>
          ) : (
            <ul className="entry-list" data-testid="entries">
              {siteEntries.map((entry) => (
                <li key={entry.id}>
                  <div className="entry-top">
                    <strong>{formatFullDate(entry.date)}</strong>
                    <span>{formatHoursDecimal(entry.hours)}</span>
                  </div>
                  <p>
                    {entry.workerName} · {entry.workType}
                    {entry.lunch ? " · lounas 30 min" : ""}
                  </p>
                  <p className="entry-desc">{entry.description}</p>
                  {!ownOnly || entry.workerId === worker?.id ? (
                    pendingDelete === entry.id ? (
                      <button type="button" className="link-danger" onClick={() => onDeleteEntry(entry.id)}>
                        Vahvista poisto
                      </button>
                    ) : (
                      <div className="entry-actions">
                        <button type="button" className="link-quiet" onClick={() => onEditEntry(entry)}>
                          Muokkaa kirjausta
                        </button>
                        <button type="button" className="link-quiet" onClick={() => setPendingDelete(entry.id)}>
                          Poista kirjaus
                        </button>
                      </div>
                    )
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        {canManageSite ? (
          <button type="button" className="btn-ghost" onClick={onEdit}>
            Muokkaa kohdetta
          </button>
        ) : null}
      </Drawer>
    </div>
  );
}
