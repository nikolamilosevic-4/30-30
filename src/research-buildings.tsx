import { memo, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CanvasTexture, SRGBColorSpace, type Mesh } from "three";
import { RockFoundation } from "./landscape";
import { noPick } from "./interaction";
import { hubArchitecture } from "./hub-architecture";
import type { ResearchOutpostSite } from "./research-layout";

// Shared in-world enamel sign. The plate follows the camera so the same
// lettering reads correctly from both ends of a bridge and on touchscreens.
function makeSign() {
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  const text = "Research and Quiz Hub";
  const font = '500 102px "Segoe UI", Arial, sans-serif';
  g.font = font;
  const left = 218;
  c.width = Math.ceil(left + g.measureText(text).width + 76);
  c.height = 210;
  // Draw at the measured width so neither the text nor the book is stretched.
  const w = c.width;
  g.beginPath();
  g.roundRect(11, 10, w - 22, 185, 39);
  g.shadowColor = "rgba(1,9,18,.5)";
  g.shadowBlur = 7;
  g.shadowOffsetY = 6;
  g.fillStyle = "#10253d";
  g.fill();
  g.shadowColor = "transparent";
  const brass = g.createLinearGradient(0, 0, w, 185);
  for (const [stop, tint] of [[0, "#bd8d49"], [.23, "#ffe6a5"], [.48, "#d0a160"], [.77, "#f5d894"], [1, "#b88745"]] as const)
    brass.addColorStop(stop, tint);
  g.strokeStyle = brass;
  g.lineWidth = 8;
  g.stroke();
  g.lineWidth = 2;
  g.strokeStyle = "#f8dfa06b";
  g.beginPath();
  g.roundRect(22, 21, w - 44, 163, 29);
  g.stroke();
  g.fillStyle = "#f4ce79";
  for (const side of [-1, 1]) {
    g.save();
    g.translate(117, 102);
    g.scale(side, 1);
    g.beginPath();
    g.moveTo(4, -30);
    g.quadraticCurveTo(25, -44, 53, -41);
    g.lineTo(53, 27);
    g.quadraticCurveTo(26, 24, 4, 38);
    g.fill();
    g.beginPath();
    g.moveTo(62, -31);
    g.lineTo(62, 36);
    g.quadraticCurveTo(33, 33, 4, 46);
    g.strokeStyle = "#f4ce79";
    g.lineWidth = 5;
    g.stroke();
    g.restore();
  }
  g.font = font;
  g.fillStyle = "#fff4d9";
  const metrics = g.measureText(text);
  g.fillText(text, left, 102 + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2);
  const texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export const ResearchBuilding = memo(function ResearchBuilding({
  site,
  order,
  district = 0,
  percent,
  reduced,
}: {
  site: ResearchOutpostSite;
  order: number;
  district?: number;
  percent: number;
  reduced: boolean;
}) {
  const sign = useRef<Mesh>(null),
    gauge = useRef<Mesh>(null);
  const before = useRef(percent),
    pulse = useRef(0);
  const plate = useMemo(makeSign, []);
  const structure = useMemo(
    () => hubArchitecture(order, district),
    [order, district],
  );
  useEffect(
    () => () => {
      structure.stone.dispose();
      structure.light.dispose();
    },
    [structure],
  );
  useEffect(() => () => plate.dispose(), [plate]);
  useFrame(({ camera }, dt) => {
    if (sign.current) {
      sign.current.quaternion.copy(camera.quaternion);
      // The shallow face sits just in front of both supports at every azimuth.
      sign.current.position.set(0, 0, 4).applyQuaternion(camera.quaternion);
      sign.current.position.y += 18.15;
    }
    if (before.current !== percent) {
      before.current = percent;
      pulse.current = 1;
    }
    pulse.current = Math.max(0, pulse.current - dt);
    gauge.current?.scale.setScalar(
      reduced ? 1 : 1 + 0.08 * pulse.current * Math.sin(pulse.current * 10),
    );
  });
  const floating = order === 7 || order === 9 || order === 10;
  return (
    <group
      name={`research-outpost:${site.id}`}
      position={site.center}
      userData={{ researchOutpostId: site.id, lectureId: site.lectureId }}
    >
      <group rotation-y={site.rotation}>
        {!floating && (
          <RockFoundation height={site.center[1]} radius={17.2} order={order} />
        )}
        <mesh geometry={structure.stone} castShadow receiveShadow>
          <meshStandardMaterial
            vertexColors
            roughness={0.71}
            metalness={order === 7 ? 0.38 : 0.08}
          />
        </mesh>
        <mesh geometry={structure.light}>
          <meshStandardMaterial
            vertexColors
            emissive={structure.accent}
            emissiveIntensity={0.67}
          />
        </mesh>
        <mesh
          position={[0, 0.22, 12]}
          rotation-x={-Math.PI / 2}
          raycast={noPick}
        >
          <ringGeometry args={[2.23, 2.52, 56]} />
          <meshStandardMaterial color="#b4a47f" />
        </mesh>
        {percent > 0 && (
          <mesh
            ref={gauge}
            position={[0, 0.24, 12]}
            rotation-x={-Math.PI / 2}
            raycast={noPick}
          >
            <ringGeometry
              args={[2.17, 2.57, 56, 1, 0, (Math.PI * 2 * percent) / 100]}
            />
            <meshBasicMaterial
              color={percent === 100 ? "#7affc3" : structure.accent}
            />
          </mesh>
        )}
      </group>
      <mesh ref={sign} name="Research and Quiz Hub" position={[0, 18.05, 0]}>
        <planeGeometry args={[21.5, 21.5 * plate.image.height / plate.image.width]} />
        <meshBasicMaterial map={plate} alphaTest={0.5} toneMapped={false} />
      </mesh>
    </group>
  );
});
