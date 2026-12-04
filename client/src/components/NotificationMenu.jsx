import { useCallback, useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { Bell } from "lucide-react";
import { api } from "../lib/api";

export default function NotificationMenu({ collapsed = false, mobile = false, active = true }) {
  const [count, setCount] = useState(0);
  const refresh = useCallback(async (isCancelled = () => false) => {
    try {
      const data = await api("/notifications/unread-count");
      if (!isCancelled()) setCount(data.count || 0);
    } catch { /* Keep the last known badge count while offline. */ }
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    const poll = () => {
      if (!document.hidden) Promise.resolve().then(() => refresh(() => cancelled));
    };
    poll();
    const timer = window.setInterval(poll, 30000);
    window.addEventListener("focus", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [active, refresh]);

  useEffect(() => {
    if (!active) Promise.resolve().then(() => setCount(0));
  }, [active]);

  const linkClass = mobile
    ? ({ isActive }) => `mobile-tab-item mobile-tab-alert${isActive ? " active" : ""}`
    : ({ isActive }) => `notification-trigger sidebar-link${isActive ? " active" : ""}`;
  const label = mobile ? "Alerts" : "Notifications";
  return (
    <div className={mobile ? "mobile-tab-notification" : `sidebar-notification-menu${collapsed ? " collapsed" : ""}`}>
      <NavLink to="/notifications" className={linkClass} title={collapsed && !mobile ? label : undefined} aria-label={count ? `${label}, ${count} unread` : label}>
        <Bell size={mobile ? 20 : 18} strokeWidth={1.75} aria-hidden="true" />
        <span className={mobile ? "" : "sidebar-label notification-trigger-label"}>{label}</span>
        {count > 0 && <span className="notification-count" aria-hidden="true">{count > 99 ? "99+" : count}</span>}
      </NavLink>
    </div>
  );
}
