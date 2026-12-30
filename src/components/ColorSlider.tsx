import { useEffect, useRef, useState } from "react";
import { bandLabel, spectrumColor, spectrumGradientCss } from "../domain/color";
import { formatDaysAgo } from "../domain/format";

type ColorSliderProps = {
  manual: number | null;
  autoPosition: number;
  days: number | null;
  ring: string;
  onChange: (value: number) => void;
  onReset: () => void;
};

export function ColorSlider({ manual, autoPosition, days, ring, onChange, onReset }: ColorSliderProps) {
  const committed = manual ?? autoPosition;
  const [draft, setDraft] = useState(committed);
  const dragging = useRef(false);
  const saveTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!dragging.current) setDraft(committed);
  }, [committed]);

  useEffect(() => () => {
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
  }, []);

  const position = draft;
  const fill = spectrumColor(position);

  function commit(raw: string) {
    dragging.current = false;
    const next = Number(raw) / 100;
    setDraft(next);
    onChange(next);
  }

  function preview(raw: string) {
    dragging.current = true;
    const next = Number(raw) / 100;
    setDraft(next);
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      dragging.current = false;
      onChange(next);
    }, 200);
  }

  return (
    <section className="color-card" aria-labelledby="color-heading">
      <div className="color-head">
        <div>
          <h3 id="color-heading">Ympyrän väri</h3>
          <p>Säädä, jos kohde kaipaa käyntiä tai voi odottaa. Tämä ei kirjaa tunteja.</p>
        </div>
        <div className="swatch" style={{ background: fill, boxShadow: `inset 0 0 0 3px #fff, 0 0 0 7px ${ring}` }}>
          {manual !== null && (
            <span title="Väri säädetty käsin" aria-label="Väri säädetty käsin">
              !
            </span>
          )}
        </div>
      </div>
      {manual !== null ? (
        <p className="override-flag">
          ! valittu väri käytössä. Automaattinen olisi {formatDaysAgo(days).toLowerCase()}, {bandLabel(days)}.
        </p>
      ) : (
        <p className="auto-flag">
          Automaattinen väri: {formatDaysAgo(days).toLowerCase()}, {bandLabel(days)}.
        </p>
      )}
      <input
        className="color-slider"
        data-testid="color-slider"
        type="range"
        min={0}
        max={100}
        step={1}
        value={Math.round(position * 100)}
        aria-valuetext={manual !== null ? "Käsin valittu väri" : "Automaattinen väri"}
        aria-label="Ympyrän väri. Vasemmalla punainen, kaipaa käyntiä. Oikealla vihreä, kunnossa."
        style={{ background: spectrumGradientCss("recovery"), ["--thumb" as string]: fill }}
        onPointerDown={() => {
          dragging.current = true;
        }}
        onChange={(event) => preview(event.target.value)}
        onInput={(event) => preview(event.currentTarget.value)}
        onPointerUp={(event) => commit(event.currentTarget.value)}
        onPointerCancel={(event) => commit(event.currentTarget.value)}
        onMouseUp={(event) => commit(event.currentTarget.value)}
        onTouchEnd={(event) => commit(event.currentTarget.value)}
        onKeyUp={(event) => commit(event.currentTarget.value)}
        onBlur={(event) => {
          if (dragging.current) commit(event.currentTarget.value);
        }}
      />
      <div className="slider-labels">
        <span>Kaipaa käyntiä</span>
        <span>Kunnossa</span>
      </div>
      <button
        type="button"
        className="btn-ghost"
        data-testid="reset-color"
        onClick={onReset}
        disabled={manual === null}
      >
        Palauta automaattinen väri
      </button>
    </section>
  );
}
