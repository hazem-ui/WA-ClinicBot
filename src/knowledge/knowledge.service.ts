/**
 * Provides the sole public, read-only gateway to clinic configuration.
 * It encapsulates loading, caching, and file locations behind typed domain methods.
 * Search, filtering, and clinic-specific workflow behavior are intentionally excluded.
 */
import { loadClinicData } from "./knowledge.loader.js";
import type {
  Branch,
  ClinicData,
  ClinicProfile,
  Doctor,
  FaqEntry,
  Insurance,
  Policies,
  Pricing,
  Safety,
  Service
} from "./knowledge.types.js";

/** Stable policy-section keys already present in policies.json. */
export type PolicyId = keyof Policies;

/** One policy section returned by an exact policy-key lookup. */
export type PolicySection = Policies[PolicyId];

/** A policy section returned by structured keyword search. */
export interface PolicySearchResult {
  id: PolicyId;
  policy: Readonly<PolicySection>;
}

async function readClinicKnowledge(): Promise<ClinicData> {
  try {
    return await loadClinicData();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Knowledge Service could not load clinic data: ${detail}`);
  }
}

function findByExactId<T extends { id: string }>(items: readonly T[], id: string): T | null {
  return items.find((item) => item.id === id) ?? null;
}

function normalizeText(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function findByExactName<T>(items: readonly T[], name: string, getName: (item: T) => string): T | null {
  const normalizedName = normalizeText(name);
  if (!normalizedName) return null;
  return items.find((item) => normalizeText(getName(item)) === normalizedName) ?? null;
}

function queryKeywords(query: string): string[] {
  return normalizeText(query).split(/\s+/).filter(Boolean);
}

function matchesKeywords(query: string, fields: readonly string[]): boolean {
  const keywords = queryKeywords(query);
  if (keywords.length === 0) return false;
  const searchableFields = fields.map(normalizeText);
  return keywords.every((keyword) => searchableFields.some((field) => field.includes(keyword)));
}

/** Returns the clinic's identity and general configuration. */
export async function getClinic(): Promise<Readonly<ClinicProfile>> {
  return (await readClinicKnowledge()).clinic;
}

/** Returns all configured branch records without filtering. */
export async function getBranches(): Promise<readonly Branch[]> {
  return (await readClinicKnowledge()).branches;
}

/** Finds one branch by an exact, case-sensitive stable ID, or returns null. */
export async function getBranchById(id: string): Promise<Branch | null> {
  return findByExactId(await getBranches(), id);
}

/** Finds one branch by its trimmed, case-insensitive display name, or returns null. */
export async function getBranchByName(name: string): Promise<Branch | null> {
  return findByExactName(await getBranches(), name, (branch) => branch.displayName);
}

/** Searches branch IDs and display names without exposing clinic-data loading to callers. */
export async function searchBranches(query: string): Promise<readonly Branch[]> {
  if (queryKeywords(query).length === 0) return [];
  return (await getBranches()).filter((branch) => matchesKeywords(query, [branch.id, branch.displayName]));
}

/** Returns all configured doctor records without filtering. */
export async function getDoctors(): Promise<readonly Doctor[]> {
  return (await readClinicKnowledge()).doctors;
}

/** Finds one doctor by an exact, case-sensitive stable ID, or returns null. */
export async function getDoctorById(id: string): Promise<Doctor | null> {
  return findByExactId(await getDoctors(), id);
}

/** Finds one doctor by their trimmed, case-insensitive full name, or returns null. */
export async function getDoctorByName(name: string): Promise<Doctor | null> {
  return findByExactName(await getDoctors(), name, (doctor) => doctor.fullName);
}

/** Returns the complete configured treatment library without filtering. */
export async function getServices(): Promise<readonly Service[]> {
  return (await readClinicKnowledge()).services;
}

/** Finds one service by an exact, case-sensitive stable ID, or returns null. */
export async function getServiceById(id: string): Promise<Service | null> {
  return findByExactId(await getServices(), id);
}

/** Finds one service by its trimmed, case-insensitive display name, or returns null. */
export async function getServiceByName(name: string): Promise<Service | null> {
  return findByExactName(await getServices(), name, (service) => service.displayName);
}

/**
 * Searches services by trimmed, case-insensitive keyword containment.
 * Every query keyword must occur in a name, description, category, or intended-patient field; file order is retained.
 */
export async function searchServices(query: string): Promise<readonly Service[]> {
  if (queryKeywords(query).length === 0) return [];
  return (await getServices()).filter((service) => matchesKeywords(query, [
    service.displayName,
    service.shortDescription,
    service.detailedDescription,
    service.category,
    ...service.intendedPatients
  ]));
}

/** Returns all commercial pricing records without filtering. */
export async function getPricing(): Promise<readonly Pricing[]> {
  return (await readClinicKnowledge()).pricing;
}

/** Returns the clinic's insurance-handling configuration. */
export async function getInsurance(): Promise<Readonly<Insurance>> {
  return (await readClinicKnowledge()).insurance;
}

/** Returns the clinic's operational policies. */
export async function getPolicies(): Promise<Readonly<Policies>> {
  return (await readClinicKnowledge()).policies;
}

/**
 * Finds a policy section by its exact top-level policies.json key, or returns null.
 * Policy data has no stored record IDs, so its existing section keys are the stable identifiers.
 */
export async function getPolicyById(id: string): Promise<Readonly<PolicySection> | null> {
  const policies = await getPolicies();
  if (!Object.hasOwn(policies, id)) return null;
  return policies[id as PolicyId];
}

/**
 * Searches policy section keys and textual content using trimmed, case-insensitive keyword containment.
 * Results preserve the original policies.json key order and return an empty array for an empty or unmatched query.
 */
export async function searchPolicies(query: string): Promise<readonly PolicySearchResult[]> {
  if (queryKeywords(query).length === 0) return [];
  const policies = await getPolicies();
  return (Object.keys(policies) as PolicyId[])
    .filter((id) => matchesKeywords(query, [id, JSON.stringify(policies[id])]))
    .map((id) => ({ id, policy: policies[id] }));
}

/** Returns all configured patient-facing FAQ entries without filtering. */
export async function getFaq(): Promise<readonly FaqEntry[]> {
  return (await readClinicKnowledge()).faq;
}

/** Finds one FAQ entry by an exact, case-sensitive stable ID, or returns null. */
export async function getFaqById(id: string): Promise<FaqEntry | null> {
  return findByExactId(await getFaq(), id);
}

/**
 * Searches FAQ questions, answers, and categories using trimmed, case-insensitive keyword containment.
 * Every query keyword must match; matching entries retain their original faq.json order.
 */
export async function searchFaq(query: string): Promise<readonly FaqEntry[]> {
  if (queryKeywords(query).length === 0) return [];
  return (await getFaq()).filter((entry) => matchesKeywords(query, [entry.question, entry.answer, entry.category]));
}

/** Returns the clinic's structured safety boundaries. */
export async function getSafety(): Promise<Readonly<Safety>> {
  return (await readClinicKnowledge()).safety;
}

/**
 * Searches doctor names, specialties, and biographies using trimmed, case-insensitive keyword containment.
 * Every query keyword must match; matching doctors retain their original doctors.json order.
 */
export async function searchDoctors(query: string): Promise<readonly Doctor[]> {
  if (queryKeywords(query).length === 0) return [];
  return (await getDoctors()).filter((doctor) => matchesKeywords(query, [
    doctor.fullName,
    doctor.specialty,
    doctor.shortBiography
  ]));
}
