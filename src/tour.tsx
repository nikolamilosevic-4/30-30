import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { ProfileNavigation } from "./profiles";
import { readableError } from "./domain";
import "./tour.css";

type Finish = (
  status: "completed" | "skipped",
  origin: ProfileNavigation | null,
) => Promise<void>;
type TourEnvironment = {
  programming: boolean;
  hasResearch: boolean;
  listMode: boolean;
};
interface TourControl {
  step: number | null;
  owner: string;
  returnVersion: number;
  busy: boolean;
  error: string;
  environment: TourEnvironment;
  begin(owner: string, origin: ProfileNavigation): void;
  go(step: number | null): Promise<void>;
  beforeChange(fn: () => Promise<boolean>): () => void;
  onFinish(fn: Finish): () => void;
  action(fn: (name: string) => void | Promise<void>): () => void;
  demonstrate(name: string): Promise<void>;
  configure(environment: TourEnvironment): void;
}
export const TourContext = createContext<TourControl | null>(null);
export const useGameTour = () => useContext(TourContext);
export function GameTourProvider({ children }: { children: ReactNode }) {
  const [step, setStep] = useState<number | null>(null),
    [owner, setOwner] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [returnVersion, setReturnVersion] = useState(0),
    [environment, configure] = useState<TourEnvironment>({
      programming: false,
      hasResearch: true,
      listMode: false,
    });
  const origin = useRef<ProfileNavigation | null>(null),
    saving = useRef(false),
    before = useRef<(() => Promise<boolean>) | null>(null),
    finish = useRef<Finish | null>(null),
    demo = useRef<((name: string) => void | Promise<void>) | null>(null);
  const beforeChange = useCallback((fn: () => Promise<boolean>) => {
    before.current = fn;
    return () => {
      if (before.current === fn) before.current = null;
    };
  }, []);
  const onFinish = useCallback((fn: Finish) => {
    finish.current = fn;
    return () => {
      if (finish.current === fn) finish.current = null;
    };
  }, []);
  const action = useCallback((fn: (name: string) => void | Promise<void>) => {
    demo.current = fn;
    return () => {
      if (demo.current === fn) demo.current = null;
    };
  }, []);
  const begin = useCallback((id: string, navigation: ProfileNavigation) => {
    origin.current = { ...navigation };
    setOwner(id);
    setError("");
    setStep(0);
  }, []);
  const go = useCallback(async (next: number | null) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      if (before.current && !(await before.current()))
        throw Error("Save your current changes before continuing the tour.");
      if (next === null || next === 13) {
        if (!finish.current) throw Error("Profile is not ready. Try again.");
        await finish.current(
          next === 13 ? "completed" : "skipped",
          origin.current,
        );
        setStep(null);
        setReturnVersion((v) => v + 1);
      } else setStep(Math.max(0, Math.min(12, next)));
    } catch (e) {
      setError(readableError(e));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }, []);
  const demonstrate = useCallback(async (name: string) => {
    try {
      await demo.current?.(name);
    } catch (e) {
      setError(readableError(e));
    }
  }, []);
  const value = useMemo(
    () => ({
      step,
      owner,
      returnVersion,
      busy,
      error,
      environment,
      begin,
      go,
      beforeChange,
      onFinish,
      action,
      demonstrate,
      configure,
    }),
    [
      step,
      owner,
      returnVersion,
      busy,
      error,
      environment,
      begin,
      go,
      beforeChange,
      onFinish,
      action,
      demonstrate,
    ],
  );
  return (
    <TourContext.Provider value={value}>
      {children}
      <TourOverlay />
    </TourContext.Provider>
  );
}

