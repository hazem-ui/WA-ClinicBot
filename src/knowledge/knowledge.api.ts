/**
 * Defines the stable public API for all clinic knowledge access.
 * Future application modules depend on this instance, not on loaders, validators, or JSON files.
 * The facade is read-only and delegates to the internal Knowledge Service implementation.
 */
import {
  getBranchById,
  getBranchByName,
  getBranches,
  getClinic,
  getDoctorById,
  getDoctorByName,
  getDoctors,
  getFaq,
  getFaqById,
  getInsurance,
  getPolicies,
  getPolicyById,
  getPricing,
  getSafety,
  getServiceById,
  getServiceByName,
  getServices,
  searchDoctors,
  searchBranches,
  searchFaq,
  searchPolicies,
  searchServices
} from "./knowledge.service.js";

/** The sole public, read-only entry point for clinic knowledge. */
export const knowledgeService = {
  getClinic,
  getBranches,
  getBranchById,
  getBranchByName,
  searchBranches,
  getDoctors,
  getDoctorById,
  getDoctorByName,
  getServices,
  getServiceById,
  getServiceByName,
  searchServices,
  searchDoctors,
  getPricing,
  getInsurance,
  getPolicies,
  getPolicyById,
  searchPolicies,
  getFaq,
  getFaqById,
  searchFaq,
  getSafety
} as const;

/** Type of the stable public Knowledge API instance. */
export type KnowledgeService = typeof knowledgeService;
