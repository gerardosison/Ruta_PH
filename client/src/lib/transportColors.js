export const DEFAULT_LINE_COLOR = "#6b7280";

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export function getTypeColor(type) {
  return typeof type?.color === "string" && HEX_COLOR_PATTERN.test(type.color)
    ? type.color
    : DEFAULT_LINE_COLOR;
}

export function isDotted(type) {
  return typeof type?.name === "string" && type.name.trim().toLowerCase() === "walk";
}

export function shouldSnapToRoads(type) {
  const name = typeof type?.name === "string" ? type.name.trim().toLowerCase() : "";
  if (["walk", "lrt/mrt", "ferry"].includes(name)) return false;
  return type?.snap_to_roads === true;
}