export function tourSteps(env: TourEnvironment, owner: string) {
  return [
    {
      title: "Welcome & academic foundation",
      target: ".scene-intro",
      text: "Road to 30/30 is our shared aim of earning the maximum grade in each course. These worlds follow our supplied curricula and lecture-slide references, with comprehensive coverage as the goal. Research adds context; it is not compulsory curriculum.",
    },
    {
      title: "Competitive progress",
      target: `[data-profile-id="${owner}"]`,
      text: "Your profile score is the equal-weight average of Neural Foundations and Foundations of Cognitive Psychology and Neuroscience I. Research and other courses do not count; N/A means both shared courses are not selected. Compare progress to encourage each other—these scores are local to this browser for now.",
    },
    {
      title: "Community Board",
      target: ".community-board",
      text: "Open the board to share study tips, questions, encouragement, resources or prayer requests, and reply to classmates. Select your own profile before posting; only your local identity can edit its messages. This tour allows drafts but publishes nothing.",
    },
    {
      title: "Course worlds",
      target: ".world-dock",
      text: "Choose one of your selected courses to enter its world. Each course shows its own study completion; hiding a course later keeps its saved progress.",
    },
    {
      title: "World navigation",
      target: env.listMode ? ".fallback-map" : ".three-world canvas",
      text: env.listMode
        ? "You are using the accessible list view, which keeps all topics available without 3D. Settings lets you return to 3D, where dragging rotates, right-dragging pans and scrolling zooms."
        : "Drag to rotate, right-drag to pan and scroll to zoom; on touch screens use one finger to rotate and two to pan or zoom. Try the camera, then recenter whenever you need.",
    },
    {
      title: "Navigation modes",
      target: env.listMode ? ".fallback-map" : ".exploration-modes",
      text: env.listMode
        ? "The list view follows the same courses, lessons and topics. In 3D, Course Overview frames the whole world, Lesson Overview frames a lecture and Explore Mini Topics focuses on individual topics."
        : "Course Overview frames the whole world; Lesson Overview frames a lecture; Explore Mini Topics focuses on individual topics. Pan, rotate and zoom freely in each mode—try switching between them.",
    },
    {
      title: "Topics & subtopics",
      target: ".side-panel .panel-body",
      text: env.programming
        ? "Programming follows the supplied assignment and milestone tasks; six task names remain provisional. Open a topic and tick only work you have actually completed. Every topic is accessible in any order."
        : "Each topic opens its own checklist with the supplied slide references and presentation filenames where available. Tick only material you have studied; the tour never completes it for you. All topics are accessible in any order.",
    },
    {
      title: "Avatar movement",
      target: env.listMode ? ".fallback-map" : ".three-world canvas",
      text: env.listMode
        ? "↑ selects the next topic and ↓ selects the previous one, without changing completion. In 3D those keys walk along the roads, while clicking a destination triggers fast direct levitation."
        : "↑ walks to the next topic and ↓ walks back along the roads, including between lessons; details update immediately. Clicking any destination keeps the fast direct levitation. Try both—neither action completes study tasks.",
    },
    {
      title: "Research Archive",
      target: env.hasResearch ? ".research-card" : ".research-archive",
      text: env.hasResearch
        ? "Each research card keeps its citation, lecture sources, review state, personal journal and optional PDF or article link together. Paper review and lecture-context review are distinct, and research progress is separate from course completion. Try opening the journal fields or source details."
        : "Research references appear here when supplied for your selected courses; your current course has none. Cards support citations, private journals, PDFs and links, with review progress tracked separately from core study.",
    },
    {
      title: "Exam calendar",
      target: ".exam-row",
      text: "Check exam countdowns, registration windows and your registration status here. Registration tracking records your own reminder state; it does not register you with the university. Exam results are recorded separately from study completion.",
    },
    {
      title: "Progress tracking",
      target: ".profile-overall",
      text: "Course completion is completed required tasks divided by all required tasks. Overall study progress includes only your selected courses; the shared-course comparison gives its two courses equal weight. Completion measures study coverage, not a predicted exam grade—or your height.",
    },
    {
      title: "Saving & backups",
      target: ".save-button",
      text: "Changes save automatically; Save gives an explicit confirmation only after storage succeeds. Your data and PDFs stay in this browser at this address. Use Manage profile to export or import a backup before changing devices or clearing browser data.",
    },
    {
      title: "Profile management",
      target: ".profile-editor",
      text: "Preview another avatar here; Save profile commits your choice. You can also edit your name, select courses and export a personal backup; importing is available after the tour. Switching profiles saves first, and each player keeps independent progress and private notes.",
    },
  ];
}
type Rect = { top: number; left: number; width: number; height: number };
function TourOverlay() {
  const tour = useGameTour()!,
    [rect, setRect] = useState<Rect | null>(null),
    [view, setView] = useState({ width: 1200, height: 800 }),
    card = useRef<HTMLElement>(null),
    targetRef = useRef<HTMLElement | null>(null);
  const current =
    tour.step === null
      ? null
      : tourSteps(tour.environment, tour.owner)[tour.step];
  useEffect(() => {
    if (!current) {
      setRect(null);
      return;
    }
    let first = true;
    const measure = () => {
      const el = document.querySelector<HTMLElement>(current.target);
      targetRef.current = el;
      const width = window.innerWidth,
        height = window.innerHeight;
      setView((v) =>
        v.width === width && v.height === height ? v : { width, height },
      );
      if (!el || !el.getClientRects().length) {
        setRect(null);
        return;
      }
      if (first) {
        first = false;
        if (!(el instanceof HTMLCanvasElement))
          el.scrollIntoView({
            block: el.offsetHeight > height * 0.6 ? "start" : "center",
            behavior: "instant",
          });
      }
      let r = el.getBoundingClientRect();
      const tip = el.querySelector<HTMLElement>(".score-details.expanded");
      if (tip) {
        const t = tip.getBoundingClientRect();
        r = new DOMRect(
          Math.min(r.left, t.left),
          Math.min(r.top, t.top),
          Math.max(r.right, t.right) - Math.min(r.left, t.left),
          Math.max(r.bottom, t.bottom) - Math.min(r.top, t.top),
        );
      }
      const canvas = el instanceof HTMLCanvasElement;
      const left = canvas ? (width < 700 ? 12 : 100) : Math.max(8, r.left - 7),
        top = canvas ? 110 : Math.max(8, r.top - 7);
      const right = canvas ? width - 18 : Math.min(width - 8, r.right + 7),
        bottom = canvas ? height - 160 : Math.min(height - 8, r.bottom + 7);
      const next = {
        left,
        top,
        width: Math.max(0, right - left),
        height: Math.max(0, bottom - top),
      };
      setRect((old) =>
        old &&
        Object.keys(next).every(
          (key) =>
            Math.abs(old[key as keyof Rect] - next[key as keyof Rect]) < 1,
        )
          ? old
          : next,
      );
    };
    measure();
    const timer = setInterval(measure, 100);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [current?.target, tour.step]);
  useEffect(() => {
    if (tour.step === null) return;
    const timer = setTimeout(
      () =>
        card.current
          ?.querySelector<HTMLButtonElement>(".tour-next")
          ?.focus({ preventScroll: true }),
      120,
    );
    const tab = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const selector =
        'button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]';
      const target = targetRef.current;
      const elements = [
        ...(target?.matches(selector) ? [target] : []),
        ...(target?.querySelectorAll<HTMLElement>(selector) ?? []),
        ...(card.current?.querySelectorAll<HTMLElement>(selector) ?? []),
      ].filter((n) => n.getClientRects().length);
      if (!elements.length) return;
      e.preventDefault();
      e.stopPropagation();
      const i = elements.indexOf(document.activeElement as HTMLElement),
        next = (i + (e.shiftKey ? -1 : 1) + elements.length) % elements.length;
      elements[next].focus({ preventScroll: true });
    };
    document.addEventListener("keydown", tab, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", tab, true);
    };
  }, [tour.step]);
  if (!current || tour.step === null) return null;
  const width = Math.min(370, view.width - 24),
    height = card.current?.offsetHeight ?? 260;
  let left = Math.max(12, (view.width - width) / 2),
    top = Math.max(12, view.height - height - 18);
  if (rect && view.width >= 700) {
    if (view.width - rect.left - rect.width > width + 24) {
      left = rect.left + rect.width + 16;
      top = Math.max(16, Math.min(view.height - height - 16, rect.top));
    } else if (rect.left > width + 24) {
      left = rect.left - width - 16;
      top = Math.max(16, Math.min(view.height - height - 16, rect.top));
    } else if (rect.top > height + 24) top = rect.top - height - 16;
    else if (view.height - rect.top - rect.height > height + 24)
      top = rect.top + rect.height + 16;
  } else if (rect && rect.top > height + 32) top = 14;
  const shades = rect
    ? [
        { top: 0, left: 0, width: view.width, height: rect.top },
        { top: rect.top, left: 0, width: rect.left, height: rect.height },
        {
          top: rect.top,
          left: rect.left + rect.width,
          width: Math.max(0, view.width - rect.left - rect.width),
          height: rect.height,
        },
        {
          top: rect.top + rect.height,
          left: 0,
          width: view.width,
          height: Math.max(0, view.height - rect.top - rect.height),
        },
      ]
    : [{ top: 0, left: 0, width: view.width, height: view.height }];
  return createPortal(
    <div className="game-tour" data-game-tour data-tour-step={tour.step + 1}>
      {shades.map((style, i) => (
        <div key={i} className="tour-shade" style={style} />
      ))}
      {rect && <div className="tour-outline" style={rect} />}
      <section
        ref={card}
        className="tour-card"
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        style={{ left, top, width }}
      >
        <header>
          <span>Game Tour</span>
          <span>{tour.step + 1}/13</span>
        </header>
        <h2 id="tour-title">{current.title}</h2>
        <p>{current.text}</p>
        <div className="tour-demos">
          {tour.step === 4 && !tour.environment.listMode && (
            <button onClick={() => void tour.demonstrate("recenter")}>
              Recenter camera
            </button>
          )}
          {tour.step === 7 && (
            <>
              <button onClick={() => void tour.demonstrate("walk-next")}>
                Walk ↑
              </button>
              <button onClick={() => void tour.demonstrate("walk-back")}>
                Walk ↓
              </button>
              <button onClick={() => void tour.demonstrate("fly-next")}>
                Levitate to next
              </button>
            </>
          )}
          {tour.step === 8 && tour.environment.hasResearch && (
            <button onClick={() => void tour.demonstrate("journal")}>
              Show journal fields
            </button>
          )}
          {tour.step === 11 && (
            <button onClick={() => void tour.demonstrate("save")}>
              Save now
            </button>
          )}
        </div>
        {tour.error && (
          <p className="error" role="alert">
            {tour.error}
          </p>
        )}
        <footer>
          <button
            disabled={tour.busy}
            className="tour-skip"
            onClick={() => void tour.go(null)}
          >
            Skip Tour
          </button>
          <button
            disabled={tour.busy || tour.step === 0}
            onClick={() => void tour.go(tour.step! - 1)}
          >
            Back
          </button>
          <button
            disabled={tour.busy}
            className="tour-next"
            onClick={() => void tour.go(tour.step! + 1)}
          >
            {tour.step === 12 ? "Finish" : "Next"}
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
