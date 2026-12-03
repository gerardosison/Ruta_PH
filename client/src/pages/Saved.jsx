import { useEffect, useState } from "react";
import { Bookmark } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import PageHeader from "../components/PageHeader";
import RouteCard from "../components/RouteCard";

function SavedRouteSkeleton() {
  return <div className="route-card-skeleton" aria-hidden="true"><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div>;
}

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
    <div className="page list-page">
      <PageHeader title="Saved routes" subtitle="Your bookmarked routes, ready when you need them." />
      {error && <p className="error" role="alert">{error}</p>}
      {!routes && !error && <div className="route-card-list">{Array.from({ length: 3 }, (_, index) => <SavedRouteSkeleton key={index} />)}</div>}
      {routes?.length === 0 && (
        <div className="list-empty-state">
          <Bookmark size={24} strokeWidth={1.75} aria-hidden="true" />
          <h2>No saved routes yet</h2>
          <p>Save a route to keep it close for your next trip.</p>
          <Link className="btn" to="/routes">Browse routes</Link>
        </div>
      )}
      {routes?.length > 0 && <div className="route-card-list">{routes.map((route) => <RouteCard key={route.id} route={route} />)}</div>}
    </div>
  );
}
