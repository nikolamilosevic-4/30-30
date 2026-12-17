import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Fog,
  OrthographicCamera,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Spherical,
  Vector3,
} from "three";
import {
  canvasPointer,
  destinationId,
  firstVisibleSurface,
  gestures,
  pinchPixels,
  PointerGesture,
  WorldTouches,
  TouchpadInput,
  TOUCHPAD_ZOOM,
  wheelDistance,
  towardWindow,
  type DestinationHover,
} from "./interaction";
import type { OrbitControls } from "three-stdlib";
import { fieldZoom } from "./field-zoom";
import { buildHoverRange } from "./hover-range";
import type { NavigationTelemetry, WorldLayout } from "./world-layout";

// Measure the actual desktop overlays once when starting a precision zoom.
function lessonViewport(canvas: HTMLCanvasElement) {
  const app = canvas.closest(".app");
  const rect = canvas.getBoundingClientRect();
  if (!app || rect.width < 700 || rect.height < 400) return;
  const box = (selector: string) => {
    const bounds = app.querySelector(selector)?.getBoundingClientRect();
    return bounds?.width ? bounds : undefined;
  };
  const top = box(".topbar")?.bottom ?? rect.top;
  const bottom = box(".dock-toggle")?.top ?? box(".world-dock")?.top ?? rect.bottom;
  const left = box(".progression-window")?.right ?? box(".left-panel-toggle")?.right ?? rect.left;
  const right = box(".map-controls")?.left ?? rect.right;
  if (right - left < 300 || bottom - top < 220) return;
  return {
    left: 2 * (left + 14 - rect.left) / rect.width - 1,
    right: 2 * (right - 14 - rect.left) / rect.width - 1,
    bottom: 1 - 2 * (bottom - 14 - rect.top) / rect.height,
    top: 1 - 2 * (top + 14 - rect.top) / rect.height,
  };
}

