import { memo, useEffect, useMemo } from "react";
import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { ArchitectureModel } from "./architecture";
import { artFor, StoneMaterial } from "./art-direction";
import { Forest } from "./landscape";
import { Trail } from "./terrain";
import type { Point3, WorldPath } from "./world-layout";

// Composed miniature environments, independent of the curriculum generator.
export const HUB_POSITIONS: Point3[] = [
  [-31, 0, 15],
  [-25, 0, -27],
  [15, 0, -33],
  [42, 0, 1],
  [12, 0, 37],
];
const plans = [
  {
    radius: 15,
    ridge: 15,
    rotation: -0.22,
    trees: [
      [-10, -3],
      [-9, 0],
      [-9, 4],
      [8, -5],
      [10, -2],
      [9, 1],
      [-7, -8],
      [5, -9],
    ],
  },
  {
    radius: 14,
    ridge: 24,
    rotation: 0.25,
    trees: [
      [-10, -2],
      [-9, 3],
      [-8, 6],
      [8, -3],
      [9, 0],
      [8, 4],
      [6, 8],
      [-7, -7],
      [5, -8],
      [0, -10],
    ],
  },
  {
    radius: 15,
    ridge: 18,
    rotation: 0.16,
    trees: [
      [-9, -4],
      [-10, 0],
      [-9, 4],
      [9, -5],
      [10, -1],
      [9, 3],
      [6, 8],
      [-6, -8],
      [2, -10],
      [-3, -9],
      [6, -7],
      [-6, 8],
    ],
  },
  {
    radius: 14,
    ridge: 28,
    rotation: -0.25,
    trees: [
      [-9, -1],
      [-9, 3],
      [-8, 6],
      [8, -3],
      [9, 1],
      [7, 5],
      [-5, -8],
      [5, -7],
    ],
  },
  {
    radius: 16,
    ridge: 20,
    rotation: 0.05,
    trees: [
      [-11, 0],
      [-10, 3],
      [11, -2],
      [10, 3],
      [8, 7],
    ],
  },
];
function surface(order: number, x: number, z: number) {
  const hill = (cx: number, cz: number, h: number, wx: number, wz: number) =>
    Math.exp(-((x - cx) ** 2 / wx + (z - cz) ** 2 / wz)) * h;
  let height = 0;
  if (order === 1) height = hill(-6, -7, 4.5, 50, 45) + hill(8, -7, 3, 28, 30);
  if (order === 2) height = hill(-5, -9, 16, 30, 30) + hill(4, -9, 11, 24, 24);
  if (order === 3) height = hill(-6, -8, 8, 50, 40) + hill(7, -7, 6, 40, 44);
  if (order === 4)
    height =
      hill(-5, -9, 21, 24, 28) +
      hill(2, -11, 25, 20, 15) +
      hill(8, -8, 15, 20, 25);
  if (order === 5) {
    const r = Math.sqrt((x + 1) ** 2 / 130 + (z + 9) ** 2 / 35);
    const t = Math.max(0, Math.min(1, (1.2 - r) / 0.55));
    height = 11 * t * t * (3 - 2 * t) + hill(10, -6, 5, 20, 25);
  }
  const erosion =
    (Math.sin(x * 1.3 + z * 0.55) + Math.cos(z * 1.2 - x * 0.3)) *
    0.22 *
    Math.min(3, height / 4);
  return 4.2 + height + erosion + Math.sin(x * 0.42) * Math.sin(z * 0.33) * 0.3;
}
function islandGeometry(order: number) {
  const p: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    segments = 112,
    rings = 34,
    plan = plans[order - 1],
    art = artFor(order);
  for (let r = 0; r <= rings + 12; r++)
    for (let a = 0; a <= segments; a++) {
      const theta = (a / segments) * Math.PI * 2,
        cliff = Math.max(0, r - rings) / 12;
      const radius =
        plan.radius *
        (1 + Math.sin(theta * 3 + order) * 0.1 + Math.cos(theta * 7) * 0.045) *
        (r <= rings
          ? r / rings
          : 1 + Math.sin(cliff * Math.PI) * 0.045 - cliff * 0.04);
      const bay =
        order === 3 ? 1 - 0.18 * Math.max(0, Math.cos(theta - 0.4)) ** 6 : 1;
      const x =
          Math.cos(theta) *
          radius *
          (order === 1 ? 1.15 : order === 4 ? 0.92 : 1) *
          bay,
        z =
          Math.sin(theta) *
          radius *
          (order === 1 ? 0.86 : order === 4 ? 1.1 : 1) *
          bay,
        top = surface(order, x, z);
      const y =
        top * (1 - cliff) -
        5 * cliff +
        Math.sin(theta * 19 + cliff * 24) * cliff * (1 - cliff);
      const color = new Color(cliff ? art.rock : art.ground).lerp(
        new Color(cliff ? art.stone : art.meadow),
        (Math.sin(x * 0.7 + z * 0.5) + 1) * 0.12,
      );
      if (!cliff && order === 4)
        color.lerp(new Color("#eef1e8"), Math.min(1, Math.max(0, (y - 7) / 7)));
      if (!cliff && y > 12 && order !== 4)
        color.lerp(new Color(art.rock), Math.min(0.8, (y - 12) / 12));
      p.push(x, y, z);
      colors.push(...color.toArray());
      uv.push(x / 8, z / 8 + y / 12);
      if (r && a) {
        const i = r * (segments + 1) + a;
        idx.push(
          i,
          i - 1,
          i - segments - 2,
          i,
          i - segments - 2,
          i - segments - 1,
        );
      }
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(p, 3));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export const HubIsland = memo(function HubIsland({ order }: { order: number }) {
  const g = useMemo(() => islandGeometry(order), [order]),
    plan = plans[order - 1];
  const trees = useMemo(
    () =>
      plan.trees
        .filter(
          ([x, z]) =>
            Math.max(
              Math.abs(surface(order, x + 0.5, z) - surface(order, x - 0.5, z)),
              Math.abs(surface(order, x, z + 0.5) - surface(order, x, z - 0.5)),
            ) < 1.1,
        )
        .map(([x, z]): Point3 => [x, surface(order, x, z) - 0.2, z]),
    [plan, order],
  );
  useEffect(() => () => g.dispose(), [g]);
  const road = useMemo(
    (): WorldPath => ({
      id: `hub-court-${order}`,
      from: "",
      to: "",
      regionIndex: 0,
      kind: "road",
      points: Array.from({ length: 18 }, (_, i): Point3 => {
        const z = 15 - i * 0.75,
          x = Math.sin(i * 0.25) * 1.5;
        return [x, surface(order, x, z) + 0.65, z];
      }),
    }),
    [order],
  );
  return (
    <group name={`handcrafted-subject-island:${order}`}>
      <mesh geometry={g} receiveShadow castShadow>
        <StoneMaterial vertexColors bumpScale={0.28} side={2} />
      </mesh>
      <ArchitectureModel
        order={order}
        landmark
        position={[-0.7, surface(order, -0.7, 3), 3]}
        scale={0.9}
        rotation={plan.rotation}
      />
      <ArchitectureModel
        order={order}
        position={[
          order === 5 ? -7 : 6,
          surface(order, order === 5 ? -7 : 6, -4),
          -4,
        ]}
        scale={0.6}
        variant={2}
        rotation={-0.1}
      />
      <Forest
        spots={trees}
        order={order}
        pine={order === 2 || order === 4}
        seed={order * 28}
      />
      <Trail path={road} order={order} />
    </group>
  );
});

const bridges: WorldPath[] = HUB_POSITIONS.map((p, i) => {
  const q = HUB_POSITIONS[(i + 1) % 5],
    dx = q[0] - p[0],
    dz = q[2] - p[2],
    d = Math.hypot(dx, dz),
    start = plans[i].radius * 0.85,
    end = plans[(i + 1) % 5].radius * 0.85;
  return {
    id: `overworld-causeway-${i}`,
    from: "",
    to: "",
    regionIndex: 0,
    kind: "bridge",
    points: Array.from({ length: 24 }, (_, j): Point3 => {
      const t = j / 23,
        r = start + (d - start - end) * t;
      return [
        p[0] + (dx / d) * r,
        4.8 + Math.sin(t * Math.PI) * 1.5,
        p[2] + (dz / d) * r,
      ];
    }),
  };
});
export function OverworldCauseways({orders=[1,2,3,4,5]}:{orders?:number[]}) {
  return (
    <group name="overworld-stone-causeways">
      {bridges.map((p, i) => orders.includes(i+1) && orders.includes((i+1)%5+1) ? (
        <Trail key={p.id} path={p} order={i + 1} />
      ) : null)}
    </group>
  );
}
