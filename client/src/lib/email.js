export function isGmail(value) {
  return typeof value === "string" && /^[a-z0-9._%+-]+@gmail\.com$/i.test(value.trim());
}
