import { useState } from "react";
import type { PlayerSummary } from "./academic";

export function CompetitiveScore({
  player,
  forceExpanded = false,
}: {
  player: PlayerSummary;
  forceExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="competitive-score" data-tour="competitive-progress">
      <button
        type="button"
        className="score-button"
        aria-expanded={expanded || forceExpanded}
        aria-controls={`score-${player.id}`}
        aria-label={`Shared course progress for ${player.name}`}
        onClick={() => setExpanded(!expanded)}
        onBlur={() => setExpanded(false)}
      >
        <strong>
          {player.competitivePercent === null
            ? "N/A"
            : `${player.competitivePercent.toFixed(1)}%`}
        </strong>
        <span className="score-track" aria-hidden="true">
          <span style={{ width: `${player.competitivePercent ?? 0}%` }} />
        </span>
      </button>
      <div
        id={`score-${player.id}`}
        className={`score-details ${expanded || forceExpanded ? "expanded" : ""}`}
        role="tooltip"
      >
        {player.courses.map((c) => (
          <span key={c.id}>
            {c.title}
            <b>
              {c.percent === null ? "Not selected" : `${c.percent.toFixed(1)}%`}
            </b>
          </span>
        ))}
        <small>
          {player.competitivePercent === null
            ? "Select both shared courses to participate."
            : "Equal-weight average · core study only"}
        </small>
      </div>
    </div>
  );
}
