import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ArrowRight, X } from "lucide-react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls, OrthographicCamera } from "@react-three/drei";
import { CatmullRomCurve3, Matrix4, Vector3, type Group, type OrthographicCamera as RingCamera } from "three";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import { courseCompletionLabel, metrics, type Progress, type World } from "./domain";
import { worldArtOrder } from "./world-layout";
import { HubIsland } from "./overworld";
import {
  courseRing,
  courseRingCamera,
  courseRingFocusY,
  islandBox,
  menuMinZoom,
  phoneOrbit,
  phoneSeat,
  phoneTilt,
  placeCourseLabels,
  usesCoursePreview,
  type MenuBox,
} from "./course-ring";
import { noPick } from "./interaction";

const menuTarget = new Vector3(0, courseRingFocusY, 0);
const menuEye = new Vector3(...courseRingCamera).add(menuTarget);
const phoneEye = new Vector3(0, 1200 * Math.sin(phoneTilt), 1200 * Math.cos(phoneTilt)).add(menuTarget);

const colors = [
  "#49f498",
  "#ffadbd",
  "#efc489",
  "#a6ceef",
  "#f0ca9a",
  "#ffbbab",
  "#9ce5e4",
  "#8ce9d0",
  "#f6c780",
  "#9ee9d5",
];
const origin = (): [number, number] => [0, 0];

type Layout = ReturnType<typeof courseRing> & { orbit?: ReturnType<typeof phoneOrbit> };

