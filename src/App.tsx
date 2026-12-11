import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BookOpen,
  CalendarDays,
  Check,
  CircleHelp,
  ChevronLeft,
  Expand,
  Flag,
  Save,
  Users,
  Layers3,
  List,
  LoaderCircle,
  Mountain,
  Orbit,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Settings2,
  Sparkles,
} from "lucide-react";
import {
  Calendar,
  Checklist,
  CurriculumEditor,
  Modal,
  ProgressBar,
  SettingsPanel,
} from "./components";
import {
  countdown,
  daysUntil,
  effectiveExam,
  formatDate,
  isComplete,
  metrics,
  readableError,
  toggleTask,
  type Level,
  type SaveData,
} from "./domain";
import {
  composeSave,
  type ProfileSession,
  type ProfileNavigation,
} from "./profiles";
import { ProfileApp } from "./profile-ui";
import { OnlineProfileApp } from "./online/profile-ui";
import { onlineEnabled } from "./online/config";
import { OnlineRepository } from "./online/repository";
import { avatarPortrait } from "./avatars";
import { exportFile } from "./persistence";
import { researchMetrics } from "./research";
import {
  regionForLevel,
  regionProgress,
  studyRegions,
  studyTerritories,
  territoryForRegion,
} from "./regions";
import {
  buildWorldLayout,
  type NavigationTelemetry,
  type ViewMode,
} from "./world-layout";
import { MapNavigation } from "./navigation";
import {
  ResearchArchive,
  RelatedResearch,
  ResearchProgress,
  type ArchiveScope,
} from "./research-ui";
import { withResearchOutposts } from "./research-layout";
import { adjacentTopic, blocksWorldKeys, type TravelKind } from "./walking";
import { GameTourProvider, useGameTour } from "./tour";

