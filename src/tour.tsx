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
  programmingCs?: boolean;
  examCourses?: boolean;
  hasResearch: boolean;
  listMode: boolean;
};
interface TourControl {
  step: number | null;
  owner: string;
  originId?: string | null;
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
      if (next === null || next === 12) {
        if (!finish.current) throw Error("Profile is not ready. Try again.");
        await finish.current(
          next === 12 ? "completed" : "skipped",
          origin.current,
        );
        setStep(null);
        setReturnVersion((v) => v + 1);
      } else setStep(Math.max(0, Math.min(11, next)));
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
      originId: origin.current?.worldId,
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

export function tourSteps(env: TourEnvironment) {
  const programming = env.programming || env.programmingCs;
  const phone =
    typeof window !== "undefined" &&
    window.matchMedia?.("(pointer:coarse), (max-width:700px)")?.matches;
  const scene = env.listMode ? ".fallback-map" : ".three-world canvas";
  const checklist = ".side-panel";
  return [
    {
      title: "Road to 30/30",
      target: ".topbar .brand",
      text: "30/30 is the maximum grade. The bars track coverage. Practice here without changing your work.",
    },
    {
      title: "Choose your profile",
      target: ".ranks-button",
      text: "Select your avatar to enter. Leaderboard is optional. It counts Neural Foundations, Cognitive Psychology and Neuroscience I, and one MATLAB course equally.",
    },
    {
      title: "Community Board",
      target: ".community-board",
      text: "Open the board to read group discussions and reply. Your notes stay private.",
    },
    {
      title: "Course map",
      target: ".profile-overall",
      text:
        (env.listMode
          ? "Choose a course from the list."
          : phone
            ? "Tap an island, then open the course."
            : "Select an island to enter its course.") +
        " The two bars track core work and research separately.",
    },
    {
      title: "Look around",
      target: scene,
      text: env.listMode
        ? "Select a topic from the list. Switch to 3D in Settings when available."
        : phone
          ? "Drag to pan. With two fingers, twist to rotate, slide up or down to tilt, or pinch to zoom. Tap to select. Recenter returns to your explorer."
          : "Drag to pan. Right-drag or Shift-drag sideways to rotate and up or down to tilt. Scroll or pinch to zoom. Click to select. Recenter returns to your explorer.",
    },
    {
      title: "Find a field",
      target: env.listMode ? ".dock-toggle" : ".exploration-modes",
      text: "Course Overview shows the route. Lesson Overview focuses on one field. Use the bottom chevron to hide or restore courses.",
    },
    {
      title: programming ? "Exercises" : "Topics and subtopics",
      target: checklist,
      text: programming
        ? "Follow the exercise instructions. Tick completed tasks, then use Next Topic."
        : "Choose View Slide. Try the arrows and +, then close to return. Tick the checkbox and use Next Topic.",
    },
    {
      title: "Travel",
      target: scene,
      text: env.listMode
        ? "Use the arrows to move between topics. Change direction to reverse immediately."
        : (phone ? "Tap" : "Click") +
          " a house to fly there. Open Topic shows its checklist. Walk across bridges with ↑ ↓ ← → and press the opposite arrow to reverse.",
    },
    programming
      ? {
          title: "MATLAB Academy",
          target: checklist,
          text: "Use the course checklist to track Academy work separately from worksheets.",
        }
      : {
          title: "Research and Quiz Hub",
          target: ".trial-hub",
          text: "Open Research Papers at the end of a field. Look for required readings, optional papers and slide citations. In the Archive, search by course or lecture, tick papers you’ve read and keep private notes.",
        },
    programming
      ? {
          title: env.programmingCs ? "Course test" : "Final assessment",
          target: checklist,
          text: env.programmingCs
            ? "Tick the course test when complete. It is separate from MATLAB Academy."
            : "The castle opens your final assessment. Check dates in Exam calendar.",
        }
      : {
          title: "Lesson Quiz",
          target: ".trial-hub",
          text: "Choose Easy, Medium or Difficult. Answer, read feedback and return from supporting slides. Save result shows latest and best. Choose again to retry. Quizzes never affect study or research progress. Tour results are temporary.",
        },
    {
      title: "Saving and backups",
      target: ".save-button",
      text: "Changes save automatically. Save confirms the time. Manage Profiles lets you export a backup. Replay from Game Tour.",
    },
    {
      title: "Profile settings",
      target: ".profile-editor",
      text: "Preview avatars and courses here. After the tour, use Manage Profiles to save changes.",
    },
  ];
}
type Rect = { top: number; left: number; width: number; height: number };
function TourOverlay() {
  const tour = useGameTour()!,
    [ready, setReady] = useState(false),
    [rect, setRect] = useState<Rect | null>(null),
    [view, setView] = useState({ width: 1200, height: 800 }),
    card = useRef<HTMLElement>(null),
    targetRef = useRef<HTMLElement | null>(null);
  const current =
    tour.step === null ? null : tourSteps(tour.environment)[tour.step];
  useEffect(() => {
    if (!current) {
      setRect(null);
      return;
    }
    let first = true;
    const measure = () => {
      const el =
        document.querySelector<HTMLElement>(current.target) ??
        (tour.step === 6
          ? document.querySelector<HTMLElement>(
              ".side-panel .panel-body,.three-world canvas,.fallback-map",
            )
          : null);
      setReady(
        !!el &&
          (tour.step === 6
            ? !!el.querySelector(".slide-access button")
            : tour.step === 8
              ? !!el.querySelector(".study-work")
              : tour.step === 9
                ? !!el.querySelector(".lesson-hub .study-link")
                : true),
      );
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
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        void tour.go(null);
        return;
      }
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
          <span>
            {tour.step + 1}/12{" "}
            <button aria-label="Close tour" onClick={() => void tour.go(null)}>
              ×
            </button>
          </span>
        </header>
        <h2 id="tour-title">{current.title}</h2>
        <p>{current.text}</p>
        <div className="tour-demos">
          {tour.step === 3 && (
            <button onClick={() => void tour.go(4)}>Enter course</button>
          )}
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
          {tour.step === 5 && (
            <button onClick={() => void tour.demonstrate("strip")}>
              Toggle course strip
            </button>
          )}
          {tour.environment.hasResearch && tour.step === 6 && (
            <button
              disabled={!ready}
              onClick={() => void tour.demonstrate("slides")}
            >
              View Slide
            </button>
          )}
          {tour.environment.hasResearch && tour.step === 8 && (
            <button
              disabled={!ready}
              onClick={() => void tour.demonstrate("reading")}
            >
              Open Research Papers
            </button>
          )}
          {tour.environment.hasResearch && tour.step === 9 && (
            <button
              disabled={!ready}
              onClick={() => void tour.demonstrate("quiz")}
            >
              Lesson Quiz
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
            {tour.step === 11 ? "Finish" : "Next"}
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
