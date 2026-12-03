import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search as SearchIcon, SlidersHorizontal, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/PageHeader";
import RouteCard from "../components/RouteCard";
import { api } from "../lib/api";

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

const SORT_OPTIONS = [
  ["new", "Newest"],
  ["top", "Top rated"],
  ["cheapest", "Cheapest"],
  ["fastest", "Fastest"],
];

function RouteSkeleton() {
  return <div className="route-card-skeleton" aria-hidden="true"><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div>;
}

export default function RouteList() {
  const { session } = useAuth();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);
  const [routes, setRoutes] = useState(null);
  const [loadedFilterKey, setLoadedFilterKey] = useState(null);
  const [error, setError] = useState("");
  const [transportTypes, setTransportTypes] = useState([]);
  const [transportError, setTransportError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterKey = JSON.stringify(appliedFilters);
  const routesLoading = loadedFilterKey !== filterKey && !error;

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
          setLoadedFilterKey(filterKey);
          setError("");
        }
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      });
    return () => { cancelled = true; };
  }, [appliedFilters, filterKey]);

  useEffect(() => {
    let cancelled = false;
    api("/transport-types")
      .then((types) => {
        if (!cancelled) {
          setTransportTypes(types);
          setTransportError("");
        }
      })
      .catch((requestError) => {
        if (!cancelled) setTransportError(requestError.message);
      });
    return () => { cancelled = true; };
  }, []);

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function applyFilters(event) {
    event.preventDefault();
    setAppliedFilters({ ...filters });
    setFiltersOpen(false);
  }

  function setQuickTransport(value) {
    const nextValue = appliedFilters.transport === value ? "" : value;
    setAppliedFilters((current) => ({ ...current, transport: nextValue }));
    setFilters((current) => ({ ...current, transport: nextValue }));
  }

  function removeFilter(key) {
    const resetValue = key === "sort" ? "new" : "";
    setAppliedFilters((current) => ({ ...current, [key]: resetValue }));
    setFilters((current) => ({ ...current, [key]: resetValue }));
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
  }

  const activeFilters = Object.entries(appliedFilters)
    .filter(([key, value]) => value !== "" && !(key === "sort" && value === "new"))
    .map(([key, value]) => {
      if (key === "transport") return [key, transportTypes.find((type) => String(type.id) === String(value))?.name || "Vehicle"];
      if (key === "source") return [key, value === "ai" ? "AI suggested" : "Community"];
      if (key === "status") return [key, value.charAt(0).toUpperCase() + value.slice(1)];
      if (key === "sort") return [key, SORT_OPTIONS.find(([sort]) => sort === value)?.[1] || value];
      if (key === "q") return [key, `Search: ${value}`];
      const labels = { max_fare: `Max ₱${value}`, max_minutes: `Up to ${value} min`, min_rating: `Rating ${value}+` };
      return [key, labels[key] || value];
    });

  return (
    <div className="page route-list-page">
      <PageHeader
        title="Browse routes"
        subtitle="Community-tested ways to get where you’re going."
        action={session && <Link className="btn" to="/routes/new">Post a route</Link>}
      />

      <div className="route-list-toolbar">
        <form className="route-search-bar" onSubmit={applyFilters} role="search">
          <SearchIcon size={18} strokeWidth={1.75} aria-hidden="true" />
          <input
            aria-label="Search routes"
            placeholder="Search by place or title"
            value={filters.q}
            onChange={(event) => updateFilter("q", event.target.value)}
          />
          <button type="submit" className="route-search-submit" aria-label="Search routes">
            <SearchIcon size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </form>

        <div className="route-filter-toolbar-row">
          <div className="route-quick-filters" aria-label="Filter by vehicle type">
            <button type="button" className={`chip${!appliedFilters.transport ? " on" : ""}`} aria-pressed={!appliedFilters.transport} onClick={() => setQuickTransport("")}>All</button>
            {transportTypes.map((type) => (
              <button
                type="button"
                className={`chip${String(appliedFilters.transport) === String(type.id) ? " on" : ""}`}
                aria-pressed={String(appliedFilters.transport) === String(type.id)}
                key={type.id}
                onClick={() => setQuickTransport(String(type.id))}
              >
                {type.name}
              </button>
            ))}
          </div>
          <button type="button" className="btn-secondary route-filter-trigger" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)}>
            <SlidersHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
            Filters
          </button>
        </div>

        {activeFilters.length > 0 && (
          <div className="active-filters" aria-label="Active filters">
            {activeFilters.map(([key, label]) => (
              <button type="button" className="active-filter-chip" key={key} onClick={() => removeFilter(key)} aria-label={`Remove ${label} filter`}>
                <span>{label}</span><X size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            ))}
            <button type="button" className="clear-filters" onClick={clearFilters}>Clear all</button>
          </div>
        )}

        {filtersOpen && (
          <div className="route-filter-backdrop" onClick={() => setFiltersOpen(false)}>
            <section className="route-filter-panel" aria-label="Route filters" onClick={(event) => event.stopPropagation()}>
              <div className="route-filter-panel-heading">
                <h2>Filters</h2>
                <button type="button" className="filter-close" aria-label="Close filters" onClick={() => setFiltersOpen(false)}><X size={18} strokeWidth={1.75} aria-hidden="true" /></button>
              </div>
              <form onSubmit={applyFilters}>
                <div className="route-filter-fields">
                  <label className="field">
                    <span>Source</span>
                    <select value={filters.source} onChange={(event) => updateFilter("source", event.target.value)}>
                      <option value="">All sources</option>
                      <option value="ai">AI suggested</option>
                      <option value="community">Community</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Verification</span>
                    <select value={filters.status} onChange={(event) => updateFilter("status", event.target.value)}>
                      <option value="">All statuses</option>
                      <option value="verified">Verified</option>
                      <option value="unverified">Unverified</option>
                      <option value="outdated">Outdated</option>
                    </select>
                  </label>
                  <label className="field"><span>Maximum fare</span><input type="number" min="0" placeholder="Any fare" value={filters.max_fare} onChange={(event) => updateFilter("max_fare", event.target.value)} /></label>
                  <label className="field"><span>Maximum minutes</span><input type="number" min="0" placeholder="Any duration" value={filters.max_minutes} onChange={(event) => updateFilter("max_minutes", event.target.value)} /></label>
                  <label className="field"><span>Minimum rating</span><input type="number" min="0" max="5" step="0.1" placeholder="Any rating" value={filters.min_rating} onChange={(event) => updateFilter("min_rating", event.target.value)} /></label>
                </div>
                <fieldset className="sort-fieldset">
                  <legend>Sort by</legend>
                  <div className="segmented route-sort-control" role="group" aria-label="Sort routes">
                    {SORT_OPTIONS.map(([value, label]) => (
                      <button type="button" key={value} aria-pressed={filters.sort === value} className={`segment-button${filters.sort === value ? " on" : ""}`} onClick={() => updateFilter("sort", value)}>{label}</button>
                    ))}
                  </div>
                </fieldset>
                <div className="route-filter-actions">
                  <button type="button" className="btn-ghost" onClick={clearFilters}>Clear all</button>
                  <button type="submit">Apply filters</button>
                </div>
              </form>
            </section>
          </div>
        )}
      </div>

      {transportError && <p className="error" role="alert">{transportError}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="route-card-list">
        {routesLoading && Array.from({ length: 4 }, (_, index) => <RouteSkeleton key={index} />)}
        {!routesLoading && routes?.length === 0 && (
          <div className="list-empty-state">
            <SearchIcon size={24} strokeWidth={1.75} aria-hidden="true" />
            <h2>No routes found</h2>
            <p>Try changing your search or removing a filter.</p>
          </div>
        )}
        {!routesLoading && routes?.map((route) => <RouteCard key={route.id} route={route} />)}
      </div>
    </div>
  );
}
