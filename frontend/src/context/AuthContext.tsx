import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "../lib/firebase";
import {
  DEMO_ACCOUNTS,
  PERSONA_SIMULATORS,
  getDemoProfileFromStorage,
  type UserRole,
  type WorkspaceUser,
} from "../data/seedData";

interface AuthContextValue {
  user: { uid: string; email: string; isDemo?: boolean } | null;
  profile: WorkspaceUser | null;
  loading: boolean;
  isFirebaseConfigured: boolean;
  login: (email: string, password: string) => Promise<unknown>;
  loginDemo: (roleKey?: UserRole, customUser?: WorkspaceUser) => void;
  switchWorkspacePersona: (persona: WorkspaceUser) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function resolveInitialPersona(): WorkspaceUser | null {
  const stored = getDemoProfileFromStorage();
  if (stored) return stored;
  if (sessionStorage.getItem("ripple_signed_out") === "1") return null;
  const fallback = DEMO_ACCOUNTS.admin;
  try {
    sessionStorage.setItem("ripple_demo_profile", JSON.stringify(fallback));
  } catch {
  }
  return fallback;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const initial = resolveInitialPersona();
  const [user, setUser] = useState<{
    uid: string;
    email: string;
    isDemo?: boolean;
  } | null>(
    initial ? { uid: initial.uid, email: initial.email, isDemo: true } : null
  );
  const [profile, setProfile] = useState<WorkspaceUser | null>(initial);
  const [loading, setLoading] = useState<boolean>(
    isFirebaseConfigured && !initial
  );

  const fetchFirestoreProfile = useCallback(
    async (firebaseUser: { uid: string; email: string | null }) => {
      if (!db) return null;
      const snap = await getDoc(doc(db, "users", firebaseUser.uid));
      if (!snap.exists()) {
        const fallback: WorkspaceUser = {
          uid: firebaseUser.uid,
          email: firebaseUser.email || "exec@ripple.ai",
          name: firebaseUser.email?.split("@")[0] || "Executive User",
          initials: "EX",
          title: "Enterprise Operator",
          role: "admin",
          teamId: "team_product_ops",
        };
        setProfile(fallback);
        return fallback;
      }
      const d = snap.data();
      const loaded: WorkspaceUser = {
        uid: firebaseUser.uid,
        email: d.email || firebaseUser.email || "",
        name: d.name || d.email || "Workspace User",
        initials: d.initials || "WU",
        title: d.title || "Team Lead",
        role: (d.role as UserRole) || "member",
        teamId: d.teamId || "team_product_ops",
      };
      setProfile(loaded);
      return loaded;
    },
    []
  );

  useEffect(() => {
    if (getDemoProfileFromStorage()) {
      setLoading(false);
      return undefined;
    }
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return undefined;
    }
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setLoading(true);
      if (currentUser) {
        setUser({ uid: currentUser.uid, email: currentUser.email || "" });
        try {
          await fetchFirestoreProfile(currentUser);
        } catch {
          setProfile(DEMO_ACCOUNTS.admin);
        }
      } else {
        setUser(null);
        setProfile(null);
      }
      setLoading(false);
    });
    return unsub;
  }, [fetchFirestoreProfile]);

  const login = useCallback((email: string, password: string) => {
    sessionStorage.removeItem("ripple_demo_profile");
    sessionStorage.removeItem("ripple_signed_out");
    if (!auth) {
      return Promise.reject(
        new Error(
          "Firebase Cloud Auth is not configured. Select an Executive Persona below."
        )
      );
    }
    return signInWithEmailAndPassword(auth, email, password);
  }, []);

  const loginDemo = useCallback(
    (roleKey: UserRole = "admin", customUser?: WorkspaceUser) => {
      const account =
        customUser ||
        PERSONA_SIMULATORS.find((p) => p.role === roleKey) ||
        DEMO_ACCOUNTS.admin;
      sessionStorage.removeItem("ripple_signed_out");
      sessionStorage.setItem("ripple_demo_profile", JSON.stringify(account));
      setUser({ uid: account.uid, email: account.email, isDemo: true });
      setProfile(account);
      setLoading(false);
    },
    []
  );

  const switchWorkspacePersona = useCallback((persona: WorkspaceUser) => {
    sessionStorage.removeItem("ripple_signed_out");
    sessionStorage.setItem("ripple_demo_profile", JSON.stringify(persona));
    setUser({ uid: persona.uid, email: persona.email, isDemo: true });
    setProfile(persona);
  }, []);

  const logout = useCallback(async () => {
    sessionStorage.removeItem("ripple_demo_profile");
    sessionStorage.setItem("ripple_signed_out", "1");
    if (auth) {
      try {
        await signOut(auth);
      } catch {
      }
    }
    setUser(null);
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        isFirebaseConfigured,
        login,
        loginDemo,
        switchWorkspacePersona,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
