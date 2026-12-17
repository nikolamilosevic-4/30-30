import {
  Box3,
  InstancedMesh,
  Matrix4,
  Mesh,
  Raycaster,
  Vector3,
  type Object3D,
} from "three";
import { MeshBVH, acceleratedRaycast } from "three-mesh-bvh";
import { buildAvatarFigure } from "./avatar-sculpt";
import { noPick } from "./interaction";
import { surfaceHeight } from "./landscape";
import {
  surfaceRadius,
  topicEntrance,
  type Point3,
  type WorldLayout,
  type RegionTerrain,
} from "./world-layout";

export const EXPLORER_SCALE = 1.5;
export type AvatarEnvelope = {
  radius: number;
  height: number;
  footOffset: number;
};
const envelopes = new Map<string, AvatarEnvelope>();
/** Includes hats, boards, staffs and backpacks, independent of facing direction. */
export function avatarEnvelope(id: string): AvatarEnvelope {
  if (envelopes.has(id)) return envelopes.get(id)!;
  const model = buildAvatarFigure(id),
    box = new Box3().setFromObject(model);
  const result = {
    radius:
      Math.hypot(
        Math.max(Math.abs(box.min.x), Math.abs(box.max.x)),
        Math.max(Math.abs(box.min.z), Math.abs(box.max.z)),
      ) *
        EXPLORER_SCALE +
      0.18,
    height: (box.max.y - box.min.y) * EXPLORER_SCALE,
    footOffset: -box.min.y * EXPLORER_SCALE + 0.09,
  };
  model.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) =>
        m.dispose(),
      );
    }
  });
  envelopes.set(id, result);
  return result;
}
type Collider = { mesh: Mesh; bounds: Box3; solidBounds: boolean };
type Ground = { mesh: Mesh; region: RegionTerrain };
const cellSize = 12;
const planarDistance = (a: Point3, b: Point3) =>
  Math.hypot(a[0] - b[0], a[2] - b[2]);

/** Broad-phase grid followed by rendered-geometry intersections. Built per scene,
 * never per animation frame. Instanced props retain their individual transforms. */
