import { Router } from "express";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";
import { validateUuidParam } from "../middleware/validateUuidParam.js";

const router = Router();
router.param("id", validateUuidParam);

const FIELDS =
  "id, title, origin_name, destination_name, source, total_fare, total_minutes, avg_rating, rating_count, verified_count, outdated_count, created_at, author_id, is_hidden, author:profiles!routes_author_id_fkey(username, contributor_level)";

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

function activeProfileFilter(query) {
  const now = new Date().toISOString();
  return query.or(
    `is_suspended.is.null,is_suspended.eq.false,and(is_suspended.eq.true,suspended_until.lte.${now})`
  );
}

async function addProfileCounts(profiles) {
  return Promise.all(
    profiles.map(async (profile) => {
      const [followers, routes] = await Promise.all([
        supabase
          .from("follows")
          .select("follower_id", { count: "exact", head: true })
          .eq("following_id", profile.id),
        supabase
          .from("routes")
          .select("id", { count: "exact", head: true })
          .eq("author_id", profile.id)
          .eq("is_hidden", false),
      ]);

      if (followers.error) throw followers.error;
      if (routes.error) throw routes.error;

      return {
        username: profile.username,
        full_name: profile.full_name,
        avatar_url: profile.avatar_url,
        bio: profile.bio,
        contributor_level: profile.contributor_level,
        followers: followers.count || 0,
        routes: routes.count || 0,
      };
    })
  );
}

async function addFollowerCounts(profiles) {
  return Promise.all(
    profiles.map(async (profile) => {
      const { count, error } = await supabase
        .from("follows")
        .select("follower_id", { count: "exact", head: true })
        .eq("following_id", profile.id);
      if (error) throw error;

      return {
        username: profile.username,
        full_name: profile.full_name,
        avatar_url: profile.avatar_url,
        bio: profile.bio,
        contributor_level: profile.contributor_level,
        followers: count || 0,
      };
    })
  );
}

async function profilesForIds(ids) {
  if (!ids.length) return { data: [], error: null };
  return supabase
    .from("profiles")
    .select("id, username, full_name, avatar_url, bio, contributor_level")
    .in("id", ids);
}

// ---------- People discovery ----------
router.get("/users", requireAuth, async (req, res) => {
  const term = String(req.query.q || "")
    .replace(/[%(),]/g, "")
    .trim();
  if (term.length < 2) {
    return res.status(400).json({ error: "Enter at least 2 characters" });
  }

  const pattern = `%${term.replace(/_/g, "\\_")}%`;
  const now = new Date().toISOString();
  const activeConditions = [
    "is_suspended.is.null",
    "is_suspended.eq.false",
    `and(is_suspended.eq.true,suspended_until.lte.${now})`,
  ];
  const searchConditions = ["username", "full_name"].flatMap((field) =>
    activeConditions.map(
      (condition) => `and(${field}.ilike.${pattern},${condition})`
    )
  );

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, username, full_name, avatar_url, bio, contributor_level")
      .or(searchConditions.join(","))
      .order("username")
      .limit(20);

    if (error) {
      console.error("People search failed");
      return res.status(500).json({ error: "Could not search commuters" });
    }

    return res.json(await addProfileCounts(data || []));
  } catch (error) {
    console.error("People search failed");
    return res.status(500).json({ error: "Could not search commuters" });
  }
});

