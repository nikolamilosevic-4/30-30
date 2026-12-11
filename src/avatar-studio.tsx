import { Canvas, useThree } from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
} from "@react-three/drei";
import { useEffect } from "react";
import { AvatarModel } from "./avatar-model";
import { avatarFor } from "./avatars";

export const PORTRAIT_BACKGROUNDS: Record<string, string> = {
  gym: "#a7c7c2",
  "wizard-male": "#b5b0d1",
  knight: "#b7c8d6",
  "surfer-male": "#bdd9d1",
  "astronaut-male": "#b3c9d6",
  "surfer-female": "#e5bfbc",
  "wizard-female": "#b8cec1",
  princess: "#c9badd",
  painter: "#d8c6b2",
  "astronaut-female": "#bfc9df",
};
function StudioCamera({ avatarId }: { avatarId: string }) {
  const { camera, gl, scene } = useThree();
  useEffect(() => {
    const wizard = avatarFor(avatarId).kind === "wizard";
    camera.position.set(3.35, 3.05, wizard ? 8.6 : 7.7);
    camera.lookAt(0, wizard ? 1.77 : 1.47, 0);
    camera.updateProjectionMatrix();
    // DOM diagnostics are also used by the repeatable portrait renderer.
    const node = gl.domElement;
    node.dataset.avatarId = avatarId;
    const ready = requestAnimationFrame(() => {
      gl.render(scene, camera);
      node.dataset.portraitReady = "true";
    });
    return () => {
      cancelAnimationFrame(ready);
      delete node.dataset.portraitReady;
    };
  }, [avatarId, camera, gl, scene]);
  return null;
}
/** A product-photography stage for the SAME miniature used by the world traveler. */
export function AvatarStudio({
  avatarId,
  interactive = false,
}: {
  avatarId: string;
  interactive?: boolean;
}) {
  const background = PORTRAIT_BACKGROUNDS[avatarFor(avatarId).id];
  return (
    <Canvas
      shadows
      dpr={1.5}
      camera={{ position: [3.35, 3.05, 7.7], fov: 31, near: 0.1, far: 50 }}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
      aria-label={`3D avatar preview: ${avatarId}`}
    >
      <color attach="background" args={[background]} />
      <StudioCamera avatarId={avatarId} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[-3, 7, 5]} intensity={3.5} color="#fff3e7" />
      <directionalLight position={[4, 3, -4]} intensity={2.2} color="#e0edff" />
      <Environment resolution={128} frames={1}>
        <Lightformer
          position={[-3, 4, 4]}
          rotation={[0, Math.PI / 4, 0]}
          scale={[4, 5, 1]}
          intensity={2.5}
        />
        <Lightformer
          position={[4, 2, 1]}
          rotation={[0, -Math.PI / 3, 0]}
          scale={[2, 4, 1]}
          intensity={1.4}
        />
        <Lightformer
          position={[0, 5, -3]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[4, 3, 1]}
          intensity={3}
        />
      </Environment>
      <AvatarModel avatarId={avatarId} reduced={!interactive} />
      <ContactShadows
        opacity={0.35}
        scale={9}
        blur={2.4}
        far={4}
        resolution={256}
        color="#445167"
        frames={interactive ? Infinity : 2}
        position={[0, 0, 0]}
      />
      {interactive && (
        <OrbitControls
          target={[0, avatarFor(avatarId).kind === "wizard" ? 1.77 : 1.47, 0]}
          enableZoom={false}
          enablePan={false}
          minPolarAngle={Math.PI / 3}
          maxPolarAngle={Math.PI / 2.1}
          autoRotate
          autoRotateSpeed={0.65}
        />
      )}
    </Canvas>
  );
}
