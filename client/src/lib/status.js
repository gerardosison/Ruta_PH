// Thresholds are my choice and easy to change
export function verificationStatus(route) {
  const ok = route.verified_count || 0;
  const bad = route.outdated_count || 0;
  if (bad >= 2 && bad >= ok) return { key: "outdated", label: "Reported outdated" };
  if (ok >= 3 && ok > bad) return { key: "verified", label: "Community-verified" };
  return { key: "unverified", label: "Not yet verified" };
}