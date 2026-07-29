# Engineering Handbook

> Maintenance: This file evolves with the project. Add a principle only when new engineering knowledge is discovered; prefer extending an existing principle over duplicating it. Keep each principle short enough to reread in under one minute. Every future project task should update this file when it introduces a genuinely new principle or materially improves an existing one.

## System Design

### One Source of Truth

Every fact should have one authoritative owner.

#### Decision

Operational systems own operational facts; dashboards, caches, and integrations mirror them.
Derived views may be rebuilt, but the source of truth must not depend on them.

#### Questions

**Why?** Conflicting owners create impossible reconciliation problems.

**When should I duplicate data?** Only for a defined read, reporting, or delivery purpose, with a clear upstream owner.

#### Common mistakes

- ❌ Letting a reporting tool become the place where business state is edited.
- ❌ Treating a cache or external integration as authoritative.

#### Related

Clear Ownership; Reporting vs Operational Systems; Data Synchronization.

### Clear Ownership

Every field, decision, and side effect needs an explicit owner.

#### Decision

Assign ownership to the smallest component capable of making the decision safely.
AI may classify or propose; deterministic code validates; people own human notes and exceptions.

#### Questions

**What does ownership prevent?** Accidental overwrites and ambiguous responsibility.

**Can ownership change?** Yes, but only through an explicit lifecycle boundary.

#### Common mistakes

- ❌ AI overwrites staff-owned notes.
- ❌ A transport decides a workflow state.

#### Related

AI Proposes, Backend Validates; Human-Owned Data; Single Responsibility.

### Layered Boundaries

Dependencies should point toward stable application contracts, not external implementations.

#### Decision

Keep transport, provider SDKs, persistence, workflow, and presentation behind narrow boundaries.
Callers should depend on the capability they need, not the vendor or protocol that happens to provide it.

#### Questions

**Why not import an SDK everywhere?** It spreads vendor assumptions and makes replacement expensive.

**What belongs at a boundary?** Input normalization, validation, error translation, and safe observability.

#### Common mistakes

- ❌ Business logic embedded in a webhook handler.
- ❌ Provider-specific errors leaking into domain code.

#### Related

Provider Neutrality; Validation at Boundaries; Reusable Architecture.

### Single Responsibility

Each module should have one reason to change.

#### Decision

Separate conversation reasoning, transition validation, persistence, synchronization, rendering, and delivery.
Composition layers coordinate them without absorbing their internal rules.

#### Questions

**How small is too small?** Split when responsibilities change for different reasons, not merely by line count.

**What does an orchestrator own?** Sequencing, not policy details from every layer.

#### Common mistakes

- ❌ A service that both writes data, calls AI, and formats UI output.
- ❌ A repository deciding product workflow.

#### Related

Layered Boundaries; Failure Isolation; Development-First Abstractions.

### Provider Neutrality

Business code should describe capabilities, not vendors.

#### Decision

Define application-facing contracts for generation, storage, rendering, and synchronization.
Keep the provider adapter responsible for SDK configuration, request serialization, and response parsing.

#### Questions

**Why bother if there is one provider?** The boundary also makes testing, error handling, and upgrades safer.

**Does neutrality mean ignoring provider features?** No; isolate them where they are used.

#### Common mistakes

- ❌ Passing raw SDK clients through application layers.
- ❌ Storing provider payloads as business records.

#### Related

Layered Boundaries; Structured Outputs; Reusable Architecture.

### Google Service Boundaries

Each Google capability should have its own narrow, provider-neutral service boundary.

#### Decision

Keep SDK clients and SDK response types inside the service that uses them.
Separate Sheets reporting from Calendar scheduling because they own different facts and fail independently.
Build authentication and safe connection contracts before attaching business behavior.

#### Questions

**Why hide Google SDK types?** Vendor shapes should not become application contracts.

**Why separate Sheets and Calendar?** Reporting and scheduling are distinct capabilities with different authorities.

**Why build infrastructure first?** It validates credentials and failure boundaries before business side effects exist.

#### Common mistakes

- ❌ Reusing a Sheets client for Calendar behavior.
- ❌ Passing a Google SDK client into workflow code.

#### Related

Provider Neutrality; Layered Boundaries; Calendar Ownership.

## AI Design

### One Conversational Agent

One agent should own the patient-facing conversation at a time.

#### Decision

Conversation needs a coherent voice, memory, and objective.
Specialized utility models may support reporting or classification, but they must not compete for the user-facing reply.

#### Questions

**Why not let multiple agents reply?** Competing goals create inconsistent tone and duplicated questions.

