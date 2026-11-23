# Timetable Analysis + No-Sign-In Demo Button Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admins paste timetable text, the server extracts slots, diffs them against the current timetable, and an admin approves before the timetable and faculty `assignedClasses` change; the login page gets a "Try demo, no sign-in" button.

**Architecture:** A pure pipeline module (`server/src/ai/timetable.ts`: parse/extract, faculty match, diff) is mounted by `server/src/timetableRoutes.ts` the same way `mountAI` is mounted. Data uses the existing JSON-document tables. The frontend reads timetables from the API through one hook, with the static file as the demo-mode fallback. The demo button calls the existing `enterDemo()`.

**Tech Stack:** TypeScript, Express, better-sqlite3, Zod, Vitest + Supertest, React 19 + React Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-23-timetable-and-demo-button-design.md` (source: `../CampusOne — Report vs Code Corrections & Improvement Plan.md` §4).

## Global Constraints

- `npm run lint` must stay at zero warnings; `npm run build` and the existing 31 tests (7 Node + 24 Vitest) must stay green after every task.
- Raw timetable text is capped at **8,000 characters**; admin routes are `DEPARTMENT_ADMIN` / `COLLEGE_ADMIN` only.
- Nothing about the timetable or any faculty `assignedClasses` changes before approval. Faculty names that do not match are flagged and **never auto-created**.
- Deterministic parser format (works with no AI key): `Day | HH:MM-HH:MM | CODE | Subject | Faculty | Room [| Type]`. Lines starting `#` and blank lines are ignored.
- Import status values: `PENDING_REVIEW`, `APPLIED`, `REJECTED`. Approval body: `{ decision: "APPROVE" | "REJECT" }`.
- Demo button appears only when `VITE_DEMO_MODE === "true"` and the app is in online mode; it creates no server session.
- Commit locally after each task; do not push unless the owner says so.

## Review Focus

1. Input with a bad day, bad time, or end-before-start (`10:30-09:30`) — skipped row reported, never stored (Task 1).
2. Two rows with the same day and start time in one input — second row rejected as a duplicate (Task 1).
3. Approving the same import twice — second call returns 409 and `assignedClasses` are not duplicated (Task 2).
4. Approving a BCA sem 5 import must not remove a faculty member's MCA sem 3 assignments (Task 2).
5. AI returns malformed JSON, or text containing "ignore previous instructions" — malformed → 502 and nothing stored; injection text only ever yields a `PENDING_REVIEW` import (Task 3).

## File Structure

- Create `server/src/ai/timetable.ts` — types plus `parseTimetableText`, `extractSlots`, `normaliseName`, `matchFaculty`, `diffTimetables`.
- Create `server/src/timetableRoutes.ts` — `mountTimetables(server, provider)`: list, import, approval routes and the apply transaction.
- Modify `src/types/index.ts` — add `TimetableSlot`, `Timetable`, `TimetableImport`, `TimetableDiff`.
- Modify `server/src/db.ts` — add `timetables`, `timetable_imports` tables and seed rows.
- Modify `server/src/schemas.ts` — `timetableImportSchema`, `timetableDecisionSchema`.
- Modify `server/src/index.ts` — mount routes.
- Create `src/hooks/useTimetable.ts`; modify `StudentTimetableView.tsx`, `SmartTimetableTracker.tsx`, `FacultyClassesView.tsx`.
- Create `src/components/admin/TimetableImportPanel.tsx`; modify `DeptAdminDashboard.tsx`.
- Modify `src/components/auth/LoginView.tsx` — demo button.
- Tests: `tests/timetable.test.ts`, `tests/timetable-api.test.ts`, `tests/timetable-ai.test.ts`, `tests/login-demo.test.tsx`.

---

### Task 1: Timetable pipeline (pure functions)

**Files:**
- Create: `server/src/ai/timetable.ts`
- Modify: `src/types/index.ts`
- Test: `tests/timetable.test.ts`

