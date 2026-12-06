import { getDataMode } from "@/lib/env";
import { sqliteStore } from "@/lib/store/sqlite";
import { supabaseStore } from "@/lib/store/supabase";
import type { DataStore } from "@/lib/store/types";

export function getStore(): DataStore {
  return getDataMode() === "supabase" ? supabaseStore : sqliteStore;
}

export type { DataStore } from "@/lib/store/types";
export { sqliteStore, supabaseStore };
