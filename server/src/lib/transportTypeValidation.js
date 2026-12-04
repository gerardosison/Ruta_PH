const TRANSPORT_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export function isValidTransportColor(value) {
  return typeof value === "string" && TRANSPORT_COLOR_PATTERN.test(value);
}