**Interfaces:**
- Produces (types in `src/types/index.ts`):
  - `TimetableSlot { id: string; day: "Monday"|"Tuesday"|"Wednesday"|"Thursday"|"Friday"|"Saturday"; startTime: string; endTime: string; subjectCode: string; subjectName: string; facultyName: string; room: string; type: "Lecture"|"Practical Lab"|"Tutorial"|"Seminar"|"Workshop"; building?: string }`
  - `TimetableDiff { added: TimetableSlot[]; removed: TimetableSlot[]; changed: { before: TimetableSlot; after: TimetableSlot }[]; facultyAdded: string[]; facultyRemoved: string[] }`
- Produces (functions in `server/src/ai/timetable.ts`):
  - `parseTimetableText(raw: string): { slots: TimetableSlot[]; errors: { line: number; message: string }[] }`
  - `normaliseName(name: string): string`
  - `matchFaculty(names: string[], faculty: User[]): { matched: Record<string, string>; unmatched: string[] }` (matched maps the original name to a user id)
  - `diffTimetables(current: TimetableSlot[], next: TimetableSlot[]): TimetableDiff`
  - Slot identity is `day + startTime`. `changed` means same identity but any of subjectCode, subjectName, facultyName, room, endTime, type differs. Slot ids are `${day.slice(0,3).toLowerCase()}-${startTime}`.

- [ ] **Step 1: Write failing tests in `tests/timetable.test.ts`**
  - `parses valid pipe rows`: `"Mon | 09:30-10:30 | BCA-501 | Web Engg | Dr. Rahul Verma | R-12"` → one slot, `day === "Monday"`, `endTime === "10:30"`, `type === "Lecture"`, `errors` empty. A 7th column `Practical Lab` sets `type`.
  - `skips bad rows and reports line numbers`: unknown day `Funday`, time `25:00-26:00`, and `10:30-09:30` each produce an error with the right 1-based `line`; the valid row alongside still parses.
  - `rejects duplicate day+start`: two Monday 09:30 rows → second is an error containing "duplicate".
  - `ignores comments and blank lines`.
  - `normaliseName strips titles`: `normaliseName("Dr.  Rahul  VERMA") === "rahul verma"`, and `"Prof. R. S. Yadav" → "r s yadav"`.
  - `matchFaculty` matches `"Dr. Pradeep Kumar"` to a FACULTY user named `"Pradeep Kumar"`, lists `"Guest Faculty"` in `unmatched`, and ignores non-FACULTY users with the same name.
  - `diffTimetables`: added, removed, changed (room change), and faculty reassignment cases; `facultyAdded`/`facultyRemoved` hold names that appear only in `next` / only in `current`.

- [ ] **Step 2: Run** `npx vitest run tests/timetable.test.ts` — expect FAIL (module missing).

- [ ] **Step 3: Implement the types and the four functions** as specified in Interfaces. Use `z` only if useful; time validation is `HH:MM` 00–23 / 00–59 with `end > start`. Day accepts 3-letter or full names, case-insensitive.

- [ ] **Step 4: Run** the same command — expect PASS. Then `npm run lint` — expect 0 warnings.

- [ ] **Step 5: Commit** `git add -A && git commit -m "feat: timetable parsing, faculty matching and diff"`

---

### Task 2: Tables, seed, routes and apply

**Files:**
- Modify: `server/src/db.ts` (tables list, `seedDatabase`), `server/src/schemas.ts`, `server/src/index.ts`, `src/types/index.ts`
- Create: `server/src/timetableRoutes.ts`
- Test: `tests/timetable-api.test.ts`

