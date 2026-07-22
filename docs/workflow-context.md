<!-- This document describes the contracts that will guide future conversation and booking progression. -->
<!-- It defines ownership only; it does not implement transitions, storage, or appointment creation. -->
<!-- The workflow context remains runtime-agnostic until the later state-management parts. -->

# Workflow Context

`ConversationState` remains deliberately small because it describes the overall lifecycle of a patient conversation: answering, collecting information, booking, waiting for a human, and so on. It must not encode every field or question within a booking.

`BookingStep` is the detailed progress marker used only while the conversation lifecycle is `booking`. It identifies the next booking value to collect: service, branch, preferred date, preferred time, optional doctor preference, patient name, review, or completion.

`WorkflowContext` stores the values collected along that path. Every field is nullable so a new workflow begins without assuming information that the patient has not supplied. The doctor ID is a preference, not a mandatory booking requirement; a future transition may collect it only when the patient asks for a doctor or the selected service requires a specialist.

Phone number is intentionally excluded. The WhatsApp sender identity already provides it, so asking for or duplicating it would be unnecessary.

Future state-transition work will use these contracts together:

```text
ConversationState → overall lifecycle
BookingStep       → next booking detail
WorkflowContext   → values collected so far
```

These contracts do not persist data, call the AI, access Supabase, or execute booking actions.
