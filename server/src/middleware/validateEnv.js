const requiredVariables = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "CLIENT_URL",
  "GOOGLE_MAPS_API_KEY",
  "GEMINI_API_KEY",
];

const missingVariables = requiredVariables.filter(
  (name) => !process.env[name]?.trim()
);
const hasClientOrigin = (process.env.CLIENT_URL || "")
  .split(",")
  .some((value) => {
    try {
      return ["http:", "https:"].includes(new URL(value.trim()).protocol);
    } catch {
      return false;
    }
  });

if (!hasClientOrigin && !missingVariables.includes("CLIENT_URL")) {
  missingVariables.push("CLIENT_URL");
}

if (missingVariables.length) {
  console.error(`Missing required environment variables: ${missingVariables.join(", ")}`);
  process.exit(1);
}
