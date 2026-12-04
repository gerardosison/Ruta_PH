import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpDown,
  Circle,
  MapPin,
  Star,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import MapShell from "../components/MapShell";
import MapView from "../components/MapView";
import RouteResult from "../components/RouteResult";
import { EmptyState } from "../components/StatusMessage";
import { api } from "../lib/api";
import { verificationStatus } from "../lib/status";

const SECTIONS = [
  ["top_rated", "Top rated"],
  ["recently_verified", "Recently verified"],
  ["newest", "Newly posted"],
];
const DESKTOP_PADDING = { top: 24, right: 24, bottom: 24, left: 430 };
const COMPACT_PADDING = { top: 24, right: 24, bottom: 24, left: 24 };
const compactIconProps = { size: 16, strokeWidth: 1.75, "aria-hidden": true };

function RouteFeedRow({ route }) {
  const status = verificationStatus(route);
  return (
    <Link className="route-feed-row" to={`/routes/${route.id}`}>
      <strong>{route.title}</strong>
      <span className="route-feed-places">
        {route.origin_name} → {route.destination_name}
      </span>
      <span className="route-feed-meta">
        <span><Star {...compactIconProps} /> {route.rating_count ? Number(route.avg_rating).toFixed(1) : "No ratings"}</span>
        <span>₱{route.total_fare ?? "?"}</span>
        <span>{route.total_minutes ?? "?"} min</span>
        <span className={`badge status-${status.key}`}>{status.label}</span>
      </span>
    </Link>
  );
}

function FeedSkeleton() {
  return (
    <div className="feed-skeletons" aria-label="Loading routes" role="status">
      <span className="skeleton" />
      <span className="skeleton" />
      <span className="skeleton" />
    </div>
  );
}

