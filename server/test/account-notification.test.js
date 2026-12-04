import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createRequireAuth, isEmailConfirmed } from "../src/middleware/auth.js";

function responseMock() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test("email confirmation requires a confirmed timestamp", () => {
  assert.equal(isEmailConfirmed({ email: "person@example.test" }), false);
  assert.equal(isEmailConfirmed({ email_confirmed_at: "2025-01-01T00:00:00Z" }), true);
  assert.equal(isEmailConfirmed({ confirmed_at: "2025-01-01T00:00:00Z" }), true);
});

test("requireAuth denies valid but unconfirmed sessions before querying profiles", async () => {
  let profileRead = false;
  const auth = {
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }) },
    from() { profileRead = true; throw new Error("must not query profile"); },
  };
  const middleware = createRequireAuth(auth);
  const req = { headers: { authorization: "Bearer valid-token" } };
  const res = responseMock();
  let continued = false;
  await middleware(req, res, () => { continued = true; });
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "email_not_confirmed");
  assert.equal(profileRead, false);
  assert.equal(continued, false);
});

test("requireAuth permits confirmed sessions and attaches the own profile", async () => {
  const profile = { id: "user-1", username: "rider" };
  const auth = {
    auth: { getUser: async () => ({ data: { user: { id: "user-1", email_confirmed_at: "2025-01-01" } }, error: null }) },
    from: () => ({
      select: () => ({
        eq: () => ({ single: async () => ({ data: profile, error: null }) }),
      }),
    }),
  };
  const middleware = createRequireAuth(auth);
  const req = { headers: { authorization: "Bearer valid-token" } };
  const res = responseMock();
  let continued = false;
  await middleware(req, res, () => { continued = true; });
  assert.equal(continued, true);
  assert.equal(req.user.id, "user-1");
  assert.equal(req.profile, profile);
});

test("notification migration targets new third-party feedback and deduplicates retries", async () => {
  const sql = await readFile(new URL("../migrations/001_account_notifications_and_feedback.sql", import.meta.url), "utf8");
  assert.match(sql, /alter table public\.notifications enable row level security/i);
  assert.match(sql, /recipient_id = \(select auth\.uid\(\)\)/i);
  assert.match(sql, /route_author_id is null or route_author_id = new\.user_id/i);
  assert.match(sql, /after insert on public\.ratings/i);
  assert.match(sql, /after insert on public\.comments/i);
  assert.match(sql, /on conflict \(dedupe_key\) do nothing/i);
  assert.match(sql, /rating:' \|\| new\.route_id::text \|\| ':' \|\| new\.user_id::text/i);
});

test("profile, connection, and contributed-route reads require authentication", async () => {
  const profileRoutes = await readFile(new URL("../src/routes/profile.js", import.meta.url), "utf8");
  const socialRoutes = await readFile(new URL("../src/routes/social.js", import.meta.url), "utf8");
  assert.match(profileRoutes, /router\.get\("\/:username", requireAuth/);
  for (const protectedRead of [
    'router.get("/profiles/:username/followers", requireAuth',
    'router.get("/profiles/:username/following", requireAuth',
    'router.get("/profiles/:username/routes", requireAuth',
    'router.get("/me/following-profiles", requireAuth',
  ]) assert.ok(socialRoutes.includes(protectedRead), `${protectedRead} should stay protected`);
});

test("notification API authenticates requests and scopes reads and writes to the recipient", async () => {
  const routes = await readFile(new URL("../src/routes/notifications.js", import.meta.url), "utf8");
  assert.match(routes, /router\.use\(requireAuth\)/);
  assert.equal((routes.match(/\.eq\("recipient_id", req\.user\.id\)/g) || []).length, 4);
});
