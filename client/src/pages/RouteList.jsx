import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { verificationStatus } from "../lib/status";

export default function RouteList() {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("new");
  const [routes, setRoutes] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(
    (query, s) =>
      api(`/routes?q=${encodeURIComponent(query)}&sort=${s}`)
        .then(setRoutes)
        .catch((e) => setError(e.message)),
    []
  );

  useEffect(() => { load("", "new"); }, [load]);

  return (
    <div className="page">
      <h2>Browse routes</h2>
      <form className="row" onSubmit={(e) => { e.preventDefault(); load(q, sort); }}>
        <input placeholder="Search by place or title" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={sort} onChange={(e) => { setSort(e.target.value); load(q, e.target.value); }}>
          <option value="new">Newest</option>
          <option value="top">Top rated</option>
        </select>
        <button>Search</button>
      </form>

      {error && <p className="error">{error}</p>}
      {!routes && !error && <p>Loading...</p>}
      {routes?.length === 0 && <p>No routes found yet.</p>}

      {routes?.map((r) => (
        <Link to={`/routes/${r.id}`} key={r.id} className="card">
          <span className={`badge ${r.source === "ai" ? "ai" : ""}`}>
            {r.source === "ai" ? "AI-suggested (unverified)" : "Community route"}
          </span>
          <span className={`badge status-${verificationStatus(r).key}`}>{verificationStatus(r).label}</span>
          <h3>{r.title}</h3>
          <p>{r.origin_name} → {r.destination_name}</p>
          <small>
            ★ {r.rating_count ? Number(r.avg_rating).toFixed(1) : "no ratings"} · ₱{r.total_fare ?? "?"} · {r.total_minutes ?? "?"} min
            {r.author?.username && ` · by ${r.author.username}`}
          </small>
        </Link>
      ))}
    </div>
  );
}