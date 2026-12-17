import { memo, useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  CatmullRomCurve3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { noPick } from "./interaction";
import type { LandscapeField } from "./landscape";
import {
  noise,
  shorelineRadius,
  type Point3,
  type RegionTerrain,
  type WorldPath,
} from "./world-layout";

export type Facility =
  | "coil"
  | "relay"
  | "sensor"
  | "scope"
  | "library"
  | "archive"
  | "theatre"
  | "compute"
  | "exam";
const cache = new Map<Facility, (BufferGeometry | null)[]>();
const cladding = new MeshStandardMaterial({
  color: "#b1bfcb",
  metalness: 0.48,
  roughness: 0.32,
});
const chassis = new MeshStandardMaterial({
  color: "#324258",
  metalness: 0.62,
  roughness: 0.44,
});
const glazing = new MeshStandardMaterial({
  color: "#15425a",
  metalness: 0.53,
  roughness: 0.24,
  emissive: "#145269",
  emissiveIntensity: 0.28,
});
const stimulation = new MeshStandardMaterial({
  color: "#f5a380",
  emissive: "#d4704d",
  emissiveIntensity: 0.82,
  metalness: 0.28,
  roughness: 0.32,
});
const recording = new MeshStandardMaterial({
  color: "#95e6df",
  emissive: "#42babd",
  emissiveIntensity: 0.86,
  metalness: 0.28,
  roughness: 0.32,
});
const deckMaterial = new MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.41,
  roughness: 0.63,
  side: 2,
});
deckMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader =
    "varying vec3 vDeck;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvDeck = (modelMatrix * vec4(position, 1.)).xyz;",
    );
  shader.fragmentShader =
    "varying vec3 vDeck;\n" +
    shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
     vec2 grid = vDeck.xz / vec2(7.6, 6.4);
     grid.x += mod(floor(grid.y), 2.) * .5;
     vec2 inlay = abs(fract(grid) - .5);
     vec2 pixel = max(fwidth(grid), vec2(.0002));
     vec2 joints = smoothstep(vec2(.478) - pixel, vec2(.478) + pixel, inlay);
     float grain = sin(vDeck.x*18.)*sin(vDeck.z*18.);
     float panel = sin(dot(floor(grid),vec2(2.17,3.54)))*.07;
     float far = 1.-smoothstep(.05,.25,max(pixel.x,pixel.y));
     diffuseColor.rgb *= 1. + far*(panel + grain*.034 - max(joints.x,joints.y)*.32);
    `,
    );
};

function seal(parts: BufferGeometry[]) {
  if (!parts.length) return null;
  const mesh = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return mesh;
}

function facilityMesh(kind: Facility) {
  const cached = cache.get(kind);
  if (cached) return cached;
  const parts: BufferGeometry[][] = [[], [], [], []];
  const [shell, frame, glass, light] = parts;
  const box = (
    bucket: BufferGeometry[],
    position: Point3,
    size: Point3,
    rotation: Point3 = [0, 0, 0],
  ) => {
    // Apply the authored angles before translating to the station frame.
    bucket.push(
      new BoxGeometry(...size)
        .rotateX(rotation[0])
        .rotateY(rotation[1])
        .rotateZ(rotation[2])
        .translate(...position),
    );
  };
  const column = (
    bucket: BufferGeometry[],
    top: number,
    base: number,
    h: number,
    at: Point3,
    n = 12,
  ) =>
    bucket.push(
      new CylinderGeometry(top, base, h, n)
        .rotateY(Math.PI / n)
        .translate(...at),
    );
  const hoop = (
    bucket: BufferGeometry[],
    radius: number,
    thickness: number,
    at: Point3,
    tilt: Point3 = [0, 0, 0],
    length = Math.PI * 2,
  ) =>
    bucket.push(
      new TorusGeometry(radius, thickness, 9, 42, length)
        .rotateX(tilt[0])
        .rotateY(tilt[1])
        .rotateZ(tilt[2])
        .translate(...at),
    );
  const cameraDish = (
    x: number,
    y: number,
    z: number,
    size: number,
    turn: number,
  ) => {
    const g = new SphereGeometry(
      size,
      24,
      9,
      0,
      Math.PI * 2,
      Math.PI * 0.61,
      Math.PI * 0.39,
    )
      .scale(1, 0.49, 1)
      .rotateX(-0.32)
      .rotateZ(turn)
      .translate(x, y, z);
    glass.push(g);
    hoop(
      shell,
      size * 0.935,
      0.11,
      [x, y - size * 0.16, z],
      [Math.PI / 2 - 0.32, 0, turn],
    );
    column(frame, 0.12, 0.18, size, [x, y + size * 0.33, z], 8);
    light.push(
      new SphereGeometry(0.18 * size, 10, 7).translate(x, y + size * 0.8, z),
    );
  };
  // Octagonal landing enclosure and independent approach clear of the building.
  column(frame, 3.92, 3.73, 0.4, [0, -0.51, 0], 10);
  column(shell, 3.82, 3.93, 0.17, [0, -0.23, 0], 10);
  for (const x of [-2.65, 2.65]) {
    box(frame, [x, 0.36, 1.73], [0.48, 0.75, 0.56]);
    box(light, [x, 0.45, 2.02], [0.22, 0.39, 0.04]);
  }
  const gallery = (
    width: number,
    height: number,
    depth: number,
    rear: number,
  ) => {
    const front = rear + depth / 2;
    box(shell, [0, height / 2, rear], [width, height, depth]);
    box(frame, [0, height + 0.18, rear], [width + 0.24, 0.35, depth + 0.34]);
    box(
      glass,
      [0, height * 0.68, front + 0.04],
      [width * 0.82, height * 0.27, 0.08],
    );
    box(light, [0, height + 0.15, front + 0.19], [width * 0.87, 0.07, 0.07]);
    box(frame, [0, 0.83, front + 0.13], [1.32, 1.66, 0.25]);
    for (const x of [-1, 1]) {
      box(shell, [x * 0.79, 0.94, front + 0.17], [0.15, 1.75, 0.3]);
      box(light, [x * 0.58, 0.76, front + 0.28], [0.05, 1.15, 0.06]);
    }
  };
  if (kind === "coil" || kind === "relay") {
    gallery(5.5, 2.7, 3.58, -2.54);
    if (kind === "coil") {
      for (const sign of [-1, 1]) {
        const x = sign * 1.52;
        const at: Point3 = [x, 5.17, -2.62];
        const tilt: Point3 = [0.23, sign * 0.15, 0];
        hoop(frame, 1.62, 0.39, at, tilt);
        hoop(shell, 1.68, 0.125, [x, 5.17, -2.29], tilt);
        hoop(light, 1.56, 0.075, [x, 5.17, -2.13], tilt);
        box(frame, [x, 3.8, -2.55], [0.55, 2.1, 1.02]);
        for (let i = 0; i < 5; i++) {
          const a = i * Math.PI * 0.45;
          box(
            shell,
            [x + Math.cos(a) * 1.62, 5.17 + Math.sin(a) * 1.62, -2.35],
            [0.37, 0.23, 0.49],
            [0.14, 0, a],
          );
        }
      }
    } else {
      column(shell, 0.57, 1.02, 3.7, [0, 4.29, -2.55], 8);
      for (let i = 0; i < 3; i++) {
        column(
          frame,
          1.6 - i * 0.2,
          1.63 - i * 0.2,
          0.36,
          [0, 4.08 + i * 0.89, -2.55],
          12,
        );
        hoop(
          light,
          1.63 - i * 0.2,
          0.063,
          [0, 4.15 + i * 0.89, -2.55],
          [Math.PI / 2, 0, 0],
        );
      }
      column(light, 0.08, 0.19, 1.04, [0, 6.65, -2.55], 8);
    }
  } else if (kind === "sensor" || kind === "scope") {
    gallery(5.68, 3.1, 3.8, -2.51);
    if (kind === "sensor") {
      for (const x of [-1.52, 1.52]) {
        column(frame, 0.34, 0.64, 1.48, [x, 3.84, -2.54], 12);
        cameraDish(x, 4.77, -2.54, 1.33, x * 0.19);
      }
    } else {
      box(frame, [0, 4.15, -2.3], [4.32, 2.04, 1.46], [0.18, 0, 0]);
      box(glass, [0, 4.18, -1.55], [3.82, 1.65, 0.095], [0.18, 0, 0]);
      const points = Array.from(
        { length: 26 },
        (_, i) =>
          new Vector3(
            -1.72 + i * 0.137,
            4.08 +
              Math.sin(i * 0.65) * 0.35 * Math.sin(i * 0.12) +
              Math.sin(i * 1.9) * 0.082,
            -1.45,
          ),
      );
      light.push(
        new TubeGeometry(new CatmullRomCurve3(points), 34, 0.043, 5, false),
      );
    }
  } else if (kind === "theatre") {
    column(frame, 2.9, 3.24, 2.83, [0, 1.42, -2.9], 14);
    column(glass, 3.13, 3.15, 1.19, [0, 2.25, -2.9], 14);
    column(shell, 1.72, 3.28, 1.36, [0, 3.82, -2.9], 14);
    hoop(light, 3.17, 0.085, [0, 3.09, -2.9], [Math.PI / 2, 0, 0]);
    box(glass, [0, 1.3, 0.09], [2.5, 1.48, 0.23]);
    box(shell, [0, 2.28, 0.24], [3.17, 0.28, 1.13]);
  } else if (kind === "compute") {
    gallery(5.6, 2.9, 3.4, -2.33);
    for (const x of [-1.65, 0, 1.65]) {
      box(frame, [x, 4.48, -2.73], [1.35, 3.13, 2.24]);
      box(shell, [x, 6.1, -2.73], [1.51, 0.22, 2.39]);
      for (let i = 0; i < 6; i++)
        box(light, [x, 3.31 + i * 0.39, -1.59], [0.8, 0.063, 0.039]);
    }
  } else if (kind === "exam") {
    gallery(6.6, 3.35, 3.18, -2.92);
    for (const x of [-2.4, 2.4]) {
      box(shell, [x, 3.2, -2.32], [0.98, 5.98, 1.65], [0, 0, x * 0.12]);
      box(light, [x * 0.88, 4.15, -1.51], [0.13, 3.1, 0.14], [0, 0, x * 0.12]);
    }
    hoop(frame, 2.32, 0.42, [0, 4.07, -2.17], [0.12, 0, 0]);
    hoop(light, 2.26, 0.11, [0, 4.07, -1.83], [0.12, 0, 0]);
  } else {
    gallery(5.82, 3.32, 3.64, -2.75);
    const wide = kind === "archive";
    for (const x of [-1.76, 0, 1.76]) {
      const height = wide
        ? 3.62 - Math.abs(x) * 0.66
        : 3.02 + Math.abs(x) * 0.24;
      box(frame, [x, 3.09 + height / 2, -3.18], [1.43, height, 2.41]);
      box(glass, [x, 3.11 + height / 2, -1.93], [1.14, height * 0.87, 0.1]);
      for (let i = 0; i < 4; i++)
        box(light, [x, 3.56 + i * height * 0.19, -1.85], [1.19, 0.07, 0.11]);
      box(shell, [x, 3.18 + height, -3.2], [1.64, 0.25, 2.63]);
    }
    if (wide)
      hoop(light, 2.4, 0.07, [0, 5.84, -3.4], [Math.PI * 0.35, 0.27, 0]);
  }
  const result = parts.map(seal);
  cache.set(kind, result);
  return result;
}

export const TechnologyFacility = memo(function TechnologyFacility({
  kind,
  position = [0, 0, 0],
  scale = 1,
  cool = false,
}: {
  kind: Facility;
  position?: Point3;
  scale?: number;
  cool?: boolean;
}) {
  const shapes = useMemo(() => facilityMesh(kind), [kind]);
  const materials = [
    cladding,
    chassis,
    glazing,
    cool ? recording : stimulation,
  ];
  return (
    <group
      name={`technology-facility:${kind}`}
      position={position}
      scale={scale}
      dispose={null}
    >
      {shapes.map(
        (geometry, i) =>
          geometry && (
            <mesh
              key={i}
              geometry={geometry}
              material={materials[i]}
              castShadow={i < 2}
              receiveShadow={i < 2}
            />
          ),
      )}
    </group>
  );
});

function platformWorks(
  region: RegionTerrain,
  field: LandscapeField,
  low: boolean,
) {
  const hull: BufferGeometry[] = [],
    conduits: BufferGeometry[] = [];
  const [cx, cy, cz] = region.center;
  const radius = region.radius;
  const pad = (top: number, base: number, h: number, y: number, n: number) =>
    hull.push(
      new CylinderGeometry(top, base, h, n)
        .rotateY(Math.PI / n)
        .translate(cx, y, cz),
    );
  pad(radius * 0.93, radius * 0.79, 5.3, cy - 5.8, 20);
  pad(radius * 0.8, radius * 0.63, 4.1, cy - 10.4, 20);
  pad(radius * 0.62, radius * 0.42, 4.3, cy - 14.4, 16);
  pad(radius * 0.44, radius * 0.32, 7.3, cy - 19.1, 16);
  for (let i = 0; i < (low ? 8 : 14); i++) {
    const a = i * ((2 * Math.PI) / (low ? 8 : 14)) + region.seed * 0.07;
    const r = shorelineRadius(region, a);
    const x = cx + Math.cos(a) * r * 0.87;
    const z = cz + Math.sin(a) * r * 0.87;
    const height = field.height(x, z);
    hull.push(
      new BoxGeometry(3.2, 5.9, 5.8).rotateY(-a).translate(x, height - 4.2, z),
    );
    conduits.push(
      new BoxGeometry(0.44, 3.45, 3.12)
        .rotateY(-a)
        .translate(x + Math.cos(a) * 1.7, height - 4.05, z + Math.sin(a) * 1.7),
    );
    if (field.clearance(x, z) > 13) {
      hull.push(
        new CylinderGeometry(1.05, 1.64, 4.2, 8).translate(x, height + 1.4, z),
      );
      conduits.push(
        new TorusGeometry(0.95, 0.11, 6, 16)
          .rotateX(Math.PI / 2)
          .translate(x, height + 3.46, z),
      );
    }
  }
  const service: BufferGeometry[] = [];
  const housing: BufferGeometry[] = [];
  for (let i = 0; i < (low ? 46 : 70); i++) {
    const a = i * 2.4 + region.seed * 0.018;
    const r =
      Math.sqrt(noise(i + region.seed * 5)) * shorelineRadius(region, a) * 0.89;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    const y = field.height(x, z);
    const free = field.clearance(x, z);
    if (free < 5.2) continue;
    if (free > 13 && i % 4 === 0) {
      housing.push(new BoxGeometry(3.35, 0.72, 2.4).translate(x, y + 0.26, z));
      housing.push(new BoxGeometry(2.72, 1.58, 1.94).translate(x, y + 1.25, z));
      service.push(new BoxGeometry(2.94, 0.18, 2.15).translate(x, y + 2.08, z));
      for (let k = 0; k < 4; k++) {
        conduits.push(
          new BoxGeometry(0.31, 0.1, 0.049).translate(
            x - 0.8 + k * 0.49,
            y + 1.54,
            z + 1,
          ),
        );
        service.push(
          new BoxGeometry(0.12, 0.054, 1.24).translate(
            x - 0.6 + k * 0.4,
            y + 2.2,
            z,
          ),
        );
      }
    } else {
      service.push(new BoxGeometry(1.71, 0.19, 1.25).translate(x, y + 0.07, z));
      for (let k = 0; k < 3; k++)
        housing.push(
          new BoxGeometry(1.02, 0.051, 0.098).translate(
            x,
            y + 0.191,
            z - 0.35 + k * 0.35,
          ),
        );
    }
  }
  hull.push(...housing);
  return [seal(hull), seal(conduits), seal(service)];
}

export const TechnologyPlatform = memo(function TechnologyPlatform({
  region,
  field,
  geometry,
  low,
}: {
  region: RegionTerrain;
  field: LandscapeField;
  geometry: BufferGeometry;
  low: boolean;
}) {
  const works = useMemo(
    () => platformWorks(region, field, low),
    [region, field, low],
  );
  const [cx, cy, cz] = region.center;
  const cool = region.territoryIndex === 1;
  useEffect(() => () => works.forEach((g) => g?.dispose()), [works]);
  return (
    <group name={`technology-platform:${region.id}`}>
      <mesh
        geometry={geometry}
        material={deckMaterial}
        castShadow={!low}
        receiveShadow
      />
      {works.map(
        (g, i) =>
          g && (
            <mesh
              key={i}
              geometry={g}
              material={[chassis, cool ? recording : stimulation, cladding][i]}
              receiveShadow={i === 0}
            />
          ),
      )}
      <mesh
        position={[cx, cy - 22.66, cz]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={noPick}
      >
        <torusGeometry args={[region.radius * 0.32, 0.24, 7, 48]} />
        <meshBasicMaterial color={cool ? "#609eb0" : "#b47b73"} />
      </mesh>
    </group>
  );
});

// GPU-driven light traveling along the real path. The path mesh owns all collisions.
export const DataPath = memo(function DataPath({
  surface,
  path,
  reduced,
}: {
  surface: BufferGeometry;
  path: WorldPath;
  reduced: boolean;
}) {
  const geometry = useMemo(
    () => surface.clone().translate(0, 0.075, 0),
    [surface],
  );
  const uniforms = useMemo(
    () => ({
      time: { value: 0 },
      tint: { value: new Color(path.regionIndex < 5 ? "#e59e7c" : "#90e5e6") },
    }),
    [path.regionIndex],
  );
  useFrame((_, dt) => {
    if (!reduced) uniforms.time.value += Math.min(dt, 0.05);
  });
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} raycast={noPick} renderOrder={1}>
      <shaderMaterial
        transparent
        depthWrite={false}
        side={2}
        uniforms={uniforms}
        vertexShader="varying vec2 vPath; void main(){ vPath=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }"
        fragmentShader={`uniform float time; uniform vec3 tint; varying vec2 vPath;
          void main(){
            float edge=abs(vPath.x-.5);
            if(edge < .415 || edge > .454) discard;
            float packet=pow(max(0.,cos(vPath.y*1.7-time*3.)),18.);
            gl_FragColor=vec4(tint*(.52+packet*.74),.38+packet*.6);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`}
      />
    </mesh>
  );
});
