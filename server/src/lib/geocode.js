import { supabase } from "../supabaseClient.js";
import { queuedExternalRequest } from "./externalRequest.js";

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const FAILURE_CACHE_MS = 60 * 60 * 1000;
const PLACE_SEARCH_CACHE_MS = 24 * 60 * 60 * 1000;
const REVERSE_CACHE_MS = 24 * 60 * 60 * 1000;
const REVERSE_NOMINATIM_URL = "https://nominatim.openstreetmap.org/reverse";
const memoryCache = new Map();
const placeSearchCache = new Map();
const reverseCache = new Map();
const pendingRequests = new Map();

const normalize = (text) => String(text || "").trim().toLowerCase().replace(/\s+/g, " ");

async function lookupPlace(query, key) {
  try {
    const { data: cached, error: cacheError } = await supabase
      .from("geocode_cache")
      .select("lat, lng, display_name")
      .eq("query_key", key)
      .maybeSingle();

    if (!cacheError && cached) {
      const lat = Number(cached.lat);
      const lng = Number(cached.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng) && cached.display_name) {
        const place = { lat, lng, display_name: cached.display_name };
        memoryCache.set(key, { value: place });
        return place;
      }
    }

    const params = new URLSearchParams({
      format: "jsonv2",
      limit: "1",
      countrycodes: "ph",
      q: query,
    });
    const response = await queuedExternalRequest(`${NOMINATIM_URL}?${params}`, {
      headers: { "Accept-Language": "en" },
    });
    if (!response.ok) return null;

    const results = await response.json();
    const result = Array.isArray(results) ? results[0] : null;
    const lat = Number(result?.lat);
    const lng = Number(result?.lon);
    if (
      !result ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      typeof result.display_name !== "string" ||
      !result.display_name.trim()
    ) return null;

    const place = { lat, lng, display_name: result.display_name };
    const { error: saveError } = await supabase
      .from("geocode_cache")
      .upsert(
        { query_key: key, lat, lng, display_name: place.display_name },
        { onConflict: "query_key" }
      );
    if (saveError) {
      console.error("Could not save successful place lookup to cache");
    }
    memoryCache.set(key, { value: place });
    return place;
  } catch {
    return null;
  }
}

// Geocoding is called only after an explicit route-path request; there is no autocomplete or as-you-type lookup.
export async function geocodePlace(text) {
  try {
    const query = normalize(text);
    if (!query) return null;
    const key = query;
    const cached = memoryCache.get(key);
    if (cached) {
      if (cached.expiresAt && cached.expiresAt <= Date.now()) {
        memoryCache.delete(key);
      } else {
        return cached.value;
      }
    }

    if (pendingRequests.has(key)) return await pendingRequests.get(key);

    const request = lookupPlace(query, key).then((place) => {
      if (!place) {
        memoryCache.set(key, { value: null, expiresAt: Date.now() + FAILURE_CACHE_MS });
      }
      return place;
    }).catch(() => {
      memoryCache.set(key, { value: null, expiresAt: Date.now() + FAILURE_CACHE_MS });
      return null;
    }).finally(() => {
      pendingRequests.delete(key);
    });

    pendingRequests.set(key, request);
    return await request;
  } catch {
    return null;
  }
}

// Candidate lookup is explicit-submit only; no autocomplete or as-you-type geocoding is used.
export async function searchPlaceCandidates(text) {
  try {
    const query = String(text || "").trim().replace(/\s+/g, " ");
    if (query.length < 3) return [];

    const key = normalize(query);
    const cached = placeSearchCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.candidates;
    if (cached) placeSearchCache.delete(key);

    const params = new URLSearchParams({
      format: "jsonv2",
      limit: "5",
      countrycodes: "ph",
      q: query,
    });
    const response = await queuedExternalRequest(`${NOMINATIM_URL}?${params}`, {
      headers: { "Accept-Language": "en" },
    });
    if (!response.ok) return [];

    const results = await response.json();
    if (!Array.isArray(results)) return [];

    const candidates = results.slice(0, 5).flatMap((result) => {
      const lat = Number(result?.lat);
      const lng = Number(result?.lon);
      const displayName = typeof result?.display_name === "string"
        ? result.display_name
        : "";
      if (
        !result?.osm_type ||
        result?.osm_id == null ||
        !displayName ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng)
      ) return [];

      return [{
        id: `${result.osm_type}_${result.osm_id}`,
        name: typeof result.name === "string" && result.name
          ? result.name
          : displayName.split(",")[0],
        display_name: displayName,
        lat,
        lng,
        category: String(result.category || result.class || result.type || ""),
      }];
    });

    placeSearchCache.set(key, {
      candidates,
      expiresAt: Date.now() + PLACE_SEARCH_CACHE_MS,
    });
    return candidates;
  } catch {
    return [];
  }
}

function reverseLabel(address) {
  const road = [
    address.road,
    address.pedestrian,
    address.footway,
    address.path,
    address.residential,
    address.highway,
  ].find((part) => typeof part === "string" && part.trim());
  const area = [
    address.suburb,
    address.neighbourhood,
    address.quarter,
    address.city_district,
    address.town,
    address.city,
    address.village,
    address.municipality,
  ].find((part) => typeof part === "string" && part.trim());
  const parts = [road, area]
    .filter(Boolean)
    .map((part) => part.trim().slice(0, 60));
  if (parts.length === 2) return `Near ${parts[0]}, ${parts[1]}`;
  if (parts.length === 1) return `Near ${parts[0]}`;
  return "My current location";
}

export async function reverseGeocodePlace(lat, lng) {
  const fallback = { label: "My current location" };
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fallback;

  const roundedLat = Number(lat.toFixed(3));
  const roundedLng = Number(lng.toFixed(3));
  const key = `${roundedLat.toFixed(3)},${roundedLng.toFixed(3)}`;
  const cached = reverseCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (cached) reverseCache.delete(key);

  try {
    const params = new URLSearchParams({
      format: "jsonv2",
      lat: String(roundedLat),
      lon: String(roundedLng),
      zoom: "17",
    });
    const response = await queuedExternalRequest(`${REVERSE_NOMINATIM_URL}?${params}`, {
      headers: { "Accept-Language": "en" },
    });
    if (!response.ok) {
      reverseCache.set(key, { value: fallback, expiresAt: Date.now() + REVERSE_CACHE_MS });
      return fallback;
    }

    const result = await response.json();
    const displayName = typeof result?.display_name === "string"
      ? result.display_name.trim()
      : "";
    const value = displayName
      ? { label: reverseLabel(result.address || {}), display_name: displayName }
      : fallback;
    reverseCache.set(key, { value, expiresAt: Date.now() + REVERSE_CACHE_MS });
    return value;
  } catch {
    reverseCache.set(key, { value: fallback, expiresAt: Date.now() + REVERSE_CACHE_MS });
    return fallback;
  }
}
