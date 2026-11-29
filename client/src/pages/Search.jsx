import { useState } from "react";
import { api } from "../lib/api";
import MapView from "../components/MapView";
import { Link } from "react-router-dom"

export default function Search() {
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setResult(null);
    setBusy(true);
    try {
      setResult(await api("/search", { method: "POST", body: { origin, destination } }));
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <div className="auth-box" style={{ maxWidth: 560 }}>
      <h2>Find a route</h2>
      <form onSubmit={submit}>
        <input placeholder="From (e.g. Lipa City Public Market)" value={origin} onChange={(e) => setOrigin(e.target.value)} required />
        <input placeholder="To (e.g. SM Mall of Asia)" value={destination} onChange={(e) => setDestination(e.target.value)} required />
        <button disabled={busy}>{busy ? "Searching..." : "Search"}</button>
      </form>
      {error && <p className="error">{error}</p>}
      {result && (
        <div style={{ marginTop: 16 }}>
          <strong>{result.label}</strong>{result.cached && " (cached)"}
          <p><Link to={`/routes/${result.route_id}`}>Open this route page</Link></p>
          <p>{result.title} · about ₱{result.total_fare} · {result.total_minutes} min</p>
        <MapView
            key={result.route_id}
            origin={result.origin}
            destination={result.destination}
            polyline={result.polyline}
            />
          <ol>
            {result.steps.map((s) => (
              <li key={s.step_order}>
                <b>{s.vehicle}</b>: {s.board_at} → {s.alight_at} (₱{s.fare}, {s.minutes} min)
                <br /><small>{s.instructions} [{s.source === "google_maps" ? "Google Maps" : "AI knowledge"}, {s.confidence} confidence]</small>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}