/**
 * Public entry point for the stable, read-only Knowledge API and its return contracts.
 * Consumers import knowledgeService instead of loaders, validators, helpers, or JSON files.
 * It exposes no database access, AI retrieval, bot behavior, or implementation details.
 */
export { knowledgeService } from "./knowledge.api.js";
export type { KnowledgeService } from "./knowledge.api.js";
export type {
  Branch,
  ClinicData,
  ClinicProfile,
  Doctor,
  DoctorSchedule,
  FaqEntry,
  Insurance,
  InsuranceProvider,
  Policies,
  Pricing,
  Safety,
  SafetyRule,
  Service
} from "./knowledge.types.js";
export type { PolicyId, PolicySearchResult, PolicySection } from "./knowledge.service.js";
