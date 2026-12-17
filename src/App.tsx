import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BookOpen,
  CalendarDays,
  Check,
  CircleHelp,
  Expand,
  Flag,
  Save,
  Users,
  Layers3,
  List,
  LoaderCircle,
  Mountain,
  ChevronDown,
  ChevronUp,
  PanelLeftClose,
  PanelLeftOpen,
  LocateFixed,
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
import { topicReadings } from "./study-units";
import { phoneOrbit, usesCoursePreview } from "./course-ring";
import {
  countdown,
  courseCompletionLabel,
  effectiveExam,
  formatDate,
  isComplete,
  isProgrammingWorld,
  metrics,
  readableError,
  toggleTask,
  toggleStudyUnit,
  setTopicLearned,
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
} from "./regions";
import {
  buildWorldLayout,
  worldArtOrder,
  type NavigationTelemetry,
  type ViewMode,
} from "./world-layout";
import { MapNavigation } from "./navigation";
import { comparative, readingHouse, readingProgress, routeLevels } from "./mandatory-readings";
import { withReadingHouses } from "./reading-layout";
import { CourseProgression, courseProgressStats } from "./course-progression";
import { isRetiredDestination } from "./curriculum-cleanup";
import {
  ResearchArchive,
  RelatedResearch,
  type ArchiveScope,
} from "./research-ui";
import { withResearchOutposts } from "./research-layout";
import {
  LessonSession,
  JournalLesson,
  QuizButton,
  LessonHub,
} from "./lesson-library";
import {
  adjacentTopic,
  blocksWorldKeys,
  directionalStep,
  walkDirection,
  walkingStops,
  type TravelKind,
  type WalkDirection,
  type WalkStep,
} from "./walking";
import { GameTourProvider, useGameTour } from "./tour";

import "./research.css";
const GameScene = lazy(() => import("./scene"));

function positionMenuLoader(loader: HTMLDivElement | null, count: number) {
  const app = loader?.closest<HTMLElement>(".in-overworld");
  if (!loader || !app) return;
  const meter = app.querySelector<HTMLElement>(".profile-overall")!;
  const fit = () => {
    const { clientWidth: width, clientHeight: height } = app;
    // Reserve the approved phone meter position until WorldHub takes over.
    const phone = matchMedia("(pointer: coarse)").matches &&
      usesCoursePreview(width, height, true) && Math.min(width, height) < 540;
    if (phone) {
      app.dataset.phoneRing = "";
      const style = getComputedStyle(app);
      const inset = (side: string) => parseFloat(style.getPropertyValue("--safe-" + side)) || 0;
      const top = Math.max(app.querySelector<HTMLElement>(".topbar")!.offsetHeight, inset("top")) + 5;
      const wide = width >= 540;
      const base = Math.min(height - inset("bottom"), wide ? height : app.querySelector<HTMLElement>(".map-controls")!.offsetTop);
      const bottom = base - (wide ? 96 + 8 + 9 : (height <= 680 ? 125 : 151) + 8 + 18);
      const side = Math.max(inset("left"), inset("right"));
      const orbit = phoneOrbit(count, width - 2 * (side + 9), top, bottom, meter.offsetWidth, meter.offsetHeight);
      app.style.setProperty("--orbit-meter", orbit.meter + "px");
    } else if (app.hasAttribute("data-phone-ring")) {
      delete app.dataset.phoneRing;
      app.style.removeProperty("--orbit-meter");
    }
    const bottom = meter.getBoundingClientRect().bottom - app.getBoundingClientRect().top;
    const rowHeight = Math.max(...Array.from(loader.children, child => child.clientHeight));
    loader.style.transform = `translateY(${bottom + 25 + rowHeight / 2 - height / 2}px)`;
  };
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(app);
  observer.observe(meter);
  return () => observer.disconnect();
}

