import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { API_BASE_URL } from "../lib/api";
import { auth } from "../lib/firebase";
import { useAuth } from "../context/AuthContext";
import { formatDualTimestamp } from "../data/seedData";

interface KeyStatusResponse {
  configured: boolean;
  source: "firestore" | "env" | "none";
  key_preview: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

interface KeyUpdateResponse {
  status: string;
  key_preview: string;
}

interface KeyTestResponse {
  status: string;
  model: string;
  latency_ms: number;
  key_preview: string;
}

const API_BASE =
  API_BASE_URL || (import.meta.env.DEV ? "http://localhost:8000" : "");

async function requestAdminKeyEndpoint<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  if (!API_BASE) {
    throw new Error(
      "VITE_API_BASE_URL is not configured. Set it to your Render backend URL in Vercel Environment Variables."
    );
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };

  if (auth?.currentUser) {
    const idToken = await auth.currentUser.getIdToken();
    headers.Authorization = `Bearer ${idToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch (err: any) {
    throw new Error(
      `Network unreachable (${API_BASE}${path}): ${
        err?.message || "Failed to connect to FastAPI backend"
      }`
    );
  }

  if (!response.ok) {
    let detail = response.statusText || "Request failed";
    try {
      const payload = await response.json();
      if (payload?.detail) {
        detail =
          typeof payload.detail === "string"
            ? payload.detail
            : JSON.stringify(payload.detail);
      }
    } catch {
    }
    throw new Error(`HTTP ${response.status}: ${detail}`);
  }

  return (await response.json()) as T;
}

export default function LiveGeminiKeyCard() {
  const { user } = useAuth();
  const hasFirebaseSession = Boolean(auth?.currentUser && !user?.isDemo);

  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [statusData, setStatusData] = useState<KeyStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [testing, setTesting] = useState<boolean>(false);

  const [saveBanner, setSaveBanner] = useState<string>("");
  const [verifiedTest, setVerifiedTest] = useState<KeyTestResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>("");

  const fetchKeyStatus = useCallback(async () => {
    if (!API_BASE || !hasFirebaseSession) {
      setLoadingStatus(false);
      return;
    }
    setLoadingStatus(true);
    setErrorMessage("");
    try {
      const data = await requestAdminKeyEndpoint<KeyStatusResponse>(
        "/admin/keys/status",
        { method: "GET" }
      );
      setStatusData(data);
    } catch (err: any) {
      setErrorMessage(err?.message || "Unable to fetch /admin/keys/status");
    } finally {
      setLoadingStatus(false);
    }
  }, [hasFirebaseSession]);

  useEffect(() => {
    void fetchKeyStatus();
  }, [fetchKeyStatus]);

  const handleSaveLiveKey = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = geminiApiKey.trim();
    if (!trimmed) return;

    setSaving(true);
    setErrorMessage("");
    setSaveBanner("");
    setVerifiedTest(null);

    try {
      const result = await requestAdminKeyEndpoint<KeyUpdateResponse>(
        "/admin/keys",
        {
          method: "POST",
          body: JSON.stringify({ gemini_api_key: trimmed }),
        }
      );
      setGeminiApiKey("");
      setSaveBanner(
        `Saved live Gemini key to Firestore (${result.key_preview})`
      );
      setStatusData((prev) => ({
        configured: true,
        source: "firestore",
        key_preview: result.key_preview,
        updated_at: new Date().toISOString(),
        updated_by: auth?.currentUser?.uid || prev?.updated_by || null,
      }));
      await fetchKeyStatus();
    } catch (err: any) {
      setErrorMessage(err?.message || "Failed to update live Gemini API key.");
    } finally {
      setSaving(false);
    }
  };

  const handleTestLiveKey = async () => {
    setTesting(true);
    setErrorMessage("");
    setVerifiedTest(null);

    try {
      const result = await requestAdminKeyEndpoint<KeyTestResponse>(
        "/admin/keys/test",
        { method: "POST" }
      );
      setVerifiedTest(result);
    } catch (err: any) {
      setErrorMessage(err?.message || "Live Gemini key verification failed.");
    } finally {
      setTesting(false);
    }
  };

  const dualUpdated = formatDualTimestamp(statusData?.updated_at);

  return (
    <section className="xl:col-span-4 liquid-glass rounded-2xl p-6 space-y-5 flex flex-col justify-between">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-amber-500" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Live Gemini API Key
            </h2>
          </div>

          <button
            type="button"
            disabled={loadingStatus || !API_BASE || !hasFirebaseSession}
            onClick={() => void fetchKeyStatus()}
            title="Refresh key status"
            className="rounded-xl app-subsurface p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${loadingStatus ? "animate-spin" : ""}`}
            />
          </button>
        </div>

