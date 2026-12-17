import { Leaderboard } from "./leaderboard";
import { sharedScore } from "./standings";
import { metrics as courseMetrics } from "./domain";
import {
  lazy,
  Fragment,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  Plus,
  Pencil,
  Download,
  Upload,
  ArrowLeft,
  Check,
  LoaderCircle,
} from "lucide-react";
import { AVATARS, avatarFor, avatarPortrait } from "./avatars";
import { readableError, seed } from "./domain";
import { exportFile, STORAGE_KEY, prepareRestore } from "./persistence";
import {
  ProfileRepository,
  ProfileSession,
  MAX_PROFILES,
  profileDetailsSchema,
  parseProfileBackup,
  personalState,
  composeSave,
  type Profile,
  type ProfileCollection,
  type ProfileDetails,
  type ProfileBackup,
} from "./profiles";
import { ResearchFilesContext } from "./research-files";
import { playerSummary } from "./academic";
import { CompetitiveScore } from "./competitive-score";
import { CommunityBoard } from "./community-ui";
import { useGameTour } from "./tour";
import { Modal } from "./components";
import "./profiles.css";
const AvatarPreview = lazy(() => import("./avatar-preview"));

export function ProfileApp({
  children,
}: {
  children: (
    session: ProfileSession,
    onLeave: () => void,
    onManage: () => void,
  ) => ReactNode;
}) {
  const tour = useGameTour();
  const [repo, setRepo] = useState<ProfileRepository | null>(null),
    [collection, setCollection] = useState<ProfileCollection | null>(null),
    [session, setSession] = useState<ProfileSession | null>(null),
    [managing, setManaging] = useState(false),
    [editing, setEditing] = useState<Profile | "new" | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [profileSearch, setProfileSearch] = useState(""),
    [busy, setBusy] = useState(false),
    [restore, setRestore] = useState<{
      backup: ProfileBackup;
      target?: string;
    } | null>(null);
  const tourLobby = !!session && (tour?.step === 1 || tour?.step === 2);
  const tourEditor = !!session && tour?.step === 11;
  const editor = tourEditor ? session!.profile : editing;
  const ready = !!collection;
  useEffect(() => {
    let active = true;
    let database: ProfileRepository | null = null;
    void ProfileRepository.open()
      .then(async (r) => {
        database = r;
        if (active) setRepo(r);
        return r.initialize(localStorage);
      })
      .then((c) => {
        if (active) setCollection(c);
        else database?.close();
      })
      .catch((e) => {
        if (active) setError(readableError(e));
      });
    return () => {
      active = false;
    };
  }, []);
  const files = useMemo(
    () => (session ? session.repository.files(session.profile.id) : null),
    [session],
  );
  const players = useMemo(
    () =>
      collection?.profiles.map((p) =>
        playerSummary(p, collection.shared.curriculum),
      ) ?? [],
    [collection],
  );
  useEffect(() => {
    if (!repo || !ready || (session && !tourLobby) || editing) return;
    let active = true;
    const reload = () => {
      void repo
        .load()
        .then((c) => {
          if (active) setCollection(c);
        })
        .catch((e) => {
          if (active) setError(readableError(e));
        });
    };
    const unsubscribe = repo.subscribe(reload);
    reload();
    window.addEventListener("focus", reload);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("focus", reload);
    };
  }, [repo, ready, session, editing, tourLobby]);
  useEffect(() => {
    if (!session || !tour) return;
    return tour.onFinish(async (status, origin) => {
      const navigation =
        origin &&
        (!origin.worldId || session.profile.subjectIds.includes(origin.worldId))
          ? origin
          : {
              ...session.profile.navigation,
              worldId: null,
              destinationId: null,
            };
      await session.save(
        composeSave(session.shared, session.profile),
        navigation,
      );
      await session.setOnboarding(status);
      setCollection(await session.repository.load());
    });
  }, [session, tour?.onFinish]);
  const refresh = async () => {
    if (repo) setCollection(await repo.load());
  };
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
  const exportProfiles = (id?: string) =>
    run(async () => {
      if (!repo) return;
      exportFile(
        await repo.backup(id),
        `road-to-30-${id ? "profile" : "all-profiles"}-${new Date().toISOString().slice(0, 10)}.json`,
      );
      setNotice("Backup exported.");
    });
  const readBackup = async (file: File, target?: Profile) =>
    run(async () => {
      const raw: unknown = JSON.parse(await file.text());
      let backup: ProfileBackup;
      if ((raw as { kind?: string }).kind === "road-to-30-profiles")
        backup = parseProfileBackup(raw);
      else {
        if (!target)
          throw Error("Choose a profile to import a legacy personal backup.");
        const saved = prepareRestore(raw);
        backup = parseProfileBackup({
          kind: "road-to-30-profiles",
          version: 1,
          exportedAt: saved.savedAt,
          shared: {
            curriculum: saved.curriculum,
            source: saved.source,
            catalog: saved.research.catalog,
            revision: 0,
          },
          profiles: [{ ...target, ...personalState(saved) }],
          files: { [target.id]: saved.researchFiles ?? {} },
        });
      }
      if (target && backup.profiles.length !== 1)
        throw Error("Choose a single-profile backup.");
      setRestore({ backup, target: target?.id });
    });
  if (session && files && !tourLobby && !tourEditor)
    return (
      <ResearchFilesContext.Provider value={files}>
        <Fragment key={tour?.returnVersion ?? 0}>
          {children(
            session,
            () => {
              setSession(null);
              setManaging(false);
              setEditing(null);
              void run(refresh);
            },
            () => {
              setEditing(session.profile);
              setSession(null);
              setManaging(true);
              void run(refresh);
            },
          )}
        </Fragment>
      </ResearchFilesContext.Provider>
    );
  return (
    <main className="profiles-screen">
      <header className="profiles-brand">Road to 30/30</header>
      {!collection ? (
        <div className="profile-loading">
          <h1>{error ? "Save recovery" : "Loading profiles"}</h1>
          {!error && <LoaderCircle className="spin" />}
          {error && (
            <>
              <p role="alert" className="error">
                {error}
              </p>
              <p>Your existing save has not been overwritten.</p>
              <button
                className="button"
                onClick={() =>
                  exportFile(
                    { rawSave: localStorage.getItem(STORAGE_KEY) },
                    "road-to-30-original-save.json",
                  )
                }
              >
                Export original save
              </button>
              <BackupInput
                label="Restore all-profile backup"
                onFile={(f) => readBackup(f)}
                disabled={busy}
              />
              <button className="button" onClick={() => location.reload()}>
                Retry
              </button>
            </>
          )}
        </div>
      ) : editor ? (
        <ProfileEditor
          key={typeof editor === "string" ? editor : editor.id}
          profile={editor === "new" ? null : editor}
          busy={busy}
          publicConsent
          touring={tourEditor}
          onCancel={() => (tourEditor ? void tour?.go(10) : setEditing(null))}
          onSave={(details) =>
            run(async () => {
              if (!repo) return;
              if (editor === "new") await repo.create(details);
              else if (tourEditor && session)
                session.profile = await repo.edit(session.profile, details);
              else await repo.edit(editor, details);
              await refresh();
              setEditing(null);
              setNotice("Profile saved.");
            })
          }
          onDelete={(p) =>
            run(async () => {
              await repo!.remove(p);
              await refresh();
              setEditing(null);
              setNotice("Profile deleted.");
            })
          }
          onExport={(p) => exportProfiles(p.id)}
          onImport={(f, p) => readBackup(f, p)}
        />
      ) : (
        <section
          className={`profile-selection ${collection.profiles.length > 10 ? "many-profiles" : ""}`}
          aria-label="Profile selection"
        >
          <h1>{managing ? "Manage Profiles" : "Who's studying?"}</h1>
          {!managing && (
            <Leaderboard
              preview={tourLobby}
              load={async () => {
                const fresh = await repo!.load();
                return fresh.profiles
                  .filter((p) => p.publicSummaryConsent === true)
                  .map((p) => ({
                    id: p.id,
                    name: [p.firstName, p.lastName].join(" ").trim(),
                    avatar_id: p.avatarId,
                    score: sharedScore(
                      p.subjectIds,
                      p.progress.study?.track,
                      (id) => {
                        const w = fresh.shared.curriculum.worlds.find(
                          (x) => x.id === id,
                        );
                        return w ? courseMetrics(w, p.progress).percent : null;
                      },
                    ),
                  }));
              }}
            />
          )}
          {collection.profiles.length > 10 && (
            <input
              className="profile-search"
              aria-label="Find a player"
              placeholder="Find a player"
              value={profileSearch}
              onChange={(e) => setProfileSearch(e.target.value)}
            />
          )}
          <div className="profile-grid">
            {collection.profiles
              .filter((p) =>
                `${p.firstName} ${p.lastName}`
                  .toLowerCase()
                  .includes(profileSearch.toLowerCase()),
              )
              .map((p) => (
                <div
                  className="profile-entry"
                  key={p.id}
                  data-profile-id={p.id}
                >
                  <button
                    className="profile-tile"
                    disabled={busy || tourLobby}
                    aria-label={`${managing ? "Edit" : "Open"} profile ${p.firstName} ${p.lastName}`.trim()}
                    onClick={() =>
                      managing
                        ? setEditing(p)
                        : void run(async () => {
                            const fresh = await repo!.load();
                            setCollection(fresh);
                            const current = fresh.profiles.find(
                              (x) => x.id === p.id,
                            );
                            if (!current)
                              throw Error("Profile no longer exists.");
                            const next = new ProfileSession(
                              repo!,
                              current,
                              fresh.shared,
                            );
                            if (current.onboarding.status === "pending") {
                              await next.setOnboarding("started");
                              tour?.begin(current.id, current.navigation);
                            }
                            setSession(next);
                          })
                    }
                  >
                    <div className="portrait-frame">
                      <img
                        src={avatarPortrait(p.avatarId)}
                        alt={`${avatarFor(p.avatarId).gender} ${avatarFor(p.avatarId).name}`}
                      />
                      {managing && (
                        <span className="portrait-edit">
                          <Pencil size={24} />
                        </span>
                      )}
                    </div>
                    <span className="profile-name">
                      {p.firstName}
                      {p.lastName ? ` ${p.lastName}` : ""}
                    </span>
                  </button>
                  <CompetitiveScore
                    player={players.find((player) => player.id === p.id)!}
                  />
                </div>
              ))}
            <button
              className="profile-tile add-profile"
              disabled={
                busy || tourLobby || collection.profiles.length >= MAX_PROFILES
              }
              onClick={() => setEditing("new")}
            >
              <div className="portrait-frame">
                <Plus size={56} strokeWidth={1.3} />
              </div>
              <span className="profile-name">Add Profile</span>
            </button>
          </div>
          {collection.profiles.length >= MAX_PROFILES && (
            <p className="profile-limit">
              Maximum of {MAX_PROFILES} players reached.
            </p>
          )}
          <button
            className="manage-profiles"
            disabled={tourLobby}
            onClick={() => {
              setManaging(!managing);
              setNotice("");
            }}
          >
            {managing ? "Done" : "Manage Profiles"}
          </button>
          {managing && (
            <div className="profile-backups">
              <button
                className="text-button"
                disabled={busy || !collection.profiles.length}
                onClick={() => exportProfiles()}
              >
                <Download size={15} /> Back up all profiles
              </button>
              <BackupInput
                label="Restore all profiles"
                disabled={busy}
                onFile={(f) => readBackup(f)}
              />
            </div>
          )}
          {repo && (
            <CommunityBoard
              gateway={repo.community}
              players={players}
              forceOpen={tour?.step === 2}
              previewOnly={tourLobby}
              initialActorId={tourLobby ? session!.profile.id : ""}
            />
          )}
        </section>
      )}
      {notice && (
        <p className="profile-notice" role="status">
          {notice}
        </p>
      )}
      {error && collection && (
        <p className="profile-error error" role="alert">
          {error}
        </p>
      )}
      {restore && (
        <Modal title="Restore backup" onClose={() => setRestore(null)}>
          <div className="panel-body">
            <p>
              {restore.backup.profiles
                .map((p) => `${p.firstName} ${p.lastName}`.trim())
                .join(", ")}
            </p>
            <p>
              {restore.target
                ? "Replace this profile's saved progress, notes, PDFs and preferences? Other profiles are unchanged."
                : "Replace matching profiles and add missing profiles? Profiles absent from this backup are retained."}
            </p>
            <p>
              {Object.values(restore.backup.files).reduce(
                (n, f) => n + Object.keys(f).length,
                0,
              )}{" "}
              PDFs included.
            </p>
            <div className="button-row">
              <button
                className="button primary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await repo!.restore(restore.backup, restore.target);
                    await refresh();
                    setRestore(null);
                    setEditing(null);
                    setNotice("Backup restored.");
                  })
                }
              >
                Confirm restore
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
export function BackupInput({
  label,
  onFile,
  disabled,
}: {
  label: string;
  onFile: (f: File) => void;
  disabled: boolean;
}) {
  return (
    <label className="text-button profile-import">
      <Upload size={15} />
      {label}
      <input
        type="file"
        accept=".json,application/json"
        disabled={disabled}
        aria-label={label}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </label>
  );
}
export function ProfileEditor({
  profile,
  busy,
  onCancel,
  onSave,
  onDelete,
  onExport,
  onImport,
  touring = false,
  storageLocation = "this browser",
  publicConsent = false,
}: {
  profile: Profile | null;
  busy: boolean;
  onCancel: () => void;
  onSave: (d: ProfileDetails) => void;
  onDelete: (p: Profile) => void;
  onExport: (p: Profile) => void;
  onImport: (f: File, p: Profile) => void;
  touring?: boolean;
  storageLocation?: string;
  publicConsent?: boolean;
}) {
  const [details, setDetails] = useState<ProfileDetails>(
      profile ?? {
        firstName: "",
        lastName: "",
        avatarId: "gym",
        subjectIds: [],
      },
    ),
    [error, setError] = useState(""),
    [deleting, setDeleting] = useState(false),
    [confirm, setConfirm] = useState("");
  const avatar = avatarFor(details.avatarId);
  const updateDetails = (next: ProfileDetails) => {
    setDetails(next);
    setError("");
  };
  return (
    <section className="profile-editor">
      <button className="back-link" onClick={onCancel}>
        <ArrowLeft size={16} /> Profiles
      </button>
      <h1>{profile ? "Edit Profile" : "Add Profile"}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (touring) return;
          const p = profileDetailsSchema.safeParse(details);
          if (!p.success) {
            setError(p.error.issues[0].message);
            return;
          }
          setError("");
          onSave(p.data);
        }}
      >
        <div className="profile-details">
          <div className="avatar-hero">
            <img
              src={avatarPortrait(details.avatarId)}
              alt={`${avatar.gender} ${avatar.name}`}
            />
            <div className="avatar-model-preview">
              <Suspense fallback={<span>Loading preview…</span>}>
                <AvatarPreview avatarId={details.avatarId} />
              </Suspense>
            </div>
          </div>
          <div className="profile-fields">
            <label>
              First name
              <input
                value={details.firstName}
                maxLength={40}
                required
                autoComplete="given-name"
                onChange={(e) =>
                  updateDetails({ ...details, firstName: e.target.value })
                }
              />
            </label>
            <label>
              Last name
              <input
                value={details.lastName}
                maxLength={60}
                autoComplete="family-name"
                onChange={(e) =>
                  updateDetails({ ...details, lastName: e.target.value })
                }
              />
            </label>
            <fieldset className="subject-choices">
              <legend>Courses</legend>
              {seed.worlds.map((w) => (
                <label key={w.id}>
                  <input
                    type="checkbox"
                    checked={details.subjectIds.includes(w.id)}
                    onChange={(e) =>
                      updateDetails({
                        ...details,
                        subjectIds: e.target.checked
                          ? [...details.subjectIds, w.id]
                          : details.subjectIds.filter((id) => id !== w.id),
                      })
                    }
                  />
                  <span>{w.title}</span>
                </label>
              ))}
              <small>
                Select at least one course.
                {profile ? " Hidden courses retain their progress." : ""}
              </small>
            </fieldset>
          </div>
        </div>
        {publicConsent && (
          <label className="public-profile-consent">
            <input
              type="checkbox"
              checked={details.publicSummaryConsent === true}
              onChange={(e) =>
                updateDetails({
                  ...details,
                  publicSummaryConsent: e.target.checked,
                })
              }
            />
            <span>
              {storageLocation === "your online account"
                ? "Show my name, avatar and combined score on the public home screen and leaderboard."
                : "Show my name, avatar and score on this browser’s leaderboard."}
              <small>Optional. You can change this choice at any time.</small>
            </span>
          </label>
        )}
        <fieldset className="avatar-choices">
          <legend>Avatar</legend>
          <div className="avatar-grid">
            {AVATARS.map((a) => (
              <button
                type="button"
                key={a.id}
                aria-pressed={a.id === details.avatarId}
                aria-label={`${a.gender} ${a.name}`}
                onClick={() => updateDetails({ ...details, avatarId: a.id })}
              >
                <img src={avatarPortrait(a.id)} alt="" loading="lazy" />
                {a.id === details.avatarId && (
                  <Check className="avatar-check" size={18} />
                )}
                <span>
                  {a.name}
                  <small>{a.gender}</small>
                </span>
              </button>
            ))}
          </div>
        </fieldset>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="button-row">
          <button className="button primary" disabled={busy}>
            {profile ? "Save profile" : "Create profile"}
          </button>
          <button className="button" type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
      {profile && (
        <div className="profile-maintenance">
          <button
            className="text-button"
            disabled={busy}
            onClick={() => onExport(profile)}
          >
            <Download size={15} /> Export personal backup
          </button>
          <BackupInput
            label="Import personal backup"
            disabled={busy || touring}
            onFile={(f) => onImport(f, profile)}
          />
          <button
            className="text-button danger"
            disabled={busy || touring}
            onClick={() => setDeleting(true)}
          >
            Delete profile
          </button>
        </div>
      )}
      {deleting && profile && (
        <Modal
          title={`Delete ${profile.firstName}?`}
          onClose={() => setDeleting(false)}
        >
          <div className="panel-body">
            <p>
              This removes this profile's progress, journals and PDFs from{" "}
              {storageLocation}. Other profiles are unchanged.
            </p>
            <label>
              Type {profile.firstName} to confirm
              <input
                aria-label="Confirm profile name"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
            <div className="button-row">
              <button
                className="button danger"
                disabled={busy || confirm !== profile.firstName}
                onClick={() => onDelete(profile)}
              >
                Permanently delete profile
              </button>
              <button className="button" onClick={() => setDeleting(false)}>
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
