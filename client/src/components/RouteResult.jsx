import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bus,
  CarFront,
  Footprints,
  Info,
  MapPin,
  TrainFront,
  Truck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { verificationStatus } from "../lib/status";
import { buildRouteSegments, getRouteStepId, getStepTransportType } from "../lib/routeSegments";
import { getTypeColor } from "../lib/transportColors";
import MapView from "./MapView";
import RouteLegend from "./RouteLegend";
import SaveButton from "./SaveButton";

const EMPTY_TRANSPORT_TYPES = [];

function durationLabel(value) {
  if (value == null || value === "") return "? min";
  const minutes = Number(value);
  if (!Number.isFinite(minutes) || minutes < 60) return `${value} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours} h ${remainder} min` : `${hours} h`;
}

function VehicleIcon({ vehicle }) {
  const name = vehicle.toLowerCase();
  const Icon = /walk|foot/.test(name)
    ? Footprints
    : /train|lrt|mrt|rail/.test(name)
      ? TrainFront
      : /truck|freight/.test(name)
        ? Truck
        : /bus|jeepney|uv express|p2p/.test(name)
          ? Bus
          : CarFront;
  return <Icon size={18} strokeWidth={1.75} aria-hidden="true" />;
}

function StepItem({ step, source, stepDomId, segmentId, active, color, onHover }) {
  const vehicle = step.transport_type?.name || step.vehicle || "Vehicle not set";
  const confidence = String(step.confidence || "").toLowerCase();
  return (
    <li
      id={stepDomId}
      tabIndex={0}
      className={`timeline-step${active ? " is-active" : ""}`}
      style={{ "--vehicle-line-color": color }}
      onMouseEnter={() => segmentId && onHover(segmentId, "hover")}
      onMouseLeave={() => segmentId && onHover(null, "hover")}
      onFocus={() => segmentId && onHover(segmentId, "focus")}
      onBlur={(event) => {
        if (segmentId && !event.currentTarget.contains(event.relatedTarget)) onHover(null, "focus");
      }}
    >
      <span className="timeline-icon"><VehicleIcon vehicle={vehicle} /></span>
      <div className="timeline-copy">
        <strong className="timeline-vehicle">
          <span className="timeline-vehicle-dot" aria-hidden="true" />
          {vehicle}
        </strong>
        <p className="timeline-stop">Board at {step.board_at || "—"}</p>
        <p className="timeline-stop">Get off at {step.alight_at || "—"}</p>
        <div className="step-chips">
          <span className="step-chip">₱{step.fare ?? "?"}</span>
          <span className="step-chip">{durationLabel(step.minutes)}</span>
        </div>
        {step.landmark && (
          <p className="step-detail landmark-detail">
            <MapPin size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{step.landmark}</span>
          </p>
        )}
        {step.instructions && <p className="step-detail">{step.instructions}</p>}
        <p className="step-source">
          {source === "ai" ? "AI knowledge" : "Community"}
          {source === "ai" && confidence && (
            <span className={`confidence-chip confidence-${confidence}`}>
              {confidence}
            </span>
          )}
        </p>
      </div>
    </li>
  );
}

