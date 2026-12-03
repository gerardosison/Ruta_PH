import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { EmptyState, LoadingState } from "../../components/StatusMessage";

const statuses = ["open", "resolved", "dismissed"];

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : "—";
}

export default function AdminReports() {
  const [status, setStatus] = useState("open");
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [busyId, setBusyId] = useState("");
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api(`/admin/reports?status=${status}`)
      .then((reports) => {
        if (!cancelled) setResult({ status, version, reports, error: "" });
      })
      .catch((error) => {
        if (!cancelled) {
          setResult({ status, version, reports: [], error: error.message });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [status, version]);

  async function updateReport(report, nextStatus, action = "none") {
    const actionLabel =
      action === "hide"
        ? "resolve and hide the reported content"
        : nextStatus === "dismissed"
          ? "dismiss this report"
          : "resolve this report";
    if (!window.confirm(`Are you sure you want to ${actionLabel}?`)) return;

    setBusyId(report.id);
    setActionError("");
    try {
      await api(`/admin/reports/${report.id}`, {
        method: "PATCH",
        body: { status: nextStatus, action },
      });
      setVersion((current) => current + 1);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusyId("");
    }
  }

  const current =
    result?.status === status && result.version === version ? result : null;

  return (
    <section>
      <h2>Reports</h2>
      <div className="tabs" role="tablist" aria-label="Report status">
        {statuses.map((item) => (
          <button
            key={item}
            type="button"
            className={`tab${status === item ? " on" : ""}`}
            onClick={() => setStatus(item)}
            role="tab"
            aria-selected={status === item}
          >
            {item[0].toUpperCase() + item.slice(1)}
          </button>
        ))}
      </div>

      {actionError && <p className="error" role="alert">{actionError}</p>}
      {!current && <LoadingState>Loading reports...</LoadingState>}
      {current?.error && <p className="error" role="alert">{current.error}</p>}
      {current && !current.error && current.reports.length === 0 && (
        <EmptyState>No {status} reports.</EmptyState>
      )}
      {current?.reports.map((report) => {
        const route = report.target?.route;
        const comment = report.target?.comment;
        return (
          <article className="card admin-report" key={report.id}>
            <div className="admin-report-meta">
              <span>Reported by {report.reporter || "Unknown"}</span>
              <span>{formatDate(report.created_at)}</span>
            </div>
            <p><strong>Reason:</strong> {report.reason}</p>
            {route && (
              <p>
                Route: <Link to={`/routes/${route.id}`}>{route.title}</Link>
                {route.is_hidden ? " (hidden)" : ""}
              </p>
            )}
            {comment && (
              <div>
                <p><strong>Comment by {comment.author || "Unknown"}:</strong></p>
                <p className="admin-report-comment">{comment.body}</p>
                <Link to={`/routes/${comment.route_id}`}>View route</Link>
              </div>
            )}
            {!route && !comment && <p>Reported content is no longer available.</p>}
            {report.handled_by && <p>Handled by {report.handled_by}</p>}
            {status === "open" && (
              <div className="row">
                <button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={() => updateReport(report, "resolved")}
                >
                  Resolve
                </button>
                <button
                  type="button"
                  className="danger"
                  disabled={Boolean(busyId)}
                  onClick={() => updateReport(report, "resolved", "hide")}
                >
                  Resolve and hide content
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={Boolean(busyId)}
                  onClick={() => updateReport(report, "dismissed")}
                >
                  Dismiss
                </button>
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
