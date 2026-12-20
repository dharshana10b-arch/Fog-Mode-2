# Fog-Mode-2

An uncertainty-aware railway connection protection prototype for the simulated **Delhi → Kanpur → Lucknow** corridor, combining the **Fog Mode V2** React/TanStack Start frontend with the existing **FastAPI** simulation, alert, evaluation, and recovery backend.

> **Simulated Data Notice:** All train schedules, ETA feeds, fog observations, evaluation scenarios, and reservation statuses in this repository are **simulated/demo data**. There is no real-time Indian Railways or IRCTC integration, no authentication or database persistence, and heuristic miss probabilities are **not** calibrated machine-learning predictions. AWS deployment is **not** implemented yet.

---

## Project Structure

```text
Fog-Mode-2/
├── backend/                  # FastAPI backend (Python) — entrypoint: app.api:app
│   ├── app/
│   │   ├── api.py            # REST endpoints & CORS configuration
│   │   ├── models.py         # Pydantic request/response schemas
│   │   ├── alert_engine.py   # Decision deadline, fog uncertainty, hysteresis, dedup
│   │   ├── simulation_engine.py # Deterministic scenario simulation engine
│   │   ├── evaluation_engine.py # Comparison vs Baseline A and Baseline B
│   │   ├── recovery_engine.py   # Next-three-services recovery recommendations
│   │   └── lambda_handler.py    # Placeholder for future AWS Lambda phase
│   ├── tests/                # 49 pytest unit & API tests
│   └── requirements.txt
├── data/                     # Simulated JSON datasets (DEL-CNB-LKO corridor)
│   ├── scenarios.json        # 50 reproducible simulated scenarios (SCN-001..SCN-050)
│   ├── trains.json           # 17 simulated trains (incoming, connecting, alternative)
│   ├── reservations.json     # 13 simulated reservation records (all 5 statuses)
│   ├── fog_observations.json # 7 simulated fog severity & visibility observations
│   └── stations.json         # 8 simulated corridor stations
├── frontend/                 # Fog Mode V2 primary frontend (React + TanStack Start + Vite)
│   ├── public/assets/        # 7 local pixel-art .webp scene assets
│   └── src/
│       ├── routes/
│       │   ├── index.tsx     # / — Cinematic winter railway landing experience
│       │   ├── journey.tsx   # /journey — Passenger-first "My Journey" view
│       │   └── simulation.tsx # /simulation — Tech Lab (monitor, evaluation, API console)
│       ├── components/
│       │   ├── passenger/    # PassengerView.tsx, messages.ts (plain-language verdicts)
│       │   ├── dashboard/    # Tech Lab & collapsible technical-details panels
│       │   ├── scenes/       # Cinematic winter railway scenes
│       │   ├── animations/   # Snowfall, steam, locomotive, train window
│       │   ├── site/         # Navigation (desktop + mobile quick tabs), footer, badges
│       │   └── ui/           # shadcn/Radix UI primitives
│       ├── services/         # config.ts, http.ts, fogmodeApi.ts, schemas.ts,
│       │                     # adapters.ts, liveSession.ts, mock/mockJourney.ts
│       ├── hooks/            # React Query hooks for health, scenarios, simulation, recovery
│       ├── types/            # View-model TypeScript types
│       └── test/             # Vitest tests (routing, data-mode contract, assets, helpers)
├── docs/
├── infrastructure/
└── .env.example              # Shared environment variable reference
```

---

## Frontend Routes

- **`/` (`index.tsx`)** — Cinematic pixel-art winter railway landing page with scroll scenes, snowfall, steam, and locomotive animations.
- **`/journey` (`journey.tsx`)** — Passenger-first experience (`PassengerView.tsx` + `messages.ts`): plain-language verdict card, readable `JetBrains Mono` (`font-num`) tabular numbers for train IDs/times/delays/countdowns, backup train suggestions (with reservation status & separate-booking disclaimer), backend connection pill, and collapsible **Technical details**.
- **`/simulation` (`simulation.tsx`)** — **Tech Lab** for judges and developers: Data Mode switch (`Mock data` / `Live backend`), scenario runner with step-through timeline scrubber, `Simulated evaluation` runner (`POST /evaluation/run` across 50 scenarios), and raw `Backend API Console` for all 5 endpoints.

---

## Technology Stack

