import { useState } from "react";
import { resizeImageToJpeg } from "../domain/photo";
import { UnloadPhoto } from "./UnloadPhoto";
import type { UnloadCircle } from "../domain/types";
import { ColorSlider } from "./ColorSlider";
import { Drawer } from "./Drawer";
import { DateField } from "./DateField";
import { TimeEntryForm, type TimeEntryDraft } from "./TimeEntryForm";
import { spectrumPosition } from "../domain/color";
import {
  formatDaysAgo,
  formatFullDate,
  formatHoursDecimal,
  formatHoursShort,
} from "../domain/format";
import { daysSinceLastVisit, entriesForSite, lastVisitDate, remainingHours, siteAppearance, usedHours } from "../domain/metrics";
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
  onMulchBags: (bags: number) => void;
  onMulchDueDate: (date: string) => void;
  onSavePhoto: (imageBase64: string, circle: UnloadCircle | null) => void;
  onRemovePhoto: () => void;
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
  onMulchBags,
  onMulchDueDate,
  onSavePhoto,
  onRemovePhoto,
  onEdit,
}: SiteDrawerProps) {
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [draftCircle, setDraftCircle] = useState<UnloadCircle | null>(site.unloadCircle);
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const ownOnly = worker !== null;
  const siteEntries = entriesForSite(entries, site.id);
  const remaining = remainingHours(site, entries);
  const look = siteAppearance(site, entries, now);
  const days = daysSinceLastVisit(site, entries, now);
  const doneHours = usedHours(entries, site.id);
  const visitDate = lastVisitDate(site, entries);

  return (
    <div className="drawer-slot">
      <Drawer labelledBy="site-title" testId="site-drawer" onClose={onClose}>
        <p className="site-district">{site.district}</p>
        {site.orderNumber ? <p className="order-number">Tilaus #{site.orderNumber}</p> : null}
        <h2 id="site-title" data-testid="site-name">
          {site.name}
        </h2>
        <p className="site-address">{site.address}</p>
        <section className="easoft-meta" data-testid="site-hours-meta">
          <p>Tehdyt tunnit: {formatHoursShort(doneHours)}</p>
          <p>Viimeisin käynti: {visitDate ? formatFullDate(visitDate) : "Ei käyntejä"}</p>
        </section>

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
            <span title={look.manual ? "Väri säädetty käsin" : undefined}>{look.manual ? "väri valittu !" : look.band === "red" ? "kaipaa huomiota" : "automaattinen väri"}</span>
          </div>
        </div>

        <section className="mulch-card" data-testid="mulch-section">
          <span className="lbl">Kuorikesäkit</span>
          <div className="bag-stepper">
            <button
              type="button"
              className="btn-step"
              aria-label="Vähennä säkkejä"
              onClick={() => onMulchBags(Math.max(0, site.mulchBags - 1))}
            >
              −
            </button>
            <div>
              <strong data-testid="mulch-bags">{site.mulchBags} kpl</strong>
              <span>toivottu määrä</span>
            </div>
            <button
              type="button"
              className="btn-step"
              aria-label="Lisää säkkejä"
              onClick={() => onMulchBags(site.mulchBags + 1)}
            >
              +
            </button>
          </div>
          <label className="lbl" htmlFor="mulch-wish-date">
            Toivottu toimitusajankohta
          </label>
          <DateField id="mulch-wish-date" value={site.mulchDueDate} onChange={onMulchDueDate} />
          {site.mulchDueDate ? (
            <button type="button" className="link-quiet" onClick={() => onMulchDueDate("")}>
              Tyhjennä toive
            </button>
          ) : (
            <p className="field-hint">Ei toivetta</p>
          )}
          <p className="mulch-status" data-testid="mulch-status">
            {site.mulchDelivered
              ? `Toimitettu ${site.mulchDeliveredBags ?? site.mulchBags} kpl${
                  site.mulchDeliveredDate ? ` ${formatFullDate(site.mulchDeliveredDate)}` : ""
                }`
              : "Toimittamatta"}
          </p>
          <label className="btn-ghost photo-upload">
            Lataa purkupaikan kuva
            <input
              data-testid="unload-photo-input"
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                void resizeImageToJpeg(file)
                  .then((image) => {
                    setPendingPhoto(image);
                    setDraftCircle(null);
                    setPhotoError(null);
                  })
                  .catch((reason: unknown) => {
                    setPhotoError(reason instanceof Error ? reason.message : "Kuvan lataus epäonnistui.");
                  });
              }}
            />
          </label>
          {photoError ? <p className="confirm is-error">{photoError}</p> : null}
          {pendingPhoto ? (
            <>
              <p className="field-hint">Napauta tai vedä kuvaan ympyrä purkupaikan ympärille.</p>
              <UnloadPhoto
                siteId={site.id}
                src={`data:image/jpeg;base64,${pendingPhoto}`}
                circle={draftCircle}
                editable
                onCircleChange={setDraftCircle}
              />
            </>
          ) : site.unloadPhoto ? (
            <UnloadPhoto siteId={site.id} circle={site.unloadCircle} editable onCircleChange={setDraftCircle} />
          ) : (
            <p className="field-hint">Purkupaikan kuvaa ei ole vielä.</p>
          )}
          {pendingPhoto ? (
            <button
              type="button"
              className="btn-save"
              data-testid="save-unload-photo"
              onClick={() => {
                onSavePhoto(pendingPhoto, draftCircle);
                setPendingPhoto(null);
              }}
            >
              Tallenna purkupaikka
            </button>
          ) : site.unloadPhoto ? (
            <button type="button" className="btn-ghost" onClick={() => onSavePhoto("", draftCircle)}>
              Tallenna ympyrä
            </button>
          ) : null}
          {site.unloadPhoto || pendingPhoto ? (
            <button
              type="button"
              className="link-quiet"
              onClick={() => {
                setPendingPhoto(null);
                setDraftCircle(null);
                if (site.unloadPhoto) onRemovePhoto();
              }}
            >
              Poista purkupaikan kuva
            </button>
          ) : null}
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
                    {entry.arrivalTime && entry.departureTime ? ` · ${entry.arrivalTime}–${entry.departureTime}` : ""}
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
