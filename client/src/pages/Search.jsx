import { useState } from "react";
import { api } from "../lib/api";
import RouteResult from "../components/RouteResult";
import { Link } from "react-router-dom";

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

  return (
    <div className="auth-box search-box">
      <h2>Find a route</h2>
      <form onSubmit={submit} aria-label="Find a public transport route">
        <input aria-label="Origin" placeholder="From (e.g. Lipa City Public Market)" autoComplete="street-address" value={origin} onChange={(e) => setOrigin(e.target.value)} required />
        <input aria-label="Destination" placeholder="To (e.g. SM Mall of Asia)" value={destination} onChange={(e) => setDestination(e.target.value)} required />
        <button disabled={busy}>{busy ? "Searching..." : "Search"}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <div style={{ marginTop: 16 }}>
          {result.cached && <p><small>Cached result</small></p>}
          <p><Link to={`/routes/${result.route_id}`}>Open this route page</Link></p>
          <RouteResult
            route={route}
            polyline={result.polyline}
            mode={result.polyline ? "transit" : null}
          />
        </div>
      )}
    </div>
  );
}