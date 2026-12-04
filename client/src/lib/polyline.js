export function decodePolyline(str, precision = 5) {
  if (typeof str !== "string" || !str) return [];

  let index = 0;
  let lat = 0;
  let lng = 0;
  const out = [];
  const factor = 10 ** precision;

  while (index < str.length) {
    const deltas = [];
    for (let coordinate = 0; coordinate < 2; coordinate += 1) {
      let b;
      let shift = 0;
      let result = 0;
      do {
        if (index >= str.length) return out;
        b = str.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);

      const delta = (result & 1) ? ~(result >> 1) : (result >> 1);
      deltas.push(delta);
    }

    lat += deltas[0];
    lng += deltas[1];
    out.push([lat / factor, lng / factor]);
  }

  return out;
}

function encodeValue(delta) {
  let value = delta < 0 ? -delta * 2 - 1 : delta * 2;
  let encoded = "";
  while (value >= 0x20) {
    encoded += String.fromCharCode((0x20 | (value % 0x20)) + 63);
    value = Math.floor(value / 0x20);
  }
  return encoded + String.fromCharCode(value + 63);
}

export function encodePolyline(points, precision = 5) {
  if (!Array.isArray(points)) throw new TypeError("Polyline points must be an array");
  const factor = 10 ** precision;
  let previousLat = 0;
  let previousLng = 0;
  let encoded = "";

  for (const point of points) {
    if (
      !Array.isArray(point) ||
      point.length !== 2 ||
      !Number.isFinite(point[0]) ||
      !Number.isFinite(point[1])
    ) {
      throw new TypeError("Polyline points must be finite [latitude, longitude] pairs");
    }

    const lat = Math.round(point[0] * factor);
    const lng = Math.round(point[1] * factor);
    if (!Number.isSafeInteger(lat) || !Number.isSafeInteger(lng)) {
      throw new RangeError("Polyline coordinate is outside the supported range");
    }
    encoded += encodeValue(lat - previousLat);
    encoded += encodeValue(lng - previousLng);
    previousLat = lat;
    previousLng = lng;
  }

  return encoded;
}

export function lengthMeters(points) {
  if (!Array.isArray(points)) throw new TypeError("Polyline points must be an array");
  if (points.length < 2) return 0;

  const earthRadiusMeters = 6371008.8;
  let distance = 0;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    if (
      !Array.isArray(previous) ||
      previous.length !== 2 ||
      !Array.isArray(current) ||
      current.length !== 2 ||
      !previous.every(Number.isFinite) ||
      !current.every(Number.isFinite)
    ) {
      throw new TypeError("Polyline points must be finite [latitude, longitude] pairs");
    }

    const radians = (degrees) => (degrees * Math.PI) / 180;
    const deltaLat = radians(current[0] - previous[0]);
    const deltaLng = radians(current[1] - previous[1]);
    const latitudeOne = radians(previous[0]);
    const latitudeTwo = radians(current[0]);
    const haversine =
      Math.sin(deltaLat / 2) ** 2 +
      Math.cos(latitudeOne) * Math.cos(latitudeTwo) * Math.sin(deltaLng / 2) ** 2;
    distance += 2 * earthRadiusMeters * Math.asin(Math.sqrt(haversine));
  }
  return distance;
}

// Sanity: decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@") returns
// [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]].