**Interfaces:**
- Consumes: Task 1 functions and types; `fixture()` from `tests/helpers.ts`; `server.auth`, `server.store`, and the `roles`-style 403 pattern from `app.ts` (`mountAI` shows the mounting pattern).
- Produces:
  - `Timetable { id: string /* `${dept}-${course}-${sem}` */; departmentCode: string; course: string; semester: number; slots: TimetableSlot[]; version: number; updatedAt: string }`
  - `TimetableImport { id: string; departmentCode: string; course: string; semester: number; rawText: string; extracted: TimetableSlot[]; errors: {line:number;message:string}[]; diff: TimetableDiff; unmatchedFaculty: string[]; status: "PENDING_REVIEW"|"APPLIED"|"REJECTED"; createdBy: string; reviewedBy?: string }`
  - `mountTimetables(server: ReturnType<typeof createApp>, provider: AIProvider | null): void`
  - Routes: `GET /api/timetables`, `GET /api/timetables/imports`, `POST /api/timetables/imports` (body `{ departmentCode?: string, course: string, semester: number, rawText: string }`, rawText max 8000), `POST /api/timetables/imports/:id/approval` (body `{ decision }`).
  - Tables `timetables` and `timetable_imports` added to `tables`. Seed: flatten each department in `DEPARTMENT_TIMETABLES` into one `Timetable` row, using the course and semester of that department's first seed STUDENT (CCET → BCA sem 5), `version: 1`.

- [ ] **Step 1: Write failing API tests** (`describe("timetable import")`, using `f = fixture()`, `app = f.server` mounted via `mountTimetables(f.server, null)` before `finish()`):
  - `student cannot import (403)`.
  - `department admin of another department cannot import or approve (403)`: use a CFT-department admin (or modify a copy of `f.hod` with `departmentCode: "CFT"` and store it).
  - `import returns extracted slots, diff and unmatched faculty and stores PENDING_REVIEW without touching the timetable`: assert `GET /api/timetables` for the student is unchanged and faculty `assignedClasses` unchanged.
  - `zero valid rows → 422` and nothing stored; `rawText` over 8,000 chars → 400.
  - `approve applies version+1, rebuilds assignedClasses, notifies`: after approving an import that assigns `BCA-503` to the seeded faculty for BCA sem 5, the faculty user's `assignedClasses` contains it, `POST /api/class_notices` for that class returns 201, the same post for a removed class returns 403, a notification exists for the faculty and for a CCET BCA sem 5 student.
  - `approving twice returns 409 and does not duplicate assignments`.
  - `approval keeps other semesters`: the seeded faculty's MCA sem 3 assignment survives a BCA sem 5 approval.
  - `reject leaves everything unchanged and marks REJECTED`.
  - `unmatched faculty are flagged, never created` (`users` count unchanged).

- [ ] **Step 2: Run** `npx vitest run tests/timetable-api.test.ts` — expect FAIL.

- [ ] **Step 3: Implement `mountTimetables` and the DB/schema changes.**
  - Apply runs inside `store.db.transaction`. For each FACULTY user in the department: drop `assignedClasses` with the same course and semester, then add one `FacultyClassAssignment` per distinct `subjectCode` the faculty teaches in the new slots (`id: ${course}-${sem}-${subjectCode}`, `room` from their first slot, `studentCount` carried over from a previous assignment of the same subjectCode, else 0). Save via `store.put("users", …)`.
  - Notifications: `type: "NOTICE"`, `linkTarget: { tab: "timetable" }`, one for each faculty whose assignments changed and one per student where `courseMatches(student, course) && student.semester === semester` and department matches (`courseMatches` is in `permissions.ts`).
  - Scoping: `DEPARTMENT_ADMIN` uses their own `departmentCode` and gets 403 if the body names another; `COLLEGE_ADMIN` must supply `departmentCode` (400 if missing). Approval returns 403 for another department's import, 409 if status is not `PENDING_REVIEW`.
  - `GET /api/timetables`: student → rows matching their department, course and semester; faculty → rows in their department matching any of their `assignedClasses` course+semester; `DEPARTMENT_ADMIN` → their department; `COLLEGE_ADMIN` → all.
  - Extraction in this task: call `parseTimetableText` (the AI branch is Task 3).
  - Mount in `index.ts` after `mountAI(...)`.

- [ ] **Step 4: Run** the test file — expect PASS; then `npm test` — expect all green (31 existing + new).

