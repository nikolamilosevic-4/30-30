import { useEffect, useMemo, type RefObject } from "react";
import { assetUrl } from "./asset-url";
import { campusArtOrder } from "./campus-design";
import { useTexture } from "@react-three/drei";
import { Mesh, Object3D, RepeatWrapping, SRGBColorSpace } from "three";
import type { ThreeElements } from "@react-three/fiber";

// The shared course ring keeps its original daylight, including when both
// programming courses are selected.
const harbor = {
  sky: "#b3c6c6", sea: "#315d66", sun: "#ffe2ac",
};
// Authored material and lighting families independent of the curriculum.
export const ART = [
  {
    ground: "#092921",
    meadow: "#165749",
    rock: "#051917",
    stone: "#28443e",
    roof: "#0f241e",
    foliage: "#20ac56",
    leaf: "#55ed88",
    sky: "#021e17",
    sea: "#041915",
    sun: "#a9ffd6",
    accent: "#34ff98",
  },
  {
    ground: "#b65473",
    meadow: "#eb929c",
    rock: "#823458",
    stone: "#f9c5b6",
    roof: "#8c315d",
    foliage: "#a13766",
    leaf: "#ffa492",
    sky: "#ff9db7",
    sea: "#99395e",
    sun: "#ffd1c2",
    accent: "#ffcad9",
  },
  {
    ground: "#939357",
    meadow: "#e5ba76",
    rock: "#ac7752",
    stone: "#e5c99c",
    roof: "#9c4430",
    foliage: "#294c35",
    leaf: "#75975b",
    sky: "#ffdda4",
    sea: "#267878",
    sun: "#ffe1a3",
    accent: "#d8ca8f",
  },
  {
    ground: "#577e68",
    meadow: "#9dac77",
    rock: "#617286",
    stone: "#d8cbac",
    roof: "#983f30",
    foliage: "#3f5d58",
    leaf: "#84988a",
    sky: "#bcdcf6",
    sea: "#7b98bc",
    sun: "#fff0d4",
    accent: "#b6d8ec",
  },
  {
    ground: "#af9679",
    meadow: "#d9c792",
    rock: "#294252",
    stone: "#f5d399",
    roof: "#184858",
    foliage: "#536548",
    leaf: "#8f9b66",
    sky: "#bfe0d8",
    sea: "#173344",
    sun: "#ffd39a",
    accent: "#e4bc73",
  },
  {
    ground: "#667b58",
    meadow: "#b3b58a",
    rock: "#80685c",
    stone: "#d7c6a9",
    roof: "#955540",
    foliage: "#31574c",
    leaf: "#87a078",
    sky: "#bad8da",
    sea: "#438f8a",
    sun: "#ffe3af",
    accent: "#f5b69c",
  },
  {
    ground: "#627d95",
    meadow: "#96aeb9",
    rock: "#33475d",
    stone: "#8da2b0",
    roof: "#506177",
    foliage: "#425e66",
    leaf: "#82a6a4",
    sky: "#40596f",
    sea: "#263f59",
    sun: "#daedff",
    accent: "#9ce5e4",
  },
  {
    ground: "#729c74",
    meadow: "#d8cb83",
    rock: "#755e6c",
    stone: "#cfad83",
    roof: "#76608a",
    foliage: "#486e65",
    leaf: "#9db769",
    sky: "#d0dbd9",
    sea: "#397f8a",
    sun: "#ffe2b4",
    accent: "#f6c780",
  },
  {
    ground: "#8ca491",
    meadow: "#bdcdb0",
    rock: "#5c7776",
    stone: "#d1c9b8",
    roof: "#526d71",
    foliage: "#416f52",
    leaf: "#83a979",
    sky: "#a9c7cd",
    sea: "#346d77",
    sun: "#fff1d2",
    accent: "#8de4ca",
  },
] as const;
export type ArtTheme = (typeof ART)[number];
const hubArt = { ...ART[0], ...harbor };
// Cached geometry outlives scene mounts; per-mount materials must still be freed.
export function useMaterialCleanup(ref: RefObject<Object3D | null>) {
  useEffect(() => {
    const root = ref.current;
    return () =>
      root?.traverse((object) => {
        if (object instanceof Mesh)
          for (const material of Array.isArray(object.material)
            ? object.material
            : [object.material])
            material.dispose();
      });
  }, [ref]);
}
export function artFor(order: number) {
  if (order === 0) return hubArt;
  // CS MATLAB uses the FBN art family. The eighth palette belongs to World 9.
  if (order === 9) return ART[7];
  if (order === campusArtOrder) return ART[8];
  return ART[Math.max(0, Math.min(7, order - 1))];
}

export function StoneMaterial(props: ThreeElements["meshStandardMaterial"]) {
  const source = useTexture(assetUrl("materials/weathered-limestone.png"));
  const texture = useMemo(() => {
    const t = source;
    if (t.wrapS !== RepeatWrapping || t.colorSpace !== SRGBColorSpace) {
      t.wrapS = t.wrapT = RepeatWrapping;
      t.colorSpace = SRGBColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
    }
    return t;
  }, [source]);
  return (
    <meshStandardMaterial
      map={texture}
      bumpMap={texture}
      bumpScale={0.16}
      roughness={0.91}
      {...props}
    />
  );
}
