export function hasRecentLogin(token, maxAgeSeconds = 600, now = Date.now()) {
  try {
    const payload = token.split(".")[1];
    if (!payload) return false;
    const issuedAt = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).iat;
    if (!Number.isInteger(issuedAt)) return false;
    const age = Math.floor(now / 1000) - issuedAt;
    return age >= 0 && age <= maxAgeSeconds;
  } catch {
    return false;
  }
}
