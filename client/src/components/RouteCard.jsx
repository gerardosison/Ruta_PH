import { Link } from "react-router-dom";
import { Circle, MapPin, Star } from "lucide-react";
import { verificationStatus } from "../lib/status";

export default function RouteCard({ route: routeData }) {
  const status = verificationStatus(routeData);
  return (
    <Link to={`/routes/${routeData.id}`} className="card route-card">
      <div className="route-card-badges">
        <span className={`badge ${routeData.source === "ai" ? "ai" : ""}`}>
          {routeData.source === "ai" ? "AI-suggested (unverified)" : "Community route"}
        </span>
        <span className={`badge status-${status.key}`}>{status.label}</span>
      </div>
      <h3>{routeData.title}</h3>
      <p className="route-card-places">
        <Circle size={12} strokeWidth={1.75} aria-hidden="true" />
        <span>{routeData.origin_name}</span>
        <span aria-hidden="true">→</span>
        <MapPin size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>{routeData.destination_name}</span>
      </p>
      <div className="route-card-meta">
        <span><Star size={14} strokeWidth={1.75} aria-hidden="true" /> {routeData.rating_count ? Number(routeData.avg_rating).toFixed(1) : "No ratings"}</span>
        <i aria-hidden="true" />
        <span>₱{routeData.total_fare ?? "?"}</span>
        <i aria-hidden="true" />
        <span>{routeData.total_minutes ?? "?"} min</span>
        {routeData.source === "community" && <><i aria-hidden="true" /><span>by {routeData.author?.username || "Deleted user"}</span></>}
      </div>
    </Link>
  );
}
