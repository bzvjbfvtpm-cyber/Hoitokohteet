import { DELIVERED_RING, spectrumGradientCss, UNDELIVERED_RING, urgencyColor } from "../domain/color";

const BANDS = [
  { label: "0–4 pv", days: 2 },
  { label: "5–9 pv", days: 7 },
  { label: "10–14 pv", days: 12 },
  { label: "15+ pv", days: 20 },
];

export function Legend() {
  return (
    <aside className="legend" aria-label="Hoitokohteiden selite">
      <p className="legend-title">Viimeisin käynti</p>
      <div className="legend-bar" style={{ background: spectrumGradientCss("aging") }} />
      <div className="legend-bands">
        {BANDS.map((band) => (
          <span key={band.label}>
            <i style={{ background: urgencyColor(band.days) }} />
            {band.label}
          </span>
        ))}
      </div>
      <div className="legend-rings">
        <span>
          <i className="legend-ring" style={{ borderColor: DELIVERED_RING }} />
          Säkit toimitettu
        </span>
        <span>
          <i className="legend-ring" style={{ borderColor: UNDELIVERED_RING }} />
          Toimittamatta
        </span>
      </div>
      <p className="legend-note">Käsin-merkki tarkoittaa liukusäätimellä valittua väriä.</p>
    </aside>
  );
}
