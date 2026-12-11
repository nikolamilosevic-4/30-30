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
      current * Math.exp(Math.max(-1000, Math.min(1000, pixels)) * 0.0016),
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
    if (!this.origins.size) this.dragged = button !== 0;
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
      let owner: Object3D | null = accepted[0]?.object ?? null;
      while (
        owner &&
        !owner.userData.checkpointId &&
        !owner.userData.researchOutpostId
      )
        owner = owner.parent;
      const root = state.gl.domElement.closest<HTMLElement>(".three-world");
      if (root)
        root.dataset.hoveredDestination =
          owner?.userData.checkpointId ??
          owner?.userData.researchOutpostId ??
          "";
      return accepted;
    },
  };
};
