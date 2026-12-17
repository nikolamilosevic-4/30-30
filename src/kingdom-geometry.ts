import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Quaternion,
  SphereGeometry,
  Float32BufferAttribute,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Point3 } from "./world-layout";

const axis = new Vector3(0, 1, 0);

export function barkSegment(
  a: Point3,
  b: Point3,
  bottom: number,
  top: number,
  sides = 8,
) {
  const start = new Vector3(...a);
  const end = new Vector3(...b);
  const delta = end.clone().sub(start);
  const middle = start.lerp(end, 0.5);
  return new CylinderGeometry(top, bottom, delta.length() + 0.04, sides)
    .applyQuaternion(
      new Quaternion().setFromUnitVectors(axis, delta.normalize()),
    )
    .translate(middle.x, middle.y, middle.z);
}

export function sculptLobe(
  position: Point3,
  size: Point3,
  detail = 12,
  shape?: (point: Vector3) => void,
  rotation = 0,
) {
  const g = new SphereGeometry(1, detail, Math.ceil(detail * 0.65));
  if (shape) {
    const p = g.getAttribute("position");
    const v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      shape(v);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
  }
  return g
    .scale(...size)
    .rotateZ(rotation)
    .translate(...position);
}

export function tint(
  geometry: BufferGeometry,
  shade: Color | string,
  variation?: (x: number, y: number, z: number) => number,
) {
  const p = geometry.getAttribute("position");
  const color = typeof shade === "string" ? new Color(shade) : shade;
  const values = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const f = variation?.(p.getX(i), p.getY(i), p.getZ(i)) ?? 1;
    values.set([color.r * f, color.g * f, color.b * f], i * 3);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(values, 3));
  return geometry;
}

export function combine(parts: BufferGeometry[]) {
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return geometry;
}
