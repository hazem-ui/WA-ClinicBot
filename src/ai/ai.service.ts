/**
 * Defines the application's sole public boundary for generating structured AI results.
 * It selects an internal provider and emits safe operational logs without prompt or patient content.
 * Future callers depend only on this service and the reusable AI contracts.
 */
import type { AiInput } from "../types/index.js";
import type { RouterInput } from "../router/router.types.js";
import { logger } from "../utils/logger.js";
import { OpenAiProvider } from "./openai.provider.js";
import type { AiGenerationResult, AiProvider, AiRoutingGenerationResult, PatientSummaryInput, PatientSummaryResult } from "./types.js";

class AiService {
  constructor(private readonly provider: AiProvider) {}

  /** Generates one structured, provider-neutral AI result from a complete AI input contract. */
  async generate(input: AiInput): Promise<AiGenerationResult> {
    const startedAt = Date.now();
    logger.info("AI generation requested.");

    const result = await this.provider.generate(input);
    const durationMs = Date.now() - startedAt;
    if (!result.ok) {
      logger.error(`AI generation failed: outcome=${result.error.code}, duration=${durationMs}ms.`);
      return result;
    }

    logger.info(`AI generation completed: duration=${durationMs}ms.`);
    return result;
  }

  /** Generates a routing decision only; it never requests a patient-facing reply. */
  async route(input: RouterInput): Promise<AiRoutingGenerationResult> {
    logger.info("AI router invoked.");
    const result = await this.provider.route(input);
    if (!result.ok) {
      logger.error(`AI routing failed: outcome=${result.error.code}.`);
      return result;
    }
    logger.info(`AI routing completed: intent=${result.data.intent}, confidence=${result.data.confidence}.`);
    return result;
  }

  async summarize(input: PatientSummaryInput): Promise<PatientSummaryResult> {
    const result = await this.provider.summarize(input);
    if (!result.ok) logger.warn(`Patient summary failed: outcome=${result.error.code}.`);
    return result;
  }
}

/** The one public AI service instance for future application workflows. */
export const aiService = new AiService(new OpenAiProvider());
