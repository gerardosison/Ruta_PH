
import { Router } from "express";
import { GoogleGenAI } from "@google/genai";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";
const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 10);

const FALLBACK_MODELS = (process.env.GEMINI_FALLBACK_MODELS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Retry when Gemini is busy, then fall back to other models
async function generateWithRetry(prompt) {
  let lastErr;

  for (const model of [MODEL, ...FALLBACK_MODELS]) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
          },
        });
      } catch (err) {
        lastErr = err;

        if (err.status === 503 || err.status === 500) {
          await sleep(1000 * 2 ** attempt);
          continue;
        }

        break;
      }
    }
  }

  throw lastErr;
}

const normalize = (s) =>
  s.trim().toLowerCase().replace(/\s+/g, " ");

// ---------- Google Maps (Routes API, transit) ----------

async function getMapsTransit(origin, destination) {
  const res = await fetch(
    "https://routes.googleapis.com/directions/v2:computeRoutes",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API_KEY,
        "X-Goog-FieldMask":
          "routes.duration,routes.polyline.encodedPolyline,routes.travelAdvisory.transitFare," +
          "routes.legs.steps.travelMode,routes.legs.steps.staticDuration," +
          "routes.legs.steps.navigationInstruction,routes.legs.steps.transitDetails",
      },
      body: JSON.stringify({
        origin: {
          address: `${origin}, Philippines`,
        },
        destination: {
          address: `${destination}, Philippines`,
        },
        travelMode: "TRANSIT",
        languageCode: "en",
        regionCode: "PH",
      }),
    }
  );

  if (!res.ok) {
    console.error("Maps error:", res.status, await res.text());
    return null;
  }

  const data = await res.json();
  const route = data.routes?.[0];

  if (!route) return null;

  const steps = (route.legs?.[0]?.steps || []).map((s) => ({
    mode: s.travelMode,
    instruction: s.navigationInstruction?.instructions || null,
    duration: s.staticDuration || null,
    line:
      s.transitDetails?.transitLine?.name ||
      s.transitDetails?.transitLine?.nameShort ||
      null,
    vehicle: s.transitDetails?.transitLine?.vehicle?.type || null,
    board:
      s.transitDetails?.stopDetails?.departureStop?.name || null,
    alight:
      s.transitDetails?.stopDetails?.arrivalStop?.name || null,
  }));

  return {
    duration: route.duration,
    fare: route.travelAdvisory?.transitFare || null,
    polyline: route.polyline?.encodedPolyline || null,
    steps,
  };
}

// ---------- Gemini ----------

async function askGemini(origin, destination, maps) {
  const mapsBlock = maps
    ? `Google Maps transit data (use it as the base, you may add local modes it misses):
${JSON.stringify({
  duration: maps.duration,
  fare: maps.fare,
  steps: maps.steps,
})}`
    : "No Google Maps transit data was available for this trip. Rely on your own knowledge.";

  const prompt = `You help commuters in the Philippines travel using public vehicles.
Origin: ${origin}
Destination: ${destination}

${mapsBlock}

Return ONLY JSON in this exact shape:
{
  "title": "short route title",
  "total_fare": number (estimated PHP),
  "total_minutes": number,
  "steps": [
    {
      "vehicle": "Jeepney | UV Express | Bus | Tricycle | LRT/MRT | Walk | P2P Bus | Ferry",
      "board_at": "where to board",
      "alight_at": "where to get off or transfer",
      "fare": number (estimated PHP),
      "minutes": number,
      "landmark": "a recognizable landmark near the boarding point or null",
      "instructions": "one or two plain sentences",
      "source": "google_maps | ai_knowledge",
      "confidence": "high | medium | low"
    }
  ]
}
Rules:
- Do not invent exact jeepney route codes, signboards or fares with false certainty. When unsure, use confidence "low" and say so in instructions.
- Use "google_maps" as the source only for steps taken from the Maps data above. Everything else is "ai_knowledge".`;

  const response = await generateWithRetry(prompt);

  const text = (response.text || "")
    .replace(/```json|```/g, "")
    .trim();

  return JSON.parse(text);
}

// ---------- POST /api/search ----------

