import "dotenv/config";
import express from "express";
import cors from "cors";
import profileRoutes from "./routes/profile.js";
import searchRoutes from "./routes/search.js";
import routeRoutes from "./routes/routes.js";
import { supabase } from "./supabaseClient.js";
import communityRoutes from "./routes/community.js";
import socialRoutes from "./routes/social.js";

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/profiles", profileRoutes);

const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`Ruta PH API running on port ${port}`));

app.use("/api/search", searchRoutes);
app.use("/api/routes", routeRoutes);

app.get("/api/transport-types", async (req, res) => {
  const { data, error } = await supabase
    .from("transport_types").select("id, name").eq("is_active", true).order("id");
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.use("/api/routes", routeRoutes);
app.use("/api/routes", communityRoutes);
app.use("/api", socialRoutes);