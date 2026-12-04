import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { supabase } from "../supabaseClient.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
import { isValidTransportColor } from "../lib/transportTypeValidation.js";
import {
  clearBadgeThresholdCache,
  validateBadgeThresholds,
} from "../lib/contributorBadges.js";

const WARNING_SUSPENSION_THRESHOLD = 3;
const WARNING_SUSPENSION_DAYS = 7;
const BATCH_SIZE = 1000;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const router = Router();
router.use(requireAuth, requireAdmin);
const badgeWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: "Too many badge administration requests. Try again shortly." }),
});

function dbFailure(res, label, error) {
  console.error("Admin database operation failed");
  return res.status(500).json({ error: `Could not ${label.toLowerCase()}` });
}

function validUuid(value) {
  return UUID_PATTERN.test(value);
}

function parseHidden(value) {
  if (value === undefined || value === "") return { value: undefined };
  if (value === "true") return { value: true };
  if (value === "false") return { value: false };
  return { error: "hidden must be true or false" };
}

function searchTerm(value) {
  return String(value || "").replace(/[%(),]/g, " ").trim();
}

function searchPattern(value) {
  return `%${value.replace(/_/g, "\\_")}%`;
}

async function fetchAllRows(queryFactory) {
  const rows = [];
  for (let offset = 0; ; offset += BATCH_SIZE) {
    const { data, error } = await queryFactory().range(
      offset,
      offset + BATCH_SIZE - 1
    );
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < BATCH_SIZE) return rows;
  }
}

async function exactCount(table, configure = (query) => query) {
  const { count, error } = await configure(
    supabase.from(table).select("id", { count: "exact", head: true })
  );
  if (error) throw error;
  return count || 0;
}

function daysFromNow(days) {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

async function getMutableUser(req, res, id, action) {
  if (!validUuid(id)) {
    res.status(400).json({ error: "User ID must be a UUID" });
    return null;
  }

  const { data: user, error } = await supabase
    .from("profiles")
    .select("id, role, warning_count")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    dbFailure(res, `Load user for ${action}`, error);
    return null;
  }
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return null;
  }
  if (user.id === req.user.id) {
    res.status(400).json({ error: `You can't ${action} yourself` });
    return null;
  }
  if (user.role === "admin") {
    res.status(400).json({ error: `You can't ${action} an admin` });
    return null;
  }
  return user;
}

async function setHidden(res, table, id, hidden) {
  if (!validUuid(id)) {
    return res.status(400).json({ error: "ID must be a UUID" });
  }
  if (typeof hidden !== "boolean") {
    return res.status(400).json({ error: "hidden must be true or false" });
  }

  const { data, error } = await supabase
    .from(table)
    .update({ is_hidden: hidden })
    .eq("id", id)
    .select("id, is_hidden")
    .maybeSingle();
  if (error) return dbFailure(res, `Update ${table} visibility`, error);
  if (!data) return res.status(404).json({ error: "Content not found" });
  return res.json(data);
}

async function transportNameExists(name, excludeId = null) {
  const { data, error } = await supabase
    .from("transport_types")
    .select("id, name");
  if (error) return { error };
  return {
    exists: (data || []).some(
      (type) =>
        type.id !== excludeId &&
        type.name.trim().toLowerCase() === name.toLowerCase()
    ),
  };
}

