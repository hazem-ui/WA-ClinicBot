/**
 * Provides lightweight integrity checks for parsed clinic-data files.
 * It rejects malformed top-level shapes, missing required fields, duplicate IDs, and broken links.
 * Full domain schemas and business validation remain intentionally out of scope.
 */
import type { ClinicData } from "./knowledge.types.js";

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord => typeof value === "object" && value !== null && !Array.isArray(value);

function requireRecord(value: unknown, file: string): asserts value is JsonRecord {
  if (!isRecord(value)) throw new Error(`Clinic data validation failed for ${file}: expected a JSON object.`);
}

function requireArray(value: unknown, file: string): asserts value is unknown[] {
  if (!Array.isArray(value)) throw new Error(`Clinic data validation failed for ${file}: expected a JSON array.`);
}

function requireProperties(value: JsonRecord, file: string, properties: string[]): void {
  for (const property of properties) {
    if (!(property in value)) throw new Error(`Clinic data validation failed for ${file}: missing required property "${property}".`);
  }
}

function requireString(value: unknown, file: string, property: string): asserts value is string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Clinic data validation failed for ${file}: property "${property}" must be a non-empty string.`);
  }
}

function requireStringArray(value: unknown, file: string, property: string): asserts value is string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`Clinic data validation failed for ${file}: property "${property}" must be an array of strings.`);
  }
}

function idsFrom(records: unknown[], file: string, requiredProperties: string[]): Set<string> {
  const ids = new Set<string>();
  for (const record of records) {
    requireRecord(record, file);
    requireProperties(record, file, ["id", ...requiredProperties]);
    requireString(record.id, file, "id");
    if (ids.has(record.id)) throw new Error(`Clinic data validation failed for ${file}: duplicate id "${record.id}".`);
    ids.add(record.id);
  }
  return ids;
}

function assertReferences(referenceIds: string[], targetIds: Set<string>, file: string, property: string): void {
  for (const id of referenceIds) {
    if (!targetIds.has(id)) throw new Error(`Clinic data validation failed for ${file}: ${property} references unknown id "${id}".`);
  }
}

/** Validates parsed clinic knowledge before it is exposed through the loader. */
export function validateClinicData(value: ClinicData): void {
  requireRecord(value.clinic, "clinic.json");
  requireProperties(value.clinic, "clinic.json", ["id", "name", "acceptedLanguages"]);
  requireString(value.clinic.id, "clinic.json", "id");
  requireString(value.clinic.name, "clinic.json", "name");
  requireStringArray(value.clinic.acceptedLanguages, "clinic.json", "acceptedLanguages");

  requireArray(value.branches, "branches.json");
  const branchIds = idsFrom(value.branches, "branches.json", ["displayName", "languagesSupported"]);
  for (const branch of value.branches) {
    requireRecord(branch, "branches.json");
    requireStringArray(branch.languagesSupported, "branches.json", "languagesSupported");
    assertReferences(branch.languagesSupported, new Set(value.clinic.acceptedLanguages), "branches.json", "languagesSupported");
  }

  requireArray(value.doctors, "doctors.json");
  const doctorIds = idsFrom(value.doctors, "doctors.json", ["specialty", "branchIds", "languagesSpoken", "workingSchedule"]);
  const doctorSpecialties = new Set<string>();
  for (const doctor of value.doctors) {
    requireRecord(doctor, "doctors.json");
    requireString(doctor.specialty, "doctors.json", "specialty");
    doctorSpecialties.add(doctor.specialty);
    requireStringArray(doctor.branchIds, "doctors.json", "branchIds");
    requireStringArray(doctor.languagesSpoken, "doctors.json", "languagesSpoken");
    assertReferences(doctor.branchIds, branchIds, "doctors.json", "branchIds");
    assertReferences(doctor.languagesSpoken, new Set(value.clinic.acceptedLanguages), "doctors.json", "languagesSpoken");
    requireArray(doctor.workingSchedule, "doctors.json");
    for (const schedule of doctor.workingSchedule) {
      requireRecord(schedule, "doctors.json");
      requireProperties(schedule, "doctors.json", ["branchId"]);
      requireString(schedule.branchId, "doctors.json", "workingSchedule.branchId");
      assertReferences([schedule.branchId], branchIds, "doctors.json", "workingSchedule.branchId");
    }
  }

  requireArray(value.services, "services.json");
  const serviceIds = idsFrom(value.services, "services.json", ["pricingId", "branchIds", "doctorSpecialtyRequired"]);

  requireArray(value.pricing, "pricing.json");
  const pricingIds = idsFrom(value.pricing, "pricing.json", ["serviceId"]);
  const pricedServiceIds = new Set<string>();
  for (const price of value.pricing) {
    requireRecord(price, "pricing.json");
    requireString(price.serviceId, "pricing.json", "serviceId");
    if (pricedServiceIds.has(price.serviceId)) throw new Error(`Clinic data validation failed for pricing.json: duplicate serviceId "${price.serviceId}".`);
    pricedServiceIds.add(price.serviceId);
    assertReferences([price.serviceId], serviceIds, "pricing.json", "serviceId");
  }
  for (const service of value.services) {
    requireRecord(service, "services.json");
    requireString(service.pricingId, "services.json", "pricingId");
    requireStringArray(service.branchIds, "services.json", "branchIds");
    requireStringArray(service.doctorSpecialtyRequired, "services.json", "doctorSpecialtyRequired");
    assertReferences([service.pricingId], pricingIds, "services.json", "pricingId");
    assertReferences(service.branchIds, branchIds, "services.json", "branchIds");
    for (const specialty of service.doctorSpecialtyRequired) {
      if (!doctorSpecialties.has(specialty)) throw new Error(`Clinic data validation failed for services.json: doctorSpecialtyRequired references unknown specialty "${specialty}".`);
    }
  }

  requireRecord(value.insurance, "insurance.json");
  requireProperties(value.insurance, "insurance.json", ["supportedInsuranceProviders"]);
  requireArray(value.insurance.supportedInsuranceProviders, "insurance.json");
  idsFrom(value.insurance.supportedInsuranceProviders, "insurance.json", ["name"]);

  requireRecord(value.policies, "policies.json");
  requireProperties(value.policies, "policies.json", ["appointmentBooking", "cancellation", "payments", "emergencyPolicy"]);

  requireArray(value.faq, "faq.json");
  idsFrom(value.faq, "faq.json", ["question", "answer", "relatedServiceIds"]);
  for (const entry of value.faq) {
    requireRecord(entry, "faq.json");
    requireStringArray(entry.relatedServiceIds, "faq.json", "relatedServiceIds");
    assertReferences(entry.relatedServiceIds, serviceIds, "faq.json", "relatedServiceIds");
  }

  requireRecord(value.safety, "safety.json");
  requireProperties(value.safety, "safety.json", ["prohibitedCategories"]);
  requireArray(value.safety.prohibitedCategories, "safety.json");
  idsFrom(value.safety.prohibitedCategories, "safety.json", ["category", "requiredAction"]);

  void doctorIds;
}
