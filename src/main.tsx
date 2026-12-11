import { createRoot } from "react-dom/client";
import { lazy, Suspense } from "react";
import { onlineEnabled } from "./online/config";
import OnlineBootstrap from "./online/bootstrap";
import "./styles.css";
const LocalApp = lazy(() => import("./App"));
createRoot(document.getElementById("root")!).render(
  onlineEnabled ? (
    <OnlineBootstrap />
  ) : (
    <Suspense fallback={<p>Loading Road to 30/30…</p>}>
      <LocalApp />
    </Suspense>
  ),
);
