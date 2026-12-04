import { Router } from "express";
import multer from "multer";
import crypto from "crypto";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";
import { geocodePlace } from "../lib/geocode.js";
import { getRoadPath } from "../lib/roadpath.js";
import { cleanStepLine } from "../lib/lineValidation.js";
import { validateUuidParam } from "../middleware/validateUuidParam.js";

const router = Router();
router.param("id", validateUuidParam);
router.param("photoId", validateUuidParam);
const BUCKET = "route-photos";
const PATH_RETRY_DELAY_MS = 10 * 60 * 1000;
const failedPathLookups = new Map();
const pendingPathLookups = new Map();
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const canModify = (profile, route) =>
  profile.role === "admin" || (route.author_id && route.author_id === profile.id);

// Validate and clean the steps sent by the form
function cleanSteps(steps) {
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > 15) {
    return { error: "Add between 1 and 15 steps" };
  }
  const out = [];
  for (const [i, s] of steps.entries()) {
    if (!s || typeof s !== "object" || Array.isArray(s)) {
      return { error: `Step ${i + 1} is invalid` };
    }
    const board = String(s.board_at || "").trim();
    const alight = String(s.alight_at || "").trim();
    if (!board || !alight) return { error: `Step ${i + 1} needs a boarding and an alighting place` };

    const num = (v) => (v === "" || v == null ? null : Number(v));
    const fare = num(s.fare);
    const minutes = num(s.minutes);
    if (fare !== null && (!Number.isFinite(fare) || fare < 0 || fare > 100000)) {
      return { error: `Step ${i + 1} has an invalid fare` };
    }
    if (minutes !== null && (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440)) {
      return { error: `Step ${i + 1} has an invalid time` };
    }
    const line = cleanStepLine(s, i + 1);
    if (line.error) return line;
    out.push({
      step_order: i + 1,
      transport_type_id: s.transport_type_id ? Number(s.transport_type_id) : null,
      board_at: board,
      alight_at: alight,
      fare,
      minutes: minutes === null ? null : Math.round(minutes),
      landmark: String(s.landmark || "").trim() || null,
      instructions: String(s.instructions || "").trim() || null,
      source: "user",
      confidence: null,
      ...line,
    });
  }
  return { steps: out };
}

const sum = (steps, key) => steps.reduce((t, s) => t + (s[key] || 0), 0);

const statusOf = (r) => {
  const ok = r.verified_count || 0;
  const bad = r.outdated_count || 0;
  if (bad >= 2 && bad >= ok) return "outdated";
  if (ok >= 3 && ok > bad) return "verified";
  return "unverified";
};

// ---------- GET /api/routes (public list with filters) ----------
router.get("/", async (req, res) => {
  const q = String(req.query.q || "").trim().replace(/[%,()]/g, " ");
  const num = (v) => (v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const transport = num(req.query.transport);
  const maxFare = num(req.query.max_fare);
  const maxMinutes = num(req.query.max_minutes);
  const minRating = num(req.query.min_rating);
  const source = ["ai", "community"].includes(req.query.source) ? req.query.source : null;
  const status = ["verified", "outdated", "unverified"].includes(req.query.status) ? req.query.status : null;

  let query = supabase
    .from("routes")
    .select(
      "id, title, origin_name, destination_name, source, total_fare, total_minutes, avg_rating, rating_count, verified_count, outdated_count, created_at, author:profiles!routes_author_id_fkey(username, contributor_level)" +
        (transport ? ", route_steps!inner(transport_type_id)" : "")
    )
    .eq("is_hidden", false)
    .limit(status ? 100 : 30);

  if (transport) query = query.eq("route_steps.transport_type_id", transport);
  if (source) query = query.eq("source", source);
  if (maxFare !== null) query = query.lte("total_fare", maxFare);
  if (maxMinutes !== null) query = query.lte("total_minutes", maxMinutes);
  if (minRating !== null) query = query.gte("avg_rating", minRating);
  if (q) {
    query = query.or(`title.ilike.%${q}%,origin_name.ilike.%${q}%,destination_name.ilike.%${q}%`);
  }

  switch (req.query.sort) {
    case "top":
      query = query.order("avg_rating", { ascending: false }).order("rating_count", { ascending: false });
      break;
    case "cheapest":
      query = query.order("total_fare", { ascending: true, nullsFirst: false });
      break;
    case "fastest":
      query = query.order("total_minutes", { ascending: true, nullsFirst: false });
      break;
    default:
      query = query.order("created_at", { ascending: false });
  }

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });

  let rows = data.map(({ route_steps, ...r }) => r);
  if (status) rows = rows.filter((r) => statusOf(r) === status).slice(0, 30);
  res.json(rows);
}); 

