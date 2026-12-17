import { memo, useMemo } from "react";
import type { BufferGeometry } from "three";
import { StoneMaterial } from "./art-direction";
import { type LandscapeField, surfaceHeight } from "./landscape";
import { habitatFor } from "./kingdom-habitats";
import { KingdomPlants, plantSites } from "./kingdom-plants";
import { KingdomWater } from "./kingdom-water";
import { KingdomWildlife, wildlifeSites } from "./kingdom-fauna";
import type { RegionTerrain } from "./world-layout";

export const KingdomTerrain = memo(function KingdomTerrain({
  region,
  field,
  geometry,
  low,
  reduced,
}: {
  region: RegionTerrain;
  field: LandscapeField;
  geometry: BufferGeometry;
  low: boolean;
  reduced: boolean;
}) {
  const surface = useMemo(
    () => (x: number, z: number) => surfaceHeight(geometry, region, x, z),
    [geometry, region],
  );
  const plants = useMemo(
    () => plantSites(region, surface, field.clearance, field.water, low),
    [region, surface, field, low],
  );
  const wildlife = useMemo(
    () => wildlifeSites(region, surface, field.clearance, plants, field.water),
    [region, surface, field, plants],
  );
  return (
    <group name={`habitat:${habitatFor(region)!.name}`}>
      <mesh geometry={geometry} receiveShadow castShadow={!low}>
        <StoneMaterial vertexColors bumpScale={0.34} side={2} />
      </mesh>
      <KingdomPlants plants={plants} low={low} center={region.center} />
      <KingdomWildlife
        wildlife={wildlife}
        surface={surface}
        low={low}
        reduced={reduced}
      />
      <KingdomWater
        region={region}
        water={field.water}
        low={low}
        reduced={reduced}
      />
    </group>
  );
});
