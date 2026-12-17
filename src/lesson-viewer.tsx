import { useEffect, useRef, useState, type ReactNode } from "react";
import { OriginalFile, StudyImage } from "./online/delivery";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minus,
  Plus,
  X,
} from "lucide-react";
import {
  slideReference,
  sourceURL,
  type Lesson,
  type Page,
} from "./lesson-model";

export function StudyDialog({
  title,
  close,
  children,
  wide = false,
  step,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
  step?: (delta: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [host] = useState(() => document.fullscreenElement ?? document.body);
  useEffect(() => {
    const d = dialog.current!,
      previous = document.activeElement;
    d.showModal();
    return () => {
      d.close();
      if (previous instanceof HTMLElement)
        previous.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <dialog
      className={"study-dialog" + (wide ? " study-wide" : "")}
      ref={dialog}
      data-no-world-keys
      data-scene-ui
      aria-label={title}
      onCancel={(e) => {
        e.stopPropagation();
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          close();
          return;
        }
        if (
          step &&
          !(e.target instanceof HTMLSelectElement) &&
          (e.key === "ArrowLeft" || e.key === "ArrowRight")
        ) {
          e.preventDefault();
          step(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <header>
        <strong>{title}</strong>
        <button aria-label="Close study window" onClick={close}>
          <X size={19} />
        </button>
      </header>
      {children}
    </dialog>,
    host,
  );
}

export function Viewer({
  lesson,
  pages,
  close,
  reading = false,
}: {
  lesson: Lesson;
  pages: Page[];
  close: () => void;
  reading?: boolean;
}) {
  const [mode, setMode] = useState<"subset" | "lesson" | "file">("subset"),
    [active, setActive] = useState(pages[0]),
    [zoom, setZoom] = useState(1),
    [error, setError] = useState(false);
  const lastSubset = useRef(pages[0]);
  const surface = useRef<HTMLDivElement>(null);
  const src = lesson.sources.find((s) => s.id === active.id)!;
  const links = src.links?.filter((link) => link.page === active.page) ?? [];
  const file =
    lesson.alternates?.[src.id] ??
    Array.from({ length: src.count }, (_, i): Page => ({
      id: src.id,
      page: i + 1,
      label: !reading ? lesson.fileLabels?.[i + 1] : undefined,
    }));
  const parent = reading ? file : lesson.sequence;
  const route = mode === "file" ? file : mode === "lesson" ? parent : pages;
  const same = (x: Page) => x.id === active.id && x.page === active.page;
  const i = route.findIndex(same);
  function show(p: Page) {
    if (!p) return;
    if (mode === "subset") lastSubset.current = p;
    if (!same(p)) ready("");
    setActive(p);
    setError(false);
    surface.current?.scrollTo(0, 0);
  }
  const label = (p: Page) =>
    slideReference(
      [p],
      lesson.sources.find((s) => s.id === p.id)?.format ?? "pdf",
    );
  const [loaded, ready] = useState("");
  const url = sourceURL(src, active.page);
  useEffect(() => {
    if (error || loaded === url) return;
    const timer = setTimeout(() => setError(true), 65000);
    return () => clearTimeout(timer);
  }, [url, error, loaded]);
  return (
    <StudyDialog
      title={src.name}
      close={close}
      wide
      step={(delta) => show(route[i + delta])}
    >
      <div className="viewer-bar">
        <button
          aria-label="Previous page"
          disabled={i <= 0}
          onClick={() => show(route[i - 1])}
        >
          <ChevronLeft size={17} />
        </button>
        <select
          aria-label="Select original page"
          value={i}
          onChange={(e) => show(route[+e.target.value])}
        >
          {route.map((p, j) => (
            <option value={j} key={p.id + "-" + p.page}>
              {label(p)}
              {route.some(
                (other, k) => k !== j && other.label && other.label === p.label,
              )
                ? " · reveal " +
                  route.slice(0, j + 1).filter((x) => x.label === p.label)
                    .length
                : ""}
            </option>
          ))}
        </select>
        <button
          aria-label="Next page"
          disabled={i === route.length - 1}
          onClick={() => show(route[i + 1])}
        >
          <ChevronRight size={17} />
        </button>
        {mode === "subset" && pages.length < parent.length && (
          <button onClick={() => setMode("lesson")}>
            {reading
              ? src.role === "slides"
                ? "Full presentation"
                : "Full reading"
              : "Full lesson"}
          </button>
        )}
        {mode !== "file" && !reading && parent.length < src.count && (
          <button onClick={() => setMode("file")}>Full file</button>
        )}
        {mode !== "subset" && (
          <button
            onClick={() => {
              show(lastSubset.current);
              setMode("subset");
            }}
          >
            Selection
          </button>
        )}
        <button
          aria-label="Zoom out"
          disabled={zoom <= 1}
          onClick={() => setZoom(zoom - 0.5)}
        >
          <Minus size={16} />
        </button>
        <button aria-label="Reset zoom" onClick={() => setZoom(1)}>
          {zoom * 100}%
        </button>
        <button
          aria-label="Zoom in"
          disabled={zoom >= 5}
          onClick={() => setZoom(zoom + 0.5)}
        >
          <Plus size={16} />
        </button>
        <button
          aria-label="Full screen"
          onClick={(e) => {
            const el = e.currentTarget.closest("dialog")!;
            el.classList.toggle("expanded");
            if (document.fullscreenElement === el)
              void document.exitFullscreen();
            else if (el.requestFullscreen)
              void el.requestFullscreen().catch(() => {});
          }}
        >
          <Maximize size={16} />
        </button>
      </div>
      <div className="study-surface" ref={surface} tabIndex={0}>
        {error ? (
          <p role="alert">
            This page is temporarily unavailable.{" "}
            <button onClick={() => setError(false)}>Retry</button>
          </p>
        ) : (
          <StudyImage
            key={src.id + active.page}
            alt={src.name + " · " + label(active)}
            onLoad={() => ready(url)}
            src={sourceURL(src, active.page)}
            onError={() => setError(true)}
            style={{
              width: zoom * 100 + "%",
              height: zoom === 1 ? "100%" : "auto",
            }}
          />
        )}
      </div>
      {lesson.limitations
        ?.filter(
          (x) => x.sourceId === active.id && x.pages.includes(active.page),
        )
        .map((x) => (
          <small className="source-warning" key={x.note}>
            {x.note}
          </small>
        ))}
      {links.length > 0 && (
        <details className="source-links">
          <summary>Links in original · {links.length}</summary>
          {links.map(({ url }) => (
            <a target="_blank" rel="noopener noreferrer" key={url} href={url}>
              {url}
            </a>
          ))}
        </details>
      )}
      <footer>
        <span>
          {label(active)}
          {active.hidden ? " · Hidden in presentation" : ""}
          {src.format === "pptx"
            ? " · Static view" +
              (active.media || active.animation
                ? " · Open presentation for media or animation"
                : "")
            : ""}
        </span>
        <OriginalFile source={src} fail={() => setError(true)} />
      </footer>
    </StudyDialog>
  );
}