router.post("/", requireAuth, async (req, res) => {
  const origin = (req.body.origin || "").trim();
  const destination = (req.body.destination || "").trim();

  if (!origin || !destination) {
    return res.status(400).json({
      error: "Enter an origin and a destination",
    });
  }

  const origin_key = normalize(origin);
  const destination_key = normalize(destination);
  const userId = req.user.id;

  const log = (cache_hit, status) =>
    supabase.from("ai_request_logs").insert({
      user_id: userId,
      origin,
      destination,
      cache_hit,
      status,
    });

  // 1. Cache first (cache hits do not use up the daily limit)
  const { data: cached } = await supabase
    .from("ai_cache")
    .select("result, expires_at")
    .eq("origin_key", origin_key)
    .eq("destination_key", destination_key)
    .maybeSingle();

  if (cached && new Date(cached.expires_at) > new Date()) {
    await log(true, "ok");

    return res.json({
      ...cached.result,
      cached: true,
    });
  }

  // 2. Daily limit
  const since = new Date(
    Date.now() - 24 * 60 * 60 * 1000
  ).toISOString();

  const { count } = await supabase
    .from("ai_request_logs")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("cache_hit", false)
    .eq("status", "ok")
    .gte("created_at", since);

  if ((count || 0) >= DAILY_LIMIT) {
    await log(false, "rate_limited");

    return res.status(429).json({
      error: `You reached your limit of ${DAILY_LIMIT} AI suggestions for today. Try again tomorrow.`,
    });
  }

  try {
    // 3. Maps, then Gemini
    const maps = await getMapsTransit(origin, destination);
    const ai_result = await askGemini(origin, destination, maps);

    // The code, not the AI, decides what may be labeled Google Maps
    const steps = (ai_result.steps || []).map((s, i) => ({
      step_order: i + 1,
      vehicle: s.vehicle,
      board_at: s.board_at || "Unknown",
      alight_at: s.alight_at || "Unknown",
      fare: s.fare ?? null,
      minutes: s.minutes ?? null,
      landmark: s.landmark || null,
      instructions: s.instructions || null,
      source:
        maps && s.source === "google_maps"
          ? "google_maps"
          : "ai_knowledge",
      confidence: ["high", "medium", "low"].includes(s.confidence)
        ? s.confidence
        : "low",
    }));

    if (steps.length === 0) {
      throw new Error("AI returned no steps");
    }

    // 4. Save as an AI route so the community can verify or correct it
    const { data: route, error: routeErr } = await supabase
      .from("routes")
      .insert({
        author_id: null,
        title: ai_result.title || `${origin} to ${destination}`,
        origin_name: origin,
        destination_name: destination,
        source: "ai",
        total_fare: ai_result.total_fare ?? null,
        total_minutes: ai_result.total_minutes ?? null,
      })
      .select()
      .single();

    if (routeErr) throw routeErr;

    const { data: types } = await supabase
      .from("transport_types")
      .select("id, name");

    const typeId = (name) =>
      types?.find(
        (t) =>
          t.name.toLowerCase() === (name || "").toLowerCase()
      )?.id ?? null;

    const { error: stepsErr } = await supabase
      .from("route_steps")
      .insert(
        steps.map((s) => ({
          route_id: route.id,
          step_order: s.step_order,
          transport_type_id: typeId(s.vehicle),
          board_at: s.board_at,
          alight_at: s.alight_at,
          fare: s.fare,
          minutes: s.minutes,
          landmark: s.landmark,
          instructions: s.instructions,
          source: s.source,
          confidence: s.confidence,
        }))
      );

    if (stepsErr) throw stepsErr;

    const result = {
      route_id: route.id,
      label: "AI-suggested (unverified)",
      title: route.title,
      origin,
      destination,
      total_fare: route.total_fare,
      total_minutes: route.total_minutes,
      maps_used: Boolean(maps),
      polyline: maps?.polyline || null,
      steps,
    };

    // 5. Cache it
    await supabase.from("ai_cache").upsert(
      {
        origin_key,
        destination_key,
        result,
        maps_data_used: Boolean(maps),
        created_at: new Date().toISOString(),
        expires_at: new Date(
          Date.now() + 30 * 24 * 60 * 60 * 1000
        ).toISOString(),
      },
      {
        onConflict: "origin_key,destination_key",
      }
    );

    await log(false, "ok");

    res.json({
      ...result,
      cached: false,
    });
  } catch (err) {
    console.error("Search failed:", err);

    await log(false, "error");

    res.status(500).json({
      error: "Could not generate a route right now. Please try again.",
    });
  }
});

export default router;
