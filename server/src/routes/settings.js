import { Router } from "express";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/notifications", requireAuth, async (req, res) => {
  const { data, error } = await supabase.from("profiles").select("settings").eq("id", req.user.id).single();
  if (error) return res.status(500).json({ error: "Could not load notification preferences" });
  const settings = data.settings || {};
  return res.json({ notify_ratings: settings.notify_ratings !== false, notify_comments: settings.notify_comments !== false });
});

router.patch("/notifications", requireAuth, async (req, res) => {
  const { notify_ratings, notify_comments } = req.body || {};
  if (typeof notify_ratings !== "boolean" || typeof notify_comments !== "boolean") {
    return res.status(400).json({ error: "Notification preferences must be true or false" });
  }
  const { data: profile, error: profileError } = await supabase.from("profiles").select("settings").eq("id", req.user.id).single();
  if (profileError) return res.status(500).json({ error: "Could not save notification preferences" });
  const current = profile.settings || {};
  const settings = { ...current, notify_ratings, notify_comments };
  const { error } = await supabase.from("profiles").update({ settings }).eq("id", req.user.id);
  if (error) return res.status(500).json({ error: "Could not save notification preferences" });
  return res.json({ notify_ratings, notify_comments });
});

router.post("/feedback", requireAuth, async (req, res) => {
  const category = req.body.category;
  const message = typeof req.body.message === "string" ? req.body.message.trim() : "";
  if (!["bug", "idea", "other"].includes(category)) {
    return res.status(400).json({ error: "Choose a valid feedback category" });
  }
  if (message.length < 10 || message.length > 2000) {
    return res.status(400).json({ error: "Feedback must be 10 to 2000 characters" });
  }

  const { data, error } = await supabase
    .from("account_feedback")
    .insert({ user_id: req.user.id, category, message })
    .select("id, created_at")
    .single();
  if (error) {
    console.error("Account feedback submission failed");
    return res.status(500).json({ error: "Could not send feedback" });
  }
  return res.status(201).json({ ok: true, id: data.id, created_at: data.created_at });
});

export default router;
