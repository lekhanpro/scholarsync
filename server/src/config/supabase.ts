import "./env.js";
import { createClient, type User } from "@supabase/supabase-js";
import { HttpError } from "../lib/httpError.js";

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment variables");
}

export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false },
});

export async function getUserFromToken(token?: string): Promise<User | null> {
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error) {
    // A failing auth service must not look like a rejected token.
    if (!error.status || error.status >= 500) {
      console.error(`[Auth] ${error.message}`);
      throw new HttpError(503, "Sign-in service is unavailable. Please try again.");
    }
    return null;
  }
  return data.user ?? null;
}

export const STORAGE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || "documents";