**When is another agent useful?** When it produces non-conversational work with a separate, narrow outcome.

#### Common mistakes

- ❌ A summary model writing patient replies.
- ❌ Multiple agents independently advancing the same workflow.

#### Related

Utility AI Agents; Shared Context; Conversation-First Design.

### Utility AI Agents

Use specialized AI for bounded work, not as a second product brain.

#### Decision

Separate conversational generation from tasks such as concise reporting, extraction, or classification.
Give each capability its own prompt, structured output, model choice, trigger, and failure boundary.

#### Questions

**Why use a different model?** Cost, latency, and quality requirements differ by task.

**What prevents scope creep?** Invoke utility agents only from explicit milestones or workflows.

#### Common mistakes

- ❌ Summarizing every message.
- ❌ Reusing a patient-facing prompt for internal business output.

#### Related

Cost-Aware Triggers; Structured Outputs; One Conversational Agent.

### AI Proposes, Backend Validates

AI can recommend state; deterministic code decides what becomes true.

#### Decision

Treat model output as an untrusted proposal that passes through validation and transition rules before persistence or side effects.
If rejected, never present the rejected proposal as reality.

#### Questions

**Why not trust structured AI output?** Structure proves shape, not business validity.

**What should happen on rejection?** Preserve accepted state and give an honest, useful next step.

#### Common mistakes

- ❌ Persisting an AI-proposed state directly.
- ❌ Showing confirmation wording after validation rejects the transition.

#### Related

Business Rules Belong in Code; Validation at Boundaries; Honest Product State.

### Prompt vs Code

Use prompts for judgment and language; use code for invariants and authority.

#### Decision

Prompts decide tone, relevance, and conversational phrasing.
Code enforces permissions, lifecycle transitions, ownership, idempotency, and external side effects.

#### Questions

**Can a prompt enforce a safety invariant?** It can help, but it is not sufficient authority.

**Can code replace conversation judgment?** Usually not without becoming brittle and unnatural.

#### Common mistakes

- ❌ Encoding every sentence as deterministic text.
- ❌ Asking a model to validate business rules.

#### Related

Conversation-First Design; AI Proposes, Backend Validates.

### Structured Outputs

Machine-readable AI output should be explicit, validated, and separate from prose.

#### Decision

Use strict schemas for fields the application consumes, and validate again at the provider boundary.
Keep patient-facing text distinct from state, recommendations, and metadata.

#### Questions

**Why validate twice?** Provider schema enforcement and application trust are different boundaries.

**What should be nullable?** Information that is genuinely unknown, not information a caller forgot to provide.

#### Common mistakes

- ❌ Parsing workflow decisions from free-form text.
- ❌ Letting optional fields silently disappear without a defined representation.

#### Related

Validation at Boundaries; Clear Ownership; Provider Neutrality.

## Data & Persistence

### Workflow Context Is Not a Database

Transient collected details should guide a workflow without being mistaken for final records.

#### Decision

Keep in-progress preferences separate from persisted business entities.
A requested date or time is a preference until an authoritative appointment record exists.
When AI intentionally learns a supported workflow fact, preserve it in context even if another field is currently being collected.
Create reporting milestones only after the persisted context contains the facts that make the report useful.
Once a milestone is eligible, complete its reporting projection instead of letting an optional presentation choice omit the record.

#### Questions

**Why separate them?** A conversation may change, pause, or fail before a real record is created.

**When does context become a record?** Only through an explicit, validated lifecycle operation.

#### Common mistakes

- ❌ Creating appointments from conversational preferences.
- ❌ Treating a draft field as confirmation.

#### Related

Conversation State; Honest Product State; Persistence Before Side Effects.

### Business Records Must Match Reality

Persisted records must represent what happened, including valid absences and external ownership.

#### Decision

No preferred doctor is a valid appointment state, so store null rather than a fake placeholder.
Keep a Calendar event ID on the appointment record because it identifies the authoritative external appointment; workflow context remains only a mutable conversational draft.

#### Questions

**Why not assign a placeholder doctor?** It creates false operational data and misleads later scheduling work.

**Why not store the Calendar ID in WorkflowContext?** Context can be corrected or cleared; an appointment record must retain its external identity.

**When does context become a record?** At an explicit, accepted business lifecycle boundary.

#### Common mistakes

- ❌ Inventing a doctor to satisfy a database constraint.
- ❌ Treating temporary conversation context as an external-record identifier.

#### Related

Workflow Context Is Not a Database; Calendar Ownership; One Source of Truth.

### Conversation State Is an Operational Contract

State names must describe accepted business reality, not model intent.

