# Conversation Lifecycle

This document defines the intended lifecycle for a patient conversation. It is a design specification only: it does not implement state transitions, messages, routing, persistence, or staff notifications.

## Overall flow

1. A patient sends a first message.
2. The system identifies an existing patient by phone or creates a patient record, then creates an active conversation.
3. The AI detects language and identifies the current intent.
4. The conversation enters an answering, information-collection, booking, or human-handoff path.
5. The system may create or update a lead, appointment, follow-up, or human handoff as the conversation requires.
6. The conversation completes once its immediate purpose is resolved; a system process may later archive it.

The same conversation remains open while intent changes. A new interaction from the same patient may create a new conversation after a prior one is completed or archived.

## Conversation states

### `new`

- Purpose: represent a newly created conversation before it has progressed.
- Entry: first inbound message creates the conversation.
- Exit: language and an initial intent are assessed, or a handoff is needed immediately.
- Allowed transitions: `collecting_information`, `answering_questions`, `booking`, `waiting_for_human`.
- Disallowed transitions: `completed`, `archived`, and `awaiting_confirmation` directly from creation.

### `collecting_information`

- Purpose: collect details necessary to answer, qualify a lead, or continue booking.
- Entry: the current request lacks information such as service interest, branch, doctor, or scheduling preference.
- Exit: enough information is available, the patient changes topic, or human help is required.
- Allowed transitions: `answering_questions`, `booking`, `waiting_for_human`, `completed`.
- Disallowed transitions: `archived` directly; information collection must first be completed or explicitly resolved.

### `answering_questions`

- Purpose: provide clinic-data-backed informational responses.
- Entry: an informational intent is identified and no additional required details are missing.
- Exit: the patient asks to book, more information becomes necessary, a handoff is needed, or the question is resolved.
- Allowed transitions: `collecting_information`, `booking`, `waiting_for_human`, `completed`.
- Disallowed transitions: `awaiting_confirmation` unless a booking flow has first created an appointment request.

### `booking`

- Purpose: gather and coordinate the information required to request an appointment.
- Entry: the patient requests a booking or a qualified lead is ready to proceed.
- Exit: an appointment request is created, details are missing, the patient abandons the request, or staff must take over.
- Allowed transitions: `collecting_information`, `awaiting_confirmation`, `waiting_for_human`, `completed`.
- Disallowed transitions: `archived` directly and `answering_questions` only when the booking path has been explicitly paused for a new question.

### `awaiting_confirmation`

- Purpose: hold a proposed or requested appointment while confirmation is pending.
- Entry: the booking flow has produced an appointment request or proposed slot.
- Exit: the patient, receptionist, or external booking system confirms, changes, or cancels the request.
- Allowed transitions: `booking`, `waiting_for_human`, `completed`.
- Disallowed transitions: `collecting_information` unless confirmation is withdrawn and booking information must be collected again; `archived` directly.

### `waiting_for_human`

- Purpose: indicate that staff own the next response through an active human handoff.
- Entry: a handoff is created for safety, patient request, complaint, exception, or technical reason.
- Exit: staff resolve the handoff, after which the conversation either resumes or completes.
- Allowed transitions: `collecting_information`, `answering_questions`, `booking`, `completed`.
- Disallowed transitions: `archived` while an active handoff remains unresolved.

### `completed`

- Purpose: record that the immediate conversation goal has been resolved.
- Entry: an informational answer is complete, a booking outcome is settled, a handoff is resolved, or the patient declines further action.
- Exit: a new patient message may reactivate the conversation into `answering_questions`, `collecting_information`, or `booking`; a system archival process may move it to `archived`.
- Allowed transitions: `answering_questions`, `collecting_information`, `booking`, `archived`.
- Disallowed transitions: `awaiting_confirmation` without first reopening a booking path; `waiting_for_human` without creating a new handoff.

### `archived`

- Purpose: retain an inactive completed conversation outside active processing.
- Entry: a system archival process archives a completed, inactive conversation.
- Exit: none. A new inbound message creates a new conversation rather than changing an archived record.
- Allowed transitions: none.
- Disallowed transitions: every state, and no new messages may be attached after archival.

## Transition rules

- A conversation must exist before it can enter any state other than `new`.
- Each state change has a recorded owner; no state change is implied only by a clinic-data lookup.
- A human handoff requires an active conversation and creates or links one `HumanHandoff` record.
- While state is `waiting_for_human`, the AI must not send substantive patient responses. Staff own the conversation until the handoff is resolved.
- When staff resolve a handoff, they determine whether the next state is `collecting_information`, `answering_questions`, `booking`, or `completed`.
- Creating, confirming, cancelling, or completing an appointment does not automatically complete the conversation. The immediate patient interaction must also be resolved.
- Only a completed, inactive conversation may be archived. Archived conversations are immutable for new-message purposes.

## Intent behavior

`activeIntent` represents the patient’s current goal, not a permanent conversation category. It may change at any time without changing the conversation ID or patient relationship.

