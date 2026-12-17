import { memo, useMemo, useEffect } from "react";
import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { type LandscapeField } from "./landscape";
import { type RegionTerrain, type Point3, noise } from "./world-layout";
import { Scenery } from "./scenery-geometry";
import { StoneMaterial } from "./art-direction";

type Props = {
  region: RegionTerrain;
  spots: Point3[];
  field: LandscapeField;
  low: boolean;
};
function clearSites({ spots, field }: Props, min: number, count: number) {
  const sites: Point3[] = [];
  for (const p of spots) {
    if (
      field.clearance(p[0], p[2]) < min ||
      sites.some((q) => Math.hypot(p[0] - q[0], p[2] - q[2]) < min * 1.65)
    )
      continue;
    sites.push(p);
    if (sites.length === count) break;
  }
  return sites;
}

const marble = "#ebd3a8",
  worn = "#c9a175",
  gold = "#bc833e";
function colonnade(b: Scenery, [x, y, z]: Point3, index: number) {
  const long = index % 3 === 0;
  const n = long ? 5 : 3;
  for (let i = 0; i < 3; i++)
    b.box(
      i === 2 ? marble : worn,
      [x, y - 1.6 + i * 0.37, z],
      [n * 3.1 - i * 0.61, 3.8, 6.6 - i * 0.68],
    );
  for (let j = 0; j < n; j++) {
    const xx = x + 3 * (j - (n - 1) / 2);
    const broken = j === n - 1 || (!long && j === 1);
    const h = broken ? 2 + noise(index) * 3.2 : long ? 10.4 : 7.3;
    b.box(marble, [xx, y + 1.24, z], [2, 0.45, 2]);
    b.cylinder(worn, [xx, y + 1.65, z], 0.97, 0.41, 0.88);
    b.cylinder(marble, [xx, y + 1.8 + h * 0.5, z], 0.76, h, 0.81);
    if (!broken) {
      b.cylinder(gold, [xx, y + 1.6 + h, z], 0.73, 0.19);
      b.cylinder(marble, [xx, y + 2 + h, z], 0.65, 0.53, 1.51);
      b.box(marble, [xx, y + 2.42 + h, z], [2.12, 0.33, 2.1]);
      if (long) {
        b.box(worn, [xx, y + 3.03 + h, z], [3, 0.95, 1.77]);
        b.box(marble, [xx, y + 3.7 + h, z], [3.1, 0.42, 2.26]);
        for (const offset of [-1, 0, 1])
          b.box(marble, [xx + offset, y + 3 + h, z + 0.9], [0.25, 0.84, 0.19]);
      }
    } else {
      b.cylinder(
        worn,
        [xx - 0.8, y + 1.81, z + 1.42],
        0.61,
        2.9,
        0.9,
        1.58,
        -0.32,
      );
      b.box(
        marble,
        [xx + 0.6, y + 1.3, z - 1.62],
        [1.17, 0.73, 1.15],
        0.4,
        0.21,
      );
    }
  }
}

function theater(b: Scenery, [x, y, z]: Point3) {
  b.cylinder(worn, [x, y - 1.6, z], 12, 3, 0.95);
  for (let tier = 0; tier < 7; tier++) {
    const r = 4 + tier * 1.21;
    for (let i = 0; i < 25; i++) {
      const a = (i - 12) * 0.131;
      const h = 1 + tier * 0.75 - (i % 6 === 0 ? 0.34 : 0);
      b.box(
        tier % 2 ? marble : "#e7c696",
        [x + r * Math.sin(a), y + h / 2 - 0.65, z - r * Math.cos(a)],
        [r * 0.135, h + 0.94, 1.3],
        -a,
      );
    }
  }
  for (const s of [-1, 1]) {
    b.box(marble, [x + s * 4, y + 1.56, z + 3.2], [1, 3.5, 1]);
    b.box(worn, [x + s * 4, y + 3.51, z + 3.2], [1.43, 0.46, 1.43]);
  }
}

export const Antiquities = memo(function Antiquities({
  region,
  spots,
  field,
  low,
}: Props) {
  const geometry = useMemo(() => {
    const b = new Scenery();
    const sites = clearSites({ region, field, spots, low }, 15, low ? 4 : 8);
    sites.forEach((p, i) => {
      if (i === 1 && region.index % 2 === 0) theater(b, p);
      else colonnade(b, p, i);
    });
    for (const [i, [x, y, z]] of spots.entries()) {
      if (sites.some(([sx, , sz]) => Math.hypot(sx - x, sz - z) < 10)) continue;
      if (i % 3 === 0) {
        b.cylinder(worn, [x, y + 0.31, z], 0.87, 1.64, 0.92, 1.46, i);
        b.box(marble, [x + 0.71, y, z + 1], [1, 0.93, 1], i, 0.17);
      } else {
        // Columnar Mediterranean cypresses beside the pale stone.
        const h = 5 + noise(region.seed + i) * 7;
        b.cylinder("#765232", [x, y + 1, z], 0.27, 3, 0.8);
        b.ball("#264531", [x, y + h * 0.54, z], [1.07, h * 0.45, 1.02], true);
        b.ball(
          "#405a32",
          [x - 0.14, y + h * 0.78, z],
          [0.73, h * 0.34, 0.77],
          true,
        );
      }
    }
    return b.finish();
  }, [region, spots, field, low]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh
      name="antiquities:excavation"
      geometry={geometry}
      receiveShadow
      castShadow
    >
      <StoneMaterial vertexColors bumpScale={0.36} />
    </mesh>
  );
});

