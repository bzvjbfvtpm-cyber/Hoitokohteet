import type { SessionWorker } from "../data/api";

type HeaderProps = {
  worker: SessionWorker | null;
  admin: boolean;
  onOpenList: () => void;
  onAdd: () => void;
  onAdmin: () => void;
};

export function Header({ worker, admin, onOpenList, onAdd, onAdmin }: HeaderProps) {
  const title = worker ? `Hei, ${worker.firstName}` : "Hoitokohteet";
  const subtitle = worker ? "Hoitokohteet" : "Tampereen Viherrakennus";

  return (
    <header className="topbar">
      <div className="header-card">
        <div className="brand-row">
          <img className="logo" src="/logo.svg" alt="Tampereen Viherrakennus Oy" />
          <div className="brand-text">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          <div className="header-actions">
            <button type="button" className="text-btn" onClick={onOpenList}>
              Kohteet
            </button>
            {admin ? (
              <>
                <button type="button" className="text-btn" onClick={onAdmin}>
                  Työntekijät
                </button>
                <button type="button" className="text-btn" onClick={onAdd}>
                  Lisää
                </button>
              </>
            ) : null}
          </div>
        </div>
        <p className="example-line">
          <span className="source-pill">Hoitokohteet kartalla</span>
        </p>
      </div>
    </header>
  );
}
