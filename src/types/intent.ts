/**
 * Enumerates common patient goals detected within a conversation.
 * The values remain reusable across clinics and can be extended as capabilities grow.
 * Classification behavior is deliberately outside this contract.
 */
/** A strongly typed conversation intent for future classification and routing. */
export enum Intent {
  BookAppointment = "book_appointment",
  Pricing = "pricing",
  Services = "services",
  DoctorInformation = "doctor_information",
  ClinicHours = "clinic_hours",
  Location = "location",
  Insurance = "insurance",
  Cancellation = "cancellation",
  Reschedule = "reschedule",
  Emergency = "emergency",
  Human = "human",
  Unknown = "unknown"
}
