import { Router } from "express";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";
import { validateUuidParam } from "../middleware/validateUuidParam.js";

const router = Router();
router.use(requireAuth);
router.param("id", validateUuidParam);

router.get("/unread-count", async (req, res) => {
  const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true })
    .eq("user_id", req.user.id).eq("is_read", false);
  if (error) return res.status(500).json({ error: "Could not load unread notifications" });
  return res.json({ count: count || 0 });
});

router.get("/", async (req, res) => {
  const limitValue = req.query.limit === undefined ? 20 : Number(req.query.limit);
  if (!Number.isInteger(limitValue) || limitValue < 1 || limitValue > 50) {
    return res.status(400).json({ error: "limit must be from 1 to 50" });
  }
  if (req.query.before !== undefined && (!Number.isFinite(Date.parse(req.query.before)) || !/^\d{4}-\d\d-\d\dT/.test(req.query.before))) {
    return res.status(400).json({ error: "before must be an ISO timestamp" });
  }
  if (req.query.unread !== undefined && !["true", "false"].includes(req.query.unread)) {
    return res.status(400).json({ error: "unread must be true or false" });
  }
  let query = supabase.from("notifications").select(
    "id, type, stars, badge_level, is_read, created_at, actor:profiles!notifications_actor_id_fkey(username, avatar_url, contributor_level), route:routes!notifications_route_id_fkey(id, title, is_hidden), comment:comments!notifications_comment_id_fkey(id, body, is_hidden)"
  ).eq("user_id", req.user.id).order("created_at", { ascending: false }).limit(limitValue + 1);
  if (req.query.before) query = query.lt("created_at", new Date(req.query.before).toISOString());
  if (req.query.unread === "true") query = query.eq("is_read", false);
  if (req.query.unread === "false") query = query.eq("is_read", true);
  const { data, error } = await query;
  if (error) return res.status(500).json({ error: "Could not load notifications" });
  const hasMore = (data || []).length > limitValue;
  const rows = (data || []).slice(0, limitValue)
    .filter((item) => item.type === "badge" || (!item.route?.is_hidden && !item.comment?.is_hidden))
    .map(({ route, comment, ...item }) => ({
      ...item,
      actor: item.actor || null,
      route: item.type === "badge" || !route ? null : { id: route.id, title: route.title },
      comment: item.type === "badge" || !comment
        ? null
        : { id: comment.id, body: String(comment.body || "").slice(0, 120) },
    }));
  const unread = await supabase.from("notifications").select("id", { count: "exact", head: true })
    .eq("user_id", req.user.id).eq("is_read", false);
  if (unread.error) return res.status(500).json({ error: "Could not load unread notifications" });
  return res.json({ items: rows, unread_count: unread.count || 0, next_cursor: hasMore ? data[limitValue - 1]?.created_at || null : null });
});

router.patch("/read-all", async (req, res) => {
  const { error } = await supabase.from("notifications").update({ is_read: true })
    .eq("user_id", req.user.id).eq("is_read", false);
  if (error) return res.status(500).json({ error: "Could not mark notifications as read" });
  return res.json({ ok: true });
});
router.post("/read-all", async (req, res) => {
  const { error } = await supabase.from("notifications").update({ is_read: true })
    .eq("user_id", req.user.id).eq("is_read", false);
  if (error) return res.status(500).json({ error: "Could not mark notifications as read" });
  return res.json({ ok: true });
});

router.patch("/:id/read", async (req, res) => {
  const { data, error } = await supabase.from("notifications").update({ is_read: true })
    .eq("id", req.params.id).eq("user_id", req.user.id).select("id, is_read").maybeSingle();
  if (error) return res.status(500).json({ error: "Could not mark notification as read" });
  if (!data) return res.status(404).json({ error: "Notification not found" });
  return res.json(data);
});
router.delete("/:id", async (req, res) => {
  const { data, error } = await supabase.from("notifications").delete().eq("id", req.params.id)
    .eq("user_id", req.user.id).select("id").maybeSingle();
  if (error) return res.status(500).json({ error: "Could not delete notification" });
  if (!data) return res.status(404).json({ error: "Notification not found" });
  return res.json({ ok: true });
});
router.delete("/", async (req, res) => {
  const { error } = await supabase.from("notifications").delete().eq("user_id", req.user.id);
  if (error) return res.status(500).json({ error: "Could not clear notifications" });
  return res.json({ ok: true });
});

export default router;
