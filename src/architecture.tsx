import { memo, useMemo, useRef } from "react";
import {
  Group,
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { artFor, StoneMaterial, useMaterialCleanup } from "./art-direction";
import type { Point3 } from "./world-layout";

// Hand-composed architectural kits: academy, monastery, ruins, observatory, citadel.
// Geometry is shared between destinations; the enclosing checkpoint owns its ID.
const cache = new Map<string, BufferGeometry[]>();
function model(
  order: number,
  variant: number,
  landmark: boolean,
  simple: boolean,
) {
  const key = `${order}:${variant}:${landmark}:${simple}`;
  if (cache.has(key)) return cache.get(key)!;
  const parts: BufferGeometry[][] = [[], [], [], [], []];
  const add = (bucket: number, g: BufferGeometry, p: Point3, angle = 0) =>
    parts[bucket].push(g.rotateY(angle).translate(...p));
  const box = (b: number, p: Point3, s: Point3, a = 0) =>
    add(b, new BoxGeometry(...s), p, a);
  const cylinder = (
    b: number,
    p: Point3,
    radius: number,
    height: number,
    top = radius,
    sides = 16,
  ) => add(b, new CylinderGeometry(top, radius, height, sides), p);
  const arch = (x: number, y: number, z: number, radius: number, angle = 0) => {
    add(0, new TorusGeometry(radius, 0.28, 8, 24, Math.PI), [x, y, z], angle);
    for (const sign of [-1, 1])
      box(
        0,
        [
          x + Math.cos(angle) * radius * sign,
          y / 2,
          z - Math.sin(angle) * radius * sign,
        ],
        [0.55, y, 0.65],
      );
  };
  const roof = (
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
  ) => {
    const g = new CylinderGeometry(0, 1, h, 4, 1)
      .rotateY(Math.PI / 4)
      .scale(w / 1.414, 1, d / 1.414);
    add(1, g, [x, y, z]);
    box(2, [x, y - h / 2, z], [w * 1.04, 0.12, d * 1.04]);
  };
  const windows = (
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    count: number,
  ) => {
    for (let i = 0; i < count; i++) {
      const xx = x + (i - (count - 1) / 2) * 1.15;
      box(4, [xx, y, z], [width + 0.17, height + 0.18, 0.1]);
      box(3, [xx, y, z + 0.06], [width, height, 0.1]);
      if (!simple) {
        box(2, [xx, y, z + 0.13], [0.055, height, 0.08]);
        box(2, [xx, y, z + 0.13], [width, 0.055, 0.08]);
        box(
          0,
          [xx, y - height / 2 - 0.12, z + 0.05],
          [width + 0.3, 0.15, 0.35],
        );
      }
    }
  };
  // Open arrival court and entrance stair: the explorer is never inside a wall.
  cylinder(0, [0, -0.5, 0], 4.1, 0.6, 4.1, 40);
  cylinder(0, [0, -0.15, 0], 3.8, 0.16, 3.8, 40);
  for (let i = 0; i < 3; i++)
    box(0, [0, -0.38 + i * 0.14, 3.6 - i * 0.28], [2.8, 0.17, 0.45]);
  if (order === 1) {
    // Sea-facing collegiate gatehouse, slate roof, projecting lantern tower.
    box(0, [0, 2.1, -2.15], [5.1, 4.4, 2.6]);
    roof(0, 5.2, -2.15, 6.1, 3.7, 2.1);
    windows(0, 2.8, -0.79, 0.57, 1.1, 3);
    const x = variant % 2 ? -2.8 : 2.8;
    cylinder(0, [x, 3, -1.7], 1.15, 6.2, 1.05);
    cylinder(2, [x, 6.2, -1.7], 1.3, 0.25);
    cylinder(1, [x, 7.1, -1.7], 1.45, 1.7, 0.12);
    windows(x, 4.8, -0.59, 0.6, 1.2, 1);
    arch(0, 1.7, 0.3, 1.1);
  } else if (order === 2) {
    // Mountainside sanctuary with buttresses, warm lancets and patinated dome.
    cylinder(0, [0, 2.35, -2.05], 2.4, 4.9, 2.25, 24);
    add(
      1,
      new SphereGeometry(2.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      [0, 4.8, -2.05],
    );
    cylinder(2, [0, 7.2, -2.05], 0.22, 1.1, 0.08);
    windows(0, 3, 0.27, 0.55, 1.4, 3);
    for (const s of [-1, 1]) {
      box(0, [s * 2.45, 2, -1.6], [0.6, 4.4, 2.5]);
      roof(s * 2.45, 4.6, -1.6, 0.9, 2.8, 1.1);
    }
    arch(0, 1.75, 0.75, 1.05);
  } else if (order === 3) {
    // Reclaimed stone sanctuary: broken colonnade, lintels and recessed relic.
    for (const x of [-2.4, 2.4])
      for (const z of [-2.5, 0]) {
        const h = variant === 1 && x < 0 && z < 0 ? 2.8 : 4.7;
        cylinder(0, [x, h / 2, z], 0.5, h, 0.38, 16);
        box(0, [x, h, z], [1.1, 0.3, 1.1]);
        cylinder(0, [x, 0.2, z], 0.65, 0.3);
      }
    box(0, [0, 4.9, 0], [6.2, 0.6, 1.1]);
    box(0, [0, 1.25, -2.5], [2.7, 2.5, 1.4]);
    arch(0, 3.7, -2.6, 1.65);
    if (!simple)
      for (let i = 0; i < 5; i++)
        box(0, [-2.8 + i * 1.2, 0.1, -3.2], [0.8, 0.4, 0.8], i * 0.4);
    cylinder(2, [0, 2.6, -2.5], 0.85, 0.12);
  } else if (order === 4) {
    // Alpine observatory, real drum/dome silhouette and a slate-roofed gallery.
    cylinder(0, [1.3, 2.3, -2], 2.1, 4.7, 2.0, 28);
    cylinder(2, [1.3, 4.7, -2], 2.25, 0.23, 2.25, 32);
    add(
      1,
      new SphereGeometry(2.1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      [1.3, 4.85, -2],
    );
    box(2, [1.3, 6, -0.6], [0.22, 1.8, 0.6], 0.05);
    box(0, [-1.65, 1.7, -1.9], [2.6, 3.6, 3.2]);
    roof(-1.65, 4.15, -1.9, 3.3, 3.8, 1.8);
    windows(-1.5, 2.2, -0.25, 0.5, 1.1, 2);
    arch(1.3, 1.4, 0.2, 0.8);
  } else {
    // Desert caravanserai with arched court and stepped corner watchtowers.
    box(0, [0, 2.6, -2.5], [5.9, 5.4, 2.8]);
    for (const x of [-2.65, 2.65]) {
      box(0, [x, 3.15, -1.1], [1.55, 6.5, 1.6]);
      box(2, [x, 6.45, -1.1], [1.85, 0.3, 1.9]);
      for (const d of [-0.5, 0.5]) box(0, [x + d, 6.8, -1.1], [0.4, 0.65, 1.9]);
    }
    add(
      1,
      new SphereGeometry(1.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      [0, 5.3, -2.5],
    );
    arch(0, 2.2, -0.9, 1.25);
    box(4, [0, 1.6, -1.0], [2.3, 3.0, 0.1]);
    windows(0, 4.1, -1.04, 0.6, 0.7, 3);
  }
  if (!simple) {
    for (const x of [-3.1, 3.1]) {
      cylinder(2, [x, 1.3, 2.1], 0.1, 2.7, 0.08, 8);
      box(2, [x, 2.7, 2.1], [0.42, 0.15, 0.42]);
      box(3, [x, 3, 2.1], [0.27, 0.5, 0.27]);
      roof(x, 3.35, 2.1, 0.6, 0.6, 0.3);
    }
    // Cornice, stair edging and a banner give human scale to each arrival court.
    for (const s of [-1, 1]) box(0, [s * 3.4, 0.35, 0.7], [0.45, 0.8, 2]);
  }
  if (landmark) {
    for (const x of [-6.4, 6.4]) {
      box(0, [x, 2.8, -3], [4.1, 5.7, 6.6]);
      roof(x, 6.7, -3, 4.9, 7.4, 2.2);
      windows(x, 3.1, 0.36, 0.6, 1.8, 3);
      for (let i = 0; i < 3; i++)
        box(0, [x, -0.6 - i * 0.3, 0], [5 + i * 0.7, 0.5, 9 + i * 0.8]);
    }
    for (const s of [-1, 1]) {
      cylinder(0, [s * 8.6, 3, -5.8], 1.1, 6.5, 0.95);
      cylinder(1, [s * 8.6, 7, -5.8], 1.45, 1.6, 0.08);
    }
  }
  const result = parts.map((list) => {
    if (!list.length) return new BufferGeometry();
    const merged = mergeGeometries(list)!;
    list.forEach((g) => g.dispose());
    return merged;
  });
  cache.set(key, result);
  return result;
}
export const ArchitectureModel = memo(function ArchitectureModel({
  order,
  variant = 0,
  landmark = false,
  simple = false,
  position = [0, 0, 0],
  scale = 1,
  rotation = 0,
  lit = true,
}: {
  order: number;
  variant?: number;
  landmark?: boolean;
  simple?: boolean;
  position?: Point3;
  scale?: number;
  rotation?: number;
  lit?: boolean;
}) {
  const root = useRef<Group>(null);
  useMaterialCleanup(root);
  const art = artFor(order),
    geometries = useMemo(
      () => model(order, variant % 3, landmark, simple),
      [order, variant, landmark, simple],
    );
  return (
    <group
      position={position}
      scale={scale}
      rotation={[0, rotation, 0]}
      dispose={null}
      name={`authored-architecture:${order}`}
      ref={root}
    >
      {geometries.map(
        (g, i) =>
          g.getAttribute("position") && (
            <mesh key={i} geometry={g} castShadow={i !== 3} receiveShadow>
              {i === 0 ? (
                <StoneMaterial color={art.stone} />
              ) : (
                <meshStandardMaterial
                  color={
                    i === 1
                      ? art.roof
                      : i === 2
                        ? "#746346"
                        : i === 3
                          ? lit
                            ? "#e6ba71"
                            : "#4e646a"
                          : "#293335"
                  }
                  metalness={i === 1 || i === 2 ? 0.35 : 0}
                  roughness={i === 3 ? 0.35 : 0.78}
                  emissive={i === 3 && lit ? "#f6c275" : "#000000"}
                  emissiveIntensity={i === 3 && lit ? 0.7 : 0}
                />
              )}
            </mesh>
          ),
      )}
    </group>
  );
});
