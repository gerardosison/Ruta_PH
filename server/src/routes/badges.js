import { Router } from "express";
import { supabase } from "../supabaseClient.js";
import {
  BADGE_LABELS,
  BADGE_TIERS,
  buildTierRequirements,
  loadBadgeThresholds,
} from "../lib/contributorBadges.js";

const router = Router();

router.get("/badges", async (_req, res) => {
  let thresholds;
  try {
    thresholds = await loadBadgeThresholds(supabase);
  } catch (error) {
    console.error("Could not load badge requirements");
    const status = error?.message === "Badge thresholds are not configured" ? 503 : 500;
    return res.status(status).json({
      error: status === 503 ? "Badge requirements are not configured" : "Could not load badge requirements",
    });
  }

  return res.json({
    tiers: BADGE_TIERS.map((id) => ({
      id,
      label: BADGE_LABELS[id],
      requirements: buildTierRequirements(thresholds[id]),
    })),
    disclaimer: "Badges reflect community activity. They are not an identity check and can change.",
  });
});

export default router;
