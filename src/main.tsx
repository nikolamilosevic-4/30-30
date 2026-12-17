import { createRoot } from "react-dom/client";
import { lazy, Suspense } from "react";
import { onlineEnabled } from "./online/config";
import OnlineBootstrap from "./online/bootstrap";
import "./styles.css";
const LocalApp = lazy(async () => {
  if (import.meta.env.DEV && location.hostname === "127.0.0.1") {
    const response = await fetch("/__study/index", { cache: "no-store" });
    if (
      response.ok &&
      response.headers.get("content-type")?.includes("application/json")
    ) {
      const index = await response.json();
      const { localContent } = await import("./local-content");
      for (const course of Object.values(localContent)) {
        if (
          course &&
          typeof course === "object" &&
          "id" in course &&
          typeof course.id === "string"
        )
          Object.assign(course, index.worlds[course.id]);
      }
      localContent.lessonWorks = index.works;
      localContent.lessonLibrary = index.lessons;
      localContent.sourceSupplements = index.supplements;
    }
  }
  return import("./App");
});
createRoot(document.getElementById("root")!).render(
  onlineEnabled ? (
    <OnlineBootstrap />
  ) : (
    <Suspense fallback={<p>Loading Road to 30/30…</p>}>
      <LocalApp />
    </Suspense>
  ),
);