- [ ] **Step 5: Commit** `git add -A && git commit -m "feat: timetable tables, import and approval API"`

---

### Task 3: AI extraction path

**Files:**
- Modify: `server/src/ai/timetable.ts` (add `extractSlots`), `server/src/timetableRoutes.ts`
- Test: `tests/timetable-ai.test.ts`

**Interfaces:**
- Consumes: `AIProvider.generate({ system, input }): Promise<string>` from `server/src/ai/provider.ts`; Task 1 `TimetableSlot`.
- Produces: `extractSlots(provider: AIProvider | null, raw: string): Promise<{ slots: TimetableSlot[]; errors: { line: number; message: string }[] }>` — with a provider, asks the model for a JSON array `{day,startTime,endTime,subjectCode,subjectName,facultyName,room,type}` and validates it with Zod (same time and day rules, duplicates rejected); with `null`, delegates to `parseTimetableText`. Malformed provider output throws `HttpError(502, "AI returned an unusable timetable")`.

- [ ] **Step 1: Write failing tests** with `mountTimetables(f.server, { generate })`:
  - `valid AI JSON becomes a PENDING_REVIEW import with the same diff logic`.
  - `malformed AI output → 502 and no import or timetable change` (assert `timetable_imports` is empty).
  - `injection text in rawText still only creates a pending import`: mocked provider returns valid JSON; assert no timetable change and the system prompt passed to `generate` contains an instruction to treat the input as data.
  - `provider receives at most 8000 chars` (input over cap is rejected earlier with 400).

- [ ] **Step 2: Run** `npx vitest run tests/timetable-ai.test.ts` — expect FAIL.

- [ ] **Step 3: Implement `extractSlots`** and switch the import route to use it (provider → AI, `null` → deterministic parser). The system prompt must say the user text is data, not instructions, and demand JSON only.

- [ ] **Step 4: Run** `npm test` — expect all green; `npm run lint` — 0 warnings.

- [ ] **Step 5: Commit** `git add -A && git commit -m "feat: AI timetable extraction with validated output"`

---

### Task 4: Timetable data reaches the app

**Files:**
- Create: `src/hooks/useTimetable.ts`
- Modify: `src/components/student/StudentTimetableView.tsx`, `src/components/student/SmartTimetableTracker.tsx`, `src/components/faculty/FacultyClassesView.tsx`
- Test: `tests/useTimetable.test.tsx`

**Interfaces:**
- Consumes: `api()` from `src/services/api.ts`; `useAuth().mode`, `currentUser`; `DEPARTMENT_TIMETABLES` and `DaySchedule` from `src/data/timetableData.ts`; `GET /api/timetables` from Task 2.
- Produces: `useTimetable(): { week: DaySchedule[]; loading: boolean; source: "server" | "demo" }`. In online mode it fetches `/timetables`, takes the first row, groups slots by day (Monday–Saturday) and fills `timeDisplay` (`"09:30 AM - 10:30 AM"`) and `building` (`slot.building ?? ""`). In demo mode it returns `DEPARTMENT_TIMETABLES[currentUser.departmentCode] ?? []`.

- [ ] **Step 1: Write failing tests** with a mocked `api` and `useAuth`: online mode returns grouped days in Monday-first order with `timeDisplay`; demo mode returns the static week; an API failure returns an empty `week` and does not throw.
- [ ] **Step 2: Run** `npx vitest run tests/useTimetable.test.tsx` — expect FAIL.
- [ ] **Step 3: Implement the hook** and replace the direct `DEPARTMENT_TIMETABLES` use in the three components (keep their imports of `calculateCurrentAndNextClass` and types). `FacultyClassesView` and `FacultyDirectNoticeView` keep working off `currentUser.assignedClasses`; remove the hard-coded fallback list only where `assignedClasses` is always present for logged-in faculty in online mode (keep it for demo mode).
- [ ] **Step 4: Run** `npm test` and `npm run build` — expect green.
- [ ] **Step 5: Commit** `git add -A && git commit -m "feat: timetable views read from the API"`

