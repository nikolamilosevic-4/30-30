import { memo, useEffect, useMemo } from "react";
import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { StoneMaterial } from "./art-direction";
import { noPick } from "./interaction";
import { habitatFor, habitatNoise } from "./kingdom-habitats";
import type { WorldLayout } from "./world-layout";

// Low coastal land beneath existing crossings makes room for connected
// floodplains, with the original bridges spanning the water channels.
function valleyGeometry(layout: WorldLayout) {
  const positions: number[] = [];
  const colors: number[] = [];
  const uv: number[] = [];
  const faces: number[] = [];
  const lengthSteps = 38;
  const widthSteps = 22;
  const shingle = new Color("#bbb285");
  const riverbed = new Color("#5d8870");
  const color = new Color();
  for (let i = 1; i < layout.regions.length; i++) {
    const former = layout.regions[i - 1];
    const next = layout.regions[i];
    const [x0, , z0] = former.center;
    const [x1, , z1] = next.center;
    const length = Math.hypot(x1 - x0, z1 - z0);
    const dx = (x1 - x0) / length;
    const dz = (z1 - z0) / length;
    const left = new Color(habitatFor(former)!.turf);
    const right = new Color(habitatFor(next)!.turf);
    const start = former.radius * 0.46;
    const end = length - next.radius * 0.46;
    const width =
      Math.min(former.radius, next.radius) * (0.47 + (i % 3) * 0.068);
    for (let u = 0; u <= lengthSteps; u++) {
      const t = u / lengthSteps;
      const d = start + (end - start) * t;
      for (let v = 0; v <= widthSteps; v++) {
        const side = (v / widthSteps) * 2 - 1;
        const drift = Math.sin(t * Math.PI) * Math.sin(i * 2.71) * 13.4;
        const across =
          drift + side * width * (0.84 + 0.15 * Math.sin(t * 11 + i));
        const x = x0 + dx * d - dz * across;
        const z = z0 + dz * d + dx * across;
        const patch = habitatNoise(x, z);
        const channel = Math.exp(
          -((t - 0.47 - side * 0.17 - Math.sin(side * 4 + i) * 0.065) ** 2) /
            0.012,
        );
        const banks = (1 - side * side) ** 2;
        const y =
          -6.2 + banks * (9.1 + patch * 2.7) - channel * (3.4 + (i % 3) * 1.7);
        color
          .copy(left)
          .lerp(right, t)
          .lerp(shingle, Math.max(0, 1 - Math.abs(y + 1.3) * 0.44) * 0.82);
        if (y < -2.1) color.lerp(riverbed, Math.min(1, (-y - 2.1) * 0.72));
        positions.push(x, y, z);
        colors.push(color.r, color.g, color.b);
        uv.push(x / 14, z / 14);
        if (u && v) {
          const n = positions.length / 3 - 1;
          const p = n - widthSteps - 1;
          faces.push(n - 1, n, p - 1, n, p, p - 1);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

export const KingdomValleys = memo(function KingdomValleys({
  layout,
}: {
  layout: WorldLayout;
}) {
  const geometry = useMemo(() => valleyGeometry(layout), [layout]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh
      geometry={geometry}
      name="kingdom-floodplains"
      raycast={noPick}
      receiveShadow
    >
      <StoneMaterial vertexColors bumpScale={0.24} side={2} />
    </mesh>
  );
});