export class MotionSurface {
  private ground: Ground[] = [];
  private cells = new Map<string, Collider[]>();
  private colliders: Collider[] = [];
  private ray = new Raycaster();
  private heights = new Map<string, { ground: number; top: number }>();
  private pathCells = new Map<
    string,
    { a: Point3; b: Point3; bridge: boolean }[]
  >();
  constructor(
    scene: Object3D,
    readonly layout: WorldLayout,
  ) {
    scene.updateMatrixWorld(true);
    this.ray.firstHitOnly = true;
    const add = (mesh: Mesh, solidBounds = false) => {
      if (!solidBounds) {
        // Private query proxy: accelerate detailed masonry without changing
        // the world's interaction handlers, transforms or triangle ordering.
        const geometry = mesh.geometry;
        if (!geometry.boundsTree) {
          const options = { indirect: true, maxLeafTris: 12 };
          geometry.boundsTree = new MeshBVH(geometry, options);
        }
        const proxy = new Mesh(geometry, mesh.material);
        proxy.matrixWorld.copy(mesh.matrixWorld);
        proxy.raycast = acceleratedRaycast;
        mesh = proxy;
      }
      mesh.geometry.computeBoundingBox();
      const bounds = mesh.geometry
        .boundingBox!.clone()
        .applyMatrix4(mesh.matrixWorld);
      const c = { mesh, bounds, solidBounds };
      this.colliders.push(c);
      for (
        let x = Math.floor(bounds.min.x / cellSize);
        x <= Math.floor(bounds.max.x / cellSize);
        x++
      )
        for (
          let z = Math.floor(bounds.min.z / cellSize);
          z <= Math.floor(bounds.max.z / cellSize);
          z++
        ) {
          const key = `${x},${z}`;
          if (!this.cells.has(key)) this.cells.set(key, []);
          this.cells.get(key)!.push(c);
        }
    };
    scene.traverse((o) => {
      if (!(o instanceof Mesh) || !o.visible || o.raycast === noPick) return;
      let owner: Object3D | null = o,
        region: RegionTerrain | undefined,
        environment = false;
      while (owner) {
        if (owner.name === "study-traveler") return;
        if (owner.userData.lectureRegionId)
          region = layout.regions.find(
            (r) => r.id === owner!.userData.lectureRegionId,
          );
        if (
          owner.userData.checkpointId ||
          owner.userData.researchOutpostId ||
          owner.name.startsWith("terrain:") ||
          owner.name.startsWith("path:") ||
          owner.name === "final-exam-monument"
        )
          environment = true;
        owner = owner.parent;
      }
      if (!environment) return;
      if (region && o.geometry.userData.surfaceGrid) {
        this.ground.push({ mesh: o, region });
        return;
      }
      const materials = Array.isArray(o.material) ? o.material : [o.material];
      if (materials.every((m) => !m.visible || m.opacity < 0.5)) return;
      if (o instanceof InstancedMesh) {
        const transform = new Matrix4();
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, transform);
          const proxy = new Mesh(o.geometry, o.material);
          proxy.matrixWorld.multiplyMatrices(o.matrixWorld, transform);
          add(proxy, true);
        }
      } else add(o);
    });
    for (const path of layout.paths)
      for (let i = 1; i < path.points.length; i++) {
        const a = path.points[i - 1],
          b = path.points[i];
        const bridge =
          path.kind === "bridge" &&
          planarDistance(path.points[0], path.points.at(-1)!) > 45;
        for (
          let x = Math.floor((Math.min(a[0], b[0]) - 3) / cellSize);
          x <= Math.floor((Math.max(a[0], b[0]) + 3) / cellSize);
          x++
        )
          for (
            let z = Math.floor((Math.min(a[2], b[2]) - 3) / cellSize);
            z <= Math.floor((Math.max(a[2], b[2]) + 3) / cellSize);
            z++
          ) {
            const key = `${x},${z}`;
            if (!this.pathCells.has(key)) this.pathCells.set(key, []);
            this.pathCells.get(key)!.push({ a, b, bridge });
          }
      }
  }
  clearSamples() {
    this.heights.clear();
  }
  road(x: number, z: number) {
    let best = { distance: Infinity, height: -Infinity, bridge: false };
    for (const { a, b, bridge } of this.pathCells.get(
      `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`,
    ) ?? []) {
      const dx = b[0] - a[0],
        dz = b[2] - a[2];
      const t = Math.max(
        0,
        Math.min(
          1,
          ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1),
        ),
      );
      const d = Math.hypot(x - a[0] - t * dx, z - a[2] - t * dz);
      if (d < best.distance)
        best = { distance: d, height: a[1] + t * (b[1] - a[1]) - 0.42, bridge };
    }
    return best;
  }
  column(x: number, z: number) {
    const key = `${x.toFixed(2)},${z.toFixed(2)}`;
    const cached = this.heights.get(key);
    if (cached) return cached;
    let ground = -Infinity;
    for (const g of this.ground) {
      const angle = Math.atan2(z - g.region.center[2], x - g.region.center[0]);
      const edge = surfaceRadius(g.region, angle);
      if (
        Math.hypot(x - g.region.center[0], z - g.region.center[2]) >
        edge * 0.995
      )
        continue;
      ground = Math.max(ground, surfaceHeight(g.mesh.geometry, g.region, x, z));
    }
    const road = this.road(x, z);
    if (road.distance < 2.1) ground = Math.max(ground, road.height);
    let top = ground;
    this.ray.set(new Vector3(x, 1000, z), new Vector3(0, -1, 0));
    this.ray.far = 1500;
    for (const c of this.cells.get(
      `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`,
    ) ?? []) {
      if (
        x < c.bounds.min.x ||
        x > c.bounds.max.x ||
        z < c.bounds.min.z ||
        z > c.bounds.max.z ||
        c.bounds.max.y < top
      )
        continue;
      const y = c.solidBounds
        ? c.bounds.max.y
        : this.ray.intersectObject(c.mesh, false)[0]?.point.y;
      if (y !== undefined) top = Math.max(top, y);
    }
    // Outpost and exam platforms provide ground above the sea.
    if (!Number.isFinite(ground)) {
      for (const o of this.layout.outposts ?? [])
        if (Math.hypot(x - o.center[0], z - o.center[2]) < 13.5)
          ground = Math.max(ground, o.center[1] + 0.15);
      const { gate } = this.layout;
      if (gate && Math.hypot(x - gate[0], z - gate[2]) < 9)
        ground = Math.max(ground, gate[1]);
    }
    const value = { ground, top };
    this.heights.set(key, value);
    return value;
  }
  sample(x: number, z: number, radius: number) {
    const center = this.column(x, z);
    let ground = center.ground,
      top = center.top;
    for (const ring of [0.5, 1])
      for (let i = 0; i < 16; i++) {
        const angle = (i * Math.PI) / 8;
        const p = this.column(
          x + Math.cos(angle) * radius * ring,
          z + Math.sin(angle) * radius * ring,
        );
        ground = Math.max(ground, p.ground);
        top = Math.max(top, p.top);
      }
    return { ground, top, obstacle: Math.max(0, top - ground) };
  }
  arrival(id: string, avatar: AvatarEnvelope): Point3 | undefined {
    const cp = this.layout.checkpoints.find((c) => c.id === id);
    const desired = cp
      ? topicEntrance(cp)
      : (this.layout.outposts?.find((o) => o.id === id)?.position ??
        (id === "$exam" ? this.layout.gate : undefined));
    if (!desired) return;
    // Usually the entrance centre; a clearance search also handles future scenery/assets.
    for (const forward of [0, 1.4, 2.8, 4.2])
      for (const offset of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, 3.5, -3.5]) {
        const x = desired[0] + offset,
          z = desired[2] + (cp ? forward + Math.abs(offset) * 0.2 : 0);
        const s = this.sample(x, z, avatar.radius);
        if (Number.isFinite(s.top) && s.obstacle < 0.9)
          return [x, s.top + avatar.footOffset, z];
      }
    return undefined;
  }
  flightClearance(from: Point3, to: Point3, avatar: AvatarEnvelope) {
    // An in-flight redirect can already be above the required clearance.
    // Repeated turns should not keep lifting the avatar farther into the sky.
    let peak = to[1];
    // Conservative swept bounds cover thin spires between terrain samples.
    for (const { bounds } of this.colliders) {
      let lo = 0,
        hi = 1;
      for (const [k, min, max] of [
        [0, bounds.min.x - avatar.radius, bounds.max.x + avatar.radius],
        [2, bounds.min.z - avatar.radius, bounds.max.z + avatar.radius],
      ]) {
        const d = to[k] - from[k];
        if (Math.abs(d) < 1e-8) {
          if (from[k] < min || from[k] > max) {
            hi = -1;
            break;
          }
        } else {
          const a = (min - from[k]) / d,
            b = (max - from[k]) / d;
          lo = Math.max(lo, Math.min(a, b));
          hi = Math.min(hi, Math.max(a, b));
        }
      }
      if (lo <= hi) peak = Math.max(peak, bounds.max.y + avatar.footOffset);
    }
    const length = planarDistance(from, to),
      steps = Math.max(2, Math.ceil(length / 1.5));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const s = this.sample(
        from[0] + (to[0] - from[0]) * t,
        from[2] + (to[2] - from[2]) * t,
        avatar.radius + 0.4,
      );
      if (Number.isFinite(s.top))
        peak = Math.max(peak, s.top + avatar.footOffset);
    }
    return Math.max(0, peak + 3.5 - Math.max(from[1], to[1]));
  }
}
