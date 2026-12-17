import { supabase } from "./config";
import type { Standing } from "../standings";
export async function publicStandings(): Promise<Standing[]> {
  const { data, error } = await supabase.rpc("mq_shared_standings");
  if (error || !Array.isArray(data)) throw Error("Unavailable");
  return data.map(({ id, name, avatar_id, score }) => ({
    id,
    name,
    avatar_id,
    score,
  }));
}