function routePoint(route, name) {
  const lat = Number(route[`${name}_lat`]);
  const lng = Number(route[`${name}_lng`]);
  return route[`${name}_lat`] != null && route[`${name}_lng`] != null &&
    Number.isFinite(lat) && Number.isFinite(lng)
    ? { lat, lng }
    : null;
}

function pathResponse(polyline = null, origin = null, destination = null) {
  return { polyline, mode: "road", origin, destination };
}

async function resolveRoutePath(route) {
  let origin = routePoint(route, "origin");
  let destination = routePoint(route, "destination");

  const [originResult, destinationResult] = await Promise.all([
    origin ? null : geocodePlace(route.origin_name),
    destination ? null : geocodePlace(route.destination_name),
  ]);
  origin ||= originResult;
  destination ||= destinationResult;

  const updates = {};
  if (origin && !routePoint(route, "origin")) {
    updates.origin_lat = origin.lat;
    updates.origin_lng = origin.lng;
  }
  if (destination && !routePoint(route, "destination")) {
    updates.destination_lat = destination.lat;
    updates.destination_lng = destination.lng;
  }

  let polyline = origin && destination ? route.polyline || null : null;
  let failed = !origin || !destination;
  if (!polyline && origin && destination) {
    const path = await getRoadPath(origin, destination);
    polyline = path?.polyline || null;
    failed = !polyline;
    if (polyline) {
      updates.polyline = polyline;
      updates.path_mode = "road";
    }
  }

  if (Object.keys(updates).length) {
    const { error } = await supabase
      .from("routes")
      .update(updates)
      .eq("id", route.id)
      .eq("origin_name", route.origin_name)
      .eq("destination_name", route.destination_name);
    if (error) {
      console.error("Could not cache route path data");
      failed = true;
    }
  }

  return { response: pathResponse(polyline, origin, destination), failed };
}

// Geocoding starts only after a route is explicitly opened; no autocomplete/as-you-type request is made.
router.get("/:id/path", async (req, res) => {
  const nullPath = pathResponse();
  try {
    const { data: route, error } = await supabase
      .from("routes")
      .select("id, is_hidden, polyline, origin_name, destination_name, origin_lat, origin_lng, destination_lat, destination_lng")
      .eq("id", req.params.id)
      .maybeSingle();

    if (error) {
      console.error("Could not load route path");
      return res.json(nullPath);
    }
    if (!route || route.is_hidden) {
      return res.status(404).json({ error: "Route not found" });
    }

    const origin = routePoint(route, "origin");
    const destination = routePoint(route, "destination");
    if (route.polyline && origin && destination) {
      return res.json(pathResponse(route.polyline, origin, destination));
    }

    const failedUntil = failedPathLookups.get(route.id);
    if (failedUntil && failedUntil > Date.now()) {
      return res.json(pathResponse(null, origin, destination));
    }
    failedPathLookups.delete(route.id);

    if (pendingPathLookups.has(route.id)) {
      const result = await pendingPathLookups.get(route.id);
      return res.json(result.response);
    }

    const lookup = resolveRoutePath(route)
      .then((result) => {
        if (result.failed) {
          failedPathLookups.set(route.id, Date.now() + PATH_RETRY_DELAY_MS);
        }
        return result;
      })
      .catch(() => {
        failedPathLookups.set(route.id, Date.now() + PATH_RETRY_DELAY_MS);
        return { response: nullPath, failed: true };
      })
      .finally(() => pendingPathLookups.delete(route.id));
    pendingPathLookups.set(route.id, lookup);

    const result = await lookup;
    return res.json(result.response);
  } catch {
    failedPathLookups.set(req.params.id, Date.now() + PATH_RETRY_DELAY_MS);
    return res.json(nullPath);
  }
});

