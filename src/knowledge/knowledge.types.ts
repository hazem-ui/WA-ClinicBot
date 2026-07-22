/**
 * Defines the typed shape of static clinic knowledge loaded from clinic-data.
 * These interfaces mirror the JSON source of truth and remain separate from runtime patient types.
 * They model configuration only; they are not database entities or application behavior.
 */
export interface ClinicProfile {
  id: string;
  name: string;
  tagline: string;
  shortDescription: string;
  longDescription: string;
  positioning: string;
  targetAudiences: string[];
  brandVoice: string[];
  phoneNumbers: string[];
  whatsAppNumber: string;
  email: string;
  website: string;
  socialMedia: Record<string, string>;
  acceptedLanguages: string[];
  supportedCommunicationChannels: string[];
  timezone: string;
  country: string;
  city: string;
  defaultCurrency: string;
}

export interface Branch {
  id: string;
  displayName: string;
  address: string;
  googleMapsUrl: string;
  phoneNumber: string;
  email: string;
  openingHours: Record<string, string>;
  emergencyAvailability: string;
  parkingInstructions: string;
  wheelchairAccessible: boolean;
  elevatorAvailable: boolean;
  nearbyLandmark: string;
  acceptedPaymentMethods: string[];
  languagesSupported: string[];
  patientNotes: string;
}

export interface DoctorSchedule {
  branchId: string;
  days: string[];
  hours: string;
}

export interface Doctor {
  id: string;
  fullName: string;
  professionalTitle: string;
  specialty: string;
  qualifications: string[];
  yearsOfExperience: number;
  languagesSpoken: string[];
  branchIds: string[];
  workingSchedule: DoctorSchedule[];
  treatmentsPerformed: string[];
  shortBiography: string;
  profileImage: string;
  acceptingNewPatients: boolean;
  consultationAvailability: string;
}

export interface Service {
  id: string;
  displayName: string;
  shortDescription: string;
  detailedDescription: string;
  category: string;
  intendedPatients: string[];
  estimatedAppointmentDuration: string;
  estimatedNumberOfVisits: string;
  consultationRequired: boolean;
  preparationInstructions: string[];
  aftercareInstructions: string[];
  doctorSpecialtyRequired: string[];
  branchIds: string[];
  pricingId: string;
  commonPatientExpectations: string[];
  contraindications: string[];
  escalationTriggers: string[];
}

export interface Pricing {
  id: string;
  serviceId: string;
  currency: string;
  pricingModel: string;
  startingPrice: number;
  maximumPrice?: number;
  unit: string;
  pricingNote: string;
}

export interface InsuranceProvider {
  id: string;
  name: string;
  coverageHandling: string;
}

export interface Insurance {
  supportedInsuranceProviders: InsuranceProvider[];
  directBillingAvailability: string;
  reimbursementOnlyProviders: string[];
  commonlyExcludedTreatments: string[];
  verificationRequirements: string[];
  patientResponsibilities: string[];
  coverageUncertaintyNote: string;
}

export interface Policies {
  appointmentBooking: Record<string, string>;
  cancellation: Record<string, string>;
  rescheduling: { allowed: boolean; minimumNotice: string; emergencyExceptions: string };
  lateArrivals: Record<string, string>;
  payments: Record<string, string | string[]>;
  appointmentConfirmation: Record<string, string>;
  emergencyPolicy: Record<string, string | string[]>;
  generalPatientPreparation: Record<string, string>;
}

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
  category: string;
  relatedServiceIds: string[];
  escalationRequired: boolean;
}

export interface SafetyRule {
  id: string;
  category: string;
  description: string;
  escalationReason: string;
  requiredAction: string;
}

export interface Safety {
  prohibitedCategories: SafetyRule[];
}

/** Complete static configuration made available to the reusable application. */
export interface ClinicData {
  clinic: ClinicProfile;
  branches: Branch[];
  doctors: Doctor[];
  services: Service[];
  pricing: Pricing[];
  insurance: Insurance;
  policies: Policies;
  faq: FaqEntry[];
  safety: Safety;
}