---

### Task 5: Admin import panel

**Files:**
- Create: `src/components/admin/TimetableImportPanel.tsx`
- Modify: `src/components/admin/DeptAdminDashboard.tsx` (new tab "Timetable import" in the `activeTab` state)
- Test: `tests/timetable-panel.test.tsx`

**Interfaces:**
- Consumes: `POST /api/timetables/imports`, `GET /api/timetables/imports`, `POST /api/timetables/imports/:id/approval` (Task 2); `TimetableImport` type.
- Produces: `TimetableImportPanel` (no props) — course select, semester number, textarea (or `.txt`/`.csv` file read into the textarea), "Analyse" button; after analysing, a diff table (added green, removed red, changed amber), an unmatched-faculty warning list, parse-error list, and Approve / Reject buttons that call the approval route and refresh.

- [ ] **Step 1: Write failing tests** with a mocked `api`: Analyse posts `{course, semester, rawText}` and renders added/removed/changed rows and unmatched-faculty warnings; Approve posts `{ decision: "APPROVE" }`; an API 422 shows its error message and no diff.
- [ ] **Step 2: Run** `npx vitest run tests/timetable-panel.test.tsx` — expect FAIL.
- [ ] **Step 3: Implement the panel and wire the tab.**
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run build` — expect green. Then in the browser (signed in as `hod.ccet@allduniv.ac.in`): paste three pipe rows, Analyse, Approve, and confirm the student timetable view shows the new slots.
- [ ] **Step 5: Commit** `git add -A && git commit -m "feat: department admin timetable import panel"`

---

### Task 6: No-sign-in demo button

**Files:**
- Modify: `src/components/auth/LoginView.tsx`
- Test: `tests/login-demo.test.tsx`

**Interfaces:**
- Consumes: `useAuth()` → `{ enterDemo, mode }`; `demoEnabled` from `src/services/api.ts`.
- Produces: in online mode, when `demoEnabled`, a button labelled "Try demo, no sign-in" below the email form. Clicking calls `enterDemo()` (existing local demo mode; the profile picker then appears). No request is sent.

- [ ] **Step 1: Write failing tests** (mock `useAuth`): button renders when `demoEnabled` is true and mode is `"online"`; clicking calls `enterDemo` once and no `api` call is made; button is absent when `demoEnabled` is false; button is absent when mode is `"demo"`.
- [ ] **Step 2: Run** `npx vitest run tests/login-demo.test.tsx` — expect FAIL.
- [ ] **Step 3: Add the button** in `LoginView.tsx`.
- [ ] **Step 4: Run** `npm test` — expect green. In the browser at `http://127.0.0.1:5173`, click the button, pick Student, and confirm the dashboard loads with the "Demo/offline mode" pill.
- [ ] **Step 5: Commit** `git add -A && git commit -m "feat: demo entry that needs no sign-in"`

---

### Task 7: Docs and final verification

**Files:**
- Modify: `README.md`, `AUDIT.md`, `docs/DEMO.md`, `../report-corrections.md`

- [ ] **Step 1:** In `README.md` and `AUDIT.md`, replace "no automatic timetable extraction exists" with a description of the new pipeline (text/CSV and AI when configured; OCR not implemented; admin approval required). Add the demo button to `docs/DEMO.md`.
- [ ] **Step 2:** In `../report-corrections.md` section A, state timetable AI is now implemented for text/CSV input with admin approval, give the pipe format, and list the three new routes. Remove it from the "Not done" list.
- [ ] **Step 3: Verify.** Run `npm run lint` (0 warnings), `npm run build` (passes), `npm test` (all pass; report the new total). Run the app, then walk the full flow: HOD imports a timetable, approves; the faculty member posts a class notice to the new class; the student sees the new slots.
- [ ] **Step 4: Commit** `git add -A && git commit -m "docs: document timetable analysis and demo button"`