#### Decision

Use state transitions to model lifecycle progression and let a transition engine own legal paths.
Map internal state to business-facing labels separately; do not expose implementation names to users or staff.

#### Questions

**Why not add a state for every screen?** State explosion obscures meaning and weakens validation.

**What should completion mean?** The defined interaction outcome, not automatically an external business outcome.

#### Common mistakes

- ❌ Calling a booking request a confirmed appointment.
- ❌ Displaying proposed state after a rejected transition.

#### Related

AI Proposes, Backend Validates; Workflow Context; Product Truthfulness.

### Calendar Ownership

One scheduling system must own availability and confirmed appointments.

#### Decision

Treat conversational preferences as requests until the Calendar operation succeeds.
Synchronize the confirmed result in order: Calendar, application state, then reporting.
Keep AI conversational and reception accountable for business decisions.
Format appointment instants in the clinic’s configured local timezone at every patient-facing boundary.

#### Questions

**Why doesn’t AI confirm appointments?** It cannot observe or create the authoritative Calendar event.

**Why is Calendar the availability authority?** It is the system that represents actual booked time.

**Why Calendar → Supabase → Sheets?** Each downstream system reflects the already-confirmed upstream result.

**Why not let multiple systems own availability?** Conflicting schedules create double-booking and reconciliation work.

**Why must displayed time stay local?** A stored instant is portable; reception and patients need the clinic’s local appointment time.

#### Common mistakes

- ❌ Marking an appointment confirmed before Calendar succeeds.
- ❌ Letting a spreadsheet or AI invent availability.

#### Related

One Source of Truth; Persistence Before Side Effects; Data Synchronization Is a Projection.

### Availability Is Computed, Never Guessed

Availability is derived from authoritative busy time and explicit scheduling rules.

#### Decision

AI does not invent appointment times because it cannot observe Calendar state.
Compute gaps from Calendar events instead of storing stale free slots, then return provider-neutral slot models to the application.

#### Questions

**Why does Calendar own availability?** It owns the booked time that constrains every free interval.

**Why compute gaps?** A free slot changes whenever an event changes; stored availability becomes stale.

**Why provider-neutral slots?** Booking logic should consume scheduling facts without depending on an SDK response.

#### Common mistakes

- ❌ Letting AI offer a time that Calendar did not compute.
- ❌ Persisting free slots as an independent source of truth.

#### Related

Calendar Ownership; One Source of Truth; Provider Neutrality.

### Availability Must Be Revalidated

A displayed slot is only a past observation, not a reservation.

#### Decision

Query Calendar immediately before every creation attempt, including a patient’s choice from previously returned alternatives.
Handle a conflict by returning new Calendar-computed options so the patient can continue without restarting the conversation.

#### Questions

**Why not trust displayed slots?** Another appointment may have changed Calendar after they were shown.

**Why retry instead of restart?** The collected service, branch, date, and patient details remain valid.

**Why does Calendar generate alternatives?** AI cannot observe live occupied time or safely invent free slots.

#### Common mistakes

- ❌ Treating a suggested time as reserved.
- ❌ Reusing a previous availability result before creation.

#### Related

Availability Is Computed, Never Guessed; Calendar Ownership; Idempotency Is a Product Requirement.

### Calendar Is Written Atomically

Calendar must succeed before another system represents an appointment as real.

#### Decision

Write the authoritative Calendar event first, then let later workflows persist and report that confirmed result.
Verify a development event immediately and remove it so tests prove the real integration without polluting operational data.
Keep Calendar event IDs out of AI and presentation; persistence retains them only as the canonical link to the external appointment.
If persistence fails after Calendar creation, compensate by deleting that new event before telling the patient the booking failed.
Send a confirmation only after Calendar, persistence, and required synchronization steps complete.

#### Questions

**Why write Calendar first?** It is the source of truth for a confirmed appointment.

**Why verify during development?** A successful API response alone does not prove the stored event is correct.

**Why clean up test events?** Development validation must not create fake clinic appointments.

**Why roll back Calendar?** An orphaned event is a false appointment and blocks real availability.

**Why delay the patient reply?** A booking claim is truthful only after the transaction’s authoritative work succeeds.

#### Common mistakes

- ❌ Updating a dashboard before the Calendar event exists.
- ❌ Leaving test appointments in a real clinic calendar.
- ❌ Telling a patient an appointment exists while persistence is incomplete.

#### Related

Calendar Ownership; Persistence Before Side Effects; Google Service Boundaries.

### Business Workflows Coordinate Systems

An application workflow, not AI or an external provider, sequences cross-system business work.