// ---------- Stats ----------
router.get("/stats", async (req, res) => {
  try {
    const today = new Date();
    const todayStart = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
    );
    const firstDay = new Date(todayStart);
    firstDay.setUTCDate(firstDay.getUTCDate() - 6);

    const [
      users,
      routes,
      ratings,
      comments,
      openReports,
      aiRoutes,
      communityRoutes,
      verifiedCandidates,
      logs,
      contributorCount,
      trustedCount,
      masterCount,
      noBadgeCount,
    ] = await Promise.all([
      exactCount("profiles"),
      exactCount("routes"),
      exactCount("ratings"),
      exactCount("comments"),
      exactCount("reports", (query) => query.eq("status", "open")),
      exactCount("routes", (query) => query.eq("source", "ai")),
      exactCount("routes", (query) => query.eq("source", "community")),
      fetchAllRows(() =>
        supabase
          .from("routes")
          .select("verified_count, outdated_count")
          .eq("source", "community")
          .gte("verified_count", 3)
          .order("id")
      ),
      fetchAllRows(() =>
        supabase
          .from("ai_request_logs")
          .select("destination, cache_hit, status, created_at")
          .order("created_at")
          .order("id")
      ),
      exactCount("profiles", (query) => query.eq("contributor_level", "contributor")),
      exactCount("profiles", (query) => query.eq("contributor_level", "trusted")),
      exactCount("profiles", (query) => query.eq("contributor_level", "master")),
      exactCount("profiles", (query) => query.is("contributor_level", null)),
    ]);

    const destinations = new Map();
    for (const log of logs) {
      const destination = String(log.destination || "").trim().toLowerCase();
      if (destination) {
        destinations.set(destination, (destinations.get(destination) || 0) + 1);
      }
    }

    const recentLogs = logs.filter(
      (log) =>
        log.created_at &&
        new Date(log.created_at).getTime() >= firstDay.getTime()
    );
    const dailyCounts = new Map();
    for (let day = new Date(firstDay); day <= todayStart; day.setUTCDate(day.getUTCDate() + 1)) {
      dailyCounts.set(day.toISOString().slice(0, 10), 0);
    }
    for (const log of recentLogs) {
      const date = new Date(log.created_at).toISOString().slice(0, 10);
      dailyCounts.set(date, (dailyCounts.get(date) || 0) + 1);
    }

    const recentCacheHits = recentLogs.filter((log) => log.cache_hit).length;
    const communityVerifiedRoutes = verifiedCandidates.filter(
      (route) => route.verified_count > (route.outdated_count || 0)
    ).length;

    return res.json({
      totals: {
        users,
        routes,
        ratings,
        comments,
        open_reports: openReports,
      },
      contributor_levels: {
        contributor: contributorCount,
        trusted: trustedCount,
        master: masterCount,
        none: noBadgeCount,
      },
      routes_by_source: {
        ai: aiRoutes,
        community: communityRoutes,
      },
      community_verified_routes: communityVerifiedRoutes,
      top_destinations: [...destinations.entries()]
        .map(([destination, count]) => ({ destination, count }))
        .sort((a, b) => b.count - a.count || a.destination.localeCompare(b.destination))
        .slice(0, 10),
      ai_usage: {
        today: recentLogs.filter(
          (log) => new Date(log.created_at).getTime() >= todayStart.getTime()
        ).length,
        last_7_days: [...dailyCounts.entries()].map(([date, count]) => ({
          date,
          count,
        })),
        cache_hit_rate: recentLogs.length
          ? recentCacheHits / recentLogs.length
          : 0,
        errors: recentLogs.filter((log) => log.status === "error").length,
        rate_limited: recentLogs.filter((log) => log.status === "rate_limited").length,
      },
    });
  } catch (error) {
    return dbFailure(res, "Load admin stats", error);
  }
});

// ---------- Reports ----------
router.get("/reports/count", async (_req, res) => {
  try {
    const count = await exactCount("reports", (query) => query.eq("status", "open"));
    return res.json({ count });
  } catch (error) {
    return dbFailure(res, "Load open report count", error);
  }
});

