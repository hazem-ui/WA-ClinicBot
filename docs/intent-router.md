# Intent Router

The Intent Router is an operational safety gate after an inbound message is normalized and conversation context is loaded. It does not own normal patient intent or conversation.

It may intercept only explicit human requests, high-confidence emergency situations, and future internal operational commands. Its decisions are provider-neutral recommendations; later application code owns execution.

The AI receptionist owns every normal patient conversation, including greetings, pricing, services, booking, cancellation dialogue, rescheduling dialogue, clinic information, objections, and free conversation. The state machine continues to validate any conversationally proposed state changes.

Routing does not replace the AI, transition engine, or persistence:

- Router: chooses the next application path.
- AI: produces a natural patient-facing response.
- Transition Engine: accepts or rejects proposed state changes.
- Persistence: stores accepted state and messages.

The deterministic stage recognizes only unmistakable operational interception phrases. Normal messages fall through directly to the AI receptionist, which continues to understand intent and generate replies. The standalone AI routing classifier remains available for future operational work but is not part of the live conversational path.

For each inbound text message, the live pipeline is: persist and load conversation context, operational-route check, existing AI receptionist and knowledge retrieval, transition-engine validation, then persistence of accepted state and messages. Operational workflows are not implemented yet, so an interception is recorded as a routing recommendation without changing the existing workflow execution path. The AI orchestrator owns replies and conversational intent, the transition engine owns state acceptance, and repositories own persistence.

Any future token optimization must preserve this conversation-first patient experience.
