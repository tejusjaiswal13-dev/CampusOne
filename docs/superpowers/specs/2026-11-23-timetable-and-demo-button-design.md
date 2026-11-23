# Timetable analysis feature and no-sign-in demo button — design

Approved by the project owner on 2026-11-23. Spec source: `CampusOne — Report vs Code Corrections & Improvement Plan.md`, section 4.

## Intent and why
The project report claims AI timetable analysis that updates faculty and class groups. The code has none. Build it so the claim is true, and add a demo entry that needs no sign-in for viva demonstrations.

## Goals
- Dept/college admin pastes timetable text, the system extracts slots, diffs against the current timetable, and an admin approves before anything changes.
- Approval rebuilds affected faculty `assignedClasses` (which already gates `POST /api/class_notices`) and notifies faculty and students.
- Works offline via a deterministic parser; uses the AI provider when configured.
- Login page gets a "Try demo, no sign-in" button.

## Non-goals
Image/PDF OCR (Future Scope). Server-side guest accounts. Real attendance.

## Anti-goals
No auto-created faculty. No timetable change before approval. No new server auth bypass.

## Constraints
TypeScript, JSON-document table pattern in `server/src/db.ts`, Zod in `schemas.ts`, existing RBAC in `permissions.ts`. Must keep lint (zero warnings), build and all 31 existing tests green.

## Approaches
- Demo button: (A) enter existing local demo mode via `enterDemo()`; (B) server guest account. Chosen: A, because B adds a public login to the server.
- Timetable: one sensible approach, per the plan (extract, match, diff, review, apply).

## Decisions
- Tables `timetables` (id `${dept}-${course}-${sem}`) and `timetable_imports` (status PENDING_REVIEW | APPLIED | REJECTED). Seeded from `src/data/timetableData.ts`.
- Pipeline in `server/src/ai/timetable.ts`: extract (AI or pipe/CSV parser, Zod-validated, 8,000-char cap) → faculty match (normalised names, unmatched flagged) → diff → store pending → apply in a transaction.
- Routes: `GET /api/timetables`, `POST /api/timetables/imports`, `POST /api/timetables/imports/:id/approval` (admins only, department-scoped).
- Frontend: import panel in `DeptAdminDashboard.tsx`; student/faculty timetable views read the API; static file remains the demo fallback.
- Order: timetable backend and tests, timetable frontend, then demo button.

## Left to the builder
Exact UI styling, diff table layout, notification wording.
