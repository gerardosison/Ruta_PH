/* global google */
import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";

let mapsPromise;
const DEFAULT_PADDING = { top: 24, right: 24, bottom: 24, left: 24 };

function loadGoogleMaps() {
  if (window.google?.maps?.importLibrary) return Promise.resolve();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY;
  if (!apiKey) {
    return Promise.reject(new Error("Google Maps is not configured. Add VITE_GOOGLE_MAPS_BROWSER_KEY to client/.env and restart the client."));
  }
  if (!mapsPromise) {
    mapsPromise = new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        if (error) {
          mapsPromise = null;
          reject(error);
        } else {
          resolve();
        }
      };
      const timeoutId = window.setTimeout(() => {
        finish(new Error("Google Maps did not respond. Check the browser key, billing, enabled Maps JavaScript API, and localhost referrer restrictions."));
      }, 15000);

      window.__rutaMapsReady = () => finish(); // Google calls this when the API is ready
      window.gm_authFailure = () => {
        const message = "Google rejected the Maps browser key. Check its API restrictions, billing, and allowed localhost referrers.";
        finish(new Error(message));
        window.dispatchEvent(new CustomEvent("ruta-google-maps-auth-error", { detail: message }));
      };
      const s = document.createElement("script");
      s.src =
        `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}` +
        `&v=weekly&loading=async&callback=__rutaMapsReady`;
      s.async = true;
      s.onerror = () => {
        finish(new Error("Could not reach Google Maps. Check your internet connection and browser network restrictions."));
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
  const mapInstanceRef = useRef(null);
  const boundsRef = useRef(null);
  const paddingRef = useRef(padding);
  const [error, setError] = useState("");

  useEffect(() => {
    paddingRef.current = padding;
    if (mapInstanceRef.current && boundsRef.current && !boundsRef.current.isEmpty()) {
      mapInstanceRef.current.fitBounds(boundsRef.current, padding);
    }
  }, [padding]);

  useEffect(() => {
    let cancelled = false;
    const markerOverlays = [];
    const handleAuthFailure = (event) => {
      if (!cancelled) setError(event.detail);
    };
    window.addEventListener("ruta-google-maps-auth-error", handleAuthFailure);

    async function init() {
      try {
        await loadGoogleMaps();
        const { Map: GMap, Polyline } = await google.maps.importLibrary("maps");
        const { LatLngBounds, ColorScheme } = await google.maps.importLibrary("core");
        const { Geocoder } = await google.maps.importLibrary("geocoding");
        const { encoding } = await google.maps.importLibrary("geometry");
        if (cancelled || !ref.current) return;
        const darkMode = document.documentElement.dataset.theme === "dark";
        const brandColor = getComputedStyle(document.documentElement)
          .getPropertyValue("--brand")
          .trim();
        const casingColor = getComputedStyle(document.documentElement)
          .getPropertyValue("--map-route-casing")
          .trim();

        const map = new GMap(ref.current, {
          center: { lat: 14.5995, lng: 120.9842 }, // Manila
          zoom: 11,
          colorScheme: darkMode ? ColorScheme.DARK : ColorScheme.LIGHT,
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
        mapInstanceRef.current = map;
        const bounds = new LatLngBounds();

        // Draw the Google Maps route line when we have one
        if (polyline) {
          const path = encoding.decodePath(polyline);
          new Polyline({
            path,
            map,
            strokeColor: casingColor,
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
            if (cancelled) return;
            const loc = results[0]?.geometry.location;
            if (!loc) continue;
            const pin = document.createElement("div");
            pin.className = "map-marker";
            pin.textContent = label;
            pin.setAttribute("aria-label", `${label}: ${place}`);
            const overlay = new google.maps.OverlayView();
            overlay.onAdd = function onAdd() {
              const panes = this.getPanes();
              panes?.overlayMouseTarget.appendChild(pin);
            };
            overlay.draw = function draw() {
              const pixel = this.getProjection()?.fromLatLngToDivPixel(loc);
              if (!pixel) return;
              pin.style.position = "absolute";
              pin.style.left = `${pixel.x}px`;
              pin.style.top = `${pixel.y}px`;
            };
            overlay.onRemove = () => pin.remove();
            overlay.setMap(map);
            markerOverlays.push(overlay);
            bounds.extend(loc);
          } catch {
            /* skip a pin if the place can't be found */
          }
        }

        boundsRef.current = bounds;
        if (!bounds.isEmpty()) map.fitBounds(bounds, paddingRef.current);
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    }

    init();
    return () => {
      cancelled = true;
      window.removeEventListener("ruta-google-maps-auth-error", handleAuthFailure);
      markerOverlays.forEach((overlay) => overlay.setMap(null));
      mapInstanceRef.current = null;
      boundsRef.current = null;
    };
  }, [origin, destination, polyline]);

  return (
    <div
      ref={ref}
      className="map-box"
      role="region"
      aria-label={`Interactive map from ${origin} to ${destination}`}
    >
      {error && (
        <div className="map-load-error" role="alert">
          <div className="map-load-error-card">
            <span className="map-load-error-icon">
              <MapPin size={22} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <strong>Map unavailable</strong>
            <span>{error}</span>
          </div>
        </div>
      )}
    </div>
  );
}
