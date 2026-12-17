import { Leaderboard } from "../leaderboard";
import { publicStandings } from "./standings";
import { useEffect, useState } from "react";
import { ChevronDown, MessageCircle } from "lucide-react";
import { avatarPortrait } from "../avatars";
import { signInGoogle, supabase } from "./config";
import "../community.css";

export type LoginIntent =
  { kind: "create" | "board" } | { kind: "open"; publicId: string };
const intentKey = "road-to-30-login-intent";
export function readLoginIntent(): LoginIntent | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(intentKey) ?? "null");
    if (p?.kind === "create" || p?.kind === "board") return p;
    if (p?.kind === "open" && /^[a-f\d-]{36}$/i.test(p.publicId)) return p;
  } catch {
    /* Invalid or expired intent never grants access. */
  }
  return null;
}
export function clearLoginIntent() {
  sessionStorage.removeItem(intentKey);
}
export interface PublicPlayer {
  id: string;
  name: string;
  avatar_id: string;
  competitive_percent: number | null;
}

/** This entry point imports no curriculum, private repository or discussion data. */
export function PublicLobby({ authError = "" }: { authError?: string }) {
  const [players, setPlayers] = useState<PublicPlayer[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [boardOpen, setBoardOpen] = useState(false);
  useEffect(() => {
    let active = true;
    let version: string | null = null;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      const { data, error } = await supabase.rpc("mq_public_changes", {
        p_version: version,
      });
      pending = false;
      if (!active) return;
      if (error) {
        version = null;
        setPlayers([]);
        setError("Public profiles are temporarily unavailable.");
      } else {
        if (data?.players) {
          version = data.version;
          setPlayers(data.players);
        }
        setError("");
      }
    };
    void refresh();
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = setInterval(visible, 15000);
    window.addEventListener("focus", visible);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", visible);
    };
  }, []);
  const login = async (intent: LoginIntent) => {
    if (busy) return;
    setBusy(true);
    try {
      sessionStorage.setItem(intentKey, JSON.stringify(intent));
      const result = await signInGoogle();
      if (result.error) throw result.error;
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to sign in. Please retry.",
      );
      setBusy(false);
    }
  };
  return (
    <main className="profiles-screen">
      <header className="profiles-brand">Road to 30/30</header>
      <section
        className={`profile-selection ${players.length > 10 ? "many-profiles" : ""}`}
        aria-label="Profile selection"
      >
        <h1>Who's studying?</h1>
        <Leaderboard load={publicStandings} />
        <div className="profile-grid">
          {players.map((p) => (
            <div
              className="profile-entry"
              key={p.id}
              data-public-profile={p.id}
            >
              <button
                className="profile-tile"
                disabled={busy}
                aria-label={`Open profile ${p.name}`}
                onClick={() => void login({ kind: "open", publicId: p.id })}
              >
                <div className="portrait-frame">
                  <img src={avatarPortrait(p.avatar_id)} alt="" />
                </div>
                <span className="profile-name">{p.name}</span>
              </button>
              <div
                className="competitive-score public-score"
                aria-label={`Combined competitive progress for ${p.name}`}
              >
                <strong>
                  {p.competitive_percent === null
                    ? "N/A"
                    : `${p.competitive_percent.toFixed(1)}%`}
                </strong>
                <span
                  className="score-track"
                  role="progressbar"
                  aria-label="Combined competitive progress"
                  aria-valuenow={p.competitive_percent ?? 0}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <span style={{ width: `${p.competitive_percent ?? 0}%` }} />
                </span>
              </div>
            </div>
          ))}
          <button
            className="profile-tile add-profile"
            disabled={busy}
            onClick={() => void login({ kind: "create" })}
          >
            <div className="portrait-frame">
              <span aria-hidden="true">＋</span>
            </div>
            <span className="profile-name">Add Profile</span>
          </button>
        </div>
        <button
          className="manage-profiles"
          disabled={busy}
          onClick={() => void login({ kind: "board" })}
        >
          Sign in
        </button>
        <p className="unitn-sign-in">Please sign in with your UniTrento email address.</p>
        <section className="community-board public-board">
          <button
            className="community-toggle"
            aria-expanded={boardOpen}
            aria-controls="public-community-board"
            onClick={() => setBoardOpen(!boardOpen)}
          >
            <MessageCircle size={18} />
            <span>Community Board</span>
            <ChevronDown size={17} />
          </button>
          {boardOpen && (
            <div id="public-community-board" className="community-body">
              <button
                className="button"
                disabled={busy}
                onClick={() => void login({ kind: "board" })}
              >
                Sign in to read and join the discussion
              </button>
            </div>
          )}
        </section>
        {(error || authError) && (
          <p className="profile-error error" role="alert">
            {authError || error}
          </p>
        )}
      </section>
    </main>
  );
}
