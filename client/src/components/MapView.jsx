import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { decodePolyline } from "../lib/polyline";
import { getTypeColor } from "../lib/transportColors";

const DEFAULT_PADDING = { top: 24, right: 24, bottom: 24, left: 24 };
const DEFAULT_CENTER = [14.5995, 120.9842];
const DEFAULT_ZOOM = 11;
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const EMPTY_SEGMENTS = [];

function validPoint(point) {
  if (point?.lat == null || point?.lng == null) return null;
  const lat = Number(point.lat);
  const lng = Number(point.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function markerIcon(letter) {
  return L.divIcon({
    className: "leaflet-div-icon map-pin-marker",
    html: `<span class="map-pin map-pin-${letter.toLowerCase()}">${letter}</span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function styleSegmentLayers(segmentLayers, activeSegmentId) {
  const hasActiveSegment = activeSegmentId != null;
  segmentLayers.forEach(({ id, casing, line, startMarker, endMarker }) => {
    const active = hasActiveSegment && String(id) === String(activeSegmentId);
    const dimmed = hasActiveSegment && !active;
    casing.setStyle({ weight: active ? 12 : 9, opacity: dimmed ? 0.35 : 1 });
    line?.setStyle({ weight: active ? 8 : 6, opacity: dimmed ? 0.3 : 1 });
    startMarker?.setOpacity(dimmed ? 0.45 : 1);
    endMarker?.setOpacity(dimmed ? 0.45 : 1);
    if (active) line?.bringToFront();
  });
}

export default function MapView({
  originPoint = null,
  destinationPoint = null,
  polyline = null,
  padding = DEFAULT_PADDING,
  className = "",
  editablePoints = null,
  onPointChange,
  pickMode = null,
  onMapClick,
  currentLocation = null,
  focusPoint = null,
  markerPoint = null,
  segments = EMPTY_SEGMENTS,
  activeSegmentId = null,
  onSegmentClick,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const segmentLayersRef = useRef([]);
  const onSegmentClickRef = useRef(onSegmentClick);
  const activeSegmentIdRef = useRef(activeSegmentId);
  const [tileError, setTileError] = useState(false);

  const originLat = originPoint?.lat;
  const originLng = originPoint?.lng;
  const destinationLat = destinationPoint?.lat;
  const destinationLng = destinationPoint?.lng;
  const currentLat = currentLocation?.lat;
  const currentLng = currentLocation?.lng;
  const currentAccuracy = currentLocation?.accuracy;
  const markerLat = markerPoint?.lat;
  const markerLng = markerPoint?.lng;
  const { top, right, bottom, left } = padding;
  const editableOrigin = Boolean(editablePoints?.origin && onPointChange);
  const editableDestination = Boolean(editablePoints?.destination && onPointChange);

  useEffect(() => {
    onSegmentClickRef.current = onSegmentClick;
  }, [onSegmentClick]);

  useEffect(() => {
    activeSegmentIdRef.current = activeSegmentId;
    styleSegmentLayers(segmentLayersRef.current, activeSegmentId);
  }, [activeSegmentId, segments]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const map = L.map(container, { zoomControl: false }).setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);
    L.control.zoom({ position: "bottomright" }).addTo(map);

    const tileLayer = L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: 'Map data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    const handleTileError = () => setTileError(true);
    const handleTileLoad = () => setTileError(false);
    tileLayer.on("tileerror", handleTileError);
    tileLayer.on("tileload", handleTileLoad);

    const resizeObserver = new ResizeObserver(() => map.invalidateSize());
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      tileLayer.off("tileerror", handleTileError);
      tileLayer.off("tileload", handleTileLoad);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      segmentLayersRef.current = [];
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    segmentLayersRef.current = [];
    const bounds = L.latLngBounds([]);
    const routePoints = decodePolyline(polyline);

    if (segments.length === 0 && routePoints.length > 1) {
      const rootStyles = getComputedStyle(document.documentElement);
      const casing = rootStyles.getPropertyValue("--map-route-casing").trim();
      const brand = rootStyles.getPropertyValue("--brand").trim();
      const lineOptions = {
        lineCap: "round",
        lineJoin: "round",
        dashArray: "1 12",
        interactive: false,
      };
      layerGroup.addLayer(L.polyline(routePoints, {
        ...lineOptions,
        color: casing,
        weight: 9,
      }));
      layerGroup.addLayer(L.polyline(routePoints, {
        ...lineOptions,
        color: brand,
        weight: 6,
      }));
      routePoints.forEach((point) => bounds.extend(point));
    }

    const rootStyles = getComputedStyle(document.documentElement);
    const casingColor = rootStyles.getPropertyValue("--map-route-casing").trim();
    const validSegments = segments.flatMap((segment) => {
      const points = decodePolyline(segment.polyline);
      return points.length > 1 ? [{ segment, points }] : [];
    });

    const drawnSegments = validSegments.map(({ segment, points }) => {
      const color = getTypeColor({ color: segment.color });
      const lineOptions = {
        lineCap: "round",
        lineJoin: "round",
        ...(segment.dotted ? { dashArray: "2 10" } : {}),
      };
      const casing = L.polyline(points, {
        ...lineOptions,
        color: casingColor,
        weight: 9,
        interactive: false,
      }).addTo(layerGroup);
      const segmentLayer = { id: segment.id, casing };
      segmentLayersRef.current.push(segmentLayer);
      bounds.extend(points);
      return { segment, points, color, lineOptions, segmentLayer };
    });

    drawnSegments.forEach(({ segment, points, color, lineOptions, segmentLayer }) => {
      const line = L.polyline(points, {
        ...lineOptions,
        color,
        weight: 6,
        interactive: true,
      }).addTo(layerGroup);
      line.bindTooltip(segment.label, {
        sticky: true,
        direction: "top",
        className: "map-segment-tooltip",
      });
      line.on("click", (event) => {
        L.DomEvent.stopPropagation(event.originalEvent);
        onSegmentClickRef.current?.(segment.id);
        line.openTooltip();
      });
      segmentLayer.line = line;

      const start = points[0];
      const startMarker = L.marker(start, {
        zIndexOffset: 400,
        title: `Step ${segment.order}: ${segment.label}`,
        icon: L.divIcon({
          className: "leaflet-div-icon map-segment-number-icon",
          html: `<span class="map-segment-number" style="--segment-color:${color}">${segment.order}</span>`,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        }),
      }).addTo(layerGroup);
      segmentLayer.startMarker = startMarker;
    });

    const lastSegment = drawnSegments[drawnSegments.length - 1];
    if (lastSegment) {
      const end = lastSegment.points[lastSegment.points.length - 1];
      const endMarker = L.marker(end, {
        zIndexOffset: 500,
        title: "End of route",
        icon: L.divIcon({
          className: "leaflet-div-icon map-segment-finish-icon",
          html: `<span class="map-segment-finish-flag" style="--segment-color:${getTypeColor({ color: lastSegment.segment.color })}" aria-hidden="true"></span>`,
          iconSize: [30, 34],
          iconAnchor: [8, 30],
        }),
      }).addTo(layerGroup);
      lastSegment.segmentLayer.endMarker = endMarker;
    }
    styleSegmentLayers(segmentLayersRef.current, activeSegmentIdRef.current);

    const places = [
      ["origin", "A", validPoint({ lat: originLat, lng: originLng }), editableOrigin],
      ["destination", "B", validPoint({ lat: destinationLat, lng: destinationLng }), editableDestination],
    ];
    places.forEach(([which, letter, point, editable]) => {
      if (!point) return;
      const location = [point.lat, point.lng];
      const marker = L.marker(location, {
        icon: markerIcon(letter),
        draggable: editable,
      });
      if (editable) {
        marker.on("dragend", () => {
          const moved = marker.getLatLng();
          onPointChange(which, { lat: moved.lat, lng: moved.lng });
        });
      }
      layerGroup.addLayer(marker);
      bounds.extend(location);
    });

    const singleMarker = validPoint({ lat: markerLat, lng: markerLng });
    if (singleMarker) {
      const location = [singleMarker.lat, singleMarker.lng];
      layerGroup.addLayer(L.marker(location, { icon: markerIcon("P") }));
      bounds.extend(location);
    }

    const userLocation = validPoint({ lat: currentLat, lng: currentLng });
    if (userLocation) {
      const rootStyles = getComputedStyle(document.documentElement);
      const locationColor = rootStyles.getPropertyValue("--location-blue").trim();
      const locationArea = rootStyles.getPropertyValue("--location-area").trim();
      const radius = Number.isFinite(Number(currentAccuracy))
        ? Math.max(1, Math.min(500, Number(currentAccuracy)))
        : 500;
      const location = [userLocation.lat, userLocation.lng];
      layerGroup.addLayer(L.circle(location, {
        radius,
        color: locationColor,
        fillColor: locationArea,
        fillOpacity: 1,
        opacity: 0.65,
        weight: 1,
        interactive: false,
      }));
      layerGroup.addLayer(L.circleMarker(location, {
        radius: 6,
        color: rootStyles.getPropertyValue("--map-pin-surface").trim(),
        fillColor: locationColor,
        fillOpacity: 1,
        weight: 2,
        interactive: false,
      }));
      bounds.extend(location);
    }

    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        paddingTopLeft: [left, top],
        paddingBottomRight: [right, bottom],
        maxZoom: 16,
      });
    } else {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    }

    const handleClick = pickMode && onMapClick
      ? (event) => onMapClick({ lat: event.latlng.lat, lng: event.latlng.lng })
      : null;
    if (handleClick) {
      map.on("click", handleClick);
      map.getContainer().style.cursor = "crosshair";
    }

    return () => {
      if (handleClick) map.off("click", handleClick);
      map.getContainer().style.cursor = "";
    };
  }, [
    polyline,
    originLat,
    originLng,
    destinationLat,
    destinationLng,
    currentLat,
    currentLng,
    currentAccuracy,
    markerLat,
    markerLng,
    top,
    right,
    bottom,
    left,
    editableOrigin,
    editableDestination,
    onPointChange,
    pickMode,
    onMapClick,
    segments,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    const point = validPoint(focusPoint);
    if (!map || !point) return;
    map.flyTo([point.lat, point.lng], Math.max(map.getZoom(), 15), { duration: 0.7 });
  }, [focusPoint]);

  return (
    <div className={`map-box${className ? ` ${className}` : ""}`}>
      <div ref={containerRef} className="leaflet-container" role="region" aria-label="Map" />
      {tileError && <p className="map-tile-notice" role="status">Map tiles could not be loaded.</p>}
    </div>
  );
}
