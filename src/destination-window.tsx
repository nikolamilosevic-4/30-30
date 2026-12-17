import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { X } from "lucide-react";
import type { Point3 } from "./world-layout";

export function DestinationWindow({
  id,
  title,
  caption,
  detail,
  onClose,
  onTravel,
  reduced,
  card,
  children,
}: {
  id: string;
  title: string;
  caption: string;
  detail?: string;
  onClose: () => void;
  onTravel?: () => void;
  reduced: boolean;
  card: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const press = useRef<{ x: number; y: number; dragged: boolean } | null>(null);
  return (
    <aside
      ref={card}
      className="destination-window"
      data-destination-window={id}
      data-travel-surface={onTravel ? "" : undefined}
      data-reduced-motion={reduced ? "" : undefined}
      aria-label={title}
      data-scene-ui
      data-no-world-keys
      onPointerDown={(e) => {
        press.current = { x: e.clientX, y: e.clientY, dragged: e.button !== 0 };
      }}
      onPointerMove={(e) => {
        const start = press.current;
        if (
          start &&
          e.buttons &&
          Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5
        )
          start.dragged = true;
      }}
      onPointerLeave={(e) => {
        if (e.buttons && press.current) press.current.dragged = true;
      }}
      onClickCapture={(e) => {
        if (e.detail && press.current?.dragged) {
          e.preventDefault();
          e.stopPropagation();
        }
        press.current = null;
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!(e.target as Element).closest("button, a")) onTravel?.();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <header>
        <div>
          <span>{caption}</span>
          <h2>
            {onTravel ? (
              <button
                type="button"
                className="destination-title"
                aria-label={`Travel to ${title}`}
                onClick={onTravel}
              >
                {title}
              </button>
            ) : (
              title
            )}
          </h2>
        </div>
        <button
          type="button"
          className="destination-close"
          aria-label="Close destination window"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </header>
      {detail && <p>{detail}</p>}
      <div className="destination-actions">{children}</div>
    </aside>
  );
}

/** Project one active card at a fixed CSS scale, including when its building leaves the frame. */
export function DestinationAnchor({
  card,
  point,
  base,
  avoidPoint,
}: {
  card: RefObject<HTMLElement | null>;
  point: Point3;
  base: Point3;
  avoidPoint?: { x: number; y: number };
}) {
  const projection = useRef(new Vector3());
  const cameraSpace = useRef(new Vector3());
  const dimensions = useRef({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = card.current;
    if (!element) return;
    const measure = () => {
      dimensions.current = {
        width: element.offsetWidth,
        height: element.offsetHeight,
      };
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [card]);
  useFrame(({ camera, size }) => {
    const element = card.current;
    const { width, height } = dimensions.current;
    if (!element || !width || !height) return;
    const viewportHeight = Math.min(size.height, window.innerHeight);
    const short = viewportHeight < 540;
    const minY = short ? 12 : size.width < 700 ? 108 : 66;
    const maxY = Math.max(
      minY,
      viewportHeight - height - (short ? 12 : size.width < 700 ? 118 : 105),
    );
    const behind =
      cameraSpace.current.set(...point).applyMatrix4(camera.matrixWorldInverse)
        .z >= 0;
    const p = projection.current.set(...point).project(camera);
    const x = behind ? size.width / 2 : ((p.x + 1) * size.width) / 2;
    const y = behind ? minY : ((1 - p.y) * size.height) / 2;
    const maxX = Math.max(12, size.width - width - 12);
    let left = Math.max(12, Math.min(maxX, x - width / 2));
    const above = y - height - 5;
    const below =
      ((1 - p.set(...base).project(camera).y) * size.height) / 2 + 12;
    // Keep an elevated building's tap target clear when its card cannot fit above it.
    let top = Math.max(
      minY,
      Math.min(
        maxY,
        !behind && y >= minY && above < minY && below <= maxY ? below : above,
      ),
    );
    if (avoidPoint) {
      const origin = element.parentElement?.getBoundingClientRect();
      const px = avoidPoint.x - (origin?.left ?? 0);
      const py = avoidPoint.y - (origin?.top ?? 0);
      // Keep the passive card close even with a tall roof or steep camera.
      if(top+height<py-46) top=Math.min(maxY,py-height-46);
      if(top>py+46) top=Math.max(minY,py+46);
      // Clamping near the edges must never put a newly appeared button
      // directly under the pointer that was over the house.
      if (
        px >= left - 4 &&
        px <= left + width + 4 &&
        py >= top - 4 &&
        py <= top + height + 4
      ) {
        if (py - height - 12 >= minY) top = py - height - 12;
        else if (py + 12 <= maxY) top = Math.max(minY, py + 12);
        else if (px - width - 12 >= 12) left = px - width - 12;
        else if (px + 12 <= maxX) left = px + 12;
      }
    }
    element.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    element.style.visibility = "visible";
  });
  return null;
}
