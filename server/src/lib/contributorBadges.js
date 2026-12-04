export const BADGE_TIERS = ["contributor", "trusted", "master"];

export const BADGE_LABELS = {
  contributor: "Contributor",
  trusted: "Trusted commuter",
  master: "Route Master",
};

const THRESHOLD_KEYS = [
  "routes",
  "verified_routes",
  "min_ratings",
  "avg_rating",
  "max_upheld",
  "min_account_days",
];
const BADGE_CACHE_TTL_MS = 60 * 1000;
let cachedThresholds = null;
let cacheExpiresAt = 0;

const isRecord = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function validateBadgeThresholds(value) {
  if (!isRecord(value) || Object.keys(value).length !== BADGE_TIERS.length) {
    return "thresholds must contain contributor, trusted, and master tiers";
  }
  if (Object.keys(value).some((tier) => !BADGE_TIERS.includes(tier))) {
    return "thresholds contain an unknown tier";
  }

  for (const tier of BADGE_TIERS) {
    const thresholds = value[tier];
    if (!isRecord(thresholds)) return `${tier} thresholds must be an object`;
    if (
      Object.keys(thresholds).length !== THRESHOLD_KEYS.length ||
      THRESHOLD_KEYS.some((key) => !Object.hasOwn(thresholds, key))
    ) {
      return `${tier} thresholds must contain only ${THRESHOLD_KEYS.join(", ")}`;
    }

    for (const key of THRESHOLD_KEYS) {
      const number = thresholds[key];
      if (key === "avg_rating") {
        if (typeof number !== "number" || !Number.isFinite(number) || number < 0 || number > 5) {
          return `${tier}.${key} must be a number from 0 to 5`;
        }
      } else if (!Number.isSafeInteger(number) || number < 0) {
        return `${tier}.${key} must be a non-negative integer`;
      }
    }
  }

  for (let index = 1; index < BADGE_TIERS.length; index += 1) {
    const previous = value[BADGE_TIERS[index - 1]];
    const current = value[BADGE_TIERS[index]];
    for (const key of ["routes", "verified_routes", "min_ratings", "avg_rating", "min_account_days"]) {
      if (current[key] < previous[key]) {
        return `${key} must not decrease from ${BADGE_TIERS[index - 1]} to ${BADGE_TIERS[index]}`;
      }
    }
    if (current.max_upheld > previous.max_upheld) {
      return `max_upheld must not increase from ${BADGE_TIERS[index - 1]} to ${BADGE_TIERS[index]}`;
    }
  }

  return null;
}

function plural(value, singular, pluralValue = `${singular}s`) {
  return `${value} ${value === 1 ? singular : pluralValue}`;
}

export function buildTierRequirements(thresholds) {
  return [
    { id: "routes", text: `${plural(thresholds.routes, "route")} posted` },
    {
      id: "verified_routes",
      text: plural(thresholds.verified_routes, "community-verified route"),
    },
    {
      id: "avg_rating",
      text: `average rating ${thresholds.avg_rating.toFixed(1)} or higher from ${thresholds.min_ratings}+ ratings`,
    },
    {
      id: "max_upheld",
      text: `no more than ${plural(thresholds.max_upheld, "upheld report")}`,
    },
    {
      id: "min_account_days",
      text: `account at least ${plural(thresholds.min_account_days, "day")} old`,
    },
  ];
}

function findNumber(stats, keys) {
  for (const key of keys) {
    const value = stats[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return null;
}

export function normalizeContributorStats(stats, createdAt) {
  if (!isRecord(stats)) {
    return { error: "Badge statistics are unavailable" };
  }
  const ratings = findNumber(stats, ["ratings", "rating_count", "ratings_count", "total_ratings", "min_ratings"]);
  const avgRating = findNumber(stats, ["avg_rating", "average_rating", "avg_route_rating"]);
  let accountDays = findNumber(stats, ["account_days", "account_age_days", "age_days", "days_since_created"]);
  if (accountDays === null && createdAt) {
    const createdAtMs = new Date(createdAt).getTime();
    if (Number.isFinite(createdAtMs)) {
      accountDays = Math.max(0, Math.floor((Date.now() - createdAtMs) / 86_400_000));
    }
  }

  const values = {
    routes: findNumber(stats, ["routes", "route_count", "routes_posted", "routes_created", "routes_count"]),
    verified_routes: findNumber(stats, [
      "verified_routes",
      "community_verified_routes",
      "verified_route_count",
      "verified_routes_count",
    ]),
    ratings,
    avg_rating: avgRating === null && ratings === 0 ? 0 : avgRating,
    upheld_reports: findNumber(stats, [
      "upheld_reports",
      "upheld_report_count",
      "resolved_reports",
      "resolved_report_count",
    ]),
    account_days: accountDays,
  };
  const missing = Object.entries(values)
    .filter(([, value]) => value === null)
    .map(([key]) => key);
  if (missing.length) {
    return { error: `Badge statistics are missing: ${missing.join(", ")}` };
  }
  return { values };
}

export function buildProgressRequirements(thresholds, stats) {
  const texts = new Map(
    buildTierRequirements(thresholds).map((requirement) => [requirement.id, requirement.text])
  );
  return [
    {
      id: "routes",
      text: texts.get("routes"),
      current: stats.routes,
      needed: thresholds.routes,
      met: stats.routes >= thresholds.routes,
    },
    {
      id: "verified_routes",
      text: texts.get("verified_routes"),
      current: stats.verified_routes,
      needed: thresholds.verified_routes,
      met: stats.verified_routes >= thresholds.verified_routes,
    },
    {
      id: "min_ratings",
      text: `${thresholds.min_ratings}+ ratings`,
      current: stats.ratings,
      needed: thresholds.min_ratings,
      met: stats.ratings >= thresholds.min_ratings,
    },
    {
      id: "avg_rating",
      text: `average rating ${thresholds.avg_rating.toFixed(1)} or higher`,
      current: stats.avg_rating,
      needed: thresholds.avg_rating,
      met: stats.avg_rating >= thresholds.avg_rating,
    },
    {
      id: "max_upheld",
      text: texts.get("max_upheld"),
      current: stats.upheld_reports,
      needed: thresholds.max_upheld,
      met: stats.upheld_reports <= thresholds.max_upheld,
    },
    {
      id: "min_account_days",
      text: texts.get("min_account_days"),
      current: stats.account_days,
      needed: thresholds.min_account_days,
      met: stats.account_days >= thresholds.min_account_days,
    },
  ];
}

export function nextBadgeTier(level) {
  const currentIndex = BADGE_TIERS.indexOf(level);
  if (currentIndex === BADGE_TIERS.length - 1) return null;
  return BADGE_TIERS[currentIndex + 1] || BADGE_TIERS[0];
}

export async function loadBadgeThresholds(database) {
  if (cachedThresholds && cacheExpiresAt > Date.now()) {
    return JSON.parse(JSON.stringify(cachedThresholds));
  }
  const { data, error } = await database
    .from("app_settings")
    .select("value")
    .eq("key", "badge_thresholds")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Badge thresholds are not configured");
  const validationError = validateBadgeThresholds(data.value);
  if (validationError) throw new Error(validationError);

  cachedThresholds = data.value;
  cacheExpiresAt = Date.now() + BADGE_CACHE_TTL_MS;
  return JSON.parse(JSON.stringify(cachedThresholds));
}

export function clearBadgeThresholdCache() {
  cachedThresholds = null;
  cacheExpiresAt = 0;
}
