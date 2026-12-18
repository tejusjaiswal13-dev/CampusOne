# Faculty demo

Double-click START-CAMPUSONE-DEMO.bat in this folder. Leave its window open. On the laptop open http://localhost:3210. Connect the phone to the same private Wi-Fi and open http://<laptop-Wi-Fi-IPv4>:3210. First check /api/health from the phone if the page does not open. Allow TCP 3210 on the trusted private subnet if Windows Firewall blocks it.

The launcher builds the frontend with VITE_API_URL=/api and VITE_DEMO_MODE=false. Express serves both the frontend and API. It uses DATABASE_PATH=server/data/faculty-demo.sqlite and SEED_DEMO=true. Keep JWT_SECRET in the ignored .env. Image recognition also requires AI_PROVIDER, AI_MODEL and AI_API_KEY on the server. For hosted use, run the same build and npm run server behind HTTPS with a persistent SQLite volume, SEED_DEMO=false and provisioned accounts.

Use the synthetic password CampusOne-Demo-2026! for the following accounts.

1. Sign in on the phone as aarav.sharma@ips.allduniv.ac.in and open Notices.
2. On the laptop sign in as hod.ccet@allduniv.ac.in. Show Department students, then publish a CCET department notice. Keep Notices open on the phone for one 15-second refresh cycle.
3. On the laptop sign in as pradeep.kumar@ips.allduniv.ac.in. Send a room-change message to the assigned BCA semester 5 class. Open the student's home or timetable to see the alert.
4. Sign back in as HOD. Open Timetable import, choose BCA, semester 5 and leave section blank for the seeded class. Upload a timetable image or paste the sample below, correct the text, analyse the proposed changes and approve. Reopen the student's timetable. Approval replaces that class timetable and updates faculty assignments in the demo database.

    Mon | 09:30-10:30 | BCA-503 | Computer Networks | Dr. Pradeep Kumar | Room B-205

If the phone cannot reach the laptop, use separate browser profiles on the laptop. If the external recognition service is unavailable, the sample text works locally with the running API.
