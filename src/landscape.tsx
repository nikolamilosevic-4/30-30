import { memo, useEffect, useMemo, useRef } from "react";
import { assetUrl } from "./asset-url";
import { campusArtOrder, campusWorldId } from "./campus-design";
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import {
  BufferGeometry,
  Group,
  Mesh,
  Color,
  CylinderGeometry,
  PlaneGeometry,
  SRGBColorSpace,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedMesh,
  Object3D,
  ShaderMaterial,
} from "three";
import {
  mergeGeometries,
  mergeVertices,
} from "three/addons/utils/BufferGeometryUtils.js";
import { artFor, StoneMaterial, useMaterialCleanup } from "./art-direction";
import { chooseWatercourse, habitatFor, habitatNoise, waterBed, type Watercourse } from "./kingdom-habitats";
import {
  noise,
  shorelineRadius,
  surfaceRadius,
  terrainHeight,
  levelCourts,
  type Point3,
  type RegionTerrain,
  type WorldPath,
} from "./world-layout";

export type LandscapeField = {
  height: (x: number, z: number) => number;
  clearance: (x: number, z: number) => number;
  water?: Watercourse;
};

export function landscapeField(region: RegionTerrain, paths: WorldPath[]): LandscapeField {
  const cells = new Map<string, Point3[]>(),
    cell = 18;
  for (const p of [
    ...paths.flatMap((path) => region.biome.form ? path.points : path.points.filter((_, i) => i % 2 === 0)),
    ...region.checkpoints.map((c) => c.position),
  ]) {
    const key = `${Math.floor(p[0] / cell)},${Math.floor(p[2] / cell)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(p);
  }
  const clearance = (x: number, z: number) => {
    let d = 30;
    const cx = Math.floor(x / cell),
      cz = Math.floor(z / cell);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const p of cells.get(`${cx + a},${cz + b}`) ?? [])
          d = Math.min(d, Math.hypot(x - p[0], z - p[2]));
    return d;
  };
  const habitat = habitatFor(region);
  const technology = region.id.startsWith("brain-stimulation-multimodal-");
  const language = region.id.startsWith("human-language-");
  const campus = region.id.startsWith(campusWorldId);
  const rawHeight = (x: number, z: number) => {
    if (region.biome.form === "maze") return terrainHeight(region, x, z);
    const u = (x - region.center[0]) / region.radius,
      v = (z - region.center[2]) / region.radius;
    const d = clearance(x, z),
      t = Math.max(0, Math.min(1, (d - 5) / 10));
    const shelter = t * t * (3 - 2 * t);
    const ridge =
      Math.exp(-((u + 0.3) ** 2 / 0.16 + (v + 0.55) ** 2 / 0.08)) * 30 +
      Math.exp(-((u - 0.5) ** 2 / 0.08 + (v + 0.4) ** 2 / 0.18)) * 18;
    const erosion =
      Math.sin(x * 0.18) * Math.cos(z * 0.13) * 1.4 +
      Math.sin(x * 0.071 + z * 0.1) * 2.2;
    return terrainHeight(region, x, z) + shelter *
      (region.biome.form === "cortex" ? ridge * .25 + 2.1 * Math.sin(x*.29 + 2*Math.sin(z*.145)) + erosion * .42 :
        technology ? ridge * .11 + erosion * .15 : habitat ? ridge * habitat.relief + habitatNoise(x, z) * 1.8 : language ? ridge * .62 + erosion * .38 : campus ? ridge * .27 + erosion * .2 : ridge + erosion);
  };
  const water = chooseWatercourse(region, clearance, rawHeight);
  const height = (x: number, z: number) => {
    let y = rawHeight(x, z);
    if (water) {
      const t = Math.max(0, Math.min(1, (clearance(x, z) - 5) / 4));
      y += (waterBed(water, x, z, y) - y) * t;
    }
    return levelCourts(
      region,
      x,
      z,
      y,
    );
  };
  return { height, clearance, water };
}

export function sculptTerrain(
  region: RegionTerrain,
  field: LandscapeField,
  order: number,
  low = false,
) {
  const g = new BufferGeometry(),
    positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const rings = low ? 32 : 60,
    segments = low ? 80 : 128,
    art = artFor(order);
  const habitat = habitatFor(region);
  const customPalette = order === 7 || order === 9 || order === campusArtOrder;
  const grass = new Color(customPalette ? region.biome.land : habitat?.turf ?? art.ground),
    meadow = new Color(customPalette ? region.biome.high : habitat?.sunlit ?? art.meadow),
    rock = new Color(customPalette ? region.biome.rock : habitat?.stone ?? art.rock),
    sand = new Color("#beaa77"),
    moss = new Color("#5d793c"),
    talus = new Color(),
    snow = new Color("#e5e9df");
  for (let r = 0; r <= rings + 12; r++)
    for (let a = 0; a <= segments; a++) {
      const angle = (a / segments) * Math.PI * 2,
        cliff = Math.max(0, r - rings) / 12;
      const edge = surfaceRadius(region, angle);
      const radius =
        edge *
        (r <= rings
          ? r / rings
          : region.biome.form === "maze" ? 1 - cliff * .025
          : region.biome.form === "ascent" ? 1 + cliff * (.37 + Math.sin(angle * 9) * .06)
          : habitat
            ? 1 + cliff * (0.25 + 0.11 * Math.sin(angle * 2 + region.seed))
            : 1 + Math.sin(cliff * Math.PI) * 0.045 - cliff * 0.03);
      const x = region.center[0] + Math.cos(angle) * radius,
        z = region.center[2] + Math.sin(angle) * radius;
      let y = field.height(x, z);
      if (cliff > 0)
        y =
          y * (1 - cliff) -
          5 * cliff +
          Math.sin(cliff * 28 + angle * 9) * Math.sin(cliff * Math.PI) * 1.1;
      if (order === 7 && cliff > 0)
        y = field.height(x, z) - cliff * (17 + 2 * Math.cos(angle * 10));
      if (region.biome.form === "ascent" && cliff > 0)
        y = field.height(x, z) - cliff * (88 + 6 * Math.cos(angle * 9));
      if (habitat && cliff > 0) {
        const ledge = Math.sin(cliff * Math.PI) * (0.65 + 0.35 * Math.sin(angle * 9));
        y += ledge * 2.4 + Math.sin(cliff * 28 + angle * 16) * ledge * 1.55;
      }
      const grade = Math.max(
        0,
        (y - region.center[1] - region.biome.relief * 0.6) / 18,
      );
      const variation =
        0.86 +
        Math.sin(x * 0.082) * Math.cos(z * 0.092) * 0.12 +
        noise(a + r * 9 + region.seed) * 0.1;
      let c = grass
        .clone()
        .lerp(meadow, Math.max(0, Math.sin(x * 0.026 + z * 0.02)) * 0.55)
        .lerp(rock, Math.min(0.9, grade * 0.3));
      if (cliff > 0)
        c = rock.clone().multiplyScalar(0.8 + Math.sin(cliff * 45) * 0.08);
      if (order === 7) {
        const seam = Math.min(Math.abs(Math.sin(x * .33)), Math.abs(Math.sin(z * .33)));
        const panel = Math.cos(Math.floor(x / 9.5) * 2.1 + Math.floor(z / 9.5));
        if (cliff === 0) c.lerp(rock, seam < .09 ? .27 : 0).multiplyScalar(.96 + panel * .075);
        else c.multiplyScalar(.94 + Math.sin(cliff * 36) * .17);
      }
      if (order === 9 && cliff > 0) {
        const seam = Math.pow(.5 + .5 * Math.cos(y * 1.25 + .32 * Math.sin(angle * 9)), 6);
        c.lerp(meadow, .13 + seam * .16);
      }
      if (habitat) {
        const patch = habitatNoise(x, z) * 0.5 + 0.5;
        if (cliff > 0) {
          talus.copy(moss).lerp(sand, Math.max(0, (cliff - 0.6) * 2));
          c.copy(rock).lerp(talus, 0.24 + patch * 0.42)
            .multiplyScalar(0.89 + Math.sin(y * 1.7 + patch * 6) * 0.09);
        } else {
          c.copy(grass).lerp(meadow, patch * 0.55 + grade * -0.035)
            .lerp(rock, Math.min(0.66, grade * 0.33));
          if (region.index === 6)
            c.lerp(snow, Math.max(0, Math.min(.83, (y - region.center[1] - 15) * .074 * (0.65 + patch * .61))));
          if (field.water && y < field.water.center[1] + 1.5)
            c.lerp(sand, Math.max(0, 1 - Math.abs(y - field.water.center[1] + 0.4) * 0.5) * 0.76);
        }
      }
      if (order === 4 && cliff > 0) {
        c.lerp(snow, Math.min(.95,Math.max(0,(y-245)/200+.15*Math.sin(angle*15))));
      } else if (order === 4) {
        const frost = (y - 200) / 270 + grade * .6 + .14 * Math.sin(x * .23 + z * .07);
        c.lerp(rock, Math.min(1, Math.max(0, (y-100)/230)))
          .lerp(snow, Math.min(.98, Math.max(0, frost)));
      }
      if (order === 2) {
        const groove = .5 + .5 * Math.sin(.42 * x + 1.6 * Math.cos(z*.27) + .75 * Math.cos(x*.17+z*.31));
        c.lerp(rock, .38 * groove ** 4);
      }
      if (order >= 2 && order <= 5 && !cliff) {
        // Bake grounding and the lee-side shade into the vertex colours.
        // This is also visible at low quality, with dynamic shadows disabled.
        for(const cp of region.checkpoints) {
          const dx=x-cp.position[0],dz=z-cp.position[2];
          if(Math.abs(dx)>10 || Math.abs(dz)>13) continue;
          const shade=(dx-1.6)**2*.038+(dz+3)**2*.028;
          c.multiplyScalar(1-.51*Math.max(0,1-shade*.43)**2);
        }
      }
      c.multiplyScalar(variation);
      positions.push(x, y, z);
      colors.push(c.r, c.g, c.b);
      uv.push(x / 15, z / 15 + y / 30);
      if (r && a) {
        const i = r * (segments + 1) + a;
        indices.push(
          i,
          i - 1,
          i - segments - 2,
          i,
          i - segments - 2,
          i - segments - 1,
        );
      }
    }
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.userData.surfaceGrid = { rings, segments };
  return g;
}

// Match the rendered triangles, rather than the ideal height field, when placing
// scenery. This prevents grass, roots and rocks floating above steep slopes.
export function surfaceHeight(
  g: BufferGeometry,
  region: RegionTerrain,
  x: number,
  z: number,
) {
  const { rings, segments } = g.userData.surfaceGrid as {
      rings: number;
      segments: number;
    },
    p = g.getAttribute("position");
  const dx = x - region.center[0],
    dz = z - region.center[2],
    angle = (Math.atan2(dz, dx) + Math.PI * 2) % (Math.PI * 2),
    a = Math.min(segments - 1, Math.floor((angle / (Math.PI * 2)) * segments));
  const edge0 = rings * (segments + 1) + a,
    edge1 = edge0 + 1;
  const x0 = p.getX(edge0) - region.center[0],
    z0 = p.getZ(edge0) - region.center[2],
    ex = p.getX(edge1) - p.getX(edge0),
    ez = p.getZ(edge1) - p.getZ(edge0);
  const radius =
    (x0 * ez - z0 * ex) / (Math.cos(angle) * ez - Math.sin(angle) * ex);
  const r = Math.max(
      1,
      Math.min(rings, Math.ceil((Math.hypot(dx, dz) / radius) * rings)),
    ),
    c = r * (segments + 1) + a + 1;
  for (const [ia, ib, ic] of [
    [c, c - 1, c - segments - 2],
    [c, c - segments - 2, c - segments - 1],
  ]) {
    const ax = p.getX(ia),
      az = p.getZ(ia),
      bx = p.getX(ib),
      bz = p.getZ(ib),
      cx = p.getX(ic),
      cz = p.getZ(ic);
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(d) < 1e-8) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d,
      v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d,
      w = 1 - u - v;
    if (u >= -0.0001 && v >= -0.0001 && w >= -0.0001)
      return u * p.getY(ia) + v * p.getY(ib) + w * p.getY(ic);
  }
  return terrainHeight(region, x, z);
}

const treeCache = new Map<string, BufferGeometry>();
function treeGeometry(pine: boolean, trunk: boolean) {
  const key = `${pine}:${trunk}`;
  if (treeCache.has(key)) return treeCache.get(key)!;
  const parts: BufferGeometry[] = [];
  if (trunk) {
    parts.push(
      new CylinderGeometry(0.13, 0.36, pine ? 8 : 5, 9).translate(
        0,
        pine ? 4 : 2.5,
        0,
      ),
    );
    for (let i = 0; i < 6; i++)
      parts.push(
        new CylinderGeometry(0.05, 0.14, 2.8, 6)
          .rotateZ(0.9)
          .rotateY(i * 2.4)
          .translate(
            Math.cos(i * 2.4) * 0.8,
            3 + i * 0.3,
            Math.sin(i * 2.4) * 0.8,
          ),
      );
  } else {
    const card = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      ry: number,
      rx: number,
    ) => {
      const g = new PlaneGeometry(w, h),
        uv = g.getAttribute("uv");
      for (let j = 0; j < uv.count; j++)
        uv.setXY(
          j,
          (pine ? 0.505 : 0.005) + uv.getX(j) * 0.49,
          0.505 + uv.getY(j) * 0.49,
        );
      parts.push(g.rotateX(rx).rotateY(ry).translate(x, y, z));
    };
    if (pine) {
      for (let tier = 0; tier < 7; tier++)
        for (let b = 0; b < 6; b++) {
          const a = (b * Math.PI) / 3 + tier * 0.8,
            radius = 2.3 * (1 - tier / 9),
            y = 1.8 + tier * 0.85;
          card(
            Math.cos(a) * radius * 0.5,
            y,
            Math.sin(a) * radius * 0.5,
            radius * 1.65,
            2.1,
            a,
            -0.5,
          );
        }
      card(0, 7.6, 0, 1.3, 2.2, 0, 0);
      card(0, 7.6, 0, 1.3, 2.2, Math.PI / 2, 0);
    } else {
      for (let b = 0; b < 28; b++) {
        const a = b * 2.399,
          r = Math.sqrt(noise(b + 14)) * 2.35,
          y = 4.5 + noise(b + 77) * 2.8;
        card(
          Math.cos(a) * r,
          y,
          Math.sin(a) * r,
          3.8,
          3.1,
          a,
          (noise(b + 3) - 0.5) * 1.8,
        );
      }
      for (let b = 0; b < 5; b++)
        card(
          Math.cos(b * 2.4) * 1.5,
          6.6,
          Math.sin(b * 2.4) * 1.5,
          3.6,
          3.6,
          b * 2.4,
          -Math.PI / 2 + 0.12,
        );
    }
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  treeCache.set(key, g);
  return g;
}
const boulder = mergeVertices(new IcosahedronGeometry(1, 2));
{
  const p = boulder.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      s = 1 + Math.sin(x * 6 + y * 4) * 0.16 + Math.sin(z * 8) * 0.12;
    p.setXYZ(i, x * s, y * s * 0.8, z * s);
  }
  boulder.computeVertexNormals();
}

export const Forest = memo(function Forest({
  spots,
  order,
  seed = 0,
  pine = false,
}: {
  spots: Point3[];
  order: number;
  seed?: number;
  pine?: boolean;
}) {
  const root = useRef<Group>(null);
  useMaterialCleanup(root);
  const atlas = useTexture(assetUrl("materials/foliage-atlas.png"));
  useMemo(() => {
    if (atlas.colorSpace !== SRGBColorSpace) {
      atlas.colorSpace = SRGBColorSpace;
      atlas.anisotropy = 4;
      atlas.needsUpdate = true;
    }
    return atlas;
  }, [atlas]);
  const trunk = useRef<InstancedMesh>(null),
    leaves = useRef<InstancedMesh>(null),
    stones = useRef<InstancedMesh>(null),
    art = artFor(order);
  useEffect(() => {
    const o = new Object3D(),
      color = new Color();
    spots.forEach((p, i) => {
      const s = 0.65 + noise(seed + i * 7) * 0.9;
      o.position.set(...p);
      o.rotation.set(0, i * 2.4, (noise(i) - 0.5) * 0.07);
      o.scale.set(s, s * (0.9 + noise(i + 3) * 0.25), s);
      o.updateMatrix();
      trunk.current!.setMatrixAt(i, o.matrix);
      leaves.current!.setMatrixAt(i, o.matrix);
      color
        .set(
          order === 2
            ? "#adbdc3"
            : order === 4
              ? "#becbcb"
              : order === 5
                ? "#e4d7b0"
                : "#d8e0bb",
        )
        .multiplyScalar(0.82 + noise(i + seed) * 0.22);
      leaves.current!.setColorAt(i, color);
      o.position.set(p[0] + 0.6, p[1] - 0.45, p[2] - 0.2);
      o.scale.set(s * 1.4, s * 0.7, s);
      o.updateMatrix();
      stones.current!.setMatrixAt(i, o.matrix);
    });
    for (const m of [trunk.current!, leaves.current!, stones.current!]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [spots, art, seed]);
  return (
    <group name="layered-woodland" dispose={null} ref={root}>
      <instancedMesh
        ref={trunk}
        args={[treeGeometry(pine, true), undefined, spots.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#665541" roughness={1} />
      </instancedMesh>
      <instancedMesh
        ref={leaves}
        args={[treeGeometry(pine, false), undefined, spots.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          map={atlas}
          alphaTest={0.5}
          alphaToCoverage
          side={2}
          roughness={0.93}
          emissive="#36442a"
          emissiveIntensity={0.14}
        />
      </instancedMesh>
      <instancedMesh
        ref={stones}
        args={[boulder, undefined, spots.length]}
        castShadow
        receiveShadow
      >
        <StoneMaterial color={art.rock} />
      </instancedMesh>
    </group>
  );
});

const meadowGeometry = (() => {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new PlaneGeometry(1.7, 1.3),
      uv = g.getAttribute("uv");
    for (let j = 0; j < uv.count; j++)
      uv.setXY(j, 0.005 + uv.getX(j) * 0.49, 0.005 + uv.getY(j) * 0.49);
    parts.push(g.rotateY((i * Math.PI) / 3).translate(0, 0.55, 0));
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
})();
export const Meadow = memo(function Meadow({ spots }: { spots: Point3[] }) {
  const atlas = useTexture(assetUrl("materials/foliage-atlas.png")),
    mesh = useRef<InstancedMesh>(null);
  useMaterialCleanup(mesh);
  useEffect(() => {
    const o = new Object3D();
    spots.forEach((p, i) => {
      o.position.set(...p);
      o.rotation.y = i * 2.4;
      o.scale.setScalar(0.7 + noise(i) * 0.9);
      o.updateMatrix();
      mesh.current!.setMatrixAt(i, o.matrix);
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
    mesh.current!.computeBoundingSphere();
  }, [spots]);
  return (
    <instancedMesh
      ref={mesh}
      args={[meadowGeometry, undefined, spots.length]}
      receiveShadow
      dispose={null}
    >
      <meshStandardMaterial
        map={atlas}
        color="#e4ddb1"
        alphaTest={0.5}
        alphaToCoverage
        side={2}
        roughness={1}
      />
    </instancedMesh>
  );
});

export function Sea({ order, reduced }: { order: number; reduced: boolean }) {
  const material = useRef<ShaderMaterial>(null),
    art = artFor(order);
  const uniforms = useMemo(
    () => ({
      time: { value: 0 },
      seaColor: { value: new Color(art.sea) },
      skyColor: { value: new Color(art.sky) },
      sunColor: { value: new Color(art.sun) },
    }),
    [art],
  );
  useFrame((_, dt) => {
    if (!reduced && material.current)
      material.current.uniforms.time.value += Math.min(dt, 0.05);
  });
  return (
    <mesh
      position={[0, -3.2, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      name="atmospheric-sea"
    >
      <planeGeometry args={[24000, 24000]} />
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={`varying vec3 worldPoint; void main(){ vec4 p=modelMatrix*vec4(position,1.);worldPoint=p.xyz;gl_Position=projectionMatrix*viewMatrix*p; }`}
        fragmentShader={`
      uniform float time; uniform vec3 seaColor; uniform vec3 skyColor; uniform vec3 sunColor; varying vec3 worldPoint;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise2(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);}
      void main(){ vec2 p=worldPoint.xz; float distanceToEye=distance(cameraPosition,worldPoint); float detail=1./(1.+distanceToEye*.018);
        float a=noise2(p*.35+vec2(time*.03,0.))-.5; float b=noise2(p*.43+vec2(43.,time*.025))-.5;
        vec3 n=normalize(vec3(a*.12*detail,1.,b*.12*detail)); vec3 v=normalize(cameraPosition-worldPoint); float fresnel=pow(1.-max(0.,dot(v,n)),3.);
        vec3 col=mix(seaColor*.78,skyColor*.82,fresnel*.65); vec3 h=normalize(v+normalize(vec3(-.5,1.,.4))); float shine=pow(max(0.,dot(n,h)),60.); col+=sunColor*shine*.08;
        col+=vec3(.025,.035,.03)*(noise2(p*.018)-.5); col+=vec3(.02)*a*detail;
        float haze=1.-exp(-distanceToEye*.00028); col=mix(col,skyColor,haze*.8); gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}
      />
    </mesh>
  );
}

