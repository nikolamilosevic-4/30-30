import { memo, useEffect, useMemo } from "react";
import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  TorusGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ArchitectureModel } from "./architecture";
import { DecisionGarden } from "./decision-gardens";
import { CodeDistrict, SimulationSurface } from "./simulation";
import { DistrictSurface } from "./world-atmosphere";
import { AlpineRidge, Antiquities } from "./hillside-scenery";
import { Scenery } from "./scenery-geometry";
import { noPick } from "./interaction";
import { artFor, StoneMaterial } from "./art-direction";
import { InscribedTrail, LanguageMonument, LanguageScenery } from "./language-art";
import { habitatFor } from "./kingdom-habitats";
import { KingdomTerrain } from "./kingdom-terrain";
import { DataPath, TechnologyFacility, TechnologyPlatform } from "./technology";
import { campusArtOrder, campusDistrict } from "./campus-design";
import { MedicalCampusBuilding } from "./medical-campus";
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
  levelCourts,
  terrainHeight,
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
function blocksSightline(
  region: RegionTerrain,
  x: number,
  z: number,
) {
  return region.checkpoints.some((cp) => {
    const dx = x - cp.position[0],
      dz = z - cp.position[2];
    const along = dx * 0.579 + dz * 0.815,
      across = Math.abs(dx * 0.815 - dz * 0.579);
    return (
      Math.hypot(dx, dz - 2.8) < 16 ||
      (along > 0 && along < 25 && across < 6)
    );
  });
}

