/**
 * Exposes focused persistence repositories without exposing the internal Supabase adapter.
 * Future workflow code may construct repositories from this boundary, while raw database access stays internal.
 * No repository is connected to inbound transport or AI execution in this phase.
 */
import { getDatabaseClient } from "./database.client.js";
import { ConversationRepository } from "./conversation.repository.js";
import { MessageRepository } from "./message.repository.js";
import { PatientRepository } from "./patient.repository.js";
import { AppointmentRepository } from "./appointment.repository.js";

export { ConversationRepository } from "./conversation.repository.js";
export { MessageRepository } from "./message.repository.js";
export { PatientRepository } from "./patient.repository.js";
export { AppointmentRepository } from "./appointment.repository.js";
export type * from "./conversation.repository.js";
export type * from "./message.repository.js";
export type * from "./patient.repository.js";
export type * from "./appointment.repository.js";
export type { PersistenceError, PersistenceResult } from "./database.types.js";

/** Creates repositories backed by the internal trusted server database adapter. */
export function createPersistenceRepositories() {
  const client = getDatabaseClient();
  return {
    patients: new PatientRepository(client),
    appointments: new AppointmentRepository(client),
    conversations: new ConversationRepository(client),
    messages: new MessageRepository(client)
  } as const;
}