router.get("/reports", async (req, res) => {
  const status = req.query.status || "open";
  if (!["open", "resolved", "dismissed"].includes(status)) {
    return res.status(400).json({ error: "Invalid report status" });
  }

  const { data: reports, error } = await supabase
    .from("reports")
    .select(
      "id, target_type, route_id, comment_id, reason, status, created_at, reporter:profiles!reports_reporter_id_fkey(username, contributor_level), handler:profiles!reports_handled_by_fkey(username, contributor_level)"
    )
    .eq("status", status)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return dbFailure(res, "Load reports", error);

  const routeIds = (reports || [])
    .filter((report) => report.target_type === "route" && report.route_id)
    .map((report) => report.route_id);
  const commentIds = (reports || [])
    .filter((report) => report.target_type === "comment" && report.comment_id)
    .map((report) => report.comment_id);

  const [routeResult, commentResult] = await Promise.all([
    routeIds.length
      ? supabase
          .from("routes")
          .select("id, title, is_hidden")
          .in("id", routeIds)
      : Promise.resolve({ data: [], error: null }),
    commentIds.length
      ? supabase
          .from("comments")
          .select("id, body, is_hidden, route_id, author:profiles!comments_user_id_fkey(username, contributor_level)")
          .in("id", commentIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (routeResult.error) return dbFailure(res, "Load reported routes", routeResult.error);
  if (commentResult.error) return dbFailure(res, "Load reported comments", commentResult.error);

  const routesById = new Map((routeResult.data || []).map((route) => [route.id, route]));
  const commentsById = new Map(
    (commentResult.data || []).map((comment) => [comment.id, comment])
  );

  res.json(
    (reports || []).map((report) => ({
      id: report.id,
      target_type: report.target_type,
      reporter: report.reporter?.username || null,
      reporter_contributor_level: report.reporter?.contributor_level || null,
      handled_by: report.handler?.username || null,
      handler_contributor_level: report.handler?.contributor_level || null,
      reason: report.reason,
      status: report.status,
      created_at: report.created_at,
      target:
        report.target_type === "route"
          ? { route: routesById.get(report.route_id) || null }
          : {
              comment: (() => {
                const comment = commentsById.get(report.comment_id);
                return comment
                  ? {
                      id: comment.id,
                      body: comment.body,
                      is_hidden: comment.is_hidden,
                      route_id: comment.route_id,
                      author: comment.author?.username || null,
                      author_contributor_level: comment.author?.contributor_level || null,
                    }
                  : null;
              })(),
            },
    }))
  );
});

router.patch("/reports/:id", async (req, res) => {
  const { id } = req.params;
  const { status, action = "none" } = req.body || {};
  if (!validUuid(id)) return res.status(400).json({ error: "Report ID must be a UUID" });
  if (!["resolved", "dismissed"].includes(status)) {
    return res.status(400).json({ error: "Status must be resolved or dismissed" });
  }
  if (!["hide", "none"].includes(action)) {
    return res.status(400).json({ error: "Action must be hide or none" });
  }

  const { data: report, error: reportError } = await supabase
    .from("reports")
    .select("id, target_type, route_id, comment_id")
    .eq("id", id)
    .maybeSingle();
  if (reportError) return dbFailure(res, "Load report", reportError);
  if (!report) return res.status(404).json({ error: "Report not found" });

  if (action === "hide") {
    const targetTable = report.target_type === "route" ? "routes" : "comments";
    const targetId = report.target_type === "route" ? report.route_id : report.comment_id;
    if (!targetId) return res.status(400).json({ error: "Report target is missing" });

    const { data: target, error: targetError } = await supabase
      .from(targetTable)
      .update({ is_hidden: true })
      .eq("id", targetId)
      .select("id")
      .maybeSingle();
    if (targetError) return dbFailure(res, "Hide report target", targetError);
    if (!target) return res.status(404).json({ error: "Report target not found" });
  }

  const { data, error } = await supabase
    .from("reports")
    .update({ status, handled_by: req.user.id })
    .eq("id", id)
    .select("id, status, handled_by")
    .single();
  if (error) return dbFailure(res, "Update report", error);
  res.json(data);
});

// ---------- Content moderation ----------
router.get("/routes", async (req, res) => {
  const hidden = parseHidden(req.query.hidden);
  if (hidden.error) return res.status(400).json({ error: hidden.error });

  let query = supabase
    .from("routes")
    .select("id, title, origin_name, destination_name, source, total_fare, total_minutes, is_hidden, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (hidden.value !== undefined) query = query.eq("is_hidden", hidden.value);

  const term = searchTerm(req.query.q);
  if (term) {
    const pattern = searchPattern(term);
    query = query.or(
      `title.ilike.${pattern},origin_name.ilike.${pattern},destination_name.ilike.${pattern}`
    );
  }

  const { data, error } = await query;
  if (error) return dbFailure(res, "Load routes", error);
  res.json(data || []);
});

router.patch("/routes/:id/hidden", async (req, res) =>
  setHidden(res, "routes", req.params.id, req.body?.hidden)
);

router.get("/comments", async (req, res) => {
  const hidden = parseHidden(req.query.hidden);
  if (hidden.error) return res.status(400).json({ error: hidden.error });
  let query = supabase
    .from("comments")
    .select("id, route_id, user_id, body, is_hidden, created_at, author:profiles!comments_user_id_fkey(username, contributor_level)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (hidden.value !== undefined) query = query.eq("is_hidden", hidden.value);

  const { data, error } = await query;
  if (error) return dbFailure(res, "Load comments", error);
  res.json(data || []);
});

router.patch("/comments/:id/hidden", async (req, res) =>
  setHidden(res, "comments", req.params.id, req.body?.hidden)
);

router.get("/photos", async (req, res) => {
  const hidden = parseHidden(req.query.hidden);
  if (hidden.error) return res.status(400).json({ error: hidden.error });
  let query = supabase
    .from("route_photos")
    .select("id, route_id, step_id, uploader_id, image_url, caption, is_hidden, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (hidden.value !== undefined) query = query.eq("is_hidden", hidden.value);

  const { data, error } = await query;
  if (error) return dbFailure(res, "Load photos", error);
  res.json(data || []);
});

router.patch("/photos/:id/hidden", async (req, res) =>
  setHidden(res, "route_photos", req.params.id, req.body?.hidden)
);

// ---------- User administration ----------
router.get("/users", async (req, res) => {
  let query = supabase
    .from("profiles")
    .select("id, username, full_name, avatar_url, role, warning_count, is_suspended, suspended_until, ai_daily_limit, contributor_level, badge_override")
    .order("username")
    .limit(100);
  const term = searchTerm(req.query.q);
  if (term) {
    const pattern = searchPattern(term);
    query = query.or(`username.ilike.${pattern},full_name.ilike.${pattern}`);
  }

  const { data, error } = await query;
  if (error) return dbFailure(res, "Load users", error);
  res.json(data || []);
});

router.patch("/users/:id/badge", badgeWriteLimiter, async (req, res) => {
  if (!validUuid(req.params.id)) return res.status(400).json({ error: "User ID must be a UUID" });
  const body = req.body;
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).length !== 1 ||
    !Object.hasOwn(body, "override") ||
    !(body.override === null || ["contributor", "trusted", "master", "none"].includes(body.override))
  ) {
    return res.status(400).json({ error: "override must be contributor, trusted, master, none, or null" });
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ badge_override: body.override })
    .eq("id", req.params.id)
    .select("id, username, contributor_level, badge_override")
    .maybeSingle();
  if (error) return dbFailure(res, "Update badge override", error);
  if (!data) return res.status(404).json({ error: "User not found" });
  return res.json(data);
});

router.get("/badges", async (_req, res) => {
  const { data: setting, error } = await supabase
    .from("app_settings")
    .select("value, updated_by, updated_at")
    .eq("key", "badge_thresholds")
    .maybeSingle();
  if (error) return dbFailure(res, "Load badge thresholds", error);
  if (!setting) return res.status(404).json({ error: "Badge thresholds are not configured" });
  const validationError = validateBadgeThresholds(setting.value);
  if (validationError) return res.status(500).json({ error: "Stored badge thresholds are invalid" });

  let updatedBy = null;
  if (setting.updated_by) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", setting.updated_by)
      .maybeSingle();
    if (profileError) return dbFailure(res, "Load badge threshold editor", profileError);
    updatedBy = profile?.username || null;
  }
  return res.json({
    thresholds: setting.value,
    updated_by: updatedBy,
    updated_at: setting.updated_at,
  });
});

router.patch("/badges", badgeWriteLimiter, async (req, res) => {
  if (
    !req.body ||
    typeof req.body !== "object" ||
    Array.isArray(req.body) ||
    Object.keys(req.body).length !== 1 ||
    !Object.hasOwn(req.body, "thresholds")
  ) {
    return res.status(400).json({ error: "Send only a thresholds object" });
  }
  const validationError = validateBadgeThresholds(req.body.thresholds);
  if (validationError) return res.status(400).json({ error: validationError });

  const updatedAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("app_settings")
    .upsert(
      {
        key: "badge_thresholds",
        value: req.body.thresholds,
        updated_by: req.user.id,
        updated_at: updatedAt,
      },
      { onConflict: "key" }
    )
    .select("value, updated_by, updated_at")
    .single();
  if (error) return dbFailure(res, "Update badge thresholds", error);
  clearBadgeThresholdCache();
  return res.json({
    thresholds: data.value,
    updated_by: req.profile.username,
    updated_at: data.updated_at,
  });
});

router.post("/badges/recalculate", badgeWriteLimiter, async (_req, res) => {
  const { data, error } = await supabase.rpc("refresh_all_contributor_levels");
  if (error) return dbFailure(res, "Recalculate contributor levels", error);
  return res.json({ ok: true, result: data });
});

router.post("/users/:id/warn", async (req, res) => {
  const user = await getMutableUser(req, res, req.params.id, "warn");
  if (!user) return;

  const warningCount = (user.warning_count || 0) + 1;
  const updates = { warning_count: warningCount };
  if (warningCount >= WARNING_SUSPENSION_THRESHOLD) {
    updates.is_suspended = true;
    updates.suspended_until = daysFromNow(WARNING_SUSPENSION_DAYS);
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", user.id)
    .select("id, username, contributor_level, warning_count, is_suspended, suspended_until")
    .single();
  if (error) return dbFailure(res, "Warn user", error);
  res.json(data);
});

router.post("/users/:id/suspend", async (req, res) => {
  const user = await getMutableUser(req, res, req.params.id, "suspend");
  if (!user) return;

  const { days = WARNING_SUSPENSION_DAYS } = req.body || {};
  if (
    days !== null &&
    (!Number.isSafeInteger(days) || days < 1 || !daysFromNow(days))
  ) {
    return res.status(400).json({ error: "days must be a positive integer or null" });
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({
      is_suspended: true,
      suspended_until: days === null ? null : daysFromNow(days),
    })
    .eq("id", user.id)
    .select("id, username, contributor_level, is_suspended, suspended_until")
    .single();
  if (error) return dbFailure(res, "Suspend user", error);
  res.json(data);
});

router.post("/users/:id/unsuspend", async (req, res) => {
  if (!validUuid(req.params.id)) {
    return res.status(400).json({ error: "User ID must be a UUID" });
  }
  const { data, error } = await supabase
    .from("profiles")
    .update({ is_suspended: false, suspended_until: null })
    .eq("id", req.params.id)
    .select("id, username, contributor_level, is_suspended, suspended_until")
    .maybeSingle();
  if (error) return dbFailure(res, "Unsuspend user", error);
  if (!data) return res.status(404).json({ error: "User not found" });
  res.json(data);
});

router.patch("/users/:id/ai-limit", async (req, res) => {
  if (!validUuid(req.params.id)) {
    return res.status(400).json({ error: "User ID must be a UUID" });
  }
  const limit = req.body?.limit;
  if (
    limit !== null &&
    (!Number.isInteger(limit) || limit < 0 || limit > 100)
  ) {
    return res.status(400).json({ error: "limit must be an integer from 0 to 100 or null" });
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ ai_daily_limit: limit })
    .eq("id", req.params.id)
    .select("id, username, contributor_level, ai_daily_limit")
    .maybeSingle();
  if (error) return dbFailure(res, "Update AI limit", error);
  if (!data) return res.status(404).json({ error: "User not found" });
  res.json(data);
});

// ---------- Transport types ----------
router.get("/transport-types", async (req, res) => {
  const { data, error } = await supabase
    .from("transport_types")
    .select("id, name, is_active, color, snap_to_roads")
    .order("name");
  if (error) return dbFailure(res, "Load transport types", error);
  res.json(data || []);
});

router.post("/transport-types", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name) return res.status(400).json({ error: "Name is required" });
  if (req.body?.color !== undefined && !isValidTransportColor(req.body.color)) {
    return res.status(400).json({ error: "color must be a #RRGGBB value" });
  }
  if (req.body?.snap_to_roads !== undefined && typeof req.body.snap_to_roads !== "boolean") {
    return res.status(400).json({ error: "snap_to_roads must be true or false" });
  }

  const { exists, error: checkError } = await transportNameExists(name);
  if (checkError) return dbFailure(res, "Check transport type name", checkError);
  if (exists) return res.status(409).json({ error: "Transport type name already exists" });

  const newType = { name, is_active: true };
  if (req.body?.color !== undefined) newType.color = req.body.color;
  if (req.body?.snap_to_roads !== undefined) newType.snap_to_roads = req.body.snap_to_roads;

  const { data, error } = await supabase
    .from("transport_types")
    .insert(newType)
    .select("id, name, is_active, color, snap_to_roads")
    .single();
  if (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "Transport type name already exists" });
    }
    return dbFailure(res, "Create transport type", error);
  }
  res.status(201).json(data);
});