| Intent | Typical lifecycle effect |
| --- | --- |
| `book_appointment` | Enters or resumes `booking`; may progress to `awaiting_confirmation`. |
| `pricing`, `services`, `doctor_information`, `clinic_hours`, `location`, `insurance` | Normally enters `answering_questions`; may move to `collecting_information` if a personalized answer needs details. |
| `cancellation`, `reschedule` | Enters `collecting_information` or `booking` depending on the appointment details available. |
| `emergency` | Requires safety assessment and generally enters `waiting_for_human` when escalation is required. |
| `human` | Creates a human handoff and enters `waiting_for_human`. |
| `unknown` | Remains in `new` briefly or enters `collecting_information` to clarify the request. |

For example, a patient can ask about whitening (`pricing`), decide to book (`book_appointment`), and then raise an urgent concern (`emergency`) within one conversation. Each new message may update the active intent; the conversation does not need to be recreated.

## Human handoff lifecycle

1. The AI, patient, receptionist, or external safety signal identifies a handoff reason.
2. A `HumanHandoff` record is created with `pending` status and the conversation enters `waiting_for_human`.
3. Reception assigns or accepts the handoff; staff become responsible for patient-facing responses.
4. The handoff is resolved only after staff record an outcome.
5. Staff may return the conversation to the AI for a defined next step, or mark the interaction completed. The AI may resume only after the active handoff is resolved.

Only one active (`pending`, `assigned`, or `in_progress`) handoff may exist for a conversation at a time.

## Lead lifecycle

- Create a lead when a patient shows a meaningful service interest, requests consultation or booking, or asks for commercial follow-up.
- Update a lead as interest, preferred clinic IDs, qualification details, or its status changes.
- Mark a lead `qualified` when sufficient interest and contact or appointment-relevant information has been collected.
- Mark a lead `lost` when the patient declines, is unreachable after the clinic’s future follow-up policy, or chooses not to proceed.
- Convert a lead when an appointment is created; the patient may still have additional leads over time for other services or future interest.

Lead creation and status updates do not require the conversation to be in a single dedicated state. They can occur while collecting information, answering questions, or booking.

## Appointment lifecycle

Appointment status progresses independently of conversation state:

```text
requested → pending_confirmation → confirmed → completed
                                  ↘ cancelled
confirmed → cancelled | no_show
```

- A patient, AI, receptionist, or external booking system may create a `requested` appointment, subject to future validation.
- A receptionist or external booking system moves an appointment to `pending_confirmation` or `confirmed`.
- The patient may trigger a cancellation or reschedule request, but a receptionist or external system owns the resulting appointment status change.
- A receptionist or external system records `completed`, `cancelled`, or `no_show` after the appointment outcome is known.

All appointment references must remain valid: `doctorId`, `branchId`, and `serviceId` point to clinic data, and `patientId` points to a patient.

## Follow-up lifecycle

- Create a follow-up for an unanswered inquiry, consultation reminder, missed appointment, post-treatment check-in, or an explicit lead or appointment action.
- A receptionist, external system, or future job system owns scheduling and cancellation; the AI may identify that a follow-up is appropriate but does not autonomously contact a patient.
- Mark a follow-up `completed` once the intended contact or check-in is recorded; mark it `cancelled` when no longer needed; mark it `overdue` after its scheduled time passes without completion.
- Each follow-up belongs to a patient and references at least one lead or appointment. It may reference both.

## Transition ownership

| Transition or action | Primary owner |
| --- | --- |
| Patient creation or lookup after an inbound message | System |
| Conversation creation and initial `new` state | System |
| Language detection and initial intent identification | AI |
| Informational state changes and clarification requests | AI |
| Patient’s intent change | Patient, detected by AI |
| Lead creation or qualification proposal | AI; receptionist confirms commercial exceptions |
| Appointment request | AI, patient, or receptionist |
| Appointment confirmation and final status | Receptionist or external booking system |
| Human handoff creation | AI, patient, receptionist, or external safety signal |
| Human-handoff assignment and resolution | Receptionist |
| Follow-up scheduling, cancellation, and completion | Receptionist or external system |
| Conversation completion | AI or receptionist |
| Conversation archival | System |

## Lifecycle invariants

- Every message belongs to exactly one conversation.
- Every conversation belongs to exactly one patient.
- Conversation IDs, patient IDs, and patient phone numbers never change after creation.
- Intent may change during an active conversation.
- Only one active human handoff may exist for a conversation.
- `waiting_for_human` requires an unresolved active handoff; unresolved handoffs prevent substantive AI replies.
- Archived conversations cannot receive new messages or transition to another state.
- A patient can have multiple leads, appointments, conversations, and follow-ups over time.
- Every appointment has valid patient, doctor, branch, and service references.
- Every follow-up references a patient and at least one lead or appointment.

## Assumptions

- `completed` conversations may be reopened by a new inbound message before archival; archived conversations are not reopened.
- Availability, booking confirmation, and appointment status updates will later involve a receptionist or external booking system.
- Safety classification may require immediate human handoff, but the exact detection and notification mechanisms are intentionally unspecified.
