import { useEffect, useRef, useState, type FormEvent } from "react";
import { cx } from "../cx";
import { clampHours, formatFullDate, formatHoursDecimal, formatHoursShort, formatHoursWords, isoDate } from "../domain/format";
import { DateField } from "./DateField";
import { QUICK_HOURS, WORK_TYPES, type TimeEntry } from "../domain/types";
import { validateTimeEntry } from "../domain/validation";
import type { SessionWorker } from "../data/api";

export type TimeEntryDraft = {
  workerId: string;
  date: string;
  workType: string;
  hours: number;
  lunch: boolean;
  description: string;
};

type TimeEntryFormProps = {
  worker: SessionWorker | null;
  adminWorkers: SessionWorker[];
  remaining: number;
  siteName: string;
  editing: TimeEntry | null;
  onSubmit: (draft: TimeEntryDraft) => void;
  onCancelEdit: () => void;
};

export function TimeEntryForm({
  worker,
  adminWorkers,
  remaining,
  siteName,
  editing,
  onSubmit,
  onCancelEdit,
}: TimeEntryFormProps) {
  const locked = worker !== null;
  const [selectedWorker, setSelectedWorker] = useState(worker?.id ?? editing?.workerId ?? "");
  const [date, setDate] = useState(() => editing?.date ?? isoDate(new Date()));
  const [workType, setWorkType] = useState(editing?.workType ?? "");
  const [hours, setHours] = useState(editing?.hours ?? 2);
  const [lunch, setLunch] = useState(editing?.lunch ?? false);
  const [description, setDescription] = useState(editing?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [invalidDescription, setInvalidDescription] = useState(false);
  const noticeTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
  }, []);

  useEffect(() => {
    if (!editing) return;
    setSelectedWorker(editing.workerId);
    setDate(editing.date);
    setWorkType(editing.workType);
    setHours(editing.hours);
    setLunch(editing.lunch);
    setDescription(editing.description);
  }, [editing]);

  const nextRemaining = Math.round((remaining - hours + (editing?.hours ?? 0)) * 10) / 10;
  const chosen = locked ? worker : adminWorkers.find((person) => person.id === selectedWorker) ?? null;

  function submit(event: FormEvent) {
    event.preventDefault();
    const workerId = worker ? worker.id : selectedWorker;
    const message = validateTimeEntry({
      workerId: workerId || null,
      workType,
      date,
      hours,
      description,
    });
    if (message) {
      setNotice(null);
      setError(message);
      setInvalidDescription(!description.trim());
      const invalidId = !workerId ? "tekija" : !workType ? "tyolaji" : !description.trim() ? "kuvaus" : "pvm";
      document.getElementById(invalidId)?.scrollIntoView({ block: "center" });
      if (!description.trim()) document.getElementById("kuvaus")?.focus();
      return;
    }
    onSubmit({ workerId, date, workType, hours, lunch, description: description.trim() });
    if (!editing) {
      setNotice(
        `Tallennettu: ${formatFullDate(date)}, ${siteName}, ${workType}, ${formatHoursWords(hours)}${lunch ? ", lounastauko 30 min" : ""}. Jäljellä ${formatHoursShort(nextRemaining)}.`,
      );
      setWorkType("");
      setLunch(false);
      setDescription("");
    }
    setError(null);
    setInvalidDescription(false);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 5000);
  }

  return (
    <form className="entry-form" onSubmit={submit} autoComplete="off" noValidate>
      <h3>{editing ? "Muokkaa kirjausta" : "Tuntikirjaus"}</h3>
      {locked ? (
        <p className="field-hint" data-testid="locked-worker">
          Kirjaat tunnit nimellä {worker.name}.
        </p>
      ) : (
        <fieldset className="block" id="tekija">
          <legend>Kirjaus henkilölle</legend>
          <div className="choice-grid" role="group" aria-label="Kirjaus henkilölle">
            {adminWorkers.map((person) => (
              <button
                key={person.id}
                type="button"
                className="choice"
                aria-pressed={selectedWorker === person.id}
                onClick={() => {
                  setSelectedWorker(person.id);
                  if (error) setError(null);
                }}
              >
                {person.firstName}
              </button>
            ))}
          </div>
          {chosen ? <p className="field-hint">{chosen.name}</p> : null}
        </fieldset>
      )}

      <div className="block" id="pvm">
        <label className="lbl" htmlFor="pvm-input">
          Päivä
        </label>
        <DateField id="pvm-input" value={date} required onChange={setDate} />
      </div>

      <fieldset className="block" id="tyolaji">
        <legend>Työlaji</legend>
        <div className="choice-grid" role="group" aria-label="Työlaji">
          {WORK_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              className="choice"
              aria-pressed={workType === type}
              onClick={() => {
                setWorkType(type);
                if (error) setError(null);
              }}
            >
              {type}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="block">
        <legend>Tunnit</legend>
        <div className="choice-grid hours-grid">
          {QUICK_HOURS.map((value) => (
            <button
              key={value}
              type="button"
              className="choice"
              aria-pressed={hours === value}
              onClick={() => setHours(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <div className="stepper">
          <button
            type="button"
            className="btn-step"
            aria-label="Vähennä 30 minuuttia"
            onClick={() => setHours((current) => clampHours(current - 0.5))}
          >
            −
          </button>
          <div className="hours-display" aria-live="polite">
            {formatHoursWords(hours)}
          </div>
          <button
            type="button"
            className="btn-step"
            aria-label="Lisää 30 minuuttia"
            onClick={() => setHours((current) => clampHours(current + 0.5))}
          >
            +
          </button>
        </div>
        <p className="hours-alt">{formatHoursDecimal(hours)}</p>
        <p className={cx("hours-effect", nextRemaining < 0 && "is-over")}>
          {nextRemaining < 0
            ? `Sopimus ylittyy ${formatHoursShort(Math.abs(nextRemaining))}.`
            : `Jäljelle jää ${formatHoursShort(nextRemaining)}.`}
        </p>
      </fieldset>

      <label className="check">
        <input type="checkbox" checked={lunch} onChange={(event) => setLunch(event.target.checked)} />
        Lounastauko 30 min
      </label>

      <div className="block">
        <label className="lbl" htmlFor="kuvaus">
          Kuvaus
        </label>
        <input
          id="kuvaus"
          data-testid="description"
          type="text"
          maxLength={160}
          placeholder="Mitä tehtiin?"
          value={description}
          required
          aria-invalid={invalidDescription}
          className={cx(invalidDescription && "is-invalid")}
          onChange={(event) => {
            setDescription(event.target.value);
            if (event.target.value.trim()) setInvalidDescription(false);
          }}
        />
      </div>

      {error && (
        <div className="confirm is-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="confirm" role="status">
          {notice}
        </div>
      )}
      <button type="submit" className="btn-save" data-testid="save-hours">
        {editing ? "Tallenna muutos" : "Tallenna tunnit"}
      </button>
      {editing ? (
        <button type="button" className="btn-ghost" onClick={onCancelEdit}>
          Peruuta muokkaus
        </button>
      ) : null}
    </form>
  );
}