const accents = [
  "#7debd8",
  "#c4a0ff",
  "#d1e39a",
  "#a5c9ff",
  "#f5c68f",
  "#ffbbab",
  "#9ce5e4",
  "#7debd8",
  "#f6c780",
  "#9ee9d5",
];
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
  const practice = tour?.step != null;
  const [data, setData] = useState(initial),
    [worldId, setWorldId] = useState<string | null>(profile.navigation.worldId),
    [lastWorldId, setLastWorldId] = useState(profile.navigation.worldId),
    [savedDestination, setSelected] = useState<string | null>(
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
  const dockOpen = !data.settings.dockCollapsed;
  const dock = useRef<HTMLElement>(null),
    scroll = useRef(0);
  useLayoutEffect(() => {
    if (dockOpen && dock.current) dock.current.scrollLeft = scroll.current;
  }, [dockOpen, worldId]);
  const [region, setRegion] = useState(profile.navigation.region);
  const [leftPanelsHidden, setLeftPanelsHidden] = useState(
    profile.navigation.panelsHidden,
  );
  const [mode, setMode] = useState<ViewMode>(profile.navigation.mode);
  const [tracking, setTracking] = useState(true);
  const [destinationWindow, setDestinationWindow] = useState<string | null>(
    null,
  );
  const onManualCamera = useCallback(() => setTracking(false), []);
  const [travelId, setTravelId] = useState<string | null>(null);
  const [travelKind, setTravelKind] = useState<TravelKind>("fly"),
    [travelCommand, setTravelCommand] = useState(0);
  const travelSequence = useRef(0);
  const checklistOnArrival = useRef<{ id: string; command: number } | null>(
    null,
  );
  const walkStep = useRef<WalkStep | null>(null);
  const lastDirection = useRef<WalkDirection | null>(null);
  const requestTravel = (
    id: string | null,
    kind: TravelKind = "fly",
    openOnArrival = false,
  ) => {
    const command = ++travelSequence.current;
    checklistOnArrival.current = id && openOnArrival ? { id, command } : null;
    setTravelId(id);
    setTravelKind(kind);
    setTravelCommand(command);
    if (kind === "fly") {
      walkStep.current = null;
      lastDirection.current = null;
    }
  };
  const onArrive = useCallback((id: string, command: number) => {
    if (command !== travelSequence.current) return;
    walkStep.current = null;
    const pending = checklistOnArrival.current;
    if (pending?.id !== id || pending.command !== command) return;
    checklistOnArrival.current = null;
    setPanel((current) => current ?? "checklist");
  }, []);
  const telemetry = useRef<NavigationTelemetry>({
    position: [0, 0, 0],
    moving: false,
    arrivedId: "",
    cameraSettled: false,
  });
  const worlds = data.curriculum.worlds.filter((w) =>
      profile.subjectIds.includes(w.id),
    ),
    world = worlds.find((w) => w.id === worldId);
  const listMode = data.settings.listMode || glFailed;
  const layout = useMemo(
    () =>
      world
        ? withReadingHouses(withResearchOutposts(
            buildWorldLayout(world),
            world,
            data.research.catalog,
          ))
        : null,
    [world, data.research.catalog],
  );
  // An older save can refer to the castle by its former gate alias.
  const retiredDestination =
    !!savedDestination && isRetiredDestination(savedDestination);
  const selected = retiredDestination
    ? (world?.levels.find((level) => !isComplete(level, data.progress))?.id ??
      world?.levels.at(-1)?.id ??
      null)
    : savedDestination === "$exam"
      ? layout?.gate
        ? (layout.examTopicId ?? savedDestination)
        : null
      : savedDestination;
  const level = layout?.checkpoints.find((c) => c.id === selected)?.level ?? world?.levels.find((l) => l.id === selected);
  const regions = world ? studyRegions(world) : [];
  const currentRegion = regions[Math.min(region, regions.length - 1)];
  const territories = world ? studyTerritories(world) : [];

  const examCountdown = (course: (typeof worlds)[number]) => {
    const exam = effectiveExam(course, data.progress);
    return exam?.date ? countdown(exam.date) : "Exam date: Unknown";
  };
  const enterWorld = useCallback(
    (id: string) => {
      const destination = data.curriculum.worlds.find((w) => w.id === id);
      if (!destination || !profile.subjectIds.includes(id)) return;
      setWorldId(id);
      setLastWorldId(id);
      const credit = readingProgress(id, data.progress);
      const next = routeLevels(destination.levels).find(
        (l) => !isComplete(l, data.progress) && !(id === comparative && credit.done === credit.total && readingHouse(l.id)),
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
      checklistOnArrival.current = null;
      walkStep.current = null;
      setTracking(true);
      setPanel(null);
      setDestinationWindow(null);
      document.body.style.cursor = "";
    },
    [data.curriculum, data.progress, profile.subjectIds],
  );
  const goHome = useCallback(() => {
    checklistOnArrival.current = null;
    setWorldId(null);
    setSelected(null);
    setDestinationWindow(null);
    setPanel(null);
  }, []);
  const moveToTopic = (id: string, kind: TravelKind, openOnArrival = false) => {
    if (!world) return;
    setRegion(regionForLevel(world, id));
    setSelected(id);
    setMode("explore");
    requestTravel(id, kind, openOnArrival);
    setTracking(true);
  };
  const openLevel = (id: string, kind: TravelKind = "fly") => {
    setDestinationWindow((current) => (current === id ? current : null));
    moveToTopic(id, kind);
    setPanel("checklist");
  };
  const travelToExam = () => {
    if (
      !world ||
      !layout?.gate ||
      metrics(world, data.progress).percent !== 100
    )
      return;
    const examId = layout.examTopicId ?? "$exam";
    setSelected(examId);
    setMode("explore");
    requestTravel(examId);
    setTracking(true);
    setRegion(regions.length - 1);
    setPanel("calendar");
  };
  const pressDestination = (id: string | null) => {
    setDestinationWindow(id);
    if (!id) return;
    if (id === "$exam") {
      travelToExam();
      return;
    }
    const site = layout?.outposts?.find((o) => o.id === id);
    if (site) {
      setSelected(id);
      setRegion(site.regionIndex);
      setMode("explore");
      setTracking(true);
      requestTravel(id);
    } else {
      moveToTopic(id, "fly");
    }
    setPanel(null);
  };
  const openDestinationTopic = (id: string) => {
    setDestinationWindow(id);
    setPanel(null);
    moveToTopic(id, "fly", true);
  };
  const nextTopicFromPanel = (id: string) => {
    if (id === "$exam") {
      setDestinationWindow(layout?.examTopicId ?? id);
      travelToExam();
      return;
    }
    if (level && level.id !== id)
      walkStep.current = { from: level.id, to: id, direction: "forward" };
    moveToTopic(id, "walk");
    setPanel(null);
    setDestinationWindow(id);
  };
  const visitRegion = (index: number) => {
    setDestinationWindow(null);
    setRegion(Math.max(0, index));
    setMode(index < 0 ? "atlas" : "region");
    const destination = layout?.regions[Math.max(0, index)]?.checkpoints[0]?.id ?? null;
    setSelected(destination);
    requestTravel(destination);
    setTracking(true);
    setPanel(null);
  };
  const visitTerritory = (index: number) => {
    const target = territories[index];
    if (!target) return;
    setDestinationWindow(null);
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
      destinationId: retiredDestination ? selected : savedDestination,
      region,
      mode:
        mode === "atlas" ? "atlas" : mode === "region" ? "region" : "explore",
      panelsHidden: leftPanelsHidden,
    }),
    [
      worldId,
      savedDestination,
      retiredDestination,
      selected,
      region,
      mode,
      leftPanelsHidden,
    ],
  );
  const saveNow = useCallback(async () => {
    if (practice) return true;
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
  }, [session, data, navigation, practice]);
  useEffect(() => {
    void saveNow();
  }, [saveNow]);
  const refreshPending = useRef(false);
  const refreshOnline = useEffectEvent((reconnected = false) => {
    if (saving) refreshPending.current = true;
    else if (!saveError || reconnected) void saveNow();
  });
  useEffect(() => {
    if (!saving && refreshPending.current) {
      refreshPending.current = false;
      refreshOnline();
    }
  }, [saving]);
  useEffect(() => {
    if (!(session.repository instanceof OnlineRepository)) return;
    const refresh = () => refreshOnline();
    const off = session.repository.subscribe((online) => refreshOnline(online));
    window.addEventListener("focus", refresh);
    return () => {
      off();
      window.removeEventListener("focus", refresh);
    };
  }, [session]);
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
  const walkTopics = (direction: WalkDirection) => {
    if (!world || !layout) return;
    if (listMode) {
      const next = adjacentTopic(
        routeLevels(world.levels).map((l) => l.id),
        selected,
        direction === "forward" || direction === "right" ? 1 : -1,
      );
      if (next) openLevel(next);
      return;
    }
    const state = telemetry.current;
    const stops = walkingStops(
      layout,
      selected === "$exam" || metrics(world, data.progress).percent === 100,
    );
    const current = selected ?? state.arrivedId;
    const pending = walkStep.current;
    const step = directionalStep(
      stops,
      current,
      direction,
      state.cameraRight ?? [1, 0, 0],
      pending,
      state.moving ? state.position : undefined,
      state.moving && state.motion === "fly" ? state.arrivedId : undefined,
    );
    if (!step) return;
    walkStep.current = step;
    const hub = layout.outposts?.find((o) => o.id === step.to);
    const kind =
      direction === "left" || direction === "right" ? "side" : "walk";
    if (hub || step.to === "$exam") {
      setSelected(step.to);
      setRegion(hub?.regionIndex ?? Math.max(0, regions.length - 1));
      setMode("explore");
      setTracking(true);
      requestTravel(step.to, kind);
      setPanel(null);
      setDestinationWindow(step.to);
    } else openLevel(step.to, kind);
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
      if (document.querySelector("dialog.study-dialog[open]")) return;
      if (e.key === "Escape" && destinationWindow && !panel) {
        setDestinationWindow(null);
        return;
      }
      const direction = walkDirection(e.key);
      if (direction) {
        // The topic dialog focuses its outer shell automatically. Keep walking
        // there, while every actual control (including its move handle) owns its keys.
        const shell =
          panel === "checklist" &&
          e.target instanceof Element &&
          e.target.matches('[role="dialog"].side-panel');
        if (
          !world ||
          e.defaultPrevented ||
          e.isComposing ||
          (blocksWorldKeys(e.target) && !shell) ||
          (panel && panel !== "checklist") ||
          e.ctrlKey ||
          e.metaKey ||
          e.altKey ||
          e.shiftKey
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        // Never allow auto-repeat of an older held key to steal a new turn.
        if (e.repeat && lastDirection.current !== direction) return;
        lastDirection.current = direction;
        walkTopics(direction);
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
      const shortcut = Number.isInteger(n) && worlds.find((w) => w.order === n);
      if (shortcut) enterWorld(shortcut.id);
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
  function markTask(l: Level, id: string, unit?: string[]) {
    if (!world) return;
    const house = readingHouse(l.id);
    if (house?.checks.some(check => check.id === id)) {
      setData(d => ({
        ...d, progress: { ...d.progress,
          readingScopes: { ...d.progress.readingScopes, [id]: !d.progress.readingScopes?.[id] },
        },
      }));
      return;
    }
    const progress = unit
      ? toggleStudyUnit(data.progress, l, unit)
      : toggleTask(
          data.progress,
          world,
          l,
          l.tasks.find((t) => t.id === id)!,
        );
    setData({ ...data, progress });
  }
  const markTopic = (id: string, learned: boolean) => {
    const level = world?.levels.find((l) => l.id === id);
    if (level && world)
      setData({ ...data, progress: setTopicLearned(data.progress, level, learned) });
  };
  const curriculumWorld = world ?? worlds[0];
  const openOutpost = (id: string) => {
    const site = layout?.outposts?.find((o) => o.id === id);
    if (!site) return;
    setDestinationWindow((current) => (current === id ? current : null));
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
    setDestinationWindow(null);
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
    const chosen = trial;
    tour.configure({
      programming: chosen.id === "programming",
      programmingCs: chosen.id === "programming-cs",
      hasResearch: !!chosen.lectureBlocks?.length,
      listMode,
    });
    setDestinationWindow(null);
    setPanel(null);
    if ([0, 3, 10].includes(tour.step)) goHome();
    if ([4, 5, 6, 7, 8, 9].includes(tour.step)) {
      if (world !== chosen) enterWorld(chosen.id);
      setLeftPanelsHidden(tour.step !== 5);
      if (tour.step === 5) setMode("region");
      if (
        tour.step === 6 ||
        (isProgrammingWorld(chosen) && [8, 9].includes(tour.step))
      ) {
        const topic =
          (tour.step === 8
            ? chosen.levels.find((l) => /certificate|academy/i.test(l.title))
            : tour.step === 9
              ? chosen.levels.at(-1)
              : null) ?? chosen.levels.find((l) => !l.resource);
        if (topic) {
          setWorldId(chosen.id);
          setRegion(regionForLevel(chosen, topic.id));
          setSelected(topic.id);
          requestTravel(topic.id);
          setMode("explore");
          setTracking(true);
          setPanel("checklist");
        }
      }
    }
  }, [tour?.step]);
  useEffect(() =>
    tour?.action(async (name) => {
      if (name === "recenter") {
        setTracking(true);
        setReset((v) => v + 1);
      }
      if (name === "walk-next" || name === "walk-back") {
        walkTopics(name === "walk-next" ? "forward" : "back");
        if (!listMode) setPanel(null);
      }
      if (name === "fly-next" && world) {
        const next = adjacentTopic(
          routeLevels(world.levels).map((l) => l.id),
          selected,
          1,
        );
        if (next) {
          openLevel(next);
          if (!listMode) setPanel(null);
        }
      }
      if (name === "strip")
        setData((d) => ({
          ...d,
          settings: { ...d.settings, dockCollapsed: !d.settings.dockCollapsed },
        }));
      if (name === "slides") {
        const slide = document.querySelector<HTMLButtonElement>(
          ".slide-access button",
        );
        if (slide) slide.click();
        else setPanel("checklist");
      }
      if (name === "quiz")
        document
          .querySelector<HTMLButtonElement>(".trial-hub .study-link")
          ?.click();
      if (name === "reading") {
        const list = document.querySelector<HTMLDetailsElement>(
          ".trial-hub .lesson-hub > details",
        );
        if (list) {
          list.open = true;
          const source =
            Array.from(
              list.querySelectorAll<HTMLDetailsElement>(".study-work"),
            ).find((x) =>
              x
                .querySelector("button.study-link")
                ?.textContent?.startsWith("Open reading"),
            ) ?? list.querySelector<HTMLDetailsElement>(".study-work");
          if (source) {
            source.open = true;
            source.scrollIntoView({ block: "nearest" });
            const button =
              source.querySelector<HTMLButtonElement>("button.study-link");
            if (button?.textContent?.startsWith("Open reading")) button.click();
          }
        }
      }
    }),
  );
  const trial =
    worlds.find((w) => w.id === tour?.originId) ??
    worlds.find((w) => !isProgrammingWorld(w)) ??
    worlds[0];
  const demoLesson =
    trial.lectureBlocks?.find((l) =>
      layout?.outposts?.some((o) => o.lectureId === l.id),
    ) ?? trial.lectureBlocks?.[0];
  return (
    <LessonSession
      progress={data.progress}
      research={data.research}
      save={setData}
      openCard={(itemId) => openArchive({ worldId: world?.id, itemId })}
    >
      <main
        className={`app redesigned-map ${dockOpen ? "" : "dock-closed"} ${territories.length ? "has-territories" : ""} ${world ? "in-world" : "in-overworld"} ${leftPanelsHidden ? "left-panels-hidden" : ""} ${listMode ? "list-mode" : ""} ${worlds.length === 1 ? "single-course" : ""} ${data.settings.reducedMotion ? "reduced-motion" : ""}`}
        data-view-mode={mode}
        style={
          {
            "--accent": world ? accents[worldArtOrder(world) - 1] : accents[0],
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
                  <div className="loading-scene" ref={world ? undefined : node => positionMenuLoader(node, worlds.length)}>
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
                  lastWorldId={lastWorldId}
                  progress={data.progress}
                  settings={data.settings}
                  layout={layout}
                  mode={mode}
                  focusId={selected}
                  windowId={destinationWindow}
                  onDestinationPress={pressDestination}
                  onTravel={travelToExam}
                  travelId={travelId}
                  travelKind={travelKind}
                  travelCommand={travelCommand}
                  telemetry={telemetry}
                  tracking={tracking}
                  onManual={onManualCamera}
                  onWorld={enterWorld}
                  onOpenTopic={openDestinationTopic}
                  onArrive={onArrive}
                  onLearned={markTopic}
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
            {world && (
              <button
                className="icon-button"
                aria-label="Lesson journal"
                title="Lesson journal"
                onClick={() =>
                  setPanel(world.levels.length ? "levels" : "curriculum")
                }
              >
                <List size={18} />
              </button>
            )}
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
            aria-controls="world-information"
            onClick={() => setLeftPanelsHidden((hidden) => !hidden)}
          >
            {leftPanelsHidden ? (
              <PanelLeftOpen size={16} />
            ) : (
              <PanelLeftClose size={16} />
            )}
            {leftPanelsHidden
              ? "Show Progression Window"
              : "Hide Progression Window"}
          </button>
        )}
        {world && (
          <section
            id="world-information"
            className="scene-intro progression-window"
            aria-label="Progression Window"
            hidden={leftPanelsHidden}
          >
            <CourseProgression
              world={world}
              progress={data.progress}
            />
          </section>
        )}
        {world && layout && !listMode && world.levels.length > 0 && (
          <MapNavigation
            mode={mode}
            onMode={(next) => {
              setMode(next);
              if (next !== "explore") setDestinationWindow(null);
            }}
          />
        )}
        {!world && (
          <aside className="profile-overall" aria-label="Overall progress">
            <OverallProgress data={data} subjectIds={profile.subjectIds} listMode={listMode} />
          </aside>
        )}
        {listMode && (
          <section
            id={world ? undefined : "study-navigation"}
            tabIndex={-1}
            className="fallback-map"
            aria-label="Accessible study map"
          >
            <div className="fallback-heading">
              <Mountain size={22} />
              <h2>
                {glFailed
                  ? "Your study map · 3D unavailable"
                  : "Your study map"}
              </h2>
            </div>
            {world ? (
              <>
                {world.levels.length ? (
                  routeLevels(world.lectureBlocks?.length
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
                        {isComplete(l, data.progress)
                          ? "Completed"
                          : "Available"}
                      </small>
                    </button>
                  ))
                ) : (
                  <div className="fallback-pending">
                    <p>
                      Syllabus pending. Add your real lessons when they’re
                      ready.
                    </p>
                    <button
                      className="button primary"
                      onClick={() => setPanel("curriculum")}
                    >
                      Add lessons
                    </button>
                  </div>
                )}
                {layout?.outposts
                  ?.slice()
                  .sort(
                    (a, b) =>
                      Number(b.lectureId === currentRegion?.id) -
                      Number(a.lectureId === currentRegion?.id),
                  )
                  .map((o) => {
                    const reviews = researchMetrics(
                      data.research,
                      world.id,
                      o.lectureId,
                    );
                    return (
                      <div key={o.id}>
                        <button
                          className="fallback-level"
                          onClick={() => openOutpost(o.id)}
                        >
                          <BookOpen size={18} />
                          <strong>
                            Research and Quiz Hub · {o.title} · Open Research
                            Papers
                          </strong>
                          <small>
                            {reviews.done}/{reviews.total} reviewed
                          </small>
                        </button>
                        <QuizButton id={o.lectureId} />
                      </div>
                    );
                  })}
                {currentRegion &&
                  !layout?.outposts?.some(
                    (o) => o.lectureId === currentRegion.id,
                  ) && <QuizButton id={currentRegion.id} />}
                {world.hasFinalExam !== false && (
                  <button
                    className="button"
                    onClick={() => setPanel("calendar")}
                  >
                    <Flag size={16} />
                    Exam Gate · {examCountdown(world)}
                  </button>
                )}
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
                    <span>{String(w.order).padStart(2, "0")}</span>
                    <strong>{w.title}</strong>
                    <small>{courseCompletionLabel(w, progress.percent)}</small>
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
            <LocateFixed size={18} />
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
        {world && (
          <footer id="study-navigation" tabIndex={-1} className="bottom-hud">
            <button
              type="button"
              className="dock-toggle"
              aria-expanded={dockOpen}
              aria-controls="course-dock"
              aria-label={
                dockOpen ? "Hide course navigation" : "Show course navigation"
              }
              onClick={() =>
                setData((d) => ({
                  ...d,
                  settings: { ...d.settings, dockCollapsed: dockOpen },
                }))
              }
            >
              {dockOpen ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
            </button>
            <nav
              ref={dock}
              onScroll={(e) => {
                if (!e.currentTarget.hidden)
                  scroll.current = e.currentTarget.scrollLeft;
              }}
              id="course-dock"
              hidden={!dockOpen}
              className="world-dock"
              aria-label="Study worlds"
            >
              {worlds.map((w) => {
                const p = metrics(w, data.progress);
                const exam = effectiveExam(w, data.progress);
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
                    <span className="dock-number">
                      {String(w.order).padStart(2, "0")}
                    </span>
                    <span className="dock-copy">
                      <strong>{w.title}</strong>
                      <span>
                        {courseCompletionLabel(w, p.percent)}
                        {exam?.date && (
                          <span className="dock-date">
                            {formatDate(exam.date)}
                          </span>
                        )}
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
        )}
        {practice && (tour?.step === 8 || tour?.step === 9) && demoLesson && (
          <section
            data-scene-ui
            data-no-world-keys
            className="daily-card trial-hub"
          >
            <strong>Research and Quiz Hub</strong>
            <p>{demoLesson.title}</p>
            <LessonHub id={demoLesson.id} />
          </section>
        )}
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
            saveStatus={saveError?"error":saving?"saving":"saved"}
            savedRecords={session.profile.research.records}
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
                papers={
                  level.resource?.kind === "reading"
                    ? level.resource.papers
                    : undefined
                }
                onOpen={(id) => openArchive({ worldId: world.id, itemId: id })}
              />
            }
            data={data}
            world={world}
            level={level}
            atExamDestination={layout?.examTopicId === level.id}
            onToggle={markTask}
            onPanelBounds={(bounds) =>
              setData((d) => ({
                ...d,
                settings: { ...d.settings, topicPanel: bounds },
              }))
            }
            onClose={() => setPanel(null)}
            onEdit={() => setPanel("curriculum")}
            onExam={() => setPanel("calendar")}
            onNext={nextTopicFromPanel}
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
              {regions.map((r, i) => {
                const hub = layout?.outposts?.find((o) => o.lectureId === r.id);
                return (
                  <section key={r.id} className="journal-region">
                    {world.lectureBlocks?.length ? (
                      <div className="journal-region-heading">
                        <button onClick={() => visitRegion(i)}>
                          {r.title}
                        </button>
                        <span>
                          {regionProgress(
                            r,
                            world,
                            data.progress,
                          ).percent.toFixed(1)}
                          %
                        </span>
                      </div>
                    ) : null}
                    {routeLevels(r.levels).map((l) => {
                      const units = topicReadings(l);
                      return (
                        <button
                          className="journal-level"
                          key={l.id}
                          onClick={() => openLevel(l.id)}
                        >
                          <span
                            className={
                              isComplete(l, data.progress)
                                ? "completed-icon"
                                : ""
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
                              {readingHouse(l.id) || l.resource?.kind === "completion"
                                ? isComplete(l, data.progress)
                                  ? "Completed"
                                  : "Not completed"
                                : units.length
                                  ? `${units.filter((u) => u.taskIds.every((id) => data.progress.tasks[id])).length}/${units.length} learning units`
                                  : `${l.tasks.filter((t) => t.required && data.progress.tasks[t.id]).length}/${l.tasks.filter((t) => t.required).length} tasks complete`}
                            </small>
                          </span>
                        </button>
                      );
                    })}
                    {hub && (
                      <button
                        className="journal-level"
                        onClick={() =>
                          listMode
                            ? openOutpost(hub.id)
                            : pressDestination(hub.id)
                        }
                        aria-label={`Research and Quiz Hub · ${hub.title}`}
                      >
                        <span>
                          <BookOpen size={16} />
                        </span>
                        <strong>Research and Quiz Hub</strong>
                        <small>Open Research Papers</small>
                      </button>
                    )}
                    {hub ? (
                      <QuizButton id={r.id} />
                    ) : (
                      <JournalLesson id={r.id} />
                    )}
                  </section>
                );
              })}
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
    </LessonSession>
  );
}
function OverallProgress({
  data,
  subjectIds,
  listMode,
}: {
  listMode: boolean;
  data: SaveData;
  subjectIds: string[];
}) {
  const worlds = data.curriculum.worlds.filter((w) =>
    subjectIds.includes(w.id),
  );
  if (!listMode) {
    const lessons = worlds.map((w) => courseProgressStats(w, data.progress)[0]);
    const remaining = worlds.some(w => w.id === comparative) && lessons.every(l => l.done === l.total)
      ? 2 - readingProgress(comparative, data.progress).done : 0;
    return (
      <OverallMeter
        title="Core Curriculum Progress"
        lessons
        remaining={remaining}
        count={lessons.reduce((sum, lesson) => sum + lesson.done, 0)}
        total={lessons.reduce((sum, lesson) => sum + lesson.total, 0)}
      />
    );
  }
  const core = worlds.map((w) => metrics(w, data.progress)),
    research = worlds.map((w) => researchMetrics(data.research, w.id));
  const done = core.reduce((n, m) => n + m.done, 0),
    total = core.reduce((n, m) => n + m.total, 0),
    reviewed = research.reduce((n, m) => n + m.done, 0),
    papers = research.reduce((n, m) => n + m.total, 0);
  return (
    <>
      <OverallMeter
        title="Core Curriculum Progress"
        count={done}
        total={total}
        guard={worlds.some((w, index) =>
          readingProgress(w.id, data.progress).total > 0 && core[index].done < core[index].total
        )}
      />
      <OverallMeter title="Research Progress" count={reviewed} total={papers} />
    </>
  );
}

function OverallMeter({
  lessons,
  remaining = 0,
  guard = false,
  title,
  count,
  total,
}: {
  lessons?: boolean;
  remaining?: number;
  guard?: boolean;
  title: string;
  count: number;
  total: number;
}) {
  const raw = total ? (count / total) * 100 : 0;
  const percent = remaining || (guard && Math.round(raw) === 100) ? 99 : raw;
  return (
    <div className="overall-meter">
      <div className="overall-reading">
        <span>{title}</span>
        <strong>{Math.round(percent)}%</strong>
        <span className="overall-count">
          {count}/{total}{lessons ? " lessons completed" : ""}
          {!!remaining && <span className="readings-left"> · {remaining} {remaining === 1 ? "reading" : "readings"} left</span>}
        </span>
      </div>
      <ProgressBar value={percent} label={`Overall ${title.toLowerCase()}`} />
    </div>
  );
}
