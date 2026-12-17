import { Map, Mountain } from "lucide-react";
import type { ViewMode } from "./world-layout";

export function MapNavigation({
  mode,
  onMode,
}: {
  mode: ViewMode;
  onMode: (mode: ViewMode) => void;
}) {
  return (
    <nav className="exploration-modes" aria-label="3D exploration modes">
      <button onClick={() => onMode("atlas")} aria-pressed={mode === "atlas"}>
        <Map size={15} />
        Course Overview
      </button>
      <button onClick={() => onMode("region")} aria-pressed={mode === "region"}>
        <Mountain size={15} />
        Lesson Overview
      </button>
    </nav>
  );
}