// Fluted spurs with offset summits, shadowed rock ribs and irregular snow lines.
function ridges(sites: Point3[], region: RegionTerrain, low: boolean) {
  const xyz: number[] = [],
    rgb: number[] = [],
    uv: number[] = [],
    triangles: number[] = [];
  const granite = new Color("#506075"),
    ice = new Color("#eff8ff"),
    tint = new Color();
  const rings = low ? 8 : 16,
    sectors = low ? 21 : 37;
  sites.forEach(([x, y, z], i) => {
    const seed = region.seed + i * 31;
    const h = 31 + noise(seed + 13) * 26 + (z < region.center[2] ? 29 : 0);
    const r = 12 + noise(seed + 22) * 7;
    for (let j = 0; j <= rings; j++)
      for (let k = 0; k <= sectors; k++) {
        const t = j / rings,
          a = (2 * Math.PI * k) / sectors;
        const rib =
          Math.sin(a * 7 + seed + t) * 0.12 + Math.sin(a * 13 + t * 2) * 0.095;
        const wave = noise(seed + (k % sectors) * 117 + j * 5);
        const d = (1.03 - t) * r * (0.94 + rib + 0.23 * wave);
        const X = x + Math.sin(a) * d + Math.sin(seed) * t * 6,
          Z = z + Math.cos(a) * d - t * 5;
        const Y = y - 12 + t * h + (wave - 0.5) * 5 * (1 - t);
        xyz.push(X, Y, Z);
        uv.push(X / 11, Z / 11 + Y / 14);
        const line =
          0.68 - 0.22 * Math.min(y / 420, 1) + 0.14 * wave + rib * 0.67;
        tint
          .copy(granite)
          .lerp(ice, Math.max(0, Math.min(1, (t - line) * 12)))
          .multiplyScalar(0.77 + wave * 0.32 + rib * 0.51);
        rgb.push(tint.r, tint.g, tint.b);
        if (j && k) {
          const q = xyz.length / 3 - 1,
            p = q - sectors - 1;
          triangles.push(p - 1, p, q, q, q - 1, p - 1);
        }
      }
  });
  const g = new BufferGeometry();
  g.setIndex(triangles);
  g.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  g.setAttribute("color", new Float32BufferAttribute(rgb, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export const AlpineRidge = memo(function AlpineRidge({
  region,
  spots,
  field,
  low,
}: Props) {
  const [peaks, markers] = useMemo(() => {
    const sites = clearSites({ region, field, spots, low }, 24, low ? 7 : 10);
    const b = new Scenery();
    for (const [i, [x, y, z]] of spots.slice(0, 12).entries()) {
      if (sites.some(([sx, , sz]) => Math.hypot(sx - x, sz - z) < 13)) continue;
      for (let j = 0; j < 4; j++)
        b.ball(
          j === 3 ? "#deddda" : "#78808c",
          [x, y + j * 0.54, z],
          [1.5 - 0.29 * j, 0.53, 1.1 - 0.2 * j],
          true,
        );
      if (i % 2) continue;
      b.cylinder("#5f4432", [x, y + 3, z], 0.13, 5);
      for (let j = 0; j < 5; j++)
        b.box(
          "#c64122",
          [x + 0.29 + j * 0.49, y + 4.71 + 0.21 * Math.sin(j), z + j * 0.09],
          [0.56, 1.24 - 0.19 * j, 0.09],
          -0.2,
        );
    }
    return [ridges(sites, region, low), b.finish()];
  }, [region, field, spots, low]);
  useEffect(
    () => () => {
      peaks.dispose();
      markers.dispose();
    },
    [peaks, markers],
  );
  return (
    <group name="alpine:ridge">
      <mesh geometry={peaks} castShadow receiveShadow>
        <StoneMaterial vertexColors side={2} bumpScale={0.49} />
      </mesh>
      <mesh geometry={markers} castShadow receiveShadow>
        <meshStandardMaterial vertexColors />
      </mesh>
    </group>
  );
});
