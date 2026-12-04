export function isGmail(email) {
  return typeof email === "string" && /^[a-z0-9._%+-]+@gmail\.com$/i.test(email.trim());
}
