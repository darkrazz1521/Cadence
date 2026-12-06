# Cadence — Intentional Time-Blocking & Focus Sanctuary

[![Cadence CI](https://github.com/darkrazz1521/Cadence/actions/workflows/ci.yml/badge.svg)](https://github.com/darkrazz1521/Cadence/actions/workflows/ci.yml)
![React 19](https://img.shields.io/badge/React-19-E11D48?style=flat&logo=react&logoColor=white)
![Node & Express](https://img.shields.io/badge/Node.js-Express%204-2A1822?style=flat&logo=node.js&logoColor=white)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB-Mongoose%208-059669?style=flat&logo=mongodb&logoColor=white)
![Security Hardened](https://img.shields.io/badge/Security-24%20API%20%26%20Pentest%20Checks-BE185D?style=flat)

**Live Demo:** **[https://cadence-lake-eight.vercel.app/](https://cadence-lake-eight.vercel.app/)**

**Cadence** is a calm, full-stack time-blocking workspace designed to help you turn overwhelming to-do lists into realistic daily schedules, execute deeply inside a distraction-free **Focus Sanctuary**, and measure planned vs. actual focus over time.

It works immediately in **Guest Mode** (offline-first `localStorage`) and upgrades seamlessly to **Cloud Sync** across devices via a hardened Node.js + Express + MongoDB REST API.

---

## Key Features

### Time-Blocking & Task Architecture
- **Smart Quick-Add Shorthand:** Natural syntax (`DSA Practice 5pm 60m #study !p1 !deep`) parses schedule time, duration, category tag, priority (`p1`–`p3`), and energy level (`deep`/`light`) with live spring preview pills.
- **Hierarchical Nested Sub-Tasks:** Add, inline-edit, reorder via drag-and-drop or keyboard controls, toggle completion, and watch weighted progress bars fill cleanly.
- **Interactive Day & Week Timelines:** Drag-and-drop and bottom-edge resize time-blocks on an hourly grid (`12h`/`24h`), click empty slots to schedule, detect conflicts, and switch seamlessly between **Day** and **Week** grid views.
- **Priority Auto-Planner:** Scores unscheduled inbox and daily tasks by priority, energy fit, and duration, placing them into open calendar gaps with a visual proposal before committing.

### Distraction-Free Focus Sanctuary
- **Drift-Free Countdown Engine:** Computes remaining time from `endTime - Date.now()` with `visibilitychange` & focus reconciliation so browser tab throttling never introduces clock drift—and active sessions survive full page reloads.
- **Pomodoro & Deep Work Cycles:** Toggle **Off**, **25 / 5**, or **45 / 5** Focus/Break intervals with Web Audio API synthesized completion chimes and phase transition cues.
- **Tactile Soundscapes & Scratchpad:** Built-in procedural Web Audio **Brown Noise**, **White Noise**, and **Soft Rain** generator with animated sound bars, plus a distraction scratchpad drawer that lets you capture fleeting thoughts and send them straight to your Brain Dump Inbox.

### Planning Rituals, Analytics & Integrations
- **Brain Dump Inbox & Routine Templates:** Capture ideas friction-free without cluttering Today, save high-leverage schedules as reusable routines, and apply them idempotently onto any date.
- **Smart Morning Rollover & Shutdown Ritual:** Detect incomplete blocks from yesterday to move forward or archive back to Inbox; close the day with a guided 3-step Shutdown Ritual and persistent Daily Win reflection.
- **90-Day Focus Heatmap & Category Goals:** Interactive GitHub-style execution heatmap, current/longest streak tracking, 7-day Planned vs. Actual bar charts, estimation accuracy insights, and weekly category hour targets.
- **Google Calendar Read-Only Busy Blocks:** Optional OAuth2 integration renders external busy meetings inline on your Cadence timeline so you never double-book deep work.
- **Full Data Portability & Offline PWA:** Export full snapshots (`.json`), spreadsheets (`.csv`), or daily calendars (`.ics`), **restore & deduplicate JSON backups** safely, install as an offline-capable PWA, and queue cloud mutations automatically when offline.

---

## Security & Engineering Highlights

Cadence is hardened end-to-end and verified by an automated penetration & integration test suite ([`api.test.js`](server/tests/api.test.js) + [`security.test.js`](server/tests/security.test.js)):

- **OWASP & API Isolation:** Strict `userId` ownership scoping on all database queries, returning uniform **404 Not Found** across foreign/non-existent ObjectIds to prevent cross-tenant existence oracles, plus field allowlisting (`buildTaskPayload`) to block mass assignment.
- **Authentication & Account Lifecycle:**
  - `bcryptjs` password hashing (`>= 10` salt rounds), `8–128` character password policy (`<= 128` login bound for legacy compatibility), `HS256` algorithm pinning on `jwt.sign`/`jwt.verify`, and startup validation requiring strong production `JWT_SECRET`.
  - Complete self-service lifecycle: `PATCH /api/auth/password` rotates tokens and invalidates older sessions via `passwordChangedAt` + revocation tracking; `DELETE /api/auth/account` requires password re-verification before erasing user-owned `Task`, `RoutineTemplate`, `DailyReflection`, and `User` documents.
- **Brute-Force & DoS Protections:** Tiered `express-rate-limit` throttling on `/api/auth/login`, `/api/auth/register`, `/api/auth/password`, `/api/auth/account`, and `/api/*`, `trust proxy` configuration, `256kb` JSON payload cap, finite/bounded numeric checks (blocking `Infinity` / `1e400` and extreme `tzOffset` `Date` overflows), subtask count caps (`<= 50`), and max query span limits (`<= 90` days).
- **Injection & Export Defenses:** Recursive middleware and validator checks strip NoSQL operators (`$`, `.`) and prototype-pollution keys (`__proto__`, `constructor`, `prototype`, `toString`, `valueOf`, `hasOwnProperty`); CSV exports neutralize spreadsheet formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`); `.ics` exports sanitize CRLF, standalone `\r`, and control characters; Google OAuth `state` tokens enforce single-use `jti` replay protection.
- **Frontend Security Headers & CSP:** [`vercel.json`](vercel.json) enforces strict `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, `script-src 'self'`, `worker-src 'self'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy`.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, Framer Motion, Zustand, Lucide React, Service Worker PWA |
| **Backend** | Node.js 22, Express 4, Mongoose 8 (MongoDB Atlas), `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit` |
| **Testing & CI** | Node Native Test Runner (`node --test`), `mongodb-memory-server`, GitHub Actions CI |
| **Deployment** | Vercel (Static SPA + Security Headers / CSP), Render (Express API), MongoDB Atlas |

---

## Project Structure

```text
Time-Blocking/
├── .github/workflows/ci.yml           # GitHub Actions CI (backend tests + frontend build)
├── vercel.json                        # Production CSP & security headers
├── index.html                         # SEO & Open Graph social metadata
├── public/
│   ├── og-preview.png                 # 1200x630 Open Graph preview image
│   ├── manifest.webmanifest           # PWA manifest
│   └── sw.js                          # App-shell offline service worker (bypasses /api/*)
├── src/
│   ├── components/
│   │   ├── analytics/                 # DayEndSummary, FocusHeatmap, WeeklyTrendsChart, WeeklyCategoryGoals, ShutdownRitualModal
│   │   ├── auth/                      # AuthPage, AccountSettingsModal (Password, Backup/Restore, Danger Zone)
│   │   ├── common/                    # CommandPaletteModal, LinkifiedText, MotionPrimitives
│   │   ├── focus/                     # FocusModeOverlay (Sanctuary timer, Cycles, Soundscapes, Scratchpad)
│   │   ├── home/                      # HomePage (Editorial showcase)
│   │   ├── inbox/                     # BrainDumpPanel
│   │   ├── layout/                    # TopHeader
│   │   ├── schedule/                  # HourlyTimelineView, WeeklyGridView, DaySchedulePanel, AutoPlanModal
│   │   ├── tasks/                     # TaskComposer, TaskList, TaskRow, SubtaskList, RolloverBanner, TaskEditModal
│   │   └── templates/                 # TemplatesModal
│   ├── hooks/                         # useCountdownTimer, useGlobalShortcuts, useNotificationStatus, useInstallPrompt
│   ├── services/                      # apiClient, authService, storageService, audioService, notificationService
│   ├── store/                         # useAuthStore, useTaskStore
│   └── utils/                         # quickAddParser, autoPlannerUtils, backupExportUtils, calendarExportUtils, weeklyAnalyticsUtils, timeUtils
└── server/
    ├── src/
    │   ├── index.js                   # Production server bootstrap + env checks
    │   ├── devMemoryServer.js         # Ephemeral in-memory MongoDB runner
    │   ├── app.js                     # Express app, Helmet, CORS, rate limiters & routes
    │   ├── config/db.js               # Mongoose connection helper
    │   ├── controllers/               # auth, task, template, goal, reflection, googleCalendar
    │   ├── middleware/                # authMiddleware, sanitizeMiddleware, errorMiddleware
    │   ├── models/                    # User, Task, RoutineTemplate, DailyReflection
    │   ├── routes/                    # Express routers
    │   └── utils/                     # analytics, recurrence, validation
    └── tests/
        ├── api.test.js                # Integration tests (Auth, CRUD, Rollover, Templates, Analytics, GCal)
        └── security.test.js           # Pentest & hardening regression suite (JWT, IDOR, XSS/CSV/ICS, DoS, Lifecycle)
```

---

## Local Setup & Commands

### 1. Install Dependencies

```bash
git clone https://github.com/darkrazz1521/Cadence.git
cd Cadence

npm install
npm --prefix server install
```

### 2. Configure Environment Variables

Copy `server/.env.example` to `server/.env`:

```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/timeblocking?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_long_random_secret_at_least_32_characters
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173

# Optional Google Calendar Read-Only Busy Blocks
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:5000/api/integrations/google/callback
```

*(Optional)* If deploying frontend and backend separately, copy `.env.example` to `.env` and set `VITE_API_URL` to your deployed backend origin. In local Vite development and preview, `/api` proxies cleanly to `http://localhost:5000`.

### 3. Run Locally

```bash
# Terminal 1 — Backend with MongoDB Atlas (from server/.env):
npm --prefix server run dev

# Or Terminal 1 — Ephemeral in-memory MongoDB (no Atlas setup required):
node server/src/devMemoryServer.js

# Terminal 2 — Frontend dev server:
npm run dev
```

### 4. Run Tests & Production Build

```bash
# Run full backend API + Security test suites (api.test.js & security.test.js)
npm --prefix server test

# Build production frontend bundle
npm run build
```
