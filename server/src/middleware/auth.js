import { supabase } from "../supabaseClient.js";

// Requires a valid login token. Attaches req.user and req.profile.
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Login required" });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "id, username, full_name, bio, avatar_url, role, warning_count, is_suspended, suspended_until, ai_daily_limit, created_at"
    )
    .eq("id", data.user.id)
    .single();

  if (!profile) return res.status(403).json({ error: "Profile not found" });

  if (profile.is_suspended) {
    const stillSuspended =
      !profile.suspended_until || new Date(profile.suspended_until) > new Date();
    if (stillSuspended) {
      return res.status(403).json({ error: "Your account is suspended" });
    }
  }

  req.user = data.user;
  req.profile = profile;
  next();
}

// Use after requireAuth on admin-only routes.
export function requireAdmin(req, res, next) {
  if (req.profile?.role !== "admin") {
    return res.status(403).json({ error: "Admin access only" });
  }
  next();
}