import { Router } from "express";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

// Get my own profile
router.get("/me", requireAuth, (req, res) => {
  res.json(req.profile);
});

// Update my profile (only safe fields)
router.patch("/me", requireAuth, async (req, res) => {
  const { username, full_name, bio, avatar_url } = req.body;
  const updates = {};
  if (username !== undefined) updates.username = String(username).trim();
  if (full_name !== undefined) updates.full_name = full_name;
  if (bio !== undefined) updates.bio = bio;
  if (avatar_url !== undefined) updates.avatar_url = avatar_url;

  const { data, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", req.user.id)
    .select(
      "id, username, full_name, bio, avatar_url, role, warning_count, is_suspended, suspended_until, ai_daily_limit, created_at"
    )
    .single();

  if (error) {
    const msg = error.code === "23505" ? "Username already taken" : error.message;
    return res.status(400).json({ error: msg });
  }
  res.json(data);
});

// Public profile with follower counts
router.get("/:username", async (req, res) => {
  const { data: p } = await supabase
    .from("profiles")
    .select("id, username, full_name, bio, avatar_url, created_at")
    .eq("username", req.params.username)
    .single();
  if (!p) return res.status(404).json({ error: "User not found" });

  const [{ count: followers }, { count: following }] = await Promise.all([
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("following_id", p.id),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", p.id),
  ]);

  res.json({ ...p, followers, following });
});

export default router;