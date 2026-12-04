import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { EmptyState, LoadingState } from "../../components/StatusMessage";
import { Flag, MessageSquare, Route, Star, Users } from "lucide-react";

const totalCards = [
  ["users", "Users", Users],
  ["routes", "Routes", Route],
  ["ratings", "Ratings", Star],
  ["comments", "Comments", MessageSquare],
  ["open_reports", "Open reports", Flag],
];

export default function AdminDashboard() {
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api("/admin/stats")
      .then((stats) => {
        if (!cancelled) setResult({ stats, error: "" });
      })
      .catch((error) => {
        if (!cancelled) setResult({ stats: null, error: error.message });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!result) return <LoadingState>Loading dashboard...</LoadingState>;
  if (result.error) return <p className="error" role="alert">{result.error}</p>;

  const { stats } = result;
  const days = stats.ai_usage.last_7_days || [];
  const maxDailyCount = Math.max(1, ...days.map((day) => day.count));

  return (
    <div>
      <div className="admin-stat-grid">
        {totalCards.map(([key, label, Icon]) => (
          <section className="card admin-stat-card" key={key}>
            <strong>{stats.totals[key]}</strong>
            <span>{label}</span>
            <span className="admin-stat-icon"><Icon size={18} strokeWidth={1.75} aria-hidden="true" /></span>
          </section>
        ))}
      </div>

      <div className="admin-panel-grid">
        <section className="card admin-panel">
          <h2>Routes</h2>
          <p>AI-suggested: {stats.routes_by_source.ai}</p>
          <p>Community: {stats.routes_by_source.community}</p>
          <p>Community-verified: {stats.community_verified_routes}</p>
        </section>

        <section className="card admin-panel">
          <h2>AI usage</h2>
          <p>Requests today: {stats.ai_usage.today}</p>
          <p>
            Cache hit rate: {(stats.ai_usage.cache_hit_rate * 100).toFixed(1)}%
          </p>
          <p>Errors (7 days): {stats.ai_usage.errors}</p>
          <p>Rate limited (7 days): {stats.ai_usage.rate_limited}</p>
        </section>
      </div>

      <section className="card admin-panel">
        <h2>AI requests, last 7 days</h2>
        {days.length === 0 ? <EmptyState>No AI requests in the last 7 days.</EmptyState> : days.map((day) => (
            <div className="admin-bar-row" key={day.date}>
              <span>{day.date}</span>
              <div className="admin-bar-track" role="img" aria-label={`${day.count} requests`}>
                <div
                  className="admin-bar"
                  style={{
                    width: `${(day.count / maxDailyCount) * 100}%`,
                  }}
                />
              </div>
              <strong>{day.count}</strong>
            </div>
          ))}
      </section>

      <section className="card admin-panel">
        <h2>Top destinations</h2>
        {stats.top_destinations.length === 0 ? (
          <EmptyState>No destinations recorded yet.</EmptyState>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Destination</th>
                  <th>Requests</th>
                </tr>
              </thead>
              <tbody>
                {stats.top_destinations.map((destination) => (
                  <tr key={destination.destination}>
                    <td>{destination.destination}</td>
                    <td>{destination.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
