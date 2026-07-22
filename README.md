# WA Dental Bot

This repository is an initial reusable TypeScript template for a WhatsApp dental clinic assistant. It currently starts an Express server, exposes `GET /health`, receives WhatsApp webhook events, and routes incoming text messages through a one-message AI workflow before requesting an outbound reply. A narrow server-only persistence layer is available, but it is deliberately not connected to the live workflow, calendar, or conversation progression yet.

## Template boundaries

- `src/` contains reusable application code shared across clinics.
- `clinic-data/` contains the client-specific clinic information: identity, branches, doctors, services, pricing, insurance, policies, FAQs, and safety boundaries.

When onboarding a new clinic, the intended changes are normally limited to `clinic-data/` and `.env`. Clinic data is loaded and lightly validated from its JSON source files; persistence repositories are server-only and remain disconnected until the workflow integration phase.

Application code sends WhatsApp operations only through `outboundMessageService` from `src/messaging/`. The WhatsApp transport client, Graph API details, and credentials are internal implementation details.

## Future AI behavior

`src/prompts/system-prompt.ts` owns the one permanent instruction set for AI requests. `src/types/ai.ts` owns the structured `AiInput` and `AiOutput` contracts: integrations provide structured context and consume the structured result rather than parse free-form text. Action flags are recommendations only; workflow code remains responsible for execution. The dispatcher delegates incoming text messages to the AI orchestrator, which retrieves relevant facts only through `knowledgeService`, calls `aiService.generate(input)`, and requests delivery through `outboundMessageService`. The internal provider owns the selected model, SDK, prompt construction, and response parsing. Future providers can implement the internal provider contract without changing callers.

## AI smoke test

After setting `OPENAI_API_KEY` in the ignored `.env`, run `npm run ai:smoke-test`. This development-only command retrieves the opening-hours FAQ through `knowledgeService`, calls `aiService.generate`, and prints the resulting structured `AiOutput`. `OPENAI_TIMEOUT_MS` defaults to 15000 and the provider performs no automatic retries. The command verifies the AI pipeline independently before any dispatcher, webhook, or WhatsApp integration.

## Development AI console

Run `npm run ai:chat` to interact with the AI from the terminal while developing prompts, personality, and safety behavior. Each entry is converted into a simulated normalized patient message and passes through the AI orchestrator and AI service, but never invokes webhooks, Cloudflare, WhatsApp, or Meta. A console launch starts with a fresh simulated patient, and `reset` starts another. When the AI returns Conversation Assistance, the console displays its patient-facing suggestions for manual evaluation only; it remains non-interactive, and WhatsApp rendering will be added separately. Type `exit` to quit; `help` and `clear` are also available. The console must never be used in production.

## Environment configuration

Copy `.env.example` to the ignored `.env` file and set `NODE_ENV`, `PORT`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_ACCESS_TOKEN`, and `WHATSAPP_PHONE_NUMBER_ID`. Obtain the Supabase URL and keys from **Project Settings → API** in the Supabase Dashboard. In Meta's WhatsApp Cloud API settings, obtain the server-only access token and phone-number ID; choose a private verification token and enter the same value in Meta's webhook configuration. `WHATSAPP_GRAPH_API_VERSION` is a non-secret version selector for the Meta Graph API.

`.env.example` contains placeholders only and is safe to commit. `.env` must never be committed. The service validates the required Supabase and Meta variables at startup. The internal persistence adapter uses the server-only Supabase service-role key and is not exposed to browser or transport code.

## Project structure

```text
wa-dental-bot/
├── src/
│   ├── server.ts
│   ├── config/ routes/ whatsapp/ engine/ workflows/
│   ├── knowledge/
│   │   ├── knowledge.loader.ts
│   │   ├── knowledge.service.ts
│   │   ├── knowledge.validation.ts
│   │   └── knowledge.types.ts
│   ├── prompts/ database/ calendar/ sheets/ jobs/ services/ types/ utils/
├── clinic-data/
│   ├── README.md
│   └── clinic.json branches.json doctors.json services.json pricing.json insurance.json policies.json faq.json safety.json
├── docs/  tests/  .env  .env.example  .gitignore  package.json  tsconfig.json
└── README.md
```

## Run locally

```bash
npm run dev
```

Then visit `http://localhost:3000/health`.
