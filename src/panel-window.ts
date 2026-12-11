import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";

export interface PanelBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}
export type PanelEdge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
type Viewport = { width: number; height: number };
const margin = 12;
export function clampPanel(rect: PanelBounds, view: Viewport): PanelBounds {
  const width = Math.min(
    Math.max(320, rect.width),
    Math.max(1, view.width - margin * 2),
  );
  const height = Math.min(
    Math.max(360, rect.height),
    Math.max(1, view.height - margin * 2),
  );
  return {
    width,
    height,
    left: Math.max(margin, Math.min(view.width - width - margin, rect.left)),
    top: Math.max(margin, Math.min(view.height - height - margin, rect.top)),
  };
}
export function defaultPanel(view: Viewport): PanelBounds {
  const width = view.width < 700 ? view.width - 24 : 410;
  return clampPanel(
    {
      left: view.width - width - 25,
      top: view.width < 700 ? 88 : 110,
      width,
      height: (view.height - 24) * 0.78,
    },
    view,
  );
}
export function transformPanel(
  start: PanelBounds,
  dx: number,
  dy: number,
  edge: PanelEdge | "move",
  view: Viewport,
): PanelBounds {
  if (edge === "move")
    return clampPanel(
      { ...start, left: start.left + dx, top: start.top + dy },
      view,
    );
  const minWidth = Math.min(320, view.width - 24),
    minHeight = Math.min(360, view.height - 24);
  let left = start.left,
    top = start.top,
    right = left + start.width,
    bottom = top + start.height;
  if (edge.includes("w"))
    left = Math.max(margin, Math.min(right - minWidth, left + dx));
  if (edge.includes("e"))
    right = Math.min(
      view.width - margin,
      Math.max(left + minWidth, right + dx),
    );
  if (edge.includes("n"))
    top = Math.max(margin, Math.min(bottom - minHeight, top + dy));
  if (edge.includes("s"))
    bottom = Math.min(
      view.height - margin,
      Math.max(top + minHeight, bottom + dy),
    );
  return { left, top, width: right - left, height: bottom - top };
}
export interface PanelWindowPreference {
  bounds?: PanelBounds;
  onChange: (rect: PanelBounds | undefined) => void;
}
export function usePanelWindow(preference?: PanelWindowPreference) {
  const [view, setView] = useState(() => ({
    width: typeof window === "undefined" ? 1440 : window.innerWidth,
    height: typeof window === "undefined" ? 900 : window.innerHeight,
  }));
  const mobile = view.width < 700;
  const [rect, setRect] = useState(() =>
    clampPanel(preference?.bounds ?? defaultPanel(view), view),
  );
  const current = useRef(rect),
    gesture = useRef<{
      id: number;
      x: number;
      y: number;
      start: PanelBounds;
      edge: PanelEdge | "move";
    } | null>(null);
  const update = (next: PanelBounds) => {
    current.current = next;
    setRect(next);
  };
  useEffect(() => {
    if (!preference) return;
    const resize = () =>
      setView({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [!!preference]);
  useEffect(() => {
    gesture.current = null;
    update(clampPanel(preference?.bounds ?? defaultPanel(view), view));
  }, [preference?.bounds, view]);
  const start = (e: PointerEvent<HTMLElement>, edge: PanelEdge | "move") => {
    if (
      !preference ||
      mobile ||
      e.button !== 0 ||
      (edge === "move" && (e.target as Element).closest("button,a,input"))
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    gesture.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      start: current.current,
      edge,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    update(
      transformPanel(g.start, e.clientX - g.x, e.clientY - g.y, g.edge, view),
    );
  };
  const end = (e: PointerEvent<HTMLElement>) => {
    if (gesture.current?.id !== e.pointerId) return;
    e.stopPropagation();
    gesture.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    preference?.onChange(current.current);
  };
  const cancel = () => {
    if (gesture.current) update(gesture.current.start);
    gesture.current = null;
  };
  const reset = () => {
    if (!preference || mobile) return;
    update(defaultPanel(view));
    preference.onChange(undefined);
  };
  const keys = (key: string, edge: PanelEdge | "move") => {
    if (
      mobile ||
      !preference ||
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key)
    )
      return false;
    const next = transformPanel(
      current.current,
      key === "ArrowLeft" ? -10 : key === "ArrowRight" ? 10 : 0,
      key === "ArrowUp" ? -10 : key === "ArrowDown" ? 10 : 0,
      edge,
      view,
    );
    update(next);
    preference.onChange(next);
    return true;
  };
  const style: CSSProperties | undefined = preference
    ? {
        position: "fixed",
        ...(mobile ? defaultPanel(view) : rect),
        maxWidth: "none",
        maxHeight: "none",
      }
    : undefined;
  return { style, mobile, start, move, end, cancel, reset, keys };
}
