import { queuedExternalRequest } from "./externalRequest.js";

const DEFAULT_OSRM_URL = "https://router.project-osrm.org";

async function requestRoadRoute(points) {
  try {
    const coordinates = points
      .map((point) => `${Number(point.lng)},${Number(point.lat)}`)
      .join(";");
    const baseUrl = (process.env.OSRM_URL || DEFAULT_OSRM_URL).replace(/\/+$/, "");
    const url = `${baseUrl}/route/v1/driving/${coordinates}?overview=full&geometries=polyline`;
    const response = await queuedExternalRequest(url);
    if (!response.ok) return null;

    const data = await response.json();
    if (data.code !== "Ok") return null;
    return data.routes?.[0] || null;
  } catch {
    return null;
  }
}

function isValidRoadPoint(point) {
  return Boolean(
    point &&
    Number.isFinite(Number(point.lat)) &&
    Number.isFinite(Number(point.lng)) &&
    Number(point.lat) >= -90 &&
    Number(point.lat) <= 90 &&
    Number(point.lng) >= -180 &&
    Number(point.lng) <= 180
  );
}

export async function getRoadPath(origin, destination) {
  const points = [origin, destination];
  if (points.some((point) => !isValidRoadPoint(point))) return null;

  const route = await requestRoadRoute(points);
  if (
    typeof route?.geometry !== "string" ||
    !Number.isFinite(Number(route.distance)) ||
    !Number.isFinite(Number(route.duration))
  ) {
    return null;
  }
  return {
    polyline: route.geometry,
    distance_m: Number(route.distance),
    duration_s: Number(route.duration),
  };
}

export async function snapRoadPath(points) {
  if (
    !Array.isArray(points) ||
    points.length < 2 ||
    points.length > 25 ||
    points.some((point) => !isValidRoadPoint(point))
  ) {
    return null;
  }

  const route = await requestRoadRoute(points);
  if (
    typeof route?.geometry !== "string" ||
    !Number.isFinite(Number(route.distance)) ||
    Number(route.distance) < 0
  ) {
    return null;
  }
  return {
    polyline: route.geometry,
    distance_m: Number(route.distance),
  };
}
