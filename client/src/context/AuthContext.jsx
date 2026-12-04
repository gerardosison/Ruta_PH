import { createContext, useContext, useEffect, useState } from "react";
import { api } from "../lib/api";

const isEmailConfirmed = (user) => Boolean(user?.email_confirmed_at || user?.confirmed_at);

const AuthContext = createContext(null);
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadProfile() {
    try {
      setProfile(await api("/profiles/me"));
    } catch {
      setProfile(null);
    }
  }

  useEffect(() => {
    let cancelled = false;
    let subscription;
    import("../lib/supabase").then(async ({ supabase }) => {
      if (cancelled) return;
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      const confirmedSession = isEmailConfirmed(data.session?.user) ? data.session : null;
      if (data.session && !confirmedSession) await supabase.auth.signOut();
      setSession(confirmedSession);
      if (confirmedSession) await loadProfile();
      if (cancelled) return;
      setLoading(false);

      const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
        if (nextSession && !isEmailConfirmed(nextSession.user)) {
          setSession(null);
          setProfile(null);
          setTimeout(() => supabase.auth.signOut(), 0);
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
    };
  }, []);

  const value = {
    session,
    profile,
    loading,
    isAdmin: profile?.role === "admin",
    refreshProfile: loadProfile,
    logout: async () => {
      const { supabase } = await import("../lib/supabase");
      return supabase.auth.signOut();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