import "./research.css";
const GameScene = lazy(() => import("./scene"));
const accents = ["#7debd8", "#c4a0ff", "#d1e39a", "#a5c9ff", "#f5c68f"];
class SceneBoundary extends Component<
  { children: ReactNode; onFailure: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
function webglAvailable() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    if (gl) {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
export default function App() {
  const Profiles = onlineEnabled ? OnlineProfileApp : ProfileApp;
  return (
    <GameTourProvider>
      <Profiles>
        {(session, onLeave, onManage) => (
          <Journey
            key={session.profile.id}
            session={session}
            onLeave={onLeave}
            onManage={onManage}
          />
        )}
      </Profiles>
    </GameTourProvider>
  );
}
function Journey({
  session,
  onLeave,
  onManage,
}: {
  session: ProfileSession;
  onLeave: () => void;
  onManage: () => void;
}) {
  const tour = useGameTour();
  const initial = useMemo(
    () => composeSave(session.shared, session.profile),
    [session],
  );
  const profile = session.profile;
  const [savedAt, setSavedAt] = useState(profile.savedAt),
    [saving, setSaving] = useState(false);
  const saveSequence = useRef(0);
  const [data, setData] = useState(initial),
    [worldId, setWorldId] = useState<string | null>(profile.navigation.worldId),
    [selected, setSelected] = useState<string | null>(
      profile.navigation.destinationId,
    ),
    [panel, setPanel] = useState<
      | "calendar"
      | "settings"
      | "curriculum"
      | "checklist"
      | "levels"
      | "research"
      | null
    >(null),
    [toast, setToast] = useState(""),
    [saveError, setSaveError] = useState(""),
    [glFailed, setGlFailed] = useState(() => !webglAvailable()),
    [reset, setReset] = useState(0),
    [, setToday] = useState(0);
  const [archiveScope, setArchiveScope] = useState<ArchiveScope>({});
  const openArchive = (scope: ArchiveScope = {}) => {
    setArchiveScope(scope);
    setPanel("research");
  };
  const [region, setRegion] = useState(profile.navigation.region);
  const [leftPanelsHidden, setLeftPanelsHidden] = useState(
    profile.navigation.panelsHidden,
  );
  const [mode, setMode] = useState<ViewMode>(profile.navigation.mode);
  const [tracking, setTracking] = useState(true);
  const [travelId, setTravelId] = useState<string | null>(null);
  const [travelKind, setTravelKind] = useState<TravelKind>("fly"),
    [travelCommand, setTravelCommand] = useState(0);
  const walkStep = useRef<{
    from: string;
    to: string;
    direction: 1 | -1;
  } | null>(null);
  const requestTravel = (id: string | null, kind: TravelKind = "fly") => {
    setTravelId(id);
    setTravelKind(kind);
    setTravelCommand((n) => n + 1);
    if (kind === "fly") walkStep.current = null;
  };
  const telemetry = useRef<NavigationTelemetry>({
    position: [0, 0, 0],
    moving: false,
    arrivedId: "",
    cameraSettled: false,
  });
  const worlds = data.curriculum.worlds.filter((w) =>
      profile.subjectIds.includes(w.id),
    ),
    world = worlds.find((w) => w.id === worldId),
    level = world?.levels.find((l) => l.id === selected),
    m = world ? metrics(world, data.progress) : null;
  const listMode = data.settings.listMode || glFailed;
  const layout = useMemo(
    () =>
      world
        ? withResearchOutposts(
            buildWorldLayout(world),
            world,
            data.research.catalog,
          )
        : null,
    [world, data.research.catalog],
  );
  const regions = world ? studyRegions(world) : [];
  const currentRegion = regions[Math.min(region, regions.length - 1)];
  const territories = world ? studyTerritories(world) : [];
  const territoryIndex =
    world && currentRegion ? territoryForRegion(world, currentRegion.id) : -1;
  const regionStats =
    world && currentRegion
      ? regionProgress(currentRegion, world, data.progress)
      : null;
  const nextExamWorld = [...worlds]
    .filter(
      (w) =>
        daysUntil(effectiveExam(w, data.progress).date) >= 0 &&
        data.progress.exams[w.id] !== "passed",
    )
    .sort((a, b) =>
      effectiveExam(a, data.progress).date.localeCompare(
        effectiveExam(b, data.progress).date,
      ),
    )[0];
  const nextExam = nextExamWorld && effectiveExam(nextExamWorld, data.progress);
  const enterWorld = useCallback(
    (id: string) => {
      setWorldId(id);
      const destination = data.curriculum.worlds.find((w) => w.id === id);
      if (!destination || !profile.subjectIds.includes(id)) return;
      const next = destination.levels.find(
        (l) => !isComplete(l, data.progress),
      );
      setRegion(
        next
          ? regionForLevel(destination, next.id)
          : Math.max(0, studyRegions(destination).length - 1),
      );
      setSelected(next?.id ?? destination.levels.at(-1)?.id ?? null);
      setMode(destination.levels.length ? "explore" : "region");
      setTravelId(null);
      setTravelKind("fly");
      walkStep.current = null;
      setTracking(true);
      setPanel(null);
      document.body.style.cursor = "";
    },
    [data.curriculum, data.progress, profile.subjectIds],
  );
  const goHome = useCallback(() => {
    setWorldId(null);
    setSelected(null);
    setPanel(null);
  }, []);
  const openLevel = (id: string, kind: TravelKind = "fly") => {
    if (world) setRegion(regionForLevel(world, id));
    setSelected(id);
    setMode("explore");
    requestTravel(id, kind);
    setTracking(true);
    setPanel("checklist");
  };
  const focusLevel = (id: string) => {
    if (!world) return;
    if (layout?.outposts?.some((o) => o.id === id)) {
      openOutpost(id);
      return;
    }
    if (id === "$exam") {
      setSelected(id);
      requestTravel(id);
      setTracking(true);
      setRegion(regions.length - 1);
      setPanel("calendar");
      return;
    }
    openLevel(id);
  };
  const travelTo = focusLevel;
  const visitRegion = (index: number) => {
    setRegion(Math.max(0, index));
    setMode(index < 0 ? "atlas" : "region");
    const destination = regions[Math.max(0, index)]?.levels[0]?.id ?? null;
    setSelected(destination);
    requestTravel(destination);
    setTracking(true);
    setPanel(null);
  };
  const visitTerritory = (index: number) => {
    const target = territories[index];
    if (!target) return;
    setRegion(regions.findIndex((r) => r.id === target.regions[0]?.id));
    setSelected(target.levels[0]?.id ?? null);
    setMode("region");
    requestTravel(target.levels[0]?.id ?? null);
    setTracking(true);
    setPanel(null);
  };
  const navigation = useMemo<ProfileNavigation>(
    () => ({
      worldId,
      destinationId: selected,
      region,
      mode:
        mode === "atlas" ? "atlas" : mode === "region" ? "region" : "explore",
      panelsHidden: leftPanelsHidden,
    }),
    [worldId, selected, region, mode, leftPanelsHidden],
  );
  const saveNow = useCallback(async () => {
    const sequence = ++saveSequence.current;
    setSaving(true);
    setSaveError("");
    try {
      const time = await session.save(data, navigation);
      if (sequence === saveSequence.current) {
        if (onlineEnabled) {
          const synchronized = composeSave(session.shared, session.profile);
          if (
            JSON.stringify({ ...synchronized, savedAt: "" }) !==
            JSON.stringify({ ...data, savedAt: "" })
          )
            setData(synchronized);
          const nav = session.profile.navigation;
          setWorldId(nav.worldId);
          setSelected(nav.destinationId);
          setRegion(nav.region);
          setMode(nav.mode);
          setLeftPanelsHidden(nav.panelsHidden);
        }
        setSavedAt(time);
        setSaving(false);
      }
      return true;
    } catch (e) {
      if (sequence === saveSequence.current) {
        setSaveError(readableError(e));
        setSaving(false);
      }
      return false;
    }
  }, [session, data, navigation]);
  useEffect(() => {
    void saveNow();
  }, [saveNow]);
  useEffect(() => {
    if (!(session.repository instanceof OnlineRepository)) return;
    const refresh = () => {
      if (!saving && !saveError) void saveNow();
    };
    const off = session.repository.subscribe(refresh);
    window.addEventListener("focus", refresh);
    return () => {
      off();
      window.removeEventListener("focus", refresh);
    };
  }, [session, saveNow, saving, saveError]);
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden") void saveNow();
    };
    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, [saveNow]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (saving || saveError) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving, saveError]);
  const leave = async (manage = false) => {
    if (await saveNow()) (manage ? onManage : onLeave)();
  };
  useEffect(() => tour?.beforeChange(saveNow), [tour?.beforeChange, saveNow]);
  const walkTopics = (direction: 1 | -1) => {
    if (!world) return;
    const pending = walkStep.current;
    if (pending && telemetry.current.arrivedId !== pending.to && !listMode) {
      if (direction === pending.direction) return;
      walkStep.current = { from: pending.to, to: pending.from, direction };
      openLevel(pending.from, "walk");
      return;
    }
    const ids = world.levels.map((l) => l.id);
    const current = ids.includes(selected ?? "")
      ? selected
      : ids.includes(telemetry.current.arrivedId)
        ? telemetry.current.arrivedId
        : (layout?.checkpoints
            .slice()
            .sort(
              (a, b) =>
                Math.hypot(
                  ...a.position.map(
                    (v, i) => v - telemetry.current.position[i],
                  ),
                ) -
                Math.hypot(
                  ...b.position.map(
                    (v, i) => v - telemetry.current.position[i],
                  ),
                ),
            )[0]?.id ?? ids[0]);
    const next = adjacentTopic(ids, current ?? null, direction);
    if (!next) return;
    walkStep.current = { from: current ?? next, to: next, direction };
    openLevel(next, "walk");
  };
  useEffect(() => {
    const timer = setInterval(() => setToday((v) => v + 1), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        if (
          !world ||
          blocksWorldKeys(e.target) ||
          (panel && panel !== "checklist") ||
          e.ctrlKey ||
          e.metaKey ||
          e.altKey ||
          e.shiftKey
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        walkTopics(e.key === "ArrowUp" ? 1 : -1);
        return;
      }
      if (
        panel ||
        blocksWorldKeys(e.target) ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      )
        return;
      const n = Number(e.key);
      if (n >= 1 && n <= 5 && worlds[n - 1]) enterWorld(worlds[n - 1].id);
      if (e.key.toLowerCase() === "h") goHome();
      if (e.key.toLowerCase() === "l")
        setData((d) => ({
          ...d,
          settings: { ...d.settings, listMode: !d.settings.listMode },
        }));
    };
    window.addEventListener("keydown", keys, true);
    return () => window.removeEventListener("keydown", keys, true);
  });
  function markTask(l: Level, id: string) {
    if (!world) return;
    const task = l.tasks.find((t) => t.id === id)!,
      progress = toggleTask(data.progress, world, l, task);
    if (!isComplete(l, data.progress) && isComplete(l, progress)) {
      setToast(`${l.title} complete.`);
      const next = world.levels.find(
        (candidate) =>
          candidate.prerequisiteLevelIds.includes(l.id) &&
          !isComplete(candidate, progress),
      );
      if (
        next &&
        regionForLevel(world, next.id) !== regionForLevel(world, l.id)
      ) {
        setToast(
          `${studyRegions(world)[regionForLevel(world, next.id)].title} is next.`,
        );
        const nextRegion = regions[regionForLevel(world, next.id)];
        const nextTerritory = territoryForRegion(world, nextRegion.id);
        if (nextTerritory >= 0 && nextTerritory !== territoryIndex)
          setToast(`${territories[nextTerritory].title} is next.`);
      }
    }
    setData({ ...data, progress });
  }
  const curriculumWorld = world ?? worlds[0];
  const openOutpost = (id: string) => {
    const site = layout?.outposts?.find((o) => o.id === id);
    if (!site) return;
    setSelected(id);
    setRegion(site.regionIndex);
    setMode("explore");
    setTracking(true);
    requestTravel(id);
    setPanel(null);
    openArchive({ worldId: site.worldId, lectureId: site.lectureId });
  };
  const navigateResearch = (wid: string, id: string) => {
    const w = worlds.find((w) => w.id === wid);
    if (!w) return;
    const sites = withResearchOutposts(
      buildWorldLayout(w),
      w,
      data.research.catalog,
    );
    setWorldId(wid);
    setRegion(
      sites.outposts?.find((o) => o.id === id)?.regionIndex ??
        Math.max(0, regionForLevel(w, id)),
    );
    setSelected(id);
    setMode("explore");
    setTracking(true);
    requestTravel(id);
    setPanel(null);
  };
  useEffect(() => {
    if (tour?.step === null || tour?.step === undefined) return;
    const chosen =
      world ?? worlds.find((w) => w.id !== "programming") ?? worlds[0];
    const card = data.research.catalog.reviewItems.find(
      (item) => item.worldId === chosen.id,
    );
    tour.configure({
      programming: chosen.id === "programming",
      hasResearch: !!card,
      listMode,
    });
    if ([0, 3, 10, 11].includes(tour.step)) {
      goHome();
      setLeftPanelsHidden(false);
    }
    if ([4, 5, 6, 7].includes(tour.step)) {
      if (!world) enterWorld(chosen.id);
      setPanel(null);
      setLeftPanelsHidden(tour.step !== 5);
      if (tour.step === 5) setMode("region");
      if (tour.step === 6) {
        const topic = chosen.levels[0];
        if (topic) {
          setWorldId(chosen.id);
          setRegion(0);
          setSelected(topic.id);
          requestTravel(topic.id);
          setMode("explore");
          setTracking(true);
          setPanel("checklist");
        }
      }
    }
    if (tour.step === 8) openArchive({ worldId: chosen.id, itemId: card?.id });
    if (tour.step === 9) {
      setWorldId(chosen.id);
      setPanel("calendar");
    }
  }, [tour?.step]);
  useEffect(() =>
    tour?.action(async (name) => {
      if (name === "recenter") {
        setTracking(true);
        setReset((v) => v + 1);
      }
      if (name === "walk-next" || name === "walk-back") {
        walkTopics(name === "walk-next" ? 1 : -1);
        if (!listMode) setPanel(null);
      }
      if (name === "fly-next" && world) {
        const next = adjacentTopic(
          world.levels.map((l) => l.id),
          selected,
          1,
        );
        if (next) {
          openLevel(next);
          if (!listMode) setPanel(null);
        }
      }
      if (name === "journal")
        document
          .querySelector(".research-journal")
          ?.scrollIntoView({ block: "start", behavior: "smooth" });
      if (name === "save") {
        if (!(await saveNow()))
          throw Error("Save failed. Your changes remain in this session.");
        setToast("Saved successfully.");
      }
    }),
  );
  return (
    <main
      className={`app redesigned-map ${territories.length ? "has-territories" : ""} ${world ? "in-world" : "in-overworld"} ${leftPanelsHidden ? "left-panels-hidden" : ""}  ${data.settings.reducedMotion ? "reduced-motion" : ""}`}
      data-view-mode={mode}
      style={
        {
          "--accent": world ? accents[world.order - 1] : accents[0],
        } as React.CSSProperties
      }
    >
      <a className="skip-link" href="#study-navigation">
        Skip to study controls
      </a>
      <div className="game-viewport" aria-hidden={listMode}>
        {!listMode && (
          <SceneBoundary onFailure={() => setGlFailed(true)}>
            <Suspense
              fallback={
                <div className="loading-scene">
                  <LoaderCircle className="spin" />
                  <span>Loading…</span>
                </div>
              }
            >
              <GameScene
                avatarId={profile.avatarId}
                panelsHidden={leftPanelsHidden}
                research={data.research}
                onOutpost={openOutpost}
                region={region}
                worlds={worlds}
                worldId={worldId}
                progress={data.progress}
                settings={data.settings}
                layout={layout}
                mode={mode}
                focusId={selected}
                travelId={travelId}
                travelKind={travelKind}
                travelCommand={travelCommand}
                telemetry={telemetry}
                tracking={tracking}
                onManual={() => setTracking(false)}
                onWorld={enterWorld}
                onLevel={openLevel}
                onRegion={visitRegion}
                onTerritory={visitTerritory}
                onExam={() => setPanel("calendar")}
                onEditor={() => setPanel("curriculum")}
                onFailure={() => setGlFailed(true)}
                reset={reset}
              />
            </Suspense>
          </SceneBoundary>
        )}
      </div>
      <div className="vignette" />
      <header className="topbar">
        <button
          className="brand"
          onClick={goHome}
          aria-label="Road to 30/30 overworld"
        >
          <span className="brand-mark">
            <Layers3 size={25} strokeWidth={1.5} />
          </span>
          <span>Road to 30/30</span>
        </button>
        <nav className="top-actions" aria-label="App controls">
          <button
            className="top-button tour-help"
            aria-label="Help / Game Tour"
            title="Help / Game Tour"
            onClick={async () => {
              if (await saveNow()) {
                try {
                  await session.setOnboarding("started");
                  tour?.begin(profile.id, navigation);
                } catch (e) {
                  setSaveError(readableError(e));
                }
              }
            }}
          >
            <CircleHelp size={17} />
            <span>Game Tour</span>
          </button>
          <button
            className="top-button save-button"
            aria-label="Save profile"
            disabled={saving}
            onClick={async () => {
              void navigator.storage?.persist?.().catch(() => {});
              if (await saveNow())
                setToast(
                  `Saved ${new Date(session.profile.savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
                );
            }}
          >
            <Save size={16} />
            <span>{saving ? "Saving…" : "Save"}</span>
          </button>
          <span className="saved-time" role="status">
            {saveError
              ? "Not saved"
              : saving
                ? "Saving…"
                : `Saved ${new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}
          </span>
          <button
            className="top-button profile-control"
            aria-label="Switch profiles"
            onClick={() => void leave()}
          >
            <img src={avatarPortrait(profile.avatarId)} alt="" />
            <span>{profile.firstName}</span>
          </button>
          <button
            className="icon-button"
            aria-label="Manage profile"
            onClick={() => void leave(true)}
          >
            <Users size={18} />
          </button>
          <button
            className="top-button"
            aria-label="Research Archive"
            onClick={() => openArchive()}
          >
            <BookOpen size={17} />
            <span>Research Archive</span>
          </button>
          <button
            className="top-button"
            aria-label="Exam calendar"
            onClick={() => setPanel("calendar")}
          >
            <CalendarDays size={17} />
            <span>Exam calendar</span>
          </button>
          <button
            className="icon-button"
            onClick={() => setPanel("settings")}
            aria-label="Settings and backups"
          >
            <Settings2 size={20} />
          </button>
        </nav>
      </header>
      {world && (
        <button
          className="overlay-toggle left-panel-toggle"
          aria-expanded={!leftPanelsHidden}
          aria-controls={
            listMode
              ? "world-information"
              : "world-information destination-controls"
          }
          onClick={() => setLeftPanelsHidden((hidden) => !hidden)}
        >
          {leftPanelsHidden ? (
            <PanelLeftOpen size={16} />
          ) : (
            <PanelLeftClose size={16} />
          )}
          {leftPanelsHidden ? "Show panels" : "Hide panels"}
        </button>
      )}
      <section
        id="world-information"
        className="scene-intro"
        aria-label="Current destination"
        hidden={!!world && leftPanelsHidden}
      >
        {world ? (
          <>
            <button className="back-link" onClick={goHome}>
              <ChevronLeft size={14} />
              The overworld
            </button>
            <h1>{world.title}</h1>
            <p className="course-title academic-statistics">
              {world.order === 1
                ? `${world.levels.filter((l) => l.type === "assignment").length} Assignments · ${world.levels.filter((l) => l.type !== "assignment").length} Milestones · ${world.levels.reduce((n, l) => n + l.tasks.length, 0)} Tasks`
                : `${world.lectureBlocks?.length ?? 0} Lectures · ${world.levels.length} Topics · ${world.levels.reduce((n, l) => n + l.tasks.length, 0)} Subtopics`}{" "}
              · {researchMetrics(data.research, world.id).total} Papers /
              Citations
            </p>
            <div className="world-stats">
              {m?.percent !== null && m ? (
                <>
                  <strong>
                    {m.percent.toFixed(world.lectureBlocks?.length ? 1 : 0)}
                    <small>%</small>
                  </strong>
                  <div>
                    <span>
                      Core Curriculum Progress · {m.done}/{m.total}{" "}
                      {world.id === "programming" ? "tasks" : "subtopics"}
                    </span>
                    <ProgressBar
                      value={m.percent}
                      label="Core Curriculum Progress"
                    />
                  </div>
                  <span className="milestone-stat">
                    {m.levelsDone}/{m.levelsTotal} topics{" "}
                    <small>
                      {((m.levelsDone / m.levelsTotal) * 100).toFixed(0)}%
                    </small>
                  </span>
                  {m.certificatesTotal > 0 && (
                    <span className="milestone-stat">
                      {m.certificatesDone}/{m.certificatesTotal} certificates{" "}
                      <small>
                        {(
                          (m.certificatesDone / m.certificatesTotal) *
                          100
                        ).toFixed(1)}
                        %
                      </small>
                    </span>
                  )}
                </>
              ) : (
                <span className="pending-status">
                  Syllabus pending — add lessons
                </span>
              )}
            </div>
            <div className="world-actions">
              <button
                className="text-button research-world-link"
                onClick={() => openArchive({ worldId: world.id })}
              >
                Research Archive
              </button>
              <button
                className="button compact"
                onClick={() =>
                  setPanel(world.levels.length ? "levels" : "curriculum")
                }
              >
                {world.levels.length ? <List size={15} /> : <PlusIcon />}
                {world.levels.length ? "Lesson journal" : "Add your syllabus"}
              </button>
              <button
                className="text-button"
                onClick={() => setPanel("calendar")}
              >
                <Flag size={14} />
                {formatDate(effectiveExam(world, data.progress).date)} ·{" "}
                {countdown(effectiveExam(world, data.progress).date)}
              </button>
            </div>
            <ResearchProgress state={data.research} worldId={world.id} />
            {regions.length > 1 && (
              <label className="region-control">
                Lesson
                <select
                  value={mode === "atlas" ? -1 : region}
                  onChange={(e) => visitRegion(Number(e.target.value))}
                >
                  {world.lectureBlocks?.length ? (
                    <option value={-1}>All {regions.length} lessons</option>
                  ) : null}
                  {regions.map((r, i) => {
                    const p = regionProgress(r, world, data.progress);
                    return (
                      <option value={i} key={r.id}>
                        {r.title} · {p.percent.toFixed(0)}%
                        {p.unlocked ? "" : " · Locked"}
                      </option>
                    );
                  })}
                </select>
              </label>
            )}
            {regionStats && currentRegion ? (
              <div className="region-progress" aria-label="Lesson progress">
                <span>
                  <strong>{currentRegion.title}</strong>
                  <b>{regionStats.percent.toFixed(1)}%</b>
                </span>
                <ProgressBar value={regionStats.percent} />
                <small>
                  {regionStats.done}/{regionStats.total}{" "}
                  {world.id === "programming" ? "tasks" : "subtopics"} ·{" "}
                  {regionStats.levelsDone}/{currentRegion.levels.length} topics
                </small>
                <div className="region-steps" aria-label="Lessons">
                  {regions.map((r, i) => {
                    const p = regionProgress(r, world, data.progress);
                    return (
                      <button
                        key={r.id}
                        aria-label={`Visit ${r.title}, ${p.percent.toFixed(0)}% complete${p.unlocked ? "" : ", locked preview"}`}
                        aria-current={region === i ? "step" : undefined}
                        onClick={() => visitRegion(i)}
                        className={
                          p.percent === 100 ? "done" : p.unlocked ? "open" : ""
                        }
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <h1>Road to 30/30</h1>
        )}
      </section>
      {world && layout && !listMode && world.levels.length > 0 && (
        <MapNavigation
          research={data.research}
          onOutpost={openOutpost}
          key={world.id}
          world={world}
          layout={layout}
          progress={data.progress}
          region={region}
          mode={mode}
          focusId={selected}
          onMode={setMode}
          onFocus={focusLevel}
          onLevel={openLevel}
          onTravel={travelTo}
          telemetry={telemetry}
          panelsHidden={leftPanelsHidden}
        />
      )}
      {!world && (
        <aside className="profile-overall" aria-label="Overall progress">
          <OverallProgress data={data} subjectIds={profile.subjectIds} />
        </aside>
      )}
      {!world && nextExam && (
        <button className="next-exam" onClick={() => setPanel("calendar")}>
          <span className="eyebrow">NEXT EXAM</span>
          <strong>
            {formatDate(nextExam.date)}
            <span>{countdown(nextExam.date)}</span>
          </strong>
          <span>{nextExamWorld.title}</span>
        </button>
      )}
      {listMode && (
        <section className="fallback-map" aria-label="Accessible study map">
          <div className="fallback-heading">
            <Mountain size={22} />
            <h2>
              {glFailed ? "Your study map · 3D unavailable" : "Your study map"}
            </h2>
          </div>
          {world ? (
            <>
              {layout?.outposts?.map((o) => (
                <button
                  key={o.id}
                  className="fallback-level"
                  onClick={() => openOutpost(o.id)}
                >
                  <BookOpen size={18} />
                  <strong>Research Outpost · {o.title}</strong>
                  <small>Always accessible</small>
                </button>
              ))}
              {world.levels.length ? (
                (world.lectureBlocks?.length
                  ? (currentRegion?.levels ?? world.levels)
                  : world.levels
                ).map((l) => (
                  <button
                    key={l.id}
                    className="fallback-level"
                    onClick={() => openLevel(l.id)}
                  >
                    <span>
                      {isComplete(l, data.progress) ? (
                        <Check size={18} />
                      ) : (
                        <Flag size={17} />
                      )}
                    </span>
                    <strong>{l.title}</strong>
                    <small>
                      {isComplete(l, data.progress) ? "Completed" : "Available"}
                    </small>
                  </button>
                ))
              ) : (
                <div className="fallback-pending">
                  <p>
                    Syllabus pending. Add your real lessons when they’re ready.
                  </p>
                  <button
                    className="button primary"
                    onClick={() => setPanel("curriculum")}
                  >
                    Add lessons
                  </button>
                </div>
              )}
              <button className="button" onClick={() => setPanel("calendar")}>
                <Flag size={16} />
                Exam Gate ·{" "}
                {countdown(effectiveExam(world, data.progress).date)}
              </button>
            </>
          ) : (
            worlds.map((w) => {
              const progress = metrics(w, data.progress);
              return (
                <button
                  key={w.id}
                  className="fallback-level"
                  onClick={() => enterWorld(w.id)}
                >
                  <span>0{w.order}</span>
                  <div>
                    <strong>{w.title}</strong>
                    <p>{w.title}</p>
                  </div>
                  <small>
                    {progress.percent === null
                      ? "Syllabus pending"
                      : `${progress.percent.toFixed(0)}%`}{" "}
                    · {countdown(effectiveExam(w, data.progress).date)}
                  </small>
                </button>
              );
            })
          )}
        </section>
      )}
      <div className="map-controls">
        <button
          className="icon-button"
          aria-label="Recenter camera"
          title="Recenter camera"
          onClick={() => setReset((v) => v + 1)}
        >
          <RotateCcw size={17} />
        </button>
        <button
          className="icon-button"
          aria-label="Toggle fullscreen"
          title="Fullscreen"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else
              void document.documentElement
                .requestFullscreen()
                .catch(() =>
                  setToast("Fullscreen is unavailable in this browser."),
                );
          }}
        >
          <Expand size={16} />
        </button>
      </div>
      <footer className="bottom-hud">
        <div className="map-hint">
          <Orbit size={16} />
          <span>
            Drag to orbit <i /> Right-drag to pan <i /> Scroll to zoom
            {world && (
              <>
                {" "}
                <i /> ↑ / ↓ Walk topics
              </>
            )}
          </span>
          <span className="save-indicator">
            <span />
            {saveError
              ? "Save failed"
              : saving
                ? "Saving…"
                : `Saved ${new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}
          </span>
        </div>
        <nav
          id="study-navigation"
          className="world-dock"
          aria-label="Study worlds"
        >
          {worlds.map((w) => {
            const p = metrics(w, data.progress);
            return (
              <button
                className={`dock-world ${worldId === w.id ? "active" : ""}`}
                key={w.id}
                onClick={() => enterWorld(w.id)}
                aria-label={`Enter ${w.title}`}
                aria-current={worldId === w.id ? "page" : undefined}
                style={
                  {
                    "--world-accent": accents[w.order - 1],
                  } as React.CSSProperties
                }
              >
                <span className="dock-number">0{w.order}</span>
                <span className="dock-copy">
                  <strong>{w.title}</strong>
                  <span>
                    {p.percent === null
                      ? "Syllabus pending"
                      : `${p.percent.toFixed(0)}% complete`}
                    <span className="dock-date">
                      {formatDate(effectiveExam(w, data.progress).date)}
                    </span>
                  </span>
                </span>
                <span className="dock-track">
                  <span style={{ width: `${p.percent ?? 0}%` }} />
                </span>
              </button>
            );
          })}
        </nav>
      </footer>
      {toast && (
        <div className="toast" role="status">
          <Sparkles size={18} />
          {toast}
        </div>
      )}
      {saveError && (
        <div className="save-error" role="alert">
          {saveError}
          <button
            onClick={async () => {
              try {
                exportFile(
                  await session.backupDraft(data, navigation),
                  `road-to-30-${profile.firstName}-unsaved-session.json`,
                );
                setToast("Session backup downloaded.");
              } catch (e) {
                setSaveError(readableError(e));
              }
            }}
          >
            Export this session
          </button>
          <button onClick={() => void saveNow()}>Retry save</button>
        </div>
      )}
      {panel === "calendar" && (
        <Calendar
          data={data}
          onChange={setData}
          onClose={() => setPanel(null)}
          focusId={worldId ?? undefined}
          subjectIds={profile.subjectIds}
        />
      )}
      {panel === "research" && (
        <ResearchArchive
          state={data.research}
          curriculum={data.curriculum}
          scope={archiveScope}
          subjectIds={profile.subjectIds}
          onChange={(change) =>
            setData((d) => ({ ...d, research: change(d.research) }))
          }
          onNavigate={navigateResearch}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "settings" && (
        <SettingsPanel
          onProfiles={() => void leave(true)}
          data={data}
          onChange={setData}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "curriculum" && (
        <CurriculumEditor
          data={data}
          worldId={curriculumWorld.id}
          onSave={(d) => {
            setData(d);
            setRegion(0);
            setToast("Curriculum updated. Your completed work is preserved.");
          }}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "checklist" && world && level && (
        <Checklist
          relatedResearch={
            <RelatedResearch
              state={data.research}
              levelId={level.id}
              onOpen={(id) => openArchive({ worldId: world.id, itemId: id })}
            />
          }
          data={data}
          world={world}
          level={level}
          onToggle={markTask}
          onClose={() => setPanel(null)}
          onEdit={() => setPanel("curriculum")}
          onExam={() => setPanel("calendar")}
          onNext={(id) => travelTo(id)}
        />
      )}
      {panel === "levels" && world && (
        <Modal
          title="Topics"
          eyebrow={world.title}
          onClose={() => setPanel(null)}
          side
        >
          <div className="panel-body">
            <p className="muted"></p>
            {regions.map((r, i) => (
              <section key={r.id} className="journal-region">
                {world.lectureBlocks?.length ? (
                  <div className="journal-region-heading">
                    <button onClick={() => visitRegion(i)}>{r.title}</button>
                    <span>
                      {regionProgress(r, world, data.progress).percent.toFixed(
                        1,
                      )}
                      %
                    </span>
                  </div>
                ) : null}
                {r.levels.map((l) => {
                  return (
                    <button
                      className="journal-level"
                      key={l.id}
                      onClick={() => openLevel(l.id)}
                    >
                      <span
                        className={
                          isComplete(l, data.progress) ? "completed-icon" : ""
                        }
                      >
                        {isComplete(l, data.progress) ? (
                          <Check size={17} />
                        ) : (
                          <Flag size={16} />
                        )}
                      </span>
                      <span>
                        <strong>{l.title}</strong>
                        <small>
                          {`${l.tasks.filter((t) => t.required && data.progress.tasks[t.id]).length}/${l.tasks.filter((t) => t.required).length} tasks complete`}
                        </small>
                        {l.source && (
                          <small>
                            Slides {l.source.slideRange} · Outline p.{" "}
                            {l.source.outlinePage}
                          </small>
                        )}
                      </span>
                    </button>
                  );
                })}
              </section>
            ))}
            <button
              className="button full-width"
              onClick={() => setPanel("curriculum")}
            >
              <BookOpen size={16} />
              Edit curriculum
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
function PlusIcon() {
  return <BookOpen size={15} />;
}

function OverallProgress({
  data,
  subjectIds,
}: {
  data: SaveData;
  subjectIds: string[];
}) {
  const worlds = data.curriculum.worlds.filter((w) =>
    subjectIds.includes(w.id),
  );
  const core = worlds.map((w) => metrics(w, data.progress)),
    research = worlds.map((w) => researchMetrics(data.research, w.id));
  const done = core.reduce((n, m) => n + m.done, 0),
    total = core.reduce((n, m) => n + m.total, 0),
    reviewed = research.reduce((n, m) => n + m.done, 0),
    papers = research.reduce((n, m) => n + m.total, 0);
  return (
    <>
      <span>
        Core Curriculum Progress ·{" "}
        {total ? Math.round((done / total) * 100) : 0}% · {done}/{total}
      </span>
      <ProgressBar
        value={total ? (done / total) * 100 : 0}
        label="Overall core curriculum progress"
      />
      <span>
        Research Progress · {papers ? Math.round((reviewed / papers) * 100) : 0}
        % · {reviewed}/{papers}
      </span>
      <ProgressBar
        value={papers ? (reviewed / papers) * 100 : 0}
        label="Overall research progress"
      />
    </>
  );
}
