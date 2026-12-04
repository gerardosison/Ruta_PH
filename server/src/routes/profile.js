import { Router } from "express";
import multer from "multer";
import crypto from "crypto";
import { rateLimit } from "express-rate-limit";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";
import { detectAvatarFileType } from "../lib/avatarValidation.js";
import {
  BADGE_LABELS,
  buildProgressRequirements,
  loadBadgeThresholds,
  nextBadgeTier,
  normalizeContributorStats,
} from "../lib/contributorBadges.js";

const router = Router();
const AVATAR_BUCKET = "avatars";
const LEGACY_AVATAR_BUCKET = "profile-avatars";
const avatarUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });
const avatarUploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: "You can upload up to 10 profile photos per hour" }),
});
const badgeProgressLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: "Too many badge progress requests. Try again shortly." }),
});
const PROFILE_FIELDS = "id, username, full_name, bio, avatar_url, role, warning_count, is_suspended, suspended_until, ai_daily_limit, contributor_level, created_at";

function existingAvatarObject(url, userId) {
  if (!url) return null;
  try {
    const pathname = new URL(url).pathname;
    for (const bucket of [AVATAR_BUCKET, LEGACY_AVATAR_BUCKET]) {
      const objectPath = pathname.split(`/storage/v1/object/public/${bucket}/`)[1];
      const decodedPath = objectPath && decodeURIComponent(objectPath);
      if (decodedPath?.startsWith(`${userId}/`)) return { bucket, path: decodedPath };
    }
    return null;
  } catch {
    return null;
  }
}

function isMissingAvatarBucket(error) {
  return Number(error?.statusCode) === 404 ||
    String(error?.message || "").toLowerCase().includes("bucket not found");
}

// Get my own profile
router.get("/me", requireAuth, (req, res) => {
  res.json(req.profile);
});

router.get("/me/badge-progress", requireAuth, badgeProgressLimiter, async (req, res) => {
  const [{ data: profile, error: profileError }, { data: stats, error: statsError }, thresholdsResult] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("contributor_level, badge_override, created_at")
        .eq("id", req.user.id)
        .single(),
      supabase.rpc("contributor_stats", { uid: req.user.id }),
      loadBadgeThresholds(supabase).then(
        (value) => ({ value, error: null }),
        (error) => ({ value: null, error })
      ),
    ]);

  if (profileError) return res.status(500).json({ error: "Could not load badge progress" });
  if (statsError) return res.status(500).json({ error: "Could not load badge statistics" });
  if (thresholdsResult.error) {
    console.error("Could not load badge thresholds");
    return res.status(500).json({ error: "Could not load badge progress" });
  }

  const normalized = normalizeContributorStats(stats, profile.created_at);
  if (normalized.error) return res.status(500).json({ error: normalized.error });

  const next = nextBadgeTier(profile.contributor_level);
  const override = profile.badge_override ?? null;
  return res.json({
    level: profile.contributor_level,
    override,
    ...(override !== null ? { override_message: "Your badge level is set by an admin." } : {}),
    stats,
    next: next
      ? {
          tier: next,
          label: BADGE_LABELS[next],
          requirements: buildProgressRequirements(
            thresholdsResult.value[next],
            normalized.values
          ),
        }
      : null,
  });
});

// Update my profile (only safe fields)
router.patch("/me", requireAuth, async (req, res) => {
  const { username, full_name, bio } = req.body;
  const updates = {};
  if (username !== undefined) {
    const cleanUsername = String(username).trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(cleanUsername)) {
      return res.status(400).json({ error: "Username must be 3 to 20 letters, numbers or underscores" });
    }
    updates.username = cleanUsername;
  }
  if (full_name !== undefined) {
    if (typeof full_name !== "string" || full_name.length > 100) return res.status(400).json({ error: "Full name must be 100 characters or fewer" });
    updates.full_name = full_name.trim();
  }
  if (bio !== undefined) {
    if (typeof bio !== "string" || bio.length > 500) return res.status(400).json({ error: "Bio must be 500 characters or fewer" });
    updates.bio = bio.trim();
  }
  if (!Object.keys(updates).length) return res.status(400).json({ error: "Add a profile field to update" });

  const { data, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", req.user.id)
    .select(
      PROFILE_FIELDS
    )
    .single();

  if (error) {
    const msg = error.code === "23505" ? "Username already taken" : "Could not update your profile";
    return res.status(400).json({ error: msg });
  }
  res.json(data);
});

