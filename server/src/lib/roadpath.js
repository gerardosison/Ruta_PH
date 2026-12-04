const DEFAULT_OSRM_URL = "https://router.project-osrm.org";
const REQUEST_TIMEOUT_MS = 8000;

export async function getRoadPath(origin, destination) {
  let timeout;
  try {
    const points = [origin, destination];
    if (
      points.some((point) =>
        !point ||
        !Number.isFinite(Number(point.lat)) ||
        !Number.isFinite(Number(point.lng)) ||
        Number(point.lat) < -90 ||
        Number(point.lat) > 90 ||
        Number(point.lng) < -180 ||
        Number(point.lng) > 180
      )
    ) {
      return null;
    }

    const coordinates = points
      .map((point) => `${Number(point.lng)},${Number(point.lat)}`)
      .join(";");
    const baseUrl = (process.env.OSRM_URL || DEFAULT_OSRM_URL).replace(/\/+$/, "");
    const url = `${baseUrl}/route/v1/driving/${coordinates}?overview=full&geometries=polyline`;
    const contact = process.env.NOMINATIM_CONTACT?.trim() || "contact not provided";
    const controller = new AbortController();
    timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    const response = await fetch(url, {
      headers: {
        "User-Agent": `RutaPH/1.0 (${contact})`,
      },
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const data = await response.json();
    if (data.code !== "Ok") return null;
    const route = data.routes?.[0];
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
  } catch {
    return null;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
