# Fog-Mode-2
# Fog Mode

Fog Mode tells a rail passenger whether they'll make their connecting train, and what to do if not. Built for Winter Hacks 2026 with AWS.

**Live backend (AWS Lambda):** https://im44rgsjm3nqwcrethtprwmfry0luwdb.lambda-url.ap-south-1.on.aws/health
**AWS services:** Lambda, DynamoDB, Cognito, CloudWatch (defined in `infrastructure/aws/template.yaml`)
**Demo video:** <paste link after you upload>

**Prototype note:** runs on sample/simulated data today. The all-India backup trains use the public CC0 `datameet/railways` timetable. Live train feeds are next.
An uncertainty-aware railway connection protection prototype for the simulated **Delhi → Kanpur → Lucknow** corridor, combining the **Fog Mode V2** React/TanStack Start frontend with the existing **FastAPI** alert, evaluation, and recovery backend.

> **Sample Data Notice:** All train schedules, ETA feeds, fog observations, evaluation scenarios, and reservation statuses in this repository are **simulated/demo data**. There is no live Indian Railways or IRCTC integration, and heuristic risk values are **not** calibrated machine-learning predictions. AWS infrastructure is **prepared as a SAM template (not deployed yet)**.

---

## Where AWS Fits

```mermaid
flowchart LR
    Browser["Passenger Browser (React / TanStack Start)"] -->|HTTPS + CORS| FnUrl["AWS Lambda Function URL"]
    FnUrl --> Lambda["AWS Lambda (python3.12, 1024 MB, 30 s) — FastAPI + Mangum"]
    Lambda --> DynamoDB["Amazon DynamoDB (fogmode-journeys)"]
    Lambda --> CloudWatch["Amazon CloudWatch Logs"]
    Browser -.->|Optional Sign-up / Sign-in JWT| Cognito["Amazon Cognito User Pool"]
    Lambda -.->|JWKS ID token check| Cognito
```

- **AWS Lambda (via Mangum):** Runs the existing FastAPI engines (`app.lambda_handler.handler`) serverlessly without managing EC2 servers.
- **Lambda Function URL:** Exposes a single HTTPS endpoint with configurable CORS directly to the browser (no API Gateway boilerplate).
- **Amazon DynamoDB (`fogmode-journeys`):** Pay-per-request NoSQL table (`PK: passengerId`, `SK: journeyId`) storing saved passenger journeys.
- **Amazon CloudWatch Logs:** Captures Lambda invocation, error, and latency logs automatically for debugging.
- **Amazon Cognito (User Pool + Web Client):** Optional email sign-up/verification/sign-in issuing JWT ID tokens verified via JWKS by the backend.

**What is NOT on AWS yet:**
- The **frontend** is not hosted on AWS yet (runs locally with Vite or can be deployed to any static/edge host).
- **Railway data** is bundled sample JSON (`data/`), not a live railway or weather feed.
- **No AWS stack has been deployed** — see [infrastructure/aws/README.md](infrastructure/aws/README.md) for exact PowerShell deploy/cleanup commands.

---

## Project Structure

```text
Fog-Mode-2/
├── backend/                  # FastAPI backend (Python) — local: app.api:app, Lambda: app.lambda_handler.handler
│   ├── app/
│   │   ├── api.py            # REST endpoints & CORS configuration
│   │   ├── auth.py           # Cognito ID token (JWKS) verification + local guest fallback
│   │   ├── data_paths.py     # Resolves data/ in env override, Lambda bundle, or repo root
│   │   ├── journeys_store.py # DynamoDB store (FOGMODE_TABLE) + in-memory local fallback
│   │   ├── lambda_handler.py # Mangum ASGI adapter for AWS Lambda
│   │   ├── models.py         # Pydantic request/response schemas
│   │   ├── alert_engine.py   # Decision deadline, fog uncertainty, hysteresis, dedup
│   │   ├── simulation_engine.py # Deterministic scenario simulation engine
│   │   ├── evaluation_engine.py # Comparison vs Baseline A and Baseline B
│   │   └── recovery_engine.py   # Next-three-services recovery recommendations
│   ├── tests/                # 56 pytest unit, API, Mangum, and mocked-JWKS auth tests
│   └── requirements.txt
├── data/                     # Sample JSON datasets (DEL-CNB-LKO corridor)
│   ├── scenarios.json        # 50 reproducible simulated scenarios (SCN-001..SCN-050)
│   ├── trains.json           # 17 sample trains (incoming, connecting, alternative)
│   ├── reservations.json     # 13 sample reservation records (all 5 statuses)
│   ├── fog_observations.json # 7 sample fog severity & visibility observations
│   └── stations.json         # 8 sample corridor stations
├── frontend/                 # Fog Mode V2 primary frontend (React + TanStack Start + Vite)
│   ├── public/assets/        # 7 local pixel-art .webp scene assets
│   └── src/
│       ├── routes/
│       │   ├── index.tsx     # / — Cinematic winter railway landing page + "My Journey" CTA
│       │   ├── journey.tsx   # /journey — Passenger welcome, 3-step form, Cognito gate, backup trains
│       │   └── simulation.tsx # /simulation — Hidden Tech Lab ("For judges" footer link)
│       ├── components/       # passenger/, dashboard/, scenes/, animations/, site/, ui/
│       ├── services/         # config.ts, http.ts, fogmodeApi.ts, schemas.ts, adapters.ts,
│       │                     # connectionEstimate.ts, journeyHistory.ts, cognitoAuth.ts
│       └── test/             # 23 Vitest tests (routing, data mode, assets, estimator, sorting)
└── infrastructure/aws/
    ├── template.yaml         # AWS SAM template (Lambda 1024MB/30s, Function URL, DynamoDB, Cognito)
    └── README.md             # Exact PowerShell sam build / deploy / cleanup commands
```

