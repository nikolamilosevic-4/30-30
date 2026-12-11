import { useEffect, useMemo, type RefObject } from "react";
import { assetUrl } from "./asset-url";
import { useTexture } from "@react-three/drei";
import { Mesh, Object3D, RepeatWrapping, SRGBColorSpace } from "three";
import type { ThreeElements } from "@react-three/fiber";

// Five authored material/lighting families. These never affect curriculum data.
export const ART = [
  {
    ground: "#6e8055",
    meadow: "#9ba578",
    rock: "#817e6c",
    stone: "#c2bb9d",
    roof: "#375d64",
    foliage: "#345e46",
    leaf: "#769664",
    sky: "#b3c6c6",
    sea: "#315d66",
    sun: "#ffe2ac",
    accent: "#d8b77c",
  },
  {
    ground: "#536c60",
    meadow: "#85958a",
    rock: "#626e74",
    stone: "#b6b9b1",
    roof: "#415e72",
    foliage: "#294c49",
    leaf: "#607f72",
    sky: "#91a7af",
    sea: "#314d60",
    sun: "#f5dab5",
    accent: "#c2b7ed",
  },
  {
    ground: "#567047",
    meadow: "#9ca774",
    rock: "#767c61",
    stone: "#b8b08d",
    roof: "#596b47",
    foliage: "#294c35",
    leaf: "#75975b",
    sky: "#a9b8a5",
    sea: "#3f655c",
    sun: "#ffe1a3",
    accent: "#d8ca8f",
  },
  {
    ground: "#7d8b7b",
    meadow: "#c6cfc3",
    rock: "#7a858b",
    stone: "#c9ccc4",
    roof: "#3b576b",
    foliage: "#3f5d58",
    leaf: "#84988a",
    sky: "#b5c5ce",
    sea: "#3b566c",
    sun: "#fff0d4",
    accent: "#b6d8ec",
  },
  {
    ground: "#b8996a",
    meadow: "#d3bd8f",
    rock: "#986e4e",
    stone: "#d1b78b",
    roof: "#87684e",
    foliage: "#536548",
    leaf: "#8f9b66",
    sky: "#d5bfa2",
    sea: "#427072",
    sun: "#ffd39a",
    accent: "#e4bc73",
  },
] as const;
export type ArtTheme = (typeof ART)[number];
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
  return ART[Math.max(0, Math.min(4, order - 1))];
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
