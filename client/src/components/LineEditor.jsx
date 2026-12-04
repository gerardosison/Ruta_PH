import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ArrowDown, ArrowUp, MapPin, MousePointer2, Search, Trash2, Undo2, X } from "lucide-react";
import { api } from "../lib/api";
import { decodePolyline, encodePolyline, lengthMeters } from "../lib/polyline";
import { getTypeColor, isDotted, shouldSnapToRoads } from "../lib/transportColors";

const DEFAULT_CENTER = [14.5995, 120.9842];
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const MAX_POINTS = 25;

function isPhilippinesPoint(point) {
  return Boolean(
    Array.isArray(point) &&
    point.length === 2 &&
    Number.isFinite(point[0]) &&
    Number.isFinite(point[1]) &&
    point[0] >= 4 &&
    point[0] <= 21.5 &&
    point[1] >= 116 &&
    point[1] <= 127
  );
}

function readStepPoints(step) {
  if (Array.isArray(step?.line_points) && step.line_points.length >= 2) {
    const points = step.line_points.filter(isPhilippinesPoint);
    if (points.length <= MAX_POINTS) return points;
    return points.slice(0, MAX_POINTS);
  }

  const decoded = decodePolyline(step?.line_polyline);
  if (decoded.length <= MAX_POINTS) return decoded.filter(isPhilippinesPoint);
  return Array.from({ length: MAX_POINTS }, (_, index) => {
    const sourceIndex = Math.round((index * (decoded.length - 1)) / (MAX_POINTS - 1));
    return decoded[sourceIndex];
  }).filter(isPhilippinesPoint);
}

function savedLinePoints(step) {
  if (typeof step?.line_polyline === "string" && step.line_polyline) {
    return decodePolyline(step.line_polyline).filter(isPhilippinesPoint);
  }
  return Array.isArray(step?.line_points)
    ? step.line_points.filter(isPhilippinesPoint)
    : [];
}

function hasSavedLine(step) {
  return Boolean(step?.line_polyline || (Array.isArray(step?.line_points) && step.line_points.length));
}

function formatKm(meters) {
  return `${(meters / 1000).toFixed(1)} km`;
}

