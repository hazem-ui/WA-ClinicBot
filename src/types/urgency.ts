/**
 * Describes provider-neutral urgency handling decisions without diagnosing a condition or prescribing care.
 * Urgency reasons classify what a patient reported; later application code owns detection and any resulting workflow.
 */
import type { UrgencyLevel } from "./ai.js";

/** A reported symptom or concern that may affect how the receptionist handles the conversation. */
export const urgencyReasons = [
  "severe_pain",
  "heavy_bleeding",
  "facial_swelling",
  "dental_trauma",
  "pregnancy_concern",
  "difficulty_opening_mouth",
  "difficulty_swallowing",
  "difficulty_breathing",
  "other"
] as const;
export type UrgencyReason = (typeof urgencyReasons)[number];

/** The next conversational or operational posture recommended for a reported urgency concern. */
export const escalationActions = [
  "continue_normal_conversation",
  "prioritize_same_day_attention",
  "immediate_human_attention"
] as const;
export type EscalationAction = (typeof escalationActions)[number];

/** A provider-neutral urgency recommendation for later conversation and workflow handling. */
export interface UrgencyDecision {
  level: UrgencyLevel;
  reasons: readonly UrgencyReason[];
  escalationAction: EscalationAction;
  confidence: number;
}
