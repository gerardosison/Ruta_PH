/* global google */
import { useEffect, useRef, useState } from "react";

let mapsPromise;
const DEFAULT_PADDING = { top: 24, right: 24, bottom: 24, left: 24 };

function loadGoogleMaps() {
  if (window.google?.maps?.importLibrary) return Promise.resolve();
  if (!mapsPromise) {
    mapsPromise = new Promise((resolve, reject) => {
      window.__rutaMapsReady = resolve; // Google calls this when the API is ready
      const s = document.createElement("script");
      s.src =
        `https://maps.googleapis.com/maps/api/js?key=${import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY}` +
        `&v=weekly&loading=async&callback=__rutaMapsReady`;
      s.async = true;
      s.onerror = () => {
        mapsPromise = null;
        reject(new Error("Could not load Google Maps"));
      };
      document.head.appendChild(s);
    });
  }
  return mapsPromise;
}

export default function MapView({
  origin,
  destination,
  polyline,
  padding = DEFAULT_PADDING,
}) {
  const ref = useRef(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        await loadGoogleMaps();
        const { Map: GMap, Polyline } = await google.maps.importLibrary("maps");
        const { LatLngBounds } = await google.maps.importLibrary("core");
        const { AdvancedMarkerElement } = await google.maps.importLibrary("marker");
        const { Geocoder } = await google.maps.importLibrary("geocoding");
        const { encoding } = await google.maps.importLibrary("geometry");
        if (cancelled || !ref.current) return;
        const brandColor = getComputedStyle(document.documentElement)
          .getPropertyValue("--brand")
          .trim();
        const surfaceColor = getComputedStyle(document.documentElement)
          .getPropertyValue("--surface")
          .trim();

        const map = new GMap(ref.current, {
          center: { lat: 14.5995, lng: 120.9842 }, // Manila
          zoom: 11,
          mapId: "DEMO_MAP_ID",
          disableDefaultUI: true,
          zoomControl: true,
          zoomControlOptions: {
            position: google.maps.ControlPosition.RIGHT_BOTTOM,
          },
          gestureHandling: "greedy",
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });
        const bounds = new LatLngBounds();

        // Draw the Google Maps route line when we have one
        if (polyline) {
          const path = encoding.decodePath(polyline);
          new Polyline({
            path,
            map,
            strokeColor: surfaceColor,
            strokeWeight: 9,
            clickable: false,
            zIndex: 1,
          });
          new Polyline({
            path,
            map,
            strokeColor: brandColor,
            strokeWeight: 6,
            clickable: false,
            zIndex: 2,
          });
          path.forEach((p) => bounds.extend(p));
        }

        // Pin the origin and destination
        const geocoder = new Geocoder();
        for (const [label, place] of [["A", origin], ["B", destination]]) {
          if (!place) continue;
          try {
            const { results } = await geocoder.geocode({ address: `${place}, Philippines` });
            const loc = results[0]?.geometry.location;
            if (!loc) continue;
            const pin = document.createElement("div");
            pin.className = "map-marker";
            pin.textContent = label;
            new AdvancedMarkerElement({ map, position: loc, content: pin, title: place });
            bounds.extend(loc);
          } catch {
            /* skip a pin if the place can't be found */
          }
        }

        if (!bounds.isEmpty()) map.fitBounds(bounds, padding);
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    }

    init();
    return () => { cancelled = true; };
  }, [origin, destination, polyline, padding]);

  if (error) return <p className="error" role="alert">{error}</p>;
  return (
    <div
      ref={ref}
      className="map-box"
      role="region"
      aria-label={`Interactive map from ${origin} to ${destination}`}
    />
  );
}
