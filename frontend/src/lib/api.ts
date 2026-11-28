import { auth } from "./firebase";
import {
  DEMO_ACCOUNTS,
  getDemoProfileFromStorage,
  handleDemoApiRequest,
  type WorkspaceUser,
} from "../data/seedData";

export function normalizeApiBaseUrl(raw?: string): string {
  const cleaned = (raw || "").trim().replace(/^['"]+|['"]+$/g, "").replace(/\/+$/, "");
  if (!cleaned) return "";
  if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
    return cleaned;
  }
  if (cleaned.startsWith("localhost") || cleaned.startsWith("127.0.0.1")) {
    return `http://${cleaned}`;
  }
  return `https://${cleaned}`;
}

export const API_BASE_URL = normalizeApiBaseUrl(
  import.meta.env.VITE_API_BASE_URL as string | undefined
);

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
  viewerOverride?: WorkspaceUser | null
): Promise<T> {
  const storedDemo = getDemoProfileFromStorage();
  const effectiveViewer = viewerOverride || storedDemo || DEMO_ACCOUNTS.admin;
  const isSimulatingDifferentPersona = Boolean(
    viewerOverride &&
      auth?.currentUser &&
      viewerOverride.uid !== auth.currentUser.uid
  );

  if (
    !API_BASE_URL ||
    !auth?.currentUser ||
    Boolean(storedDemo) ||
    isSimulatingDifferentPersona
  ) {
    return handleDemoApiRequest(path, options, effectiveViewer) as Promise<T>;
  }

  let response: Response;
  try {
    const token = await auth.currentUser.getIdToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...((options.headers as Record<string, string>) || {}),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
      ...options,
      headers,
    });
  } catch {
    return handleDemoApiRequest(path, options, effectiveViewer) as Promise<T>;
  }

  if (response.status === 502 || response.status === 503 || response.status === 504) {
    return handleDemoApiRequest(path, options, effectiveViewer) as Promise<T>;
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const errorBody = await response.json();
      if (errorBody?.detail) {
        message =
          typeof errorBody.detail === "string"
            ? errorBody.detail
            : JSON.stringify(errorBody.detail);
      }
    } catch {
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return null as T;
  }

  return (await response.json()) as T;
}