---

## API Endpoints

| Method | Path | Purpose | Local / AWS |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Backend liveness (`status`, `service`, `stage`, `simulated_data`) | Both |
| `GET` | `/simulation/scenarios` | Lists the 50 predefined sample scenarios (`SCN-001`–`SCN-050`) | Both |
| `POST` | `/simulation/run` | Runs a scenario simulation (ETA timeline, fog, uncertainty, alerts) | Both |
| `POST` | `/evaluation/run` | Scores Fog Mode vs. Baseline A (`Delay > 10m`) and Baseline B (`ETA > Departure`) | Both |
| `POST` | `/recovery/options` | Returns up to 3 alternative trains with reservation status & disclaimer | Both |
| `POST` | `/journeys` | Saves a passenger journey (Cognito `sub` when configured, else guest header) | DynamoDB / in-memory |
| `GET` | `/journeys` | Lists saved journeys for the current passenger | DynamoDB / in-memory |
| `DELETE` | `/journeys/{journeyId}` | Deletes a saved journey for the current passenger | DynamoDB / in-memory |

When the backend is unreachable or unset, the frontend silently falls back to built-in demo data and `localStorage` so passenger screens never show raw errors, CORS messages, or `localhost`.

---

## Environment Variables

### Backend (optional locally, set by SAM on AWS)
- `CORS_ORIGINS` — comma-separated allowed origins (default: `http://localhost:5173,http://127.0.0.1:5173`)
- `FOGMODE_TABLE` — DynamoDB table name (unset locally → in-memory store)
- `FOGMODE_DATA_DIR` — override path to `data/`
- `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID`, `COGNITO_REGION` — enables JWT verification on `/journeys` (unset locally → `X-Passenger-Id` / `guest` fallback)

### Frontend (`frontend/.env.local`, copied from `frontend/.env.example`)
- `VITE_FOGMODE_API_BASE_URL` — FastAPI base URL (local: `http://127.0.0.1:8000`; fallback alias `VITE_API_BASE_URL`)
- `VITE_FOGMODE_DATA_MODE` — `live` (falls back silently to demo if unreachable) or `mock`
- `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID` — optional Cognito IDs (unset locally → guest local profile)

Never commit `.env` or `.env.local` files.

---

## Running Locally

```powershell
# Terminal 1 — FastAPI Backend
cd C:\Users\dhars\OneDrive\Documents\Fog-Mode-2\backend
.\.venv\Scripts\python.exe -m uvicorn app.api:app --host 127.0.0.1 --port 8000

# Terminal 2 — Fog Mode V2 Frontend
cd C:\Users\dhars\OneDrive\Documents\Fog-Mode-2\frontend
Copy-Item .env.example .env.local   # if not already present
npm install                         # if not already installed
npm run dev
```

Open:
- Landing page: `http://127.0.0.1:5173/`
- Passenger view (**My Journey**): `http://127.0.0.1:5173/journey`
- **Tech Lab** (linked via `"For judges"` in footer): `http://127.0.0.1:5173/simulation`

---

## Testing & Verification

```powershell
# Backend (56 tests)
cd C:\Users\dhars\OneDrive\Documents\Fog-Mode-2\backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend (23 tests + typecheck + lint + production build)
cd C:\Users\dhars\OneDrive\Documents\Fog-Mode-2\frontend
npm test
npx tsc --noEmit
npm run lint
npm run build
```

---

## Known Limitations

- **Sample data only:** All schedules, ETAs, fog observations, evaluation metrics (50 synthetic scenarios), and reservation statuses are sample data — no live railway or IRCTC integration yet.
- **No live AWS deployment executed yet:** SAM template is ready in `infrastructure/aws/template.yaml`; live `sam build`, DynamoDB, and Cognito email-code verification must be run in your AWS account.
- **Recovery station codes:** Simulation responses omit station names; custom journeys pass their entered stations to `/recovery/options`, and non-sample routes display `"We couldn't find a direct alternative in our sample data."`.
- **Sample train names:** `data/trains.json` contains literal `"Simulated ..."` train names returned verbatim by `/recovery/options`.
Run the frontend locally:
  cd frontend
  npm install
  create frontend/.env.local with:
    VITE_FOGMODE_API_BASE_URL=https://im44rgsjm3nqwcrethtprwmfry0luwdb.lambda-url.ap-south-1.on.aws
    VITE_COGNITO_USER_POOL_ID=ap-south-1_cAGMki9T9
    VITE_COGNITO_CLIENT_ID=sjqib10rfe2qh8q3hrfjcieuk
  npm run dev
  open http://127.0.0.1:5173