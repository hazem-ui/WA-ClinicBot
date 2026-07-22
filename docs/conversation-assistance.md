# Conversation Assistance

Conversation Assistance can accompany a normal AI receptionist reply with up to three likely patient responses. It is generated as part of that same AI response, reducing typing without replacing the conversation: the AI still owns the reply and patients can always type anything they want.

The AI decides whether suggestions would genuinely help and intentionally uses them infrequently. Conversation comes first: discovery, explanation, emotional support, and open discussion normally have no suggestions. Small known choices, especially during booking, are the natural use case. An optional `other` reply can invite free typing, but it is never required.

The contracts are provider- and transport-neutral. They describe labels and submitted values only; each transport decides whether and how to present them. Rendering is separate so the AI remains transport-agnostic: the development console uses the current renderer, while WhatsApp rendering belongs to a future part.
