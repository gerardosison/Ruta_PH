import { supabase } from "../supabaseClient.js";

export const isEmailConfirmed = (user) => Boolean(
  user?.email_confirmed_at || user?.confirmed_at
);

export function createRequireAuth(authClient = supabase) {
  return async function requireAuthenticatedUser(req, res, next) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: "Login required" });

    const { data, error } = await authClient.auth.getUser(token);
    if (error || !data.user) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }
    if (!isEmailConfirmed(data.user)) {
      return res.status(403).json({
        error: "Confirm your email address before using Ruta PH.",
        code: "email_not_confirmed",
      });
    }

    const { data: profile, error: profileError } = await authClient
      .from("profiles")
      .select(
        "id, username, full_name, bio, avatar_url, role, warning_count, is_suspended, suspended_until, ai_daily_limit, created_at"
      )
      .eq("id", data.user.id)
      .single();

    if (profileError || !profile) return res.status(403).json({ error: "Profile not found" });

    if (profile.is_suspended) {
      const stillSuspended =
        !profile.suspended_until || new Date(profile.suspended_until) > new Date();
      if (stillSuspended) {
        return res.status(403).json({ error: "Your account is suspended" });
      }
    }

    req.user = data.user;
    req.profile = profile;
    return next();
  };
}

// Requires a confirmed email and valid login token; attaches req.user and req.profile.
export const requireAuth = createRequireAuth();

// Use after requireAuth on admin-only routes.
export function requireAdmin(req, res, next) {
  if (req.profile?.role !== "admin") {
    return res.status(403).json({ error: "Admin access only" });
  }
  next();
}
