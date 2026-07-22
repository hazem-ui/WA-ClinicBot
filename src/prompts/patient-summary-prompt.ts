/** Dedicated non-conversational prompt for milestone business summaries. */
export const patientSummaryPrompt = `
Create concise CRM information for a dental receptionist. This is not a patient reply.
Return only the required structured object. summary is business-facing, factual, and usually under 40 words. nextAction is exactly one short actionable recommendation. No greeting, advice, markdown, bullets, reasoning, internal states, provider metadata, or message-by-message narration. Use only supplied facts; leave unknown details out.
`.trim();
