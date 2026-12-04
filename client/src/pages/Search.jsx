import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpDown,
  Info,
  Star,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import MapShell from "../components/MapShell";
import MapView from "../components/MapView";
import PlacePicker from "../components/PlacePicker";
import RouteResult from "../components/RouteResult";
import { EmptyState } from "../components/StatusMessage";
import BrandLogo from "../components/BrandLogo";
import { api } from "../lib/api";
import { verificationStatus } from "../lib/status";
import { getCurrentLocation, getLocationErrorMessage } from "../lib/geolocation";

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
  const location = useLocation();
  const locationRequest = useRef(0);
  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(() => location.state?.destination || null);
  const [pickMode, setPickMode] = useState(null);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [focusPoint, setFocusPoint] = useState(null);
  const [locationStatus, setLocationStatus] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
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
  const [mobileViewport, setMobileViewport] = useState(() =>
    window.matchMedia("(max-width: 767px)").matches
  );
  const [sheetState, setSheetState] = useState("half");

  const activeTab = session && tab === "following" ? "following" : "home";

  const setOriginPoint = useCallback((point) => {
    locationRequest.current += 1;
    setOrigin(point);
    if (!point || (currentLocation && (point.lat !== currentLocation.lat || point.lng !== currentLocation.lng))) {
      setCurrentLocation(null);
      setLocationStatus("");
      setLocationMessage("");
    }
  }, [currentLocation]);

  async function locateOrigin() {
    if (!session) {
      setLocationStatus("unavailable");
      setLocationMessage("Log in to use your current location.");
      setGuestPrompt(true);
      return;
    }

    const requestId = ++locationRequest.current;
    setLocationStatus("asking");
    setLocationMessage("Getting your location...");
    try {
      const fix = await getCurrentLocation();
      if (locationRequest.current !== requestId) return;
      const point = { lat: fix.lat, lng: fix.lng, label: "My current location" };
      setCurrentLocation(fix);
      setOrigin(point);
      setPickMode(null);
      setFocusPoint(fix);
      setLocationMessage("Location found. Looking up a general place name...");

      try {
        const reverse = await api(`/places/reverse?lat=${fix.lat.toFixed(3)}&lng=${fix.lng.toFixed(3)}`);
        if (locationRequest.current !== requestId) return;
        if (reverse.label) {
          setOrigin((current) => current && current.lat === fix.lat && current.lng === fix.lng
            ? { ...current, label: reverse.label }
            : current);
        }
        setLocationStatus("success");
        setLocationMessage("Location found.");
      } catch {
        if (locationRequest.current !== requestId) return;
        setLocationStatus("success");
        setLocationMessage("Location set, but its general place name could not be loaded.");
      }
    } catch (locationError) {
      if (locationRequest.current !== requestId) return;
      setLocationStatus(locationError.code || "unavailable");
      setLocationMessage(getLocationErrorMessage(locationError));
    }
  }

  useEffect(() => {
    const media = window.matchMedia("(min-width: 900px)");
    const updateMapLayout = () => setDesktopMap(media.matches);
    media.addEventListener("change", updateMapLayout);
    return () => media.removeEventListener("change", updateMapLayout);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const updateViewport = (event) => setMobileViewport(event.matches);
    media.addEventListener("change", updateViewport);
    return () => media.removeEventListener("change", updateViewport);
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
      setResult(await api("/search", {
        method: "POST",
        body: {
          origin: origin.label,
          destination: destination.label,
          origin_point: origin,
          destination_point: destination,
        },
      }));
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
    locationRequest.current += 1;
    setLocationStatus("");
    setLocationMessage("");
    setOrigin(destination);
    setDestination(origin);
    setGuestPrompt(false);
  }

  const onPointChange = useCallback((which, point) => {
    const updatePoint = (current) => {
      if (!current) return current;
      const label = current.label.startsWith("Dropped pin (")
        ? `Dropped pin (${point.lat.toFixed(5)}, ${point.lng.toFixed(5)})`
        : current.label;
      return { ...current, ...point, label };
    };
    if (which === "origin") setOrigin(updatePoint);
    if (which === "destination") setDestination(updatePoint);
  }, []);

  const onMapClick = useCallback(({ lat, lng }) => {
    const point = {
      lat,
      lng,
      label: `Dropped pin (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
    };
    if (pickMode === "origin") setOriginPoint(point);
    if (pickMode === "destination") setDestination(point);
    setPickMode(null);
  }, [pickMode, setOriginPoint]);

  function backToDiscover() {
    setResult(null);
    setResolvedPath(null);
    setError("");
    setGuestPrompt(false);
  }

  const route = useMemo(() => result && ({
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
  }), [result]);

  const mapPolyline = result?.polyline ||
    (resolvedPath && resolvedPath.routeId === result?.route_id
      ? resolvedPath.polyline
      : null);
  const onPathResolved = useCallback((path) => setResolvedPath(path), []);
  const hasResult = Boolean(result);
  const feedLoading = feed.tab !== activeTab;
  const feedEmpty = feed.data && SECTIONS.every(([key]) => feed.data[key].length === 0);
  const routeOriginLat = route?.origin_lat;
  const routeOriginLng = route?.origin_lng;
  const routeDestinationLat = route?.destination_lat;
  const routeDestinationLng = route?.destination_lng;
  const resolvedOriginPoint = resolvedPath?.origin || origin;
  const resolvedDestinationPoint = resolvedPath?.destination || destination;
  const mapNode = useMemo(() => (
    <MapView
      originPoint={routeOriginLat != null && routeOriginLng != null
        ? { lat: routeOriginLat, lng: routeOriginLng }
        : resolvedOriginPoint}
      destinationPoint={routeDestinationLat != null && routeDestinationLng != null
        ? { lat: routeDestinationLat, lng: routeDestinationLng }
        : resolvedDestinationPoint}
      polyline={mapPolyline || undefined}
      padding={desktopMap ? DESKTOP_PADDING : COMPACT_PADDING}
      editablePoints={hasResult ? null : { origin: true, destination: true }}
      onPointChange={onPointChange}
      pickMode={hasResult ? null : pickMode}
      onMapClick={onMapClick}
      currentLocation={currentLocation}
      focusPoint={focusPoint}
    />
  ), [hasResult, routeOriginLat, routeOriginLng, routeDestinationLat, routeDestinationLng, resolvedOriginPoint, resolvedDestinationPoint, mapPolyline, desktopMap, onPointChange, pickMode, onMapClick, currentLocation, focusPoint]);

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
            showMap={false}
            onPathResolved={onPathResolved}
          />
        </>
      ) : (
        <>
          <section className="directions-card" aria-labelledby="directions-title">
            <div className="directions-heading">
              <span className="directions-mark"><BrandLogo /></span>
              <div>
                <h1 id="directions-title">Where to?</h1>
                <p className="directions-disclaimer-full">Suggestions are generated by AI (Gemini) from general knowledge of Philippine public transport. Place search and map data use OpenStreetMap (© OpenStreetMap contributors). Map lines are approximate road paths, not transit routes; community members verify routes.</p>
                <details className="directions-disclaimer-mobile">
                  <summary aria-label="About AI-generated suggestions"><Info size={15} strokeWidth={1.75} aria-hidden="true" /></summary>
                  <p>Suggestions are generated by AI (Gemini) from general knowledge of Philippine public transport. Place search and map data use OpenStreetMap (© OpenStreetMap contributors). Map lines are approximate road paths, not transit routes; community members verify routes.</p>
                </details>
              </div>
            </div>
            <form onSubmit={submit} aria-label="Find a public transport route">
              <div className="directions-fields">
                <PlacePicker
                  id="map-origin"
                  label="From"
                  placeholder={mobileViewport ? "Search a place" : "Search a place (e.g. PITX)"}
                  point={origin}
                  onChange={setOriginPoint}
                  onPickMap={() => setPickMode((current) => current === "origin" ? null : "origin")}
                  pickMode={pickMode === "origin"}
                  searchEnabled={Boolean(session)}
                  showLocationButton
                  onUseLocation={locateOrigin}
                  locationStatus={locationStatus}
                  locationMessage={locationMessage}
                  locationPrivacyNote={Boolean(currentLocation && origin?.lat === currentLocation.lat && origin?.lng === currentLocation.lng)}
                  onFocus={() => sheetState === "peek" && setSheetState("half")}
                />
                <PlacePicker
                  id="map-destination"
                  label="To"
                  placeholder="Search a place (e.g. SM Mall of Asia)"
                  point={destination}
                  onChange={setDestination}
                  onPickMap={() => setPickMode((current) => current === "destination" ? null : "destination")}
                  pickMode={pickMode === "destination"}
                  searchEnabled={Boolean(session)}
                  onFocus={() => sheetState === "peek" && setSheetState("half")}
                />
                <button
                  type="button"
                  className="swap-locations"
                  aria-label="Swap origin and destination"
                  onClick={swapLocations}
                >
                  <ArrowUpDown size={16} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
              {!origin || !destination ? (
                <p className="directions-hint">Choose or place both pins to get directions.</p>
              ) : null}
              <button type="submit" className="get-directions" disabled={busy || !origin || !destination}>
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