// ---------- GET /api/routes/:id (public detail) ----------
router.get("/:id", async (req, res) => {
  const { data, error } = await supabase
    .from("routes")
    .select(
      "*, author:profiles!routes_author_id_fkey(username, avatar_url, contributor_level), route_steps(*, transport_type:transport_types(name, color, snap_to_roads)), route_photos(*)"
    )
    .eq("id", req.params.id)
    .single();

  if (error || !data || data.is_hidden) return res.status(404).json({ error: "Route not found" });

  data.route_steps.sort((a, b) => a.step_order - b.step_order);
  data.route_photos = data.route_photos
    .filter((p) => !p.is_hidden)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  res.json(data);
});

// ---------- POST /api/routes (create) ----------
router.post("/", requireAuth, async (req, res) => {
  const { title, origin_name, destination_name, notes, based_on_route_id } = req.body;
  if (!title?.trim() || !origin_name?.trim() || !destination_name?.trim()) {
    return res.status(400).json({ error: "Title, origin and destination are required" });
  }
  const { steps, error: stepError } = cleanSteps(req.body.steps);
  if (stepError) return res.status(400).json({ error: stepError });

  const { data: route, error } = await supabase
    .from("routes")
    .insert({
      author_id: req.user.id,
      title: title.trim(),
      origin_name: origin_name.trim(),
      destination_name: destination_name.trim(),
      notes: notes?.trim() || null,
      source: "community",
      based_on_route_id: based_on_route_id || null,
      total_fare: sum(steps, "fare"),
      total_minutes: sum(steps, "minutes"),
    })
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });

  const { error: insertErr } = await supabase
    .from("route_steps")
    .insert(steps.map((s) => ({ ...s, route_id: route.id })));
  if (insertErr) {
    await supabase.from("routes").delete().eq("id", route.id);
    return res.status(400).json({ error: insertErr.message });
  }
  res.status(201).json({ id: route.id });
});

// ---------- PUT /api/routes/:id (edit) ----------
router.put("/:id", requireAuth, async (req, res) => {
  const { data: existing } = await supabase
    .from("routes")
    .select("id, author_id, origin_name, destination_name")
    .eq("id", req.params.id)
    .single();
  if (!existing) return res.status(404).json({ error: "Route not found" });
  if (!canModify(req.profile, existing)) return res.status(403).json({ error: "You can only edit your own routes" });

  const { title, origin_name, destination_name, notes } = req.body;
  if (!title?.trim() || !origin_name?.trim() || !destination_name?.trim()) {
    return res.status(400).json({ error: "Title, origin and destination are required" });
  }
  const { steps, error: stepError } = cleanSteps(req.body.steps);
  if (stepError) return res.status(400).json({ error: stepError });

  const locationsChanged =
    origin_name.trim() !== existing.origin_name ||
    destination_name.trim() !== existing.destination_name;
  const originChanged = origin_name.trim() !== existing.origin_name;
  const destinationChanged = destination_name.trim() !== existing.destination_name;

  const { error } = await supabase
    .from("routes")
    .update({
      title: title.trim(),
      origin_name: origin_name.trim(),
      destination_name: destination_name.trim(),
      ...(locationsChanged ? {
        polyline: null,
        path_mode: null,
      } : {}),
      ...(originChanged ? { origin_lat: null, origin_lng: null } : {}),
      ...(destinationChanged ? { destination_lat: null, destination_lng: null } : {}),
      notes: notes?.trim() || null,
      total_fare: sum(steps, "fare"),
      total_minutes: sum(steps, "minutes"),
      updated_at: new Date().toISOString(),
    })
    .eq("id", existing.id);
  if (error) return res.status(400).json({ error: error.message });
  if (locationsChanged) failedPathLookups.delete(existing.id);

  await supabase.from("route_steps").delete().eq("route_id", existing.id);
  const { error: insertErr } = await supabase
    .from("route_steps")
    .insert(steps.map((s) => ({ ...s, route_id: existing.id })));
  if (insertErr) return res.status(400).json({ error: insertErr.message });

  res.json({ id: existing.id });
});

