import assert from "node:assert/strict";
import test from "node:test";
import {
  BADGE_LABELS,
  buildProgressRequirements,
  buildTierRequirements,
  nextBadgeTier,
  normalizeContributorStats,
  validateBadgeThresholds,
} from "../src/lib/contributorBadges.js";

const thresholds = {
  contributor: {
    routes: 3,
    verified_routes: 1,
    min_ratings: 2,
    avg_rating: 3.5,
    max_upheld: 2,
    min_account_days: 7,
  },
  trusted: {
    routes: 8,
    verified_routes: 3,
    min_ratings: 5,
    avg_rating: 4,
    max_upheld: 1,
    min_account_days: 14,
  },
  master: {
    routes: 20,
    verified_routes: 10,
    min_ratings: 15,
    avg_rating: 4.5,
    max_upheld: 0,
    min_account_days: 60,
  },
};

test("badge thresholds require exact fields and monotonic tiers", () => {
  assert.equal(validateBadgeThresholds(thresholds), null);
  assert.match(
    validateBadgeThresholds({
      ...thresholds,
      master: { ...thresholds.master, max_upheld: 2 },
    }),
    /max_upheld must not increase/
  );
  assert.match(
    validateBadgeThresholds({
      ...thresholds,
      contributor: { ...thresholds.contributor, surprise: 1 },
    }),
    /must contain only/
  );
  assert.match(
    validateBadgeThresholds({
      ...thresholds,
      trusted: { ...thresholds.trusted, min_ratings: 5.5 },
    }),
    /min_ratings must be a non-negative integer/
  );
});

test("public badge requirements use fixed labels and threshold-derived text", () => {
  assert.deepEqual(BADGE_LABELS, {
    contributor: "Contributor",
    trusted: "Trusted commuter",
    master: "Route Master",
  });
  assert.deepEqual(buildTierRequirements(thresholds.trusted), [
    { id: "routes", text: "8 routes posted" },
    { id: "verified_routes", text: "3 community-verified routes" },
    { id: "avg_rating", text: "average rating 4.0 or higher from 5+ ratings" },
    { id: "max_upheld", text: "no more than 1 upheld report" },
    { id: "min_account_days", text: "account at least 14 days old" },
  ]);
});

test("badge progress reports minimum ratings and average rating separately", () => {
  const normalized = normalizeContributorStats({
    route_count: 8,
    verified_route_count: 3,
    rating_count: 4,
    average_rating: 4.8,
    upheld_reports: 1,
    account_age_days: 20,
  });
  assert.deepEqual(normalized.values, {
    routes: 8,
    verified_routes: 3,
    ratings: 4,
    avg_rating: 4.8,
    upheld_reports: 1,
    account_days: 20,
  });

  const progress = buildProgressRequirements(thresholds.trusted, normalized.values);
  assert.equal(progress.find((item) => item.id === "avg_rating").met, true);
  assert.equal(progress.find((item) => item.id === "min_ratings").met, false);
  assert.equal(progress.find((item) => item.id === "verified_routes").met, true);
  assert.equal(nextBadgeTier("contributor"), "trusted");
  assert.equal(nextBadgeTier("trusted"), "master");
  assert.equal(nextBadgeTier("master"), null);
});

test("account age falls back to the profile creation timestamp", () => {
  const createdAt = new Date(Date.now() - 15 * 86_400_000).toISOString();
  const normalized = normalizeContributorStats({
    routes: 0,
    verified_routes: 0,
    ratings: 0,
    avg_rating: null,
    upheld_reports: 0,
  }, createdAt);
  assert.equal(normalized.values.account_days, 15);
  assert.equal(normalized.values.avg_rating, 0);
});
