import { useState } from "react";
import { addEmployee, changeAccess, personalLink, renewAdminLink, renewDriverLink, type AdminEmployee } from "../data/api";

type AdminPanelProps = {
  employees: AdminEmployee[];
  issuedAdminToken: string | null;
  adminLinkReady: boolean;
  driverLinkReady: boolean;
  onChange: (employees: AdminEmployee[]) => void;
  onClose: () => void;
};

export function AdminPanel({
  employees,
  issuedAdminToken,
  adminLinkReady,
  driverLinkReady,
  onChange,
  onClose,
}: AdminPanelProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [issued, setIssued] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(issuedAdminToken);
  const [adminReady, setAdminReady] = useState(adminLinkReady || Boolean(issuedAdminToken));
  const [showAdminLink, setShowAdminLink] = useState(Boolean(issuedAdminToken));
  const [driverToken, setDriverToken] = useState<string | null>(null);
  const [driverReady, setDriverReady] = useState(driverLinkReady);
  const [showDriverLink, setShowDriverLink] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<void>, ok: string) {
    setBusy(true);
    setError(null);
    try {
      await task();
      setNotice(ok);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Toiminto epäonnistui.");
    } finally {
      setBusy(false);
    }
  }

  async function issue(employeeId: string, action: "grant" | "renew", ok: string) {
    await run(async () => {
      const result = await changeAccess(employeeId, action);
      onChange(result.employees);
      if (result.issuedToken) {
        setIssued((current) => ({ ...current, [employeeId]: result.issuedToken ?? "" }));
        setRevealed(employeeId);
      }
    }, ok);
  }

  return (
    <div className="sheet-root">
      <button type="button" className="drawer-backdrop" aria-label="Sulje työntekijät" onClick={onClose} />
      <div className="sheet admin-sheet" role="dialog" aria-modal="true" aria-labelledby="admin-title">
        <div className="drawer-handle" aria-hidden="true" />
        <div className="sheet-head">
          <h2 id="admin-title">Työntekijät</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Sulje">
            ×
          </button>
        </div>
        <p className="admin-lead">
          Pääsy on vain niillä, joilla on voimassa oleva henkilökohtainen linkki. Linkki näytetään, kun pääsy annetaan tai linkki uusitaan. Linkkejä ei lähetetä tästä näkymästä.
        </p>
        <div className="admin-card" data-testid="admin-owner-link">
          <div>
            <strong>Oma admin-linkki</strong>
            <span>
              {adminReady
                ? "Julkisessa sovelluksessa ylläpito aukeaa vain tällä linkillä. Tallenna se ennen näkyvyyden vaihtoa."
                : "Admin-linkkiä ei ole vielä luotu."}
            </span>
          </div>
          <div className="admin-actions">
            {adminToken ? (
              <>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => setShowAdminLink((current) => !current)}
                >
                  {showAdminLink ? "Piilota linkki" : "Näytä linkki"}
                </button>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => {
                    void navigator.clipboard.writeText(personalLink(adminToken)).then(
                      () => setNotice("Admin-linkki kopioitu."),
                      () => setError("Linkin kopiointi epäonnistui."),
                    );
                  }}
                >
                  Kopioi admin-linkki
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="text-btn"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const token = await renewAdminLink();
                  setAdminToken(token);
                  setAdminReady(true);
                  setShowAdminLink(true);
                }, "Admin-linkki uusittu. Vanha admin-linkki ei enää toimi.")
              }
            >
              {adminReady ? "Uusi admin-linkki" : "Luo admin-linkki"}
            </button>
          </div>
          {adminReady && !adminToken ? (
            <p className="admin-link">Kopioitava admin-linkki tulee näkyviin, kun uusit linkin.</p>
          ) : null}
          {showAdminLink && adminToken ? (
            <p className="admin-link" data-testid="admin-link">
              {personalLink(adminToken)}
            </p>
          ) : null}
        </div>
        <div className="admin-card" data-testid="admin-driver-link">
          <div>
            <strong>Kuoriketoimittaja</strong>
            <span>
              {driverReady
                ? "Kuljettajan näkymä aukeaa henkilökohtaisella linkillä."
                : "Kuljettajan linkkiä ei ole vielä luotu."}
            </span>
          </div>
          <div className="admin-actions">
            {driverToken ? (
              <>
                <button type="button" className="text-btn" onClick={() => setShowDriverLink((current) => !current)}>
                  {showDriverLink ? "Piilota linkki" : "Näytä linkki"}
                </button>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => {
                    void navigator.clipboard.writeText(personalLink(driverToken)).then(
                      () => setNotice("Kuljettajan linkki kopioitu."),
                      () => setError("Linkin kopiointi epäonnistui."),
                    );
                  }}
                >
                  Kopioi linkki
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="text-btn"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const token = await renewDriverLink();
                  setDriverToken(token);
                  setDriverReady(true);
                  setShowDriverLink(true);
                }, "Kuljettajan linkki uusittu. Vanha linkki ei enää toimi.")
              }
            >
              {driverReady ? "Uusi kuljettajan linkki" : "Luo kuljettajan linkki"}
            </button>
          </div>
          {showDriverLink && driverToken ? (
            <p className="admin-link" data-testid="driver-link">
              {personalLink(driverToken)}
            </p>
          ) : null}
        </div>
        <form
          className="admin-add"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = name.trim();
            if (!trimmed) {
              setError("Kirjoita työntekijän nimi.");
              return;
            }
            void run(async () => {
              onChange(await addEmployee(trimmed));
              setName("");
            }, "Työntekijä lisätty. Anna pääsy erikseen.");
          }}
        >
          <label className="lbl" htmlFor="employee-name">
            Lisää työntekijä
          </label>
          <input
            id="employee-name"
            value={name}
            placeholder="Nimi"
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className="btn-ghost" disabled={busy}>
            Lisää
          </button>
        </form>
        {error ? <p className="confirm is-error" role="alert">{error}</p> : null}
        {notice ? <p className="confirm" role="status">{notice}</p> : null}
        <ul className="admin-list">
          {employees.map((employee) => {
            const token = issued[employee.id];
            return (
              <li key={employee.id} className="admin-card">
                <div>
                  <strong>{employee.name}</strong>
                  <span>{employee.access ? "Pääsy voimassa" : "Ei pääsyä"}</span>
                </div>
                <div className="admin-actions">
                  {employee.access ? (
                    <>
                      {token ? (
                        <>
                          <button
                            type="button"
                            className="text-btn"
                            onClick={() => setRevealed((current) => (current === employee.id ? null : employee.id))}
                          >
                            {revealed === employee.id ? "Piilota linkki" : "Näytä linkki"}
                          </button>
                          <button
                            type="button"
                            className="text-btn"
                            onClick={() => {
                              void navigator.clipboard.writeText(personalLink(token)).then(
                                () => setNotice(`Linkki kopioitu: ${employee.firstName}`),
                                () => setError("Linkin kopiointi epäonnistui."),
                              );
                            }}
                          >
                            Kopioi linkki
                          </button>
                        </>
                      ) : null}
                      <button
                        type="button"
                        className="text-btn"
                        disabled={busy}
                        onClick={() => void issue(employee.id, "renew", "Linkki uusittu. Vanha linkki ei enää toimi.")}
                      >
                        Uusi linkki
                      </button>
                      <button
                        type="button"
                        className="text-btn"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            const result = await changeAccess(employee.id, "revoke");
                            onChange(result.employees);
                            setIssued((current) => {
                              const next = { ...current };
                              delete next[employee.id];
                              return next;
                            });
                          }, "Pääsy peruttu.")
                        }
                      >
                        Peru pääsy
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="text-btn"
                      disabled={busy}
                      onClick={() => void issue(employee.id, "grant", "Pääsy annettu. Kopioi linkki nyt.")}
                    >
                      Anna pääsy
                    </button>
                  )}
                </div>
                {employee.access && !token ? (
                  <p className="admin-link">Kopioitava linkki tulee näkyviin, kun uusit linkin.</p>
                ) : null}
                {revealed === employee.id && token ? (
                  <p className="admin-link" data-testid={`link-${employee.id}`}>
                    {personalLink(token)}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
