import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { supabase } from "../supabaseClient.js";

const router = Router();
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

const usernameAvailabilityLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: "Too many username checks. Try again shortly." }),
});

router.get("/username-available", usernameAvailabilityLimiter, async (req, res) => {
  const username = typeof req.query.u === "string" ? req.query.u.trim() : "";
  if (!USERNAME_PATTERN.test(username)) {
    return res.status(400).json({ error: "Username must be 3 to 20 letters, numbers or underscores" });
  }

  const { count, error } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .ilike("username", username);
  if (error) {
    console.error("Username availability check failed");
    return res.status(500).json({ error: "Could not check username availability" });
  }
  return res.json({ available: count === 0 });
});

export default router;