export function ShoreFoam({ region }: { region: RegionTerrain }) {
  const geometry = useMemo(() => {
    const p: number[] = [],
      uv: number[] = [],
      idx: number[] = [],
      n = 128;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2,
        r = shorelineRadius(region, a);
      for (const d of [-0.5, 0.7]) {
        p.push(
          region.center[0] + Math.cos(a) * (r + d),
          -3.08,
          region.center[2] + Math.sin(a) * (r + d),
        );
        uv.push((i / n) * 24, d < 0 ? 0 : 1);
      }
      if (i) {
        const j = i * 2;
        idx.push(j - 2, j - 1, j, j - 1, j + 1, j);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(p, 3));
    g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [region]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial
        color="#d2dfd2"
        transparent
        opacity={0.08}
        depthWrite={false}
        side={2}
      />
    </mesh>
  );
}

// The courtyard surface is guaranteed to remain above this flat-topped cliff.
export function foundationGeometry() {
  const g = new CylinderGeometry(1, 1.15, 1, 48, 9),
    p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i) - 0.5,
      a = Math.atan2(z, x);
    const k = 1 + Math.sin(a * 7) * 0.045 + Math.sin(a * 13 + y * 20) * 0.02;
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
}
const foundation = foundationGeometry();
export function RockFoundation({
  height,
  radius,
  order,
}: {
  height: number;
  radius: number;
  order: number;
}) {
  const root = useRef<Mesh>(null);
  useMaterialCleanup(root);
  return (
    <mesh
      ref={root}
      position={[0, -1.7, 0]}
      scale={[radius, height + 5, radius]}
      geometry={foundation}
      castShadow
      receiveShadow
      dispose={null}
    >
      <StoneMaterial color={artFor(order).rock} />
    </mesh>
  );
}
