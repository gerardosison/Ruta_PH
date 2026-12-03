import { Router } from "express";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";
import { validateUuidParam } from "../middleware/validateUuidParam.js";

const router = Router();
router.param("id", validateUuidParam);
router.param("commentId", validateUuidParam);
const STATUSES = ["verified", "still_accurate", "outdated"];

async function getVisibleRoute(id) {
  const { data } = await supabase
    .from("routes")
    .select("id, author_id, is_hidden")
    .eq("id", id)
    .maybeSingle();
  return data && !data.is_hidden ? data : null;
}

// Recalculate the counters stored on the route row
async function refreshStats(routeId) {
  const { data: ratings } = await supabase.from("ratings").select("stars").eq("route_id", routeId);
  const { data: checks } = await supabase.from("verifications").select("status").eq("route_id", routeId);

  const total = (ratings || []).reduce((t, r) => t + r.stars, 0);
  const count = ratings?.length || 0;

  await supabase
    .from("routes")
    .update({
      avg_rating: count ? Math.round((total / count) * 100) / 100 : 0,
      rating_count: count,
      // "verified" and "still accurate" both confirm the route is correct
      verified_count: (checks || []).filter((c) => c.status !== "outdated").length,
      outdated_count: (checks || []).filter((c) => c.status === "outdated").length,
    })
    .eq("id", routeId);
}

async function createReport({ userId, type, routeId, commentId, reason }) {
  const text = String(reason || "").trim();
  if (text.length < 5 || text.length > 500) {
    return { status: 400, error: "Please explain the problem in 5 to 500 characters" };
  }

  let dup = supabase
    .from("reports")
    .select("id", { count: "exact", head: true })
    .eq("reporter_id", userId)
    .eq("target_type", type)
    .eq("status", "open");
  dup = type === "route" ? dup.eq("route_id", routeId) : dup.eq("comment_id", commentId);
  const { count } = await dup;
  if (count) return { status: 400, error: "You already reported this" };

  const { error } = await supabase.from("reports").insert({
    reporter_id: userId,
    target_type: type,
    route_id: type === "route" ? routeId : null,
    comment_id: type === "comment" ? commentId : null,
    reason: text,
  });
  if (error) return { status: 400, error: error.message };
  return { status: 201 };
}

// ---------- Comments ----------
router.get("/:id/comments", async (req, res) => {
  const { data, error } = await supabase
    .from("comments")
    .select("id, body, created_at, user_id, author:profiles!comments_user_id_fkey(username, avatar_url)")
    .eq("route_id", req.params.id)
    .eq("is_hidden", false)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

router.post("/:id/comments", requireAuth, async (req, res) => {
  const body = String(req.body.body || "").trim();
  if (!body || body.length > 1000) {
    return res.status(400).json({ error: "Comment must be 1 to 1000 characters" });
  }
  const route = await getVisibleRoute(req.params.id);
  if (!route) return res.status(404).json({ error: "Route not found" });

  const { error } = await supabase
    .from("comments")
    .insert({ route_id: route.id, user_id: req.user.id, body });
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json({ ok: true });
});

router.delete("/comments/:commentId", requireAuth, async (req, res) => {
  const { data: c } = await supabase
    .from("comments").select("id, user_id").eq("id", req.params.commentId).maybeSingle();
  if (!c) return res.status(404).json({ error: "Comment not found" });
  if (c.user_id !== req.user.id && req.profile.role !== "admin") {
    return res.status(403).json({ error: "You can only delete your own comments" });
  }
  await supabase.from("comments").delete().eq("id", c.id);
  res.json({ ok: true });
});

// ---------- My rating and verification on a route ----------
router.get("/:id/my-feedback", requireAuth, async (req, res) => {
  const [{ data: r }, { data: v }] = await Promise.all([
    supabase.from("ratings").select("stars").eq("route_id", req.params.id).eq("user_id", req.user.id).maybeSingle(),
    supabase.from("verifications").select("status").eq("route_id", req.params.id).eq("user_id", req.user.id).maybeSingle(),
  ]);
  res.json({ stars: r?.stars ?? null, status: v?.status ?? null });
});

// ---------- Ratings ----------
router.put("/:id/rating", requireAuth, async (req, res) => {
  const stars = Number(req.body.stars);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    return res.status(400).json({ error: "Rating must be from 1 to 5 stars" });
  }
  const route = await getVisibleRoute(req.params.id);
  if (!route) return res.status(404).json({ error: "Route not found" });
  if (route.author_id === req.user.id) {
    return res.status(403).json({ error: "You can't rate your own route" });
  }

  const { error } = await supabase
    .from("ratings")
    .upsert({ route_id: route.id, user_id: req.user.id, stars }, { onConflict: "route_id,user_id" });
  if (error) return res.status(400).json({ error: error.message });

  await refreshStats(route.id);
  res.json({ ok: true });
});

// ---------- Verification markers ----------
router.put("/:id/verification", requireAuth, async (req, res) => {
  const status = req.body.status;
  if (!STATUSES.includes(status)) return res.status(400).json({ error: "Invalid marker" });

  const route = await getVisibleRoute(req.params.id);
  if (!route) return res.status(404).json({ error: "Route not found" });
  if (route.author_id === req.user.id) {
    return res.status(403).json({ error: "You can't verify your own route" });
  }

  const { error } = await supabase
    .from("verifications")
    .upsert({ route_id: route.id, user_id: req.user.id, status }, { onConflict: "route_id,user_id" });
  if (error) return res.status(400).json({ error: error.message });

  await refreshStats(route.id);
  res.json({ ok: true });
});

router.delete("/:id/verification", requireAuth, async (req, res) => {
  await supabase.from("verifications").delete().eq("route_id", req.params.id).eq("user_id", req.user.id);
  await refreshStats(req.params.id);
  res.json({ ok: true });
});

// ---------- Reports ----------
router.post("/:id/report", requireAuth, async (req, res) => {
  const route = await getVisibleRoute(req.params.id);
  if (!route) return res.status(404).json({ error: "Route not found" });
  const r = await createReport({ userId: req.user.id, type: "route", routeId: route.id, reason: req.body.reason });
  res.status(r.status).json(r.error ? { error: r.error } : { ok: true });
});

router.post("/comments/:commentId/report", requireAuth, async (req, res) => {
  const { data: c } = await supabase
    .from("comments").select("id, is_hidden").eq("id", req.params.commentId).maybeSingle();
  if (!c || c.is_hidden) return res.status(404).json({ error: "Comment not found" });
  const r = await createReport({ userId: req.user.id, type: "comment", commentId: c.id, reason: req.body.reason });
  res.status(r.status).json(r.error ? { error: r.error } : { ok: true });
});

export default router;