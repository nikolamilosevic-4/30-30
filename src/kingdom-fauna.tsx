import { memo, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import {
  CircleGeometry,
  Group,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Vector3,
} from "three";
import { noPick } from "./interaction";
import { animalModel, animals, type Animal } from "./kingdom-fauna-models";
import { seededPoint, type Watercourse } from "./kingdom-habitats";
import { waterMargin, type plantSites } from "./kingdom-plants";
import {
  noise,
  shorelineRadius,
  type Point3,
  type RegionTerrain,
} from "./world-layout";

type Behavior =
  | "graze"
  | "prowl"
  | "hop"
  | "climb"
  | "soar"
  | "perch"
  | "paddle"
  | "school"
  | "flutter"
  | "bask";
type Wildlife = {
  animal: Animal;
  origin: Point3;
  behavior: Behavior;
  phase: number;
  scale: number;
  range: number;
  facing: number;
};

const residents: readonly (readonly Animal[])[] = [
  [
    "deer",
    "deer",
    "fox",
    "rabbit",
    "squirrel",
    "finch",
    "owl",
    "eagle",
    "butterfly",
    "bee",
    "frog",
    "duck",
    "fish",
    "fish",
  ],
  [
    "deer",
    "deer",
    "rabbit",
    "rabbit",
    "fox",
    "finch",
    "butterfly",
    "butterfly",
    "bee",
    "duck",
    "fish",
    "fish",
  ],
  [
    "turtle",
    "frog",
    "frog",
    "duck",
    "duck",
    "lizard",
    "finch",
    "dragonfly",
    "dragonfly",
    "fish",
    "fish",
    "fish",
  ],
  [
    "monkey",
    "monkey",
    "lizard",
    "parrot",
    "parrot",
    "butterfly",
    "dragonfly",
    "frog",
    "fish",
    "fish",
  ],
  ["bear", "squirrel", "fox", "deer", "owl", "finch", "butterfly", "bee"],
  ["deer", "rabbit", "lizard", "fox", "eagle", "finch", "bee", "butterfly"],
  [
    "elk",
    "elk",
    "bear",
    "wolf",
    "eagle",
    "finch",
    "butterfly",
    "frog",
    "fish",
    "fish",
  ],
  [
    "turtle",
    "frog",
    "duck",
    "duck",
    "finch",
    "dragonfly",
    "bee",
    "fish",
    "fish",
    "fish",
  ],
  ["wolf", "deer", "squirrel", "rabbit", "owl", "finch", "butterfly", "bee"],
  [
    "elk",
    "monkey",
    "parrot",
    "owl",
    "eagle",
    "dragonfly",
    "turtle",
    "fish",
    "fish",
  ],
];
const behaviorFor: Record<Animal, Behavior> = {
  deer: "graze",
  elk: "graze",
  fox: "prowl",
  wolf: "prowl",
  bear: "prowl",
  rabbit: "hop",
  squirrel: "climb",
  monkey: "climb",
  eagle: "soar",
  owl: "perch",
  parrot: "perch",
  duck: "paddle",
  finch: "perch",
  frog: "hop",
  turtle: "bask",
  lizard: "bask",
  fish: "school",
  butterfly: "flutter",
  bee: "flutter",
  dragonfly: "flutter",
};

export function wildlifeSites(
  region: RegionTerrain,
  surface: (x: number, z: number) => number,
  clearance: (x: number, z: number) => number,
  plants: ReturnType<typeof plantSites>,
  water: Watercourse | undefined,
) {
  const [cx, cy, cz] = region.center;
  const trees = [...plants.trees.values()].flat();
  const types = residents[region.index % residents.length];
  const herd: Wildlife[] = [];
  for (const [i, animal] of types.entries()) {
    let behavior = behaviorFor[animal];
    const seed = i * 19.721 + region.seed;
    const phase = noise(seed + 5);
    const scale = animals[animal].scale * (0.86 + phase * 0.26);
    const focus =
      region.checkpoints[Math.floor(i / 2) % region.checkpoints.length]
        ?.position ?? region.center;
    let origin: Point3 | undefined;
    let range = 3.4;
    if (behavior === "school" || behavior === "paddle") {
      if (!water && behavior === "school") continue;
      if (water) {
        origin = [
          water.center[0],
          water.center[1] + (behavior === "paddle" ? -0.3 : -0.72),
          water.center[2],
        ];
        range = water.radius * (behavior === "paddle" ? 0.48 : 0.62);
      } else behavior = "bask";
    }
    if (!origin && behavior === "soar") {
      origin = [focus[0] + 8, focus[1] + 18, focus[2] + 10];
      range = 18;
    }
    if (
      !origin &&
      (behavior === "climb" || behavior === "perch") &&
      trees.length
    ) {
      const near = [...trees].sort(
        (a, b) =>
          Math.hypot(
            a.position[0] - focus[0] - 5,
            a.position[2] - focus[2] - 4,
          ) -
          Math.hypot(
            b.position[0] - focus[0] - 5,
            b.position[2] - focus[2] - 4,
          ),
      );
      const tree = near[i % Math.min(7, near.length)];
      const side = i % 2 ? 1 : -1;
      origin = [
        tree.position[0] +
          (behavior === "climb" ? 0.56 : 2.9) * tree.scale[0] * side,
        tree.position[1] + (behavior === "climb" ? 0 : 5.3) * tree.scale[1],
        tree.position[2] + 1.53 * tree.scale[2],
      ];
      range = (behavior === "climb" ? 4.1 : 7.5) * tree.scale[1];
    }
    if (!origin && behavior === "flutter" && plants.flowers.length) {
      const nearest = [...plants.flowers].sort(
        (a, b) =>
          Math.hypot(a.position[0] - focus[0], a.position[2] - focus[2]) -
          Math.hypot(b.position[0] - focus[0], b.position[2] - focus[2]),
      );
      const flower = nearest[i % Math.min(nearest.length, 7)];
      origin = [
        flower.position[0],
        flower.position[1] + 1.75,
        flower.position[2],
      ];
      range = animal === "dragonfly" ? 4.8 : 2.8;
    }
    if (!origin) {
      let highest = -Infinity;
      for (let j = 0; j < 108; j++) {
        const [u, v] = seededPoint(seed, j, 29);
        const x = focus[0] + u;
        const z = focus[2] + v;
        const a = Math.atan2(z - cz, x - cx);
        const free = clearance(x, z);
        const bank = waterMargin(water, x, z);
        if (
          free < 9.5 ||
          bank < 3.4 ||
          Math.hypot(x - cx, z - cz) > shorelineRadius(region, a) * 0.83
        )
          continue;
        const h = surface(x, z);
        const variation = Math.max(
          Math.abs(h - surface(x + 2.4, z)),
          Math.abs(h - surface(x, z + 2.4)),
        );
        const occupied = herd.some(
          (other) => Math.hypot(x - other.origin[0], z - other.origin[2]) < 3.4,
        );
        const trunk = trees.some(
          ({ position }) => Math.hypot(x - position[0], z - position[2]) < 2.6,
        );
        if (occupied || trunk || variation > 2.3) continue;
        const score =
          z * 0.024 +
          v * 0.09 +
          Math.min(free, 17) * 0.35 -
          Math.abs(Math.hypot(u, v) - 14) * 0.32 -
          variation;
        if (score <= highest) continue;
        highest = score;
        origin = [x, h, z];
        range = Math.max(1.7, Math.min(4.5, free - 6, bank - 1.5));
      }
    }
    if (!origin) {
      // When no route-side clearing fits, place small wildlife in the outer meadow.
      if (scale > 0.65) continue;
      const a = phase * Math.PI * 2;
      const radius = shorelineRadius(region, a) * 0.81;
      const x = cx + Math.cos(a) * radius;
      const z = cz + Math.sin(a) * radius;
      origin = [x, Math.max(cy - 6, surface(x, z)) + 0.2, z];
      range = 1.7;
    }
    herd.push({
      animal,
      behavior,
      origin,
      phase,
      scale,
      range,
      facing: (phase - 0.45) * Math.PI,
    });
  }
  return herd;
}

const faunaMaterial = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.74,
  metalness: 0,
});
const shadow = new CircleGeometry(1, 16).rotateX(-Math.PI / 2);
const contactShadow = new MeshBasicMaterial({
  color: "#263926",
  opacity: 0.22,
  transparent: true,
  depthWrite: false,
});
const lightFade = 185 ** 2;
const ease = (x: number) => x * x * (3 - 2 * x);
const wings = (joint: string) => joint === "leftWing" || joint === "rightWing";
const wingSide = (joint: string) => (joint === "leftWing" ? -1 : 1);
const legs = (joint: string) => /Fore$|Hind$/.test(joint);

