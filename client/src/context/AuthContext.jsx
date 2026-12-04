import { createContext, useContext, useEffect, useState } from "react";
import { api } from "../lib/api";
import { isGmail } from "../lib/email";

const isEmailConfirmed = (user) => Boolean(user?.email_confirmed_at);
const supabaseAuthStorageKey = () => {
  const projectReference = new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split(".")[0];
  return `sb-${projectReference}-auth-token`;
};
const policyMessage = (code) => {
  if (code === "EMAIL_NOT_VERIFIED") return "Please verify your email address before using Ruta PH.";
  if (code === "GMAIL_ONLY") return "Ruta PH accounts must use a Gmail address. Sign in with an @gmail.com account.";
  return "";
};

const AuthContext = createContext(null);
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authMessage, setAuthMessage] = useState("");

  async function loadProfile() {
    try {
      setProfile(await api("/profiles/me"));
    } catch {
      setProfile(null);
    }
  }

  function clearStoredAuthData() {
    const storageKey = supabaseAuthStorageKey();
    for (const storageName of ["localStorage", "sessionStorage"]) {
      try {
        const storage = window[storageName];
        storage.removeItem(storageKey);
        storage.removeItem(`${storageKey}-code-verifier`);
      } catch (error) {
        console.error(`Could not clear the Supabase session from ${storageName}`, error);
      }
    }
  }

  useEffect(() => {
    let cancelled = false;
    let subscription;
    const handleAuthPolicyError = (event) => {
      const message = policyMessage(event.detail?.code);
      if (!message) return;
      setAuthMessage(message);
      setSession(null);
      setProfile(null);
      import("../lib/supabase")
        .then(({ supabase }) => supabase.auth.signOut())
        .catch((error) => console.error("Could not sign out a rejected session", error));
    };
    window.addEventListener("ruta-auth-policy-error", handleAuthPolicyError);

    import("../lib/supabase").then(async ({ supabase }) => {
      if (cancelled) return;
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      const user = data.session?.user;
      const confirmedSession = isEmailConfirmed(user) && isGmail(user?.email) ? data.session : null;
      if (data.session && !isEmailConfirmed(user)) {
        setAuthMessage(policyMessage("EMAIL_NOT_VERIFIED"));
        await supabase.auth.signOut();
      } else if (data.session && !isGmail(user?.email)) {
        setAuthMessage(policyMessage("GMAIL_ONLY"));
        await supabase.auth.signOut();
      }
      setSession(confirmedSession);
      if (confirmedSession) await loadProfile();
      if (cancelled) return;
      setLoading(false);

      const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
        if (nextSession && !isEmailConfirmed(nextSession.user)) {
          setAuthMessage(policyMessage("EMAIL_NOT_VERIFIED"));
          setSession(null);
          setProfile(null);
          setTimeout(() => supabase.auth.signOut(), 0);
          return;
        }
        if (nextSession && !isGmail(nextSession.user.email)) {
          setAuthMessage(policyMessage("GMAIL_ONLY"));
          setSession(null);
          setProfile(null);
          setTimeout(() => supabase.auth.signOut(), 0);
          return;
        }
        if (event === "USER_UPDATED") {
          setSession(nextSession);
          if (nextSession) setTimeout(loadProfile, 0);
          else setProfile(null);
          return;
        }
        setSession(nextSession);
        if (!nextSession) setProfile(null);
        // load the profile outside the callback to avoid auth deadlocks
        else setTimeout(loadProfile, 0);
      });
      subscription = listener.subscription;
    }).catch(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
      subscription?.unsubscribe();
      window.removeEventListener("ruta-auth-policy-error", handleAuthPolicyError);
    };
  }, []);

  const value = {
    session,
    profile,
    loading,
    authMessage,
    clearAuthMessage: () => setAuthMessage(""),
    isAdmin: profile?.role === "admin",
    refreshProfile: loadProfile,
    logout: async () => {
      const { supabase } = await import("../lib/supabase");
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      setSession(null);
      setProfile(null);
      setAuthMessage("");
      clearStoredAuthData();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
