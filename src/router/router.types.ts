/**
 * Declares provider-neutral inputs and outputs for a future message-routing boundary.
 * These contracts describe decisions only; they perform no classification, workflow execution, or AI invocation.
 */
import type { AiMessageContext } from "../types/ai.js";
import type { ConversationState } from "../types/conversation-state.js";
import type { Intent } from "../types/intent.js";
import type { BookingStep, WorkflowContext } from "../types/workflow.js";
import type { NormalizedMessage } from "../whatsapp/whatsapp.types.js";

/** The strategy that produced a future routing decision. */
export const routingSources = ["deterministic", "ai", "hybrid", "unknown"] as const;
export type RoutingSource = (typeof routingSources)[number];

/** A structured workflow that may be selected independently from a patient intent. */
export const workflowTypes = ["none", "appointment_booking", "appointment_cancellation", "appointment_reschedule", "human_handoff", "payment", "follow_up"] as const;
export type WorkflowType = (typeof workflowTypes)[number];

/** Stable, non-patient-facing categories for future routing diagnostics. */
export const routingReasonCodes = ["unclassified", "message_content", "conversation_context", "workflow_context", "strategy_fallback"] as const;
export type RoutingReasonCode = (typeof routingReasonCodes)[number];

/** Explains a route for observability without exposing it to patients. */
export interface RoutingReason {
  code: RoutingReasonCode;
  detail: string | null;
}

/** Context made available to a future router after inbound-message normalization. */
export interface RouterInput {
  message: NormalizedMessage;
  currentConversationState: ConversationState;
  currentIntent: Intent | null;
  currentBookingStep: BookingStep | null;
  workflowContext: WorkflowContext;
  recentMessages: readonly AiMessageContext[];
}

/** A provider-neutral routing decision; later application code owns execution of every recommended next step. */
export interface RouterDecision {
  intent: Intent;
  confidence: number;
  source: RoutingSource;
  shouldCallAI: boolean;
  shouldQueryKnowledge: boolean;
  shouldContinueWorkflow: boolean;
  shouldStartWorkflow: boolean;
  workflowType: WorkflowType;
  routingReason: RoutingReason;
}