function usePhoneOrbit(enabled: boolean, count: number) {
  const { gl, size: { width, height } } = useThree();
  const [orbit, setOrbit] = useState<ReturnType<typeof phoneOrbit>>();
  useLayoutEffect(() => {
    if (!enabled) return;
    const app = gl.domElement.closest<HTMLElement>(".in-overworld")!;
    const meter = app.querySelector<HTMLElement>(".profile-overall")!;
    const controls = app.querySelector<HTMLElement>(".map-controls")!;
    const bar = app.querySelector<HTMLElement>(".topbar")!;
    app.dataset.phoneRing = "";
    const fit = () => {
      // On orientation change the DOM can resize one frame before the canvas.
      // Never combine landscape controls with a stale portrait viewport.
      if (app.clientWidth !== Math.round(width) || app.clientHeight !== Math.round(height)) return;
      const style = getComputedStyle(app);
      const inset = (side: string) => parseFloat(style.getPropertyValue("--safe-" + side)) || 0;
      const top = Math.max(bar.offsetHeight, inset("top")) + 5;
      // Reserve the tallest title before a selection. In landscape the
      // centred preview and the right-hand controls fit side by side.
      const wide = width >= 540;
      const reserve = wide ? 96 : height <= 680 ? 125 : 151;
      const base = Math.min(height - inset("bottom"), wide ? height : controls.offsetTop);
      const preview = base - reserve - 8;
      const side = Math.max(inset("left"), inset("right"));
      const next = phoneOrbit(count, width - 2 * (side + 9), top,
        preview - (wide ? 9 : 18), meter.offsetWidth, meter.offsetHeight);
      if (!(next.zoom > 0)) return;
      app.style.setProperty("--orbit-meter", next.meter + "px");
      app.style.setProperty("--orbit-preview", preview + "px");
      setOrbit(next);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(meter);
    return () => {
      observer.disconnect();
      delete app.dataset.phoneRing;
      app.style.removeProperty("--orbit-meter");
      app.style.removeProperty("--orbit-preview");
    };
  }, [enabled, count, gl, width, height]);
  return enabled && orbit && (orbit.rx === 0) === (count === 1) ? orbit : undefined;
}

function CourseRoute({ ring }: { ring: Layout }) {
  const curves = useMemo(
    () =>
      [0, 1].map((inset) => {
        const path = ring.orbit
          ? Array.from({ length: 64 }, (_, i) => phoneSeat(ring.orbit!, i * Math.PI / 32))
          : ring.positions;
        const nodes = path.map(([x, , z]) => {
          const scale = 1 - (inset * 6) / (Math.hypot(x, z) * ring.zoom);
          return new Vector3(x * scale, -2.95, z * scale);
        });
        if (nodes.length === 2) return new CatmullRomCurve3(nodes);
        return new CatmullRomCurve3(nodes, true, "catmullrom", ring.stack || ring.rows ? 0.26 : 0.59);
      }),
    [ring],
  );
  return (
    <>
      {curves.map((curve, i) => (
        <mesh key={i} raycast={noPick}>
          <tubeGeometry args={[curve, 200, (i ? 0.48 : 0.83) / ring.zoom, 5, curve.closed]} />
          <meshBasicMaterial color="#a8e0cf" opacity={i ? 0.25 : 0.45} transparent depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

// Choose caption seats in the map's original framing. A zoom changes only the
// live endpoints of the leaders. Pan, orbit, resizing and text reflow can
// change the framing, so those still get a full layout pass.
function useCourseProjection(ring: Layout, worlds: World[], mobile: boolean,
  angle: RefObject<number>, islands: RefObject<(Group | null)[]>) {
  const layer = useRef<HTMLDivElement>(null);
  const { width, height } = useThree((s) => s.size);
  const previous = useMemo(
    () => ({ view: new Matrix4(), zoom: 0, angle: NaN, heights: [] as number[], boxes: [] as MenuBox[] }),
    [ring, worlds, mobile],
  );
  useFrame(({ camera }) => {
    const node = layer.current;
    if (!node || !("isOrthographicCamera" in camera)) return;
    const buttons = node.querySelectorAll<HTMLButtonElement>("[data-island]");
    if (buttons.length !== worlds.length) return;
    camera.updateMatrixWorld();
    const view = camera.matrixWorldInverse;
    const reflow =
      node.style.visibility !== "visible" ||
      (ring.orbit && angle.current !== previous.angle) ||
      !view.equals(previous.view) ||
      (!mobile &&
        (buttons.length !== previous.heights.length ||
          previous.heights.some((h, i) => h !== buttons[i].offsetHeight)));
    if (!reflow && camera.zoom === previous.zoom) return;
    previous.view.copy(view);
    previous.zoom = camera.zoom;
    previous.angle = angle.current;
    const centers = ring.positions.map((p, i) => {
      if (ring.orbit) {
        // Move only the portal origin. All handcrafted local rotations stay intact.
        p = phoneSeat(ring.orbit, angle.current + (2 * Math.PI * i) / worlds.length);
        islands.current[i]?.position.set(...p);
      }
      return new Vector3(...p).setY(courseRingFocusY).applyMatrix4(view);
    });
    const project = (i: number, zoom: number) =>
      islandBox(
        width / 2 + centers[i].x * zoom,
        (ring.orbit?.center ?? height / 2) - centers[i].y * zoom,
        zoom,
        worldArtOrder(worlds[i]),
      );
    if (mobile) {
      // Only keyboard focus targets follow the models. Touch hits the real meshes.
      buttons.forEach((b, i) => {
        const { x, centerY } = project(i, camera.zoom);
        b.style.transform = `translate(${x}px, ${centerY}px) translate(-50%, -50%)`;
      });
    } else {
      if (reflow) {
        const viewport = node.closest(".three-world")!.getBoundingClientRect();
        const reserved = Array.from(
          node.closest(".app")!.querySelectorAll(".profile-overall, .topbar > *, .map-controls"),
          (element): MenuBox => {
            const r = element.getBoundingClientRect();
            return {
              x: r.x - viewport.x + r.width / 2,
              y: r.y - viewport.y + r.height / 2,
              w: r.width,
              h: r.height,
            };
          },
        );
        const islands = centers.map((_, i) => project(i, ring.zoom));
        previous.heights = Array.from(buttons, (b) => b.offsetHeight);
        previous.boxes = placeCourseLabels(
          ring.seats,
          islands,
          previous.heights,
          reserved,
          width,
          height,
        );
        previous.boxes.forEach(({ x, y, w, h }, i) => {
          buttons[i].style.transform =
            `translate3d(${Math.round(x - w / 2)}px, ${Math.round(y - h / 2)}px, 0)`;
        });
      }
      const lines = node.querySelectorAll("line");
      previous.boxes.forEach((box, i) => connectLabel(lines[i], project(i, camera.zoom), box));
    }
    node.style.visibility = "visible";
  });
  return layer;
}

function connectLabel(line: SVGLineElement, island: MenuBox, { x, y, w, h }: MenuBox) {
  const dx = x - island.x,
    dy = y - island.y;
  const start = Math.min(1, 0.81 / Math.hypot((2 * dx) / island.w, (2 * dy) / island.h));
  const end = 1 - 1 / Math.max((2 * Math.abs(dx)) / w, (2 * Math.abs(dy)) / h, 1);
  line.setAttribute("x1", String(island.x + dx * start));
  line.setAttribute("y1", String(island.y + dy * start));
  line.setAttribute("x2", String(island.x + dx * Math.max(end, start)));
  line.setAttribute("y2", String(island.y + dy * Math.max(end, start)));
}

export function WorldHub({
  worlds,
  progress,
  activeId,
  labels,
  reset,
  onWorld,
}: {
  worlds: World[];
  progress: Progress;
  activeId: string | null;
  labels: RefObject<HTMLDivElement | null>;
  reset: number;
  onWorld: (id: string) => void;
}) {
  const { gl, size } = useThree();
  const controls = useRef<OrbitImpl>(null);
  const camera = useRef<RingCamera>(null);
  const touch = useRef<{ pointerId: number; worldId: string } | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const mobile = usesCoursePreview(
    size.width,
    size.height,
    window.matchMedia("(pointer: coarse)").matches,
  );
  const orbit = usePhoneOrbit(mobile && Math.min(size.width, size.height) < 540 &&
    window.matchMedia("(pointer: coarse)").matches, worlds.length);
  const angle = useRef(0);
  const islands = useRef<(Group | null)[]>([]);
  const ring = useMemo<Layout>(
    () => orbit ? {
      orbit, zoom: orbit.zoom, seats: [], stack: false, rows: false, chrome: 0, middle: 0,
      positions: Array.from({ length: worlds.length }, (_, i) => phoneSeat(orbit, 2 * Math.PI * i / worlds.length)),
    } : courseRing(worlds.length, size.width, size.height),
    [worlds.length, size.width, size.height, orbit],
  );
  const current = mobile ? selectedId : (hovered ?? activeId);
  const layer = useCourseProjection(ring, worlds, mobile, angle, islands);
  const chooseIsland = mobile ? setSelectedId : onWorld;
  const captions = useMemo(
    () =>
      worlds.map((w) => {
        const percent = metrics(w, progress).percent;
        return {
          world: w,
          completion: courseCompletionLabel(w, percent),
          percent,
          order: worldArtOrder(w),
          color: colors[worldArtOrder(w) - 1] ?? "#a8e0cf",
        };
      }),
    [worlds, progress],
  );
  const selected = mobile && captions.find(({ world }) => world.id === selectedId);
  useEffect(() => {
    if (!mobile) {
      setSelectedId(null);
      return;
    }
    if (!selected) return;
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [mobile, selected]);
  useEffect(() => {
    if (!orbit || worlds.length < 2) return;
    const canvas = gl.domElement;
    const pointers = new Set<number>();
    let start = 0, initial = 0;
    const down = (e: PointerEvent) => {
      pointers.add(e.pointerId);
      start = e.clientX;
      initial = angle.current;
      if (pointers.size > 1) touch.current = null;
    };
    const move = (e: PointerEvent) => {
      if (pointers.size !== 1 || !pointers.has(e.pointerId)) return;
      const dx = e.clientX - start;
      if (Math.abs(dx) < 5 && initial === angle.current) return;
      touch.current = null;
      angle.current = initial + dx * Math.PI / (size.width * 0.75);
    };
    const end = (e: PointerEvent) => {
      if (pointers.size > 1) pointers.clear();
      else pointers.delete(e.pointerId);
    };
    canvas.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, [gl, orbit, size.width, worlds.length]);
  useLayoutEffect(() => {
    if (!camera.current || !controls.current) return;
    angle.current = 0;
    camera.current.position.copy(orbit ? phoneEye : menuEye);
    if (orbit) camera.current.setViewOffset(size.width, size.height, 0,
      size.height / 2 - orbit.center, size.width, size.height);
    else if (camera.current.view?.enabled) camera.current.clearViewOffset();
    camera.current.zoom = ring.zoom;
    camera.current.updateProjectionMatrix();
    controls.current.target.copy(menuTarget);
    controls.current.update();
  }, [ring, reset, orbit, size.width, size.height]);
  return (
    <>
      <OrthographicCamera
        ref={camera}
        makeDefault
        position={orbit ? phoneEye : menuEye}
        near={0.2}
        far={20000}
        zoom={ring.zoom}
      />
      {worlds.length > 1 && <CourseRoute ring={ring} />}
      {captions.map(({ world: w, color, order }, index) => (
        <group
          key={w.id}
          ref={(group) => { islands.current[index] = group; }}
          position={ring.positions[index]}
          name={`course-portal:${w.id}`}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(w.id);
            (e.nativeEvent.target as HTMLElement).style.cursor = "pointer";
          }}
          onPointerOut={(e) => {
            setHovered((value) => (value === w.id ? null : value));
            (e.nativeEvent.target as HTMLElement).style.cursor = "";
          }}
          onPointerDown={(e) => {
            if (e.pointerType === "touch") touch.current = { pointerId: e.pointerId, worldId: w.id };
          }}
          onPointerUp={(e) => {
            // Touch leaves the canvas before its synthetic click. At release
            // the scene still filters occlusion, drags and multi-touch gestures.
            if (e.pointerType !== "touch") return;
            const start = touch.current;
            touch.current = null;
            if (start?.pointerId === e.pointerId && start.worldId === w.id) {
              e.stopPropagation();
              chooseIsland(w.id);
            }
          }}
          onClick={(e) => {
            e.stopPropagation();
            if ("pointerType" in e.nativeEvent && e.nativeEvent.pointerType === "touch") return;
            chooseIsland(w.id);
          }}
        >
          <HubIsland order={order} />
          {current === w.id && (
            <mesh position={[0, -2.88, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noPick}>
              <torusGeometry args={[19.5, 0.24, 6, 64]} />
              <meshBasicMaterial color={color} opacity={0.85} transparent depthWrite={false} />
            </mesh>
          )}
        </group>
      ))}
      <Html calculatePosition={origin} portal={labels as RefObject<HTMLElement>} zIndexRange={[19, 2]}>
        <div ref={layer} className="course-captions" style={{ width: size.width, height: size.height }}>
          {mobile ? (
            <>
              {captions.map(({ world: w, completion }) => (
                <button
                  type="button"
                  key={w.id}
                  className="island-access"
                  data-island={w.id}
                  aria-label={`Select ${w.title}`}
                  aria-description={completion}
                  aria-pressed={selectedId === w.id}
                  onFocus={() => setSelectedId(w.id)}
                  onClick={() => {
                    if (selectedId === w.id)
                      layer.current?.querySelector<HTMLButtonElement>(".course-open")?.focus();
                    else setSelectedId(w.id);
                  }}
                />
              ))}
              {selected && (
                <section
                  className="course-preview"
                  aria-label="Selected course"
                  aria-live="polite"
                  data-scene-ui=""
                  style={{ "--portal-color": selected.color } as React.CSSProperties}
                >
                  <h2>{selected.world.title}</h2>
                  <button
                    type="button"
                    className="course-close"
                    aria-label="Close course preview"
                    onClick={() => setSelectedId(null)}
                  >
                    <X size={17} />
                  </button>
                  <span className="course-reading" title={selected.completion}>
                    {selected.percent === null
                      ? selected.completion
                      : `${Number(selected.percent.toFixed(1))}%`}
                  </span>
                  <button
                    type="button"
                    className="course-open"
                    data-course-portal={selected.world.id}
                    aria-label={`Open ${selected.world.title}`}
                    aria-description={selected.completion}
                    onClick={() => onWorld(selected.world.id)}
                  >
                    Open <ArrowRight size={15} />
                  </button>
                </section>
              )}
            </>
          ) : (
            <>
              <svg width={size.width} height={size.height} aria-hidden="true">
                {captions.map(({ world: w, color }) => (
                  <line key={w.id} stroke={color} />
                ))}
              </svg>
              {captions.map(({ world: w, percent, completion, color }, index) => (
                <button
                  type="button"
                  className="subject-portal"
                  key={w.id}
                  data-scene-ui=""
                  data-island={w.id}
                  data-course-portal={w.id}
                  data-highlighted={current === w.id || undefined}
                  data-narrow={ring.seats[index].width < 116 || undefined}
                  onClick={() => onWorld(w.id)}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") setHovered(w.id);
                  }}
                  onPointerLeave={() => setHovered((value) => (value === w.id ? null : value))}
                  onFocus={() => setHovered(w.id)}
                  onBlur={() => setHovered((value) => (value === w.id ? null : value))}
                  aria-label={`Explore ${w.title}`}
                  aria-description={completion}
                  aria-current={activeId === w.id ? "true" : undefined}
                  style={
                    { "--portal-color": color, width: ring.seats[index].width } as React.CSSProperties
                  }
                >
                  <span className="portal-copy">
                    <strong>{w.title}</strong>
                    <small title={completion}>
                      {percent === null ? completion : `${Number(percent.toFixed(1))}%`}
                    </small>
                  </span>
                </button>
              ))}
            </>
          )}
        </div>
      </Html>
      <OrbitControls
        ref={controls}
        domElement={gl.domElement}
        makeDefault
        target={menuTarget}
        minZoom={ring.zoom * menuMinZoom}
        maxZoom={ring.zoom * 2.8}
        minPolarAngle={0.18}
        maxPolarAngle={orbit ? Math.PI / 2 - phoneTilt : 1.16}
        enableRotate={!orbit}
        enablePan={!orbit}
        enableDamping
      />
    </>
  );
}
