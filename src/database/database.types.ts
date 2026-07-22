/**
 * Defines narrow, provider-neutral database adapter contracts used only by persistence repositories.
 * It keeps raw Supabase query builders and error payloads from leaking into domain-facing code.
 * These types model the small fluent query subset required for patient, conversation, and message persistence.
 */
export interface DatabaseErrorLike {
  code?: string;
  message?: string;
}

export interface DatabaseResponse<T> {
  data: T | null;
  error: DatabaseErrorLike | null;
}

export interface DatabaseQuery<T> {
  select(columns: string): DatabaseQuery<T>;
  eq(column: string, value: string): DatabaseQuery<T>;
  in(column: string, values: readonly string[]): DatabaseQuery<T>;
  order(column: string, options: { ascending: boolean }): DatabaseQuery<T>;
  limit(count: number): DatabaseQuery<T>;
  insert(values: Record<string, unknown>): DatabaseQuery<T>;
  update(values: Record<string, unknown>): DatabaseQuery<T>;
  maybeSingle(): Promise<DatabaseResponse<T>>;
  single(): Promise<DatabaseResponse<T>>;
  many(): Promise<DatabaseResponse<T[]>>;
}

/** Internal adapter exposed to repositories, never to workflow or transport code. */
export interface DatabaseClient {
  from<T>(table: "patients" | "conversations" | "messages" | "appointments"): DatabaseQuery<T>;
}

/** Stable persistence failures that never expose raw provider diagnostics. */
export type PersistenceErrorCode =
  | "configuration_error"
  | "connection_error"
  | "constraint_error"
  | "not_found"
  | "invalid_data"
  | "invalid_workflow_context"
  | "invalid_booking_step"
  | "unexpected_error";

export interface PersistenceError {
  code: PersistenceErrorCode;
  message: string;
}

export type PersistenceResult<T> = { ok: true; data: T } | { ok: false; error: PersistenceError };

export function persistenceFailure(code: PersistenceErrorCode, message: string): PersistenceResult<never> {
  return { ok: false, error: { code, message } };
}

export function isUniqueConstraintError(error: DatabaseErrorLike | null): boolean {
  return error?.code === "23505";
}

export function persistenceErrorFor(error: DatabaseErrorLike | null, fallback: string): PersistenceResult<never> {
  if (isUniqueConstraintError(error)) return persistenceFailure("constraint_error", "A unique database constraint prevented this operation.");
  if (error?.code?.startsWith("23")) return persistenceFailure("constraint_error", "A database constraint prevented this operation.");
  return persistenceFailure("connection_error", fallback);
}
