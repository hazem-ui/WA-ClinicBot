# Urgency Decisions

Urgency exists so the receptionist can adjust the conversation objective when a patient reports a potentially time-sensitive concern. It does not diagnose a condition, prescribe care, or make the receptionist sound alarmed or clinical.

`UrgencyDecision` records only the reported concern, an existing urgency level, and the receptionist action that later application code may take. Reasons describe what the patient reported, such as facial swelling or heavy bleeding, rather than a medical conclusion.

The existing AI receptionist now produces `UrgencyDecision` within its normal structured response. It is not a second classifier and does not create another model request. The decision remains internal, but it changes the conversational objective when an urgent concern is reported.

The orchestrator uses the decision only to adjust the proposed conversation objective before the existing Transition Engine validates it. Same-day attention prioritizes booking; immediate attention prioritizes the existing waiting-for-human state. This does not execute a workflow, create a handoff, provide medical advice, or alter the receptionist's personality.

For same-day attention, the receptionist stays concise and focuses on helping the patient be seen today without claiming availability. For immediate attention, normal sales and booking goals stop and only the supplied safety boundary is followed. Neither path diagnoses, explains a possible cause, gives medical advice, or changes the receptionist's calm, human personality.

Urgency changes workflow priority, not personality. The receptionist remains calm, concise, human, and conversational.
