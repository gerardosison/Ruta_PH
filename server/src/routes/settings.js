import { Router } from "express";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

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
