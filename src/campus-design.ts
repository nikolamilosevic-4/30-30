export const campusWorldId = "cognitive-impairment-dementia";
export const campusArtOrder = 10;

export const campusPrograms = [
  "clinic", "assessment", "imaging", "lab", "molecular", "archive", "garden", "workshop",
] as const;
export type CampusProgram = (typeof campusPrograms)[number] | "exam" | "activity";

export const campusDistricts = [
  { ground: "#8ca982", high: "#c5d6a5", rock: "#5c7776", foliage: "#477966", facade: "#ebded0", metal: "#284d53", glass: "#4b8f91", accent: "#8de4ca" },
  { ground: "#758b9d", high: "#b1bdc5", rock: "#536774", foliage: "#49666b", facade: "#d8dfe6", metal: "#263c60", glass: "#587fb0", accent: "#b5d3ff" },
  { ground: "#829d73", high: "#bed1a6", rock: "#667764", foliage: "#4a754e", facade: "#ecd7be", metal: "#784a3f", glass: "#548c85", accent: "#f8c28e" },
] as const;

export function campusDistrict(index: number) {
  return campusDistricts[Math.max(0, index) % campusDistricts.length];
}
