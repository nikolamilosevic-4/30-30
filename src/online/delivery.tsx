import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { supabase } from "./config";
import { sourceURL, type Source } from "../lesson-model";

// The disposable development preview keeps its same-origin file simulator.
const hosted = import.meta.env.VITE_ONLINE === "true" &&
  (import.meta.env.PROD || !!import.meta.env.VITE_ACADEMIC_ORIGIN);

// Native image/link requests cannot carry the session bearer header. Keep it
// out of URLs, history and referrers, and never fall back to a public source.
export async function material(url: string, signal?: AbortSignal) {
  if (!hosted) return fetch(url, { cache: "no-store", signal });
  const origin = import.meta.env.VITE_ACADEMIC_ORIGIN;
  if (!origin || new URL(origin).origin !== origin || !origin.startsWith("https://") ||
    !url.startsWith("/__study/")) throw Error("Academic host unavailable");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw Error("Sign in required");
  const response = await fetch(origin + url, {
    headers: { Authorization: "Bearer " + session.access_token },
    redirect: "error", cache: "no-store", credentials: "omit", signal,
  });
  if (!response.ok) throw Error("Material unavailable");
  return response;
}

type ImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "onError"> & {
  src: string;
  onError: () => void;
};
export function StudyImage({ src, onError, ...props }: ImageProps) {
  const [image, setImage] = useState<{ path: string; url: string }>();
  const fail = useRef(onError);
  useEffect(() => { fail.current = onError; }, [onError]);
  useEffect(() => {
    if (!hosted) return;
    const controller = new AbortController();
    let url: string | undefined;
    void material(src, controller.signal).then(r => r.blob()).then(blob => {
      if (controller.signal.aborted) return;
      if (blob.type !== "image/webp") throw Error();
      url = URL.createObjectURL(blob);
      setImage({ path: src, url });
    }).catch(() => { if (!controller.signal.aborted) fail.current(); });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [src]);
  return <img {...props} src={hosted ? image?.path === src ? image.url : undefined : src} onError={onError} />;
}

export function OriginalFile({ source, fail }: { source: Source; fail: () => void }) {
  const url = sourceURL(source);
  return <a href={hosted ? undefined : url} role="link" tabIndex={0} download
    onKeyDown={event => {
      if (hosted && event.key === "Enter") event.currentTarget.click();
    }}
    onClick={async event => {
      if (!hosted) return;
      event.preventDefault();
      try {
        const response = await material(url);
        const object = URL.createObjectURL(await response.blob());
        const a = document.createElement("a");
        a.href = object;
        a.download = source.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(object), 60000);
      } catch { fail(); }
    }}
  >Original file</a>;
}