export default function LineEditor({
  step,
  stepIndex,
  allSteps,
  transportType,
  transportTypes = [],
  onSave,
  onClose,
}) {
  const [initialState] = useState(() => {
    const initialPoints = readStepPoints(step);
    const initialSnap = hasSavedLine(step)
      ? step.line_snapped === true
      : shouldSnapToRoads(transportType);
    return { points: initialPoints, snap: initialSnap };
  });

  const [points, setPoints] = useState(initialState.points);
  const [snapEnabled, setSnapEnabled] = useState(initialState.snap);
  const [tool, setTool] = useState(() =>
    typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches
      ? "move"
      : "draw"
  );
  const [undoStack, setUndoStack] = useState([]);
  const [pointMessage, setPointMessage] = useState("");
  const [snapError, setSnapError] = useState("");
  const [snapLoading, setSnapLoading] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchError, setSearchError] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [tileError, setTileError] = useState(false);
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef(null);
  const hasFitBoundsRef = useRef(false);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const keepEditingRef = useRef(null);
  const addPointRef = useRef(() => {});
  const drawModeRef = useRef(tool === "draw");
  const snapRequestInProgressRef = useRef(false);
  const isDirty =
    JSON.stringify(points) !== JSON.stringify(initialState.points) ||
    snapEnabled !== initialState.snap;

  const commitPoints = useCallback((nextPoints) => {
    if (snapRequestInProgressRef.current) return;
    if (nextPoints.length > MAX_POINTS) {
      setPointMessage(`A line can have at most ${MAX_POINTS} points.`);
      return;
    }
    if (nextPoints.some((point) => !isPhilippinesPoint(point))) {
      setPointMessage("Line points must be within the Philippines.");
      return;
    }
    setUndoStack((current) => [...current, points].slice(-MAX_POINTS));
    setPoints(nextPoints);
    setPointMessage("");
    setSnapError("");
  }, [points]);

  const addPoint = useCallback((point) => {
    if (snapRequestInProgressRef.current) return;
    if (!isPhilippinesPoint([point.lat, point.lng])) {
      setPointMessage("Line points must be within the Philippines.");
      return;
    }
    if (points.length >= MAX_POINTS) {
      setPointMessage(`A line can have at most ${MAX_POINTS} points.`);
      return;
    }
    commitPoints([...points, [point.lat, point.lng]]);
  }, [commitPoints, points]);

  const requestClose = useCallback(() => {
    if (snapRequestInProgressRef.current) return;
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => closeButtonRef.current?.focus());

    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, []);

  useEffect(() => {
    if (confirmDiscard) keepEditingRef.current?.focus();
  }, [confirmDiscard]);

  useEffect(() => {
    addPointRef.current = addPoint;
    drawModeRef.current = tool === "draw";
  }, [addPoint, tool]);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (confirmDiscard) {
        setConfirmDiscard(false);
      } else {
        requestClose();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [confirmDiscard, requestClose]);

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return undefined;

    const map = L.map(container, { zoomControl: false }).setView(DEFAULT_CENTER, 11);
    mapRef.current = map;
    layersRef.current = L.layerGroup().addTo(map);
    L.control.zoom({ position: "bottomright" }).addTo(map);

    const tileLayer = L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: 'Map data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    tileLayer.on("tileerror", () => setTileError(true));
    tileLayer.on("tileload", () => setTileError(false));

    const resizeObserver = typeof ResizeObserver === "function"
      ? new ResizeObserver(() => map.invalidateSize())
      : null;
    resizeObserver?.observe(container);

    return () => {
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tool === "draw") {
      map.dragging.disable();
      map.getContainer().style.cursor = "crosshair";
    } else {
      map.dragging.enable();
      map.getContainer().style.cursor = "";
    }
  }, [tool]);

  useEffect(() => {
    const map = mapRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return undefined;

    layers.clearLayers();
    const bounds = L.latLngBounds([]);
    const casingColor = getComputedStyle(document.documentElement)
      .getPropertyValue("--map-route-casing")
      .trim();

    const addLine = (linePoints, color, opacity, dotted) => {
      if (linePoints.length < 2) return;
      const style = {
        lineCap: "round",
        lineJoin: "round",
        interactive: false,
        ...(dotted ? { dashArray: "2 8" } : {}),
      };
      layers.addLayer(L.polyline(linePoints, {
        ...style,
        color: casingColor,
        weight: 10,
        opacity,
      }));
      layers.addLayer(L.polyline(linePoints, {
        ...style,
        color,
        weight: 6,
        opacity,
      }));
      linePoints.forEach((point) => bounds.extend(point));
    };

    allSteps.forEach((otherStep, index) => {
      if (index === stepIndex) return;
      const linePoints = savedLinePoints(otherStep);
      const otherType = transportTypes.find(
        (type) => String(type.id) === String(otherStep.transport_type_id)
      );
      addLine(linePoints, getTypeColor(otherType), 0.32, isDotted(otherType));
    });

    const currentColor = getTypeColor(transportType);
    addLine(points, currentColor, 1, isDotted(transportType));

    points.forEach(([lat, lng], index) => {
      const marker = L.marker([lat, lng], {
        draggable: !snapLoading,
        bubblingMouseEvents: false,
        title: `Line point ${index + 1}; drag to move`,
        icon: L.divIcon({
          className: "line-editor-marker-icon",
          html: `<span class="line-editor-point-marker" style="--line-editor-marker-color:${currentColor}">${index + 1}</span>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        }),
      });
      marker.on("dragend", (event) => {
        const moved = event.target.getLatLng();
        if (!isPhilippinesPoint([moved.lat, moved.lng])) {
          event.target.setLatLng(points[index]);
          setPointMessage("Line points must be within the Philippines.");
          return;
        }
        const nextPoints = points.map((point, pointIndex) =>
          pointIndex === index ? [moved.lat, moved.lng] : point
        );
        commitPoints(nextPoints);
      });
      layers.addLayer(marker);
      bounds.extend([lat, lng]);
    });

    if (!hasFitBoundsRef.current) {
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
        hasFitBoundsRef.current = true;
      } else {
        map.setView(DEFAULT_CENTER, 11);
      }
    }

    const handleMapClick = (event) => {
      if (drawModeRef.current) {
        addPointRef.current({ lat: event.latlng.lat, lng: event.latlng.lng });
      }
    };
    map.on("click", handleMapClick);
    return () => map.off("click", handleMapClick);
  }, [allSteps, commitPoints, points, snapLoading, stepIndex, transportType, transportTypes]);

  const previousStep = allSteps[stepIndex - 1];
  const previousPoints = previousStep ? savedLinePoints(previousStep) : [];
  const lineLength = lengthMeters(points);
  const hasLine = hasSavedLine(step);

  function startFromPrevious() {
    if (!previousPoints.length || points.length || points.length >= MAX_POINTS) return;
    commitPoints([[previousPoints[previousPoints.length - 1][0], previousPoints[previousPoints.length - 1][1]]]);
  }

  function undoLastPoint() {
    if (!undoStack.length) return;
    setPoints(undoStack[undoStack.length - 1]);
    setUndoStack((current) => current.slice(0, -1));
    setPointMessage("");
    setSnapError("");
  }

  function removePoint(index) {
    commitPoints(points.filter((_, pointIndex) => pointIndex !== index));
  }

  function movePoint(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= points.length) return;
    const next = [...points];
    [next[index], next[target]] = [next[target], next[index]];
    commitPoints(next);
  }

  async function searchPlaces(event) {
    event.preventDefault();
    const query = searchText.trim();
    if (query.length < 3 || searchLoading) return;

    setSearchLoading(true);
    setSearchError("");
    setSearchResults([]);
    try {
      const results = await api(`/places/search?q=${encodeURIComponent(query)}`);
      setSearchResults(results);
    } catch (error) {
      setSearchError(error.message);
    } finally {
      setSearchLoading(false);
    }
  }

  function selectPlace(place) {
    mapRef.current?.flyTo([place.lat, place.lng], Math.max(mapRef.current.getZoom(), 15), {
      duration: 0.7,
    });
    setSearchResults([]);
    setSearchText(place.name || place.display_name.split(",")[0]);
  }

  function saveStraightLine() {
    onSave({
      line_points: points,
      line_snapped: false,
      line_polyline: encodePolyline(points),
    });
  }

  async function snapAndSave() {
    if (snapRequestInProgressRef.current || points.length < 2) return;
    snapRequestInProgressRef.current = true;
    setSnapLoading(true);
    setSnapError("");
    try {
      const result = await api("/lines/snap", {
        method: "POST",
        body: { points: points.map(([lat, lng]) => ({ lat, lng })) },
      });
      onSave({
        line_points: points,
        line_snapped: true,
        line_polyline: result.polyline,
      });
    } catch (error) {
      setSnapError(error.message);
    } finally {
      snapRequestInProgressRef.current = false;
      setSnapLoading(false);
    }
  }

  function handleDone() {
    if (points.length < 2 || snapLoading) return;
    if (snapEnabled) {
      snapAndSave();
    } else {
      saveStraightLine();
    }
  }

  function removeLine() {
    onSave({ line_points: null, line_polyline: null, line_snapped: null });
  }

  function handleDialogKeyDown(event) {
    if (event.key !== "Tab") return;
    const focusable = [...dialogRef.current.querySelectorAll(
      'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])'
    )].filter((element) => element.getClientRects().length > 0);
    if (!focusable.length) {
      event.preventDefault();
      dialogRef.current.focus();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="line-editor-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <section
        ref={dialogRef}
        className="line-editor-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={confirmDiscard ? "line-editor-discard-title" : "line-editor-title"}
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
      >
        <header className="line-editor-header">
          <div>
            <p className="muted">Step {stepIndex + 1}</p>
            <h2 id="line-editor-title">Draw this step&apos;s line</h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="line-editor-icon-button"
            aria-label="Close line editor"
            disabled={snapLoading}
            onClick={requestClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        {confirmDiscard ? (
          <div className="line-editor-discard">
            <h3 id="line-editor-discard-title">Discard changes?</h3>
            <p>Your line edits will be lost.</p>
            <div className="line-editor-actions">
              <button
                ref={keepEditingRef}
                type="button"
                className="btn-secondary"
                onClick={() => setConfirmDiscard(false)}
              >
                Keep editing
              </button>
              <button type="button" className="danger" onClick={onClose}>Discard</button>
            </div>
          </div>
        ) : (
          <>
            <div className="line-editor-body">
              <div className="line-editor-map-column">
                <form className="line-editor-search" onSubmit={searchPlaces}>
                  <label className="sr-only" htmlFor="line-place-search">Find a place on the map</label>
                  <input
                    id="line-place-search"
                    type="search"
                    name="line-place-search"
                    autoComplete="off"
                    value={searchText}
                    placeholder="Find a place (search on submit)"
                    onChange={(event) => setSearchText(event.target.value)}
                  />
                  <button
                    type="submit"
                    className="line-editor-icon-button"
                    aria-label="Search places"
                    disabled={searchText.trim().length < 3 || searchLoading}
                  >
                    <Search size={18} aria-hidden="true" />
                  </button>
                </form>
                {searchLoading && <p className="line-editor-message" role="status">Searching places...</p>}
                {searchError && <p className="error line-editor-message" role="alert">{searchError}</p>}
                {searchResults.length > 0 && (
                  <ul className="line-editor-search-results" aria-label="Place search results">
                    {searchResults.slice(0, 5).map((place) => (
                      <li key={place.id}>
                        <button type="button" onClick={() => selectPlace(place)}>
                          <strong>{place.name}</strong>
                          <span>{place.display_name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="line-editor-map-tools" role="group" aria-label="Map interaction mode">
                  <button
                    type="button"
                    className={tool === "draw" ? "on" : ""}
                    aria-pressed={tool === "draw"}
                    disabled={snapLoading}
                    onClick={() => setTool("draw")}
                  >
                    <MapPin size={16} aria-hidden="true" /> Draw
                  </button>
                  <button
                    type="button"
                    className={tool === "move" ? "on" : ""}
                    aria-pressed={tool === "move"}
                    disabled={snapLoading}
                    onClick={() => setTool("move")}
                  >
                    <MousePointer2 size={16} aria-hidden="true" /> Move map
                  </button>
                  <span>{tool === "draw" ? "Tap or click map to add a point" : "Drag the map to move it"}</span>
                </div>
                <div className="line-editor-map-wrap">
                  <div ref={mapContainerRef} className="line-editor-map" role="region" aria-label="Map for drawing a route step line" />
                  {tileError && <p className="map-tile-notice" role="status">Map tiles could not be loaded.</p>}
                </div>
              </div>

              <aside className="line-editor-points-panel" aria-label="Line points and settings">
                <div className="line-editor-length" aria-live="polite">
                  <span>Line length</span>
                  <strong>{formatKm(lineLength)}</strong>
                  <small>{points.length} of {MAX_POINTS} points</small>
                </div>
                {pointMessage && <p className="error line-editor-message" role="alert">{pointMessage}</p>}
                {stepIndex > 0 && points.length === 0 && previousPoints.length > 0 && (
                  <button type="button" className="btn-secondary line-editor-start" onClick={startFromPrevious}>
                    Start from the end of the previous step
                  </button>
                )}
                <div className="line-editor-point-actions">
                  <button type="button" className="btn-secondary" disabled={!undoStack.length || snapLoading} onClick={undoLastPoint}>
                    <Undo2 size={16} aria-hidden="true" /> Undo last point
                  </button>
                  <button type="button" className="btn-secondary" disabled={!points.length || snapLoading} onClick={() => commitPoints([])}>
                    <Trash2 size={16} aria-hidden="true" /> Clear
                  </button>
                </div>
                <ol className="line-editor-point-list" aria-label="Editable line points">
                  {points.map(([lat, lng], index) => (
                    <li key={`${index}-${lat}-${lng}`}>
                      <span className="line-editor-point-number" style={{ "--line-editor-marker-color": getTypeColor(transportType) }}>
                        {index + 1}
                      </span>
                      <span className="line-editor-point-coordinates">
                        {lat.toFixed(5)}, {lng.toFixed(5)}
                      </span>
                      <div className="line-editor-point-actions-inline">
                        <button
                          type="button"
                          className="line-editor-icon-button"
                          aria-label={`Move point ${index + 1} up`}
                          disabled={index === 0 || snapLoading}
                          onClick={() => movePoint(index, -1)}
                        >
                          <ArrowUp size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="line-editor-icon-button"
                          aria-label={`Move point ${index + 1} down`}
                          disabled={index === points.length - 1 || snapLoading}
                          onClick={() => movePoint(index, 1)}
                        >
                          <ArrowDown size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="line-editor-icon-button line-editor-delete-point"
                          aria-label={`Delete point ${index + 1}`}
                          disabled={snapLoading}
                          onClick={() => removePoint(index)}
                        >
                          <X size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
                <label className="line-editor-snap-toggle check-row">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={snapEnabled}
                    disabled={snapLoading}
                    onChange={(event) => {
                      setSnapEnabled(event.target.checked);
                      setSnapError("");
                    }}
                  />
                  <span>Snap to roads</span>
                </label>
                <p className="line-editor-hint">
                  {snapEnabled
                    ? "The line preview stays straight until you press Done."
                    : "The saved line will connect your points with straight segments."}
                </p>
              </aside>
            </div>

            {snapError && (
              <div className="line-editor-snap-error" role="alert">
                <p>{snapError}</p>
                <div className="line-editor-actions">
                  <button type="button" className="btn-secondary" onClick={saveStraightLine} disabled={snapLoading}>
                    Keep straight line
                  </button>
                  <button type="button" className="btn" onClick={snapAndSave} disabled={snapLoading}>
                    {snapLoading ? "Snapping..." : "Try again"}
                  </button>
                </div>
              </div>
            )}

            <footer className="line-editor-footer">
              {points.length < 2 && (
                <p className="line-editor-hint" role="status">Add at least 2 points to save a line.</p>
              )}
              {hasLine && (
                <button type="button" className="btn-ghost line-editor-remove-line" onClick={removeLine} disabled={snapLoading}>
                  Remove line
                </button>
              )}
              <button type="button" className="btn-secondary" onClick={requestClose} disabled={snapLoading}>Cancel</button>
              {!snapError && (
                <button type="button" className="btn" onClick={handleDone} disabled={points.length < 2 || snapLoading}>
                  {snapLoading ? "Snapping..." : "Done"}
                </button>
              )}
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