router.post("/me/avatar", requireAuth, avatarUploadLimiter, (req, res, next) => {
  avatarUpload.single("avatar")(req, res, (error) => {
    if (!error) return next();
    if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "Avatar must be 2 MB or smaller after resizing" });
    return res.status(400).json({ error: "Could not read the avatar file" });
  });
}, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose an avatar image first" });
  const fileType = detectAvatarFileType(req.file.mimetype, req.file.buffer);
  if (!fileType) {
    return res.status(400).json({ error: "Avatar must be a valid JPG, PNG or WEBP image" });
  }

  const objectPath = `${req.user.id}/${crypto.randomUUID()}.${fileType.ext}`;
  const { error: uploadError } = await supabase.storage.from(AVATAR_BUCKET).upload(objectPath, req.file.buffer, {
    contentType: req.file.mimetype,
    cacheControl: "3600",
    upsert: false,
  });
  if (uploadError) {
    if (isMissingAvatarBucket(uploadError)) {
      console.error("Create the public bucket 'avatars'");
      return res.status(500).json({ error: "Avatar storage is not configured. Create the public bucket 'avatars' and try again." });
    }
    console.error("Profile avatar upload failed");
    return res.status(500).json({ error: "Avatar upload failed. Please try again later." });
  }

  const previousObject = existingAvatarObject(req.profile.avatar_url, req.user.id);
  const avatar_url = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(objectPath).data.publicUrl;
  const { data, error } = await supabase.from("profiles").update({ avatar_url }).eq("id", req.user.id).select(PROFILE_FIELDS).single();
  if (error) {
    await supabase.storage.from(AVATAR_BUCKET).remove([objectPath]);
    console.error("Profile avatar update failed");
    return res.status(500).json({ error: "Could not update profile avatar" });
  }

  let cleanupWarning = "";
  if (previousObject) {
    const { error: removeError } = await supabase.storage.from(previousObject.bucket).remove([previousObject.path]);
    if (removeError) {
      console.error("Previous profile avatar cleanup failed");
      cleanupWarning = "Your avatar was updated, but the previous image could not be removed.";
    }
  }
  return res.json({ profile: data, warning: cleanupWarning });
});

router.delete("/me/avatar", requireAuth, async (req, res) => {
  const previousObject = existingAvatarObject(req.profile.avatar_url, req.user.id);
  const { data, error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", req.user.id).select(PROFILE_FIELDS).single();
  if (error) return res.status(500).json({ error: "Could not remove profile avatar" });
  if (previousObject) {
    const { error: removeError } = await supabase.storage.from(previousObject.bucket).remove([previousObject.path]);
    if (removeError) {
      console.error("Profile avatar cleanup failed");
      return res.json({ profile: data, warning: "Your avatar was removed, but its stored image could not be deleted." });
    }
  }
  return res.json({ profile: data, warning: "" });
});

// Public profile with follower counts
router.get("/:username", requireAuth, async (req, res) => {
  const { data: p } = await supabase
    .from("profiles")
    .select("id, username, full_name, bio, avatar_url, contributor_level, created_at")
    .eq("username", req.params.username)
    .single();
  if (!p) return res.status(404).json({ error: "User not found" });

  const [followersResult, followingResult, routesResult] = await Promise.all([
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("following_id", p.id),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", p.id),
    supabase.from("routes").select("id", { count: "exact", head: true })
      .eq("author_id", p.id).eq("is_hidden", false),
  ]);
  if (followersResult.error || followingResult.error || routesResult.error) {
    return res.status(500).json({ error: "Could not load profile statistics" });
  }

  res.json({
    ...p,
    followers: followersResult.count || 0,
    following: followingResult.count || 0,
    route_count: routesResult.count || 0,
  });
});

export default router;
