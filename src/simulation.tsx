import { memo, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BackSide,
  CanvasTexture,
  Color,
  DoubleSide,
  type ShaderMaterial,
} from "three";
import { noPick } from "./interaction";
import { noise, type Point3, type RegionTerrain } from "./world-layout";
import { Scenery } from "./scenery-geometry";

// Glyphs are drawn once locally. All the streams, including their changing
// characters and bright heads, are sampled together in one draw per batch.
function typeStrip() {
  const canvas = document.createElement("canvas");
  canvas.width = 16 * 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.font = "bold 23px monospace";
  Array.from("01<>#=+-{}%?:/[]").forEach((letter, i) =>
    ctx.fillText(letter, i * 32 + 16, 24),
  );
  return new CanvasTexture(canvas);
}
const vertex = `
  varying vec3 vPlace;
  varying vec3 vFace;
  varying vec2 vParam;
  void main() {
    vec4 p = modelMatrix * vec4(position,1.);
    vFace = normal;
    vPlace = p.xyz;
    vParam = uv;
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;
const functions = `
  varying vec3 vPlace;
  varying vec3 vFace;
  varying vec2 vParam;
  uniform vec3 haze;
  uniform float farFade;
  float hash(float x) {return fract(sin(x*13.47)*4378.417);}
  float grid(vec2 p) {
    vec2 fw=max(fwidth(p),vec2(.0001));
    vec2 lines = 1.-smoothstep(vec2(.01),.02+fw*.88,abs(fract(p-.5)-.5));
    lines*=1.-smoothstep(vec2(.23),vec2(.7),fw);
    return max(lines.x,lines.y);
  }
  vec3 mist(vec3 c){
    return mix(c,haze,.92*smoothstep(farFade*.25,farFade,length(vPlace-cameraPosition)));
  }
