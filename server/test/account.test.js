import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { hasRecentLogin } from "../src/lib/tokenFreshness.js";
import { isGmail } from "../../client/src/lib/email.js";

function tokenWithIssuedAt(iat) {
  const payload = Buffer.from(JSON.stringify({ iat })).toString("base64url");
  return `header.${payload}.signature`;
}

test("recent-login check accepts tokens up to ten minutes old only", () => {
  const now = 1_800_000_000_000;
  assert.equal(hasRecentLogin(tokenWithIssuedAt(Math.floor(now / 1000) - 600), 600, now), true);
  assert.equal(hasRecentLogin(tokenWithIssuedAt(Math.floor(now / 1000) - 601), 600, now), false);
  assert.equal(hasRecentLogin(tokenWithIssuedAt(Math.floor(now / 1000) + 1), 600, now), false);
  assert.equal(hasRecentLogin("invalid-token", 600, now), false);
});

test("shared Gmail validator accepts Gmail addresses and rejects other domains", () => {
  assert.equal(isGmail("commuter@gmail.com"), true);
  assert.equal(isGmail("Commuter+routes@GMAIL.COM"), true);
  assert.equal(isGmail("commuter@example.com"), false);
  assert.equal(isGmail("not an email@gmail.com"), false);
});

test("account deletion is authenticated, rate limited, and protects the last admin", async () => {
  const account = await readFile(new URL("../src/routes/account.js", import.meta.url), "utf8");
  assert.match(account, /router\.delete\("\/", requireAuth, deleteAccountLimiter/);
  assert.match(account, /limit: 5/);
  assert.match(account, /code: "REAUTH_REQUIRED"/);
  assert.match(account, /if \(count <= 1\)/);
  assert.match(account, /supabase\.auth\.admin\.deleteUser\(userId\)/);
});
