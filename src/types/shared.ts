/**
 * Defines small primitives shared by the reusable runtime domain contracts.
 * These aliases describe application values, not database columns or API payloads.
 * Clinic entity IDs remain separate from runtime UUIDs to preserve their source boundary.
 */
/** UUID-shaped identifier for a persisted runtime record. */
export type UUID = string;

/** ISO 8601 timestamp serialized as a string. */
export type IsoTimestamp = string;

/** Clinic-defined language label; allowed values come from loaded clinic data. */
export type Language = string;

/** Stable ID for a clinic-data entity such as a branch, doctor, or service. */
export type ClinicEntityId = string;

/** A value that may be absent because it is not yet known. */
export type Nullable<T> = T | null;
