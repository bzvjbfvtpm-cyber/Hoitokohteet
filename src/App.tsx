"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { AdminPanel } from "./components/AdminPanel";
import { DriverApp } from "./components/DriverApp";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { Header } from "./components/Header";
import { Legend } from "./components/Legend";
import { ClusterPicker } from "./components/ClusterPicker";
import type { MapFocus } from "./components/MapCanvas";
import { SiteDrawer } from "./components/SiteDrawer";
import { SiteEditor, type SiteDraft } from "./components/SiteEditor";
import { SiteList } from "./components/SiteList";
import { type TimeEntryDraft } from "./components/TimeEntryForm";
import { cx } from "./cx";
import {
  createSite,
  importLocalHistory,
  loadSession,
  loadState,
  patchEntry,
  patchSite,
  removeUnloadPhoto,
  saveUnloadPhoto,
  removeEntry,
  removeSite,
  resetSites,
  saveEntry,
  type AdminEmployee,
  type Session,
  type SessionWorker,
} from "./data/api";
import { createId, round1 } from "./domain/format";
import { remainingHours, usedHours } from "./domain/metrics";
import { currentWorkerToken } from "./domain/routing";
import type { AppState, Site, TimeEntry } from "./domain/types";

const MapCanvas = dynamic(() => import("./components/MapCanvas").then((mod) => mod.MapCanvas), { ssr: false });

type Panel =
  | { kind: "closed" }
  | { kind: "list" }
  | { kind: "admin" }
  | { kind: "site"; siteId: string }
  | { kind: "cluster"; siteIds: string[] };

type ConfirmRequest = {
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
};

