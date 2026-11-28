# The Ripple Effect — INNOVEDAM 2026

**INNOVEDAM 2026: The Intelligent Enterprise** — Collaborative hackathon project by Team **“The One Piece of Code”**.
An AI-assisted organizational intelligence platform combining 3D topology visualization, deterministic dependency modeling, need-to-know privacy scoping, and Google Gemini impact analysis.

---

## Deploying to Render (Backend) & Vercel (Frontend)

### 1. Deploy Backend on Render
You can deploy either via **Render Blueprint** (recommended) or a manual **Web Service**:

- **Option A — Render Blueprint (1-Click from Repo Root):**
  1. In Render Dashboard, click **New + → Blueprint** and connect this GitHub repository.
  2. Render will automatically detect [`render.yaml`](./render.yaml) at the repository root (`rootDir: backend`, `healthCheckPath: /health`, Python `3.12.8`).
  3. Fill in the prompted environment variables (see table below).

- **Option B — Manual Web Service:**
  - **Root Directory:** `backend`
  - **Runtime:** `Python 3`
  - **Build Command:** `pip install -r requirements.txt`
  - **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`

#### Render Environment Variables
| Variable | Required | Description |
| :--- | :---: | :--- |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Yes (for Live Firebase mode) | Paste your Firebase Admin service account JSON (single-line JSON or base64-encoded JSON), **or** upload `serviceAccountKey.json` in Render **Secret Files**. |
| `GEMINI_API_KEY` | Recommended | Fallback Gemini API key (`AIzaSy...`). Can also be rotated live from the Admin Console. |
| `FRONTEND_URL` | Recommended | Your primary Vercel URL, e.g. `https://innovedam.vercel.app` (`*.vercel.app` preview domains are also allowed automatically). |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-2.5-flash`. |

Verify the backend is live by visiting `https://<your-render-service>.onrender.com/health`.

---

### 2. Deploy Frontend on Vercel
This repository supports deploying on Vercel **either** from the repository root (via root [`vercel.json`](./vercel.json)) **or** with **Root Directory** set to `frontend` (via [`frontend/vercel.json`](./frontend/vercel.json)):

1. In Vercel Dashboard, click **Add New… → Project** and import this repository.
2. Add Environment Variables (optional if using Quick Demo Accounts only; required for live Render + Firebase sync):

| Variable | Description |
| :--- | :--- |
| `VITE_API_BASE_URL` | Your Render backend URL, e.g. `https://ripple-effect-api.onrender.com` |
| `VITE_FIREBASE_API_KEY` | Firebase Web App API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | `<project-id>.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | Firebase Project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | `<project-id>.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase Messaging Sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase Web App ID |

3. Click **Deploy**.
4. **Firebase Auth Domain Check:** In Firebase Console → **Authentication → Settings → Authorized domains**, add your `.vercel.app` domain so Firebase Sign-In works in production.
5. **First Admin Bootstrap:** The very first Firebase Auth user to sign in against an empty Firestore `users` collection is automatically granted the `admin` role and the 8-team topology is seeded automatically.
