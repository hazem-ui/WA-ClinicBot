# Google Sheets CRM Dashboard

Google Sheets is a business dashboard, not a database. Supabase remains the source of truth; a future integration may copy selected business-facing values into this dashboard, but it must not create a parallel system of record. The default worksheet is renamed **Patients** and the workbook contains exactly these three sheets: **Patients**, **Appointments**, and **Conversation Log**. Unknown information stays empty.

No internal IDs, state-machine values, provider metadata, AI internals, or message transcripts belong in these sheets.

## Patients

One row represents one patient and gives reception a concise current view.

| Column | Purpose | Owner |
| --- | --- | --- |
| Full Name | Patient's known name. | Runtime |
| Phone Number | Patient contact number. | Runtime |
| Current Status | Business-facing progress label: New Lead, Booking in Progress, Awaiting Confirmation, Human Handling, Appointment Confirmed, Completed, or Lost Lead. It must not expose an internal conversation state. | System |
| Current Intent | Patient's current conversational intent in business language. | AI |
| Urgency | Current reported urgency level. | AI |
| Interested Treatment | Treatment the patient is currently interested in. | AI |
| Preferred Branch | Patient's current branch preference. | AI |
| Preferred Doctor | Patient's current doctor preference. | AI |
| Preferred Time | Patient's current requested date/time preference. | AI |
| Next Appointment | The next confirmed appointment, when one exists. | Calendar (future) |
| Last Contact | Most recent patient or clinic contact time. | Runtime |
| Last Updated | Most recent dashboard-relevant update time. | Runtime |
| Next Action | One concise recommended receptionist action, such as waiting for a date or confirming an appointment. | AI |
| Summary | A short reception handover summary. | AI |
| Reception Notes | Notes entered and maintained by reception. The AI must never overwrite this field. | Receptionist |

`Summary` is generated only at meaningful milestones, such as a booking request, appointment confirmation, human handoff, or completed conversation. It is not regenerated after every message. `Next Action` is also future AI-generated output; both fields remain empty until their generation is implemented.

## Appointments

One row represents one appointment, not a conversation or a booking attempt. Calendar becomes the appointment authority in a future integration.

| Column | Purpose | Owner |
| --- | --- | --- |
| Patient | Patient's display name. | Runtime |
| Date | Scheduled appointment date. | Calendar (future) |
| Time | Scheduled appointment time. | Calendar (future) |
| Branch | Appointment branch. | Runtime |
| Doctor | Appointment doctor. | Runtime |
| Treatment | Booked treatment. | Runtime |
| Status | Business appointment status, such as pending confirmation, confirmed, completed, cancelled, or no-show. | Calendar (future) |
| Notes | Reception appointment notes. | Receptionist |

## Conversation Log

One row represents one completed conversation for reporting and handover review. It is not chat history and never stores message transcripts.

| Column | Purpose | Owner |
| --- | --- | --- |
| Patient | Patient's display name. | Runtime |
| Started | Conversation start time. | Runtime |
| Ended | Conversation end time. | Runtime |
| Outcome | Business result, such as booking requested, appointment confirmed, human handling, completed, or lost lead. | System |
| Final Intent | Final conversational intent. | AI |
| Urgency | Reported urgency at the relevant conversation outcome. | AI |
| Human Handoff | Whether the conversation was handed to staff. | Runtime |
| Summary | Concise milestone summary for reception. | AI |

## Ownership rules

AI-owned fields are recommendations or concise business descriptions and must be written only through a future approved synchronization path. Runtime and System fields are derived from accepted application records, never guessed from spreadsheet values. Calendar-owned fields remain empty until Calendar integration exists. Reception Notes and appointment Notes are human-owned and must never be overwritten by AI or synchronization.

## Patients synchronization

The Patients dashboard uses the phone number as its business key: a matching phone updates one existing row, while no match appends one row. Before updating, synchronization compares only the dashboard-owned columns and skips an unchanged row. It never reads or overwrites Reception Notes. Google Sheets is non-authoritative, so an unavailable sheet is logged and never blocks Supabase persistence, AI, workflow, or patient messaging.

Before Calendar integration, booking details are a recorded request, not a confirmed appointment. A submitted request is shown as **Booking Requested**, not Completed, while reception confirmation remains outstanding. Rejected AI state proposals never become persisted or patient-facing truth. Preferred Time is dashboard-formatted with its known date context, for example `Tomorrow, 1:00 PM`; it remains partial or empty when the date or time is unknown.

## Appointments synchronization

Appointments are synchronized only after a real Supabase appointment record is created or updated, never from conversational preferences. The implementation-owned `Appointment ID` column is the stable row key and should be hidden from staff views. It is compared before every upsert, and same-ID synchronization is serialized within one process; Google Sheets does not provide a distributed lock.

The synchronized staff-facing fields are Patient, Date, Time, Branch, Doctor, Treatment, and Status. Persisted statuses map to Requested, Awaiting Confirmation, Confirmed, Completed, Cancelled, and No Show. Date uses `YYYY-MM-DD` and time uses `h:mm AM/PM`, both formatted in the clinic timezone from clinic configuration. Branch, doctor, and treatment IDs are resolved through clinic knowledge; unresolved values stay empty and generate only a sanitized warning.

Appointment Notes remain receptionist-owned under the existing CRM ownership rule, so synchronization neither writes nor overwrites that column. Google Calendar is not connected yet and will become the external scheduling authority in a future part. Sheets failures occur only after Supabase persistence and are logged without rolling back or blocking the appointment lifecycle.

## Milestone summaries

Milestone summaries use GPT-4o mini through a dedicated AI capability, separate from the GPT-5 mini receptionist. They run only for approved milestones, not ordinary messages. Hidden UUID implementation columns keep patient, appointment, and conversation synchronization idempotent while remaining outside staff-facing views. Reception Notes remain human-owned.
