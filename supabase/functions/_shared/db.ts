import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

export const OWNER_ID: string = Deno.env.get("OWNER_ID") ?? "";

let client: SupabaseClient | null = null;
/** Service-role client. Always set user_id = OWNER_ID on writes and filter by it on reads. */
export function db(): SupabaseClient {
  if (!client) {
    client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });
  }
  return client;
}
export const nut = () => db().schema("nutrition");
export const core = () => db().schema("core");
export const drm = () => db().schema("drums");

export async function localToday(): Promise<string> {
  const { data, error } = await core().rpc("local_today", { p_user: OWNER_ID });
  if (error) throw error;
  return data as string;
}
