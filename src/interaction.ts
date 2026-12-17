import { events, type RootState } from "@react-three/fiber";
import {
  Material,
  Mesh,
  Raycaster,
  Texture,
  Vector2,
  type Intersection,
  type Object3D,
} from "three";

/** Decorative effects must never take part in picking or occlusion. */
export const noPick = () => {};
const pixels = new WeakMap<Texture, ImageData | null>();
function alphaAt(texture: Texture, uv: Vector2) {
  let data = pixels.get(texture);
  if (data === undefined) {
    try {
      const raw = texture.image as {
        data?: Uint8Array;
        width: number;
        height: number;
      };
      if (raw.data?.length === raw.width * raw.height * 4) {
        data = {
          data: raw.data,
          width: raw.width,
          height: raw.height,
        } as unknown as ImageData;
        pixels.set(texture, data);
      } else {
        const source = texture.image as CanvasImageSource & {
          width: number;
          height: number;
        };
        const canvas = document.createElement("canvas");
        canvas.width = source.width;
        canvas.height = source.height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(source, 0, 0);
        data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      }
    } catch {
      data = null;
    }
    pixels.set(texture, data);
  }
  if (!data) return 1;
  const p = texture.transformUv(uv.clone());
  const x = Math.min(data.width - 1, Math.max(0, Math.floor(p.x * data.width)));
  const y = Math.min(
    data.height - 1,
    Math.max(0, Math.floor(p.y * data.height)),
  );
  return data.data[(y * data.width + x) * 4 + 3] / 255;
}
export function visibleSurface(hit: Intersection) {
  for (let o: Object3D | null = hit.object; o; o = o.parent)
    if (!o.visible || o.userData.ignorePicking) return false;
  const mesh = hit.object as Mesh;
  const material = (
    Array.isArray(mesh.material)
      ? mesh.material[hit.face?.materialIndex ?? 0]
      : mesh.material
  ) as (Material & { map?: Texture }) | undefined;
  if (!material?.visible || material.opacity < 0.05) return false;
  if (
    hit.uv &&
    material.map &&
    (material.transparent || material.alphaTest > 0)
  )
    return (
      alphaAt(material.map, hit.uv) * material.opacity >=
      Math.max(0.1, material.alphaTest)
    );
  return true;
}
export function firstVisibleSurface(ray: Raycaster, objects: Object3D[]) {
  return ray.intersectObjects(objects, true).find(visibleSurface);
}
export function destinationId(object: Object3D | undefined): string | null {
  for (let owner = object; owner; owner = owner.parent ?? undefined) {
    const id = owner.userData.checkpointId ?? owner.userData.researchOutpostId;
    if (typeof id === "string") return id;
    if (owner.name === "final-exam-monument") return "$exam";
  }
  return null;
}

export type DestinationHover = { id: string; x: number; y: number };
// A corridor from the last visible surface hit to the facing edge of its
// window. Only passive hover uses this geometry. Presses still raycast.
export function towardWindow(
  origin: { x: number; y: number },
  x: number,
  y: number,
  box: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
) {
  function between(
    a: number,
    b: number,
    start: number,
    end: number,
    min: number,
    max: number,
    from: number,
  ) {
    if (start === end) return false;
    const t = (a - start) / (end - start);
    if (t < 0 || t > 1) return false;
    return b >= from + (min - from) * t - 9 && b <= from + (max - from) * t + 9;
  }
  if (origin.y > box.bottom || origin.y < box.top)
    return between(
      y,
      x,
      origin.y,
      origin.y > box.bottom ? box.bottom : box.top,
      box.left,
      box.right,
      origin.x,
    );
  return between(
    x,
    y,
    origin.x,
    origin.x > box.right ? box.right : box.left,
    box.top,
    box.bottom,
    origin.y,
  );
}
export function canvasPointer(
  x: number,
  y: number,
  rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
) {
  return new Vector2(
    ((x - rect.left) / rect.width) * 2 - 1,
    (-(y - rect.top) / rect.height) * 2 + 1,
  );
}
export const WHEEL_RATE = 0.0016;
// Gain on logarithmic camera distance, independent of OrbitControls' mouse
// and touchscreen settings. A pinch is a scale ratio, not a scroll notch.
export const TOUCHPAD_ZOOM = { scroll: 6.25, pinch: 6.25, menu: 1.75 } as const;

export function pinchPixels(scaleRatio: number) {
  return scaleRatio > 0 && Number.isFinite(scaleRatio)
    ? (-Math.log(scaleRatio) * TOUCHPAD_ZOOM.pinch) / WHEEL_RATE
    : 0;
}

type WheelInput = Pick<
  WheelEvent,
  "deltaMode" | "deltaY" | "ctrlKey" | "timeStamp"
> & {
  wheelDeltaY?: number;
};

// WheelEvent has no device identifier. Leave line/page events and conventional
// mouse detents alone. Follow larger samples in a continuous precision scroll
// only briefly, so switching to the wheel doesn't inherit touchpad sensitivity.
export class TouchpadInput {
  private lastScroll = -Infinity;

