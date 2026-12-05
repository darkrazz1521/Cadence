# Cadence — Time-Blocking & Task Breakdown Web App

**Cadence** is a full-stack productivity workspace that combines hierarchical task breakdown (tasks and nested sub-tasks), explicit time-blocking, a distraction-free Focus Mode with a drift-free countdown engine, an interactive hourly timeline, and day-end execution analytics.

It runs out of the box in **Guest Mode** (persisting to `localStorage`) and supports **Cloud Sync** across devices via a Node.js + Express + MongoDB REST API with JWT authentication.

---

## Features

- **Hierarchical Task & Sub-Task Engine**: Create main tasks with descriptions and category tags, break them into nested sub-tasks (add, inline edit, toggle, delete, drag-and-drop or arrow reordering), and track completion with live animated progress bars.
- **Time-Blocking & Overlap Detection**: Schedule tasks using explicit **Start – End** windows (`12h` AM/PM or `24h`) or **Fixed Duration** blocks. Validates `End Time > Start Time`, warns on overlapping blocks, and offers one-click **Auto-fit next slot**.
- **Distraction-Free Focus Mode & Drift-Free Timer**: Full-screen overlay featuring a progress ring, tabular digital countdown, interactive sub-task checklist, and **Pause / Resume / +5m / +15m / Complete Early** controls.
  - Remaining time is computed from `endTime - Date.now()` with `visibilitychange` and `focus` synchronization so background tab throttling never causes cumulative drift.
  - Active focus sessions persist across browser reloads without losing elapsed time.
  - Plays a synthesized Web Audio API chime and dispatches a Browser Notification on completion (with graceful in-app visual alert fallback).
- **Hourly Daily Timeline View**: Proportional 6 AM – 11 PM schedule grid with side-by-side overlap layout, open free-slot indicators, live current-time line, unscheduled queue, and click-to-schedule slot pre-filling.
- **Day-End Summary & Analytics**: Compares planned allocation vs. actual focused time (`actualTimeSpentSeconds`), task and sub-task completion rates, category breakdown, and block-by-block execution logs.
- **JWT Auth & Cloud Sync**: Register, sign in, sign out (with token revocation), import local guest tasks into your account, and sync task CRUD securely per user.

---

## Tech Stack

- **Frontend**: React 19 (Vite), Tailwind CSS v4, Framer Motion, Lucide React, Zustand
- **Backend**: Node.js, Express.js, Mongoose (MongoDB Atlas), `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`
- **Testing**: Node.js native test runner (`node --test`) + `mongodb-memory-server`

---

## Project Structure

```text
Time-Blocking/
├── .env.example                 # Optional frontend API base URL template
├── index.html
├── package.json
├── vite.config.js               # Includes /api proxy to http://localhost:5000 in dev
├── src/
│   ├── App.jsx
│   ├── constants/defaults.js    # Category presets, duration presets, starter tasks
│   ├── hooks/                   # Drift-free countdown timer & notification status hooks
│   ├── services/                # apiClient, authService, hybrid storageService, audio, notifications
│   ├── store/                   # Zustand stores (useAuthStore, useTaskStore)
│   ├── utils/                   # Time, overlap/timeline geometry, task & analytics helpers
│   └── components/
│       ├── analytics/           # DayEndSummary
│       ├── auth/                # AuthModal (Login / Register)
│       ├── focus/               # FocusModeOverlay
│       ├── layout/              # TopHeader
│       ├── schedule/            # DaySchedulePanel & HourlyTimelineView
│       └── tasks/               # TaskComposer, TaskList, TaskRow, SubtaskList, TaskEditModal
└── server/
    ├── .env.example             # Backend environment variables template
    ├── package.json
    ├── src/
    │   ├── index.js             # Production server entry (connects to MONGODB_URI)
    │   ├── devMemoryServer.js   # Ephemeral in-memory MongoDB runner for local testing
    │   ├── app.js               # Express app configuration
    │   ├── config/db.js
    │   ├── controllers/         # authController, taskController
    │   ├── middleware/          # authMiddleware, sanitizeMiddleware, errorMiddleware
    │   ├── models/              # User, Task
    │   └── routes/              # /api/auth, /api/tasks
    └── tests/
        └── api.test.js          # Auth, security, CRUD, and ownership integration tests
```

---

## Getting Started

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/darkrazz1521/Cadence.git
cd Cadence

# Install frontend dependencies
npm install

# Install backend dependencies
npm --prefix server install
```

### 2. Configure Environment Variables

Copy the backend environment template and add your MongoDB Atlas connection string and JWT secret:

```bash
cp server/.env.example server/.env
```

Update `server/.env`:

```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/timeblocking?retryWrites=true&w=majority
JWT_SECRET=your_long_random_secret_key
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
```

*(Optional)* For separate-origin production deployments (e.g., Vercel + Render), copy `.env.example` to `.env` and set `VITE_API_URL` to your deployed backend URL. In local development, Vite proxies `/api` requests to `http://localhost:5000` automatically.

### 3. Run Locally

Start the backend server (from project root):

```bash
# With MongoDB Atlas configured in server/.env:
npm --prefix server run dev

# Or without a MongoDB URI (ephemeral in-memory MongoDB for local testing):
node server/src/devMemoryServer.js
```

In a second terminal, start the frontend dev server:

```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

### 4. Run Tests & Production Build

```bash
# Run backend Auth, security & Task CRUD integration tests
npm --prefix server test

# Build frontend for production
npm run build
```
