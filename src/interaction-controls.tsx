import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Fog, Quaternion, Vector3 } from "three";
import { gestures, PointerGesture, wheelDistance } from "./interaction";
import type { OrbitControls } from "three-stdlib";

export function InteractionControls({
  overviewExtent = 150,
  resetKey,
  reduced = false,
}: {
  overviewExtent?: number;
  resetKey: string;
  reduced?: boolean;
}) {
  const state = useThree();
  const zoom = useRef<number | null>(null);
  useEffect(() => {
    zoom.current = null;
  }, [resetKey]);
  const last = useRef({
    position: new Vector3(),
    rotation: new Quaternion(),
    time: 0,
  });
  useEffect(() => {
    const canvas = state.gl.domElement,
      root = canvas.closest<HTMLElement>(".three-world")!;
    const guard = new PointerGesture();
    gestures.set(canvas, guard);
    const refresh = () => state.events.update?.();
    const down = (e: PointerEvent) => {
      if ((e.target as Element)?.closest?.("[data-scene-ui]")) return;
      zoom.current = null;
      // Touch taps need no preceding pointermove to establish their canvas target.
      guard.inside = e.target === canvas;
      guard.down(e.pointerId, e.clientX, e.clientY, e.button);
    };
    const move = (e: PointerEvent) => {
      guard.inside = e.target === canvas;
      guard.move(e.pointerId, e.clientX, e.clientY);
      if (guard.dragged || !guard.inside) refresh();
    };
    const up = (e: PointerEvent) => {
      guard.up(e.pointerId);
      refresh();
    };
    const leave = () => {
      guard.inside = false;
      refresh();
    };
    const cancel = () => {
      guard.dragged = true;
      guard.origins.clear();
      leave();
    };
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element)?.closest?.("[data-scene-ui]")) return;
      const control = state.controls as unknown as OrbitControls | null;
      if (!control?.enabled || !control.enableZoom) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.deltaY) return;
      guard.until = performance.now() + 200;
      refresh();
      // One wheel policy for the canvas and its HTML labels. Respect gesture
      // magnitude instead of treating a trackpad movement as one fixed notch.
      zoom.current = wheelDistance(
        zoom.current ?? state.camera.position.distanceTo(control.target),
        e.deltaY,
        e.deltaMode,
        canvas.clientHeight,
        control.minDistance,
        control.maxDistance,
      );
      control.dispatchEvent({ type: "start", target: control });
    };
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
    root.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", cancel, true);
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", leave);
    canvas.addEventListener("pointerleave", leave);
    root.addEventListener("wheel", wheel, { capture: true, passive: false });
    root.addEventListener("click", click, true);
    return () => {
      gestures.delete(canvas);
      document.body.style.cursor = "";
      root.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", cancel, true);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("resize", leave);
      canvas.removeEventListener("pointerleave", leave);
      root.removeEventListener("wheel", wheel, true);
      root.removeEventListener("click", click, true);
    };
  }, [state]);
  useFrame(({ camera, scene, controls, clock, gl }, dt) => {
    const target =
      (controls as unknown as { target?: Vector3 })?.target ?? new Vector3();
    if (zoom.current !== null && controls) {
      const control = controls as unknown as OrbitControls;
      const radial = camera.position.clone().sub(target);
      const radius = radial.length();
      const next =
        radius +
        (zoom.current - radius) * (reduced ? 1 : 1 - Math.exp(-dt * 14));
      camera.position.copy(target).add(radial.setLength(next));
      control.update();
      const guard = gestures.get(gl.domElement);
      if (guard) guard.until = performance.now() + 100;
      if (Math.abs(next - zoom.current) < 0.01) {
        camera.position.copy(target).add(radial.setLength(zoom.current));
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
    if (clock.elapsedTime - last.current.time > 0.08 && guard?.inside) {
      state.events.update?.();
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
      root.dataset.frameMs = (dt * 1000).toFixed(1);
      root.dataset.fogNear = String((scene.fog as Fog)?.near);
    }
  });
  return null;
}
