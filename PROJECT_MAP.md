# Find your way around CampusOne

Open **CampusOne.code-workspace** in VS Code. The Explorer shows this project alone and hides generated files. Press **Ctrl+P** and enter a filename from the guide to open it directly. Run terminal commands from the folder containing this README.

## Where should I start?

| To understand or change | Open |
|---|---|
| How the app starts | [main.tsx](src/main.tsx) → [App.tsx](src/App.tsx) |
| Login and demo profiles | [AuthContext.tsx](src/context/AuthContext.tsx) and [auth screens](src/components/auth) |
| Who can open a screen | [routeAccess.ts](src/services/access/routeAccess.ts) |
| Navigation and shared controls | [useCampusNavigation.ts](src/hooks/useCampusNavigation.ts) and [common](src/components/common) |
| Student, faculty and admin screens | [student](src/components/student) · [faculty](src/components/faculty) · [admin](src/components/admin) |
| Notices, events and exams | [notices](src/components/notices) · [events](src/components/events) · [exams](src/components/exams) |
| Shared state and data types | [AppContext.tsx](src/context/AppContext.tsx) and [types](src/types/index.ts) |
| Sample records and local storage | [data](src/data) and [storageService.ts](src/services/storageService.ts) |
| Connected requests | [api.ts](src/services/api.ts) → [server routes](server/src/app.ts) → [permissions](server/src/permissions.ts) → [database](server/src/db.ts) |
| Campus assistant | [client services](src/services/assistant) and [server AI](server/src/ai) |
| Android packaging | [capacitor.config.ts](capacitor.config.ts) and [Android app](android/app) |

## Follow a timetable from image to classroom

1. [TimetableImportPanel.tsx](src/components/admin/TimetableImportPanel.tsx) handles uploads, corrections and approval.
2. [localOcr.ts](src/services/timetable/localOcr.ts) reads the image on the device.
3. [timetableCore.ts](src/services/timetable/timetableCore.ts) parses rows, matches names and checks the schedule.
4. [localTimetable.ts](src/services/timetable/localTimetable.ts) prepares the changes and saves local assignments after approval. The connected version uses [timetableRoutes.ts](server/src/timetableRoutes.ts).
5. [useTimetable.ts](src/hooks/useTimetable.ts) supplies the [student timetable](src/components/student/StudentTimetableView.tsx) and [faculty classes](src/components/faculty/FacultyClassesView.tsx).

## Run, test and present

| Task | Location |
|---|---|
| Offline rehearsal | [Presentation steps](docs/guides/PRESENTATION.md) · [PRESENTATION.bat](PRESENTATION.bat) |
| Connected demonstration | [Demo steps](docs/guides/DEMO.md) · [START-CAMPUSONE-DEMO.bat](START-CAMPUSONE-DEMO.bat) |
| Build the APK | [Android guide](docs/guides/ANDROID.md) |
| Automated checks via `npm test` | [Client](tests/client) · [Server](tests/server) · [Timetable](tests/timetable) |
| Separate browser and live OCR checks | [Demo scripts](tests/demo) |
| Project materials | [Reports](docs/reports) · [Design](docs/design) · [Diagrams](docs/diagrams) · [Screenshots](docs/screenshots) |

Edit source files under `src` and `server/src`. Builds regenerate `dist`, `dist-android.local` and the Android web assets. Keep local credentials in the ignored `.env` file and leave database files under `server/data` in place.
