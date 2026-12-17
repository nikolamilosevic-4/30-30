import { memo, useLayoutEffect, useRef } from "react";
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { assetUrl } from "./asset-url";
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Vector3,
} from "three";
import { noPick } from "./interaction";
import { barkSegment, combine, sculptLobe, tint } from "./kingdom-geometry";
import {
  habitatFor,
  poolRadius,
  seededPoint,
  waterCoordinates,
  type Watercourse,
} from "./kingdom-habitats";
import {
  noise,
  shorelineRadius,
  topicEntrance,
  type Point3,
  type RegionTerrain,
} from "./world-layout";

type Grove = NonNullable<ReturnType<typeof habitatFor>>["grove"][number];
type Plant = {
  position: Point3;
  rotation: number;
  scale: Point3;
  color?: string;
};
const white = new Color("#b2c68d");
const soil = new Color("#827563");
const leaf = (p: Vector3) => {
  p.multiplyScalar(
    1 + Math.sin(p.x * 7 + p.z * 3) * Math.cos(p.y * 5 + p.z * 5) * 0.11,
  );
};
const textured = (x: number, y: number, z: number) =>
  0.85 +
  Math.sin(x * 5.2 + z * 3.1) * Math.sin(y * 3.7 + z * 2.8) * 0.15 +
  Math.min(0.27, y * 0.026);
const crowns = new Map<
  Grove,
  [BufferGeometry, BufferGeometry, BufferGeometry]
>();

function treeModel(kind: Grove) {
  const prior = crowns.get(kind);
  if (prior) return prior;
  const bark: BufferGeometry[] = [];
  const canopy: BufferGeometry[] = [];
  const sprays: BufferGeometry[] = [];
  const stem: Point3 =
    kind === "palm" ? [1.65, 8.5, 0] : [0.27, kind === "fir" ? 9.2 : 7.3, 0];
  const mid: Point3 = kind === "palm" ? [0.25, 4.1, 0.13] : [-0.38, 3.2, 0.15];
  const branch = (a: Point3, b: Point3, from: number, to: number) =>
    bark.push(tint(barkSegment(a, b, from, to), soil, textured));
  const bough = (at: Point3, scale: Point3, rotation = 0) =>
    canopy.push(
      tint(sculptLobe(at, scale, 11, leaf, rotation), white, textured),
    );
  const spray = (at: Point3, size: number, turn: number, slant: number) => {
    const g = new PlaneGeometry(size, size * 0.82);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++)
      uv.setXY(
        i,
        (kind === "fir" ? 0.512 : 0.008) + uv.getX(i) * 0.481,
        0.512 + uv.getY(i) * 0.481,
      );
    sprays.push(
      g
        .rotateX(slant)
        .rotateY(turn)
        .translate(...at),
    );
  };
  branch([0, -0.5, 0], mid, kind === "mangrove" ? 0.75 : 0.64, 0.37);
  branch(mid, stem, 0.38, 0.13);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4;
    const root = kind === "mangrove" ? 2.3 : 1.37;
    branch(
      [0, 0.8, 0],
      [Math.cos(a) * root, -0.18, Math.sin(a) * root],
      0.27,
      0.07,
    );
  }
  if (kind === "fir") {
    for (let layer = 0; layer < 5; layer++) {
      const spread = 2.9 - layer * 0.48;
      const y = 2.8 + layer * 1.58;
      const crown = sculptLobe(
        [0.12, y, 0],
        [spread, 2.25, spread],
        12,
        (p) => {
          const flare = (1 - p.y) * 0.54 + 0.23;
          p.x *= flare;
          p.z *= flare;
          leaf(p);
        },
      );
      canopy.push(tint(crown, white, textured));
      for (let i = 0; i < 5; i++) {
        const a = i * 2.4 + layer * 0.74;
        spray(
          [Math.cos(a) * spread * 0.67, y - 0.35, Math.sin(a) * spread * 0.67],
          spread * 1.15,
          a,
          -0.8,
        );
      }
    }
  } else if (kind === "palm") {
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      for (let j = 0; j < 5; j++) {
        const u = (j + 1) / 5;
        const reach = 4.6 * u;
        const at: Point3 = [
          stem[0] + dx * reach,
          stem[1] + Math.sin(Math.PI * u) * 1.27 - u * 0.9,
          dz * reach,
        ];
        const frond = sculptLobe(
          [0, 0, 0],
          [1.48 - u * 0.36, 0.12, 0.84 * Math.sin(u * 2.4)],
          8,
          leaf,
        )
          .rotateY(-a)
          .translate(...at);
        canopy.push(tint(frond, white, textured));
      }
    }
  } else {
    const broad = kind === "mangrove" ? 1.19 : 1;
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4;
      const spread = (2.1 + noise(i) * 1.15) * broad;
      const height = 5.3 + noise(i + 8) * 2.78;
      const tip: Point3 = [Math.cos(a) * spread, height, Math.sin(a) * spread];
      branch([mid[0], 3.5 + noise(i + 99) * 1.8, mid[2]], tip, 0.29, 0.08);
      bough(tip, [2.41, kind === "blossom" ? 1.65 : 2.15, 2.18]);
      bough([tip[0] * 0.7, tip[1] + 1.28, tip[2] * 0.76], [1.71, 1.63, 1.95]);
      for (let j = 0; j < 3; j++) {
        const angle = a + j * 2.4;
        spray(
          [
            tip[0] + Math.cos(angle) * 1.65,
            tip[1] + 0.7 + j * 0.3,
            tip[2] + Math.sin(angle) * 1.65,
          ],
          2.45 + noise(j + i * 8) * 1.01,
          angle,
          -0.59 + noise(j + 25) * 1.6,
        );
      }
    }
    bough([stem[0], stem[1] + 1.35, stem[2]], [2.95, 2.07, 2.55]);
  }
  const result: [BufferGeometry, BufferGeometry, BufferGeometry] = [
    combine(bark),
    combine(canopy),
    sprays.length ? combine(sprays) : new BufferGeometry(),
  ];
  crowns.set(kind, result);
  return result;
}

