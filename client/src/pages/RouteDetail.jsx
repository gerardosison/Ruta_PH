import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api, apiUpload } from "../lib/api";
import MapShell from "../components/MapShell";
import MapView from "../components/MapView";
import RouteResult from "../components/RouteResult";
import Feedback from "../components/Feedback";
import ContributorBadge from "../components/ContributorBadge";
import { EmptyState } from "../components/StatusMessage";
import { buildRouteSegments } from "../lib/routeSegments";

const DESKTOP_PADDING = { top: 24, right: 24, bottom: 24, left: 430 };
const COMPACT_PADDING = { top: 24, right: 24, bottom: 24, left: 24 };

export default function RouteDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { profile } = useAuth();
  const [route, setRoute] = useState(null);
  const [error, setError] = useState("");
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [resolvedPath, setResolvedPath] = useState(null);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const [sheetState, setSheetState] = useState("half");
  const [hoveredSegmentId, setHoveredSegmentId] = useState(null);
  const [focusedSegmentId, setFocusedSegmentId] = useState(null);
  const [selectedSegmentId, setSelectedSegmentId] = useState(null);
  const [desktopMap, setDesktopMap] = useState(() =>
    window.matchMedia("(min-width: 900px)").matches
  );

  const segments = useMemo(() => buildRouteSegments(route), [route]);
  const candidateActiveSegmentId = hoveredSegmentId ?? focusedSegmentId ?? selectedSegmentId;
  const activeSegmentId = segments.some(
    (segment) => String(segment.id) === String(candidateActiveSegmentId)
  )
    ? candidateActiveSegmentId
    : null;
  const load = () => setVersion((current) => current + 1);

  useEffect(() => {
    let cancelled = false;
    api(`/routes/${id}`)
      .then((loadedRoute) => {
        if (!cancelled) {
          setRoute(loadedRoute);
          setResolvedPath(null);
          setError("");
        }
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      });
    return () => { cancelled = true; };
  }, [id, version]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 900px)");
    const updateMapLayout = () => setDesktopMap(media.matches);
    media.addEventListener("change", updateMapLayout);
    return () => media.removeEventListener("change", updateMapLayout);
  }, []);

  useEffect(() => {
    if (!lightboxPhoto) return undefined;
    function closeOnEscape(event) {
      if (event.key === "Escape") setLightboxPhoto(null);
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [lightboxPhoto]);

  async function upload(event) {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("photo", file);
      formData.append("caption", caption);
      await apiUpload(`/routes/${id}/photos`, formData);
      setFile(null);
      setCaption("");
      event.target.reset();
      load();
    } catch (uploadError) {
      setError(uploadError.message);
    }
    setBusy(false);
  }

  async function removePhoto(photoId) {
    if (!window.confirm("Delete this photo?")) return;
    try {
      await api(`/routes/photos/${photoId}`, { method: "DELETE" });
      load();
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  async function removeRoute() {
    if (!window.confirm("Delete this route for good?")) return;
    try {
      await api(`/routes/${id}`, { method: "DELETE" });
      nav("/routes");
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  const onPathResolved = useCallback((path) => setResolvedPath(path), []);
  const handleSegmentHover = useCallback((segmentId, source) => {
    if (source === "focus") setFocusedSegmentId(segmentId);
    else setHoveredSegmentId(segmentId);
  }, []);
  const selectSegment = useCallback((segmentId) => {
    setSelectedSegmentId(segmentId);
    const step = document.getElementById(`route-step-${segmentId}`);
    if (!step) return;
    step.scrollIntoView?.({ behavior: "smooth", block: "center" });
    step.focus({ preventScroll: true });
  }, []);
  const mapPolyline = route?.polyline || (
    resolvedPath && resolvedPath.routeId === route?.id ? resolvedPath.polyline : null
  );
  const map = (
    <MapView
      originPoint={route?.origin_lat != null && route?.origin_lng != null
        ? { lat: route.origin_lat, lng: route.origin_lng }
        : resolvedPath?.origin || null}
      destinationPoint={route?.destination_lat != null && route?.destination_lng != null
        ? { lat: route.destination_lat, lng: route.destination_lng }
        : resolvedPath?.destination || null}
      polyline={mapPolyline || undefined}
      padding={desktopMap ? DESKTOP_PADDING : COMPACT_PADDING}
      segments={segments}
      activeSegmentId={activeSegmentId}
      onSegmentClick={selectSegment}
    />
  );

  let panel;
  if (error && !route) {
    panel = <div className="route-panel-content"><p className="error" role="alert">{error}</p></div>;
  } else if (!route) {
    panel = (
      <div className="route-panel-content route-panel-skeleton" role="status" aria-label="Loading route">
        <span className="skeleton skeleton-badge" />
        <span className="skeleton skeleton-title" />
        <span className="skeleton skeleton-summary" />
        <span className="skeleton skeleton-step" />
        <span className="skeleton skeleton-step" />
      </div>
    );
  } else {
    const canEdit = profile && (profile.role === "admin" || route.author_id === profile.id);
    const photos = route.route_photos || [];

    panel = (
      <div className="route-panel-content">
        {error && <p className="error" role="alert">{error}</p>}
        <RouteResult
          route={route}
          polyline={route.polyline || mapPolyline}
          showMap={false}
          canEdit={Boolean(canEdit)}
          onDelete={removeRoute}
          onPathResolved={onPathResolved}
          activeSegmentId={activeSegmentId}
          onSegmentHover={handleSegmentHover}
          onSegmentSelect={selectSegment}
        />
        {route.author?.username ? (
          <p className="route-author">Posted by <Link to={profile ? `/u/${encodeURIComponent(route.author.username)}` : `/login?redirect=${encodeURIComponent(`/u/${route.author.username}`)}`}>{route.author.username}</Link> <ContributorBadge level={route.author.contributor_level} size="sm" /></p>
        ) : route.source === "community" ? <p className="route-author">Posted by Deleted user</p> : null}
        {route.notes && <p className="route-notes">{route.notes}</p>}

        <section className="route-photos" aria-labelledby="photos-heading">
          <div className="route-section-heading">
            <h2 id="photos-heading">Photos</h2>
            {photos.length > 0 && <span>{photos.length}</span>}
          </div>
          {photos.length === 0 ? <EmptyState>No photos yet.</EmptyState> : (
            <div className="photo-grid">
              {photos.map((photo) => (
                <figure key={photo.id}>
                  <button
                    type="button"
                    className="photo-open-button"
                    aria-label={`Open photo${photo.caption ? `: ${photo.caption}` : ""}`}
                    onClick={() => setLightboxPhoto(photo)}
                  >
                    <img src={photo.image_url} alt={photo.caption || "Route photo"} />
                  </button>
                  {photo.caption && <figcaption>{photo.caption}</figcaption>}
                  {profile && (profile.role === "admin" || photo.uploader_id === profile.id) && (
                    <button type="button" className="feedback-action" onClick={() => removePhoto(photo.id)}>Delete photo</button>
                  )}
                </figure>
              ))}
            </div>
          )}

          {profile ? (
            <form onSubmit={upload} className="upload-form" aria-label="Add a route photo">
              <input
                aria-label="Choose a route photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => setFile(event.target.files[0])}
              />
              <input
                aria-label="Photo caption"
                placeholder="Caption (landmark, terminal, boarding point)"
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
              />
              <button type="submit" disabled={busy || !file}>
                {busy ? "Uploading..." : "Add photo"}
              </button>
            </form>
          ) : (
            <p className="feedback-login"><Link to="/login">Log in</Link> to add photos.</p>
          )}
        </section>

        <Feedback route={route} onChange={load} />
      </div>
    );
  }

  return (
    <>
      <MapShell panelLabel="Route details, photos and feedback" panel={panel} map={map} sheetState={sheetState} onSheetStateChange={setSheetState} />
      {lightboxPhoto && (
        <div
          className="photo-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPhoto.caption || "Route photo"}
          onClick={(event) => {
            if (event.target === event.currentTarget) setLightboxPhoto(null);
          }}
        >
          <button type="button" className="lightbox-close" aria-label="Close photo" onClick={() => setLightboxPhoto(null)}>
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <figure>
            <img src={lightboxPhoto.image_url} alt={lightboxPhoto.caption || "Route photo"} />
            {lightboxPhoto.caption && <figcaption>{lightboxPhoto.caption}</figcaption>}
          </figure>
        </div>
      )}
    </>
  );
}
