import { memo, useMemo, useEffect } from "react";
import {
  BoxGeometry,
  TorusGeometry,
  CylinderGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Color,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Point3, TerritoryTerrain, WorldLayout } from "./world-layout";

// Architectural metaphors only. Curriculum destinations are generated elsewhere.
export const CognitiveArchitecture = memo(function CognitiveArchitecture({
  motif,
  accent,
  stone = "#d2dbe2",
  position = [0, 0, 0],
  scale = 1,
}: {
  motif: number;
  accent: string;
  stone?: string;
  position?: Point3;
  scale?: number;
}) {
  const geometries = useMemo(() => {
    const masonry: BufferGeometry[] = [],
      metal: BufferGeometry[] = [],
      lights: BufferGeometry[] = [];
    const box = (
      list: BufferGeometry[],
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      a = 0,
    ) => list.push(new BoxGeometry(w, h, d).rotateY(a).translate(x, y, z));
    const ring = (
      list: BufferGeometry[],
      radius: number,
      x: number,
      y: number,
      z: number,
      a = 0,
    ) =>
      list.push(
        new TorusGeometry(radius, 0.4, 6, 40).rotateY(a).translate(x, y, z),
      );
    box(masonry, 0, 0.6, 0, 22, 1.2, 20);
    if (motif === 0) {
      // Optical observatory: coaxial apertures, viewing wings, instrument pier.
      for (let i = 0; i < 3; i++)
        ring(i === 1 ? lights : metal, 6 - i * 0.7, 0, 12, i * 3 - 3);
      box(masonry, 0, 4, 0, 3, 8, 3);
      for (const x of [-8, 8]) {
        box(masonry, x, 4, -2, 4, 7, 12);
        box(lights, x, 7, 4.1, 3, 1, 0.1);
      }
    } else if (motif === 1) {
      // Attention network: offset signal towers and connecting elevated galleries.
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * 4,
          z = Math.sin(i * 1.8) * 4,
          h = 8 + (i % 3) * 4;
        box(masonry, x, h / 2, z, 2.4, h, 2.4);
        ring(lights, 1.6, x, h + 1, z);
        if (i < 4) box(metal, x + 2, 6, 0, 5, 0.5, 3);
      }
    } else if (motif === 2) {
      // Memory archive: layered repositories and a recessed central reading court.
      for (const x of [-7, 7])
        for (let y = 2; y <= 14; y += 3) {
          box(masonry, x, y, -2, 6, 2.4, 14);
          box(metal, x, y + 1.3, -2, 7, 0.3, 15);
          for (let z = -7; z <= 3; z += 2)
            box(lights, x + (x < 0 ? 3.05 : -3.05), y, z, 0.1, 1.6, 0.8);
        }
      box(masonry, 0, 12, -6, 10, 4, 4);
    } else if (motif === 3) {
      // Two visual streams: parallel elevated channels and independent portals.
      for (const x of [-6, 6]) {
        box(metal, x, 10, 0, 4, 0.7, 20);
        for (const z of [-8, 0, 8]) {
          box(masonry, x, 5, z, 1.5, 10, 1.5);
          ring(lights, 3, x, 13, z);
        }
      }
      box(masonry, 0, 2, 0, 19, 2, 4);
    } else if (motif === 4) {
      // Motor-control pavilion: cantilevered motion frames and articulated hubs.
      for (let i = 0; i < 3; i++) {
        const a = i * 0.38;
        box(masonry, -6 + i * 5, 5 + i * 3, 0, 2, 10 + i * 6, 2);
        box(metal, 0, 10 + i * 3, 0, 20 - i * 3, 0.8, 5, a);
        ring(lights, 3.5, -6 + i * 5, 13 + i * 3, 0, a);
      }
    } else {
      // Social forum: a shared amphitheatre and facing open colonnades.
      for (let i = 0; i < 11; i++) {
        const a = Math.PI * 0.12 + i * Math.PI * 0.076,
          x = Math.cos(a) * 10,
          z = -Math.sin(a) * 10;
        masonry.push(new CylinderGeometry(0.65, 0.9, 12, 8).translate(x, 6, z));
        box(metal, x, 12.5, z, 3.6, 0.7, 2.8, -a);
      }
      for (let i = 0; i < 3; i++)
        ring(i === 2 ? lights : metal, 3 + i * 1.5, 0, 8, -5);
      box(masonry, 0, 2, 2, 14, 2, 5);
    }
    return [masonry, metal, lights].map((parts) => {
      const merged = mergeGeometries(parts);
      parts.forEach((g) => g.dispose());
      return merged;
    });
  }, [motif]);
  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries]);
  return (
    <group
      position={position}
      scale={scale}
      name={`cognitive-architecture:${motif}`}
    >
      {geometries.map((g, i) => (
        <mesh key={i} geometry={g} castShadow={i < 2} receiveShadow>
          <meshStandardMaterial
            color={i === 0 ? stone : i === 1 ? "#3d5267" : accent}
            roughness={i === 0 ? 0.76 : 0.35}
            metalness={i === 0 ? 0.15 : 0.6}
            emissive={i === 2 ? accent : "#000000"}
            emissiveIntensity={i === 2 ? 0.65 : 0}
          />
        </mesh>
      ))}
    </group>
  );
});