- **Backend:** Python (`backend/.venv`, Python 3.14), FastAPI (`app.api:app`), Uvicorn, Pydantic v2, Pytest, HTTPX.
- **Frontend:** React 19, TypeScript 5.8, TanStack Start + Router + Query, Vite 8, Tailwind CSS v4, Zod v4 (runtime contract validation), GSAP (ScrollTrigger), Lucide Icons, Vitest, Testing Library, ESLint, Prettier.
- **Lockfile note:** `frontend/bun.lock` is preserved from the Lovable export; `npm install` / `package-lock.json` is used locally when `bun` is not installed.

---

## Backend API Integration

All 5 FastAPI endpoints are connected through the centralized frontend service layer (`src/services/config.ts` → `http.ts` → `fogmodeApi.ts` → `schemas.ts` → `adapters.ts`):

| Method | Path | Purpose | Status |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Backend liveness (`status`, `service`, `stage`, `simulated_data`) | Connected & verified |
| `GET` | `/simulation/scenarios` | Lists the 50 predefined simulated scenarios (`SCN-001`–`SCN-050`) | Connected & verified |
| `POST` | `/simulation/run` | Runs a simulated scenario (ETA timeline, fog, uncertainty, alerts) | Connected & verified |
| `POST` | `/evaluation/run` | Scores Fog Mode vs. Baseline A (`Delay > 10m`) and Baseline B (`ETA > Departure`) | Connected & verified |
| `POST` | `/recovery/options` | Returns up to 3 alternative trains with reservation status & separate-booking disclaimer | Connected & verified |

Live mode (`VITE_FOGMODE_DATA_MODE=live`) never silently falls back to mock data. Distinct UI states exist for connected, unreachable, loading, invalid response, no journey data, and HTTP errors.

---

## Environment Variables

### Backend (optional)
- `CORS_ORIGINS` — comma-separated allowed origins (default: `http://localhost:5173,http://127.0.0.1:5173`).

### Frontend (`frontend/.env.local`, copied from `frontend/.env.example`)
- `VITE_FOGMODE_API_BASE_URL` — FastAPI base URL (local dev: `http://127.0.0.1:8000`; fallback alias `VITE_API_BASE_URL` is also checked).
- `VITE_FOGMODE_DATA_MODE` — `live` (reads FastAPI backend, never falls back to mock) or `mock` (built-in demo journey).

`frontend/.env.local` is gitignored and must not be committed.

---

## Running Locally

### 1. Start the FastAPI Backend

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.api:app --host 127.0.0.1 --port 8000
```

### 2. Configure and Start the Frontend

```powershell
cd frontend
Copy-Item .env.example .env.local   # if not already present
npm install                         # if not already installed
npm run dev
```

Open:
- Landing page: `http://127.0.0.1:5173/`
- Passenger view (**My Journey**): `http://127.0.0.1:5173/journey`
- **Tech Lab**: `http://127.0.0.1:5173/simulation`

To test **Recovery Options** against `POST /recovery/options` in live mode, enter simulated station codes from `data/trains.json` (for example `CNB` → `LKO`, `CNB` → `PRYJ`, or `LKO` → `GKP`).

---

## Testing & Verification

### Backend Tests (49 tests)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### Frontend Tests, Typecheck, Lint, and Build
```powershell
cd frontend
npm test
npx tsc --noEmit
npm run lint
npm run build
```

---

## Known Limitations

- **Simulated data only:** All schedules, ETAs, fog observations, evaluation metrics (50 scenarios), and reservation statuses are simulated. No live railway feeds or IRCTC bookings are integrated.
- **No station names in simulation response:** Recovery searches require station codes (`CNB` → `LKO`, `CNB` → `PRYJ`, `LKO` → `GKP`) to be entered in `RecoveryStations`.
- **Minor copy observation on `/journey`:** `PassengerView.tsx` `whyBullets()` checks fog intensity, staleness, and `bufferMinutes < 20`, so a delayed early snapshot with no fog and a 45-min buffer can show `"Nothing unusual on your route right now"` even though the delay line shows `"About 28 min late"`.
- **Dataset gaps:** No inline `LIGHT` fog scenarios in `scenarios.json`; `PRYJ`/`GKP` appear in `trains.json` but not `stations.json`; no separate held-out evaluation split yet.
- **No auth, database, or AWS deployment:** No authentication, server-side database, caching, background workers, rate limiting, or AWS resources are deployed yet.
