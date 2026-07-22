/**
 * Provides a small general-purpose asynchronous delay utility.
 * It is infrastructure-only and does not schedule or send patient communications.
 * Future jobs may use it in tests or controlled retry flows.
 */
export const delay = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