#### Decision

AI supplies conversational proposals; the booking coordinator resolves an operational scheduling request and orders Calendar, persistence, reporting, and the final patient outcome.
WorkflowContext remains a correctable conversation draft, while a scheduling request contains machine-readable values for external operations.

#### Questions

**Why doesn’t AI call Calendar?** AI cannot own availability, external side effects, or failure recovery.

**Why coordinate in a booking service?** One owner can enforce the sequence and stop safely when an upstream system fails.

**Why tell the patient only the outcome?** A response must describe an operation that actually completed.

#### Common mistakes

- ❌ Passing “tomorrow afternoon” directly to a Calendar API.
- ❌ Confirming an appointment before Calendar and persistence both succeed.

#### Related

AI Proposes, Backend Validates; Calendar Ownership; Business Records Must Match Reality.

### Persistence Before Side Effects

Commit authoritative state before attempting delivery, reporting, or integration work.

#### Decision

Persist the accepted result first, then perform non-authoritative side effects.
This creates a recoverable source of truth when a provider, dashboard, or transport fails.

#### Questions

**Why not write external systems first?** A later persistence failure leaves misleading external state.

**What if a side effect fails?** Record or log it safely; do not roll back the authoritative action by default.

#### Common mistakes

- ❌ Making a dashboard write part of a patient-response transaction.
- ❌ Sending confirmation before recording the accepted request.

#### Related

Failure Isolation; Reporting vs Operational Systems; Idempotency.

### Idempotency Is a Product Requirement

Repeated delivery of the same intent must not create repeated business outcomes.

#### Decision

Choose stable business keys and serialize concurrent work for the same key where practical.
Compare current and desired values before writing external views.

#### Questions

**What makes a good key?** A stable identifier from the owning system, not a display label.

**Can in-process locking solve everything?** No; distributed systems need stronger coordination when multiple processes write.

#### Common mistakes

- ❌ Appending a row for every retry.
- ❌ Matching appointments by patient name.

#### Related

Data Synchronization; One Source of Truth; Validation at Boundaries.

### Reporting Is Not Operations

Human dashboards should inform decisions without becoming the operational authority.

#### Decision

Expose concise business fields, preserve human-owned notes, and hide implementation keys.
Reporting writes should be change-detected and best-effort.

#### Questions

**Why preserve human notes?** A synchronization job must not erase staff context.

**Why hide keys?** They support idempotency without burdening staff workflows.

#### Common mistakes

- ❌ Mirroring every database column into a dashboard.
- ❌ Letting staff edit synchronization keys.

#### Related

One Source of Truth; Clear Ownership; Failure Isolation.

### Data Synchronization Is a Projection

Synchronization copies an approved view; it does not reconcile two peers.

#### Decision

Use stable hidden keys, field ownership, and change detection.
Write only fields the synchronizer owns, and fail safely when a sheet schema is incompatible.

#### Questions

**Why not sync every field?** More mirrored state creates more conflicts with less business value.

**What should happen to unknown data?** Leave it empty rather than fabricate a value.

#### Common mistakes

- ❌ Overwriting staff-owned fields.
- ❌ Updating rows when values have not changed.

#### Related

Idempotency; Reporting Is Not Operations; Clear Ownership.

## Product & Conversation Design

### Conversation-First Design

Workflow guides the conversation internally but must not sound like a form to the user.

#### Decision

Answer the current meaning and emotion before advancing a workflow.
Collect one useful detail at a time without repeating what the person already supplied.

#### Questions

**Why not optimize every turn for completion?** Pressure and repetition reduce trust and completion.

**How should state appear to users?** Through natural next questions, not labels or acknowledgements of stored fields.

#### Common mistakes

- ❌ “Tomorrow noted.”
- ❌ Resuming a booking question after every objection.

#### Related

Reducing Conversational Friction; Honest Product State; One Conversational Agent.

### Honest Product State

Language must describe what the system has actually done, not what it hopes to do.

#### Decision

Distinguish preferences, requests, pending confirmation, and completed operations in both state and wording.
Never imply availability, confirmation, or delivery without the authoritative integration.

#### Questions

**Why does wording matter?** It creates user expectations and operational obligations.

**What is a safe alternative?** State the truthful intermediate outcome and the next real action.

#### Common mistakes

- ❌ Offering unverified times as slots.
- ❌ Calling a request “confirmed.”

#### Related

Workflow Context Is Not a Database; Conversation State; Product Thinking.

### Reducing Conversational Friction

Ask only for information that changes the next useful decision.

#### Decision

