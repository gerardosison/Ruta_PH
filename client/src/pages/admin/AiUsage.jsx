import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { EmptyState, LoadingState } from "../../components/StatusMessage";

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : "—";
}

export default function AdminAiUsage() {
  const [status, setStatus] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ limit: "100" });
    if (status) params.set("status", status);
    api(`/admin/ai-logs?${params.toString()}`)
      .then((logs) => {
        if (!cancelled) setResult({ status, logs, error: "" });
      })
      .catch((error) => {
        if (!cancelled) setResult({ status, logs: [], error: error.message });
      });

    return () => {
      cancelled = true;
    };
  }, [status]);

  const current = result?.status === status ? result : null;

  return (
    <section>
      <h2>AI usage</h2>
      <div className="row admin-toolbar">
        <label>
          Status{" "}
          <select
            aria-label="Filter AI logs by status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="ok">OK</option>
            <option value="error">Error</option>
            <option value="rate_limited">Rate limited</option>
          </select>
        </label>
      </div>
      {!current && <LoadingState>Loading AI logs...</LoadingState>}
      {current?.error && <p className="error" role="alert">{current.error}</p>}
      {current && !current.error && current.logs.length === 0 && (
        <EmptyState>No matching AI requests.</EmptyState>
      )}
      {current && !current.error && current.logs.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>User</th>
                <th>Origin</th>
                <th>Destination</th>
                <th>Cache hit</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {current.logs.map((log) => (
                <tr key={log.id}>
                  <td>{formatDate(log.created_at)}</td>
                  <td>{log.username || "Unknown"}</td>
                  <td>{log.origin}</td>
                  <td>{log.destination}</td>
                  <td>{log.cache_hit ? "Yes" : "No"}</td>
                  <td><span className={`badge ${log.status === "ok" ? "admin-status-active" : log.status === "error" ? "status-outdated" : "admin-status-warned"}`}>{log.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
