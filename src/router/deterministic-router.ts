/**
 * Provides conservative, pure operational interception for unmistakable safety or human requests.
 * Normal patient conversation deliberately falls through to the AI receptionist.
 */
import { Intent } from "../types/intent.js";
import type { RouterDecision, RouterInput, WorkflowType } from "./router.types.js";

function normalizedText(input: RouterInput): string {
  return (input.message.text ?? "").trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function hasWord(text: string, word: string): boolean {
  return new RegExp(`\\b${word}\\b`, "u").test(text);
}

function containsAny(text: string, phrases: readonly string[]): boolean {
  return phrases.some((phrase) => text.includes(phrase));
}

function decision(
  intent: Intent,
  confidence: number,
  shouldCallAI: boolean,
  shouldQueryKnowledge: boolean,
  shouldContinueWorkflow: boolean,
  shouldStartWorkflow: boolean,
  workflowType: WorkflowType,
  detail: string
): RouterDecision {
  return {
    intent,
    confidence,
    source: "deterministic",
    shouldCallAI,
    shouldQueryKnowledge,
    shouldContinueWorkflow,
    shouldStartWorkflow,
    workflowType,
    routingReason: { code: detail === "fallback_to_ai" ? "strategy_fallback" : "message_content", detail }
  };
}

function operationalDecision(intent: Intent, detail: string): RouterDecision {
  return decision(intent, 1, false, false, false, true, "human_handoff", detail);
}

/**
 * Intercepts only explicit human requests and high-confidence emergencies. It reads no external state and never calls AI, knowledge, or workflows.
 */
export function routeDeterministically(input: RouterInput): RouterDecision {
  const text = normalizedText(input);

  if (containsAny(text, ["emergency", "severe swelling", "uncontrolled bleeding"])) {
    return operationalDecision(Intent.Emergency, "matched_emergency_keyword");
  }
  if (containsAny(text, ["i want a human", "reception please", "receptionist please", "can someone call me"]) || hasWord(text, "receptionist")) {
    return operationalDecision(Intent.Human, "matched_human_keyword");
  }

  return decision(Intent.Unknown, 0, true, false, false, false, "none", "fallback_to_ai");
}

/** Stable namespace for future callers that prefer a named router boundary. */
export const deterministicRouter = { route: routeDeterministically } as const;
