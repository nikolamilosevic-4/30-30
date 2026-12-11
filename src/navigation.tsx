import { useEffect, useRef, type RefObject } from "react";
import { researchMetrics, type ResearchState } from "./research";
import { Map, Mountain, Compass, ArrowRight, BookOpen } from "lucide-react";
import { metrics, type Progress, type World } from "./domain";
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
  onTravel,
  telemetry,
}: {
  research: ResearchState;
  onOutpost: (id: string) => void;
  world: World;
  layout: WorldLayout;
  progress: Progress;
  mode: ViewMode;
  focusId: string | null;
  onMode: (mode: ViewMode) => void;
  onTravel: (id: string) => void;
  telemetry: RefObject<NavigationTelemetry>;
}) {
  const outposts = layout.outposts ?? [],
    outpost = outposts.find((o) => o.id === focusId),
    travelState = useRef<HTMLSpanElement>(null);
  const researchProgress = outpost
    ? researchMetrics(research, world.id, outpost.lectureId)
    : null;
  useEffect(() => {
    const timer = setInterval(() => {
      if (travelState.current)
        travelState.current.textContent = telemetry.current.moving
          ? telemetry.current.motion === "walk"
            ? "Walking…"
            : "In flight…"
          : outpost
            ? `${researchProgress?.done}/${researchProgress?.total} reviewed`
            : "";
    }, 120);
    return () => clearInterval(timer);
  }, [telemetry, outpost, researchProgress]);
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
      <div id="destination-controls">
        {outpost && researchProgress && mode === "explore" && (
          <aside
            className="destination-card research-destination"
            aria-label="Selected Research Papers"
          >
            <span className="destination-number">
              <BookOpen size={24} />
            </span>
            <div>
              <small>
                Research Papers · {researchProgress.percent.toFixed(1)}%
                REVIEWED
              </small>
              <strong>{outpost.title}</strong>
              <span ref={travelState} className="travel-state">
                {researchProgress.done}/{researchProgress.total} review cards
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
              aria-label="Travel to Research Papers"
              title="Travel to Research Papers"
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
      </div>
    </>
  );
}
