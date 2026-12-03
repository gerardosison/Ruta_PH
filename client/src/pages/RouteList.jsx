import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { verificationStatus } from "../lib/status";
import { EmptyState, LoadingState } from "../components/StatusMessage";

const EMPTY_FILTERS = {
  q: "",
  sort: "new",
  transport: "",
  source: "",
  status: "",
  max_fare: "",
  max_minutes: "",
  min_rating: "",
};

export default function RouteList() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);
  const [routes, setRoutes] = useState(null);
  const [error, setError] = useState("");
  const [transportTypes, setTransportTypes] = useState([]);
  const [transportError, setTransportError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    Object.entries(appliedFilters).forEach(([key, value]) => {
      if (value !== "") params.set(key, value);
    });

    api(`/routes?${params.toString()}`)
      .then((data) => {
        if (!cancelled) {
          setRoutes(data);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [appliedFilters]);

  useEffect(() => {
    let cancelled = false;
    api("/transport-types")
      .then((types) => {
        if (!cancelled) {
          setTransportTypes(types);
          setTransportError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setTransportError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function applyFilters(event) {
    event.preventDefault();
    setAppliedFilters({ ...filters });
  }

  return (
    <div className="page">
      <h2>Browse routes</h2>
      <details className="filter-disclosure" open>
        <summary>Filters</summary>
        <form onSubmit={applyFilters} className="route-filter-form">
        <div className="filters">
          <input
            aria-label="Search routes"
            placeholder="Search by place or title"
            value={filters.q}
            onChange={(event) => updateFilter("q", event.target.value)}
          />
          <select
            aria-label="Sort routes"
            value={filters.sort}
            onChange={(event) => updateFilter("sort", event.target.value)}
          >
            <option value="new">Newest</option>
            <option value="top">Top rated</option>
            <option value="cheapest">Cheapest</option>
            <option value="fastest">Fastest</option>
          </select>
          <select
            aria-label="Transport type"
            value={filters.transport}
            onChange={(event) => updateFilter("transport", event.target.value)}
          >
            <option value="">All transport types</option>
            {transportTypes.map((type) => (
              <option key={type.id} value={type.id}>{type.name}</option>
            ))}
          </select>
          <select
            aria-label="Route source"
            value={filters.source}
            onChange={(event) => updateFilter("source", event.target.value)}
          >
            <option value="">All sources</option>
            <option value="ai">AI suggested</option>
            <option value="community">Community</option>
          </select>
          <select
            aria-label="Verification status"
            value={filters.status}
            onChange={(event) => updateFilter("status", event.target.value)}
          >
            <option value="">All verification statuses</option>
            <option value="verified">Verified</option>
            <option value="unverified">Unverified</option>
            <option value="outdated">Outdated</option>
          </select>
          <input
            type="number"
            min="0"
            placeholder="Max fare (₱)"
            aria-label="Maximum fare"
            value={filters.max_fare}
            onChange={(event) => updateFilter("max_fare", event.target.value)}
          />
          <input
            type="number"
            min="0"
            placeholder="Max minutes"
            aria-label="Maximum minutes"
            value={filters.max_minutes}
            onChange={(event) => updateFilter("max_minutes", event.target.value)}
          />
          <input
            type="number"
            min="0"
            max="5"
            step="0.1"
            placeholder="Minimum rating"
            aria-label="Minimum rating"
            value={filters.min_rating}
            onChange={(event) => updateFilter("min_rating", event.target.value)}
          />
        </div>
        <button type="submit">Apply filters</button>
        </form>
      </details>

      {transportError && <p className="error" role="alert">{transportError}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {!routes && !error && <LoadingState>Loading routes...</LoadingState>}
      {routes?.length === 0 && <EmptyState>No routes found yet.</EmptyState>}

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