        <div className="rounded-xl app-subsurface p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Current Key Preview
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                statusData?.configured
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
              }`}
            >
              {loadingStatus
                ? "Checking..."
                : statusData?.configured
                ? `Active (${statusData.source})`
                : !hasFirebaseSession
                ? "Demo Session"
                : "Not Connected"}
            </span>
          </div>

          <p className="font-mono text-base font-bold text-cyan-700 dark:text-cyan-300">
            {statusData?.key_preview || "No key loaded"}
          </p>

          {statusData?.updated_at && (
            <div className="pt-2 border-t border-slate-200 dark:border-white/10 font-mono text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
              <p>{dualUpdated.utc}</p>
              <p className="text-cyan-700 dark:text-cyan-400">{dualUpdated.ist}</p>
            </div>
          )}
        </div>

        {!API_BASE ? (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            Set <code className="font-mono">VITE_API_BASE_URL</code> to your Render API URL in Vercel Environment Variables to manage live keys.
          </div>
        ) : (
          !hasFirebaseSession && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              Sign in with a real Firebase Admin account to save keys to{" "}
              <code className="font-mono">{API_BASE}</code>.
            </div>
          )
        )}

        <form onSubmit={handleSaveLiveKey} className="space-y-3">
          <input
            type="password"
            required
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            placeholder="Paste Gemini API key (AIzaSy...)"
            className="w-full rounded-xl app-input px-4 py-2.5 font-mono text-sm focus:border-cyan-500 focus:outline-none"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="submit"
              disabled={saving || !geminiApiKey.trim() || !API_BASE || !hasFirebaseSession}
              className="rounded-xl bg-cyan-500 hover:bg-cyan-400 px-3.5 py-2.5 text-sm font-bold text-white dark:text-slate-950 disabled:opacity-50 transition-colors"
            >
              {saving ? "Saving..." : "Save Live Key"}
            </button>

            <button
              type="button"
              disabled={testing || !API_BASE || !hasFirebaseSession}
              onClick={handleTestLiveKey}
              className="inline-flex items-center justify-center gap-2 rounded-xl app-subsurface px-3.5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-500/40 disabled:opacity-50"
            >
              <Activity className="h-4 w-4 text-emerald-500" />
              <span>{testing ? "Testing..." : "Test Live Key"}</span>
            </button>
          </div>
        </form>

        {saveBanner && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/12 p-3.5 flex items-start gap-2.5 text-sm text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>{saveBanner}</span>
          </div>
        )}

        {verifiedTest && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-200">
              <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
              Verified ({verifiedTest.model})
            </span>
            <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300">
              {verifiedTest.latency_ms} ms
            </span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/12 p-3.5 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200 break-words"
          >
            <AlertCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
            <span className="font-mono leading-relaxed">{errorMessage}</span>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed border-t border-slate-200 dark:border-white/10 pt-3">
        Stored securely in Firestore <code className="font-mono">config/api_keys</code> and refreshed immediately in FastAPI without redeploying.
      </p>
    </section>
  );
}
