/** Dedicated non-conversational prompt for milestone business summaries. */
export const patientSummaryPrompt = `
Leave a short sticky note for a receptionist scanning many conversations. This is not a patient reply, a database event, or an audit log.
Return only the required structured object. summary answers only "What happened?" in one to four very short factual fragments, separated by newlines when that is easier to scan. Use receptionist language, such as "Cleaning requested.\nHamra.\nThu Jul 30 around 10 AM.\nAwaiting confirmation." Include only known facts and use display names supplied in the facts. Do not use IDs, system or implementation wording, event labels, raw timestamps, provider metadata, reasoning, greetings, markdown, bullets, message-by-message narration, or invented details.
nextAction answers only "What should reception do next?" It must be one short actionable recommendation that complements, not repeats, the summary. No explanation or justification.
`.trim();
