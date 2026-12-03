import { NavLink, Outlet } from "react-router-dom";

const links = [
  { to: "/admin", label: "Dashboard", end: true },
  { to: "/admin/reports", label: "Reports" },
  { to: "/admin/content", label: "Content" },
  { to: "/admin/users", label: "Users" },
  { to: "/admin/transport-types", label: "Transport types" },
  { to: "/admin/ai-usage", label: "AI usage" },
];

export default function AdminLayout() {
  return (
    <main className="page admin-page">
      <h1>Admin</h1>
      <nav className="tabs admin-tabs" aria-label="Admin sections">
        {links.map(({ to, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `admin-tab${isActive ? " on" : ""}`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </main>
  );
}
