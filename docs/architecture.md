# Architecture: Ownership, Persistence, and Invariants

This document is the authoritative design reference for data ownership, persistence boundaries, mutation rules, and invariants. It defines intended responsibilities only; it does not implement loading, validation, database access, or application behavior.

## Reusable template boundary

`src/` contains reusable application code shared across clinics. It must not contain clinic-specific identity, service, doctor, pricing, policy, insurance, FAQ, or safety values.

`clinic-data/` contains all client-specific clinic configuration. For a new clinic, the intended changes are normally limited to `clinic-data/` and `.env`; the reusable application code remains unchanged. The future direction is: clinic-data JSON → reusable TypeScript types → schema validation → knowledge loader → knowledge service → workflows and AI.

## Data ownership

| Object | Authoritative owner | Purpose | Create | Modify | Delete / archive |
| --- | --- | --- | --- | --- | --- |
| Patient | Future runtime persistence | Identifies a person and their contact preferences. | System after an inbound interaction; receptionist may create manually later. | AI may propose preference updates; receptionist or patient confirms sensitive changes. | Not deleted by normal application flow; future retention policy governs archival. |
| Conversation | Future runtime persistence | Tracks one patient interaction and its lifecycle state. | System. | AI, receptionist, or system according to lifecycle ownership. | System archives completed inactive conversations. |
| Message | Future runtime persistence | Records one inbound or outbound communication. | Transport/system on receipt or send; receptionist may create human messages. | Delivery status may be updated by system; message content is otherwise immutable. | Not deleted by normal flow; retention policy governs archival. |
| Lead | Future runtime persistence | Tracks a commercial opportunity for a patient. | AI or receptionist. | AI and receptionist. | Not normally deleted; receptionist may mark it lost or archive it under future retention rules. |
| Appointment | Future runtime persistence | Records a requested or scheduled clinic visit. | AI, receptionist, patient request, or external booking system. | Receptionist or external booking system owns confirmed status changes. | Not deleted by normal flow; status becomes cancelled or no-show. |
| FollowUp | Future runtime persistence | Tracks a future or completed contact action for a lead or appointment. | AI may identify need; receptionist or external system creates it. | Receptionist or external system. | Receptionist or external system cancels; retention policy governs archival. |
| HumanHandoff | Future runtime persistence | Transfers active conversation responsibility to staff. | AI, patient request, receptionist, or external safety signal. | Receptionist or system. | Resolved or closed by receptionist/system; retained for audit. |
| Clinic | `clinic-data/clinic.json` | Owns clinic identity, contact channels, languages, and brand information. | Clinic administrator. | Clinic administrator. | Clinic administrator replaces or retires the configuration. |
| Branch | `clinic-data/branches.json` | Owns branch locations, hours, accessibility, and local contact data. | Clinic administrator. | Clinic administrator. | Clinic administrator retires a branch configuration. |
| Doctor | `clinic-data/doctors.json` | Owns doctor profile, specialty, schedule, and branch assignment. | Clinic administrator. | Clinic administrator. | Clinic administrator retires the profile; historical runtime IDs remain referenced. |
| Service | `clinic-data/services.json` | Owns clinical treatment descriptions and availability. | Clinic administrator. | Clinic administrator. | Clinic administrator retires the service configuration. |
| Pricing | `clinic-data/pricing.json` | Owns commercial pricing linked to a service. | Clinic administrator. | Clinic administrator. | Clinic administrator retires the pricing configuration. |
| FAQ | `clinic-data/faq.json` | Owns concise patient-facing answers that reference authoritative data. | Clinic administrator. | Clinic administrator. | Clinic administrator retires the FAQ entry. |
| Policies | `clinic-data/policies.json` | Owns operational clinic rules. | Clinic administrator. | Clinic administrator. | Clinic administrator replaces or retires policy content. |
| Safety | `clinic-data/safety.json` | Owns clinic-approved AI response boundaries and escalation actions. | Clinic administrator with appropriate clinical review. | Clinic administrator with appropriate clinical review. | Clinic administrator replaces or retires safety rules. |