// ---------- DELETE /api/routes/:id ----------
router.delete("/:id", requireAuth, async (req, res) => {
  const { data: existing, error: routeError } = await supabase
    .from("routes").select("id, author_id, is_hidden").eq("id", req.params.id).maybeSingle();
  if (routeError) return res.status(500).json({ error: "Could not load route" });
  if (!existing) return res.status(404).json({ error: "Route not found" });
  if (existing.is_hidden && req.profile.role !== "admin") {
    return res.status(403).json({ error: "This content was hidden by a moderator." });
  }
  if (!canModify(req.profile, existing)) return res.status(403).json({ error: "You can only delete your own routes" });

  const { data: photos, error: photosError } = await supabase
    .from("route_photos").select("image_url").eq("route_id", existing.id);
  if (photosError) return res.status(500).json({ error: "Could not load route photos" });
  const paths = (photos || []).map((p) => p.image_url.split(`/${BUCKET}/`)[1]).filter(Boolean);

  let deletion = supabase.from("routes").delete().eq("id", existing.id);
  if (req.profile.role !== "admin") deletion = deletion.eq("is_hidden", false);
  const { data: deleted, error: deleteError } = await deletion.select("id").maybeSingle();
  if (deleteError) return res.status(500).json({ error: "Could not delete route" });
  if (!deleted) {
    const { data: current, error: currentError } = await supabase
      .from("routes").select("is_hidden").eq("id", existing.id).maybeSingle();
    if (currentError) return res.status(500).json({ error: "Could not verify route visibility" });
    if (current?.is_hidden && req.profile.role !== "admin") {
      return res.status(403).json({ error: "This content was hidden by a moderator." });
    }
    return res.status(404).json({ error: "Route not found" });
  }
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
  res.json({ ok: true });
});

// ---------- POST /api/routes/:id/photos ----------
router.post(
  "/:id/photos",
  requireAuth,
  (req, res, next) => upload.single("photo")(req, res, next),
  async (req, res) => {
    if (!req.file) return res.status(400).json({ error: "Choose a photo first" });
    const ext = EXT[req.file.mimetype];
    if (!ext) return res.status(400).json({ error: "Only JPG, PNG or WEBP photos are allowed" });

    const { data: route } = await supabase
      .from("routes").select("id, is_hidden").eq("id", req.params.id).single();
    if (!route || route.is_hidden) return res.status(404).json({ error: "Route not found" });

    const { count } = await supabase
      .from("route_photos").select("*", { count: "exact", head: true }).eq("route_id", route.id);
    if ((count || 0) >= 12) return res.status(400).json({ error: "This route already has 12 photos" });

    const path = `${route.id}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, req.file.buffer, { contentType: req.file.mimetype });
    if (upErr) return res.status(500).json({ error: upErr.message });

    const image_url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    const { data, error } = await supabase
      .from("route_photos")
      .insert({
        route_id: route.id,
        uploader_id: req.user.id,
        image_url,
        caption: String(req.body.caption || "").trim().slice(0, 200) || null,
      })
      .select()
      .single();
    if (error) return res.status(400).json({ error: error.message });
    res.status(201).json(data);
  }
);

// ---------- DELETE /api/routes/photos/:photoId ----------
router.delete("/photos/:photoId", requireAuth, async (req, res) => {
  const { data: photo } = await supabase
    .from("route_photos")
    .select("id, uploader_id, image_url")
    .eq("id", req.params.photoId)
    .single();
  if (!photo) return res.status(404).json({ error: "Photo not found" });
  if (req.profile.role !== "admin" && photo.uploader_id !== req.user.id) {
    return res.status(403).json({ error: "You can only delete your own photos" });
  }
  const path = photo.image_url.split(`/${BUCKET}/`)[1];
  if (path) await supabase.storage.from(BUCKET).remove([path]);
  await supabase.from("route_photos").delete().eq("id", photo.id);
  res.json({ ok: true });
});

export default router;