export function InteractionControls({
  overviewExtent = 150,
  exploreRegion,
  resetKey,
  reduced = false,
  onDestinationPress,
  onDestinationHover,
  layout,
  telemetry,
  clearPreview,
}: {
  overviewExtent?: number;
  exploreRegion?: number;
  resetKey: string;
  reduced?: boolean;
  onDestinationPress?: (id: string | null) => void;
  onDestinationHover?: (hovered: DestinationHover | null) => void;
  layout: WorldLayout | null;
  telemetry: RefObject<NavigationTelemetry>;
  clearPreview: RefObject<(() => void) | null>;
}) {
  const state = useThree();
  const press = useRef(onDestinationPress);
  press.current = onDestinationPress;
  const inRange = useMemo(() => layout && buildHoverRange(layout), [layout]);
  const syncPreview = useRef<() => void>(() => {});
  const recheckHover = useRef<() => void>(() => {});
  const applyTouch = useRef<(() => void) | null>(null);
  const zoom = useRef<number | null>(null);
  const route = useRef<ReturnType<typeof fieldZoom>>(null);
  const precision = useRef(false);
  const panned = useRef(false);
  useEffect(() => {
    zoom.current = null;
    route.current = null;
    panned.current = false;
  }, [
    resetKey,
    state.camera,
    state.size.width,
    state.size.height,
    exploreRegion,
    layout,
  ]);
  const last = useRef({
    position: new Vector3(),
    rotation: new Quaternion(),
    time: 0,
  });
  useEffect(() => {
    const canvas = state.gl.domElement,
      root = canvas.closest<HTMLElement>(".three-world")!;
    const guard = new PointerGesture();
    const touches = layout ? new WorldTouches() : null;
    if (touches) {
      applyTouch.current = () => {
        if (!guard.dragged) return;
        const change = touches.sample();
        const control = state.controls as unknown as OrbitControls | null;
        const camera = state.camera;
        const height = canvas.clientHeight;
        if (!change || !control?.enabled || !(camera instanceof PerspectiveCamera) || !height)
          return;
        const offset = camera.position.clone().sub(control.target);
        if (change.pan) {
          // Translate the eye and target together at the depth of the map.
          const units = 2 * offset.length() * Math.tan(camera.fov * Math.PI / 360) / height;
          control.target.add(
            new Vector3(-change.pan.x, change.pan.y, 0)
              .applyQuaternion(camera.quaternion)
              .multiplyScalar(units),
          );
        } else {
          const orbit = new Spherical().setFromVector3(offset);
          orbit.theta += change.twist;
          orbit.phi -= change.tilt * Math.PI / height;
          orbit.phi = Math.max(control.minPolarAngle, Math.min(control.maxPolarAngle, orbit.phi));
          orbit.radius = Math.max(control.minDistance, Math.min(control.maxDistance, orbit.radius * change.scale));
          offset.setFromSpherical(orbit);
        }
        camera.position.copy(control.target).add(offset);
        control.update();
      };
    }
    const picker = new Raycaster();
    const pressed = new Map<number, string | null>();
    let activeHover: DestinationHover | null = null;
    let previewId: string | null = null;
    root.dataset.hoveredDestination = "";
    let point: { x: number; y: number } | null = null;
    let dismissTimer: number | undefined;
    gestures.set(canvas, guard);
    const refresh = () => state.events.update?.();
    const pick = (x: number, y: number) => {
      state.camera.updateMatrixWorld();
      picker.near = state.camera.near;
      picker.far = state.camera.far;
      picker.setFromCamera(
        canvasPointer(x, y, canvas.getBoundingClientRect()),
        state.camera,
      );
      return destinationId(
        firstVisibleSurface(picker, state.scene.children)?.object,
      );
    };
    const cancelDismiss = () => {
      window.clearTimeout(dismissTimer);
      dismissTimer = undefined;
    };
    // Keep the real hit available for travel. Only the passive preview is
    // range-limited. Touch and explicitly selected windows bypass this path.
    const updatePreview = (freshPick = false) => {
      const next =
        activeHover && inRange?.(activeHover.id, telemetry.current.position)
          ? activeHover
          : null;
      if (previewId === (next?.id ?? null)) return;
      if (next && !freshPick) {
        // The player entered range under a stationary mouse. Check the
        // surface again in case the camera or an overlay has moved.
        if (guard.origins.size || performance.now() < guard.until) return;
        if (
          !point ||
          document.elementFromPoint(point.x, point.y) !== canvas ||
          pick(point.x, point.y) !== next.id
        ) {
          activeHover = null;
          canvas.style.cursor = "";
          return;
        }
      }
      previewId = next?.id ?? null;
      root.dataset.hoveredDestination = previewId ?? "";
      onDestinationHover?.(next);
    };
    syncPreview.current = updatePreview;
    const showHover = (next: DestinationHover | null) => {
      cancelDismiss();
      activeHover = next;
      canvas.style.cursor = next ? "pointer" : "";
      updatePreview(true);
    };
    clearPreview.current = () => showHover(null);
    const cardAt = (target: Element | null) =>
      target?.closest?.<HTMLElement>("[data-destination-window]")?.dataset
        .destinationWindow;
    const keepCard = () =>
      !!activeHover &&
      ((document.activeElement?.matches(":focus-visible") &&
        cardAt(document.activeElement) === activeHover.id) ||
        !!document.querySelector("dialog.study-dialog[open]"));
    const dismissHover = () => {
      if (!activeHover || dismissTimer !== undefined) return;
      dismissTimer = window.setTimeout(() => {
        dismissTimer = undefined;
        if (keepCard()) return;
        if (
          point &&
          cardAt(document.elementFromPoint(point.x, point.y)) ===
            activeHover?.id
        )
          return;
        showHover(null);
      }, 130);
    };
    const updateHover = (x: number, y: number, moved: boolean) => {
      const target = document.elementFromPoint(x, y);
      guard.inside = target === canvas;
      if (guard.dragged && guard.origins.size) {
        showHover(null);
        return;
      }
      if (
        !onDestinationHover ||
        guard.origins.size ||
        performance.now() < guard.until
      )
        return;
      if (keepCard() || (activeHover && cardAt(target) === activeHover.id)) {
        cancelDismiss();
        return;
      }
      if (activeHover && previewId && guard.inside) {
        const card = root.querySelector<HTMLElement>(
          "[data-destination-window]",
        );
        if (
          card?.dataset.destinationWindow === previewId &&
          card.style.visibility === "visible" &&
          towardWindow(activeHover, x, y, card.getBoundingClientRect())
        ) {
          cancelDismiss();
          canvas.style.cursor = "";
          return;
        }
      }
      const id = guard.inside && (moved || activeHover) ? pick(x, y) : null;
      if (id && (moved || activeHover?.id === id)) {
        showHover({ id, x, y });
        return;
      }
      dismissHover();
    };
    recheckHover.current = () => {
      if (point) updateHover(point.x, point.y, false);
    };
    const down = (e: PointerEvent) => {
      if (e.target !== canvas) {
        // A fresh click on HTML controls is separate from the previous drag.
        if (
          !guard.origins.size &&
          (e.target as Element)?.closest?.("[data-scene-ui]")
        ) {
          guard.dragged = false;
          guard.until = 0;
        }
        return;
      }
      zoom.current = null;
      route.current = null;
      guard.inside = true;
      guard.down(e.pointerId, e.clientX, e.clientY, e.button);
      if (e.pointerType === "touch") {
        touches?.down(e.pointerId, e.clientX, e.clientY);
        point = null;
        showHover(null);
      }
      // Remember the surface actually pressed. Camera damping or an ongoing
      // flight can move it by the time the pointer comes up.
      if (press.current && !guard.dragged)
        pressed.set(e.pointerId, pick(e.clientX, e.clientY));
    };
    const move = (e: PointerEvent) => {
      guard.move(e.pointerId, e.clientX, e.clientY);
      if (guard.origins.has(e.pointerId) && guard.dragged) {
        const modified = e.ctrlKey || e.metaKey || e.shiftKey;
        if (layout ? e.pointerType === "touch" || (modified ? e.buttons === 2 : e.buttons === 1)
                   : e.buttons === 2 || modified)
          panned.current = true;
      }
      if (e.pointerType === "touch") {
        touches?.move(e.pointerId, e.clientX, e.clientY);
        return;
      }
      updateHover(e.clientX, e.clientY, true);
      point = { x: e.clientX, y: e.clientY };
      if (guard.dragged || !guard.inside) refresh();
    };
    const up = (e: PointerEvent) => {
      guard.move(e.pointerId, e.clientX, e.clientY);
      const bounds = canvas.getBoundingClientRect();
      const tap =
        pressed.has(e.pointerId) &&
        !guard.dragged &&
        e.clientX >= bounds.left &&
        e.clientX < bounds.right &&
        e.clientY >= bounds.top &&
        e.clientY < bounds.bottom;
      const id = pressed.get(e.pointerId) ?? null;
      pressed.delete(e.pointerId);
      if (touches && e.pointerType === "touch" && guard.origins.has(e.pointerId)) {
        applyTouch.current?.();
        touches.up(e.pointerId);
      }
      guard.up(e.pointerId);
      if (tap && press.current) {
        showHover(null);
        if (id || e.pointerType !== "touch") press.current(id);
      }
      refresh();
    };
    const leave = (e: PointerEvent) => {
      guard.inside = false;
      if (
        activeHover &&
        cardAt(e.relatedTarget as Element | null) === activeHover.id
      )
        cancelDismiss();
      else dismissHover();
      refresh();
    };
    let gestureScale: number | null = null;
    const cancel = () => {
      gestureScale = null;
      touches?.clear();
      guard.dragged = true;
      guard.origins.clear();
      pressed.clear();
      guard.inside = false;
      point = null;
      showHover(null);
      refresh();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.target === canvas && ["PageUp", "PageDown"].includes(e.key)) {
        panned.current = true;
        zoom.current = null;
        route.current = null;
      }
      if (
        e.key === "Escape" &&
        !document.querySelector("dialog.study-dialog[open]")
      )
        showHover(null);
    };
    const pad = new TouchpadInput();
    const overScene = (e: Event) =>
      e.target instanceof Element &&
      !e.target.closest(
        "[data-scene-ui], [role=dialog], dialog, [data-no-world-keys]",
      );
    const queueZoom = (
      delta: number,
      mode: number,
      input: "mouse" | "scroll" | "pinch",
    ) => {
      const control = state.controls as unknown as OrbitControls | null;
      if (!delta || !control?.enabled || !control.enableZoom) return;
      guard.until = performance.now() + 200;
      showHover(null);
      refresh();
      // The menu changes magnification, while the worlds change orbit radius.
      // Accumulate against the pending target even between animation frames.
      const menu = state.camera instanceof OrthographicCamera;
      const current =
        zoom.current ??
        (menu
          ? state.camera.zoom
          : state.camera.position.distanceTo(control.target));
      precision.current = input !== "mouse" && !menu;
      if (!precision.current) route.current = null;
      else if (
        !panned.current &&
        exploreRegion !== undefined &&
        layout &&
        state.camera instanceof PerspectiveCamera &&
        !telemetry.current.moving
      ) {
        route.current ??= fieldZoom(
          layout,
          exploreRegion,
          state.camera,
          control.target,
          control.maxDistance,
          lessonViewport(canvas),
        );
      }
      // The compact orthographic map keeps its existing narrower zoom range and gain.
      if (menu && input !== "mouse")
        delta *= TOUCHPAD_ZOOM.menu / TOUCHPAD_ZOOM[input];
      zoom.current = route.current
        ? Math.max(
            control.minDistance,
            Math.min(
              control.maxDistance,
              route.current.advance(current, delta),
            ),
          )
        : wheelDistance(
            current,
            menu ? -delta : delta,
            mode,
            canvas.clientHeight,
            menu ? control.minZoom : control.minDistance,
            menu ? control.maxZoom : control.maxDistance,
          );
      control.dispatchEvent({ type: "start", target: control });
    };
    const wheel = (e: WheelEvent) => {
      if (!overScene(e)) return;
      if (gestureScale !== null) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      const pixels = pad.pixels(e);
      if (pixels === null && state.camera instanceof OrthographicCamera) {
        // Preserve the menu's native OrbitControls mouse wheel notch.
        zoom.current = null;
        if (e.ctrlKey) e.preventDefault();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      queueZoom(
        pixels ?? e.deltaY,
        e.deltaMode,
        pixels === null ? "mouse" : e.ctrlKey ? "pinch" : "scroll",
      );
    };
    // Desktop WebKit exposes a cumulative gesture scale instead of Ctrl+wheel.
    // Touchscreen gestures use pointer events instead.
    const gesture = (e: Event) => {
      if (e.type === "gesturestart") {
        if (
          !overScene(e) ||
          guard.origins.size ||
          !matchMedia("(pointer: fine)").matches
        )
          return;
        gestureScale = 1;
      }
      if (gestureScale === null) return;
      e.preventDefault();
      if (e.type === "gestureend") {
        gestureScale = null;
        return;
      }
      const scale = (e as Event & { scale: number }).scale;
      if (scale > 0 && Number.isFinite(scale)) {
        if (overScene(e))
          queueZoom(pinchPixels(scale / gestureScale), 0, "pinch");
        gestureScale = scale;
      }
    };
    // The fingers can lift after the pointer has crossed a panel boundary.
    const gestureEvents = [
      [root, "gesturestart"],
      [root, "gesturechange"],
      [window, "gestureend"],
    ] as const;
    const click = (e: MouseEvent) => {
      if (
        (e.target as Element)?.closest?.("[data-scene-ui]") &&
        !guard.origins.size &&
        performance.now() >= guard.until
      )
        return;
      if (e.detail && (guard.dragged || performance.now() < guard.until)) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    };
    root.addEventListener("focusout", dismissHover);
    root.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", cancel, true);
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", cancel);
    window.addEventListener("keydown", escape);
    canvas.addEventListener("pointerleave", leave);
    root.addEventListener("wheel", wheel, { capture: true, passive: false });
    for (const [target, type] of gestureEvents)
      target.addEventListener(type, gesture, { capture: true, passive: false });
    root.addEventListener("click", click, true);
    return () => {
      showHover(null);
      syncPreview.current = () => {};
      clearPreview.current = null;
      applyTouch.current = null;
      recheckHover.current = () => {};
      canvas.style.cursor = "";
      gestures.delete(canvas);
      document.body.style.cursor = "";
      root.removeEventListener("focusout", dismissHover);
      root.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", cancel, true);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("resize", cancel);
      window.removeEventListener("keydown", escape);
      canvas.removeEventListener("pointerleave", leave);
      root.removeEventListener("wheel", wheel, true);
      for (const [target, type] of gestureEvents)
        target.removeEventListener(type, gesture, true);
      root.removeEventListener("click", click, true);
    };
  }, [
    state,
    clearPreview,
    inRange,
    telemetry,
    onDestinationHover,
    layout,
    exploreRegion,
  ]);
  useFrame(({ camera, scene, controls, clock, gl }, dt) => {
    applyTouch.current?.();
    syncPreview.current();
    const target =
      (controls as unknown as { target?: Vector3 })?.target ?? new Vector3();
    if (zoom.current !== null && controls) {
      const control = controls as unknown as OrbitControls;
      const menu = camera instanceof OrthographicCamera;
      const current = menu ? camera.zoom : camera.position.distanceTo(target);
      const difference = zoom.current - current;
      const done =
        reduced || Math.abs(difference) < (menu ? current * 0.0001 : 0.01);
      const next = done
        ? zoom.current
        : precision.current
          ? current *
            Math.exp(
              // Bound the step even when a browser coalesces an entire
              // flick into one frame. The remaining distance stays queued.
              Math.max(-0.16, Math.min(0.16,
                Math.log(zoom.current / current) *
                  (1 - Math.exp(-Math.min(dt, 0.05) * 13)))),
            )
          : current + difference * (1 - Math.exp(-dt * 14));
      if (menu) {
        camera.zoom = Math.max(
          control.minZoom,
          Math.min(control.maxZoom, next),
        );
        camera.updateProjectionMatrix();
      } else if (route.current) {
        route.current.apply(next);
        // After returning to play, the next swipe should measure the strip anew.
        if (done && next <= route.current.initial + 0.01) route.current = null;
      } else {
        camera.position.sub(target).setLength(next).add(target);
      }
      control.update();
      const guard = gestures.get(gl.domElement);
      if (guard) guard.until = performance.now() + 100;
      if (done) {
        zoom.current = null;
        control.dispatchEvent({ type: "end", target: control });
      }
    }
    const distance = camera.position.distanceTo(target);
    if (scene.fog instanceof Fog) {
      // Fog follows actual viewing distance, including manual zoom and pan.
      scene.fog.near = Math.max(180, distance * 1.15);
      scene.fog.far = Math.max(700, distance * 3.5);
    }
    const far = Math.max(20000, distance * 8);
    if (camera.far !== far) {
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    const moved =
      last.current.position.distanceToSquared(camera.position) > 0.00001 ||
      last.current.rotation.angleTo(camera.quaternion) > 0.00001;
    const guard = gestures.get(gl.domElement);
    if (moved && guard?.dragged && !guard.origins.size)
      guard.until = performance.now() + 100;
    // Re-pick while the camera changes under a stationary cursor, and after wheel/drag settles.
    if (moved && clock.elapsedTime - last.current.time > 0.08) {
      recheckHover.current();
      if (guard?.inside) state.events.update?.();
      last.current.time = clock.elapsedTime;
    }
    last.current.position.copy(camera.position);
    last.current.rotation.copy(camera.quaternion);
    const root = gl.domElement.closest<HTMLElement>(".three-world");
    if (root)
      root.dataset.distantView = String(distance > overviewExtent * 1.9);
    root
      ?.querySelector(".scene-labels")
      ?.classList.toggle(
        "camera-gesture",
        !!guard &&
          ((guard.origins.size > 0 && guard.dragged) ||
            performance.now() < guard.until),
      );
    if (root) {
      root.dataset.cameraDistance = distance.toFixed(2);
      if (camera instanceof OrthographicCamera)
        root.dataset.cameraZoom = camera.zoom.toFixed(5);
      root.dataset.frameMs = (dt * 1000).toFixed(1);
      root.dataset.fogNear = String((scene.fog as Fog)?.near);
    }
  });
  return null;
}
