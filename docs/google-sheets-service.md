# Google Sheets Service

The Google Sheets service is a read-only infrastructure boundary. It authenticates the configured service account, connects to the configured spreadsheet, and locates worksheets by name. It returns typed, provider-neutral results rather than exposing the Google SDK or its errors.

The service owns no CRM synchronization, business decisions, patient data, summaries, or writes. Those responsibilities belong to later parts. Keeping the SDK encapsulated lets future synchronization use a stable application-facing API while Supabase remains the source of truth.
