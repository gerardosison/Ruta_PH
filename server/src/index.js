import "dotenv/config";
import "./middleware/validateEnv.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import profileRoutes from "./routes/profile.js";
import searchRoutes from "./routes/search.js";
import routeRoutes from "./routes/routes.js";
import { supabase } from "./supabaseClient.js";
import communityRoutes from "./routes/community.js";
import socialRoutes from "./routes/social.js";
import adminRoutes from "./routes/admin.js";
import notificationRoutes from "./routes/notifications.js";
import settingsRoutes from "./routes/settings.js";
import placesRoutes from "./routes/places.js";
import accountRoutes from "./routes/account.js";
import authRoutes from "./routes/auth.js";
import linesRoutes from "./routes/lines.js";
import badgeRoutes from "./routes/badges.js";

if (!process.env.NOMINATIM_CONTACT?.trim()) {
  console.warn("NOMINATIM_CONTACT is missing; set a contact email or URL for Nominatim requests.");
}

const app = express();
const oneMinute = 60 * 1000;
const safeMethod = (req) =>
  req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";
const rateLimitHandler = (message) => (req, res) =>
  res.status(429).json({ error: message });

app.set("trust proxy", 1);
app.use(helmet());

const allowedOrigins = new Set(
  process.env.CLIENT_URL
    .split(",")
    .map((origin) => {
      try {
        return new URL(origin.trim()).origin;
      } catch {
        return null;
      }
    })
    .filter(Boolean)
);
app.use(
  cors({
    origin(origin, callback) {
      callback(null, !origin || allowedOrigins.has(origin));
    },
  })
);

app.use(
  "/api",
  rateLimit({
    windowMs: oneMinute,
    limit: 100,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.method === "OPTIONS",
    handler: rateLimitHandler("Too many requests. Please try again later."),
  })
);
app.use(
  "/api",
  rateLimit({
    windowMs: oneMinute,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => safeMethod(req) || (req.method === "POST" && req.path === "/lines/snap"),
    handler: rateLimitHandler("Too many write requests. Please try again later."),
  })
);
app.use(
  "/api/search",
  rateLimit({
    windowMs: oneMinute,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.method === "OPTIONS",
    handler: rateLimitHandler("Too many route searches. Please try again later."),
  })
);

app.use(express.json({ limit: "100kb" }));

app.use("/api/profiles", profileRoutes);
app.use("/api", badgeRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/routes", routeRoutes);
app.use("/api/routes", communityRoutes);
app.use("/api", socialRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/places", placesRoutes);
app.use("/api/account", accountRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/lines", linesRoutes);

app.get("/api/transport-types", async (req, res) => {
  const { data, error } = await supabase
    .from("transport_types")
    .select("id, name, color, snap_to_roads")
    .eq("is_active", true)
    .order("id");
  if (error) return res.status(500).json({ error: "Could not load transport types" });
  res.json(data);
});

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.use("/api", (req, res) => res.status(404).json({ error: "API endpoint not found" }));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body must be 100kb or smaller" });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON request body" });
  }
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: "Photo must be 5 MB or smaller" });
  }
  if (err.name === "MulterError") {
    return res.status(400).json({ error: "Invalid photo upload" });
  }

  const status = Number(err.status || err.statusCode);
  if (status === 400 || status === 413) {
    return res.status(status).json({ error: "Invalid request" });
  }
  console.error("Unhandled API request error");
  return res.status(500).json({ error: "Internal server error" });
});

const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`Ruta PH API running on port ${port}`));
