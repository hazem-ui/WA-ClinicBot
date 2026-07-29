/**
 * Centralizes environment-variable access for the application.
 * It validates required startup configuration before future integrations use it.
 * This module exposes configuration only and does not initialize Supabase.
 */
import "dotenv/config";

const requiredEnvironmentVariables = [
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "WHATSAPP_WEBHOOK_VERIFY_TOKEN",
  "WHATSAPP_ACCESS_TOKEN",
  "WHATSAPP_PHONE_NUMBER_ID"
] as const;

function requireEnvironmentVariables(): Record<(typeof requiredEnvironmentVariables)[number], string> {
  const missing = requiredEnvironmentVariables.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing required environment variable(s): ${missing.join(", ")}. Add them to .env before starting the application.`);
  }

  return Object.fromEntries(requiredEnvironmentVariables.map((name) => [name, process.env[name]!.trim()])) as Record<
    (typeof requiredEnvironmentVariables)[number],
    string
  >;
}

function parsePort(value: string | undefined): number {
  const port = Number(value ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be an integer between 1 and 65535.");
  return port;
}

function parsePositiveInteger(value: string | undefined, fallback: number, variableName: string): number {
  const parsed = Number(value ?? fallback);
  if (!Number.isInteger(parsed) || parsed < 1) throw new Error(`${variableName} must be a positive integer.`);
  return parsed;
}

const required = requireEnvironmentVariables();

export const env = {
  nodeEnv: process.env.NODE_ENV?.trim() || "development",
  port: parsePort(process.env.PORT),
  supabaseUrl: required.SUPABASE_URL,
  supabaseAnonKey: required.SUPABASE_ANON_KEY,
  supabaseServiceRoleKey: required.SUPABASE_SERVICE_ROLE_KEY,
  whatsappWebhookVerifyToken: required.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
  whatsappAccessToken: required.WHATSAPP_ACCESS_TOKEN,
  whatsappPhoneNumberId: required.WHATSAPP_PHONE_NUMBER_ID,
  whatsappGraphApiVersion: process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || "v25.0",
  openAiApiKey: process.env.OPENAI_API_KEY?.trim() || null,
  openAiModel: process.env.OPENAI_MODEL?.trim() || "gpt-5-mini",
  openAiTimeoutMs: parsePositiveInteger(process.env.OPENAI_TIMEOUT_MS, 15_000, "OPENAI_TIMEOUT_MS"),
  recentMessageLimit: parsePositiveInteger(process.env.RECENT_MESSAGE_LIMIT, 12, "RECENT_MESSAGE_LIMIT"),
  googleClientEmail: process.env.GOOGLE_CLIENT_EMAIL?.trim() || null,
  googlePrivateKey: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim() || null,
  googleSheetId: process.env.GOOGLE_SHEET_ID?.trim() || null,
  googleCalendarId: process.env.GOOGLE_CALENDAR_ID?.trim() || null
} as const;
