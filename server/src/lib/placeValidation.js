export function isWithinPhilippinesBounds(point) {
  return Boolean(
    point &&
    typeof point === "object" &&
    !Array.isArray(point) &&
    typeof point.lat === "number" &&
    Number.isFinite(point.lat) &&
    point.lat >= 4 &&
    point.lat <= 21.5 &&
    typeof point.lng === "number" &&
    Number.isFinite(point.lng) &&
    point.lng >= 116 &&
    point.lng <= 127
  );
}

export function isValidPhilippinesPoint(point) {
  return Boolean(
    isWithinPhilippinesBounds(point) &&
    typeof point.label === "string" &&
    point.label.trim().length > 0 &&
    point.label.length <= 200
  );
}
