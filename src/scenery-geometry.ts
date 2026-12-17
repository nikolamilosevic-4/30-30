import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector3,
  type ColorRepresentation,
} from "three";
import type { Point3 } from "./world-layout";

// Bake many static details into one indexed, vertex-coloured mesh per material.
// The same triangles provide picking and motion clearance in the scene.
const cube = new BoxGeometry();
const orb = new SphereGeometry(1, 12, 8);
const bead = new SphereGeometry(1, 7, 5);
const columns = new Map<number, CylinderGeometry>();
const axis = new Vector3(0, 1, 0);
const origin: Point3 = [0, 0, 0];

export class Scenery {
  private xyz: number[] = [];
  private rgb: number[] = [];
  private triangles: number[] = [];
  private uv: number[] = [];
  private tint = new Color();
  private matrix = new Matrix4();
  private vertex = new Vector3();
  private rotation = new Quaternion();
  private euler = new Euler();
  private size = new Vector3();
  private at = new Vector3();

  add(
    shape: BufferGeometry,
    color: ColorRepresentation,
    center: Point3,
    scale: Point3,
    rotation: Point3 | Quaternion = origin,
  ) {
    const { position, uv } = shape.attributes;
    const start = this.xyz.length / 3;
    this.matrix.compose(
      this.at.set(...center),
      rotation instanceof Quaternion
        ? rotation
        : this.rotation.setFromEuler(this.euler.set(...rotation, "YXZ")),
      this.size.set(...scale),
    );
    this.tint.set(color);
    for (let i = 0; i < position.count; i++) {
      const v = this.vertex
        .fromBufferAttribute(position, i)
        .applyMatrix4(this.matrix);
      this.xyz.push(v.x, v.y, v.z);
      this.rgb.push(this.tint.r, this.tint.g, this.tint.b);
      this.uv.push((uv.getX(i) * scale[0]) / 5, (uv.getY(i) * scale[1]) / 5);
    }
    const idx = shape.index!;
    for (let i = 0; i < idx.count; i++)
      this.triangles.push(start + idx.getX(i));
  }
  box(color: string, p: Point3, size: Point3, yaw = 0, tilt = 0) {
    this.add(cube, color, p, size, [0, yaw, tilt]);
  }
  ball(color: string, p: Point3, size: number | Point3, small = false) {
    this.add(
      small ? bead : orb,
      color,
      p,
      typeof size === "number" ? [size, size, size] : size,
    );
  }
  cylinder(
    color: string,
    p: Point3,
    r: number,
    height: number,
    taper = 1,
    roll = 0,
    yaw = 0,
  ) {
    if (!columns.has(taper))
      columns.set(taper, new CylinderGeometry(taper, 1, 1, 14));
    this.add(columns.get(taper)!, color, p, [r, height, r], [0, yaw, roll]);
  }
  link(color: string, a: Point3, b: Point3, width: number, depth = width) {
    const vector = new Vector3(...b).sub(new Vector3(...a));
    const length = vector.length();
    this.add(
      cube,
      color,
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      [width, length, depth],
      this.rotation.setFromUnitVectors(axis, vector.normalize()),
    );
  }
  // Parallel transport keeps a tapering strand smooth across twists and forks.
  strand(
    points: Point3[],
    from: number,
    to: number,
    color: string,
    end = color,
    sides = 6,
  ) {
    const along = new Vector3(),
      across = new Vector3(1, 0, 0),
      up = new Vector3();
    const first = new Color(color),
      last = new Color(end);
    for (let i = 0; i < points.length; i++) {
      const p = points[i],
        before = points[Math.max(0, i - 1)],
        after = points[Math.min(points.length - 1, i + 1)];
      const t = i / (points.length - 1),
        radius = from * (1 - t) + to * t;
      along
        .set(after[0] - before[0], after[1] - before[1], after[2] - before[2])
        .normalize();
      if (Math.abs(across.dot(along)) > 0.98) across.set(0, 1, 0);
      up.crossVectors(along, across).normalize();
      across.crossVectors(up, along);
      this.tint.copy(first).lerp(last, t);
      const start = this.xyz.length / 3;
      for (let j = 0; j < sides; j++) {
        const a = (j * 2 * Math.PI) / sides;
        const v = this.vertex
          .set(...p)
          .addScaledVector(across, radius * Math.cos(a))
          .addScaledVector(up, radius * Math.sin(a));
        this.xyz.push(v.x, v.y, v.z);
        this.rgb.push(this.tint.r, this.tint.g, this.tint.b);
        this.uv.push(j / sides, t);
        if (i) {
          const k = start + j,
            l = start + ((j + 1) % sides);
          this.triangles.push(k - sides, l - sides, k, k, l - sides, l);
        }
      }
    }
  }
  finish() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.xyz, 3));
    g.setAttribute("color", new Float32BufferAttribute(this.rgb, 3));
    g.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.triangles);
    g.computeVertexNormals();
    return g;
  }
}