  pixels(e: WheelInput): number | null {
    const dy = Math.abs(e.deltaY);
    const detent = dy >= 100 || (e.wheelDeltaY && e.wheelDeltaY % 120 === 0);
    if (e.deltaMode !== 0 || detent) {
      this.lastScroll = -Infinity;
      return null;
    }
    // Chromium and Firefox send desktop pinch as Ctrl + pixel wheel.
    if (e.ctrlKey) return (e.deltaY * TOUCHPAD_ZOOM.pinch) / (100 * WHEEL_RATE);
    if (dy > 48 && e.timeStamp - this.lastScroll > 90) return null;
    this.lastScroll = e.timeStamp;
    return e.deltaY * TOUCHPAD_ZOOM.scroll;
  }
}

export function wheelDistance(
  current: number,
  delta: number,
  mode: number,
  pageHeight: number,
  min: number,
  max: number,
) {
  const pixels = delta * (mode === 1 ? 16 : mode === 2 ? pageHeight : 1);
  return Math.max(
    min,
    Math.min(
      max,
      current * Math.exp(Math.max(-1000, Math.min(1000, pixels)) * WHEEL_RATE),
    ),
  );
}
/** Maximum excursion, not merely the distance between pointer-down and pointer-up. */
export class PointerGesture {
  origins = new Map<number, [number, number]>();
  dragged = false;
  until = 0;
  inside = false;
  eventType = "";
  down(id: number, x: number, y: number, button = 0) {
    if (!this.origins.size) {
      this.dragged = button !== 0;
      this.until = 0;
    }
    this.origins.set(id, [x, y]);
    if (this.origins.size > 1) this.dragged = true;
  }
  move(id: number, x: number, y: number) {
    const p = this.origins.get(id);
    if (p && Math.hypot(x - p[0], y - p[1]) > 5) this.dragged = true;
  }
  up(id: number) {
    this.origins.delete(id);
    if (this.dragged) this.until = performance.now() + 180;
  }
  blocked(now = performance.now()) {
    return (
      !this.inside ||
      (this.dragged && (this.origins.size > 0 || this.eventType === "click")) ||
      now < this.until
    );
  }
}
export const gestures = new WeakMap<HTMLElement, PointerGesture>();

// Pointer events arrive per finger. Sample the whole gesture once per frame
// so a parallel slide doesn't momentarily look like a pinch or a twist.
export class WorldTouches {
  private points = new Map<number, Vector2>();
  private previous: Vector2[] = [];
  private dirty = false;

  private rebase() {
    this.previous = Array.from(this.points.values(), (p) => p.clone());
    this.dirty = false;
  }
  down(id: number, x: number, y: number) {
    this.points.set(id, new Vector2(x, y));
    this.rebase();
  }
  move(id: number, x: number, y: number) {
    const point = this.points.get(id);
    if (!point) return;
    point.set(x, y);
    this.dirty = true;
  }
  up(id: number) {
    if (this.points.delete(id)) this.rebase();
  }
  clear() {
    this.points.clear();
    this.rebase();
  }
  sample() {
    if (!this.dirty || this.points.size > 2) return;
    const [a, b] = this.points.values();
    const [lastA, lastB] = this.previous;
    this.dirty = false;
    if (!b) {
      const pan = a.clone().sub(lastA);
      lastA.copy(a);
      return { pan } as const;
    }
    const before = lastB.clone().sub(lastA);
    const after = b.clone().sub(a);
    const tilt = (a.y + b.y - lastA.y - lastB.y) / 2;
    lastA.copy(a);
    lastB.copy(b);
    // At near-coincident fingertips a tiny movement could flip the camera.
    if (Math.min(before.length(), after.length()) < 16) return;
    const twist = Math.atan2(before.cross(after), before.dot(after));
    const scale = before.length() / after.length();
    return { tilt, twist, scale } as const;
  }
}

export const preciseEvents: typeof events = (store) => {
  const manager = events(store);
  const occlusion = new Raycaster();
  return {
    ...manager,
    compute(event, state) {
      const rect = state.gl.domElement.getBoundingClientRect();
      const guard = gestures.get(state.gl.domElement);
      if (guard) guard.eventType = event.type;
      state.pointer.copy(canvasPointer(event.clientX, event.clientY, rect));
      state.raycaster.near = state.camera.near;
      state.raycaster.far = state.camera.far;
      state.raycaster.setFromCamera(state.pointer, state.camera);
    },
    filter(hits, state: RootState) {
      const guard = gestures.get(state.gl.domElement);
      const valid = hits.filter(visibleSurface);
      let accepted = valid;
      if (guard?.blocked()) accepted = [];
      else if (valid.length) {
        occlusion.ray.copy(state.raycaster.ray);
        occlusion.near = state.camera.near;
        occlusion.far = valid[0].distance + 0.01;
        const front = firstVisibleSurface(occlusion, state.scene.children);
        accepted = front
          ? valid
              .filter(
                (h) =>
                  h.object === front.object &&
                  h.instanceId === front.instanceId &&
                  Math.abs(h.distance - front.distance) < 0.01,
              )
              .slice(0, 1)
          : [];
      }
      return accepted;
    },
  };
};
