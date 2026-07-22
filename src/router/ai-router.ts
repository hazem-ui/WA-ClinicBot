/**
 * Adds AI classification only after deterministic routing declines to decide.
 * It never produces patient-facing text or executes the recommended route.
 */
import { routeDeterministically } from "./deterministic-router.js";
import { Intent } from "../types/intent.js";
import type { RouterDecision, RouterInput } from "./router.types.js";

/** Minimal AI Service capability required by the router; it keeps the router provider-neutral and testable. */
export interface AiRoutingClient {
  route(input: RouterInput): Promise<{ ok: true; data: RouterDecision } | { ok: false }>;
}

function aiUnavailableDecision(): RouterDecision {
  return {
    intent: Intent.Unknown,
    confidence: 0,
    source: "unknown",
    shouldCallAI: true,
    shouldQueryKnowledge: false,
    shouldContinueWorkflow: false,
    shouldStartWorkflow: false,
    workflowType: "none",
    routingReason: { code: "strategy_fallback", detail: "ai_routing_unavailable" }
  };
}

/** Routes a message through deterministic matching first, then asks the existing AI Service only for ambiguous classification. */
export async function routeWithAI(input: RouterInput, client?: AiRoutingClient): Promise<RouterDecision> {
  const deterministic = routeDeterministically(input);
  if (deterministic.routingReason.detail !== "fallback_to_ai") return deterministic;

  const aiClient = client ?? (await import("../ai/index.js")).aiService;
  const result = await aiClient.route(input);
  return result.ok ? result.data : aiUnavailableDecision();
}

/** Stable namespace for future callers that prefer a named AI-router boundary. */
export const aiRouter = { route: routeWithAI } as const;
