# Faculty release verification
6 December 2026. Branch release/faculty-demo-dec05. The web app runs on React/Vite. Express authenticates with bcrypt, a signed token and a revocable SQLite session. Capacitor packages the Android client. Both browser clients load the same Express build and API.

## Reproduce

Run START-CAMPUSONE-DEMO.bat from CampusOne. See DEMO.md for account names, the five-minute sequence and Wi-Fi instructions. Node 24 on this Windows laptop could load the locked SQLite prebuild after npm ci --ignore-scripts --no-audit --no-fund. Ordinary npm ci attempted a native rebuild and failed in node-gyp.

For checks, build with VITE_API_URL=/api and VITE_DEMO_MODE=false. Run npm run build, npm run lint, npm test, node tests/demo/demo-browser.mjs and node --import tsx tests/demo/live-ocr.ts. The browser script uses installed Edge, fresh browser contexts and a temporary SQLite database. The live OCR check needs the server AI settings and sends a synthetic image.

For this Wi-Fi APK set VITE_API_URL=http://192.168.31.198:3210/api, VITE_DEMO_MODE=false, CAMPUS_ALLOW_HTTP=true and CAMPUS_WEB_DIR=dist-android.local. Run npx vite build --outDir dist-android.local, npx cap sync android and android\gradlew.bat -p android :app:assembleDebug. The separate output keeps the browser build usable. Use an HTTPS API URL for a hosted release.

## Observations

- TypeScript and production build passed. Lint passed with zero warnings. Node passed 7 tests and Vitest passed 83 tests in 9 files.
- Independent Edge sessions at 1280, 1024, 390 and 360 CSS pixels signed in. HOD roster was populated. A department notice created through the authenticated API appeared in the matching student's rendered list in 12.14 seconds. The other department's API feed excluded it. Deletion disappeared from the student screen. Visible sessions poll every 15 seconds and request fresh data on reconnect or returning to the app.
- The faculty composer sent an urgent message directly. A regression checks different sections of the same course. HOD timetable review and approval updated the student schedule in SQLite. PNG OCR returned the correct subject code using the live service. The OCR and approval checks were separate runs.
- Nine student routes passed a document-width overflow check. Sign-out returned to the email input. Laptop requests to the LAN home page and health endpoint both returned HTTP 200.
- Complete structured timetable text previously attempted one model request. It now requires zero, verified by the provider spy. The roster query joins accounts once instead of looking up each individual account. No claim of a database latency improvement was measured.
- Physical Android installation, soft keyboard, native notification delivery and handset-to-laptop firewall traversal remain unverified because ADB found no connected phone. No iOS wrapper or Apple build environment was available. Public deployment was withheld pending approval. Seeded directories and academic records are illustrative. Upload accepts JPEG, PNG and text. Use the supplied structured line for a provider-independent demonstration.