Use existing context to avoid duplicated questions, administrative acknowledgements, and confirmation loops.
Offer suggestions only when they reduce typing without turning conversation into navigation.

#### Questions

**How many confirmations are needed?** One clear review when commitment actually requires it.

**When should the system ask a follow-up?** When the missing answer materially advances the user’s goal.

#### Common mistakes

- ❌ Narrowing a preference twice without new information.
- ❌ Repeating a full question after a partial answer.

#### Related

Conversation-First Design; Human-Centered Defaults; Product Thinking.

### Product Thinking Over Feature Thinking

Build toward a user outcome, not a checklist of capabilities.

#### Decision

Ask what a feature changes for the person, staff, and operations before adding it.
Prefer a small truthful experience over a broad feature that simulates capability it does not have.

#### Questions

**What problem does this solve?** Name the user or operational decision it improves.

**What should wait?** Features whose authority, data, or ownership is not ready.

#### Common mistakes

- ❌ Building UI controls before the action behind them exists.
- ❌ Creating records only to make a workflow look complete.

#### Related

Honest Product State; Development-First Abstractions; Clear Ownership.

## Reliability & Development Workflow

### Failure Isolation

Non-authoritative failures must not break the authoritative user workflow.

#### Decision

Classify failures at provider boundaries and return safe, provider-neutral results.
Dashboard, analytics, and optional AI failures should degrade independently from persistence and core conversation handling.

#### Questions

**What is authoritative here?** The action that must succeed for the user-facing workflow to remain truthful.

**Should all failures be ignored?** No; isolate them, log safely, and make recovery observable.

#### Common mistakes

- ❌ Failing a patient message because a dashboard is unavailable.
- ❌ Leaking credentials or raw provider errors in logs.

#### Related

Persistence Before Side Effects; Validation at Boundaries; Safe Observability.

### Validation at Boundaries

Validate data whenever it crosses ownership, trust, or representation boundaries.

#### Decision

Validate provider output, persistence rows, workflow patches, configuration, and external sheet schemas.
Reject unsafe input early and translate failures into stable application errors.
Validate AI-proposed references against the authoritative catalog before a workflow can turn them into an external side effect.

#### Questions

**Why not validate only at the UI?** Data can enter through retries, providers, jobs, and integrations.

**What makes validation useful?** A clear invariant and a safe failure path.

**Why validate AI references again?** Structured output proves shape, not that an ID identifies a real operational resource.

#### Common mistakes

- ❌ Trusting external schema shape without checking it.
- ❌ Repairing invalid data silently.
- ❌ Letting an unverified AI identifier reach an external provider.

#### Related

Structured Outputs; AI Proposes, Backend Validates; Data Synchronization.

### Development-First Abstractions

Build an observable, non-production version of a capability before attaching it to a transport.

#### Decision

Use consoles, smoke tests, in-memory gateways, and renderers to validate behavior safely.
Preserve the same contracts so the development path exercises real application boundaries where possible.

#### Questions

**Why not build production transport first?** It slows iteration and couples product discovery to irreversible delivery.

**What should a development tool avoid?** Pretending to be production authority.

#### Common mistakes

- ❌ Test tooling bypasses persistence or validation.
- ❌ Development-only behavior leaks into customer delivery.

#### Related

Testing Philosophy; Provider Neutrality; Reusable Architecture.

### Testing Philosophy

Test invariants and failure modes, not only happy-path output.

#### Decision

Use pure tests for lifecycle rules, in-memory integrations for idempotency, and smoke tests for configured providers.
Test that rejected proposals, retries, missing configuration, and unchanged projections remain safe.

#### Questions

**What is the highest-value regression test?** The one that protects a previously violated invariant.

**When should a live test be used?** For authentication and integration wiring, not destructive business data setup.

#### Common mistakes

- ❌ Testing only whether a function returns a string.
- ❌ Using real customer data for integration tests.

#### Related

Validation at Boundaries; Idempotency; Failure Isolation.

### Reusable Architecture

Design contracts around stable concepts so new delivery channels and providers reuse the same core.

#### Decision

Make transport rendering, AI capabilities, storage adapters, and reporting projections independently replaceable.
Add abstractions only after a real second use case or boundary exists.

#### Questions

**When is abstraction premature?** When it predicts variants without a concrete boundary to protect.

**What makes an abstraction reusable?** It hides an implementation while preserving the business capability.

#### Common mistakes

- ❌ Generalizing a one-off helper into a framework.
- ❌ Coupling a domain contract to one channel’s UI behavior.

#### Related

Provider Neutrality; Layered Boundaries; Development-First Abstractions.
