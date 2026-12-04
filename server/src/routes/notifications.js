import { Router } from "express";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";
import { validateUuidParam } from "../middleware/validateUuidParam.js";

const router = Router();
router.use(requireAuth);
router.param("id", validateUuidParam);

router.get("/", async (req, res) => {
  const [rows, unread] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, type, route_id, created_at, read_at, actor:profiles!notifications_actor_id_fkey(username, avatar_url), route:routes!notifications_route_id_fkey(title)")
      .eq("recipient_id", req.user.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", req.user.id)
      .is("read_at", null),
  ]);
  if (rows.error || unread.error) {
    console.error("Notification list query failed");
    return res.status(500).json({ error: "Could not load notifications" });
  }
  return res.json({ notifications: rows.data || [], unread_count: unread.count || 0 });
});

router.patch("/read-all", async (req, res) => {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", req.user.id)
    .is("read_at", null);
  if (error) {
    console.error("Mark-all-notifications-read failed");
    return res.status(500).json({ error: "Could not mark notifications as read" });
  }
  return res.json({ ok: true });
});

router.patch("/:id/read", async (req, res) => {
  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", req.params.id)
    .eq("recipient_id", req.user.id)
    .select("id, read_at")
    .maybeSingle();
  if (error) {
    console.error("Mark-notification-read failed");
    return res.status(500).json({ error: "Could not mark notification as read" });
  }
  if (!data) return res.status(404).json({ error: "Notification not found" });
  return res.json(data);
});

export default router;