const fern = (() => {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      dx = Math.cos(a),
      dz = Math.sin(a);
    for (let j = 0; j < 7; j++) {
      const u = j / 6;
      const spread = (0.12 + (j % 2) * 0.2) * Math.sin(u * 2.85);
      const x = dx * u * 1.65;
      const z = dz * u * 1.65;
      const y = Math.sin(u * 2.2) * (1.0 + 0.28 * noise(i + 8));
      const n = positions.length / 3;
      positions.push(
        x - dz * spread,
        y - 0.055,
        z + dx * spread,
        x,
        y,
        z,
        x + dz * spread,
        y - 0.055,
        z - dx * spread,
      );
      if (j)
        indices.push(
          n - 3,
          n,
          n - 2,
          n - 2,
          n,
          n + 1,
          n - 2,
          n + 1,
          n - 1,
          n - 1,
          n + 1,
          n + 2,
        );
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return tint(
    geometry,
    "#8bb655",
    (x, y) => 0.58 + Math.max(0.02, y * 0.44 + x * 0.11),
  );
})();

const stone = tint(
  sculptLobe([0, 0.03, 0], [1.4, 0.77, 1.01], 9, (p) => {
    p.multiplyScalar(
      1 + 0.21 * Math.sin(p.x * 6 + p.y * 2.9) * Math.cos(p.z * 3.1 - p.y),
    );
    p.y = Math.max(-0.52, p.y);
  }),
  "#e2dacf",
  (x, y, z) =>
    0.67 + Math.sin(x * 3.2 + y * 9.4 + z) * 0.22 + Math.max(0, y) * 0.42,
);

function flowerMesh() {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const x = (noise(i * 5) - 0.5) * 1.85;
    const z = (noise(i * 5 + 2) - 0.5) * 1.74;
    const h = 0.46 + noise(i * 5 + 1) * 0.55;
    parts.push(
      tint(
        barkSegment([x * 0.9, -0.06, z * 0.86], [x, h, z], 0.045, 0.031, 5),
        "#43753b",
      ),
    );
    parts.push(
      tint(sculptLobe([x, h + 0.035, z], [0.11, 0.069, 0.11], 6), "#fff0a2"),
    );
    for (let j = 0; j < 5; j++) {
      const a = (j * Math.PI * 2) / 5;
      const petal = sculptLobe([0, 0, 0], [0.157, 0.041, 0.093], 5)
        .rotateY(-a)
        .translate(x + Math.cos(a) * 0.16, h, z + Math.sin(a) * 0.16);
      parts.push(
        tint(
          petal,
          i % 3 === 0 ? "#fff7c6" : i % 3 === 1 ? "#ffb5ad" : "#b49ae8",
        ),
      );
    }
  }
  return combine(parts);
}
const flower = flowerMesh();

