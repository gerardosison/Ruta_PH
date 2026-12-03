import { useEffect, useState } from "react";
import { api } from "../lib/api";
import RouteCard from "../components/RouteCard";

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
      {error && <p className="error">{error}</p>}
      {!routes && !error && <p>Loading...</p>}
      {routes?.length === 0 && <p>You haven't saved any routes yet. Open a route and tap "Save route".</p>}
      {routes?.map((r) => <RouteCard key={r.id} route={r} />)}
    </div>
  );
}