function draftFromSite(site: Site, entries: AppState["entries"]): SiteDraft {
  return {
    mode: "edit",
    siteId: site.id,
    name: site.name,
    address: site.address,
    district: site.district,
    latitude: site.latitude,
    longitude: site.longitude,
    contractHours: String(site.contractHours),
    remainingHours: String(remainingHours(site, entries)),
    usedHours: usedHours(entries, site.id),
    mulchBags: String(site.mulchBags),
    mulchDueDate: site.mulchDueDate,
    mulchDelivered: site.mulchDelivered,
    mulchNotes: site.mulchNotes,
  };
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [denied, setDenied] = useState<string | null>(null);
  const [state, setState] = useState<AppState | null>(null);
  const [panel, setPanel] = useState<Panel>({ kind: "closed" });
  const [draft, setDraft] = useState<SiteDraft | null>(null);
  const [placing, setPlacing] = useState(false);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [fitToken, setFitToken] = useState(0);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [editing, setEditing] = useState<TimeEntry | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [actionError, setActionError] = useState<string | null>(null);

  const admin = session?.role === "admin";
  const worker: SessionWorker | null = session?.role === "employee" ? session.worker : null;
  const adminWorkers = session?.role === "admin" ? session.employees : [];

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!currentWorkerToken()) {
        if (!cancelled) setDenied("Sisältö aukeaa henkilökohtaisella linkillä.");
        return;
      }
      try {
        const nextSession = await loadSession();
        if (cancelled) return;
        setSession(nextSession);
        if (nextSession.role === "driver") {
          if (!cancelled) setState({ version: 4, sites: [], entries: [], preferredWorkerId: null });
          return;
        }
        let nextState = await loadState();
        if (nextSession.role === "admin" && nextState.entries.length === 0) {
          const imported = await importLocalHistory();
          if (imported) nextState = imported;
        }
        if (!cancelled) setState(nextState);
      } catch (error) {
        if (!cancelled) setDenied(error instanceof Error ? error.message : "Ei käyttöoikeutta.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!session || session.role === "driver") return;
    const timer = window.setInterval(() => {
      void loadState()
        .then((next) => setState(next))
        .catch(() => undefined);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [session]);

  useEffect(() => {
    document.title = "Hoitokohteet — Tampereen Viherrakennus";
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (confirm) {
        setConfirm(null);
        return;
      }
      if (placing) {
        setPlacing(false);
        return;
      }
      if (draft) {
        setDraft(null);
        return;
      }
      if (panel.kind !== "closed") setPanel({ kind: "closed" });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirm, placing, draft, panel.kind]);

  const activeSite =
    state && panel.kind === "site" ? (state.sites.find((site) => site.id === panel.siteId) ?? null) : null;

  useEffect(() => {
    if (panel.kind === "site" && state && !activeSite) {
      setPanel({ kind: "closed" });
    }
  }, [panel, state, activeSite]);

  if (denied) {
    return (
      <div className="boot">
        <img src="/logo.svg" alt="" />
        <p data-testid="access-denied">
          {denied === "Linkki ei ole voimassa." || denied === "Liian monta yritystä. Odota hetki."
            ? denied
            : "Sisältö aukeaa henkilökohtaisella linkillä."}
        </p>
      </div>
    );
  }

  if (session?.role === "driver") {
    return <DriverApp />;
  }

  if (!state || !session) {
    return (
      <div className="boot">
        <img src="/logo.svg" alt="" />
        <p>Ladataan hoitokohteita…</p>
      </div>
    );
  }

  const editorOpen = Boolean(draft && !placing);
  const hasPanel = editorOpen || panel.kind === "site";
  const selectedId = panel.kind === "site" ? panel.siteId : draft?.mode === "edit" ? draft.siteId : null;

  function openSite(siteId: string) {
    if (placing || draft) return;
    setEditing(null);
    setPanel({ kind: "site", siteId });
  }

  function startAdd() {
    if (!admin) return;
    if (placing && !draft) {
      setPlacing(false);
      return;
    }
    if (draft && (draft.name.trim() || draft.address.trim())) return;
    setDraft(null);
    setPanel({ kind: "closed" });
    setPlacing(true);
  }

  function place(latitude: number, longitude: number) {
    setPlacing(false);
    if (draft) {
      setDraft({ ...draft, latitude, longitude });
      return;
    }
    setDraft({
      mode: "create",
      siteId: createId("kohde"),
      name: "",
      address: "",
      district: "",
      latitude,
      longitude,
      contractHours: "40",
      remainingHours: "40",
      usedHours: 0,
      mulchBags: "0",
      mulchDueDate: "",
      mulchDelivered: false,
      mulchNotes: "",
    });
    setPanel({ kind: "closed" });
  }

  async function saveDraft() {
    if (!draft || !state || !admin) return;
    const contract = Number(draft.contractHours.replace(",", "."));
    const bags = Number(draft.mulchBags.replace(",", "."));
    const existing = state.sites.find((site) => site.id === draft.siteId);
    const site: Site = {
      id: draft.siteId,
      name: draft.name.trim(),
      address: draft.address.trim(),
      district: draft.district.trim(),
      latitude: draft.latitude,
      longitude: draft.longitude,
      contractHours: round1(contract),
      manualColor: existing?.manualColor ?? null,
      mulchBags: Number.isFinite(bags) ? Math.max(0, Math.round(bags)) : 0,
      mulchDueDate: draft.mulchDueDate,
      mulchDelivered: draft.mulchDelivered,
      mulchDeliveredBags: existing?.mulchDeliveredBags ?? null,
      mulchDeliveredDate: existing?.mulchDeliveredDate ?? "",
      mulchNotes: draft.mulchNotes.trim(),
      unloadPhoto: existing?.unloadPhoto ?? false,
      unloadCircle: existing?.unloadCircle ?? null,
      orderNumber: existing?.orderNumber ?? "",
      billedHours2026: existing?.billedHours2026 ?? null,
      loggedHours2026: existing?.loggedHours2026 ?? null,
      billedOctDecAlv0: existing?.billedOctDecAlv0 ?? null,
      billed2026TotalAlv0: existing?.billed2026TotalAlv0 ?? null,
      lastLoggedDate: existing?.lastLoggedDate ?? "",
      geocodeNote: existing?.geocodeNote ?? "",
    };
    try {
      setState(existing ? await patchSite(site) : await createSite(site));
      setDraft(null);
      setPlacing(false);
      setPanel({ kind: "site", siteId: site.id });
      setFocus({ latitude: site.latitude, longitude: site.longitude, token: Date.now() });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Tallennus epäonnistui.");
    }
  }

  async function submitEntry(siteId: string, entry: TimeEntryDraft) {
    try {
      if (editing) {
        setState(await patchEntry({ id: editing.id, ...entry }));
        setEditing(null);
      } else {
        setState(await saveEntry({ siteId, ...entry }));
      }
      setActionError(null);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Tallennus epäonnistui.");
    }
  }

  function askReset() {
    setConfirm({
      title: "Palauta kohteet?",
      body: "Kirjaukset, käsin valitut värit, säkkitoimitukset ja kohteiden muokkaukset poistuvat yhteisestä näkymästä.",
      confirmLabel: "Palauta kohteet",
      danger: true,
      onConfirm: () => {
        void resetSites().then((next) => {
          setState(next);
          setPanel({ kind: "closed" });
          setDraft(null);
          setPlacing(false);
          setFitToken((token) => token + 1);
          setConfirm(null);
        });
      },
    });
  }

  function askDelete(site: Site) {
    setConfirm({
      title: "Poistetaanko kohde?",
      body: `${site.name} ja sen kirjaukset poistuvat yhteisestä näkymästä.`,
      confirmLabel: "Poista kohde",
      danger: true,
      onConfirm: () => {
        void removeSite(site.id).then((next) => {
          setState(next);
          setDraft(null);
          setPanel({ kind: "closed" });
          setConfirm(null);
        });
      },
    });
  }

  function setEmployees(employees: AdminEmployee[]) {
    setSession((current) =>
      current?.role === "admin"
        ? { ...current, employees }
        : { role: "admin", employees, adminLinkReady: true, issuedAdminToken: null, driverLinkReady: false },
    );
  }

  const districts = state
    ? [...new Set(state.sites.map((site) => site.district).filter((district) => district.trim() !== ""))].sort((a, b) =>
        a.localeCompare(b, "fi"),
      )
    : [];

  return (
    <div className="app-shell">
      <Header
        worker={worker}
        admin={admin}
        onOpenList={() => {
          if (draft && (draft.name.trim() || draft.address.trim())) return;
          setDraft(null);
          setPlacing(false);
          setPanel({ kind: "list" });
        }}
        onAdd={startAdd}
        onAdmin={() => setPanel({ kind: "admin" })}
      />
      {actionError ? (
        <p className="confirm is-error action-error" role="alert">
          {actionError}
        </p>
      ) : null}
      <div className={cx("map-stage", hasPanel && "has-panel")}>
        <div className="map-frame">
          <MapCanvas
            sites={state.sites}
            entries={state.entries}
            selectedId={selectedId}
            placing={placing}
            now={now}
            focus={focus}
            fitToken={fitToken}
            draftPoint={draft?.mode === "create" ? { latitude: draft.latitude, longitude: draft.longitude } : null}
            onSelect={openSite}
            onPickCluster={(siteIds) => setPanel({ kind: "cluster", siteIds })}
            onPlace={place}
          />
          <Legend />
          {placing && (
            <div className="place-banner" role="status">
              <p>
                {draft
                  ? "Napauta karttaa siirtääksesi kohdetta."
                  : "Napauta karttaa kohtaan, johon uusi kohde tulee."}
              </p>
              <button type="button" onClick={() => setPlacing(false)}>
                Peruuta
              </button>
            </div>
          )}
        </div>

        {draft && !placing ? (
          <SiteEditor
            draft={draft}
            districts={districts}
            onChange={setDraft}
            onSave={() => void saveDraft()}
            onCancel={() => {
              setDraft(null);
              setPlacing(false);
            }}
            onMove={() => setPlacing(true)}
            onDelete={draft.mode === "edit" ? () => {
              const site = state.sites.find((item) => item.id === draft.siteId);
              if (site) askDelete(site);
            } : undefined}
          />
        ) : panel.kind === "site" && activeSite ? (
          <SiteDrawer
            site={activeSite}
            entries={state.entries}
            now={now}
            worker={worker}
            adminWorkers={adminWorkers}
            canManageSite={admin}
            editing={editing}
            onClose={() => {
              setEditing(null);
              setPanel({ kind: "closed" });
            }}
            onSubmit={(entry) => void submitEntry(activeSite.id, entry)}
            onDeleteEntry={(entryId) => {
              void removeEntry(entryId).then(setState).catch((error: unknown) => {
                setActionError(error instanceof Error ? error.message : "Poisto epäonnistui.");
              });
            }}
            onEditEntry={setEditing}
            onCancelEdit={() => setEditing(null)}
            onColor={(value) => {
              void patchSite({ id: activeSite.id, manualColor: value }).then(setState);
            }}
            onResetColor={() => {
              void patchSite({ id: activeSite.id, manualColor: null }).then(setState);
            }}
            onMulchBags={(bags) => {
              void patchSite({ id: activeSite.id, mulchBags: bags }).then(setState);
            }}
            onMulchDueDate={(date) => {
              void patchSite({ id: activeSite.id, mulchDueDate: date }).then(setState);
            }}
            onSavePhoto={(imageBase64, circle) => {
              void saveUnloadPhoto(activeSite.id, imageBase64, circle).then(setState).catch((error: unknown) => {
                setActionError(error instanceof Error ? error.message : "Kuvan tallennus epäonnistui.");
              });
            }}
            onRemovePhoto={() => {
              void removeUnloadPhoto(activeSite.id).then(setState).catch((error: unknown) => {
                setActionError(error instanceof Error ? error.message : "Kuvan poisto epäonnistui.");
              });
            }}
            onEdit={() => setDraft(draftFromSite(activeSite, state.entries))}
          />
        ) : null}
      </div>

      {panel.kind === "cluster" && (
        <ClusterPicker
          sites={panel.siteIds
            .map((siteId) => state.sites.find((site) => site.id === siteId))
            .filter((site): site is Site => Boolean(site))}
          entries={state.entries}
          now={now}
          onClose={() => setPanel({ kind: "closed" })}
          onSelect={(siteId) => {
            const site = state.sites.find((item) => item.id === siteId);
            if (site) setFocus({ latitude: site.latitude, longitude: site.longitude, token: Date.now() });
            setPanel({ kind: "site", siteId });
          }}
        />
      )}

      {panel.kind === "list" && (
        <SiteList
          sites={state.sites}
          entries={state.entries}
          now={now}
          admin={admin}
          onClose={() => setPanel({ kind: "closed" })}
          onAdd={startAdd}
          onReset={askReset}
          onSelect={(site) => {
            setFocus({ latitude: site.latitude, longitude: site.longitude, token: Date.now() });
            setPanel({ kind: "site", siteId: site.id });
          }}
        />
      )}

      {panel.kind === "admin" && session.role === "admin" && (
        <AdminPanel
          employees={session.employees}
          issuedAdminToken={session.issuedAdminToken}
          adminLinkReady={session.adminLinkReady}
          driverLinkReady={session.driverLinkReady}
          onChange={setEmployees}
          onClose={() => setPanel({ kind: "closed" })}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          body={confirm.body}
          confirmLabel={confirm.confirmLabel}
          danger={confirm.danger}
          onConfirm={confirm.onConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}