export const Terrain = memo(function Terrain({
  region,
  paths,
  low,
  reduced,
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
  const kingdom = !!habitatFor(region);
  useEffect(() => () => geometry.dispose(), [geometry]);
  if (order === 7) {
    return (
      <group name={`terrain:${region.id}`} userData={{ lectureRegionId: region.id }}>
        <TechnologyPlatform region={region} field={field} geometry={geometry} low={low} />
      </group>
    );
  }
  if (kingdom) {
    return (
      <group name={`terrain:${region.id}`} userData={{ lectureRegionId: region.id }}>
        <KingdomTerrain region={region} field={field} geometry={geometry} low={low} reduced={reduced} />
      </group>
    );
  }
  return <StandardTerrain region={region} field={field} geometry={geometry} low={low} order={order} reduced={reduced}/>;
});

function StandardTerrain({ region, field, geometry, low, order, reduced }: {
  region: RegionTerrain; field: ReturnType<typeof landscapeField>;
  geometry: BufferGeometry; low: boolean; order: number; reduced: boolean;
}) {
  const campus = order === campusArtOrder;
  const district = campusDistrict(region.territoryIndex);
  const spots = useMemo(() => {
    const points: Point3[] = [],
      count = campus ? (low ? 14 : 32) : order === 5 ? 0 : low ? 30 : 74;
    for (let i = 0; i < count * 14 && points.length < count; i++) {
      const a = noise(region.seed + i * 3) * Math.PI * 2,
        r = Math.sqrt(noise(region.seed + i * 3 + 1)) * region.radius * 0.89;
      const x = region.center[0] + Math.cos(a) * r,
        z = region.center[2] + Math.sin(a) * r;
      if (
        r > shorelineRadius(region, a) * 0.88 ||
        field.clearance(x, z) < 10.5 ||
        blocksSightline(region, x, z)
      )
        continue;
      points.push([x, surfaceHeight(geometry, region, x, z) - 0.12, z]);
    }
    return points;
  }, [region, field, low, order, geometry, campus]);
  const meadow = useMemo(
    () =>
      (order === 1 || order === 2 || (order === 4 && region.center[1]>310) ? [] : spots)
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
    [spots, field, low, geometry, region, order],
  );
  return (
    <group
      name={`terrain:${region.id}`}
      userData={{ lectureRegionId: region.id }}
    >
      <mesh geometry={geometry} receiveShadow castShadow>
        {order === 1 ? <SimulationSurface /> :
          order === 2 || order === 5 ? <DistrictSurface organic={order === 2} /> : order === 9
          ? <meshStandardMaterial vertexColors roughness={.95} side={2} />
          : <StoneMaterial vertexColors bumpScale={0.38} side={2} />}
      </mesh>
      {order === 1 && <CodeDistrict {...{region,spots,low,reduced}} />}
      {order === 3 && <Antiquities {...{region,spots,field,low}} />}
      {order === 4 && <AlpineRidge {...{region,spots,field,low}} />}
      {order === 5 && <DecisionGarden {...{region,field,geometry}} />}
      {(order > 5 || (order === 4 && region.center[1] < 355)) &&
        <Forest spots={spots} seed={region.seed} order={order} pine={order === 4} />}
      {!!meadow.length && <Meadow spots={meadow} />}
      {campus && spots.slice(0, low ? 3 : 7).map((position, index) => (
        <group key={index} position={position} rotation={[0, (index + region.seed) * .6, 0]}>
          <Block position={[0, .35, 0]} size={[4.2, .8, 1.65]} color={district.facade} />
          <mesh position={[0, .94, 0]} castShadow receiveShadow>
            <sphereGeometry args={[1.15, 10, 7]} />
            <meshStandardMaterial color={district.foliage} roughness={.95} />
          </mesh>
          <Block position={[0, .62, 1.12]} size={[3.8, .15, .55]} color="#ab8967" />
        </group>
      ))}
      {order === 9 && <LanguageScenery region={region} field={field} geometry={geometry} low={low} />}
      {(order === 3 || order > 5) && <ShoreFoam region={region} />}
    </group>
  );
}

export function pathGeometry(points: Point3[], width: number, inset = 0.42, slope?: RegionTerrain) {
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
      const x=v[0] + (dz / d) * width * sign, z=v[2] - (dx / d) * width * sign;
      // Bank the uphill edge at switchbacks so the hillside cannot poke
      // through the ribbon as it leaves a level entrance court.
      const shoulder=slope ? levelCourts(slope,x,z,terrainHeight(slope,x,z))+.3 : -Infinity;
      p.push(x,Math.max(v[1]-inset,shoulder),z);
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

// Keep the full deck and walkable line, but start the rails and suspension
// towers at the edge of the reading plaza, clear of the entrance.
function firstRailing(path: WorldPath) {
  if (!path.hubDeparture) return 0;
  const [x, , z] = path.points[0];
  const edge = path.points.findIndex(
    (p) => Math.hypot(p[0] - x, p[2] - z) >= 12,
  );
  return edge < 0 ? path.points.length : edge;
}

function trailMasonry(path: WorldPath, order: number) {
  const alpine = order === 4;
  const parts: BufferGeometry[] = [],
    bridge = path.kind === "bridge",
    width = bridge ? 4.4 : 2.25,
    startRails = firstRailing(path);
  let sincePost = 100,
    sincePier = 100;
  const addBox = (
    position: Point3,
    size: Point3,
    rotation: number,
    slope = 0,
  ) =>
    parts.push(
      new BoxGeometry(...size)
        .rotateX(slope)
        .rotateY(rotation)
        .translate(...position),
    );
  path.points.forEach((p, i) => {
    if (!i) return;
    const q = path.points[i - 1],
      dx = p[0] - q[0],
      dz = p[2] - q[2],
      len = Math.hypot(dx, dz),
      a = Math.atan2(dx, dz);
    const slope = order <= 5 ? -Math.atan2(p[1] - q[1], len) : 0;
    const segment = order <= 5 ? Math.hypot(len, p[1] - q[1]) : len;
    const x = (p[0] + q[0]) / 2,
      y = (p[1] + q[1]) / 2,
      z = (p[2] + q[2]) / 2;
    sincePost += len;
    sincePier += len;
    if (i > startRails)
      for (const side of [-1, 1]) {
        const xx = x + Math.cos(a) * width * side,
          zz = z - Math.sin(a) * width * side;
        addBox(
          [xx, y + (bridge ? 0.8 : -0.3), zz],
          [bridge ? 0.4 : 0.36, bridge ? 0.32 : 0.24, segment + 0.15],
          a,
          slope,
        );
        if (bridge && sincePost > 3.8) {
          addBox([xx, y + 0.15, zz], [0.42, 1.55, 0.42], a);
          addBox([xx, y + 1.02, zz], [0.64, 0.18, 0.64], a);
        }
      }
    if (path.hubApproach) {
      // Retaining stone under the rising road as it leaves the shoreline.
      addBox([x, y - 6.47, z], [4.42, 12, segment + 0.11], a);
    }
    if (bridge) {
      addBox(
        [x, y - (order <= 5 ? 0.84 : 0.8), z],
        [9, 0.8, segment + 0.12],
        a,
        slope,
      );
      if (sincePier > 15) {
        const height = Math.max(2, y + 3);
        if (!alpine)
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

function Suspension({ path }: { path: WorldPath }) {
  const geometry = useMemo(() => {
    const b = new Scenery();
    const points = path.points.slice(firstRailing(path));
    if (points.length < 2) return new BufferGeometry();
    const length = points.reduce(
      (d, p, i) =>
        i
          ? d + Math.hypot(p[0] - points[i - 1][0], p[2] - points[i - 1][2])
          : 0,
      0,
    );
    const spans = Math.max(1, Math.round(length / 97));
    for (const sign of [-1, 1]) {
      const cable: Point3[] = [];
      let nextHanger = 0;
      points.forEach(([x, y, z], i) => {
        const prev = points[Math.max(0, i - 1)],
          next = points[Math.min(i + 1, points.length - 1)];
        const a = Math.atan2(next[0] - prev[0], next[2] - prev[2]);
        const px = x + Math.cos(a) * sign * 4.44,
          pz = z - Math.sin(a) * sign * 4.44;
        const t = (i / (points.length - 1)) * spans;
        const h =
          1.6 + Math.min(10, length * 0.095) * Math.cos(t * Math.PI) ** 2;
        cable.push([px, y + h, pz]);
        const tower =
          Math.abs(t - Math.round(t)) <= (0.5 * spans) / (points.length - 1);
        if (i >= nextHanger || tower) {
          const w = tower ? 0.64 : 0.105;
          b.box(
            tower ? "#8b4123" : "#533524",
            [px, y + h / 2 - 0.2, pz],
            [w, h + 1.55, w],
            a,
          );
          if (tower)
            b.box("#ce995f", [px, y + h + 0.46, pz], [0.95, 0.36, 0.95], a);
          nextHanger = i + 4;
        }
      });
      b.strand(cable, 0.18, 0.18, "#563730");
    }
    return b.finish();
  }, [path]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} name="alpine:suspension" castShadow>
      <meshStandardMaterial vertexColors />
    </mesh>
  );
}

export const Trail = memo(function Trail({
  path,
  slope,
  order = 1,
  reduced = false,
}: {
  path: WorldPath;
  slope?: RegionTerrain;
  order?: number;
  reduced?: boolean;
  color?: string;
  complete?: boolean;
}) {
  const campus = order === campusArtOrder;
  const raisedTrail = (order <= 5 || order === 9 || campus) && path.kind !== "bridge";
  const surface = useMemo(
    () => pathGeometry(path.points, path.kind === "bridge" ? 4.4 : campus ? 2.55 : 2.25, raisedTrail ? 0.13 : 0.42, slope),
    [path, raisedTrail, campus, slope],
  );
  const masonry = useMemo(() => trailMasonry(path, order), [path,order]);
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
        {order === 1 ? <SimulationSurface trail /> :
          order === 2 ? <meshStandardMaterial color="#ffc6ae" emissive="#a73b37" emissiveIntensity={.42} side={2} /> :
          order === 7 ? <meshStandardMaterial color="#516884" metalness={.53} roughness={.45} side={2} /> : <StoneMaterial
          color={campus ? (path.kind === "bridge" ? "#a5bbb8" : "#e6dac7") : order === 9 ? (path.kind === "bridge" ? "#b89065" : "#eccb99") : order === 6 ? (path.kind === "bridge" ? "#b49360" : "#c9ab7a") : order === 5 ? "#efb552" : order === 4 ? "#bd8059" : "#e4c28e"}
          bumpScale={0.32}
          side={2}
        />}
      </mesh>
      {masonry && (
        <mesh geometry={masonry} position-y={raisedTrail ? .29 : 0} castShadow receiveShadow>
          {order === 1 ? <meshStandardMaterial color="#0a462d" emissive="#039c54" emissiveIntensity={.33} /> :
            order === 2 ? <meshStandardMaterial color="#b9405c" /> :
            order === 4 ? <StoneMaterial color="#784c38" /> : order === 7
            ? <meshStandardMaterial color="#8597a8" metalness={.57} roughness={.47} />
            : <StoneMaterial color={campus ? "#7e9e9d" : order === 6 && path.kind === "bridge" ? "#8f7353" : artFor(order).stone} />}
        </mesh>
      )}
      {order === 4 && path.kind === "bridge" && <Suspension path={path}/>}
      {order === 7 && <DataPath surface={surface} path={path} reduced={reduced} />}
      {order === 9 && <InscribedTrail path={path} />}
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
  order = 1,
  topicId,
}: {
  position: Point3;
  accent: string;
  order?: number;
  topicId?: string;
}) {
  const geometry = useMemo(gateGeometry, []),
    art = artFor(order);
  useEffect(() => () => geometry.dispose(), [geometry]);
  if (order === campusArtOrder) {
    return (
      <group position={position} name="final-exam-monument">
        <RockFoundation height={position[1]} radius={24} order={order} />
        <MedicalCampusBuilding program="exam" district={2} position={[0, 0, -6.5]} scale={3.55} />
      </group>
    );
  }
  if (order === 9) {
    return (
      <group position={position} name="final-exam-monument">
        <RockFoundation height={position[1]} radius={24} order={order} />
        <LanguageMonument accent={accent} />
      </group>
    );
  }
  if (order === 7) {
    return (
      <group position={position} name="final-exam-monument">
        <mesh position={[0,-2.05,0]} receiveShadow>
          <cylinderGeometry args={[23,19,4,20]} />
          <meshStandardMaterial color="#3e546c" metalness={.5} roughness={.43} />
        </mesh>
        <TechnologyFacility kind="exam" position={[0,0,-9]} scale={3.5} cool />
        <TechnologyFacility kind="relay" position={[-14,0,-3]} scale={1.6} />
        <TechnologyFacility kind="scope" position={[14,0,-3]} scale={1.6} cool />
      </group>
    );
  }
  return (
    <group
      position={position}
      name="final-exam-monument"
      userData={topicId ? { checkpointId: topicId } : undefined}
    >
      <RockFoundation height={position[1]} radius={21} order={order} />
      {order===4 && <>
        <mesh position={[0,15.88,-2]} castShadow>
          <boxGeometry args={[19,.8,5.6]} />
          <meshStandardMaterial color="#f0f8ff" />
        </mesh>
        <mesh position={[0,22,-2]} castShadow>
          <cylinderGeometry args={[.15,.22,13,10]} />
          <meshStandardMaterial color="#a87634" />
        </mesh>
        <mesh position={[3.15,26.8,-2]} castShadow>
          <boxGeometry args={[6.3,3.35,.15]} />
          <meshStandardMaterial color="#c33216" />
        </mesh>
        <mesh position={[0,28.65,-2]}>
          <sphereGeometry args={[.5,12,8]} />
          <meshStandardMaterial color="#ffd780" emissive="#ffc256" emissiveIntensity={2} />
        </mesh>
      </>}
      {order === 1 && <mesh position={[0,8.5,1.2]}>
        <torusGeometry args={[5.16,.22,10,64]} />
        <meshStandardMaterial color="#5affad" emissive="#10f083" emissiveIntensity={1.4}/>
      </mesh>}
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
