<!-- This document summarizes the pure decision rules for lifecycle and booking transitions. -->
<!-- It describes validation only; no AI, persistence, appointment, or transport behavior is implemented here. -->
<!-- The engine applies deterministic results to supplied values and never reads external state. -->

# Transition Engine

`transitionConversation` is the authority for proposed conversation changes. A future AI may propose intent, lifecycle state, booking progress, and collected values; the transition engine accepts, adjusts, or rejects that proposal. A later persistence layer stores only the accepted result.

The engine is pure: it reads no files, knowledge, environment, network, AI, or database state; it generates no timestamps and mutates no input values.

## Lifecycle rules

The existing `ConversationState` enum remains the high-level lifecycle. Normal paths include `new → answering_questions → collecting_information → booking → awaiting_confirmation → completed`, with the documented alternate information, booking, human-handoff, and reopening paths.

An active conversation may enter `waiting_for_human`. Normal AI progression from that state is rejected until a future caller supplies an explicit human-resume authorization. `archived` conversations reject every transition. Completion requires a declared completion reason; direct `new → completed` remains invalid.

Booking may temporarily enter `answering_questions` only when the caller marks an explicit booking pause. This preserves the lifecycle document’s pause rule while allowing the valid path described for an informational interruption.

## Booking rules

While lifecycle state is `booking`, the engine computes the next missing value in this order:

```text
serviceId → branchId → preferredDate → preferredTime → doctorId (only when required) → patientName → review
```

`doctorPreferenceRequired` is the pure input that represents a prior determination that the patient requested a doctor or the selected service requires one. The engine deliberately does not inspect clinic data to make that determination. Phone number is never part of the context or progression because WhatsApp already owns the patient identity.

When all required request details are present, `completedBookingInformation` becomes `true` and the booking step becomes `review`. This is not an appointment, availability check, or booking confirmation; a caller may then propose `awaiting_confirmation`.

## Rejection behavior

Expected invalid proposals return a typed result with `accepted: false`, unchanged state, booking step, and context, plus a provider-neutral reason. Explicit context patches are applied immutably on acceptance; unsupported field names or invalid value shapes are rejected.