function useAnimalActor({
  wildlife,
  surface,
  low,
}: {
  wildlife: Wildlife;
  surface: (x: number, z: number) => number;
  low: boolean;
}) {
  const { animal, origin, phase, behavior, range, scale, facing } = wildlife;
  const root = useRef<Group>(null);
  const posed = useRef<Group>(null);
  const far = useRef<Group>(null);
  const shade = useRef<Group>(null);
  const model = useMemo(() => animalModel(animal), [animal]);
  const animatedJoints = useRef<(Group | null)[]>([]);
  const restPoint = useMemo(() => new Vector3(...origin), [origin]);
  const ground =
    behavior === "graze" ||
    behavior === "prowl" ||
    behavior === "hop" ||
    behavior === "bask";
  const airborne =
    behavior === "soar" || behavior === "perch" || behavior === "flutter";
  const pace = animal === "rabbit" || animal === "frog" ? 5.4 : 3.2;
  const farDistance = (low ? 53 : 83) ** 2;

  function animate(
    seconds: number,
    eye: Vector3,
    reduced: boolean,
    traveler: Group | null,
  ) {
    const actor = root.current;
    if (!actor) return;
    const distance = eye.distanceToSquared(restPoint);
    actor.visible = distance < lightFade;
    if (!actor.visible) return;
    const detailed = distance < farDistance;
    const drawRig = detailed || airborne;
    posed.current!.visible = drawRig;
    far.current!.visible = !drawRig;
    const t = (reduced ? 0 : seconds) + phase * 13.3;
    let x = origin[0],
      y = origin[1],
      z = origin[2],
      yaw = facing,
      walking = 0,
      flight = 0;
    let nod = 0;
    let pitch = 0;
    switch (behavior) {
      case "graze":
      case "prowl":
      case "hop":
      case "bask": {
        const period = behavior === "bask" ? 14 : 9.6;
        const loop = (t / period) % 1;
        const stride = ease(Math.max(0, Math.min(1, (loop - 0.24) / 0.62)));
        const angle = stride * Math.PI * 2 + facing;
        walking = reduced ? 0 : Math.min(1, Math.sin(stride * Math.PI) * 2.5);
        x += Math.sin(angle) * range;
        z += Math.cos(angle) * range * 0.55;
        yaw = Math.PI / 2 - angle;
        y = surface(x, z);
        if (behavior === "hop") y += Math.sin(t * pace) ** 2 * 0.7 * walking;
        else y += 0.055 * Math.sin(t * 7) * walking;
        nod =
          behavior === "graze"
            ? 0.95 * (1 - walking) * (0.8 + Math.sin(t * 1.6) * 0.2)
            : 0.22 * (1 - walking);
        break;
      }
      case "climb": {
        const u = ease(Math.sin(t * 0.31) ** 2);
        y += u * range;
        x += Math.sin(t * 0.6) * 0.27;
        yaw = facing + t * 0.17;
        pitch = -0.62 * Math.sin(t * 0.31) ** 2;
        walking = reduced ? 0 : 0.6;
        break;
      }
      case "school":
      case "paddle": {
        const angle = t * (behavior === "school" ? 0.57 : 0.22) + facing;
        x += Math.cos(angle) * range;
        z += Math.sin(angle) * range * 0.73;
        yaw = Math.atan2(-Math.sin(angle), Math.cos(angle) * 0.73);
        y += Math.sin(t * 3.2) * (behavior === "school" ? 0.16 : 0.055);
        break;
      }
      case "soar": {
        const angle = t * 0.275;
        x += Math.cos(angle) * range;
        z += Math.sin(angle) * range * 0.78;
        y += Math.sin(t * 0.75) * 1.8;
        yaw = Math.atan2(-Math.sin(angle), Math.cos(angle) * 0.78);
        pitch = 0.07 * Math.cos(t * 0.75);
        flight = 0.28 + Math.max(0, Math.sin(t * 0.95)) ** 4 * 0.61;
        break;
      }
      case "perch": {
        const loop = (t % 12) / 12;
        const glide = ease(Math.max(0, Math.min(1, (loop - 0.23) / 0.65)));
        const angle = glide * Math.PI * 2;
        const air = Math.max(0, Math.sin(Math.PI * glide)) ** 0.63;
        x += Math.sin(angle) * range;
        z += (1 - Math.cos(angle)) * range * 0.67;
        y += air * range * 0.94;
        yaw = facing + Math.atan2(Math.cos(angle), Math.sin(angle));
        flight = reduced ? 0 : Math.min(1, air * 2.3);
        pitch = 0.19 * Math.cos(angle) * flight;
        break;
      }
      case "flutter": {
        const angle = t * (animal === "bee" ? 1.07 : 0.65);
        x += Math.sin(angle) * range;
        z += Math.cos(angle * 1.19) * range * 0.64;
        y += Math.sin(angle * 2.1) * 0.69 + 0.44;
        yaw = Math.atan2(Math.cos(angle), -Math.sin(angle * 1.19));
        flight = 1;
        break;
      }
    }
    actor.position.set(x, y, z);
    actor.rotation.set(pitch, yaw, behavior === "soar" ? 0.26 : 0, "YXZ");
    const contact = shade.current;
    if (contact) {
      contact.visible = detailed;
      contact.position.set(0, 0.05 - Math.max(0, y - surface(x, z)) / scale, 0);
    }
    if (!drawRig) return;
    model.parts.forEach(({ joint }, i) => {
      const pivot = animatedJoints.current[i];
      if (!pivot) return;
      if (wings(joint)) {
        const side = wingSide(joint);
        const hz =
          animal === "bee" || animal === "dragonfly"
            ? 31
            : animal === "butterfly"
              ? 10
              : animal === "eagle"
                ? 3.3
                : 8.5;
        pivot.rotation.z =
          side * (-1.08 * (1 - flight) + flight * Math.sin(t * hz) * 0.82);
        pivot.rotation.y = side * 0.76 * (1 - flight);
      } else if (legs(joint)) {
        const side =
          joint.startsWith("left") === joint.endsWith("Fore") ? 1 : -1;
        pivot.rotation.x =
          walking *
          Math.sin(t * pace * 2.7 + (side * Math.PI) / 2) *
          (behavior === "hop" ? 0.6 : 0.38);
      } else if (joint === "head") {
        pivot.rotation.x = nod;
        pivot.rotation.y =
          Math.sin(t * 0.89) * (animal === "owl" ? 0.63 : 0.16);
        if (!reduced && traveler && ground && walking < 0.2) {
          const dx = traveler.position.x - x;
          const dz = traveler.position.z - z;
          const observe = Math.max(0, 1 - Math.hypot(dx, dz) / 11);
          const look = Math.atan2(dx, dz) - yaw;
          pivot.rotation.y +=
            Math.atan2(Math.sin(look), Math.cos(look)) * observe * 0.56;
          pivot.rotation.x *= 1 - observe;
        }
      } else if (joint === "tail") {
        pivot.rotation.y =
          Math.sin(t * (behavior === "school" ? 8.9 : 2.7)) *
          (behavior === "school" ? 0.43 : 0.18);
      }
    });
  }

  return {
    root,
    posed,
    far,
    shade,
    restPoint,
    model,
    animatedJoints,
    animate,
    ground,
  };
}

