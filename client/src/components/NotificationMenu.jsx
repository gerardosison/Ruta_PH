import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { api } from "../lib/api";

function notificationText(notification) {
  const actor = notification.actor?.username || "A commuter";
  return notification.type === "rating" ? `${actor} rated your route` : `${actor} commented on your route`;
}

export default function NotificationMenu({ collapsed = false }) {
  const navigate = useNavigate();
  const ref = useRef(null);
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState({ notifications: [], unread_count: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadNotifications = useCallback(async (isCancelled = () => false) => {
    try {
      const data = await api("/notifications");
      if (isCancelled()) return;
      setResult(data);
      setError("");
    } catch (loadError) {
      if (isCancelled()) return;
      setError(loadError.message);
    } finally {
      if (!isCancelled()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => loadNotifications(() => cancelled);
    Promise.resolve().then(refresh);
    const interval = window.setInterval(refresh, 45000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return undefined;
    function closeOutside(event) {
      if (!ref.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  async function openRoute(event, notification) {
    event.preventDefault();
    setOpen(false);
    if (!notification.read_at) {
      try {
        await api(`/notifications/${notification.id}/read`, { method: "PATCH" });
      } catch (requestError) {
        setError(requestError.message);
        return;
      }
    }
    navigate(`/routes/${notification.route_id}`);
  }

  async function markAllRead() {
    setBusy(true);
    setError("");
    try {
      await api("/notifications/read-all", { method: "PATCH" });
      const now = new Date().toISOString();
      setResult((current) => ({
        unread_count: 0,
        notifications: current.notifications.map((item) => ({ ...item, read_at: item.read_at || now })),
      }));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`notification-menu sidebar-notification-menu${collapsed ? " collapsed" : ""}`} ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        className="notification-trigger sidebar-link"
        title="Notifications"
        aria-label={result.unread_count ? `Notifications, ${result.unread_count} unread` : "Notifications"}
        aria-expanded={open}
        aria-controls="notification-popover"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) loadNotifications();
        }}
      >
        <Bell size={18} strokeWidth={1.75} aria-hidden="true" />
        <span className="sidebar-label notification-trigger-label">Notifications</span>
        {result.unread_count > 0 && <span className="notification-count" aria-hidden="true">{result.unread_count > 99 ? "99+" : result.unread_count}</span>}
      </button>
      {open && (
        <section className="notification-popover" id="notification-popover" aria-label="Notifications">
          <header className="notification-heading">
            <h2>Notifications</h2>
            {result.unread_count > 0 && <button type="button" className="btn-ghost notification-mark-all" disabled={busy} onClick={markAllRead}><CheckCheck size={16} strokeWidth={1.75} aria-hidden="true" /> Mark all read</button>}
          </header>
          {error && <p className="error" role="alert">{error}</p>}
          {loading && <p className="notification-state" role="status">Loading notifications...</p>}
          {!loading && !error && result.notifications.length === 0 && <p className="notification-state">You're all caught up.</p>}
          {!loading && result.notifications.length > 0 && (
            <ul className="notification-list">
              {result.notifications.map((notification) => (
                <li key={notification.id} className={notification.read_at ? "" : "unread"}>
                  <Link to={`/routes/${notification.route_id}`} onClick={(event) => openRoute(event, notification)}>
                    {notification.actor?.avatar_url ? <img src={notification.actor.avatar_url} alt="" /> : <span className="notification-avatar" aria-hidden="true">{(notification.actor?.username || "R").slice(0, 1).toUpperCase()}</span>}
                    <span className="notification-copy"><strong>{notificationText(notification)}</strong><span>{notification.route?.title || "Open route"}</span><small>{new Date(notification.created_at).toLocaleString()}</small></span>
                    {!notification.read_at && <span className="notification-unread-dot" aria-label="Unread" />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
