# Google Calendar Ownership

## Ownership

- Google Calendar owns availability and confirmed appointments.
- Supabase owns accepted application state and workflow history.
- Google Sheets is reporting only; it never decides or confirms operational state.
- AI owns the patient conversation only.
- Reception owns business decisions, including whether to proceed with a request.

## Booking lifecycle

```text
Patient requests booking
        ↓
AI collects information
        ↓
Booking Request
        ↓
Reception / Calendar checks availability
        ↓
Appointment confirmed
        ↓
Google Calendar event exists
        ↓
Supabase updated
        ↓
Sheets updated
```

## Availability and confirmation

AI never invents availability, free slots, or Calendar state. It may collect preferences, request availability, and present slots returned by Calendar.

The receptionist represents the clinic. It may give one final review, but never asks the patient to send a request to reception or authorize an internal handoff. After confirmation, the backend checks Calendar. The AI confirms an appointment only after Calendar and persistence succeed.

If a requested slot is unavailable, AI does not guess alternatives. Calendar returns alternatives, and AI presents those returned options.

## Cancellation and rescheduling

Cancellation follows this order:

```text
Patient → AI collects cancellation request → Calendar removes event → Supabase updated → Sheets updated
```

Rescheduling follows this order:

```text
Patient → AI collects new preference → Calendar updates event → Supabase updated → Sheets updated
```

## Synchronization and failure handling

The synchronization invariant is:

```text
Calendar succeeds → Supabase updates → Google Sheets updates
```

Never reverse that order. If Calendar fails, do not claim success, update Sheets, or mark an appointment confirmed. Return the conversation to the booking flow.

## Preconditions and failures

Before Calendar side effects, application code validates AI-proposed clinic IDs against Knowledge Service and checks that the appointment persistence migration is present. Invalid references and missing schema stop before availability lookup. Development tools distinguish AI, scheduling, Calendar, persistence, and rollback failures using safe provider-neutral categories.

Appointment dates are normalized as clinic-local calendar dates. ISO dates are preserved; supported natural month/day input uses the clinic-local year and never passes through JavaScript's locale-dependent date parser.

## Future integration boundary

The future Calendar module will support only availability lookup, event creation, event update, and event cancellation. It does not own conversation, reception decisions, reporting, or application workflow.