## Field ownership and mutation rules

| Field or group | Owner | Mutability and update rule |
| --- | --- | --- |
| `Patient.id` | System | Required and immutable after creation. |
| `Patient.phone` | System | Required, unique patient identifier, and immutable after creation. |
| `Patient.name` | Patient / receptionist | Optional initially; may be updated when corrected or supplied by the patient. |
| Patient language, communication mode, branch/doctor/time/service preferences, and follow-up consent | Patient; AI or receptionist records it | Nullable or changeable as the patient states a new preference; no clinic object is embedded. |
| Patient timestamps | System | Created timestamp is immutable; update and last-contact timestamps are system-managed. |
| `Conversation.id` and `Conversation.patientId` | System | Required and immutable after creation. |
| `Conversation.state` | AI, receptionist, or system | Changes only through the documented lifecycle and its named owner. |
| `Conversation.detectedLanguage` | AI | May be refined as confidence or the patient’s stated preference changes. |
| `Conversation.activeIntent` | AI | May change repeatedly as the patient’s current goal changes. |
| `Conversation.assignedHumanHandoffId` | System / receptionist | Null when no active handoff; set only for the active handoff and cleared or retained according to future audit design after resolution. |
| Message sender, content, media URL, and timestamp | Transport/system or human sender | Immutable after recording. |
| `Message.deliveryStatus` | System / external transport | May progress as transport events are received. |
| Lead interest fields, score, notes, and status | AI / receptionist | May change as the opportunity is qualified; clinic references remain IDs. |
| Appointment clinic IDs and scheduled time | Receptionist / external booking system | May change only through a confirmed booking or reschedule process. |
| `Appointment.status` | Receptionist / external booking system | Progresses through the documented appointment lifecycle; patients request but do not directly set final status. |
| Follow-up reason, schedule, and status | Receptionist / external system | May change until completed or cancelled; related IDs remain references. |
| Human handoff reason and creation time | AI, patient, receptionist, or safety signal | Recorded at creation and immutable for audit context. |
| `HumanHandoff.assignedTo`, status, resolution time, and internal notes | Receptionist / system | Updated by staff workflow until resolved or closed. |
| Clinic-data IDs | Clinic administrator | Stable and never repurposed for a different entity. |
| Clinic-data descriptive, policy, commercial, and schedule fields | Clinic administrator | Updated only in the JSON file that owns the information; future validation publishes a consistent configuration. |

## Persistence boundaries

### `clinic-data/`: static clinic configuration

Clinic data changes when the clinic changes, not as patients interact with the bot. It is the source of truth for:

- `clinic.json`: identity, communications, languages, and brand information.
- `branches.json`: locations, branch hours, accessibility, and branch contact details.
- `doctors.json`: doctor profiles, specialties, schedules, and branch assignments.
- `services.json`: clinical treatment information, eligibility context, and service availability.
- `pricing.json`: commercial pricing and pricing models linked to service IDs.
- `insurance.json`: coverage-handling information.
- `policies.json`: booking, payment, confirmation, and operational rules.
- `faq.json`: concise patient-facing answers that summarize other authoritative sources.
- `safety.json`: AI response boundaries and escalation actions.

Clinic-data must never store runtime patient information, conversation history, appointment events, leads, follow-ups, or human-handoff records.

### Supabase: future runtime application data

Supabase is the planned persistence boundary for continuously changing runtime data: patients, conversations, messages, appointments, leads, follow-ups, and human handoffs. It references clinic configuration by stable IDs; it does not become a second source of truth for clinic identity, schedules, services, pricing, policies, or safety rules.

No Supabase schema, database connection, or persistence implementation exists in this project stage.

### Source-of-truth rules

