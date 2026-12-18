# CampusOne | Offline faculty demonstration

## Tonight

Transfer CampusOne-Presentation.apk to Android and tap Install or Update. Keep the previous app data. If Android reports a signing conflict, use the laptop backup instead of uninstalling and losing data. Open the new build in airplane mode. Tap Demo at the top. If the sign-in screen appears, choose a sample role first. No passwords or server are required.

## Rehearsal and live sequence

1. Show Aarav Sharma’s home page. Open a notice and save it, then open Saved.
2. Tap Demo → Prof. R. S. Yadav → Timetable import. Scroll the sample image sideways to show the source. Tap Scan example image. The sample sets CCET, BCA, semester 5 and an empty section. Check both rows. During rehearsal change Room 205 to Room 206 so the original example remains a visible update tomorrow.
3. Tap Analyse. Check the times, subjects, room and matched instructor. Approve only after review. Reject leaves the previously approved data alone. If approval is disabled, check for errors, unknown names or identical data. Correct the text and analyse again.
4. Tap Demo → Aarav Sharma → Timetable → Monday. Show Computer Networks at 09:30. Tuesday shows Database Systems at 11:00.
5. Tap Demo → Dr. Pradeep Kumar → Classes. Show the two subjects and the weekly sessions. Close and reopen to demonstrate device storage.

## What to explain

“The bundled English neural OCR model reads printed text on the phone. CampusOne checks the structured rows, matches faculty names with department profiles and flags clashes. The HOD confirms the course, semester and section before applying the schedule. The student and faculty screens read the approved schedule on this device.”

This demo imports an existing timetable. It does not generate an optimal schedule, recognize arbitrary grids reliably or verify subject codes against a university database. The example contains two synthetic classes. Approval replaces the local week for the chosen group. The role switcher uses sample profiles. Each device has separate data.

## Backup

Use example text bypasses OCR and demonstrates validation and allotment. For a custom file, use a clear PNG or JPEG under 2 MB or a short .txt file, one line per class. Use 24-hour time. Example:

    Mon | 09:30-10:30 | BCA-503 | Computer Networks | Dr. Pradeep Kumar | Room 205

For the same demo on this laptop double-click PRESENTATION.bat in CampusOne. Keep it open and visit http://127.0.0.1:3270 in Edge. This uses the already built local files and requires Node and installed dependencies.

## Rebuild from CampusOne in PowerShell

With the Android SDK and JDK configured, run

```powershell
npm.cmd ci
$env:VITE_API_URL='/api'
$env:VITE_DEMO_MODE='true'
$env:VITE_LOCAL_PRESENTATION='true'
$env:CAMPUS_ALLOW_HTTP='false'
$env:CAMPUS_WEB_DIR='dist-android.local'
npm.cmd run build -- --outDir dist-android.local
npm.cmd run lint
npm.cmd test
node tests/demo/presentation.mjs
npx.cmd cap sync android
.\android\gradlew.bat -p android :app:assembleDebug
Copy-Item android/app/build/outputs/apk/debug/app-debug.apk ../CampusOne-Presentation.apk
```

Use this debug build only for demonstrations. Keep both demo flags off for normal authenticated deployments.
