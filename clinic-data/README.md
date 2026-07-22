# Clinic data

## Overview

This folder contains all client-specific business knowledge for one clinic. A new clinic can replace this mock data by editing `clinic-data/` without changing reusable code in `src/`.

## File ownership

- `clinic.json` owns clinic identity, communication channels, and general brand information.
- `branches.json` owns branch locations, hours, accessibility, and branch-specific contact details.
- `doctors.json` owns clinician profiles, specialties, branch assignments, and schedules.
- `services.json` owns clinical treatment information.
- `pricing.json` owns commercial pricing and references services by ID.
- `insurance.json` owns coverage-handling information.
- `policies.json` owns operational policies.
- `faq.json` owns concise patient-facing questions and references other sources where appropriate.
- `safety.json` owns the AI assistant's response boundaries and escalation actions.

## Source-of-truth rules

Information must exist in one authoritative file only. Use stable IDs for relationships, keep JSON valid, keep IDs unique, and avoid contradictory information across files.

## Replacing the mock clinic

Edit or replace the JSON files in this folder for another client. Do not hardcode clinic-specific values in `src/`; the reusable system should remain unchanged.

## Validation expectations

All files must be valid JSON with unique IDs and consistent references. Formal schemas and runtime validation will be added later.