export default function Search() {
  const { session, profile } = useAuth();
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [guestPrompt, setGuestPrompt] = useState(false);
  const [tab, setTab] = useState("home");
  const [feed, setFeed] = useState({ tab: null, data: null, error: "" });
  const [resolvedPath, setResolvedPath] = useState(null);
  const [desktopMap, setDesktopMap] = useState(() =>
    window.matchMedia("(min-width: 900px)").matches
  );
  const [sheetState, setSheetState] = useState("peek");

  const activeTab = session && tab === "following" ? "following" : "home";

  useEffect(() => {
    const media = window.matchMedia("(min-width: 900px)");
    const updateMapLayout = () => setDesktopMap(media.matches);
    media.addEventListener("change", updateMapLayout);
    return () => media.removeEventListener("change", updateMapLayout);
  }, []);

  useEffect(() => {
    let cancelled = false;
    api(`/feed/${activeTab}`)
      .then((data) => {
        if (!cancelled) setFeed({ tab: activeTab, data, error: "" });
      })
      .catch((err) => {
        if (!cancelled) setFeed({ tab: activeTab, data: null, error: err.message });
      });
    return () => { cancelled = true; };
  }, [activeTab, profile?.id]);

  async function searchRoutes() {
    setSheetState("half");
    setError("");
    setGuestPrompt(false);
    setResult(null);
    setResolvedPath(null);
    setBusy(true);
    try {
      setResult(await api("/search", { method: "POST", body: { origin, destination } }));
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  function submit(event) {
    event.preventDefault();
    if (!session) {
      setSheetState("half");
      setGuestPrompt(true);
      setError("");
      return;
    }
    searchRoutes();
  }

  function swapLocations() {
    setOrigin(destination);
    setDestination(origin);
    setGuestPrompt(false);
  }

  function backToDiscover() {
    setResult(null);
    setResolvedPath(null);
    setError("");
    setGuestPrompt(false);
  }

  const route = result && {
    id: result.route_id,
    source: "ai",
    title: result.title,
    origin_name: result.origin,
    destination_name: result.destination,
    total_fare: result.total_fare,
    total_minutes: result.total_minutes,
    verified_count: 0,
    outdated_count: 0,
    route_steps: result.steps.map((step) => ({
      ...step,
      transport_type: { name: step.vehicle },
    })),
  };

  const mapPolyline = result?.polyline ||
    (resolvedPath && resolvedPath.routeId === result?.route_id
      ? resolvedPath.polyline
      : null);
  const onPathResolved = useCallback((path) => setResolvedPath(path), []);
  const feedLoading = feed.tab !== activeTab;
  const feedEmpty = feed.data && SECTIONS.every(([key]) => feed.data[key].length === 0);
  const mapNode = useMemo(() => (
    <MapView
      origin={route?.origin_name || ""}
      destination={route?.destination_name || ""}
      polyline={mapPolyline || undefined}
      padding={desktopMap ? DESKTOP_PADDING : COMPACT_PADDING}
    />
  ), [route?.origin_name, route?.destination_name, mapPolyline, desktopMap]);

  const panel = (
    <div className="map-panel-content">
      {route ? (
        <>
          <button type="button" className="map-back-button" onClick={backToDiscover}>
            <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>Back</span>
          </button>
          {result.cached && <p className="cached-result">Cached result</p>}
          <p className="route-open-link">
            <Link to={`/routes/${result.route_id}`}>Open this route page</Link>
          </p>
          <RouteResult
            route={route}
            polyline={result.polyline}
            mode={result.polyline ? "transit" : null}
            showMap={false}
            onPathResolved={onPathResolved}
          />
        </>
      ) : (
        <>
          <section className="directions-card" aria-labelledby="directions-title">
            <div className="directions-heading">
              <span className="directions-mark"><MapPin size={18} strokeWidth={1.75} aria-hidden="true" /></span>
              <div>
                <h1 id="directions-title">Where to?</h1>
                <p>Find a way across the Philippines.</p>
              </div>
            </div>
            <form onSubmit={submit} aria-label="Find a public transport route">
              <div className="directions-fields">
                <label className="directions-field" htmlFor="map-origin">
                  <Circle size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span className="sr-only">From</span>
                  <input
                    id="map-origin"
                    placeholder="From (e.g. Lipa City Public Market)"
                    autoComplete="street-address"
                    value={origin}
                    onChange={(event) => setOrigin(event.target.value)}
                    onFocus={() => sheetState === "peek" && setSheetState("half")}
                    required
                  />
                </label>
                <label className="directions-field" htmlFor="map-destination">
                  <MapPin size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span className="sr-only">To</span>
                  <input
                    id="map-destination"
                    placeholder="To (e.g. SM Mall of Asia)"
                    value={destination}
                    onChange={(event) => setDestination(event.target.value)}
                    onFocus={() => sheetState === "peek" && setSheetState("half")}
                    required
                  />
                </label>
                <button
                  type="button"
                  className="swap-locations"
                  aria-label="Swap origin and destination"
                  onClick={swapLocations}
                >
                  <ArrowUpDown size={16} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
              <button type="submit" className="get-directions" disabled={busy}>
                {busy ? "Searching..." : "Get directions"}
              </button>
            </form>
            {guestPrompt && (
              <div className="guest-search-prompt" role="status">
                <strong>Log in to get AI suggestions</strong>
                <span>Sign in to search for public transport directions.</span>
                <div>
                  <Link className="btn" to="/login">Log in</Link>
                  <Link className="btn btn-secondary" to="/register">Register</Link>
                </div>
              </div>
            )}
          </section>

          {busy ? (
            <section className="discover-section" aria-label="Searching for routes">
              <FeedSkeleton />
            </section>
          ) : error ? (
            <div className="search-error-card" role="alert">
              <p>{error}</p>
              <button type="button" className="btn-secondary" onClick={searchRoutes}>Try again</button>
            </div>
          ) : (
            <section className="discover-section" aria-label="Discover routes">
              <div className="segmented discover-tabs" role="tablist" aria-label="Route feed">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "home"}
                  className={activeTab === "home" ? "segment-button on" : "segment-button"}
                  onClick={() => setTab("home")}
                >
                  Discover
                </button>
                {session && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "following"}
                    className={activeTab === "following" ? "segment-button on" : "segment-button"}
                    onClick={() => setTab("following")}
                  >
                    Following
                  </button>
                )}
              </div>
              {feedLoading && <FeedSkeleton />}
              {feed.error && !feedLoading && <p className="error" role="alert">{feed.error}</p>}
              {!feedLoading && feedEmpty && (
                <EmptyState>
                  {activeTab === "following"
                    ? <>Nothing here yet. <Link to="/people">Find commuters to follow</Link> and see their routes here.</>
                    : "No routes yet. Be the first to post one!"}
                </EmptyState>
              )}
              {!feedLoading && feed.data && !feedEmpty && SECTIONS.map(([key, title]) => (
                <section className="feed-group" key={key}>
                  <h2>{title}</h2>
                  {feed.data[key].length === 0
                    ? <p className="feed-nothing">Nothing yet.</p>
                    : feed.data[key].map((item) => <RouteFeedRow key={item.id} route={item} />)}
                </section>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );

  return <MapShell panel={panel} map={mapNode} sheetState={sheetState} onSheetStateChange={setSheetState} />;
}
