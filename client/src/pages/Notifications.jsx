import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CheckCheck, Trash2 } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { EmptyState } from "../components/StatusMessage";
import { api } from "../lib/api";
import Avatar from "../components/Avatar";
import ContributorBadge from "../components/ContributorBadge";
import { badgeLabel } from "../lib/badges";

function relativeTime(value) {
  const seconds = (new Date(value).getTime() - Date.now()) / 1000;
  const units = [[86400, "day"], [3600, "hour"], [60, "minute"], [1, "second"]];
  const [size, unit] = units.find(([size]) => Math.abs(seconds) >= size) || units[3];
  return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(Math.round(seconds / size), unit);
}

function NotificationSummary({ item }) {
  if (item.type === "badge") {
    return <>You earned the {badgeLabel(item.badge_level) || "Contributor"} badge</>;
  }
  const actor = item.actor?.username || "A commuter";
  return (
    <>
      {actor} <ContributorBadge level={item.actor?.contributor_level} size="sm" />
      {item.type === "rating"
        ? <> rated your route {item.route?.title || "a route"} {item.stars} {item.stars === 1 ? "star" : "stars"}</>
        : <> commented on {item.route?.title || "a route"}: {item.comment?.body || "Comment unavailable"}</>}
    </>
  );
}

export default function Notifications() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = searchParams.get("filter") === "unread" ? "unread" : "all";
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (before = null, append = false, isCancelled = () => false) => {
    try {
      const query = new URLSearchParams({ limit: "20" });
      if (before) query.set("before", before);
      if (filter === "unread") query.set("unread", "true");
      const result = await api(`/notifications?${query}`);
      if (isCancelled()) return;
      setItems((current) => append ? [...current, ...result.items] : result.items);
      setUnreadCount(result.unread_count);
      setCursor(result.next_cursor);
      setError("");
    } catch (loadError) {
      if (!isCancelled()) setError(loadError.message);
    } finally {
      if (!isCancelled()) setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setLoading(true);
      return load(null, false, () => cancelled);
    });
    return () => { cancelled = true; };
  }, [load]);

  async function openItem(item) {
    const wasUnread = !item.is_read;
    setItems((current) => current.map((row) => row.id === item.id ? { ...row, is_read: true } : row));
    if (wasUnread) setUnreadCount((count) => Math.max(0, count - 1));
    try {
      if (wasUnread) await api(`/notifications/${item.id}/read`, { method: "PATCH" });
    if (item.type === "badge") navigate("/profile");
    else if (item.route?.id) navigate(`/routes/${item.route.id}#comments`);
    } catch (requestError) {
      setError(requestError.message);
      setItems((current) => current.map((row) => row.id === item.id ? { ...row, is_read: item.is_read } : row));
      if (wasUnread) setUnreadCount((count) => count + 1);
    }
  }

  async function markAllRead() {
    const previous = items;
    const previousUnreadCount = unreadCount;
    const previousCursor = cursor;
    setItems((current) => filter === "unread"
      ? []
      : current.map((item) => ({ ...item, is_read: true })));
    setUnreadCount(0);
    if (filter === "unread") setCursor(null);
    setBusy(true);
    try { await api("/notifications/read-all", { method: "POST" }); }
    catch (requestError) {
      setItems(previous);
      setUnreadCount(previousUnreadCount);
      setCursor(previousCursor);
      setError(requestError.message);
    }
    finally { setBusy(false); }
  }

  async function removeItem(id) {
    const removed = items.find((item) => item.id === id);
    const previous = items;
    const previousUnreadCount = unreadCount;
    setItems((current) => current.filter((item) => item.id !== id));
    if (removed && !removed.is_read) setUnreadCount((count) => Math.max(0, count - 1));
    try { await api(`/notifications/${id}`, { method: "DELETE" }); }
    catch (requestError) {
      setItems(previous);
      setUnreadCount(previousUnreadCount);
      setError(requestError.message);
    }
  }

  return (
    <div className="page notifications-page">
      <PageHeader title="Notifications" subtitle={unreadCount ? `${unreadCount} unread` : "You’re up to date."} />
      <div className="notifications-toolbar">
        <div className="segmented" role="group" aria-label="Notification filter">
          <button type="button" className={`segment-button${filter === "all" ? " on" : ""}`} aria-pressed={filter === "all"} onClick={() => setSearchParams({})}>All</button>
          <button type="button" className={`segment-button${filter === "unread" ? " on" : ""}`} aria-pressed={filter === "unread"} onClick={() => setSearchParams({ filter: "unread" })}>Unread</button>
        </div>
        <button type="button" className="btn-ghost" disabled={busy || unreadCount === 0} onClick={markAllRead}><CheckCheck size={16} aria-hidden="true" /> Mark all as read</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {loading && <p className="notification-state" role="status">Loading notifications…</p>}
      {!loading && items.length === 0 && <EmptyState>{filter === "unread" ? "No unread notifications." : "You’re all caught up."}</EmptyState>}
      <ul className="notification-list notification-page-list">
        {items.map((item) => (
          <li key={item.id} className={item.is_read ? "" : "unread"}>
            <button type="button" className="notification-open" onClick={() => openItem(item)}>
              {item.type === "badge" ? (
                <span className="notification-avatar notification-badge-avatar">
                  <ContributorBadge level={item.badge_level} size="md" />
                </span>
              ) : (
                <Avatar
                  src={item.actor?.avatar_url}
                  name={item.actor?.username || "Commuter"}
                  className="notification-avatar"
                  fallbackClassName="notification-avatar"
                />
              )}
              <span className="notification-copy"><strong className="notification-summary"><NotificationSummary item={item} /></strong><small>{relativeTime(item.created_at)}</small></span>
              {!item.is_read && <span className="notification-unread-dot" aria-label="Unread" />}
            </button>
            <button type="button" className="notification-delete btn-ghost" aria-label="Delete notification" onClick={() => removeItem(item.id)}><Trash2 size={16} aria-hidden="true" /></button>
          </li>
        ))}
      </ul>
      {!loading && cursor && <button type="button" className="btn-secondary notifications-load-more" disabled={busy} onClick={async () => { setBusy(true); await load(cursor, true); setBusy(false); }}>{busy ? "Loading…" : "Load more"}</button>}
    </div>
  );
}
