import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Copy, LocateFixed, MapPin, Navigation } from "lucide-react";
import MapShell from "../components/MapShell";
import MapView from "../components/MapView";
import PlacePicker from "../components/PlacePicker";
import { api } from "../lib/api";
import { getCurrentLocation, getLocationErrorMessage } from "../lib/geolocation";

export default function Locate() {
  const navigate = useNavigate();
  const selectionVersion = useRef(0);
  const [point, setPoint] = useState(null);
  const [place, setPlace] = useState(null);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [focusPoint, setFocusPoint] = useState(null);
  const [locationStatus, setLocationStatus] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  const [copyMessage, setCopyMessage] = useState("");

  function changePoint(nextPoint) {
    selectionVersion.current += 1;
    setPoint(nextPoint);
    setCurrentLocation(null);
    setCopyMessage("");
    if (!nextPoint) {
      setPlace(null);
      setFocusPoint(null);
      setLocationStatus("");
      setLocationMessage("");
      return;
    }
    setPlace({
      name: nextPoint.label,
      display_name: nextPoint.label,
      lat: nextPoint.lat,
      lng: nextPoint.lng,
    });
  }

  function chooseCandidate(candidate) {
    setPlace({
      ...candidate,
      label: candidate.name || candidate.display_name.split(",")[0],
    });
    setFocusPoint({ lat: candidate.lat, lng: candidate.lng });
    setLocationStatus("");
    setLocationMessage("");
    setCopyMessage("");
  }

  async function locateMe() {
    const requestId = ++selectionVersion.current;
    setLocationStatus("asking");
    setLocationMessage("Getting your location...");
    setCopyMessage("");
    try {
      const fix = await getCurrentLocation();
      if (selectionVersion.current !== requestId) return;
      setCurrentLocation(fix);
      setFocusPoint(fix);
      const fallbackLabel = "My current location";
      let locationPlace = {
        name: fallbackLabel,
        label: fallbackLabel,
        display_name: fallbackLabel,
        lat: fix.lat,
        lng: fix.lng,
      };
      setPoint({ lat: fix.lat, lng: fix.lng, label: fallbackLabel });
      setPlace(locationPlace);
      let reverseFailed = false;
      try {
        const reverse = await api(`/places/reverse?lat=${fix.lat.toFixed(3)}&lng=${fix.lng.toFixed(3)}`);
        if (reverse.label) {
          locationPlace = {
            ...locationPlace,
            name: reverse.label,
            label: reverse.label,
            display_name: reverse.display_name || reverse.label,
          };
        }
      } catch {
        if (selectionVersion.current !== requestId) return;
        reverseFailed = true;
      }
      if (selectionVersion.current !== requestId) return;
      setPoint({ lat: fix.lat, lng: fix.lng, label: locationPlace.label });
      setPlace(locationPlace);
      setLocationStatus("success");
      setLocationMessage(reverseFailed
        ? "Location found, but its general place name could not be loaded."
        : "Location found.");
    } catch (error) {
      if (selectionVersion.current !== requestId) return;
      setLocationStatus(error.code || "unavailable");
      setLocationMessage(getLocationErrorMessage(error));
    }
  }

  async function copyCoordinates() {
    if (!place) return;
    const coordinates = `${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}`;
    try {
      await navigator.clipboard.writeText(coordinates);
      setCopyMessage("Coordinates copied.");
    } catch {
      setCopyMessage("Could not copy coordinates. Check clipboard permissions.");
    }
  }

  const coordinates = place
    ? `${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}`
    : "";
  const map = (
    <MapView
      markerPoint={point}
      currentLocation={currentLocation}
      focusPoint={focusPoint}
    />
  );
  const panel = (
    <div className="map-panel-content locate-panel">
      <header className="locate-heading">
        <span className="directions-mark"><MapPin size={18} strokeWidth={1.75} aria-hidden="true" /></span>
        <div>
          <h1>Find a place</h1>
          <p>Search for a place and view it on the map. Nothing is saved.</p>
        </div>
      </header>
      <PlacePicker
        id="locate-place"
        label="Place"
        placeholder="Search a place (e.g. PITX)"
        point={point}
        onChange={changePoint}
        onSelectCandidate={chooseCandidate}
        showMapPicker={false}
      />
      <button type="button" className="btn-secondary locate-me-button" disabled={locationStatus === "asking"} onClick={locateMe}>
        <LocateFixed size={17} strokeWidth={1.75} aria-hidden="true" />
        {locationStatus === "asking" ? "Locating..." : "Locate me"}
      </button>
      {locationMessage && (
        <p className={`place-picker-message${locationStatus === "success" ? "" : " error"}`} role={locationStatus === "asking" || locationStatus === "success" ? "status" : "alert"}>
          {locationMessage}
        </p>
      )}
      {place && (
        <section className="locate-place-card" aria-label="Selected place">
          <h2>{place.name}</h2>
          <p className="locate-place-address">{place.display_name}</p>
          <p className="locate-place-coordinates">{coordinates}</p>
          <div className="locate-place-actions">
            <button type="button" className="btn-secondary" onClick={copyCoordinates}>
              <Copy size={16} strokeWidth={1.75} aria-hidden="true" />
              Copy coordinates
            </button>
            <a
              className="btn-secondary"
              href={`https://www.openstreetmap.org/?mlat=${place.lat.toFixed(5)}&mlon=${place.lng.toFixed(5)}#map=17/${place.lat.toFixed(5)}/${place.lng.toFixed(5)}`}
              target="_blank"
              rel="noreferrer"
            >
              Open in OpenStreetMap
            </a>
            <button
              type="button"
              className="btn"
              onClick={() => navigate("/", {
                state: {
                  destination: {
                    lat: place.lat,
                    lng: place.lng,
                    label: place.label || place.name,
                  },
                },
              })}
            >
              <Navigation size={16} strokeWidth={1.75} aria-hidden="true" />
              Directions to here
            </button>
          </div>
          {copyMessage && <p className="field-hint" role="status">{copyMessage}</p>}
        </section>
      )}
    </div>
  );

  return <MapShell panel={panel} map={map} panelLabel="Find a place" sheetState="half" />;
}
