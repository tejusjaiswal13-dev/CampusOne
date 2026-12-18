# CampusOne

**One Platform, Entire Campus** — BCA minor project for the Institute of Professional Studies, University of Allahabad. Existing React mobile design retained; Android packaging uses Capacitor's WebView, not React Native.

## Start here

Open [CampusOne.code-workspace](CampusOne.code-workspace) in VS Code. Use the [project map](PROJECT_MAP.md) to find each feature and the [offline presentation guide](docs/guides/PRESENTATION.md) to rehearse.

## Run locally

Requirements: Node 22.12+ (CI uses Node 22), npm, Java 21 and Android SDK for APKs. SQLite uses better-sqlite3 native bindings; npm may need compiler tools if no prebuilt binary is available for your platform.

```powershell
git clone https://github.com/tejusjaiswal13-dev/CampusOne.git
cd CampusOne
npm ci
Copy-Item .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Paste the generated random value into **JWT_SECRET** in `.env`. It is server-only; never prefix secrets with `VITE_`. Use separate terminal windows:

```powershell
npm run server
npm run dev
```

Open the Vite URL (normally http://localhost:5173). The server defaults to port 3001. `SEED_DEMO=true` seeds the empty SQLite database from the existing TypeScript seed module; it does not overwrite an existing database. Changes to DEMO_PASSWORD do not reset existing account passwords.

## Checks

```powershell
npm run build
npm run lint
npm test
```

Build type-checks frontend and server and produces `dist/`. Lint fails on any warning. Tests run the original Node storage tests, then Vitest/React Testing Library/Supertest tests. CI runs install, lint, build and test. See [current QA record](docs/reports/QA-DEC14.md) for actual results and limits.

## Sample sign-ins

For locally seeded evaluation accounts, password: **CampusOne-Demo-2026!** (set via DEMO_PASSWORD in `.env.example`). These are deliberately public sample credentials, not production accounts.

- Student CCET: `aarav.sharma@ips.allduniv.ac.in`
- Student CFT: `priya.patel@ips.allduniv.ac.in`
- Faculty: `pradeep.kumar@ips.allduniv.ac.in`
- HOD: `hod.ccet@allduniv.ac.in`
- College admin: `admin.director@ips.allduniv.ac.in`

Never publicly deploy the sample database/password. Self-registration is disabled; campus administrators provision student and faculty accounts. Password recovery/email verification/SSO are not implemented.

## Roles and enforcement

| Role | Server permissions |
|---|---|
| STUDENT | Approved college + own department content, own bookmarks/registrations; course/semester exams |
| FACULTY | Approved accessible content + own submissions; department proposals pending approval; own assigned class updates |
| DEPARTMENT_ADMIN | Own department review, faculty-account approval, exam management; no role assignment or college calendar edits |
| COLLEGE_ADMIN | Content administration, role assignment, faculty-account approval, calendar/career/department updates |

Every write is authenticated and validated on the server. Role changes revoke existing sessions. Event seat allocation uses a SQLite immediate transaction and a unique event/user registration index. Client tab guards improve UX but are not the security boundary.

## Architecture

UI → Auth/App contexts → `src/services/api.ts` → Express validation/RBAC → SQLite. Tables preserve existing record structures using validated JSON documents plus SQL indexes; accounts/sessions/notification-read relations are separate tables. This is not a fully normalized relational schema. No online records are copied into localStorage. JWTs expire after 15 minutes and are held in memory/sessionStorage; logout revokes the server session when reachable. Protect the frontend against XSS and serve production APIs over HTTPS.

## Offline evaluation

`VITE_DEMO_MODE=true` allows fallback when the backend is unreachable. A visible **Demo/offline mode** badge and local sample profiles appear. Click the badge to retry the server; reconnect requires sign-in. Offline writes stay in the local sample store and are never uploaded as trusted changes. Auth/validation failures do not enable offline mode. Set the flag to `false` for production. API failure during a write reports an error rather than pretending it was saved.

## AI and timetable mapping

Set AI_PROVIDER, AI_MODEL and AI_API_KEY in the server .env for PNG/JPEG transcription. Review and correct the extracted text before analysing and approving the proposed timetable. The approved version, assignments and notifications persist in SQLite. See [the faculty demo](docs/guides/DEMO.md).

The campus assistant retrieves permitted records, ranks up to eight, and validates citations. It supports English/Hindi, source navigation, retry states and a labelled Basic-mode fallback. Staff can generate editable circular drafts and summarize notices; nothing generated is published automatically. See [AI design and evaluation](docs/design/AI_DESIGN.md).

## Android

See [Android build and signing](docs/guides/ANDROID.md). Debug output: `android/app/build/outputs/apk/debug/app-debug.apk`. Native notice sharing is wired. Opt-in local reminders are configured from the notification center; they are device-scheduled reminders based on currently loaded records, not server push. Reconfigure after new content arrives. Haptics/keyboard dependencies were removed. Native runtime behaviour requires device testing.

## Documentation and screenshots

- [Architecture](docs/design/ARCHITECTURE.md) · [ER diagram](docs/design/ER.md) · [API](docs/design/API.md)
- [Five-minute demonstration](docs/guides/DEMO.md) · [Project synopsis](docs/reports/PROJECT_SYNOPSIS_REPORT.md)
- [Mobile screenshots](docs/screenshots/mobile) · [Presentation screenshots](docs/screenshots/ppt)

## Honest limitations

Seed records are synthetic. Physical-device runtime, push delivery and public hosting remain unverified. Enrollment and attendance must be supplied by the institution.

MIT licensed. See [the audit](docs/reports/AUDIT.md) for the original measured baseline.

