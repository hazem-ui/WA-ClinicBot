/**
 * Creates the internal server-side Supabase adapter used only by persistence repositories.
 * It uses the service-role credential exclusively on the trusted backend and never exposes the raw client publicly.
 * The adapter narrows Supabase's fluent API to the query operations required by this persistence phase.
 */
import { createClient } from "@supabase/supabase-js";
import { env } from "../config/env.js";
import type { DatabaseClient, DatabaseQuery } from "./database.types.js";

let databaseClient: DatabaseClient | null = null;

type RawQuery = {
  select(columns: string): RawQuery;
  eq(column: string, value: string): RawQuery;
  in(column: string, values: readonly string[]): RawQuery;
  order(column: string, options: { ascending: boolean }): RawQuery;
  limit(count: number): RawQuery;
  insert(values: Record<string, unknown>): RawQuery;
  update(values: Record<string, unknown>): RawQuery;
  maybeSingle(): Promise<unknown>;
  single(): Promise<unknown>;
};

function adaptQuery<T>(initialQuery: RawQuery): DatabaseQuery<T> {
  let query = initialQuery;
  const adapter: DatabaseQuery<T> = {
    select(columns) { query = query.select(columns); return adapter; },
    eq(column, value) { query = query.eq(column, value); return adapter; },
    in(column, values) { query = query.in(column, values); return adapter; },
    order(column, options) { query = query.order(column, options); return adapter; },
    limit(count) { query = query.limit(count); return adapter; },
    insert(values) { query = query.insert(values); return adapter; },
    update(values) { query = query.update(values); return adapter; },
    maybeSingle: async () => await query.maybeSingle() as { data: T | null; error: { code?: string; message?: string } | null },
    single: async () => await query.single() as { data: T | null; error: { code?: string; message?: string } | null },
    many: async () => await query as unknown as { data: T[] | null; error: { code?: string; message?: string } | null }
  };
  return adapter;
}

/** Returns the internal server adapter; callers must use repositories rather than this database boundary. */
export function getDatabaseClient(): DatabaseClient {
  if (databaseClient) return databaseClient;

  const supabase = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  databaseClient = {
    from<T>(table: "patients" | "conversations" | "messages" | "appointments"): DatabaseQuery<T> {
      return adaptQuery<T>(supabase.from(table) as unknown as RawQuery);
    }
  };
  return databaseClient;
}
