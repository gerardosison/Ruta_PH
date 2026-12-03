import { Router } from "express";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const FIELDS =
  "id, title, origin_name, destination_name, source, total_fare, total_minutes, avg_rating, rating_count, verified_count, outdated_count, created_at, author_id, is_hidden, author:profiles!routes_author_id_fkey(username)";

async function visibleRoute(id) {
  const { data } = await supabase
    .from("routes").select("id, is_hidden").eq("id", id).maybeSingle();
  return data && !data.is_hidden ? data : null;
}

async function profileByUsername(username) {
  const { data } = await supabase
    .from("profiles").select("id, username").eq("username", username).maybeSingle();
  return data;
}

// ---------- Saved routes ----------
router.get("/routes/:id/save-status", requireAuth, async (req, res) => {
  const { data } = await supabase
    .from("saved_routes").select("route_id")
    .eq("route_id", req.params.id).eq("user_id", req.user.id).maybeSingle();
  res.json({ saved: Boolean(data) });
});

router.put("/routes/:id/save", requireAuth, async (req, res) => {
  const route = await visibleRoute(req.params.id);
  if (!route) return res.status(404).json({ error: "Route not found" });
  const { error } = await supabase
    .from("saved_routes")
    .upsert({ user_id: req.user.id, route_id: route.id }, { onConflict: "user_id,route_id" });
  if (error) return res.status(400).json({ error: error.message });
  res.json({ saved: true });
});

router.delete("/routes/:id/save", requireAuth, async (req, res) => {
  await supabase.from("saved_routes").delete()
    .eq("user_id", req.user.id).eq("route_id", req.params.id);
  res.json({ saved: false });
});

router.get("/me/saved", requireAuth, async (req, res) => {
  const { data, error } = await supabase
    .from("saved_routes")
    .select(`created_at, route:routes!saved_routes_route_id_fkey(${FIELDS})`)
    .eq("user_id", req.user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return res.status(400).json({ error: error.message });
  res.json(data.map((s) => s.route).filter((r) => r && !r.is_hidden));
});

// ---------- Follows ----------
router.get("/profiles/:username/follow-status", requireAuth, async (req, res) => {
  const target = await profileByUsername(req.params.username);
  if (!target) return res.status(404).json({ error: "User not found" });
  const { data } = await supabase
    .from("follows").select("follower_id")
    .eq("follower_id", req.user.id).eq("following_id", target.id).maybeSingle();
  res.json({ following: Boolean(data) });
});

router.post("/profiles/:username/follow", requireAuth, async (req, res) => {
  const target = await profileByUsername(req.params.username);
  if (!target) return res.status(404).json({ error: "User not found" });
  if (target.id === req.user.id) return res.status(400).json({ error: "You can't follow yourself" });
  const { error } = await supabase
    .from("follows")
    .upsert({ follower_id: req.user.id, following_id: target.id }, { onConflict: "follower_id,following_id" });
  if (error) return res.status(400).json({ error: error.message });
  res.json({ following: true });
});

router.delete("/profiles/:username/follow", requireAuth, async (req, res) => {
  const target = await profileByUsername(req.params.username);
  if (!target) return res.status(404).json({ error: "User not found" });
  await supabase.from("follows").delete()
    .eq("follower_id", req.user.id).eq("following_id", target.id);
  res.json({ following: false });
});

// Public: routes posted by one user
router.get("/profiles/:username/routes", async (req, res) => {
  const target = await profileByUsername(req.params.username);
  if (!target) return res.status(404).json({ error: "User not found" });
  const { data, error } = await supabase
    .from("routes").select(FIELDS)
    .eq("author_id", target.id).eq("is_hidden", false)
    .order("created_at", { ascending: false }).limit(50);
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

// ---------- Feeds ----------
async function buildFeed(authorIds) {
  if (authorIds && authorIds.length === 0) {
    return { top_rated: [], recently_verified: [], newest: [] };
  }

  let top = supabase.from("routes").select(FIELDS)
    .eq("is_hidden", false).gt("rating_count", 0)
    .order("avg_rating", { ascending: false })
    .order("rating_count", { ascending: false })
    .limit(10);
  let newest = supabase.from("routes").select(FIELDS)
    .eq("is_hidden", false)
    .order("created_at", { ascending: false })
    .limit(10);
  if (authorIds) {
    top = top.in("author_id", authorIds);
    newest = newest.in("author_id", authorIds);
  }

  const [topRes, newRes, verRes] = await Promise.all([
    top,
    newest,
    supabase
      .from("verifications")
      .select(`created_at, route:routes!verifications_route_id_fkey(${FIELDS})`)
      .neq("status", "outdated")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const seen = new Set();
  const recent = [];
  for (const v of verRes.data || []) {
    const r = v.route;
    if (!r || r.is_hidden || seen.has(r.id)) continue;
    if (authorIds && !authorIds.includes(r.author_id)) continue;
    seen.add(r.id);
    recent.push(r);
    if (recent.length >= 10) break;
  }

  return {
    top_rated: topRes.data || [],
    recently_verified: recent,
    newest: newRes.data || [],
  };
}

router.get("/feed/home", async (req, res) => {
  res.json(await buildFeed(null));
});

router.get("/feed/following", requireAuth, async (req, res) => {
  const { data } = await supabase
    .from("follows").select("following_id").eq("follower_id", req.user.id);
  res.json(await buildFeed((data || []).map((f) => f.following_id)));
});

export default router;