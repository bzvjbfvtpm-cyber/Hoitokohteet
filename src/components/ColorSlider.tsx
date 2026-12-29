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
  const position = manual ?? autoPosition;
  const fill = spectrumColor(position);

  return (
    <section className="color-card" aria-labelledby="color-heading">
      <div className="color-head">
        <div>
          <h3 id="color-heading">Ympyrän väri</h3>
          <p>Säädä, jos kohde kaipaa käyntiä tai voi odottaa. Tämä ei kirjaa tunteja.</p>
        </div>
        <div className="swatch" style={{ background: fill, boxShadow: `inset 0 0 0 3px #fff, 0 0 0 7px ${ring}` }} aria-hidden="true">
          {manual !== null && <span>käsin</span>}
        </div>
      </div>
      {manual !== null ? (
        <p className="override-flag">
          Käsin valittu väri käytössä. Automaattinen olisi {formatDaysAgo(days).toLowerCase()}, {bandLabel(days)}.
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
        onChange={(event) => onChange(Number(event.target.value) / 100)}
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
