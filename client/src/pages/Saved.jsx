import { useEffect, useState } from "react";
import { api } from "../lib/api";
import RouteCard from "../components/RouteCard";
import { EmptyState, LoadingState } from "../components/StatusMessage";

export default function Saved() {
  const [routes, setRoutes] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api("/me/saved")
      .then((r) => { if (!cancelled) setRoutes(r); })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="page">
      <h2>Saved routes</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {!routes && !error && <LoadingState>Loading saved routes...</LoadingState>}
      {routes?.length === 0 && <EmptyState>You haven't saved any routes yet. Open a route and tap "Save route".</EmptyState>}
      {routes?.map((r) => <RouteCard key={r.id} route={r} />)}
    </div>
  );
}