const reeds = (() => {
  const points: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < 19; i++) {
    const a = i * 2.4;
    const h = 0.8 + noise(i) * 1.8;
    const x = Math.cos(a) * noise(i + 31) * 0.5;
    const z = Math.sin(a) * noise(i + 31) * 0.5;
    const w = 0.06 + noise(i + 2) * 0.07;
    const n = points.length / 3;
    points.push(
      x - w,
      0,
      z,
      x + w,
      0,
      z,
      x * 2 - w,
      h * 0.62,
      z * 2,
      x * 2 + w,
      h * 0.62,
      z * 2,
      x * 3 + 0.14,
      h,
      z * 3,
    );
    indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3, n + 2, n + 3, n + 4);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return tint(g, "#91b359", (x, y) => 0.56 + y * 0.21 + x * 0.1);
})();

const grass = (() => {
  const points: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const x = dx * noise(i + 8) * 0.65;
    const z = dz * noise(i + 8) * 0.65;
    const h = 0.48 + noise(i + 23) * 0.62;
    const n = points.length / 3;
    points.push(
      x - dz * 0.09,
      0,
      z + dx * 0.09,
      x + dz * 0.09,
      0,
      z - dx * 0.09,
      x + dx * 0.13,
      h * 0.61,
      z + dz * 0.13,
      x + dx * 0.34,
      h,
      z + dz * 0.34,
    );
    faces.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return tint(geometry, "#b2cb63", (_x, y) => 0.48 + y * 0.49);
})();

const color = new Color();
const plantMaterials = [
  new MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }),
  new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: 2 }),
];

function BatchedPlants({
  geometry,
  placements,
  pick,
  cast,
  side = 0,
  material,
}: {
  geometry: BufferGeometry;
  placements: Plant[];
  pick?: boolean;
  cast?: boolean;
  side?: 0 | 2;
  material?: MeshStandardMaterial;
}) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const batch = mesh.current;
    if (!batch) return;
    const pivot = new Object3D();
    placements.forEach(({ position, rotation, scale, color: shade }, i) => {
      pivot.position.set(...position);
      pivot.rotation.y = rotation;
      pivot.scale.set(...scale);
      pivot.updateMatrix();
      batch.setMatrixAt(i, pivot.matrix);
      batch.setColorAt(i, color.set(shade ?? "#ffffff"));
    });
    batch.instanceMatrix.needsUpdate = true;
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    batch.computeBoundingSphere();
  }, [placements]);
  if (!placements.length) return null;
  return (
    <instancedMesh
      ref={mesh}
      args={[
        geometry,
        material ?? plantMaterials[side === 2 ? 1 : 0],
        placements.length,
      ]}
      castShadow={cast}
      receiveShadow
      raycast={pick ? undefined : noPick}
      dispose={null}
    />
  );
}

