import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAuth } from "../middleware/auth.js";
import { reverseGeocodePlace, searchPlaceCandidates } from "../lib/geocode.js";

const router = Router();
const reverseLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: "Too many location lookups. Try again shortly." }),
});

function coordinate(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

router.get("/search", requireAuth, async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (query.length < 3) {
    return res.status(400).json({ error: "Enter at least 3 characters to search for a place" });
  }

  return res.json(await searchPlaceCandidates(query));
});

router.get("/reverse", requireAuth, reverseLimiter, async (req, res) => {
  const lat = coordinate(req.query.lat);
  const lng = coordinate(req.query.lng);
  if (lat == null || lng == null || lat < 4 || lat > 21.5 || lng < 116 || lng > 127) {
    return res.status(400).json({ error: "Coordinates must be within the Philippines" });
  }

  return res.json(await reverseGeocodePlace(lat, lng));
});

export default router;
