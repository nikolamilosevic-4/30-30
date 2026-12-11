import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { OnlineRepository } from "./repository";
import { supabase } from "./config";
import {
  ProfileSession,
  composeSave,
  parseProfileBackup,
  type ProfileCollection,
  type ProfileBackup,
} from "../profiles";
import { ProfileEditor, BackupInput } from "../profile-ui";
import { ResearchFilesContext } from "../research-files";
import { avatarPortrait } from "../avatars";
import { type PlayerSummary } from "../academic";
import { clearLoginIntent, readLoginIntent } from "./public-lobby";
import { CompetitiveScore } from "../competitive-score";
import { CommunityBoard } from "../community-ui";
import { exportFile } from "../persistence";
import { useGameTour } from "../tour";
import { Modal } from "../components";
import { readableError } from "../domain";

export function OnlineProfileApp({
  children,
}: {
  children: (
    session: ProfileSession,
    onLeave: () => void,
    onManage: () => void,
  ) => ReactNode;
}) {
  const tour = useGameTour();
  const [repo, setRepo] = useState<OnlineRepository | null>(null),
    [collection, setCollection] = useState<ProfileCollection | null>(null),
    [players, setPlayers] = useState<PlayerSummary[]>([]),
    [session, setSession] = useState<ProfileSession | null>(null),
    [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [restore, setRestore] = useState<ProfileBackup | null>(null),
    [pending, setPending] = useState(false);
  const own = collection?.profiles[0] ?? null;
  const entered = useRef(false);
  useEffect(() => {
    if (!repo || !collection || entered.current) return;
    entered.current = true;
    const intent = readLoginIntent();
    clearLoginIntent();
    const notice = sessionStorage.getItem("road-to-30-login-notice");
    sessionStorage.removeItem("road-to-30-login-notice");
    if (notice) setError(notice);
    if (intent?.kind === "create") {
      if (own)
        setError(
          "This Google account already has a profile. Open or manage it below.",
        );
      else setEditing(true);
    }
    if (intent?.kind === "open" && own) open();
    if (intent?.kind === "board") setBoardInitiallyOpen(true);
  });
  const [boardInitiallyOpen, setBoardInitiallyOpen] = useState(false);
  const tourLobby = !!session && (tour?.step === 1 || tour?.step === 2),
    tourEditor = !!session && tour?.step === 12;
  const refresh = useCallback(async (r: OnlineRepository) => {
    const [c, p, draft] = await Promise.all([
      r.load(),
      r.players(),
      r.pending(),
    ]);
    setCollection(c);
    setPlayers(p);
    setPending(!!draft);
  }, []);
  useEffect(() => {
    let active = true;
    let database: OnlineRepository | null = null;
    void supabase.auth
      .getUser()
      .then(async ({ data, error }) => {
        if (error || !data.user) throw Error("Sign in again.");
        database = await OnlineRepository.open(data.user.id);
        if (!active) {
          database.close();
          return;
        }
        setRepo(database);
        await refresh(database);
      })
      .catch((e) => setError(readableError(e)));
    return () => {
      active = false;
      database?.close();
    };
  }, [refresh]);
  useEffect(() => {
    if (!repo) return;
    const update = () => {
      void (async () => {
        if (!session) await refresh(repo);
        setPlayers(await repo.players());
      })().catch((e) => setError(readableError(e)));
    };
    const unsubscribe = repo.subscribe(update);
    window.addEventListener("focus", update);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", update);
    };
  }, [repo, session, refresh]);
  useEffect(() => {
    if (!session || !tour || !repo) return;
    return tour.onFinish(async (status, origin) => {
      await session.save(
        composeSave(session.shared, session.profile),
        origin ?? session.profile.navigation,
      );
      await session.setOnboarding(status);
      await refresh(repo);
    });
  }, [session, repo, refresh, tour?.onFinish]);
  const files = useMemo(
    () => (session ? session.repository.files(session.profile.id) : null),
    [session],
  );
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  };
  const readBackup = async (file: File) => {
    setRestore(parseProfileBackup(JSON.parse(await file.text())));
  };
  const open = () =>
    void run(async () => {
      if (!repo) return;
      await refresh(repo);
      const c = await repo.load(),
        p = c.profiles[0];
      if (!p) throw Error("Create your profile first.");
      const next = new ProfileSession(repo, p, c.shared);
      if (p.onboarding.status === "pending") {
        await next.setOnboarding("started");
        tour?.begin(p.id, p.navigation);
      }
      setSession(next);
    });
  if (session && files && !tourLobby && !tourEditor)
    return (
      <ResearchFilesContext.Provider value={files}>
        <Fragment key={tour?.returnVersion ?? 0}>
          {children(
            session,
            () => {
              setSession(null);
              void run(() => refresh(repo!));
            },
            () => {
              setSession(null);
              setEditing(true);
              void run(() => refresh(repo!));
            },
          )}
        </Fragment>
      </ResearchFilesContext.Provider>
    );
  return (
    <main className="profiles-screen">
      <header className="profiles-brand">Road to 30/30</header>
      {!collection ? (
        <p role="status">Loading profiles…</p>
      ) : editing || tourEditor ? (
        <ProfileEditor
          profile={tourEditor ? session!.profile : own}
          busy={busy}
          touring={tourEditor}
          storageLocation="your online account"
          publicConsent
          onCancel={() => (tourEditor ? void tour?.go(11) : setEditing(false))}
          onSave={(details) =>
            void run(async () => {
              if (own) {
                const updated = await repo!.edit(
                  tourEditor ? session!.profile : own,
                  details,
                );
                if (tourEditor) session!.profile = updated;
              } else {
                const created = await repo!.create(details);
                const c = await repo!.load();
                const next = new ProfileSession(repo!, created, c.shared);
                await next.setOnboarding("started");
                setSession(next);
                tour?.begin(created.id, created.navigation);
              }
              await refresh(repo!);
              setEditing(false);
            })
          }
          onDelete={(p) =>
            void run(async () => {
              await repo!.remove(p);
              await refresh(repo!);
              setEditing(false);
            })
          }
          onExport={() =>
            void run(async () =>
              exportFile(
                await repo!.backup(),
                "road-to-30-personal-backup.json",
              ),
            )
          }
          onImport={(f) => void run(() => readBackup(f))}
        />
      ) : (
        <section
          className={`profile-selection ${players.length > 10 ? "many-profiles" : ""}`}
          aria-label="Profile selection"
        >
          <h1>Who's studying?</h1>
          <div className="profile-grid">
            {players.map((p) => (
              <div className="profile-entry" key={p.id} data-profile-id={p.id}>
                <button
                  className="profile-tile"
                  disabled={busy || tourLobby || p.id !== repo?.uid}
                  aria-label={`${p.id === repo?.uid ? "Open profile" : "Player"} ${p.name}`}
                  onClick={open}
                >
                  <div className="portrait-frame">
                    <img src={avatarPortrait(p.avatarId)} alt="" />
                  </div>
                  <span className="profile-name">
                    {p.name}
                    {p.id === repo?.uid ? " · You" : ""}
                  </span>
                </button>
                <CompetitiveScore
                  player={p}
                  forceExpanded={tour?.step === 1 && p.id === tour.owner}
                />
              </div>
            ))}
            {!own && (
              <button
                className="profile-tile add-profile"
                disabled={busy}
                onClick={() => setEditing(true)}
              >
                <div className="portrait-frame">
                  <span aria-hidden="true">＋</span>
                </div>
                <span className="profile-name">Add Profile</span>
              </button>
            )}
          </div>
          <div className="profile-backups">
            {own && (
              <button
                className="manage-profiles"
                disabled={tourLobby || busy}
                onClick={() => setEditing(true)}
              >
                Manage my profile
              </button>
            )}
            <BackupInput
              label={own ? "Import personal backup" : "Import existing profile"}
              disabled={busy || tourLobby}
              onFile={(f) => void run(() => readBackup(f))}
            />
            <button
              className="text-button"
              disabled={busy || tourLobby}
              onClick={() =>
                void run(async () => {
                  if (await repo!.pending())
                    throw Error(
                      "Synchronize or export your pending save before signing out.",
                    );
                  await repo!.clearCache();
                  const { error } = await supabase.auth.signOut({
                    scope: "local",
                  });
                  if (error) throw error;
                })
              }
            >
              Sign out / switch Google account
            </button>
          </div>
          {pending && (
            <div className="online-recovery">
              <p>A pending save is preserved on this device.</p>
              <button className="button" onClick={open}>
                Open pending save
              </button>
              <button
                className="button"
                onClick={() =>
                  void run(async () => {
                    exportFile(
                      await repo!.backup(),
                      "road-to-30-pending-backup.json",
                    );
                  })
                }
              >
                Export pending backup
              </button>
              <button
                className="button"
                onClick={() =>
                  void run(async () => {
                    if (
                      !window.confirm(
                        "Load the cloud version? Export the pending backup first to retain this device's unsynchronized edits.",
                      )
                    )
                      return;
                    await repo!.discardPending();
                    await refresh(repo!);
                  })
                }
              >
                Load cloud version
              </button>
            </div>
          )}
          {repo && (
            <CommunityBoard
              gateway={repo.community}
              players={players.filter((p) => p.id === repo.uid)}
              initialActorId={own ? repo.uid : ""}
              forceOpen={tour?.step === 2 || boardInitiallyOpen}
              previewOnly={tourLobby}
            />
          )}
        </section>
      )}
      {error && (
        <p className="profile-error error" role="alert">
          {error}
        </p>
      )}
      {restore && (
        <Modal title="Import personal profile" onClose={() => setRestore(null)}>
          <div className="panel-body">
            <p>
              Import {restore.profiles.map((p) => p.firstName).join(", ")} into
              your signed-in Google account, including progress, journals and
              PDFs? Your original local profile remains intact.
              {own
                ? " This replaces your current cloud profile. Export its backup first if needed."
                : ""}
            </p>
            <div className="button-row">
              <button
                className="button primary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await repo!.restore(restore);
                    await refresh(repo!);
                    setRestore(null);
                    setEditing(false);
                  })
                }
              >
                Confirm import
              </button>
              <button className="button" onClick={() => setRestore(null)}>
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}
    </main>
  );
}
