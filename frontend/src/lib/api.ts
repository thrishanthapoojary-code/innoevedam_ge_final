import { auth } from "./firebase";
import {
  DEMO_ACCOUNTS,
  getDemoProfileFromStorage,
  handleDemoApiRequest,
  type WorkspaceUser,
} from "../data/seedData";

const API_BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string) || "").replace(
  /\/+$/,
  ""
);

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
  viewerOverride?: WorkspaceUser | null
): Promise<T> {
  const storedDemo = getDemoProfileFromStorage();
  const effectiveViewer = viewerOverride || storedDemo || DEMO_ACCOUNTS.admin;

  if (!API_BASE_URL || !auth?.currentUser || viewerOverride) {
    return handleDemoApiRequest(path, options, effectiveViewer) as Promise<T>;
  }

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
    const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
      ...options,
      headers,
    });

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
  } catch {
    return handleDemoApiRequest(path, options, effectiveViewer) as Promise<T>;
  }
}
