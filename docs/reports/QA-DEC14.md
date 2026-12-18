# CampusOne faculty demo QA

14 December 2026 · Windows · Node 24.12.0 · local branch `qa/campusone-dec14` · baseline `93de0c3`

## What changed

- The connected faculty roster previously used an empty array and divided by its length. It now shows active students from the assigned department, course, semester and section. The API returns only ID, display name, enrollment number and email for this purpose. The class count and CSV use those records. Attendance is neither collected nor estimated.
- Faculty assignments and timetables now refresh while visible. The regular interval is 15 seconds. Returning to the tab and reconnecting also trigger refresh. A selected class carries through to messaging. The server takes the subject name from the assignment.
- The timetable panel clears its approval preview when inputs change. The server rejects invalid course and semester combinations, blocks approval with row errors, unresolved OCR markers or same-group overlaps, and prevents duplicate approval of an unchanged schedule. Adjacent periods remain valid. Unknown and ambiguous faculty names remain review warnings and create no account.
- Search and saved items now open the shared notice and event details. College administrators can choose a department. The roster screens support search. Event forms dropped expired defaults and the calendar now follows the selected date across weeks and months.
- Exam results now use the available course and semester values. The Food Technology profile name resolves through its department catalogue. Schedule export is a CSV. The opportunity screen identifies external application links and closed listings. The app no longer claims resume transmission, QR verification, or a PDF attachment for newly composed text notices.
- Notification read-state lookup changed from one SQL query per visible notification to one query for all the reader's receipts. Login now queries the indexed email expression instead of loading every user. Database latency was not benchmarked.

## Results

| Check | Observed result |
|---|---|
| Production build and TypeScript | Passed for the client and server. Vite transformed 1,926 modules. |
| Oxlint | Passed with a zero-warning threshold. |
| Node and Vitest | 7 Node tests and 93 Vitest tests passed across nine Vitest files. The original baseline passed 7 and 83 respectively. |
| Authentication and authorization | API checks covered disabled signup, invalid tokens, revocation and permission errors. Five independent Edge sessions signed in across four roles. Student access to the users route was denied. |
| Rosters and examinations | HOD, college account search, assigned faculty roster, empty search result and the CFT exam appeared as expected. |
| Notices | The HOD form published a synthetic CCET notice. The matching student saw it after 9.046 seconds in the final run. The CFT API excluded it. Search and bookmark details opened, saved state survived a reload and the item disappeared after authenticated deletion and a reconnect event. |
| Faculty and student schedules | The direct message appeared on the student timetable and was absent from the other department's response. HOD text file upload, review and approval updated the open student and faculty screens. |
| Calendar and events | A calendar API entry appeared in the correct week. Next and previous week navigation worked. An HOD published a new event through the form. A student registered and received a persisted ticket. |
| Resilience | A missing secure-context UUID function did not block an unsupported assistant question. A deliberately interrupted bootstrap request displayed an error and the retry restored the feed. |
| Browser coverage | Headless Edge on Windows at 1,280, 1,024, 390 and 360 CSS pixels. Nine student routes passed document-width smoke checks. Sign-out returned to login. No uncaught page errors were recorded. |

The browser scenarios used one machine and independent contexts. The notice timing was one foreground polling observation. Several later checks triggered the browser online event explicitly. These timings do not predict performance on another network.

## Reproduction

The browser test uses an isolated temporary SQLite database on port 3241 and independent Edge sessions. The API tests use in-memory databases. Run from the CampusOne checkout in PowerShell with the dependencies installed.

```powershell
$env:VITE_API_URL='/api'
$env:VITE_DEMO_MODE='false'
npm run build
npm run lint
npm test
node tests/demo/demo-browser.mjs
node --import tsx tests/demo/live-ocr.ts
```

The last command requires the server-side provider settings and sends a synthetic image to the configured service. The live transcription check recovered BCA-503. It was separate from the text file approval test. It did not measure accuracy on real photographs.

## Android demo

The debug build targets the laptop at `http://192.168.31.198:3210/api`. Start [the demo launcher](../../START-CAMPUSONE-DEMO.bat) and leave it running. Use the [sample accounts and walkthrough](../guides/DEMO.md) on a trusted private network. If the laptop IP changes, substitute its current Wi-Fi IPv4 address and rebuild.

```powershell
$env:VITE_API_URL='http://192.168.31.198:3210/api'
$env:VITE_DEMO_MODE='false'
$env:CAMPUS_ALLOW_HTTP='true'
$env:CAMPUS_WEB_DIR='dist-android.local'
npx vite build --outDir dist-android.local
npx cap sync android
.\android\gradlew.bat -p android --offline :app:assembleDebug
```

The offline Gradle flag assumes a populated local cache. The debug output was `android/app/build/outputs/apk/debug/app-debug.apk`. The v2 signature verified. A check of 48 packaged JS, JSON, HTML and DEX files found the expected LAN endpoint and no literal matches for the configured AI key or JWT secret. This was a targeted check, not a certification.

ADB listed no connected device. Installation, phone-to-laptop Wi-Fi, keyboard behaviour, native sharing and notification delivery still need a handset. The Android build emitted Gradle flat-directory and SDK metadata compatibility warnings. No iOS build or public deployment was attempted. Private HTTP and shared demo credentials are suitable only for synthetic demonstrations. A public release needs HTTPS, private credentials, a production signing key and device acceptance testing.