function WildlifeActor({
  wildlife,
  surface,
  low,
  reduced,
  traveler,
}: {
  wildlife: Wildlife;
  surface: (x: number, z: number) => number;
  low: boolean;
  reduced: boolean;
  traveler: RefObject<Group | null>;
}) {
  const actor = useAnimalActor({ wildlife, surface, low });
  const phase = useRef(0);
  useFrame(({ camera }, dt) => {
    if (!reduced) phase.current += Math.min(dt, 0.05);
    actor.animate(phase.current, camera.position, reduced, traveler.current);
  });
  return (
    <group
      ref={actor.root}
      name={`wildlife:${wildlife.animal}`}
      userData={{ behavior: wildlife.behavior }}
      position={wildlife.origin}
      scale={wildlife.scale}
    >
      <group ref={actor.posed}>
        {actor.model.parts.map(({ joint, geometry, pivot }, i) => (
          <group
            key={joint}
            ref={(g) => {
              actor.animatedJoints.current[i] = g;
            }}
            position={pivot}
          >
            <mesh
              geometry={geometry}
              material={faunaMaterial}
              raycast={noPick}
              castShadow={!low}
              dispose={null}
            />
          </group>
        ))}
      </group>
      <group ref={actor.far} visible={false}>
        <mesh
          geometry={actor.model.lod}
          material={faunaMaterial}
          raycast={noPick}
          dispose={null}
        />
      </group>
      {actor.ground && (
        <group ref={actor.shade}>
          <mesh
            geometry={shadow}
            material={contactShadow}
            scale={[0.92, 1, 1.36]}
            raycast={noPick}
            dispose={null}
          />
        </group>
      )}
    </group>
  );
}

export const KingdomWildlife = memo(function KingdomWildlife({
  wildlife,
  surface,
  low,
  reduced,
}: {
  wildlife: Wildlife[];
  surface: (x: number, z: number) => number;
  low: boolean;
  reduced: boolean;
}) {
  const traveler = useRef<Group>(null);
  useFrame(({ scene }) => {
    if (!traveler.current) {
      const explorer = scene.getObjectByName("study-traveler");
      if (explorer instanceof Group) traveler.current = explorer;
    }
  });
  return (
    <group name="kingdom-wildlife">
      {wildlife.map((actor, index) => (
        <WildlifeActor
          key={`${actor.animal}:${index}`}
          wildlife={actor}
          surface={surface}
          low={low}
          reduced={reduced}
          traveler={traveler}
        />
      ))}
    </group>
  );
});
