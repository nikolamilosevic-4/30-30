import { useMemo } from "react";
import { BackSide, Color, type MeshStandardMaterial } from "three";
import { noPick } from "./interaction";
import { artFor } from "./art-direction";

// A camera-centred vault drawn at infinity avoids clipping on the upper
// mountain terraces and at subject-overview distances.
const vertex = `
  varying vec3 ray;
  void main(){
    ray=position;
    gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*ray,1.)).xyww;
  }
`;
const fragment = `
  varying vec3 ray;
  uniform vec3 horizon;
  uniform vec3 top;
  uniform vec3 floorTint;
  uniform float kind;
  float noise2(vec2 p){
    vec2 i=floor(p),f=fract(p);
    vec4 n=dot(i,vec2(1.,57.))+vec4(0.,1.,57.,58.);
    n=fract(sin(n)*4242.42);
    f=f*f*(3.-2.*f);
    return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
  }
  float mottle(vec2 p){
    return .58*noise2(p)+.26*noise2(2.1*p)+.11*noise2(4.35*p)+.05*noise2(8.7*p);
  }
  void main(){
    vec3 dir=normalize(ray);
    vec3 sky=mix(horizon,dir.y>0.?top:floorTint,smoothstep(0.,.85,abs(dir.y)));
    vec2 p=dir.xz/(abs(dir.y)+.11);
    if(kind==1.){
      p=p*31.+vec2(cameraPosition.x,cameraPosition.z)*.18;
      vec2 fw=max(fwidth(p),vec2(.0001));
      vec2 mesh=(1.-smoothstep(vec2(.003),fw,abs(fract(p-.5)-.5)))*(1.-smoothstep(vec2(.1),vec2(.7),fw));
      sky+=max(mesh.x,mesh.y)*vec3(.001,.12,.038);
    }else if(kind==2.){
      vec2 v=dir.xy*6.+dir.z*vec2(3.,7.);
      float n=mottle(v+2.*mottle(v*1.3));
      float filaments=pow(abs(sin(n*15.)),8.);
      sky=mix(sky,vec3(.55,.029,.15),.53*n+.13*filaments);
      sky+=vec3(.4,.13,.055)*smoothstep(.42,.91,n);
    }else{
      float sun=max(dot(dir,normalize(vec3(-.57,.32,-1.))),0.);
      float clouds=smoothstep(.32,.85,mottle(p*vec2(1.7,3.8)));
      sky=mix(sky,vec3(1.,.945,.84),clouds*(dir.y<0.?.72:.43));
      sky+=vec3(.95,.63,.24)*(.47*pow(sun,9.)+pow(sun,220.));
      if(kind==4.){
        float horizonLine=mottle(normalize(dir.xz+vec2(.0001))*13.)*.31;
        float ridge=smoothstep(horizonLine-.007,horizonLine,dir.y);
        float ice=smoothstep(.04,.18,dir.y+.04*mottle(p*7.));
        vec3 range=mix(vec3(.39,.55,.72),vec3(.94,.97,1.),ice);
        sky=mix(sky,range,(1.-ridge)*smoothstep(-.17,.01,dir.y)*.86);
      }
    }
    gl_FragColor=vec4(sky,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const vaults = [
  ["#03110c", "#010907"],
  ["#ffbdc5", "#8a1846"],
  ["#79bfd5", "#deb579"],
  ["#2464ad", "#7ca3c7"],
  ["#2f6d88", "#446587"],
];
export function WorldAtmosphere({ order }: { order: number }) {
  const uniforms = useMemo(() => {
    const [high, low] = vaults[order - 1];
    return {
      horizon: { value: new Color(artFor(order).sky) },
      top: { value: new Color(high) },
      floorTint: { value: new Color(low) },
      kind: { value: order },
    };
  }, [order]);
  return (
    <mesh
      frustumCulled={false}
      renderOrder={-100}
      raycast={noPick}
      name="world-vault"
    >
      <sphereGeometry args={[1, 24, 16]} />
      <shaderMaterial
        vertexShader={vertex}
        fragmentShader={fragment}
        uniforms={uniforms}
        side={BackSide}
        depthWrite={false}
      />
    </mesh>
  );
}

type Modify = MeshStandardMaterial["onBeforeCompile"];
// The terrain's existing UVs follow metres across the mesh. Keep its lighting,
// vertex colours and shadows while varying the surface at close range.
const tissue: Modify = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <color_fragment>",
    `
    #include <color_fragment>
    vec2 foldUV=vUv*15.;
    float groove=foldUV.x*.39+1.6*cos(foldUV.y*.27)+.75*cos(foldUV.x*.17+foldUV.y*.31);
    float capillary=sin(groove+cos(foldUV.y*1.34+.5*cos(foldUV.x*1.8))*.16);
    float edge=pow(.5+.5*capillary,18.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.012,.08),edge*.64);
    diffuseColor.rgb+=vec3(.18,.062,.03)*pow(.5-.5*sin(groove+.58),4.);
  `,
  );
};
const paving: Modify = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <color_fragment>",
    `
    #include <color_fragment>
    vec2 p=vUv*15./3.5;
    vec2 gap=1.-smoothstep(vec2(.004),.012+fwidth(p),abs(fract(p-.5)-.5));
    float joints=max(gap.x,gap.y)*(1.-smoothstep(.15,.55,length(fwidth(p))));
    diffuseColor.rgb*=1.-.39*joints-.07*mod(floor(p.x)+floor(p.y),2.);
  `,
  );
};
const uvDefines = { USE_UV: "" };
export function DistrictSurface({ organic }: { organic: boolean }) {
  return (
    <meshStandardMaterial
      defines={uvDefines}
      onBeforeCompile={organic ? tissue : paving}
      vertexColors
      side={2}
      roughness={organic ? 0.54 : 0.87}
    />
  );
}
