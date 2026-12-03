import { lazy, Suspense, useEffect, useState } from "react";
import { Routes, Route, Link, useLocation } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminRoute from "./components/AdminRoute";
import { LoadingState } from "./components/StatusMessage";
import NotFound from "./pages/NotFound";
import Home from "./pages/Home";
import Register from "./pages/Register";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Profile from "./pages/Profile";
import Search from "./pages/Search";
import RouteList from "./pages/RouteList";
import RouteDetail from "./pages/RouteDetail";
import RouteForm from "./pages/RouteForm";
import Saved from "./pages/Saved";
import UserProfile from "./pages/UserProfile";
import People from "./pages/People";

const AdminLayout = lazy(() => import("./pages/admin/AdminLayout"));
const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const AdminReports = lazy(() => import("./pages/admin/Reports"));
const AdminContent = lazy(() => import("./pages/admin/Content"));
const AdminUsers = lazy(() => import("./pages/admin/Users"));
const AdminTransportTypes = lazy(
  () => import("./pages/admin/TransportTypes")
);
const AdminAiUsage = lazy(() => import("./pages/admin/AiUsage"));

const titles = {
  "/": "Home",
  "/register": "Create account",
  "/login": "Log in",
  "/forgot-password": "Reset password",
  "/reset-password": "Choose a new password",
  "/profile": "My profile",
  "/search": "Find a route",
  "/routes": "Routes",
  "/routes/new": "Post a route",
  "/saved": "Saved routes",
  "/people": "People",
  "/admin": "Admin dashboard",
  "/admin/reports": "Admin reports",
  "/admin/content": "Admin content",
  "/admin/users": "Admin users",
  "/admin/transport-types": "Admin transport types",
  "/admin/ai-usage": "Admin AI usage",
};

function PageTitle() {
  const { pathname } = useLocation();

  useEffect(() => {
    let title = titles[pathname];
    if (!title && /^\/routes\/[^/]+\/edit$/.test(pathname)) {
      title = "Edit route";
    } else if (!title && /^\/routes\/[^/]+$/.test(pathname)) {
      title = "Route details";
    } else if (!title && /^\/u\/[^/]+$/.test(pathname)) {
      title = "Commuter profile";
    } else if (!title) {
      title = "Page not found";
    }
    document.title = `${title} | Ruta PH`;
  }, [pathname]);

  return null;
}

function Navbar() {
  const { session, profile, isAdmin, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <nav className="navbar" aria-label="Main navigation">
      <div className="navbar-top">
        <Link to="/" className="brand" onClick={closeMenu}>Ruta PH</Link>
        <button
          type="button"
          className="nav-toggle"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          aria-controls="navbar-content"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span aria-hidden="true">{menuOpen ? "×" : "☰"}</span>
        </button>
      </div>
      <div
        id="navbar-content"
        className={`navbar-content${menuOpen ? " open" : ""}`}
        onClick={closeMenu}
      >
        <div className="navbar-links">
          <Link to="/search">Search</Link>
          <Link to="/people">People</Link>
          <Link to="/routes">Routes</Link>
          {session && <Link to="/routes/new">Post a route</Link>}
          {session && <Link to="/saved">Saved</Link>}
          {isAdmin && <Link to="/admin">Admin</Link>}
        </div>
        <div className="navbar-account">
          {session ? (
            <>
              <Link to="/profile">{profile?.username || "Profile"}</Link>
              <button type="button" onClick={logout}>Log out</button>
            </>
          ) : (
            <>
              <Link to="/login">Log in</Link>
              <Link to="/register">Register</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}

export default function App() {
  return (
    <>
      <Navbar />
      <PageTitle />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/register" element={<Register />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/search" element={<ProtectedRoute><Search /></ProtectedRoute>} />
        <Route path="/saved" element={<ProtectedRoute><Saved /></ProtectedRoute>} />
        <Route path="/routes" element={<RouteList />} />
        <Route path="/routes/new" element={<ProtectedRoute><RouteForm /></ProtectedRoute>} />
        <Route path="/routes/:id/edit" element={<ProtectedRoute><RouteForm /></ProtectedRoute>} />
        <Route path="/routes/:id" element={<RouteDetail />} />
        <Route path="/u/:username" element={<UserProfile />} />
        <Route path="/people" element={<People />} />
        <Route
          path="/admin"
          element={
            <AdminRoute>
              <Suspense fallback={<LoadingState>Loading admin...</LoadingState>}>
                <AdminLayout />
              </Suspense>
            </AdminRoute>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="content" element={<AdminContent />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="transport-types" element={<AdminTransportTypes />} />
          <Route path="ai-usage" element={<AdminAiUsage />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}