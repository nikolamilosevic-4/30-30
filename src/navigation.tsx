import { useEffect, useRef, type RefObject } from "react";
import { researchMetrics, type ResearchState } from "./research";
import {
  Map,
  Mountain,
  Compass,
  ArrowRight,
  BookOpen,
  Check,
} from "lucide-react";
import { isComplete, metrics, type Progress, type World } from "./domain";
import type {
  NavigationTelemetry,
  ViewMode,
  WorldLayout,
} from "./world-layout";
export function MapNavigation({
  research,
  onOutpost,
  world,
  layout,
  progress,
  mode,
  focusId,
  onMode,
  onFocus,
  onLevel,
  onTravel,
  telemetry,
  panelsHidden,
}: {
  research: ResearchState;
  onOutpost: (id: string) => void;
  world: World;
  layout: WorldLayout;
  progress: Progress;
  region: number;
  mode: ViewMode;
  focusId: string | null;
  onMode: (mode: ViewMode) => void;
  onFocus: (id: string) => void;
  onLevel: (id: string) => void;
  onTravel: (id: string) => void;
  telemetry: RefObject<NavigationTelemetry>;
  panelsHidden: boolean;
}) {
  const focus = layout.checkpoints.find((c) => c.id === focusId),
    outposts = layout.outposts ?? [],
    outpost = outposts.find((o) => o.id === focusId),
    travelState = useRef<HTMLSpanElement>(null);
  const researchProgress = outpost
    ? researchMetrics(research, world.id, outpost.lectureId)
    : null;
  useEffect(() => {
    const timer = setInterval(() => {
      if (travelState.current)
        travelState.current.textContent = telemetry.current.moving
          ? telemetry.current.motion === "walk" ? "Walking…" : "In flight…"
          : outpost
            ? `${researchProgress?.done}/${researchProgress?.total} reviewed`
            : focus
              ? `${focus.level.tasks.filter((t) => progress.tasks[t.id]).length}/${focus.level.tasks.length} ${world.id === "programming" ? "tasks" : "subtopics"}`
              : "";
    }, 120);
    return () => clearInterval(timer);
  }, [telemetry, outpost, researchProgress, focus, progress, world.id]);
  return (
    <>
      <nav className="exploration-modes" aria-label="3D exploration modes">
        <button onClick={() => onMode("atlas")} aria-pressed={mode === "atlas"}>
          <Map size={15} />
          Course Overview
        </button>
        <button
          onClick={() => onMode("region")}
          aria-pressed={mode === "region"}
        >
          <Mountain size={15} />
          Lesson Overview
        </button>
        <button
          onClick={() => onMode("explore")}
          aria-pressed={mode === "explore"}
        >
          <Compass size={15} />
          Explore Mini Topics
        </button>
      </nav>
      <div id="destination-controls" hidden={panelsHidden}>
        <div className="checkpoint-picker">
          <label htmlFor="checkpoint-destination">Choose a destination</label>
          <select
            id="checkpoint-destination"
            aria-label="Explore a topic"
            value={focusId ?? ""}
            onChange={(e) => onFocus(e.target.value)}
          >
            <option value="" disabled>
              Choose a topic
            </option>
            {layout.regions.map((r) => (
              <optgroup key={r.id} label={r.title}>
                {r.checkpoints.map((cp) => (
                  <option key={cp.id} value={cp.id}>
                    {String(cp.level.order).padStart(2, "0")} · {cp.level.title}
                  </option>
                ))}
              </optgroup>
            ))}
            <option value="$exam">Final destination · Final Exam Gate</option>
            {!!outposts.length && (
              <optgroup label="Research outposts">
                {outposts.map((o) => (
                  <option key={o.id} value={o.id}>
                    Research Outpost · {o.title}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>
        {outpost && researchProgress && mode === "explore" && (
          <aside
            className="destination-card research-destination"
            aria-label="Selected research outpost"
          >
            <span className="destination-number">
              <BookOpen size={24} />
            </span>
            <div>
              <small>
                RESEARCH OUTPOST · {researchProgress.percent.toFixed(1)}%
                REVIEWED
              </small>
              <strong>{outpost.title}</strong>
              <span ref={travelState} className="travel-state">
                Always accessible · {researchProgress.done}/
                {researchProgress.total} review cards
              </span>
            </div>
            <button
              onClick={() => onOutpost(outpost.id)}
              aria-label="Open outpost research journal"
              title="Open research journal"
            >
              <BookOpen size={18} />
            </button>
            <button
              onClick={() => onTravel(outpost.id)}
              aria-label="Travel to research outpost"
              title="Travel to research outpost"
            >
              <ArrowRight size={19} />
            </button>
          </aside>
        )}
        {focusId === "$exam" && mode === "explore" && (
          <aside
            className="destination-card"
            aria-label="Selected final destination"
          >
            <span className="destination-number">✦</span>
            <div>
              <small>
                FINAL DESTINATION ·{" "}
                {(metrics(world, progress).percent ?? 0).toFixed(1)}% PREPARED
              </small>
              <strong>Final Exam Gate</strong>
              <span className="travel-state">
                Complete every topic to travel here. Select the monument for
                exam details.
              </span>
            </div>
            <button
              disabled={metrics(world, progress).percent !== 100}
              onClick={() => onTravel("$exam")}
              aria-label="Travel to Final Exam Gate"
            >
              <ArrowRight size={19} />
            </button>
          </aside>
        )}
        {focus && mode === "explore" && (
          <aside className="destination-card" aria-label="Selected topic">
            <span className="destination-number">
              {String(focus.level.order).padStart(2, "0")}
            </span>
            <div>
              <small>
                {layout.regions[focus.regionIndex].title} ·{" "}
                {isComplete(focus.level, progress) ? "COMPLETED" : "AVAILABLE"}
              </small>
              <strong>{focus.level.title}</strong>
              <span ref={travelState} className="travel-state"></span>
            </div>
            <button
              onClick={() => onLevel(focus.id)}
              title="Open topic checklist"
              aria-label={`Study topic ${focus.level.order}`}
            >
              <BookOpen size={18} />
            </button>
            <button
              onClick={() => onTravel(focus.id)}
              aria-label={`Travel to topic ${focus.level.order}`}
              title="Travel to topic"
            >
              {isComplete(focus.level, progress) ? (
                <Check size={18} />
              ) : (
                <ArrowRight size={19} />
              )}
            </button>
          </aside>
        )}
      </div>
    </>
  );
}