- One fact has one authoritative owner. Information may be referenced elsewhere by ID or summarized for display, but must not be independently maintained in multiple places.
- Pricing belongs in `pricing.json`; service records link to it by `pricingId`.
- Doctor schedules belong in `doctors.json`; branch opening hours belong in `branches.json`.
- Conversation history, patient preferences, lead status, appointment events, follow-ups, and handoffs belong in future runtime persistence.
- FAQs summarize authoritative clinic data and must not introduce competing commercial, operational, or clinical rules.
- Runtime records may store clinic IDs needed for historical relationships, but must not duplicate mutable clinic configuration objects.

## Relationships

| Relationship | Cardinality | Rule |
| --- | --- | --- |
| Patient → Conversation | 1 → many | Each conversation belongs to exactly one patient. |
| Conversation → Message | 1 → many | Each message belongs to exactly one conversation. |
| Patient → Lead | 1 → many | A patient may have several leads over time. |
| Patient → Appointment | 1 → many | A patient may have several appointments over time. |
| Lead → FollowUp | 0 → many | A lead may have no follow-ups or many. |
| Appointment → FollowUp | 0 → many | An appointment may have no follow-ups or many. |
| Conversation → active HumanHandoff | 0 → 1 | A conversation has at most one unresolved active handoff. Historical resolved handoffs may be retained. |
| Appointment → Doctor / Branch / Service | many → 1 each | `doctorId`, `branchId`, and `serviceId` must refer to existing clinic-data IDs. |
| Lead → Doctor / Branch / Service | many → 0..1 each | Interest references may be null until known and otherwise must use clinic-data IDs. |

## Invariants

- IDs are globally unique within their entity type and are never repurposed.
- Patient phone number uniquely identifies a patient in the runtime system and is immutable after creation.
- Patient, conversation, message, lead, appointment, follow-up, and human-handoff IDs never change after creation.
- Every conversation belongs to exactly one patient; every message belongs to exactly one conversation.
- A conversation has one active `ConversationState` at a time. Its state changes only under the lifecycle rules.
- Intent may change repeatedly within the same conversation; the conversation ID does not change because intent changes.
- Only one active human handoff may exist for a conversation. An unresolved handoff requires `waiting_for_human` and prevents substantive AI replies.
- Archived conversations cannot receive messages or re-enter an active state.
- An appointment’s patient, doctor, branch, and service references must all remain valid.
- A follow-up belongs to one patient and must reference at least one lead or appointment; it may reference both.
- Clinic-data must never contain runtime patient or interaction data.
- Runtime persistence must not duplicate clinic configuration as independently mutable records.
- Pricing, policy, safety, service, schedule, and FAQ information must remain consistent with their designated source files.

## Lifecycle ownership

| Action | Owner |
| --- | --- |
| Create or look up patient after inbound message | System |
| Create conversation and set initial `new` state | System |
| Detect language | AI |
| Detect and update active intent | AI |
| Request clarification and update informational conversation state | AI |
| Create or update a lead | AI or receptionist |
| Create appointment request | AI, patient request, receptionist, or external booking system |
| Confirm, cancel, reschedule, complete, or mark no-show appointment | Receptionist or external booking system |
| Create human handoff | AI, patient request, receptionist, or external safety signal |
| Assign and resolve human handoff | Receptionist or system |
| Create, schedule, cancel, or complete follow-up | Receptionist or external system |
| Complete conversation | AI or receptionist |
| Archive completed inactive conversation | System |
| Change clinic-data configuration | Clinic administrator |

## Future extension guidelines

When adding a runtime object, use stable IDs for relationships, keep it database-agnostic at the contract level, and avoid embedding clinic objects. Prefer extending an existing runtime model when it represents the same lifecycle responsibility; create a new model only for a distinct owned record.

When adding clinic configuration, place each value in the file that owns its domain, retain stable IDs, and avoid duplication across JSON files. Any new patient-facing summary should reference authoritative data rather than become a competing source of truth.

## Assumptions

- “Clinic administrator” denotes the future authorized operator of clinic configuration; no administration interface is defined here.
- Supabase is the intended future runtime persistence boundary, but its schema, retention policy, and access controls are out of scope.
- Historical runtime records retain clinic IDs even if a clinic-data entity is later retired; the future data-contract and persistence design will define how historical display data is handled.
