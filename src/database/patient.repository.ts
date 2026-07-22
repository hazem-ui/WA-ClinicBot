/**
 * Persists patients behind phone-based lookup and create-or-recover operations.
 * It normalizes WhatsApp phone identities and relies on the database uniqueness constraint for concurrency safety.
 * Raw rows and provider errors remain inside this repository boundary.
 */
import type { Patient } from "../types/patient.js";
import type { DatabaseClient, PersistenceResult } from "./database.types.js";
import { isUniqueConstraintError, persistenceErrorFor, persistenceFailure } from "./database.types.js";

interface PatientRow {
  id: string;
  phone: string;
  name: string | null;
  preferred_language: string | null;
  patient_type: Patient["patientType"];
  preferred_branch_id: string | null;
  preferred_doctor_id: string | null;
  preferred_appointment_time: string | null;
  primary_interest_service_id: string | null;
  lead_status: Patient["leadStatus"];
  communication_mode: Patient["communicationMode"];
  consent_to_follow_up: boolean;
  created_at: string;
  updated_at: string;
  last_contacted_at: string | null;
}

export interface FindOrCreatePatientResult {
  patient: Patient;
  created: boolean;
}

function normalizePhone(phone: string): string | null {
  const compact = phone.trim().replace(/[\s()\-]/g, "");
  const digits = compact.replace(/^\+/, "");
  return /^\d{7,15}$/.test(digits) ? `+${digits}` : null;
}

function mapPatient(row: PatientRow): PersistenceResult<Patient> {
  if (!row || typeof row.id !== "string" || typeof row.phone !== "string") return persistenceFailure("invalid_data", "Database returned an invalid patient record.");
  return {
    ok: true,
    data: {
      id: row.id,
      phone: row.phone,
      name: row.name,
      preferredLanguage: row.preferred_language,
      patientType: row.patient_type,
      preferredBranchId: row.preferred_branch_id,
      preferredDoctorId: row.preferred_doctor_id,
      preferredAppointmentTime: row.preferred_appointment_time,
      primaryInterestServiceId: row.primary_interest_service_id,
      leadStatus: row.lead_status,
      communicationMode: row.communication_mode,
      consentToFollowUp: row.consent_to_follow_up,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastContactedAt: row.last_contacted_at
    }
  };
}

/** Focused patient persistence operations. */
export class PatientRepository {
  readonly #client: DatabaseClient;

  constructor(client: DatabaseClient) {
    this.#client = client;
  }

  async findPatientByPhone(phone: string): Promise<PersistenceResult<Patient | null>> {
    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone) return persistenceFailure("invalid_data", "Patient phone must contain 7 to 15 digits.");
    const response = await this.#client.from<PatientRow>("patients").select("*").eq("phone", normalizedPhone).maybeSingle();
    if (response.error) return persistenceErrorFor(response.error, "Patient lookup failed.");
    if (!response.data) return { ok: true, data: null };
    return mapPatient(response.data);
  }

  async findPatientById(patientId: string): Promise<PersistenceResult<Patient | null>> {
    const response = await this.#client.from<PatientRow>("patients").select("*").eq("id", patientId).maybeSingle();
    if (response.error) return persistenceErrorFor(response.error, "Patient lookup failed.");
    if (!response.data) return { ok: true, data: null };
    return mapPatient(response.data);
  }

  async createPatient(phone: string): Promise<PersistenceResult<Patient>> {
    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone) return persistenceFailure("invalid_data", "Patient phone must contain 7 to 15 digits.");
    const response = await this.#client.from<PatientRow>("patients").insert({ phone: normalizedPhone }).select("*").single();
    if (response.error) return persistenceErrorFor(response.error, "Patient creation failed.");
    if (!response.data) return persistenceFailure("unexpected_error", "Patient creation returned no record.");
    return mapPatient(response.data);
  }

  /** Finds an existing patient or recovers safely from a concurrent unique-phone insertion. */
  async findOrCreatePatientByPhone(phone: string): Promise<PersistenceResult<FindOrCreatePatientResult>> {
    const existing = await this.findPatientByPhone(phone);
    if (!existing.ok) return existing;
    if (existing.data) return { ok: true, data: { patient: existing.data, created: false } };

    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone) return persistenceFailure("invalid_data", "Patient phone must contain 7 to 15 digits.");
    const response = await this.#client.from<PatientRow>("patients").insert({ phone: normalizedPhone }).select("*").single();
    if (response.error && isUniqueConstraintError(response.error)) {
      const recovered = await this.findPatientByPhone(normalizedPhone);
      if (!recovered.ok) return recovered;
      if (recovered.data) return { ok: true, data: { patient: recovered.data, created: false } };
      return persistenceFailure("unexpected_error", "Concurrent patient creation could not be recovered.");
    }
    if (response.error) return persistenceErrorFor(response.error, "Patient creation failed.");
    if (!response.data) return persistenceFailure("unexpected_error", "Patient creation returned no record.");
    const patient = mapPatient(response.data);
    return patient.ok ? { ok: true, data: { patient: patient.data, created: true } } : patient;
  }
}
