import { useEffect, useState } from "react";
import { onlineEnabled, supabase } from "./online/config";

async function loadSlide(taskId: string, page: boolean): Promise<Blob> {
  if (!/^[a-zA-Z0-9_-]+$/.test(taskId)) throw new Error("Invalid source ID.");
  if (!onlineEnabled) {
    const response = await fetch(`/deploy/private/${page ? "course-pages" : "dementia-visuals"}/${taskId}.webp`);
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/"))
      throw new Error("Slide image unavailable.");
    return response.blob();
  }
  const { data, error } = await supabase
    .from("mq_content")
    .select("payload")
    .eq("id", `${page ? "course-page" : "dementia-visual"}-${taskId}`)
    .maybeSingle();
  if (error || !data) throw new Error("Slide image unavailable.");
  const asset = typeof data.payload === "string" ? JSON.parse(data.payload) : data.payload;
  const bytes = Uint8Array.from(atob(asset.image), (character) => character.charCodeAt(0));
  return new Blob([bytes], { type: "image/webp" });
}

export function CourseVisual({ taskId, caption, page, figures }: {
  taskId: string; caption: string; page?: number; figures?: boolean;
}) {
  const [request, setRequest] = useState(0);
  const [image, setImage] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!request) return;
    let active = true;
    let url = "";
    void loadSlide(taskId, !!page)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setImage(url);
      })
      .catch(() => { if (active) setError(true); });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [request, taskId, page]);

  return (
    <figure className="course-visual">
      {image ? (
        <a href={image} target="_blank" rel="noopener noreferrer" aria-label={`Enlarge ${caption}`}>
          <img src={image} alt={caption} />
        </a>
      ) : (
        <>
          <button type="button" className="text-button" disabled={request > 0 && !error} onClick={() => {
            setError(false);
            setRequest((count) => count + 1);
          }}>
            {!request ? page ? `View PDF p. ${page}` : figures ? "View original figures" : "View original slide"
              : error ? "Retry slide image" : "Loading slide…"}
          </button>
          {error && <figcaption role="status">Slide image unavailable. The original source is listed above.</figcaption>}
        </>
      )}
    </figure>
  );
}
