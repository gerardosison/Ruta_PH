
import { Router } from "express";
import { GoogleGenAI } from "@google/genai";
import { supabase } from "../supabaseClient.js";
import { requireAuth } from "../middleware/auth.js";
import { isValidPhilippinesPoint } from "../lib/placeValidation.js";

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

// ---------- Gemini ----------

async function askGemini(origin, destination) {
  const prompt = `You help commuters in the Philippines travel using public vehicles.
Origin: ${origin}
Destination: ${destination}

You have no live transit data. Rely on your knowledge of Philippine public transport and clearly state uncertainty.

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
      "source": "ai_knowledge",
      "confidence": "high | medium | low"
    }
  ]
}
Rules:
- Never invent exact jeepney route codes, signboards or fares with false certainty. When unsure, use confidence "low" and say so in instructions.
- Set every step source to "ai_knowledge".`;

  const response = await generateWithRetry(prompt);

  const text = (response.text || "")
    .replace(/```json|```/g, "")
    .trim();

  return JSON.parse(text);
}

// ---------- POST /api/search ----------

router.post("/", requireAuth, async (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const originInput = typeof body.origin === "string" ? body.origin.trim() : "";
  const destinationInput = typeof body.destination === "string" ? body.destination.trim() : "";
  const originPointProvided = body.origin_point != null;
  const destinationPointProvided = body.destination_point != null;

  if (originPointProvided !== destinationPointProvided) {
    return res.status(400).json({ error: "Provide both origin and destination points" });
  }

  if (
    (originPointProvided && !isValidPhilippinesPoint(body.origin_point)) ||
    (destinationPointProvided && !isValidPhilippinesPoint(body.destination_point))
  ) {
    return res.status(400).json({
      error: "Place points need a valid Philippines location and a label of up to 200 characters",
    });
  }

  const originPoint = originPointProvided ? body.origin_point : null;
  const destinationPoint = destinationPointProvided ? body.destination_point : null;
  const origin = originPoint?.label.trim() || originInput;
  const destination = destinationPoint?.label.trim() || destinationInput;

  if (!origin || !destination) {
    return res.status(400).json({
      error: "Enter an origin and a destination",
    });
  }

  const pointKey = (point) => point
    ? `${point.lat.toFixed(3)},${point.lng.toFixed(3)}`
    : "";
  const origin_key = `${normalize(origin)}${originPoint ? `|${pointKey(originPoint)}` : ""}`;
  const destination_key = `${normalize(destination)}${destinationPoint ? `|${pointKey(destinationPoint)}` : ""}`;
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
    const cachedResult = { ...(cached.result || {}) };
    delete cachedResult.polyline;
    delete cachedResult.path_mode;
    return res.json({
      ...cachedResult,
      maps_used: false,
      steps: (cachedResult.steps || []).map((step) => ({
        ...step,
        source: "ai_knowledge",
      })),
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

  const dailyLimit = req.profile.ai_daily_limit ?? DAILY_LIMIT;
  if ((count || 0) >= dailyLimit) {
    await log(false, "rate_limited");

    return res.status(429).json({
      error: `You reached your limit of ${dailyLimit} AI suggestions for today. Try again tomorrow.`,
    });
  }

  try {
    // Transit suggestions use Gemini knowledge only; there is no live transit feed.
    const ai_result = await askGemini(
      originPoint ? `${origin} (${originPoint.lat}, ${originPoint.lng})` : origin,
      destinationPoint ? `${destination} (${destinationPoint.lat}, ${destinationPoint.lng})` : destination
    );

    const steps = (ai_result.steps || []).map((s, i) => ({
      step_order: i + 1,
      vehicle: s.vehicle,
      board_at: s.board_at || "Unknown",
      alight_at: s.alight_at || "Unknown",
      fare: s.fare ?? null,
      minutes: s.minutes ?? null,
      landmark: s.landmark || null,
      instructions: s.instructions || null,
      source: "ai_knowledge",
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
        ...(originPoint && destinationPoint ? {
          origin_lat: originPoint.lat,
          origin_lng: originPoint.lng,
          destination_lat: destinationPoint.lat,
          destination_lng: destinationPoint.lng,
        } : {}),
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
      maps_used: false,
      steps,
    };

    // 5. Cache it
    await supabase.from("ai_cache").upsert(
      {
        origin_key,
        destination_key,
        result,
        maps_data_used: false,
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
    console.error("Route generation failed");
    await log(false, "error");

    res.status(500).json({
      error: "Could not generate a route right now. Please try again.",
    });
  }
});

export default router;
