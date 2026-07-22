<!-- This report records Part 12.5 integration validation for the first complete AI workflow. -->
<!-- It documents observed behavior and limitations; it does not add application behavior or operational data. -->
<!-- External provider calls were intercepted for transport tests, except for the documented OpenAI smoke test. -->

# Part 12.5 — End-to-End AI Workflow Validation

## Environment checks

| Check | Result |
| --- | --- |
| `npm run build` | Passed. |
| `npm run dev` | Passed on a temporary port; `GET /health` returned `200` with `{ "status": "ok" }`. |
| Existing development server | Running locally on port 3000 at validation time. |
| Cloudflare Tunnel process | Running at validation time and targeting the local server. |
| Required configuration | Supabase, WhatsApp, webhook verification, and OpenAI variables were present; values were not inspected or logged. |

## Automated pipeline scenarios

The successful scenarios used a temporary Express application with the real webhook route, normalizer, dispatcher, orchestrator, AI service, and outbound service. Only OpenAI and Meta HTTP calls were intercepted. Each request used a Meta-shaped raw webhook event and received `200 OK` before downstream work completed.

| Scenario | Result | Evidence checked |
| --- | --- | --- |
| Greeting | Passed | One normalized text event produced one valid structured AI result and one outbound text request. |
| Opening hours | Passed | The AI input contained `faq-opening-hours` from the Knowledge Service. A separate real OpenAI smoke test returned the supplied Hamra hours and cited that FAQ reference. |
| Veneers | Passed | The AI input contained `service-porcelain-veneers` from the Knowledge Service. |
| Booking request | Passed | The validated mock structured output used `book_appointment`, asked a follow-up question, and set `shouldScheduleAppointment` to `false`; no appointment path exists. |
| Severe swelling and bleeding | Passed after correction | The AI input now contains `safety-severe-bleeding` from the Knowledge Service. The validated mock emergency output used escalation fields and did not perform a diagnosis. |
| Request for receptionist | Passed | The validated mock output used the human-handoff recommendation fields. No Human Mode action was invoked. |
| Simulated OpenAI provider failure | Passed | The webhook still returned `200`; the patient-facing outbound payload was the natural holding reply with no technical wording. |

All six successful webhook scenarios reached the expected architecture boundary:

```text
Webhook → Normalizer → Dispatcher → AI Orchestrator → AI Service → OpenAI Provider
→ Outbound Message Service → WhatsApp Client
```

The failure scenario followed the same path through the orchestrator and sent the holding reply. Its returned in-memory `humanAttention` context was previously verified to retain the internal category, classification, and normalized original message without sending a notification or persisting data.

## Structured-output and knowledge checks

- All mocked successful provider responses passed the existing `AiOutput` validator before outbound delivery.
- The real `npm run ai:smoke-test` OpenAI request succeeded and returned a valid `AiOutput` with `clinic_hours`, `answering_questions`, and `faq-opening-hours`.
- The validation exposed a safety-context gap: the system prompt required supplied safety boundaries, but the orchestrator did not previously include them. This was corrected by supplying every configured safety rule through `knowledgeService.getSafety()` for each AI input.
- Source inspection confirmed that clinic-data loading remains confined to `src/knowledge/`; no other application layer imports clinic JSON or calls the loader directly.

## Logging and boundaries

Observed logs contained event counts, masked phone numbers, message IDs/types, outcomes, and durations. They did not contain prompt content, patient text, API keys, or authorization headers.

Source inspection also confirmed that the dispatcher calls only the AI orchestrator, the orchestrator calls the public AI and outbound services, the AI service selects the OpenAI provider, and the outbound service is the only caller of the WhatsApp client.

## Limitations and remaining manual validation

- The local Cloudflare process was observed, but the public tunnel URL was not independently invoked during this validation.
- Meta webhook subscription/verification status cannot be proven from the local repository; confirm it in Meta's dashboard using the public tunnel URL.
- No real WhatsApp message was sent to a development/test recipient, so a final manual device test is still required for Meta delivery, recipient eligibility, and public-tunnel reachability.
- The live OpenAI check covered the opening-hours scenario. The remaining scenario content was validated with provider responses intercepted so no test messages would reach a real recipient.
- Human attention remains transient metadata only. There is intentionally no receptionist notification, Human Mode, persistence, retry, appointment creation, or conversation history.

## Assumptions

- The existing configured credentials belong to the intended development environment; only their presence was checked.
- A single provider failure is classified as recoverable. Determining repeated provider failures requires retained state and remains out of scope.
