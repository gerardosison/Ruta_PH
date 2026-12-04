import { Router } from "express";
import multer from "multer";
import crypto from "crypto";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
const AVATAR_BUCKET = "profile-avatars";
const AVATAR_TYPES = new Map([
  ["image/jpeg", { ext: "jpg", matches: (buffer) => buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff }],
  ["image/png", { ext: "png", matches: (buffer) => buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) }],
  ["image/webp", { ext: "webp", matches: (buffer) => buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP" }],
]);
const avatarUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const PROFILE_FIELDS = "id, username, full_name, bio, avatar_url, role, warning_count, is_suspended, suspended_until, ai_daily_limit, created_at";

function existingAvatarPath(url, userId) {
  if (!url) return null;
  try {
    const path = new URL(url).pathname.split(`/storage/v1/object/public/${AVATAR_BUCKET}/`)[1];
    const decoded = path && decodeURIComponent(path);
    return decoded?.startsWith(`${userId}/`) ? decoded : null;
  } catch {
    return null;
  }
}

// Get my own profile
router.get("/me", requireAuth, (req, res) => {
  res.json(req.profile);
});

// Update my profile (only safe fields)
router.patch("/me", requireAuth, async (req, res) => {
  const { username, full_name, bio } = req.body;
  const updates = {};
  if (username !== undefined) {
    const cleanUsername = String(username).trim();
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
      return res.status(400).json({ error: "Username must be 3 to 30 letters, numbers or underscores" });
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

router.post("/me/avatar", requireAuth, (req, res, next) => {
  avatarUpload.single("avatar")(req, res, (error) => {
    if (!error) return next();
    if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "Avatar must be 5 MB or smaller" });
    return res.status(400).json({ error: "Could not read the avatar file" });
  });
}, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose an avatar image first" });
  const fileType = AVATAR_TYPES.get(req.file.mimetype);
  if (!fileType || !fileType.matches(req.file.buffer)) {
    return res.status(400).json({ error: "Avatar must be a valid JPG, PNG or WEBP image" });
  }

  const path = `${req.user.id}/${crypto.randomUUID()}.${fileType.ext}`;
  const { error: uploadError } = await supabase.storage.from(AVATAR_BUCKET).upload(path, req.file.buffer, {
    contentType: req.file.mimetype,
    upsert: false,
  });
  if (uploadError) {
    console.error("Profile avatar upload failed");
    return res.status(500).json({ error: "Avatar upload failed. Check the profile-avatars storage setup and try again." });
  }

  const previousPath = existingAvatarPath(req.profile.avatar_url, req.user.id);
  const avatar_url = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
  const { data, error } = await supabase.from("profiles").update({ avatar_url }).eq("id", req.user.id).select(PROFILE_FIELDS).single();
  if (error) {
    await supabase.storage.from(AVATAR_BUCKET).remove([path]);
    console.error("Profile avatar update failed");
    return res.status(500).json({ error: "Could not update profile avatar" });
  }

  let cleanupWarning = "";
  if (previousPath) {
    const { error: removeError } = await supabase.storage.from(AVATAR_BUCKET).remove([previousPath]);
    if (removeError) {
      console.error("Previous profile avatar cleanup failed");
      cleanupWarning = "Your avatar was updated, but the previous image could not be removed.";
    }
  }
  return res.json({ profile: data, warning: cleanupWarning });
});

router.delete("/me/avatar", requireAuth, async (req, res) => {
  const path = existingAvatarPath(req.profile.avatar_url, req.user.id);
  const { data, error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", req.user.id).select(PROFILE_FIELDS).single();
  if (error) return res.status(500).json({ error: "Could not remove profile avatar" });
  if (path) {
    const { error: removeError } = await supabase.storage.from(AVATAR_BUCKET).remove([path]);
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
