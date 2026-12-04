import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAuth } from "../middleware/auth.js";
import { supabase } from "../supabaseClient.js";
import { refreshStats } from "../lib/stats.js";
import { hasRecentLogin } from "../lib/tokenFreshness.js";

const router = Router();
const ROUTE_PHOTO_BUCKET = "route-photos";
const AVATAR_BUCKET = "avatars";
const PAGE_SIZE = 1000;

const deleteAccountLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: "Too many account deletion attempts. Try again later." }),
});

function logFailure(context, error) {
  console.error(context, error?.message || error);
}

function batches(values, size = 200) {
  const result = [];
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }
  return result;
}

async function fetchAllRows(queryFactory) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await queryFactory().range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    const page = data || [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

function routePhotoPath(imageUrl) {
  try {
    const pathname = new URL(imageUrl).pathname;
    const prefix = `/storage/v1/object/public/${ROUTE_PHOTO_BUCKET}/`;
    const index = pathname.indexOf(prefix);
    if (index < 0) return null;
    const path = decodeURIComponent(pathname.slice(index + prefix.length));
    return path || null;
  } catch {
    return null;
  }
}

async function removeObjects(bucket, paths) {
  const uniquePaths = [...new Set(paths)];
  for (let index = 0; index < uniquePaths.length; index += 100) {
    const { error } = await supabase.storage
      .from(bucket)
      .remove(uniquePaths.slice(index, index + 100));
    if (error) throw error;
  }
}

async function listAvatarPaths(userId) {
  const paths = [];
  let offset = 0;
  while (true) {
    const { data, error } = await supabase.storage
      .from(AVATAR_BUCKET)
      .list(userId, { limit: 100, offset });
    if (error) throw error;
    const files = data || [];
    paths.push(...files.filter((file) => file.id && file.name).map((file) => `${userId}/${file.name}`));
    if (files.length < 100) return paths;
    offset += files.length;
  }
}

router.delete("/", requireAuth, deleteAccountLimiter, async (req, res) => {
  if (req.body?.confirm !== "DELETE") {
    return res.status(400).json({ error: 'Type "DELETE" to confirm account deletion' });
  }
  if (typeof req.body.delete_routes !== "boolean") {
    return res.status(400).json({ error: "delete_routes must be true or false" });
  }

  const token = req.headers.authorization?.slice("Bearer ".length);
  if (!hasRecentLogin(token)) {
    return res.status(403).json({
      error: "Please sign in again before deleting your account.",
      code: "REAUTH_REQUIRED",
    });
  }

  try {
    if (req.profile.role === "admin") {
      const { count, error } = await supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "admin");
      if (error) {
        logFailure("Could not check remaining administrators before account deletion", error);
        return res.status(500).json({ error: "Could not delete account" });
      }
      if (count <= 1) {
        return res.status(403).json({ error: "The last administrator account cannot be deleted" });
      }
    }

    const userId = req.user.id;
    let ratings;
    let verifications;
    let ownPhotos;
    try {
      [ratings, verifications, ownPhotos] = await Promise.all([
        fetchAllRows(() => supabase.from("ratings").select("route_id").eq("user_id", userId).order("route_id")),
        fetchAllRows(() => supabase.from("verifications").select("route_id").eq("user_id", userId).order("route_id")),
        fetchAllRows(() => supabase.from("route_photos").select("id, image_url").eq("uploader_id", userId).order("id")),
      ]);
    } catch (error) {
      logFailure("Could not collect account data for deletion", error);
      return res.status(500).json({ error: "Could not delete account" });
    }

    const affectedRouteIds = new Set([
      ...ratings.map((rating) => rating.route_id),
      ...verifications.map((verification) => verification.route_id),
    ]);

    let ownedRouteIds = [];
    let ownedRoutePhotos = [];
    if (req.body.delete_routes) {
      try {
        const routes = await fetchAllRows(() =>
          supabase.from("routes").select("id").eq("author_id", userId).order("id")
        );
        ownedRouteIds = routes.map((route) => route.id);
      } catch (error) {
        logFailure("Could not collect account routes", error);
        return res.status(500).json({ error: "Could not delete account" });
      }
      if (ownedRouteIds.length) {
        try {
          const routePhotoPages = await Promise.all(
            batches(ownedRouteIds).map((routeIds) =>
              fetchAllRows(() =>
                supabase.from("route_photos").select("id, image_url").in("route_id", routeIds).order("id")
              )
            )
          );
          ownedRoutePhotos = routePhotoPages.flat();
        } catch (error) {
          logFailure("Could not collect photos on account routes", error);
          return res.status(500).json({ error: "Could not delete account" });
        }
      }
    }

    const photosById = new Map(
      [...ownPhotos, ...ownedRoutePhotos].map((photo) => [photo.id, photo])
    );
    const routePhotoPaths = [];
    for (const photo of photosById.values()) {
      const path = routePhotoPath(photo.image_url);
      if (!path) {
        logFailure("Could not resolve a route photo storage path", photo.id);
        return res.status(500).json({ error: "Could not delete account photos" });
      }
      routePhotoPaths.push(path);
    }
    const avatarPaths = await listAvatarPaths(userId);

    await removeObjects(ROUTE_PHOTO_BUCKET, routePhotoPaths);
    if (ownPhotos.length) {
      const { error } = await supabase.from("route_photos").delete().eq("uploader_id", userId);
      if (error) {
        logFailure("Could not delete account photo records", error);
        return res.status(500).json({ error: "Could not delete account photos" });
      }
    }
    if (ownedRouteIds.length) {
      for (const routeIds of batches(ownedRouteIds)) {
        const { error } = await supabase.from("routes").delete().in("id", routeIds);
        if (error) {
          logFailure("Could not delete account routes", error);
          return res.status(500).json({ error: "Could not delete account routes" });
        }
      }
    }
    await removeObjects(AVATAR_BUCKET, avatarPaths);

    const { error: deleteError } = await supabase.auth.admin.deleteUser(userId);
    if (deleteError) {
      logFailure("Supabase account deletion failed", deleteError);
      return res.status(500).json({ error: "Could not delete account" });
    }

    const affectedIds = [...affectedRouteIds];
    if (affectedIds.length) {
      let remainingRoutes = [];
      try {
        const routePages = await Promise.all(
          batches(affectedIds).map((routeIds) =>
            fetchAllRows(() => supabase.from("routes").select("id").in("id", routeIds).order("id"))
          )
        );
        remainingRoutes = routePages.flat();
      } catch (error) {
        logFailure("Could not find routes for account stats refresh", error);
        return res.status(500).json({ error: "Account deleted, but route statistics could not be refreshed" });
      }
      for (const route of remainingRoutes) await refreshStats(route.id);
    }

    return res.json({ ok: true });
  } catch (error) {
    logFailure("Account deletion failed", error);
    return res.status(500).json({ error: "Could not delete account" });
  }
});

export default router;
