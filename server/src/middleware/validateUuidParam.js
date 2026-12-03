const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateUuidParam(req, res, next, value, name) {
  if (!UUID_PATTERN.test(value)) {
    return res.status(400).json({ error: `${name} must be a UUID` });
  }
  next();
}
