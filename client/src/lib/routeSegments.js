import { decodePolyline } from "./polyline";
import { getTypeColor, isDotted } from "./transportColors";

export function getRouteStepId(routeId, step, index) {
  return String(step?.id ?? `${routeId || "route"}-step-${index + 1}`);
}

export function getStepTransportType(step, transportTypes = []) {
  const source = step?.transport_type || {};
  const name = source.name || step?.vehicle || "Vehicle not set";
  const match = transportTypes.find(
    (type) => type.name?.trim().toLowerCase() === name.trim().toLowerCase()
  );
  return {
    ...match,
    ...source,
    name,
    color: source.color || match?.color,
  };
}

export function buildRouteSegments(route, transportTypes = []) {
  const steps = Array.isArray(route?.route_steps) ? route.route_steps : [];
  return steps.flatMap((step, index) => {
    if (typeof step.line_polyline !== "string" || !step.line_polyline) return [];
    const points = decodePolyline(step.line_polyline);
    if (points.length < 2) return [];

    const transportType = getStepTransportType(step, transportTypes);
    const parsedOrder = Number(step.step_order);
    const order = Number.isFinite(parsedOrder) && parsedOrder > 0 ? parsedOrder : index + 1;
    return [{
      id: getRouteStepId(route.id, step, index),
      polyline: step.line_polyline,
      color: getTypeColor(transportType),
      dotted: isDotted(transportType),
      order,
      label: `${order}. ${transportType.name}`,
    }];
  });
}
