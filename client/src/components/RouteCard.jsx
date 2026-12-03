import { Link } from "react-router-dom";
import { verificationStatus } from "../lib/status";

export default function RouteCard({ route: r }) {
  const status = verificationStatus(r);
  return (
    <Link to={`/routes/${r.id}`} className="card">
      <span className={`badge ${r.source === "ai" ? "ai" : ""}`}>
        {r.source === "ai" ? "AI-suggested (unverified)" : "Community route"}
      </span>
      <span className={`badge status-${status.key}`}>{status.label}</span>
      <h3>{r.title}</h3>
      <p>{r.origin_name} → {r.destination_name}</p>
      <small>
        ★ {r.rating_count ? Number(r.avg_rating).toFixed(1) : "no ratings"} · ₱{r.total_fare ?? "?"} · {r.total_minutes ?? "?"} min
        {r.author?.username && ` · by ${r.author.username}`}
      </small>
    </Link>
  );
}