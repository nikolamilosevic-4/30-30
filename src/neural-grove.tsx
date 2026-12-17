import { memo, useMemo, useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { ShaderMaterial } from "three";
import { noPick } from "./interaction";
import { noise, type Point3 } from "./world-layout";
import { Scenery } from "./scenery-geometry";

const dark = "#9a225e",
  rose = "#ff7b83",
  pearl = "#fff0b0";
const plus = (p: Point3, x: number, y: number, z: number): Point3 => [
  p[0] + x,
  p[1] + y,
  p[2] + z,
];
function processPoint(p: Point3, yaw: number, tilt: number, length: number) {
  const reach = length * Math.cos(tilt);
  return plus(
    p,
    Math.cos(yaw) * reach,
    length * Math.sin(tilt),
    Math.sin(yaw) * reach,
  );
}

export function neuron(
  mesh: Scenery,
  p: Point3,
  scale: number,
  seed: number,
  count = 9,
) {
  const warm = noise(seed + 6) > 0.38;
  const body = warm ? "#ea476e" : "#964881",
    edge = warm ? "#ffaf7c" : "#febbeb";
  const core = warm ? pearl : "#acfafa";
  mesh.ball(body, p, [scale * 1.6, scale * 1.39, scale * 1.57]);
  mesh.ball(core, plus(p, 0, scale * 0.7, scale * 0.27), scale * 1.07);
  // Individual processes divide at varying heights and fork again near each synapse.
  for (let i = 0; i < count; i++) {
    const a = seed + i * 2.4,
      e = noise(seed + 41 * i) * 1.78 - 0.71;
    const joint = processPoint(p, a, e, scale * 2.6);
    const bend = processPoint(joint, a - 0.34, e + 0.23, scale * 1.6);
    mesh.strand(
      [p, processPoint(p, a + 0.05, e, scale * 1.35), joint, bend],
      0.93 * scale,
      0.24 * scale,
      body,
      edge,
    );
    for (const s of [-1, 1]) {
      const angle = a + 0.48 * s;
      const tilt = e + noise(seed + 47 * i + 3 * s) - 0.5;
      const fork = processPoint(
        bend,
        angle,
        tilt,
        scale * (1.6 + noise(seed + i)),
      );
      const tip = processPoint(fork, a + 0.23 * s, tilt - 0.36, scale * 2.2);
      mesh.strand(
        [bend, fork, tip, processPoint(tip, a + 0.66 * s, tilt, scale * 1.22)],
        0.28 * scale,
        0.037 * scale,
        edge,
        rose,
        5,
      );
      const side = processPoint(fork, a + 0.83 * s, tilt + 0.45, scale * 1.86);
      mesh.strand([fork, side], 0.16 * scale, 0.071 * scale, edge, core, 5);
      if (i % 2 === 0) mesh.ball(core, side, 0.24 * scale, true);
    }
  }
}

function axon(mesh: Scenery, a: Point3, b: Point3, seed: number) {
  const parts: Point3[] = [];
  for (let j = 0; j <= 24; j++) {
    const t = j / 24,
      k = Math.sin(t * Math.PI);
    parts.push([
      a[0] + (b[0] - a[0]) * t + k * 2.3 * Math.sin(10 * t + seed),
      a[1] + (b[1] - a[1]) * t + k * (3.3 + 2.6 * Math.cos(7 * t + seed)),
      a[2] + (b[2] - a[2]) * t + k * 3 * Math.cos(12 * t + seed),
    ]);
  }
  mesh.strand(parts, 0.51, 0.23, rose, dark);
  for (let j = 2; j < 21; j += 4) {
    mesh.strand(parts.slice(j, j + 4), 0.59, 0.48, "#ffb29c", "#d86276");
    mesh.ball(pearl, parts[j], 0.56, true);
  }
}

// View rotation only. Like the sky vault, the network projects onto the
// far plane, so it only passes the depth test on uncovered sky pixels.
const canopyVertex = `
  varying vec3 vTint;
  uniform float t;
  void main(){
    float pulse=pow(.5+.5*cos(dot(position,vec3(.17,.05,-.13))-t*1.36),22.);
    vTint=color*(.63+.46*abs(dot(normal,normalize(vec3(.4,.6,.7)))))+pulse*vec3(.95,.58,.23);
    gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
  }
`;
const canopyFragment = `
  varying vec3 vTint;
  void main(){
    gl_FragColor=vec4(vTint,.78);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
export function neuralSkyGeometry(low: boolean) {
  const mesh = new Scenery();
  // Stagger the latitudes and weave adjacent rings together across the
  // longitude seam. Include the lower hemisphere for overhead views.
  let previous: Point3[] = [];
  for (const [j, latitude] of [
    -1.34, -0.94, -0.5, -0.05, 0.41, 0.88, 1.32,
  ].entries()) {
    const n = Math.max(4, Math.round((low ? 12 : 16) * Math.cos(latitude)));
    const ring: Point3[] = [];
    for (let i = 0; i < n; i++) {
      const seed = 17 + j * 97 + i;
      const lon = ((i + 0.28 * noise(seed) + j * 0.47) * Math.PI * 2) / n;
      const p = processPoint(
        [0, 0, 0],
        lon,
        latitude + 0.17 * (noise(seed + 43) - 0.5),
        94 + noise(seed + 13) * 22,
      );
      neuron(mesh, p, 1.55 + 1.32 * noise(seed + 73), seed, low ? 5 : 8);
      ring.push(p);
      if (previous.length) {
        const near = previous.reduce((a, b) =>
          Math.hypot(a[0] - p[0], a[2] - p[2]) <
          Math.hypot(b[0] - p[0], b[2] - p[2])
            ? a
            : b,
        );
        axon(mesh, p, near, seed);
      }
    }
    ring.forEach((p, i) => axon(mesh, p, ring[(i + 1) % n], i + 19 * j));
    previous = ring;
  }
  return mesh.finish();
}
export const NeuralSky = memo(function NeuralSky({
  low,
  reduced,
}: {
  low: boolean;
  reduced: boolean;
}) {
  const canopy = useRef<ShaderMaterial>(null);
  const geometry = useMemo(() => neuralSkyGeometry(low), [low]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ clock }) => {
    if (canopy.current)
      canopy.current.uniforms.t.value = reduced ? 0 : clock.elapsedTime;
  });
  return (
    <mesh
      geometry={geometry}
      name="cortex:plexus"
      frustumCulled={false}
      renderOrder={-90}
      raycast={noPick}
    >
      <shaderMaterial
        vertexShader={canopyVertex}
        fragmentShader={canopyFragment}
        vertexColors
        transparent
        depthWrite={false}
        ref={canopy}
        uniforms={{ t: { value: 0 } }}
      />
    </mesh>
  );
});
