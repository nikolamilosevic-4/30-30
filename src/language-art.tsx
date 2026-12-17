import { memo, useMemo } from "react";
import {
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  ExtrudeGeometry,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { noPick } from "./interaction";
import { surfaceHeight, type landscapeField } from "./landscape";
import {
  noise,
  shorelineRadius,
  type Point3,
  type RegionTerrain,
  type WorldPath,
} from "./world-layout";

const scripts = [
  {
    name: "Cuneiform",
    glyph: "𒀭",
    font: "Noto Sans Cuneiform, Segoe UI Historic",
    roof: "#a84f46",
    ink: "#903e38",
  },
  {
    name: "IPA",
    glyph: "ə",
    font: "Georgia, Times New Roman",
    roof: "#42848e",
    ink: "#266e75",
  },
  {
    name: "Egyptian",
    glyph: "𓂀",
    font: "Noto Sans Egyptian Hieroglyphs, Segoe UI Historic",
    roof: "#b67a46",
    ink: "#895434",
  },
  {
    name: "Greek",
    glyph: "Ω",
    font: "Georgia, Times New Roman",
    roof: "#79659c",
    ink: "#56417c",
  },
  {
    name: "Hebrew",
    glyph: "א",
    font: "Noto Serif Hebrew, David, Arial",
    roof: "#528683",
    ink: "#386866",
  },
  {
    name: "Arabic",
    glyph: "ع",
    font: "Noto Naskh Arabic, Traditional Arabic, Arial",
    roof: "#447680",
    ink: "#326677",
  },
  {
    name: "Han",
    glyph: "文",
    font: "Noto Serif CJK SC, SimSun, Microsoft YaHei",
    roof: "#b65753",
    ink: "#8e3b46",
  },
  {
    name: "Devanagari",
    glyph: "अ",
    font: "Noto Serif Devanagari, Nirmala UI, Mangal",
    roof: "#a46b55",
    ink: "#8f5340",
  },
  {
    name: "Latin",
    glyph: "A",
    font: "Georgia, Times New Roman",
    roof: "#9b5b6b",
    ink: "#804759",
  },
  {
    name: "Cyrillic",
    glyph: "Я",
    font: "Georgia, Times New Roman",
    roof: "#7779a7",
    ink: "#555a89",
  },
] as const;
const scriptFor = (index: number) => scripts[index % scripts.length];
const materials = new Map<string, MeshStandardMaterial>();
const stamps = new Map<string, CanvasTexture>();
function pigment(color: string, metalness = 0, emissive = 0) {
  const key = `${color}/${metalness}/${emissive}`;
  let paint = materials.get(key);
  if (!paint) {
    paint = new MeshStandardMaterial({
      color,
      roughness: 0.72,
      metalness,
      emissive: color,
      emissiveIntensity: emissive,
    });
    materials.set(key, paint);
  }
  return paint;
}
function stamp(index: number, light: boolean) {
  const script = scriptFor(index);
  const key = `${script.name}/${light}`;
  if (stamps.has(key)) return stamps.get(key)!;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = light ? "#ffe2a6" : script.ink;
  ctx.strokeStyle = ctx.fillStyle;
  if (script.name === "Cuneiform") {
    // An ASTER-like composition made from stylized incised wedge impressions.
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.translate(96, 95);
      ctx.rotate((i * Math.PI) / 4);
      ctx.beginPath();
      ctx.moveTo(-12, -16);
      ctx.lineTo(-14, -72);
      ctx.lineTo(13, -57);
      ctx.lineTo(6, -19);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(96, 95, 14, 0, Math.PI * 2);
    ctx.fill();
  } else if (script.name === "Egyptian") {
    // An eye motif rendered as an illustration so it stays legible without a specialist font.
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(24, 92);
    ctx.quadraticCurveTo(85, 43, 149, 83);
    ctx.quadraticCurveTo(96, 124, 24, 92);
    ctx.moveTo(27, 73);
    ctx.quadraticCurveTo(82, 29, 154, 67);
    ctx.moveTo(148, 83);
    ctx.lineTo(175, 75);
    ctx.moveTo(104, 109);
    ctx.lineTo(117, 153);
    ctx.moveTo(128, 103);
    ctx.quadraticCurveTo(165, 113, 156, 142);
    ctx.quadraticCurveTo(145, 163, 132, 146);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(92, 82, 14, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.font = `600 124px ${script.font}, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(script.glyph, 96, 101, 156);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  stamps.set(key, texture);
  return texture;
}

function Seal({
  index,
  at,
  size,
  flat = false,
  light = false,
}: {
  index: number;
  at: Point3;
  size: number;
  flat?: boolean;
  light?: boolean;
}) {
  const texture = useMemo(() => stamp(index, light), [index, light]);
  return (
    <mesh
      position={at}
      rotation={flat ? [-Math.PI / 2, 0, 0] : undefined}
      raycast={noPick}
    >
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial
        map={texture}
        transparent
        alphaTest={0.07}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

const round = (w: number, h: number, d: number, at: Point3, edge = 0.17) =>
  new RoundedBoxGeometry(w, h, d, 2, edge).translate(...at);
const roll = (r: number, width: number, at: Point3) =>
  new CylinderGeometry(r, r, width, 16, 1)
    .rotateZ(Math.PI / 2)
    .translate(...at);
function combine(parts: BufferGeometry[]) {
  const normalized = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  const result = mergeGeometries(normalized)!;
  normalized.forEach((g, i) => {
    if (g !== parts[i]) g.dispose();
  });
  parts.forEach((g) => g.dispose());
  return result;
}
function arch(w: number, h: number, d: number, y: number, z: number) {
  const shape = new Shape();
  shape.moveTo(-w, 0);
  shape.lineTo(w, 0);
  shape.lineTo(w, h - w);
  shape.quadraticCurveTo(w, h, 0, h + 0.25);
  shape.quadraticCurveTo(-w, h, -w, h - w);
  shape.closePath();
  return new ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelSize: 0.12,
    bevelThickness: 0.09,
    bevelSegments: 2,
    curveSegments: 12,
  }).translate(0, y, z);
}

type Pavilion = "manuscript" | "tablet" | "lantern" | "archive";
const structures = new Map<
  Pavilion,
  {
    foundation: BufferGeometry;
    cover: BufferGeometry;
    gilt: BufferGeometry;
    door: BufferGeometry;
    light: BufferGeometry;
  }
>();
function structure(kind: Pavilion) {
  const existing = structures.get(kind);
  if (existing) return existing;
  const foundation = [
    round(7.7, 0.46, 7.3, [0, -0.15, 0]),
    round(6.2, 3.92, 5.2, [0, 2.03, -0.3]),
  ];
  const cover: BufferGeometry[] = [];
  const gilt: BufferGeometry[] = [
    round(6.46, 0.24, 5.5, [0, 3.98, -0.29]),
    round(7.1, 0.19, 6.2, [0, 0.18, 0]),
  ];
  const glass: BufferGeometry[] = [];
  for (const x of [-2.46, 2.46]) {
    foundation.push(round(0.7, 3.74, 0.65, [x, 2.02, 2.35]));
    gilt.push(
      round(1.02, 0.23, 0.92, [x, 3.68, 2.42]),
      round(0.88, 0.19, 0.83, [x, 0.4, 2.42]),
    );
    glass.push(
      round(0.35, 0.59, 0.25, [x - Math.sign(x) * 0.68, 2.37, 2.4], 0.1),
    );
  }
  if (kind === "manuscript") {
    for (const side of [-1, 1]) {
      cover.push(
        round(3.88, 0.28, 6.65, [0, 0, 0])
          .rotateZ(side * -0.16)
          .translate(side * 1.83, 4.65, -0.28),
      );
      foundation.push(
        round(3.54, 0.38, 6.08, [0, 0, 0])
          .rotateZ(side * -0.16)
          .translate(side * 1.83, 4.96, -0.31),
      );
      for (let i = 0; i < 4; i++)
        gilt.push(
          round(3.28 - i * 0.12, 0.026, 0.035, [0, 0, 0], 0.007)
            .rotateZ(side * -0.16)
            .translate(side * 1.82, 4.88 + i * 0.065, 2.75),
        );
    }
    gilt.push(
      new CylinderGeometry(0.19, 0.23, 6.46, 12)
        .rotateX(Math.PI / 2)
        .translate(0, 4.92, -0.28),
    );
    cover.push(round(0.64, 0.1, 1.32, [0.97, 4.18, 3.07]).rotateX(-0.58));
  } else if (kind === "lantern") {
    cover.push(
      round(4.5, 1.25, 4.2, [0, 4.45, -0.31]),
      round(6.9, 0.3, 5.8, [0, 4.06, -0.31]),
    );
    gilt.push(round(5.2, 0.15, 4.64, [0, 5.1, -0.31]));
    for (const x of [-2.2, 2.2])
      for (const z of [-2.5, 1.8])
        gilt.push(new SphereGeometry(0.3, 10, 7).translate(x, 5.25, z));
    glass.push(round(3.0, 0.52, 0.12, [0, 4.52, 1.81]));
  } else {
    cover.push(round(7.15, 0.55, 5.96, [0, 4.24, -0.25]));
    const height = kind === "archive" ? 5.42 : 5.01;
    foundation.push(round(5.36, 0.44, 3.56, [0, height - 0.35, -1.02]));
    cover.push(roll(0.66, 6.31, [0, height, -2.72]));
    gilt.push(
      roll(0.73, 0.24, [-2.86, height, -2.72]),
      roll(0.73, 0.24, [2.86, height, -2.72]),
    );
    foundation.push(round(4.1, 1.08, 0.72, [0, 5.05, 2.15]));
    gilt.push(round(4.42, 0.22, 0.35, [0, 5.63, 2.16]));
  }
  const result = {
    foundation: combine(foundation),
    cover: combine(cover),
    gilt: combine(gilt),
    door: arch(1.19, 2.58, 0.24, 0.12, 2.31),
    light: combine(glass),
  };
  structures.set(kind, result);
  return result;
}

export const ScriptHouse = memo(function ScriptHouse({
  index,
  variant = 0,
  position,
  scale = 1,
  archive = false,
}: {
  index: number;
  variant?: number;
  position?: Point3;
  scale?: number;
  archive?: boolean;
}) {
  const script = scriptFor(index);
  const kind = archive
    ? "archive"
    : (["manuscript", "tablet", "lantern"] as const)[variant % 3];
  const model = structure(kind);
  return (
    <group
      name={`script-pavilion:${script.name}:${kind}`}
      position={position}
      scale={scale}
    >
      <mesh
        geometry={model.foundation}
        material={pigment("#e4c69c")}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={model.cover}
        material={pigment(script.roof)}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={model.gilt}
        material={pigment("#d2a260", 0.32)}
        castShadow
      />
      <mesh geometry={model.door} material={pigment("#44334c")} />
      <mesh geometry={model.light} material={pigment("#ffc882", 0.1, 0.6)} />
      <Seal
        index={index}
        at={[
          0,
          kind === "manuscript" ? 3.33 : 4.98,
          kind === "manuscript" ? 2.35 : kind === "lantern" ? 1.94 : 2.55,
        ]}
        size={kind === "manuscript" ? 1.18 : 1.46}
        light={kind === "lantern"}
      />
    </group>
  );
});

const stele = {
  face: arch(2.8, 8.6, 1.4, 0.45, -0.6),
  plinth: combine([
    round(7.4, 0.62, 4.86, [0, 0.24, 0]),
    round(6.4, 0.38, 3.75, [0, 0.73, 0]),
  ]),
  inset: arch(2.35, 7.2, 0.12, 1.08, 0.92),
  border: new TorusGeometry(1.76, 0.073, 8, 40).translate(0, 5.67, 1.19),
};
export function InscriptionStele({
  index,
  position,
  scale = 1,
  rotation = 0,
}: {
  index: number;
  position: Point3;
  scale?: number;
  rotation?: number;
}) {
  const script = scriptFor(index);
  return (
    <group
      position={position}
      scale={scale}
      rotation={[0, rotation, 0]}
      name={`inscription-stele:${script.name}`}
    >
      <mesh
        geometry={stele.plinth}
        material={pigment("#b68c70")}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={stele.face}
        material={pigment("#ecc18c")}
        receiveShadow
        castShadow
      />
      <mesh geometry={stele.inset} material={pigment(script.roof)} />
      <mesh geometry={stele.border} material={pigment("#e5bf76", 0.28)} />
      <Seal index={index} at={[0, 5.67, 1.21]} size={3.32} light />
      <Seal index={index + 2} at={[-0.93, 2.55, 1.18]} size={1.16} light />
      <Seal index={index + 5} at={[0.93, 2.55, 1.18]} size={1.16} light />
    </group>
  );
}

export const LanguageScenery = memo(function LanguageScenery({
  region,
  field,
  geometry,
  low,
}: {
  region: RegionTerrain;
  field: ReturnType<typeof landscapeField>;
  geometry: BufferGeometry;
  low: boolean;
}) {
  const sites = useMemo(() => {
    const chosen: Point3[] = [];
    const samples = 112;
    for (let i = 0; i < samples && chosen.length < (low ? 3 : 5); i++) {
      const theta = -2.2 + i * 2.39996 + region.index * 0.71;
      const dist =
        shorelineRadius(region, theta) *
        (0.44 + 0.34 * noise(region.seed + i * 3));
      const x = region.center[0] + Math.cos(theta) * dist,
        z = region.center[2] + Math.sin(theta) * dist;
      if (
        field.clearance(x, z) < 14 ||
        region.checkpoints.some(
          (c) => Math.hypot(c.position[0] - x, c.position[2] - z) < 17,
        ) ||
        chosen.some((c) => Math.hypot(c[0] - x, c[2] - z) < 16)
      )
        continue;
      const y = surfaceHeight(geometry, region, x, z);
      if (
        y < 3 ||
        Math.abs(y - surfaceHeight(geometry, region, x + 3, z + 3)) > 2.1
      )
        continue;
      chosen.push([x, y, z]);
    }
    return chosen;
  }, [field, geometry, low, region]);
  return (
    <group name="carved-garden-stones">
      {sites.map((at, i) => (
        <group
          key={i}
          position={[at[0], at[1] - 0.4, at[2]]}
          scale={0.25 + 0.04 * (i % 3)}
          rotation={[-0.22, i * 0.5 - 0.24, 0.14]}
        >
          <mesh geometry={stele.face} material={pigment("#b39d8b")} receiveShadow />
          <Seal index={region.index + i * 3} at={[0, 5, 0.12]} size={2.8} />
        </group>
      ))}
    </group>
  );
});

export function InscribedTrail({ path }: { path: WorldPath }) {
  if (path.kind === "bridge") return null;
  const places = path.points.filter(
    (_, n) => n > 6 && n < path.points.length - 7 && (n - 8) % 10 === 0,
  );
  return (
    <group>
      {places.map(([x, y, z], i) => (
        <Seal
          key={i}
          index={path.regionIndex + i}
          at={[x, y + 0.14, z]}
          size={1.66}
          flat
        />
      ))}
    </group>
  );
}

export function LanguageMonument({ accent }: { accent: string }) {
  return (
    <group>
      <InscriptionStele
        index={3}
        position={[-10, 0, -7]}
        scale={1.85}
        rotation={0.24}
      />
      <InscriptionStele
        index={7}
        position={[10, 0, -7]}
        scale={1.85}
        rotation={-0.24}
      />
      <ScriptHouse index={8} position={[0, 0, -13]} scale={2.25} archive />
      <mesh
        position={[0, 0.18, 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={noPick}
      >
        <ringGeometry args={[3, 3.22, 56]} />
        <meshBasicMaterial color={accent} />
      </mesh>
    </group>
  );
}