export function waterMargin(
  water: Watercourse | undefined,
  x: number,
  z: number,
) {
  if (!water) return Infinity;
  const { along, across } = waterCoordinates(water, x, z);
  const bank =
    Math.hypot(along, across) - poolRadius(water, Math.atan2(across, along));
  return water.waterfall && along > 0 && along < water.reach + 3
    ? Math.min(bank, Math.abs(across) - water.width - 1.8)
    : bank;
}

export function plantSites(
  region: RegionTerrain,
  surface: (x: number, z: number) => number,
  clearance: (x: number, z: number) => number,
  water: Watercourse | undefined,
  low: boolean,
) {
  const habitat = habitatFor(region)!;
  const trees = new Map<Grove, Plant[]>();
  const ferns: Plant[] = [];
  const flowers: Plant[] = [];
  const banks: Plant[] = [];
  const rocks: Plant[] = [];
  const grassland: Plant[] = [];
  const [cx, , cz] = region.center;
  const entrances = region.checkpoints.map(topicEntrance);
  const nearEntrance = (x: number, z: number, margin: number) =>
    entrances.some((p) => Math.hypot(x - p[0], z - p[2]) < margin);
  const count = Math.round((low ? 53 : 96) * habitat.density);
  const groveAnchors = [-2.4, -1.15, 0.41, 2.2].map((a, i) => [
    cx + Math.cos(a + region.seed * 0.017) * region.radius * (0.51 + i * 0.06),
    cz + Math.sin(a + region.seed * 0.017) * region.radius * (0.51 + i * 0.06),
  ]);
  const place = (
    x: number,
    z: number,
    scale: number,
    i: number,
    shade?: string,
  ): Plant => ({
    position: [x, surface(x, z) - 0.05, z],
    rotation: noise(i + region.seed) * Math.PI * 2,
    scale: [scale, scale * (0.83 + noise(i + 27) * 0.37), scale],
    color: shade,
  });
  let planted = 0;
  for (let i = 0; i < count * 13 && planted < count; i++) {
    const [ex, ez] = groveAnchors[i % groveAnchors.length];
    const [dx, dz] = seededPoint(region.seed + 74, i, region.radius * 0.46);
    const x = ex + dx;
    const z = ez + dz;
    const angle = Math.atan2(z - cz, x - cx);
    const foliageClearance = region.checkpoints.some((cp) => {
      const dx = x - cp.position[0];
      const dz = z - cp.position[2];
      return (
        Math.hypot(dx, dz) < 13 || (dz > 0 && dz < 29 && Math.abs(dx) < 8.6)
      );
    });
    if (
      foliageClearance ||
      nearEntrance(x, z, 12) ||
      clearance(x, z) < 9.2 ||
      waterMargin(water, x, z) < 2.1 ||
      Math.hypot(x - cx, z - cz) > shorelineRadius(region, angle) * 0.91
    )
      continue;
    if (
      [...trees.values()].some((grove) =>
        grove.some(
          ({ position }) => Math.hypot(position[0] - x, position[2] - z) < 3.1,
        ),
      )
    )
      continue;
    const kind = habitat.grove[i % habitat.grove.length];
    if (!trees.has(kind)) trees.set(kind, []);
    trees
      .get(kind)!
      .push(
        place(
          x,
          z,
          0.57 + noise(i + 3) * 0.54,
          i,
          habitat.canopy[i % habitat.canopy.length],
        ),
      );
    planted++;
  }
  for (let i = 0; i < (low ? 218 : 430); i++) {
    const [dx, dz] = seededPoint(region.seed + 311, i, region.radius);
    const x = cx + dx;
    const z = cz + dz;
    const angle = Math.atan2(dz, dx);
    if (
      Math.hypot(dx, dz) > shorelineRadius(region, angle) * 0.98 ||
      clearance(x, z) < 4.1
    )
      continue;
    const margin = waterMargin(water, x, z);
    if (margin < -0.8) continue;
    if (margin < 2.8) {
      banks.push(place(x, z, 0.65 + noise(i + 70) * 1.05, i));
    } else if (
      i % 7 === 0 &&
      clearance(x, z) > 8.2 &&
      !nearEntrance(x, z, 10.5)
    ) {
      rocks.push(
        place(x, z, 0.46 + noise(i + 4) ** 2 * 1.68, i, habitat.stone),
      );
    } else if (i % 4 === 1 || (region.index === 1 && i % 3 === 0)) {
      flowers.push(place(x, z, 0.62 + noise(i + 12) * 0.85, i));
    } else {
      ferns.push(place(x, z, 0.43 + noise(i + 61) * 0.82, i));
    }
  }
  for (let i = 0; i < (low ? 420 : 720); i++) {
    const [dx, dz] = seededPoint(region.seed + 819, i, region.radius);
    const x = cx + dx;
    const z = cz + dz;
    if (
      Math.hypot(dx, dz) > shorelineRadius(region, Math.atan2(dz, dx)) * 0.96 ||
      clearance(x, z) < 3.2 ||
      nearEntrance(x, z, 4.2) ||
      waterMargin(water, x, z) < -0.38
    )
      continue;
    grassland.push(
      place(
        x,
        z,
        0.43 + noise(i + 42) * 0.55,
        i,
        i % 4 === 0 ? habitat.sunlit : "#d0de9b",
      ),
    );
  }
  return { trees, ferns, flowers, banks, rocks, grassland };
}

