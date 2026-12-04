import { useMemo } from "react";
import { getStepTransportType } from "../lib/routeSegments";
import { getTypeColor, isDotted } from "../lib/transportColors";

export default function RouteLegend({ steps, transportTypes }) {
  const items = useMemo(() => {
    const byType = new Map();
    steps.forEach((step) => {
      const type = getStepTransportType(step, transportTypes);
      const key = String(step.transport_type_id ?? type.id ?? type.name).trim().toLowerCase();
      if (!byType.has(key)) {
        byType.set(key, {
          key,
          name: type.name,
          color: getTypeColor(type),
          dotted: isDotted(type),
        });
      }
    });
    return [...byType.values()];
  }, [steps, transportTypes]);

  if (!items.length) return null;

  return (
    <ul className="route-legend" aria-label="Vehicle types used in this route">
      {items.map((item) => (
        <li className="route-legend-item" key={item.key} style={{ "--vehicle-line-color": item.color }}>
          <span className={`route-legend-swatch${item.dotted ? " is-dotted" : ""}`} aria-hidden="true" />
          <span>{item.name}</span>
        </li>
      ))}
    </ul>
  );
}