router.patch("/transport-types/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: "Transport type ID must be a positive integer" });
  }

  const updates = {};
  if (req.body?.name !== undefined) {
    if (typeof req.body.name !== "string" || !req.body.name.trim()) {
      return res.status(400).json({ error: "Name must not be empty" });
    }
    updates.name = req.body.name.trim();
  }
  if (req.body?.is_active !== undefined) {
    if (typeof req.body.is_active !== "boolean") {
      return res.status(400).json({ error: "is_active must be true or false" });
    }
    updates.is_active = req.body.is_active;
  }
  if (req.body?.color !== undefined) {
    if (!isValidTransportColor(req.body.color)) {
      return res.status(400).json({ error: "color must be a #RRGGBB value" });
    }
    updates.color = req.body.color;
  }
  if (req.body?.snap_to_roads !== undefined) {
    if (typeof req.body.snap_to_roads !== "boolean") {
      return res.status(400).json({ error: "snap_to_roads must be true or false" });
    }
    updates.snap_to_roads = req.body.snap_to_roads;
  }
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({
      error: "Provide name, is_active, color, or snap_to_roads to update",
    });
  }

  const { data: current, error: currentError } = await supabase
    .from("transport_types")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (currentError) return dbFailure(res, "Load transport type", currentError);
  if (!current) return res.status(404).json({ error: "Transport type not found" });

  if (updates.name !== undefined) {
    const { exists, error: checkError } = await transportNameExists(updates.name, id);
    if (checkError) return dbFailure(res, "Check transport type name", checkError);
    if (exists) {
      return res.status(409).json({ error: "Transport type name already exists" });
    }
  }

  const { data, error } = await supabase
    .from("transport_types")
    .update(updates)
    .eq("id", id)
    .select("id, name, is_active, color, snap_to_roads")
    .single();
  if (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "Transport type name already exists" });
    }
    return dbFailure(res, "Update transport type", error);
  }
  res.json(data);
});

