import { memo, useEffect, useMemo } from "react";
import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  TorusGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ArchitectureModel } from "./architecture";
import { noPick } from "./interaction";
import { artFor, StoneMaterial } from "./art-direction";
import {
  RockFoundation,
  Forest,
  Meadow,
  landscapeField,
  sculptTerrain,
  surfaceHeight,
  ShoreFoam,
} from "./landscape";
import {
  noise,
  shorelineRadius,
  type Point3,
  type RegionTerrain,
  type WorldPath,
} from "./world-layout";

export function Block({
  position = [0, 0, 0],
  size = [1, 1, 1],
  color = "#b9c9b8",
  rotation = 0,
  glow = false,
}: {
  position?: Point3;
  size?: Point3;
  color?: string;
  rotation?: number;
  glow?: boolean;
}) {
  return (
    <mesh
      position={position}
      rotation={[0, rotation, 0]}
      castShadow
      receiveShadow
    >
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        roughness={0.78}
        emissive={glow ? color : "#000000"}
        emissiveIntensity={glow ? 0.8 : 0}
      />
    </mesh>
  );
}
export function Pillar({
  position = [0, 0, 0],
  radius = 1,
  height = 1,
  color = "#b9c9b8",
  sides = 16,
}: {
  position?: Point3;
  radius?: number;
  height?: number;
  color?: string;
  sides?: number;
}) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <cylinderGeometry args={[radius, radius * 1.04, height, sides]} />
      <StoneMaterial color={color} />
    </mesh>
  );
}

function blocksSightline(
  region: RegionTerrain,
  x: number,
  z: number,
  large = false,
) {
  return region.checkpoints.some((cp) => {
    const dx = x - cp.position[0],
      dz = z - cp.position[2];
    const along = dx * 0.579 + dz * 0.815,
      across = Math.abs(dx * 0.815 - dz * 0.579);
    return (
      Math.hypot(dx, dz - 2.8) < (large ? 27 : 16) ||
      (along > 0 && along < (large ? 50 : 25) && across < (large ? 11 : 6))
    );
  });
}

export const Terrain = memo(function Terrain({
  region,
  paths,
  low,
  order,
}: {
  region: RegionTerrain;
  paths: WorldPath[];
  low: boolean;
  reduced: boolean;
  order: number;
}) {
  const field = useMemo(() => landscapeField(region, paths), [region, paths]);
  const geometry = useMemo(
    () => sculptTerrain(region, field, order, low),
    [region, field, order, low],
  );
  const landmark = useMemo(
    () =>
      Array.from({ length: 48 }, (_, i): Point3 => {
        const a = Math.PI * 1.15 + (i * Math.PI) / 24,
          x = region.center[0] + Math.cos(a) * region.radius * 0.64,
          z = region.center[2] + Math.sin(a) * region.radius * 0.64;
        const heights = [
          [-11, -8],
          [11, -8],
          [-11, 8],
          [11, 8],
          [0, 0],
        ].map(([dx, dz]) => surfaceHeight(geometry, region, x + dx, z + dz));
        return [x, Math.max(...heights) + 0.4, z];
      }).find(
        (p) =>
          !blocksSightline(region, p[0], p[2], true) &&
          field.clearance(p[0], p[2]) > 21 &&
          p[1] - surfaceHeight(geometry, region, p[0], p[2]) < 6,
      ),
    [region, field, geometry],
  );
  const spots = useMemo(() => {
    const points: Point3[] = [],
      count = order === 5 ? (low ? 12 : 24) : low ? 30 : 74;
    for (let i = 0; i < count * 14 && points.length < count; i++) {
      const a = noise(region.seed + i * 3) * Math.PI * 2,
        r = Math.sqrt(noise(region.seed + i * 3 + 1)) * region.radius * 0.89;
      const x = region.center[0] + Math.cos(a) * r,
        z = region.center[2] + Math.sin(a) * r;
      if (
        r > shorelineRadius(region, a) * 0.88 ||
        field.clearance(x, z) < 10.5 ||
        blocksSightline(region, x, z) ||
        (landmark && Math.hypot(x - landmark[0], z - landmark[2]) < 22)
      )
        continue;
      points.push([x, surfaceHeight(geometry, region, x, z) - 0.12, z]);
    }
    return points;
  }, [region, field, landmark, low, order, geometry]);
  const meadow = useMemo(
    () =>
      spots
        .flatMap((p, i) =>
          Array.from({ length: low ? 2 : 5 }, (_, j): Point3 => {
            const a = i + j * 2.4,
              x = p[0] + Math.cos(a) * (3 + j),
              z = p[2] + Math.sin(a) * (3 + j);
            return [x, surfaceHeight(geometry, region, x, z), z];
          }),
        )
        .filter(
          (p) =>
            field.clearance(p[0], p[2]) > 5 &&
            Math.hypot(p[0] - region.center[0], p[2] - region.center[2]) <
              shorelineRadius(
                region,
                Math.atan2(p[2] - region.center[2], p[0] - region.center[0]),
              ) *
                0.94,
        ),
    [spots, field, low, geometry, region],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group
      name={`terrain:${region.id}`}
      userData={{ lectureRegionId: region.id }}
    >
      <mesh geometry={geometry} receiveShadow castShadow>
        <StoneMaterial vertexColors bumpScale={0.38} side={2} />
      </mesh>
      <Forest
        spots={spots}
        seed={region.seed}
        order={order}
        pine={order === 2 || order === 4}
      />
      <Meadow spots={meadow} />
      {landmark && (
        <Pillar
          position={[landmark[0], landmark[1] - 5.1, landmark[2] - 2]}
          height={10}
          radius={14}
          color={artFor(order).stone}
          sides={48}
        />
      )}
      {landmark && (
        <ArchitectureModel
          order={order}
          variant={region.index}
          position={landmark}
          landmark
          scale={1.35}
          rotation={-0.18}
        />
      )}
      <ShoreFoam region={region} />
    </group>
  );
});

