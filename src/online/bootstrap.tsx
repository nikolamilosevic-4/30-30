import { useEffect, useState, type ComponentType } from "react";
import { supabase, signInGoogle } from "./config";
import "../profiles.css";
export default function OnlineBootstrap() {
  const [App, setApp] = useState<ComponentType | null>(null),
    [uid, setUid] = useState<string | null>(null),
    [error, setError] = useState(""),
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
      if (error) setError(error.message);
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
    if (!uid) {
      globalThis.roadTo30Content = undefined;
      return;
    }
    void (async () => {
      const membership = await supabase.rpc("mq_join_group");
      if (membership.error) throw membership.error;
      const { data, error } = await supabase
        .from("mq_content")
        .select("id,payload");
      if (error) throw error;
      if (data.length !== 7)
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
  if (App && uid) return <App key={uid} />;
  return (
    <main className="profiles-screen">
      <header className="profiles-brand">Road to 30/30</header>
      <section className="online-login">
        <h1>{uid ? "Loading your courses" : "Who's studying?"}</h1>
        {!uid && (
          <button
            className="button primary"
            onClick={() =>
              void signInGoogle().then((r) => {
                if (r.error) setError(r.error.message);
              })
            }
          >
            Continue with Google
          </button>
        )}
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