router.get("/users/suggested", requireAuth, async (req, res) => {
  try {
    const { data: routes, error: routesError } = await supabase
      .from("routes")
      .select("author_id")
      .eq("source", "community")
      .eq("is_hidden", false)
      .not("author_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(100);
    if (routesError) {
      console.error("Suggested commuters query failed");
      return res.status(500).json({ error: "Could not load suggestions" });
    }

    const authorCounts = new Map();
    for (const route of routes || []) {
      authorCounts.set(
        route.author_id,
        (authorCounts.get(route.author_id) || 0) + 1
      );
    }
    const rankedIds = [...authorCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);
    if (!rankedIds.length) return res.json([]);

    const { data: follows, error: followsError } = await supabase
      .from("follows")
      .select("following_id")
      .eq("follower_id", req.user.id);
    if (followsError) {
      console.error("Suggested commuters query failed");
      return res.status(500).json({ error: "Could not load suggestions" });
    }

    const excludedIds = new Set([
      req.user.id,
      ...(follows || []).map((follow) => follow.following_id),
    ]);
    const candidates = rankedIds.filter((id) => !excludedIds.has(id));
    if (!candidates.length) return res.json([]);

    const { data: profiles, error: profilesError } = await activeProfileFilter(
      supabase
        .from("profiles")
        .select("id, username, full_name, avatar_url, bio, contributor_level")
        .in("id", candidates)
        .eq("role", "commuter")
    );
    if (profilesError) {
      console.error("Suggested commuters query failed");
      return res.status(500).json({ error: "Could not load suggestions" });
    }

    const byId = new Map((profiles || []).map((profile) => [profile.id, profile]));
    const ordered = candidates
      .map((id) => byId.get(id))
      .filter(Boolean)
      .slice(0, 8);
    return res.json(await addProfileCounts(ordered));
  } catch (error) {
    console.error("Suggested commuters query failed");
    return res.status(500).json({ error: "Could not load suggestions" });
  }
});

router.get("/me/following", requireAuth, async (req, res) => {
  const { data: follows, error: followsError } = await supabase
    .from("follows")
    .select("following_id")
    .eq("follower_id", req.user.id);
  if (followsError) {
    return res.status(500).json({ error: "Could not load followed users" });
  }

  const { data: profiles, error } = await profilesForIds(
    (follows || []).map((follow) => follow.following_id)
  );
  if (error) {
    return res.status(500).json({ error: "Could not load followed users" });
  }
  res.json((profiles || []).map((profile) => profile.username));
});

router.get("/me/following-profiles", requireAuth, async (req, res) => {
  const { data: follows, error: followsError } = await supabase
    .from("follows")
    .select("following_id")
    .eq("follower_id", req.user.id);
  if (followsError) return res.status(500).json({ error: "Could not load followed commuters" });

  const ids = (follows || []).map((follow) => follow.following_id);
  if (!ids.length) return res.json([]);
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, full_name, avatar_url, bio, contributor_level")
    .in("id", ids);
  if (error) return res.status(500).json({ error: "Could not load followed commuters" });

  const profilesById = new Map((data || []).map((profile) => [profile.id, profile]));
  try {
    return res.json(await addFollowerCounts(ids.map((id) => profilesById.get(id)).filter(Boolean)));
  } catch {
    return res.status(500).json({ error: "Could not load followed commuters" });
  }
});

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

router.get("/profiles/:username/followers", requireAuth, async (req, res) => {
  const target = await profileByUsername(req.params.username);
  if (!target) return res.status(404).json({ error: "User not found" });
  const { data: follows, error: followsError } = await supabase
    .from("follows")
    .select("follower_id")
    .eq("following_id", target.id)
    .limit(100);
  if (followsError) {
    return res.status(500).json({ error: "Could not load followers" });
  }

  const { data, error } = await profilesForIds(
    (follows || []).map((follow) => follow.follower_id)
  );
  if (error) return res.status(500).json({ error: "Could not load followers" });
  try {
    res.json(await addFollowerCounts(data || []));
  } catch {
    res.status(500).json({ error: "Could not load followers" });
  }
});

router.get("/profiles/:username/following", requireAuth, async (req, res) => {
  const target = await profileByUsername(req.params.username);
  if (!target) return res.status(404).json({ error: "User not found" });
  const { data: follows, error: followsError } = await supabase
    .from("follows")
    .select("following_id")
    .eq("follower_id", target.id)
    .limit(100);
  if (followsError) {
    return res.status(500).json({ error: "Could not load following users" });
  }

  const { data, error } = await profilesForIds(
    (follows || []).map((follow) => follow.following_id)
  );
  if (error) {
    return res.status(500).json({ error: "Could not load following users" });
  }
  try {
    res.json(await addFollowerCounts(data || []));
  } catch {
    res.status(500).json({ error: "Could not load following users" });
  }
});

// Public: routes posted by one user
router.get("/profiles/:username/routes", requireAuth, async (req, res) => {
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
