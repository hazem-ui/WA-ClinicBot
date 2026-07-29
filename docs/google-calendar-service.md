# Google Calendar Service

`src/google-calendar/` is the provider-neutral infrastructure boundary for the configured Google Calendar.

It owns service-account authentication, Calendar SDK access, connection, read-only metadata lookup, availability calculation from busy events, and appointment-event creation. Application code uses `GoogleCalendarService` and its project contracts; it never imports Google SDK types or clients directly.

Availability accepts caller-supplied working hours, duration, interval, date, and timezone. It returns provider-neutral slots only after calculating non-overlapping gaps; it stores no free-slot state.

Appointment creation accepts provider-neutral patient, treatment, branch, doctor, time, and notes fields. The service resolves the branch address through the read-only Knowledge Service, uses the configured Calendar timezone, and returns a provider-neutral event record.

This service does not implement patient-initiated updates or cancellations, booking decisions, conversation behavior, persistence, or reporting. It may remove an event only as a compensating rollback when the same booking transaction cannot persist its appointment record.

The booking coordinator consumes Calendar’s provider-neutral availability and appointment results. It resolves conversational workflow context into a machine-readable scheduling request before calling this service; conversational values such as `tomorrow` are never passed to Calendar.

The coordinator performs a read-only appointment-schema preflight before Calendar availability lookup. Live Calendar booking requires `supabase/migrations/003_appointment_calendar_persistence.sql` to be applied; a missing `calendar_event_id` column stops the workflow before an event can be created.

The development-only `npm run calendar:smoke-test` authenticates, reads configured Calendar metadata, and exits without modifying Calendar data.