// ---------- AI logs ----------
router.get("/ai-logs", async (req, res) => {
  const status = req.query.status || "";
  if (status && !["ok", "error", "rate_limited"].includes(status)) {
    return res.status(400).json({ error: "Invalid AI log status" });
  }

  const limit = req.query.limit === undefined ? 100 : Number(req.query.limit);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) {
    return res.status(400).json({ error: "limit must be an integer from 1 to 1000" });
  }

  let query = supabase
    .from("ai_request_logs")
    .select("id, user_id, origin, destination, cache_hit, status, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (status) query = query.eq("status", status);

  const { data: logs, error } = await query;
  if (error) return dbFailure(res, "Load AI logs", error);

  const userIds = [...new Set((logs || []).map((log) => log.user_id).filter(Boolean))];
  const profilesResult = userIds.length
    ? await supabase.from("profiles").select("id, username, contributor_level").in("id", userIds)
    : { data: [], error: null };
  if (profilesResult.error) {
    return dbFailure(res, "Load AI log users", profilesResult.error);
  }
  const users = new Map(
    (profilesResult.data || []).map((profile) => [profile.id, profile])
  );

  res.json(
    (logs || []).map(({ user_id, ...log }) => ({
      ...log,
      username: users.get(user_id)?.username || null,
      contributor_level: users.get(user_id)?.contributor_level || null,
    }))
  );
});

export default router;
