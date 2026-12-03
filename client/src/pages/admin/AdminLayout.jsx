import { NavLink, Outlet } from "react-router-dom";
import { Activity, FileWarning, LayoutDashboard, Route, Truck, Users } from "lucide-react";

const links = [
  { to: "/admin", label: "Dashboard", Icon: LayoutDashboard, end: true },
  { to: "/admin/reports", label: "Reports", Icon: FileWarning },
  { to: "/admin/content", label: "Content", Icon: Route },
  { to: "/admin/users", label: "Users", Icon: Users },
  { to: "/admin/transport-types", label: "Transport types", Icon: Truck },
  { to: "/admin/ai-usage", label: "AI usage", Icon: Activity },
];

export default function AdminLayout() {
  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-sidebar-heading"><span className="admin-sidebar-mark"><LayoutDashboard size={18} strokeWidth={1.75} aria-hidden="true" /></span><span>Administration</span></div>
        <nav className="admin-navigation" aria-label="Admin sections">
          {links.map(({ to, label, Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `admin-nav-link${isActive ? " on" : ""}`}>
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="admin-content">
        <div className="admin-mobile-navigation" aria-label="Admin sections">
          {links.map(({ to, label, Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `admin-mobile-link${isActive ? " on" : ""}`}>
              <Icon size={16} strokeWidth={1.75} aria-hidden="true" />{label}
            </NavLink>
          ))}
        </div>
        <Outlet />
      </div>
    </div>
  );
}
