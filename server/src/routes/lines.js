import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAuth } from "../middleware/auth.js";
import { decodePolyline, lengthMeters } from "../lib/polyline.js";
import { validateSnapPoints } from "../lib/lineValidation.js";
import { isWithinPhilippinesBounds } from "../lib/placeValidation.js";
import { snapRoadPath } from "../lib/roadpath.js";

const router = Router();
const snapLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({ error: "Too many road snapping requests. Try again shortly." }),
});

router.post("/snap", requireAuth, snapLimiter, async (req, res) => {
  const validation = validateSnapPoints(req.body?.points);
  if (validation.error) return res.status(400).json({ error: validation.error });

  const result = await snapRoadPath(validation.points);
  if (!result) {
    return res.status(502).json({
      error: "Road snapping is unavailable right now. Turn off 'Snap to roads' or try again.",
    });
  }

  let vertices;
  try {
    vertices = decodePolyline(result.polyline);
  } catch {
    return res.status(502).json({
      error: "Road snapping is unavailable right now. Turn off 'Snap to roads' or try again.",
    });
  }

  if (vertices.length < 2) {
    return res.status(502).json({
      error: "Road snapping is unavailable right now. Turn off 'Snap to roads' or try again.",
    });
  }

  if (vertices.some(([lat, lng]) => !isWithinPhilippinesBounds({ lat, lng }))) {
    return res.status(502).json({
      error: "Road snapping is unavailable right now. Turn off 'Snap to roads' or try again.",
    });
  }

  if (vertices.length > 5000) {
    return res.status(400).json({ error: "Snapped line may contain at most 5,000 vertices" });
  }
  if (result.distance_m > 400000 || lengthMeters(vertices) > 400000) {
    return res.status(400).json({ error: "Snapped line must be no longer than 400 km" });
  }

  return res.json(result);
});

export default router;
