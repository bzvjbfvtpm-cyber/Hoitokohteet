import { useState } from "react";
import { Drawer } from "./Drawer";
import { round1 } from "../domain/format";
import { DateField } from "./DateField";
import { validateSiteDraft } from "../domain/validation";

export type SiteDraft = {
  mode: "create" | "edit";
  siteId: string;
  name: string;
  address: string;
  district: string;
  latitude: number;
  longitude: number;
  contractHours: string;
  remainingHours: string;
  usedHours: number;
  mulchBags: string;
  mulchDueDate: string;
  mulchDelivered: boolean;
  mulchNotes: string;
};

type SiteEditorProps = {
  draft: SiteDraft;
  districts: string[];
  onChange: (draft: SiteDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  onMove: () => void;
  onDelete?: () => void;
};

function parseDecimal(value: string): number {
  return Number(value.replace(",", ".").trim());
}

export function SiteEditor({ draft, districts, onChange, onSave, onCancel, onMove, onDelete }: SiteEditorProps) {
  const [error, setError] = useState<string | null>(null);

  function updateContract(value: string) {
    const parsed = parseDecimal(value);
    onChange({
      ...draft,
      contractHours: value,
      remainingHours: Number.isFinite(parsed) ? String(round1(parsed - draft.usedHours)) : draft.remainingHours,
    });
  }

  function updateRemaining(value: string) {
    const parsed = parseDecimal(value);
    onChange({
      ...draft,
      remainingHours: value,
      contractHours: Number.isFinite(parsed) ? String(round1(parsed + draft.usedHours)) : draft.contractHours,
    });
  }

  function save() {
    const message = validateSiteDraft({
      name: draft.name,
      address: draft.address,
      contractHours: parseDecimal(draft.contractHours),
      latitude: draft.latitude,
      longitude: draft.longitude,
    });
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    onSave();
  }

  return (
    <div className="drawer-slot">
      <Drawer labelledBy="editor-title" testId="site-editor" onClose={onCancel}>
        <h2 id="editor-title">{draft.mode === "create" ? "Uusi hoitokohde" : "Muokkaa kohdetta"}</h2>
        <p className="field-hint">
          {draft.latitude.toFixed(5)}, {draft.longitude.toFixed(5)}
        </p>
        <button type="button" className="btn-ghost" onClick={onMove}>
          Siirrä kartalla
        </button>

        <label className="lbl" htmlFor="site-name">
          Nimi
        </label>
        <input id="site-name" value={draft.name} onChange={(event) => onChange({ ...draft, name: event.target.value })} />

        <label className="lbl" htmlFor="site-address">
          Osoite
        </label>
        <input
          id="site-address"
          value={draft.address}
          onChange={(event) => onChange({ ...draft, address: event.target.value })}
        />

        <label className="lbl" htmlFor="site-district">
          Kaupunginosa
        </label>
        <input
          id="site-district"
          list="districts"
          value={draft.district}
          onChange={(event) => onChange({ ...draft, district: event.target.value })}
        />
        <datalist id="districts">
          {districts.map((district) => (
            <option key={district} value={district} />
          ))}
        </datalist>

        <label className="lbl" htmlFor="contract-hours">
          Sopimustunnit
        </label>
        <input
          id="contract-hours"
          type="number"
          min={0.5}
          step={0.5}
          value={draft.contractHours}
          onChange={(event) => updateContract(event.target.value)}
        />
        <label className="lbl" htmlFor="remaining-hours">
          Jäljellä
        </label>
        <input
          id="remaining-hours"
          type="number"
          step={0.5}
          value={draft.remainingHours}
          onChange={(event) => updateRemaining(event.target.value)}
        />
        <p className="field-hint">
          Kirjatut tunnit {draft.usedHours} h pysyvät. Jäljellä lasketaan sopimustunneista.
        </p>

        <label className="lbl" htmlFor="editor-bags">
          Kuorikesäkit, kpl
        </label>
        <input
          id="editor-bags"
          type="number"
          min={0}
          max={99}
          step={1}
          value={draft.mulchBags}
          onChange={(event) => onChange({ ...draft, mulchBags: event.target.value })}
        />
        <label className="lbl" htmlFor="editor-due">
          Mihin mennessä
        </label>
        <DateField
          id="editor-due"
          value={draft.mulchDueDate}
          onChange={(value) => onChange({ ...draft, mulchDueDate: value })}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={draft.mulchDelivered}
            onChange={(event) => onChange({ ...draft, mulchDelivered: event.target.checked })}
          />
          Kuorikesäkit toimitettu
        </label>
        <label className="lbl" htmlFor="editor-notes">
          Muistiinpanot
        </label>
        <textarea
          id="editor-notes"
          value={draft.mulchNotes}
          maxLength={280}
          onChange={(event) => onChange({ ...draft, mulchNotes: event.target.value })}
        />

        {error && (
          <div className="confirm is-error" role="alert">
            {error}
          </div>
        )}
        <button type="button" className="btn-save" onClick={save}>
          Tallenna kohde
        </button>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Peruuta
        </button>
        {onDelete && (
          <button type="button" className="btn-danger" onClick={onDelete}>
            Poista kohde
          </button>
        )}
      </Drawer>
    </div>
  );
}
