import { useEffect, useState } from "react";
import MapView from "./MapView";
import { api } from "../lib/api";
import { verificationStatus } from "../lib/status";

export default function RouteResult({ route, polyline, mode }) {
  const [fetchedPath, setFetchedPath] = useState(null);

  useEffect(() => {
    if (polyline) return undefined;

    let cancelled = false;
    api(`/routes/${route.id}/path`)
      .then((path) => {
        if (!cancelled) {
          setFetchedPath({ routeId: route.id, ...path });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFetchedPath({
            routeId: route.id,
            polyline: null,
            mode: null,
            error: err.message,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [route.id, polyline]);

  const fetchedPathIsReady = fetchedPath?.routeId === route.id;
  const routePolyline =
    polyline || (fetchedPathIsReady ? fetchedPath.polyline : null);
  const routeMode = polyline
    ? mode
    : fetchedPathIsReady
      ? fetchedPath.mode
      : null;
  const loadingPath = !polyline && !fetchedPathIsReady;
  const status = verificationStatus(route);
  const caption = loadingPath
    ? "Loading map..."
    : routeMode === "transit"
      ? "Route line from Google Maps transit data."
      : routeMode === "drive"
        ? "Approximate road path between origin and destination. Google Maps has no transit data for this trip, so follow the steps below."
        : "Map shows origin and destination only.";

  return (
    <section>
      <span className={`badge ${route.source === "ai" ? "ai" : ""}`}>
        {route.source === "ai"
          ? "AI-suggested (unverified)"
          : "Community route"}
      </span>
      <span className={`badge status-${status.key}`}>{status.label}</span>

      <h2>{route.title}</h2>
      <p>
        {route.origin_name} → {route.destination_name}
      </p>
      <p>
        ₱{route.total_fare ?? "?"} · {route.total_minutes ?? "?"} min
      </p>

      <MapView
        key={`${route.id}-${routePolyline || "no-path"}`}
        origin={route.origin_name}
        destination={route.destination_name}
        polyline={routePolyline || undefined}
      />
      <p
        className={loadingPath ? "loading-state" : undefined}
        role={loadingPath ? "status" : undefined}
        aria-live={loadingPath ? "polite" : undefined}
      >
        {caption}
      </p>
      {fetchedPathIsReady && fetchedPath.error && (
        <p className="error" role="alert">{fetchedPath.error}</p>
      )}

      <h3>Steps</h3>
      <ol className="route-steps">
        {(route.route_steps || []).map((step) => (
          <li key={step.id || step.step_order}>
            <b>{step.transport_type?.name || step.vehicle || "Vehicle not set"}</b>
            : {step.board_at} → {step.alight_at}
            <br />
            <small>
              ₱{step.fare ?? "?"} · {step.minutes ?? "?"} min
            </small>
            {step.landmark && (
              <>
                <br />
                <small>Landmark: {step.landmark}</small>
              </>
            )}
            {step.instructions && (
              <>
                <br />
                <small>{step.instructions}</small>
              </>
            )}
            {route.source === "ai" && step.source && (
              <>
                <br />
                <small>
                  Source:{" "}
                  {step.source === "google_maps"
                    ? "Google Maps"
                    : "AI knowledge"}
                  {step.confidence && ` (${step.confidence} confidence)`}
                </small>
              </>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
