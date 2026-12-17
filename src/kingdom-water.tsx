import { memo, useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  UniformsLib,
  UniformsUtils,
} from "three";
import { noPick } from "./interaction";
import {
  poolRadius,
  streamCenter,
  streamHeight,
  type Watercourse,
} from "./kingdom-habitats";
import {
  noise,
  shorelineRadius,
  type Point3,
  type RegionTerrain,
} from "./world-layout";

const waterVertex = `
  varying vec2 vLocal;
  varying vec3 vWorld;
  #include <fog_pars_vertex>
  void main() {
    vLocal = uv;
    vWorld = (modelMatrix * vec4(position, 1.)).xyz;
    vec4 mvPosition = viewMatrix * vec4(vWorld, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const waterFragment = `
  uniform float seconds;
  uniform float kind;
  uniform vec3 deepWater;
  uniform vec3 clearWater;
  varying vec2 vLocal;
  varying vec3 vWorld;
  #include <fog_pars_fragment>
  void main() {
    vec2 p = vWorld.xz;
    float t = seconds;
    float fall = step(1.5, kind) * (1.-step(2.5,kind));
    float coast = step(2.5,kind);
    vec2 flow = vLocal * vec2(45., 20.) - vec2(t*.28,t*5.2);
    float ripples = sin(p.x*1.72 + p.y*.31+t*1.6)+sin(p.y*2.15-p.x*.44-t*1.15);
    float swells = sin(p.x*.2+p.y*.27+t*.65)*.5+sin(p.y*.91-p.x*.67-t*.94)*.5;
    float braid = sin(flow.x+sin(flow.y*.38)*.7)+sin(flow.x*1.87-flow.y*.34)*.5;
    vec3 n = normalize(vec3(cos(p.x*1.72 + p.y*.31+t*1.6)*.17, 1., cos(p.y*2.15-p.x*.44-t*1.15)*.15));
    vec3 view = normalize(cameraPosition-vWorld);
    vec3 light = normalize(vec3(-.69,.75,.3));
    float sheen = pow(max(0.,dot(n,normalize(view+light))),44.);
    float fresnel = pow(1.-clamp(dot(n,view),0.,1.),3.);
    float lace = pow(1.-abs(sin(p.x*.9+p.y*.8+t*.64 + sin(p.y*1.3)*.65)),13.);
    float rim = kind < .5 ? vLocal.y : abs(vLocal.x*2.-1.);
    float shallows = smoothstep(.44,1.,rim);
    vec3 color = mix(deepWater,clearWater,shallows*.83 + swells*.1);
    color += vec3(.12,.34,.29)*lace*(.15 + shallows*.46);
    color = mix(color, vec3(.67,.87,.94),fresnel*.36);
    color += vec3(.99,.88,.57)*sheen*.44;
    color = mix(color,vec3(.76,.98,.98),smoothstep(.76,1.,rim+swells*.11)*.23);
    color = mix(color,vec3(.18,.62,.68)+vec3(.46,.36,.31)*smoothstep(-.4,1.3,braid),fall);
    color += fall * (smoothstep(.67,1.,vLocal.y)+smoothstep(.9,1.,rim)) * .2;
    color += ripples*.016;
    float edge = smoothstep(0.,.15,vLocal.x)*(1.-smoothstep(.65,1.,vLocal.x));
    float alpha = mix(.87,.86,fall);
    alpha = mix(alpha,edge * (.35 + .14 * swells),coast);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

function strip(
  count: number,
  sample: (t: number, side: number) => Point3,
  crossCount = 8,
) {
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    for (let j = 0; j <= crossCount; j++) {
      const side = j / crossCount;
      positions.push(...sample(t, side * 2 - 1));
      uv.push(side, t);
      if (i && j) {
        const n = i * (crossCount + 1) + j;
        const back = n - crossCount - 1;
        indices.push(n, n - 1, back, back, n - 1, back - 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function poolGeometry(water: Watercourse) {
  const [dx, dz] = water.direction;
  const [x, y, z] = water.center;
  const geometry = strip(
    72,
    (t, side) => {
      const angle = t * Math.PI * 2;
      const r = poolRadius(water, angle) * (side + 1) * 0.53;
      return [
        x + r * (dx * Math.cos(angle) - dz * Math.sin(angle)),
        y,
        z + r * (dz * Math.cos(angle) + dx * Math.sin(angle)),
      ];
    },
    4,
  );
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  return geometry;
}

function waterRibbon(
  water: Watercourse,
  region: RegionTerrain,
  waterfall: boolean,
) {
  const [dx, dz] = water.direction;
  const [x, , z] = water.center;
  const angle = Math.atan2(dz, dx);
  const shelf = 0.25 + 0.11 * Math.sin(angle * 2 + region.seed);
  const shore =
    Math.hypot(x - region.center[0], z - region.center[2]) + water.reach;
  const lip = streamHeight(water, water.reach);
  return strip(32, (t, side) => {
    const along = waterfall
      ? water.reach - 0.3 + shelf * shore * t ** 1.18 + t * 5.2
      : water.radius * 0.65 + t * (water.reach - water.radius * 0.65);
    const across =
      streamCenter(water, Math.min(along, water.reach)) +
      side * water.width * (waterfall ? 1 + t * t * 0.65 : 1);
    const y = waterfall
      ? lip - (lip + 3.06) * t + Math.sin(t * Math.PI) * 0.8
      : streamHeight(water, along) + 0.03;
    return [x + dx * along - dz * across, y, z + dz * along + dx * across];
  });
}

function littoral(region: RegionTerrain) {
  const [cx, , cz] = region.center;
  return strip(112, (t, side) => {
    const angle = t * Math.PI * 2;
    const cliff = 0.91;
    const edge =
      shorelineRadius(region, angle) *
      (1 + 0.018 * Math.sin(angle * 13 + region.seed));
    const shore =
      edge * (1 + cliff * (0.25 + 0.11 * Math.sin(angle * 2 + region.seed)));
    const r = shore + 8 + side * (13 + Math.cos(angle * 3) * 2.8);
    return [cx + Math.cos(angle) * r, -3.08, cz + Math.sin(angle) * r];
  });
}

const sprayVertex = `
  uniform float seconds;
  varying float opacity;
  attribute vec4 spray;
  void main() {
    float t = fract(spray.w + seconds * .36);
    opacity = sin(t*3.14159)*.59;
    vec4 view = viewMatrix * vec4(position + vec3(spray.x*t, sin(t*3.14159)*spray.y, spray.z*t),1.);
    gl_Position = projectionMatrix * view;
    gl_PointSize = clamp((80. + spray.y*18.) / -view.z, 1.4, 17.);
  }`;

function sprayGeometry(water: Watercourse, region: RegionTerrain) {
  const [dx, dz] = water.direction;
  const angle = Math.atan2(dz, dx);
  const shore =
    shorelineRadius(region, angle) *
    (1 + 0.018 * Math.sin(angle * 13 + region.seed));
  const shelf = 0.25 + 0.11 * Math.sin(angle * 2 + region.seed);
  const distance = water.reach + shore * shelf + 4.5;
  const points: number[] = [];
  const scatter: number[] = [];
  for (let i = 0; i < 80; i++) {
    const offset = (noise(i * 6 + 4) - 0.5) * water.width * 4;
    points.push(
      water.center[0] + dx * distance - dz * offset,
      -3.03,
      water.center[2] + dz * distance + dx * offset,
    );
    scatter.push(
      (noise(i * 6) - 0.5) * 17,
      1 + noise(i * 6 + 1) * 5,
      (noise(i * 6 + 2) - 0.5) * 14,
      noise(i * 6 + 3),
    );
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(points, 3));
  g.setAttribute("spray", new Float32BufferAttribute(scatter, 4));
  return g;
}

export const KingdomWater = memo(function KingdomWater({
  region,
  water,
  reduced,
  low,
}: {
  region: RegionTerrain;
  water?: Watercourse;
  reduced: boolean;
  low: boolean;
}) {
  const surfaces = useMemo(() => {
    const entries = [{ kind: 3, geometry: littoral(region) }];
    if (water) {
      entries.push({ kind: 0, geometry: poolGeometry(water) });
      if (water.waterfall) {
        entries.push({ kind: 1, geometry: waterRibbon(water, region, false) });
        entries.push({ kind: 2, geometry: waterRibbon(water, region, true) });
      }
    }
    return entries;
  }, [region, water]);
  const spray = useMemo(
    () => (water?.waterfall && !low ? sprayGeometry(water, region) : null),
    [water, region, low],
  );
  const time = useMemo(() => ({ value: 0.2 }), []);
  const materials = useMemo(
    () =>
      surfaces.map(({ kind }) => {
        const uniforms = UniformsUtils.merge([
          UniformsLib.fog,
          {
            kind: { value: kind },
            deepWater: { value: new Color(kind === 3 ? "#518c67" : "#1c7d7a") },
            clearWater: {
              value: new Color(kind === 3 ? "#83c197" : "#83d1a2"),
            },
          },
        ]);
        uniforms.seconds = time;
        return uniforms;
      }),
    [surfaces, time],
  );
  useFrame(({ camera }, dt) => {
    if (!reduced) {
      const [x, y, z] = region.center;
      const p = camera.position;
      if ((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 < 570 ** 2)
        time.value += Math.min(dt, 0.05);
    }
  });
  useEffect(
    () => () => {
      surfaces.forEach(({ geometry }) => geometry.dispose());
      spray?.dispose();
    },
    [surfaces, spray],
  );
  return (
    <group name={`kingdom-water:${region.id}`}>
      {surfaces.map(({ geometry, kind }, index) => (
        <mesh
          key={kind}
          name={["lake", "creek", "waterfall", "shoal"][kind]}
          geometry={geometry}
          raycast={noPick}
          renderOrder={kind === 3 ? 1 : 3}
        >
          <shaderMaterial
            uniforms={materials[index]}
            vertexShader={waterVertex}
            fragmentShader={waterFragment}
            fog
            side={2}
            transparent
            depthWrite={false}
          />
        </mesh>
      ))}
      {spray && (
        <points geometry={spray} raycast={noPick} renderOrder={4}>
          <shaderMaterial
            uniforms={{ seconds: time }}
            transparent
            depthWrite={false}
            vertexShader={sprayVertex}
            fragmentShader="varying float opacity; void main(){ float r=distance(gl_PointCoord,vec2(.5)); gl_FragColor=vec4(.8,.96,1.,opacity*(1.-smoothstep(.15,.5,r))); }"
          />
        </points>
      )}
    </group>
  );
});
