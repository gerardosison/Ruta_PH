function precisionFactor(precision) {
  if (!Number.isInteger(precision) || precision < 0 || precision > 10) {
    throw new RangeError("Polyline precision must be an integer from 0 to 10");
  }
  return 10 ** precision;
}

function decodeValue(encoded, state) {
  let value = 0;
  let shift = 0;

  while (true) {
    if (state.index >= encoded.length) {
      throw new Error("Invalid encoded polyline");
    }

    const byte = encoded.charCodeAt(state.index++) - 63;
    if (byte < 0 || byte > 63) throw new Error("Invalid encoded polyline");

    value += (byte % 32) * 2 ** shift;
    shift += 5;
    if (!Number.isSafeInteger(value) || shift > 50) {
      throw new Error("Invalid encoded polyline");
    }
    if (byte < 32) break;
  }

  const delta = value % 2 === 1 ? -Math.floor(value / 2) - 1 : value / 2;
  if (!Number.isSafeInteger(delta)) throw new Error("Invalid encoded polyline");
  return delta;
}

export function decodePolyline(encoded, precision = 5) {
  const factor = precisionFactor(precision);
  if (typeof encoded !== "string" || !encoded) {
    throw new TypeError("Encoded polyline must be a non-empty string");
  }

  const state = { index: 0 };
  let lat = 0;
  let lng = 0;
  const points = [];

  while (state.index < encoded.length) {
    lat += decodeValue(encoded, state);
    lng += decodeValue(encoded, state);
    if (!Number.isSafeInteger(lat) || !Number.isSafeInteger(lng)) {
      throw new Error("Invalid encoded polyline");
    }
    points.push([lat / factor, lng / factor]);
  }

  return points;
}

function encodeValue(delta) {
  let value = delta < 0 ? -delta * 2 - 1 : delta * 2;
  let encoded = "";

  while (value >= 32) {
    encoded += String.fromCharCode((32 | (value % 32)) + 63);
    value = Math.floor(value / 32);
  }
  return encoded + String.fromCharCode(value + 63);
}

export function encodePolyline(points, precision = 5) {
  const factor = precisionFactor(precision);
  if (!Array.isArray(points)) throw new TypeError("Polyline points must be an array");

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
      throw new TypeError("Polyline points must be [latitude, longitude] pairs");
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

    const toRadians = (degrees) => (degrees * Math.PI) / 180;
    const lat1 = toRadians(previous[0]);
    const lat2 = toRadians(current[0]);
    const deltaLat = lat2 - lat1;
    const deltaLng = toRadians(current[1] - previous[1]);
    const haversine =
      Math.sin(deltaLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
    distance += 2 * earthRadiusMeters * Math.asin(Math.sqrt(haversine));
  }

  return distance;
}
