const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "password1234",
  "qwerty",
  "qwerty123",
  "12345678",
  "123456789",
  "1234567890",
  "abc123",
  "letmein",
  "welcome",
  "admin",
  "iloveyou",
  "monkey",
  "dragon",
  "sunshine",
  "princess",
  "football",
  "changeme",
]);

function doesNotContain(password, value) {
  const term = String(value || "").trim().toLowerCase();
  return !term || !password.toLowerCase().includes(term);
}

export function validatePassword(password, { username = "", email = "" } = {}) {
  const value = typeof password === "string" ? password : "";
  const emailLocalPart = String(email).split("@")[0];
  const normalized = value.toLowerCase();
  const rules = [
    { id: "length", label: "At least 10 characters", ok: value.length >= 10 },
    { id: "lowercase", label: "At least one lowercase letter", ok: /[a-z]/.test(value) },
    { id: "uppercase", label: "At least one uppercase letter", ok: /[A-Z]/.test(value) },
    { id: "number", label: "At least one number", ok: /\d/.test(value) },
    { id: "symbol", label: "At least one symbol", ok: /[^A-Za-z0-9\s]/.test(value) },
    { id: "spaces", label: "No spaces", ok: !/\s/.test(value) },
    { id: "username", label: "Does not contain your username", ok: doesNotContain(value, username) },
    { id: "email", label: "Does not contain your email name", ok: doesNotContain(value, emailLocalPart) },
    { id: "common", label: "Is not a commonly used password", ok: !COMMON_PASSWORDS.has(normalized) },
  ];
  const passed = rules.filter((rule) => rule.ok).length;
  const score = value.length ? Math.min(4, Math.floor((passed / rules.length) * 5)) : 0;
  return { rules, score, valid: rules.every((rule) => rule.ok) };
}