export default function RouteResult({
  route,
  polyline,
  showMap = true,
  onPathResolved,
  canEdit = false,
  onDelete,
  activeSegmentId: controlledActiveSegmentId,
  onSegmentHover,
  onSegmentSelect,
}) {
  const { profile } = useAuth();
  const [fetchedPath, setFetchedPath] = useState(null);
  const [typeLookup, setTypeLookup] = useState(null);
  const [localHoveredSegmentId, setLocalHoveredSegmentId] = useState(null);
  const [localFocusedSegmentId, setLocalFocusedSegmentId] = useState(null);
  const [localSelectedSegmentId, setLocalSelectedSegmentId] = useState(null);
  const steps = route.route_steps || [];
  const needsTypeLookup = steps.some((step) => !step.transport_type?.color);

  useEffect(() => {
    let cancelled = false;
    api(`/routes/${route.id}/path`)
      .then((path) => {
        if (!cancelled) {
          const resolvedPath = { routeId: route.id, ...path };
          setFetchedPath(resolvedPath);
          onPathResolved?.(resolvedPath);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const resolvedPath = {
            routeId: route.id,
            polyline: null,
            origin: null,
            destination: null,
            error: err.message,
          };
          setFetchedPath(resolvedPath);
          onPathResolved?.(resolvedPath);
        }
      });

    return () => { cancelled = true; };
  }, [route.id, onPathResolved]);

  useEffect(() => {
    if (!needsTypeLookup) return undefined;
    let cancelled = false;
    api("/transport-types")
      .then((types) => {
        if (!cancelled) setTypeLookup({ routeId: route.id, types, error: "" });
      })
      .catch((error) => {
        if (!cancelled) setTypeLookup({ routeId: route.id, types: [], error: error.message });
      });

    return () => { cancelled = true; };
  }, [needsTypeLookup, route.id]);

  const lookup = typeLookup?.routeId === route.id ? typeLookup : null;
  const transportTypes = lookup?.types || EMPTY_TRANSPORT_TYPES;
  const segments = useMemo(
    () => buildRouteSegments(route, transportTypes),
    [route, transportTypes]
  );
  const localActiveSegmentId = localHoveredSegmentId ?? localFocusedSegmentId ?? localSelectedSegmentId;
  const activeSegmentId = controlledActiveSegmentId === undefined
    ? localActiveSegmentId
    : controlledActiveSegmentId;
  const handleSegmentHover = (id, source) => {
    if (onSegmentHover) onSegmentHover(id, source);
    else if (source === "focus") setLocalFocusedSegmentId(id);
    else setLocalHoveredSegmentId(id);
  };
  const handleSegmentSelect = (id) => {
    if (onSegmentSelect) onSegmentSelect(id);
    else setLocalSelectedSegmentId(id);
    const step = document.getElementById(`route-step-${id}`);
    if (step) {
      step.scrollIntoView?.({ behavior: "smooth", block: "center" });
      step.focus({ preventScroll: true });
    }
  };

  const fetchedPathIsReady = fetchedPath?.routeId === route.id;
  const routePolyline = fetchedPathIsReady
    ? fetchedPath.polyline ?? polyline ?? route.polyline ?? null
    : polyline ?? route.polyline ?? null;
  const originPoint = fetchedPathIsReady && fetchedPath.origin
    ? fetchedPath.origin
    : route.origin_lat != null && route.origin_lng != null
      ? { lat: route.origin_lat, lng: route.origin_lng }
      : null;
  const destinationPoint = fetchedPathIsReady && fetchedPath.destination
    ? fetchedPath.destination
    : route.destination_lat != null && route.destination_lng != null
      ? { lat: route.destination_lat, lng: route.destination_lng }
      : null;
  const loadingPath = !fetchedPathIsReady;
  const status = verificationStatus(route);
  const hasDrawnLines = segments.length > 0;
  const segmentIds = new Set(segments.map((segment) => segment.id));
  const hasStepsWithoutLines = steps.some(
    (step, index) => !segmentIds.has(getRouteStepId(route.id, step, index))
  );
  const caption = hasDrawnLines
    ? `Colored lines were drawn by the route's author. Follow the steps below.${hasStepsWithoutLines ? " Some steps have no drawn line yet." : ""}`
    : loadingPath
      ? "Locating places..."
      : routePolyline
        ? "Approximate road path from OpenStreetMap data. It is not a public-transport route: follow the steps below."
        : originPoint || destinationPoint
          ? "Pins show origin and destination only."
          : "Could not locate these places on the map.";

  return (
    <section className="route-result">
      <div className="route-badges">
        <span className={`badge ${route.source === "ai" ? "ai" : ""}`}>
          {route.source === "ai" ? "AI-suggested (unverified)" : "Community route"}
        </span>
        <span className={`badge status-${status.key}`}>{status.label}</span>
      </div>

      <h1 className="route-result-title">{route.title}</h1>
      <div className="route-summary">
        <strong>{durationLabel(route.total_minutes)}</strong>
        <span>₱{route.total_fare ?? "?"} · {steps.length} {steps.length === 1 ? "step" : "steps"}</span>
      </div>
      <p className="route-origin-destination">
        {route.origin_name} → {route.destination_name}
      </p>
      <div className="route-actions" aria-label="Route actions">
        <SaveButton routeId={route.id} />
        {route.source === "ai" && profile && (
          <Link className="route-action-ghost" to={`/routes/new?from=${route.id}`}>Correct this route</Link>
        )}
        {canEdit && route.source !== "ai" && (
          <Link className="route-action-ghost" to={`/routes/${route.id}/edit`}>Edit</Link>
        )}
        {canEdit && onDelete && (
          <button type="button" className="route-delete-action" onClick={onDelete}>Delete</button>
        )}
      </div>

      {showMap && (
        <>
          <MapView
            key={`${route.id}-${routePolyline || "no-path"}`}
            originPoint={originPoint}
            destinationPoint={destinationPoint}
            polyline={routePolyline}
            segments={segments}
            activeSegmentId={activeSegmentId}
            onSegmentClick={handleSegmentSelect}
          />
        </>
      )}
      <p className={`route-map-caption${loadingPath && !hasDrawnLines ? " is-loading" : ""}`} role={loadingPath && !hasDrawnLines ? "status" : undefined}>
        <Info size={15} strokeWidth={1.75} aria-hidden="true" />
        <span>{caption}</span>
      </p>
      <RouteLegend steps={steps} transportTypes={transportTypes} />
      {lookup?.error && (
        <p className="error route-legend-error" role="alert">
          Vehicle colors could not be loaded: {lookup.error}
        </p>
      )}
      {fetchedPathIsReady && fetchedPath.error && (
        <p className="error" role="alert">{fetchedPath.error}</p>
      )}

      <h2 className="route-steps-heading">Directions</h2>
      {loadingPath && steps.length === 0 ? (
        <div className="route-steps-skeleton" role="status" aria-label="Loading directions">
          <span className="skeleton" />
          <span className="skeleton" />
        </div>
      ) : steps.length ? (
        <ol className="route-timeline">
          {steps.map((step, index) => {
            const stepId = getRouteStepId(route.id, step, index);
            const type = getStepTransportType(step, transportTypes);
            return (
              <StepItem
                key={stepId}
                step={step}
                source={route.source}
                stepDomId={`route-step-${stepId}`}
                segmentId={segmentIds.has(stepId) ? stepId : null}
                active={activeSegmentId != null && String(activeSegmentId) === stepId}
                color={getTypeColor(type)}
                onHover={handleSegmentHover}
              />
            );
          })}
        </ol>
      ) : (
        <p className="route-no-steps">No step-by-step directions are available for this route.</p>
      )}
    </section>
  );
}