`;
const finish = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const ground =
  functions +
  `
  void main(){
    vec2 p = vPlace.xz;
    float fine = grid(p/3.);
    float major = grid(p/15.);
    vec2 relay=abs(fract(p/15.-.5)-.5);
    float crosshair=1.-smoothstep(.012,.036,length(relay));
    float glow = pow(.5+.5*cos(p.x*.08+sin(p.y*.09)*2.+vPlace.y*.35),3.);
    vec3 col = vec3(.002,.021,.017)+vec3(.001,.036,.019)*glow;
    col += vec3(.002,.14,.054)*(fine*.37+major*(.68+glow*.42)+crosshair*2.);
    gl_FragColor=vec4(mist(col),1.);
` +
  finish;
const road =
  functions +
  `
  void main(){
    float u=abs(vParam.x-.5)*2.;
    float edge = smoothstep(.91,.97,u)+.6*(1.-smoothstep(.01,.05,abs(u-.75)));
    float mark=step(u,.24)*step(.81,fract(vParam.y*1.6+u*.88));
    vec3 col=vec3(.003,.128,.071)+vec3(.064,1.3,.52)*(edge+.5*mark+.075*grid(vParam*vec2(4.,5.)));
    gl_FragColor=vec4(mist(col),1.);
` +
  finish;

export function SimulationSurface({ trail = false }: { trail?: boolean }) {
  const uniforms = useMemo(
    () => ({ haze: { value: new Color("#021e17") }, farFade: { value: 650 } }),
    [],
  );
  return (
    <shaderMaterial
      vertexShader={vertex}
      fragmentShader={trail ? road : ground}
      uniforms={uniforms}
      side={DoubleSide}
    />
  );
}

const stream =
  functions +
  `
  uniform float tick;
  uniform sampler2D letters;
  uniform bool curtain;
  void main() {
    vec2 p=curtain ? vParam*vec2(344.,136.) :
      vec2(dot(vPlace.xz,abs(vFace.zx)),vPlace.y)*vec2(.98,.72);
    float col=floor(p.x);
    float speed=.8+hash(col)*3.;
    float head=p.y+tick*speed+hash(col*87.)*35.;
    float fall=fract(head/28.);
    float strength=pow(1.-fall,2.4);
    float index=floor(16.*hash(col*23.+floor(p.y)*77.+floor(tick*1.8+col*.64)));
    float glyph=texture2D(letters, vec2((index+fract(p.x))/16.,fract(p.y))).a;
    vec3 code=vec3(.018,1.6,.33)*(.18+strength*1.5)+vec3(.73,1.,.86)*pow(1.-fall,31.);
    vec3 color=vec3(.002,.025,.02)+glyph*code+strength*vec3(.001,.085,.033);
    float alpha=1.;
    if (curtain) {
      float latitude=abs(vParam.y-.5);
      // Separate the distant trails from the bright walkable grid. Keep
      // bright falling heads near the horizon and softer tails underfoot.
      float overhead=smoothstep(.04,.31,latitude);
      float ink=glyph*(.34+.42*strength)*(1.-.24*overhead);
      float veil=.18+.22*overhead;
      alpha = veil + ink*(1.-smoothstep(.38,.5,latitude));
      color=mix(vec3(.001,.009,.006),color,ink/alpha);
    } else {
      vec2 trim=abs(fract(vParam-.5)-.5);
      color=mix(color,vec3(.011,.09,.056),abs(vFace.y));
      color+=vec3(.008,.44,.16)*(1.-smoothstep(.004,.032,min(trim.x,trim.y)));
      color=mist(color);
    }
    gl_FragColor=vec4(color,alpha);
` +
  finish;

export const CodeDistrict = memo(function CodeDistrict({
  region,
  spots,
  reduced,
  low,
}: {
  region: RegionTerrain;
  spots: Point3[];
  reduced: boolean;
  low: boolean;
}) {
  const geometry = useMemo(() => {
    const city = new Scenery(),
      placed: Point3[] = [];
    for (const p of spots) {
      if (placed.some((q) => Math.hypot(p[0] - q[0], p[2] - q[2]) < 10))
        continue;
      placed.push(p);
      const n = placed.length;
      const h = 4 + noise(n * 57 + region.seed) * 12;
      const [x, y, z] = p;
      city.box("#ffffff", [x, y + h / 2 - 1, z], [3, h + 2, 3]);
      for (const s of [-1, 1]) {
        const b = h * (s === 1 ? 0.71 : 0.43);
        city.box(
          "#ffffff",
          [x + s * 2.35, y + b / 2 - 1, z - s * 0.83],
          [1.38, b + 2, 1.76],
        );
      }
      if (n >= (low ? 12 : 23)) break;
    }
    return city.finish();
  }, [spots, region, low]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} name="simulation:terminals" castShadow>
      <StreamMaterial reduced={reduced} sky={false} />
    </mesh>
  );
});

// A single vault shared across the route. Translation and orbit radius
// never change its apparent scale. Terrain depth always wins.
const skyVertex = `
  varying vec3 vPlace;
  varying vec3 vFace;
  varying vec2 vParam;
  void main(){
    vFace=normal;
    vPlace=position;
    vParam=vec2(1.-uv.x,uv.y);
    gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
  }
`;
function StreamMaterial({ sky, reduced }: { sky: boolean; reduced: boolean }) {
  const uniforms = useMemo(
    () => ({
      tick: { value: 0 },
      letters: { value: typeStrip() },
      haze: { value: new Color("#021e17") },
      farFade: { value: 340 },
      curtain: { value: sky },
    }),
    [sky],
  );
  useEffect(() => () => uniforms.letters.value.dispose(), [uniforms]);
  const ref = useRef<ShaderMaterial>(null);
  useFrame(({ clock }) => {
    if (ref.current)
      ref.current.uniforms.tick.value = reduced ? 0 : clock.elapsedTime;
  });
  return (
    <shaderMaterial
      ref={ref}
      vertexShader={sky ? skyVertex : vertex}
      fragmentShader={stream}
      uniforms={uniforms}
      transparent={sky}
      depthWrite={!sky}
      side={sky ? BackSide : 0}
    />
  );
}
export function CodeSky({ reduced }: { reduced: boolean }) {
  return (
    <mesh
      name="simulation:code-rain"
      frustumCulled={false}
      renderOrder={-90}
      raycast={noPick}
    >
      <sphereGeometry args={[1, 96, 48]} />
      <StreamMaterial sky reduced={reduced} />
    </mesh>
  );
}
