# Timetable processing

Timetable image transcription runs on the authenticated server for HOD and College Admin accounts. A user can correct the transcription before analysis. The API stores a pending import and applies approved changes to the timetable, faculty assignments and notifications in SQLite. See [Demo](../guides/DEMO.md) and [Release](../guides/RELEASE.md) for supported formats and exercised workflows.

The offline APK uses a bundled English OCR model and stores approved schedules on the device. See [the presentation guide](../guides/PRESENTATION.md).
