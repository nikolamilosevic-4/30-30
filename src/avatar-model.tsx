import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Mesh } from "three";
import { buildAvatarFigure } from "./avatar-sculpt";

/** The studio, profile preview and world all render this same sculpt. */
export function AvatarModel({
  avatarId,
  flying = false,
  walking = false,
  jumping = false,
  reduced = false,
}: {
  avatarId: string;
  flying?: boolean;
  walking?: boolean;
  jumping?: boolean;
  reduced?: boolean;
}) {
  const figure = useMemo(() => buildAvatarFigure(avatarId), [avatarId]);
  const arms = useMemo(
    () => [-1, 1].map((s) => figure.getObjectByName(`arm:${s}`)),
    [figure],
  );
  const legs = useMemo(
    () => [-1, 1].map((s) => figure.getObjectByName(`leg:${s}`)),
    [figure],
  );
  useEffect(
    () => () => {
      figure.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) =>
            m.dispose(),
          );
        }
      });
    },
    [figure],
  );
  useFrame(({ clock }, dt) => {
    const stride =
      reduced || !walking || jumping
        ? 0
        : Math.sin(clock.elapsedTime * 9) * 0.38;
    legs.forEach((leg, i) => {
      if (leg)
        leg.rotation.x +=
          ((jumping ? -0.28 : i ? stride : -stride) - leg.rotation.x) *
          (reduced ? 1 : 1 - Math.exp(-dt * 14));
    });
    arms.forEach((arm, i) => {
      if (!arm) return;
      const sign = i ? -1 : 1;
      const target =
        sign *
        ((flying || jumping ? -0.32 : 0.08) +
          (reduced ? 0 : Math.sin(clock.elapsedTime * 2.2) * 0.025));
      arm.rotation.z +=
        (target - arm.rotation.z) * (reduced ? 1 : 1 - Math.exp(-dt * 9));
      arm.rotation.x +=
        ((i ? -stride : stride) * 0.35 - arm.rotation.x) *
        (reduced ? 1 : 1 - Math.exp(-dt * 12));
    });
  });
  return <primitive object={figure} />;
}