export const FacultyLandmass = memo(function FacultyLandmass({
  faculty,
  layout,
}: {
  faculty: TerritoryTerrain;
  layout: WorldLayout;
}) {
  const geometry = useMemo(() => {
    const members = layout.regions.filter(r => faculty.regionIndices.includes(r.index));
    // Bedrock continues below the walkable terraces, descending into haze.
    // Use all neighbours to cap its height at the saddle between faculties.
    const positions:number[]=[], colors:number[]=[], uv:number[]=[], indices:number[]=[];
    const {minX,maxX,minZ,maxZ}=faculty.bounds;
    const apron=faculty.index===0?460:870;
    const nx=Math.ceil((maxX-minX+apron*2)/12), nz=Math.ceil((maxZ-minZ+apron*2)/12);
    const granite=new Color("#61748a"),snow=new Color("#dfefff"),tint=new Color();
    for(let z=0;z<=nz;z++)for(let x=0;x<=nx;x++){
      const px=minX-apron+x*12, pz=minZ-apron+z*12;
      let height=-1200, ceiling=Infinity;
      for(const r of members){
        const d=Math.hypot(px-r.center[0],pz-r.center[2]);
        height=Math.max(height,r.center[1]-18-Math.max(0,d-r.radius*.84)*.89);
      }
      for(const r of layout.regions){
        const dz=pz-r.center[2], d=Math.hypot(px-r.center[0],dz);
        ceiling=Math.min(ceiling,r.center[1]-10-.235*dz+Math.max(0,d-r.radius)*.61);
      }
      const fold=px*.033+Math.cos(pz*.013)*1.8;
      const ridge=Math.abs(Math.sin(fold+pz*.017))-.77+.43*Math.cos(px*.089-pz*.076)
        +.28*Math.cos(fold*1.7+pz*.105)+.19*Math.sin(px*587+pz*19);
      height=Math.min(ceiling-.5*faculty.index,height+ridge*28);
      positions.push(px,height,pz); uv.push(px/25,pz/25);
      tint.copy(granite).lerp(snow,Math.min(.98,Math.max(0,(height+ridge*77-228)/241)))
        .multiplyScalar(.87+ridge*.16);
      colors.push(tint.r,tint.g,tint.b);
      if(x && z){
        const d=z*(nx+1)+x, c=d-1, b=d-(nx+1), a=b-1;
        indices.push(a,c,b,b,c,d);
      }
    }
    const g = new BufferGeometry();
    g.setIndex(indices);
    g.setAttribute('position',new Float32BufferAttribute(positions,3));
    g.setAttribute('color',new Float32BufferAttribute(colors,3));
    g.setAttribute('uv',new Float32BufferAttribute(uv,2));
    g.computeVertexNormals(); return g;
  }, [faculty, layout]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh
      name={`faculty-continent:${faculty.id}`}
      userData={{ facultyId: faculty.id }}
      geometry={geometry}
      receiveShadow
    >
      <meshStandardMaterial vertexColors roughness={0.96} side={2} onBeforeCompile={footHaze} />
    </mesh>
  );
});

// The lowest faces of the massif disappear into a bank of cloud. Unlike
// distance fog this also softens the foothills in the course-wide view.
const footHaze: import("three").MeshStandardMaterial["onBeforeCompile"] = shader => {
  shader.vertexShader = "varying float elevation;\n"+shader.vertexShader.replace(
    "#include <begin_vertex>", "#include <begin_vertex>\n elevation=position.y;");
  shader.fragmentShader = "varying float elevation;\n"+shader.fragmentShader.replace(
    "#include <opaque_fragment>", `
      outgoingLight=mix(vec3(.47,.63,.79),outgoingLight,smoothstep(-143.,109.,elevation));
      #include <opaque_fragment>
    `);
};
