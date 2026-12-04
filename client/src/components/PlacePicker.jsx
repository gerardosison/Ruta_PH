import { useState } from "react";
import { LocateFixed, MapPin, Search, X } from "lucide-react";
import { api } from "../lib/api";

export default function PlacePicker({
  id,
  label,
  placeholder,
  point,
  onChange,
  onSelectCandidate,
  onPickMap,
  pickMode,
  onFocus,
  searchEnabled = true,
  onUseLocation,
  locationStatus = "",
  locationMessage = "",
  locationPrivacyNote = false,
  showLocationButton = false,
  showMapPicker = true,
}) {
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function searchPlaces() {
    const searchTerm = query.trim();
    if (searchTerm.length < 3 || loading) return;
    if (!searchEnabled) {
      setError("Sign in to search place candidates, or place a pin on the map.");
      return;
    }

    setLoading(true);
    setError("");
    setSearched(false);
    try {
      const results = await api(`/places/search?q=${encodeURIComponent(searchTerm)}`);
      setCandidates(results);
      setSearched(true);
    } catch (err) {
      setCandidates([]);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function choose(candidate) {
    const candidateLabel = candidate.name || candidate.display_name.split(",")[0];
    onChange({
      lat: candidate.lat,
      lng: candidate.lng,
      label: candidateLabel,
    });
    onSelectCandidate?.(candidate);
    setQuery("");
    setCandidates([]);
    setSearched(false);
    setError("");
  }

  function handleKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      searchPlaces();
    }
  }

  return (
    <div className="place-picker">
      <label className="place-picker-label" htmlFor={id}>{label}</label>
      <div className="place-picker-input-row">
        <input
          id={id}
          type="search"
          value={query}
          placeholder={placeholder}
          onChange={(event) => {
            setQuery(event.target.value);
            setCandidates([]);
            setSearched(false);
            setError("");
          }}
          onKeyDown={handleKeyDown}
          onFocus={onFocus}
          autoComplete="off"
          aria-autocomplete="none"
          aria-controls={`${id}-candidates`}
          aria-describedby={`${id}-help`}
        />
        <button
          type="button"
          className="place-search-button"
          aria-label={`Search ${label.toLowerCase()} places`}
          disabled={query.trim().length < 3 || loading}
          onClick={searchPlaces}
        >
          <Search size={17} strokeWidth={1.75} aria-hidden="true" />
        </button>
        {showLocationButton && (
          <button
            type="button"
            className="place-search-button place-location-button"
            aria-label="Use my location"
            title="Use my location"
            disabled={locationStatus === "asking"}
            onClick={onUseLocation}
          >
            <LocateFixed size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>
      <p className="sr-only" id={`${id}-help`}>Search starts only when you press Enter or the search button.</p>
      <div className="place-picker-actions">
        {showMapPicker && (
          <button
            type="button"
            className={`place-pick-map${pickMode ? " is-active" : ""}`}
            aria-pressed={Boolean(pickMode)}
            onClick={onPickMap}
          >
            <MapPin size={15} strokeWidth={1.75} aria-hidden="true" />
            {pickMode ? "Click the map to place pin" : "Pick on map"}
          </button>
        )}
        {point && (
          <span className="place-selected-chip">
            <span>{point.label}</span>
            <button
              type="button"
              aria-label={`Clear ${label.toLowerCase()} place`}
              onClick={() => onChange(null)}
            >
              <X size={14} strokeWidth={2} aria-hidden="true" />
            </button>
          </span>
        )}
      </div>
      {locationMessage && (
        <p className={`place-picker-message${locationStatus === "success" ? "" : " error"}`} role={locationStatus === "asking" || locationStatus === "success" ? "status" : "alert"}>
          {locationMessage}
        </p>
      )}
      {locationPrivacyNote && (
        <p className="place-picker-privacy-note">
          Your location is rounded to about 100 m and not saved to your profile. A route you search is saved with this rounded point and a general place name.
        </p>
      )}
      <div className="place-picker-results" id={`${id}-candidates`} aria-live="polite">
        {loading && <p className="place-picker-message" role="status">Searching places...</p>}
        {!loading && error && <p className="place-picker-message error" role="alert">{error}</p>}
        {!loading && !error && searched && candidates.length === 0 && (
          <p className="place-picker-message">No places found, try a fuller name</p>
        )}
        {!loading && candidates.length > 0 && (
          <ul className="place-candidate-list">
            {candidates.map((candidate) => (
              <li key={candidate.id}>
                <button type="button" className="place-candidate" onClick={() => choose(candidate)}>
                  <strong>{candidate.name}</strong>
                  <span>{candidate.display_name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
