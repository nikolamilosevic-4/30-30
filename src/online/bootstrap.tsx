import { useEffect, useState, type ComponentType } from "react";
import { supabase } from "./config";
import { PublicLobby, readLoginIntent, clearLoginIntent } from "./public-lobby";
import "../profiles.css";
import { authorizedCatalog, forgetAccess } from "./sync";
let moduleVersion: string | undefined;
const restricted = "Access is reserved for the University of Trento community. Please sign in with your UniTrento Google account.";

function callbackError() {
  const url = new URL(location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const code = url.searchParams.get("error") ?? fragment.get("error");
  const description = url.searchParams.get("error_description") ?? fragment.get("error_description");
  if (code && description?.includes("This study group is full.")) return "This study group is full.";
  return code && (code === "server_error" || code === "access_denied" || description?.includes(restricted)) ? restricted : "";
}
export default function OnlineBootstrap() {
  const [App, setApp] = useState<ComponentType | null>(null),
    [loadedFor, setLoadedFor] = useState<string | null>(null),
    [uid, setUid] = useState<string | null>(null),
    [error, setError] = useState(callbackError),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const accept = (id: string | null) => {
      if (active) {
        setUid(id);
        setLoading(!!id);
      }
    };
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) setError(message => message || error.message);
      accept(data.session?.user.id ?? null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      accept(session?.user.id ?? null),
    );
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    let active = true;
    setApp(null);
    forgetAccess();
    if (!uid) {
      globalThis.roadTo30Content = undefined;
      return;
    }
    void (async () => {
      const membership = await supabase.rpc("mq_join_group");
      if (membership.error) {
        if (membership.error.message.includes(restricted) || membership.status === 401 || membership.status === 403) {
          clearLoginIntent();
          setError(restricted);
          await supabase.auth.signOut({ scope: "local" });
          return;
        }
        throw membership.error;
      }
      const intent = readLoginIntent();
      if (intent?.kind === "open") {
        const owner = await supabase.rpc("mq_owns_public_player", {
          p_id: intent.publicId,
        });
        if (owner.error) throw owner.error;
        if (owner.data !== true) {
          clearLoginIntent();
          sessionStorage.setItem(
            "road-to-30-login-notice",
            "This Google account does not own the selected profile. Choose your own profile or switch Google accounts.",
          );
        }
      }
      if (!active) return;
      const { data, version } = await authorizedCatalog(uid, () => active);
      if (!active) return;
      // Static course modules must not survive a catalogue change.
      if (moduleVersion && moduleVersion !== version) {
        location.reload();
        return;
      }
      moduleVersion = version;
      const required = ["programming", "neural", "evolution", "cognitive", "reasoning", "research", "cognitiveResearch"];
      if (import.meta.env.PROD && import.meta.env.VITE_ONLINE === "true")
        required.push("bridging", "bridgingResearch", "stimulation", "stimulationResearch",
          "programmingCs", "language", "languageResearch", "dementia", "dementiaResearch",
          "lessonLibrary", "lessonWorks", "sourceSupplements", "academicRules");
      if (required.some((id) => !data.some((entry) => entry.id === id)))
        throw Error("The course catalog is not ready. Please retry shortly.");
      if (!active) return;
      globalThis.roadTo30Content = Object.fromEntries(
        data.map((p) => [
          p.id,
          typeof p.payload === "string" ? JSON.parse(p.payload) : p.payload,
        ]),
      );
      const module = await import("../App");
      if (active) {
        setLoadedFor(uid);
        setApp(() => module.default);
        setLoading(false);
        setError("");
      }
    })().catch((e) => {
      if (active) {
        setError(e.message ?? String(e));
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [uid]);
  if (App && uid && uid === loadedFor) return <App key={uid} />;
  if (!uid) return <PublicLobby authError={error} />;
  return (
    <main className="profiles-screen">
      <header className="profiles-brand">Road to 30/30</header>
      <section className="online-login">
        <h1>{uid ? "Loading your courses" : "Who's studying?"}</h1>
        {loading && <p role="status">Connecting…</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {uid && (
          <div className="button-row">
            <button className="button" onClick={() => location.reload()}>
              Retry
            </button>
            <button
              className="button"
              onClick={() => void supabase.auth.signOut({ scope: "local" })}
            >
              Sign out
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
