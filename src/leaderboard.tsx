import { useEffect, useRef, useState } from "react";
import { Trophy, X } from "lucide-react";
import { avatarPortrait } from "./avatars";
import { standings, type Standing } from "./standings";
import "./study-ui.css";

export function Leaderboard({
  load,
  preview = false,
}: {
  load: () => Promise<Standing[]>;
  preview?: boolean;
}) {
  const [open, toggle] = useState(false),
    [rows, setRows] = useState<ReturnType<typeof standings>>(),
    [error, fail] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    button = useRef<HTMLButtonElement>(null);
  const request = useRef(0);
  useEffect(() => {
    if (!open) return;
    const d = dialog.current!;
    const trigger = button.current;
    d.showModal();
    return () => {
      d.close();
      trigger?.focus({ preventScroll: true });
    };
  }, [open]);
  async function show() {
    if (preview) return;
    const seq = ++request.current;
    toggle(true);
    setRows(undefined);
    fail(false);
    const timer = setTimeout(() => {
      if (seq === request.current) {
        request.current++;
        fail(true);
      }
    }, 15000);
    try {
      const data = await load();
      if (seq === request.current) setRows(standings(data));
    } catch {
      if (seq === request.current) fail(true);
    } finally {
      clearTimeout(timer);
    }
  }
  return (
    <>
      <button
        ref={button}
        className="ranks-button"
        disabled={preview}
        onClick={() => void show()}
      >
        <Trophy size={16} />
        Leaderboard
      </button>
      {open && (
        <dialog
          className="standings"
          aria-label="Leaderboard"
          ref={dialog}
          onCancel={() => toggle(false)}
        >
          <header>
            <strong>
              <Trophy size={19} /> Leaderboard
            </strong>
            <button
              aria-label="Close leaderboard"
              onClick={() => toggle(false)}
            >
              <X size={18} />
            </button>
          </header>
          <p>
            Equal parts Neural Foundations, Cognitive Psychology and
            Neuroscience I, and one selected MATLAB course.
          </p>
          {error ? (
            <p role="alert">
              Standings temporarily unavailable.{" "}
              <button onClick={() => void show()}>Retry</button>
            </p>
          ) : !rows ? (
            <p role="status">Loading standings…</p>
          ) : !rows.length ? (
            <p>No public standings yet.</p>
          ) : (
            <ol>
              {rows.map((row) => (
                <li key={row.id} data-rank={row.rank}>
                  <b>{row.rank ?? "–"}</b>
                  <img alt="" src={avatarPortrait(row.avatar_id)} />
                  <div>
                    {row.name}
                    {row.score !== null && (
                      <progress
                        aria-label={row.name}
                        value={row.score}
                        max={100}
                      />
                    )}
                  </div>
                  <span>
                    {row.score === null
                      ? "Unranked"
                      : row.score.toFixed(1) + "%"}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </dialog>
      )}
    </>
  );
}
