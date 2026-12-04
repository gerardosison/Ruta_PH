import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { EmptyState, LoadingState } from "../../components/StatusMessage";
import Avatar from "../../components/Avatar";
import ContributorBadge from "../../components/ContributorBadge";
import ConfirmDialog from "../../components/ConfirmDialog";
import { Bell, Bot, LockKeyhole, LockKeyholeOpen } from "lucide-react";

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : "Until lifted";
}

const OVERRIDE_LABELS = {
  automatic: "Automatic",
  contributor: "Contributor",
  trusted: "Trusted commuter",
  master: "Route Master",
  none: "No badge",
};

export default function AdminUsers() {
  const { profile } = useAuth();
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [busyId, setBusyId] = useState("");
  const [actionError, setActionError] = useState("");
  const [pendingOverride, setPendingOverride] = useState(null);
  const [overrideError, setOverrideError] = useState("");

  const requestKey = `${appliedQuery}|${version}`;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (appliedQuery) params.set("q", appliedQuery);
    const queryString = params.toString();
    api(`/admin/users${queryString ? `?${queryString}` : ""}`)
      .then((users) => {
        if (!cancelled) setResult({ requestKey, users, error: "" });
      })
      .catch((error) => {
        if (!cancelled) setResult({ requestKey, users: [], error: error.message });
      });

    return () => {
      cancelled = true;
    };
  }, [appliedQuery, version, requestKey]);

  async function runAction(user, request) {
    setBusyId(user.id);
    setActionError("");
    try {
      await request();
      setVersion((current) => current + 1);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusyId("");
    }
  }

  function warn(user) {
    if (!window.confirm(`Add a warning for ${user.username}?`)) return;
    runAction(user, () =>
      api(`/admin/users/${user.id}/warn`, { method: "POST" })
    );
  }

  function suspend(user) {
    const input = window.prompt(
      "Enter suspension days, or type 'until lifted'.",
      "7"
    );
    if (input === null) return;
    const trimmed = input.trim().toLowerCase();
    let days = null;
    if (trimmed !== "until lifted") {
      if (!/^[1-9]\d*$/.test(trimmed) || !Number.isSafeInteger(Number(trimmed))) {
        setActionError("Enter a positive number of days or 'until lifted'.");
        return;
      }
      days = Number(trimmed);
    }
    const duration = days === null ? "until lifted" : `for ${days} days`;
    if (!window.confirm(`Suspend ${user.username} ${duration}?`)) return;
    runAction(user, () =>
      api(`/admin/users/${user.id}/suspend`, {
        method: "POST",
        body: { days },
      })
    );
  }

  function unsuspend(user) {
    if (!window.confirm(`Lift ${user.username}'s suspension?`)) return;
    runAction(user, () =>
      api(`/admin/users/${user.id}/unsuspend`, { method: "POST" })
    );
  }

  function setAiLimit(user) {
    const input = window.prompt(
      "Set an AI request limit from 0 to 100. Leave blank to use the default.",
      user.ai_daily_limit === null ? "" : String(user.ai_daily_limit)
    );
    if (input === null) return;
    const trimmed = input.trim();
    let limit = null;
    if (trimmed) {
      if (!/^(100|[1-9]?\d)$/.test(trimmed)) {
        setActionError("Enter a whole number from 0 to 100, or leave blank.");
        return;
      }
      limit = Number(trimmed);
    }
    const description = limit === null ? "the default" : limit;
    if (!window.confirm(`Set ${user.username}'s daily AI limit to ${description}?`)) {
      return;
    }
    runAction(user, () =>
      api(`/admin/users/${user.id}/ai-limit`, {
        method: "PATCH",
        body: { limit },
      })
    );
  }

  function requestBadgeOverride(user, value) {
    setPendingOverride({ user, value });
    setOverrideError("");
  }

  async function confirmBadgeOverride() {
    if (!pendingOverride || busyId) return;
    setBusyId(pendingOverride.user.id);
    setOverrideError("");
    try {
      await api(`/admin/users/${pendingOverride.user.id}/badge`, {
        method: "PATCH",
        body: { override: pendingOverride.value === "automatic" ? null : pendingOverride.value },
      });
      setPendingOverride(null);
      setVersion((current) => current + 1);
    } catch (error) {
      setOverrideError(error.message);
    } finally {
      setBusyId("");
    }
  }

  function submitSearch(event) {
    event.preventDefault();
    setAppliedQuery(query.trim());
  }

  const current = result?.requestKey === requestKey ? result : null;
  const users = current?.users || [];

  return (
    <section>
      <h2>Users</h2>
      <form className="row admin-toolbar" onSubmit={submitSearch}>
        <input
          aria-label="Search users"
          placeholder="Search username or full name"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit">Search</button>
      </form>
      {actionError && <p className="error" role="alert">{actionError}</p>}
      {!current && <LoadingState>Loading users...</LoadingState>}
      {current?.error && <p className="error" role="alert">{current.error}</p>}
      {current && !current.error && users.length === 0 && <EmptyState>No users found.</EmptyState>}
      {current && !current.error && users.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table admin-users-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Badge</th>
                <th>Override</th>
                <th>Warnings</th>
                <th>Suspension</th>
                <th>AI limit</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const disabled = user.role === "admin" || user.id === profile?.id;
                return (
                  <tr key={user.id}>
                    <td>
                      <div className="admin-user-cell">
                        <Avatar
                          src={user.avatar_url}
                          name={user.full_name || user.username}
                          alt={`${user.username}'s avatar`}
                          className="admin-user-avatar"
                          fallbackClassName="admin-user-avatar admin-user-avatar-fallback"
                        />
                        <span>
                          <strong>{user.username}</strong>
                          {user.full_name && (
                            <small className="admin-subtext">{user.full_name}</small>
                          )}
                          {user.role === "admin" && <span className="badge">Admin</span>}
                        </span>
                      </div>
                    </td>
                    <td><ContributorBadge level={user.contributor_level} size="sm" showLabel /></td>
                    <td>
                      <label className="sr-only" htmlFor={`badge-override-${user.id}`}>Badge override for {user.username}</label>
                      <select
                        id={`badge-override-${user.id}`}
                        className="badge-override-select"
                        value={pendingOverride?.user.id === user.id
                          ? pendingOverride.value
                          : user.badge_override || "automatic"}
                        disabled={Boolean(busyId)}
                        onChange={(event) => requestBadgeOverride(user, event.target.value)}
                      >
                        {Object.entries(OVERRIDE_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </select>
                      {user.badge_override != null && <span className="badge-override-chip">Override</span>}
                    </td>
                    <td><span className={`badge ${(user.warning_count ?? 0) > 0 ? "admin-status-warned" : ""}`}>{user.warning_count ?? 0} warnings</span></td>
                    <td>{user.is_suspended ? <span className="badge admin-status-suspended">Suspended - {formatDate(user.suspended_until)}</span> : <span className="badge admin-status-active">Active</span>}</td>
                    <td><span className="badge">{user.ai_daily_limit ?? "Default"}</span></td>
                    <td>
                      <div className="admin-actions">
                        <button
                          type="button"
                          className="admin-action-button"
                          disabled={disabled || Boolean(busyId)}
                          onClick={() => warn(user)}
                        >
                          <Bell size={16} strokeWidth={1.75} aria-hidden="true" /> Warn
                        </button>
                        {user.is_suspended ? (
                          <button
                            type="button"
                            className="admin-action-button"
                            disabled={disabled || Boolean(busyId)}
                            onClick={() => unsuspend(user)}
                          >
                            <LockKeyholeOpen size={16} strokeWidth={1.75} aria-hidden="true" /> Unsuspend
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="admin-action-button"
                            disabled={disabled || Boolean(busyId)}
                            onClick={() => suspend(user)}
                          >
                            <LockKeyhole size={16} strokeWidth={1.75} aria-hidden="true" /> Suspend
                          </button>
                        )}
                        <button
                          type="button"
                          className="admin-action-button"
                          disabled={disabled || Boolean(busyId)}
                          onClick={() => setAiLimit(user)}
                        >
                          <Bot size={16} strokeWidth={1.75} aria-hidden="true" /> Set AI limit
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(pendingOverride)}
        title="Change badge override"
        message={pendingOverride
          ? `Set ${pendingOverride.user.username}'s badge to ${OVERRIDE_LABELS[pendingOverride.value]}? Automatic uses the rules.`
          : ""}
        error={overrideError}
        confirmLabel="Set override"
        busyLabel="Saving…"
        busy={Boolean(busyId)}
        onCancel={() => { if (!busyId) setPendingOverride(null); }}
        onConfirm={confirmBadgeOverride}
      />
    </section>
  );
}