export const KingdomPlants = memo(function KingdomPlants({
  plants,
  low,
  center,
}: {
  plants: ReturnType<typeof plantSites>;
  low: boolean;
  center: Point3;
}) {
  const atlas = useTexture(assetUrl("materials/foliage-atlas.png"));
  const leaves = useRef<MeshStandardMaterial | null>(null);
  if (!leaves.current)
    leaves.current = new MeshStandardMaterial({
      map: atlas,
      side: 2,
      alphaTest: 0.62,
      color: "#b8c890",
      roughness: 0.88,
    });
  useLayoutEffect(() => {
    const material = leaves.current;
    return () => material?.dispose();
  }, []);
  const details = useRef<Group>(null);
  useFrame(({ camera }) => {
    const p = camera.position;
    if (details.current)
      details.current.visible =
        (p.x - center[0]) ** 2 +
          (p.y - center[1]) ** 2 +
          (p.z - center[2]) ** 2 <
        (low ? 116 : 163) ** 2;
  });
  return (
    <group name="kingdom-vegetation">
      {[...plants.trees.entries()].map(([kind, placements]) => {
        const [trunks, crowns] = treeModel(kind);
        return (
          <group key={kind} name={`grove:${kind}`}>
            <BatchedPlants
              geometry={trunks}
              placements={placements.map((tree) => ({
                ...tree,
                color: undefined,
              }))}
              pick
              cast={!low}
            />
            <BatchedPlants
              geometry={crowns}
              placements={placements}
              pick
              cast={!low}
            />
          </group>
        );
      })}
      <group ref={details}>
        {[...plants.trees.entries()].map(([kind, placements]) => {
          const sprays = treeModel(kind)[2];
          return (
            sprays.getAttribute("position") && (
              <BatchedPlants
                key={kind}
                geometry={sprays}
                placements={placements}
                material={leaves.current!}
              />
            )
          );
        })}
        <BatchedPlants geometry={fern} placements={plants.ferns} side={2} />
        <BatchedPlants
          geometry={grass}
          placements={plants.grassland}
          side={2}
        />
        <BatchedPlants geometry={flower} placements={plants.flowers} />
        <BatchedPlants geometry={reeds} placements={plants.banks} side={2} />
      </group>
      <BatchedPlants
        geometry={stone}
        placements={plants.rocks}
        pick
        cast={!low}
      />
    </group>
  );
});