export function pathGeometry(points: Point3[], width: number) {
  const p: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  let length = 0;
  points.forEach((v, i) => {
    const before = points[Math.max(0, i - 1)],
      after = points[Math.min(points.length - 1, i + 1)];
    const dx = after[0] - before[0],
      dz = after[2] - before[2],
      d = Math.hypot(dx, dz) || 1;
    if (i) length += Math.hypot(v[0] - before[0], v[2] - before[2]);
    for (const sign of [-1, 1]) {
      p.push(
        v[0] + (dz / d) * width * sign,
        v[1] - 0.42,
        v[2] - (dx / d) * width * sign,
      );
      uv.push(sign < 0 ? 0 : 1, length / 5);
    }
    if (i) {
      const j = i * 2;
      indices.push(j - 2, j, j - 1, j - 1, j, j + 1);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function trailMasonry(path: WorldPath) {
  const parts: BufferGeometry[] = [],
    bridge = path.kind === "bridge",
    width = bridge ? 4.4 : 2.25;
  let sincePost = 100,
    sincePier = 100;
  const addBox = (position: Point3, size: Point3, rotation: number) =>
    parts.push(
      new BoxGeometry(...size).rotateY(rotation).translate(...position),
    );
  path.points.forEach((p, i) => {
    if (!i) return;
    const q = path.points[i - 1],
      dx = p[0] - q[0],
      dz = p[2] - q[2],
      len = Math.hypot(dx, dz),
      a = Math.atan2(dx, dz);
    const x = (p[0] + q[0]) / 2,
      y = (p[1] + q[1]) / 2,
      z = (p[2] + q[2]) / 2;
    sincePost += len;
    sincePier += len;
    for (const side of [-1, 1]) {
      const xx = x + Math.cos(a) * width * side,
        zz = z - Math.sin(a) * width * side;
      addBox(
        [xx, y + (bridge ? 0.8 : -0.3), zz],
        [bridge ? 0.4 : 0.36, bridge ? 0.32 : 0.24, len + 0.15],
        a,
      );
      if (bridge && sincePost > 3.8) {
        addBox([xx, y + 0.15, zz], [0.42, 1.55, 0.42], a);
        addBox([xx, y + 1.02, zz], [0.64, 0.18, 0.64], a);
      }
    }
    if (bridge) {
      addBox([x, y - 0.8, z], [9, 0.8, len + 0.12], a);
      if (sincePier > 15) {
        const height = Math.max(2, y + 3);
        addBox([x, y - height / 2 - 0.8, z], [3.2, height, 2.2], a);
        // Carved corbels beneath the deck read as structural masonry, not floating rails.
        addBox([x, y - 1.4, z], [5.5, 0.7, 3.5], a);
        sincePier = 0;
      }
    }
    if (sincePost > 3.8) sincePost = 0;
  });
  if (path.kind === "tunnel") {
    const mid = Math.floor(path.points.length / 2);
    for (const index of [
      Math.max(1, mid - 3),
      mid,
      Math.min(path.points.length - 2, mid + 3),
    ]) {
      const p = path.points[index],
        q = path.points[index + 1],
        a = Math.atan2(q[0] - p[0], q[2] - p[2]);
      parts.push(
        new TorusGeometry(3.2, 0.55, 10, 28, Math.PI)
          .rotateY(a)
          .translate(p[0], p[1] + 3, p[2]),
      );
      for (const s of [-1, 1])
        addBox(
          [
            p[0] + Math.cos(a) * 3.2 * s,
            p[1] + 1.2,
            p[2] - Math.sin(a) * 3.2 * s,
          ],
          [1.1, 3.6, 1.2],
          a,
        );
    }
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

export const Trail = memo(function Trail({
  path,
  order = 1,
}: {
  path: WorldPath;
  order?: number;
  color?: string;
  complete?: boolean;
}) {
  const surface = useMemo(
    () => pathGeometry(path.points, path.kind === "bridge" ? 4.4 : 2.25),
    [path],
  );
  const masonry = useMemo(() => trailMasonry(path), [path]);
  useEffect(
    () => () => {
      surface.dispose();
      masonry?.dispose();
    },
    [surface, masonry],
  );
  return (
    <group name={`path:${path.id}`}>
      <mesh geometry={surface} receiveShadow>
        <StoneMaterial
          color={order === 5 ? "#dcc49d" : "#c3b9a2"}
          bumpScale={0.32}
          side={2}
        />
      </mesh>
      {masonry && (
        <mesh geometry={masonry} castShadow receiveShadow>
          <StoneMaterial color={artFor(order).stone} />
        </mesh>
      )}
    </group>
  );
});

function gateGeometry() {
  const parts: BufferGeometry[] = [];
  const box = (p: Point3, s: Point3) =>
    parts.push(new BoxGeometry(...s).translate(...p));
  for (let i = 0; i < 6; i++)
    box([0, i * 0.3 - 1.7, 2.6 - i * 0.6], [24 - i * 0.8, 0.36, 20 - i * 0.7]);
  for (const side of [-1, 1]) {
    box([side * 6.4, 9.5, -2], [4.1, 19, 5]);
    box([side * 6.4, 19.2, -2], [5.4, 0.7, 6]);
    for (let i = 0; i < 4; i++)
      box([side * 6.4 + (i - 1.5) * 1.5, 20, -2], [0.75, 1.2, 6]);
    for (let i = 0; i < 6; i++)
      box([side * 6.4, 2 + i * 2.8, 0.65], [4.4, 0.2, 0.6]);
  }
  parts.push(
    new TorusGeometry(4.5, 0.9, 12, 40, Math.PI)
      .scale(1, 1, 2)
      .translate(0, 9.2, -1.5),
  );
  parts.push(
    new TorusGeometry(5.7, 0.25, 8, 40, Math.PI).translate(0, 9.2, 0.7),
  );
  box([0, 15, -2], [18, 1.1, 5]);
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}
export function Monument({
  position,
  accent,
  onClick,
  order = 1,
}: {
  position: Point3;
  accent: string;
  onClick: () => void;
  order?: number;
}) {
  const geometry = useMemo(gateGeometry, []),
    art = artFor(order);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group
      position={position}
      name="final-exam-monument"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <RockFoundation height={position[1]} radius={21} order={order} />
      <mesh geometry={geometry} castShadow receiveShadow>
        <StoneMaterial color={art.stone} />
      </mesh>
      {[-1, 1].map((s) => (
        <ArchitectureModel
          key={s}
          order={order}
          position={[s * 13, -0.4, -7]}
          scale={1.55}
          variant={1}
        />
      ))}
      <mesh raycast={noPick} position={[0, 7.3, -2]}>
        <planeGeometry args={[8, 14]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={0.6}
          transparent
          opacity={0.13}
          side={2}
          depthWrite={false}
        />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 5.2, 7, 0.8]}>
          <mesh>
            <boxGeometry args={[0.2, 12, 0.2]} />
            <meshStandardMaterial
              color="#d7b76d"
              metalness={0.6}
              roughness={0.5}
            />
          </mesh>
          <mesh position={[s * 0.8, 2.5, 0]}>
            <boxGeometry args={[1.5, 4.5, 0.08]} />
            <meshStandardMaterial color={art.roof} side={2} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
