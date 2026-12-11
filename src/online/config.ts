import { createClient } from "@supabase/supabase-js";
export const onlineEnabled =
  import.meta.env.VITE_ONLINE === "true" ||
  (typeof location !== "undefined" &&
    new URLSearchParams(location.search).get("online") === "1");
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL ||
    "https://ciwnmtuivoegminbpntw.supabase.co",
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    "sb_publishable_qctIxMRlNtiVRt7EAz9FTA_H08Y7v3w",
  {
    auth: {
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);
export function signInGoogle() {
  const url = new URL(import.meta.env.BASE_URL, location.origin);
  if (import.meta.env.DEV) url.searchParams.set("online", "1");
  return supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: url.href,
      queryParams: { prompt: "select_account" },
    },
  });
}
