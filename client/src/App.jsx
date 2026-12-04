import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, useLocation, useNavigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminRoute from "./components/AdminRoute";
import { LoadingState } from "./components/StatusMessage";
import Search from "./pages/Search";
import { useAuth } from "./context/AuthContext";

const NotFound = lazy(() => import("./pages/NotFound"));
const Register = lazy(() => import("./pages/Register"));
const Login = lazy(() => import("./pages/Login"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const AuthConfirmed = lazy(() => import("./pages/AuthConfirmed"));
const Rules = lazy(() => import("./pages/Rules"));
const Profile = lazy(() => import("./pages/Profile"));
const RouteList = lazy(() => import("./pages/RouteList"));
const RouteDetail = lazy(() => import("./pages/RouteDetail"));
const RouteForm = lazy(() => import("./pages/RouteForm"));
const Saved = lazy(() => import("./pages/Saved"));
const UserProfile = lazy(() => import("./pages/UserProfile"));
const People = lazy(() => import("./pages/People"));
const Settings = lazy(() => import("./pages/Settings"));
const Notifications = lazy(() => import("./pages/Notifications"));
const Locate = lazy(() => import("./pages/Locate"));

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
  "/": "Map",
  "/register": "Create account",
  "/login": "Log in",
  "/forgot-password": "Reset password",
  "/reset-password": "Choose a new password",
  "/auth/confirmed": "Email confirmation",
  "/rules": "Terms & Community Rules",
  "/profile": "My profile",
  "/settings": "Settings",
  "/notifications": "Notifications",
  "/locate": "Find a place",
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
  const { pathname, search } = useLocation();

  useEffect(() => {
    let title = titles[pathname];
    if (pathname === "/routes/new" && new URLSearchParams(search).has("from")) {
      title = "Correct this route";
    } else if (!title && /^\/routes\/[^/]+\/edit$/.test(pathname)) {
      title = "Edit route";
    } else if (!title && /^\/routes\/[^/]+$/.test(pathname)) {
      title = "Route details";
    } else if (!title && /^\/u\/[^/]+$/.test(pathname)) {
      title = "Commuter profile";
    } else if (!title) {
      title = "Page not found";
    }
    document.title = `${title} \u00b7 Ruta PH`;
  }, [pathname, search]);

  return null;
}

function AuthPolicyRedirect() {
  const { authMessage } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authMessage || location.pathname === "/login") return;
    const from = `${location.pathname}${location.search}${location.hash}`;
    navigate(`/login?redirect=${encodeURIComponent(from)}`, {
      replace: true,
      state: { from: location },
    });
  }, [authMessage, location, navigate]);

  return null;
}

function HomeEntry() {
  const { loading } = useAuth();
  const { state } = useLocation();
  if (loading) return <div className="page"><LoadingState>Loading account...</LoadingState></div>;
  // Admins are no longer redirected here, so they can open Explore.
  // The admin landing page is handled once, right after login (see Login.jsx).
  return (
    <>
      {state?.accountDeleted && (
        <div className="account-deleted-notice" role="status">
          {state.signOutWarning
            ? "Your account was deleted. Close this tab to clear the local sign-in state."
            : "Your account has been deleted."}
        </div>
      )}
      <Search />
    </>
  );
}

export default function App() {
  const location = useLocation();
  return (
    <Navbar>
      <PageTitle />
      <AuthPolicyRedirect />
      <main className="app-main">
        <Suspense fallback={<LoadingState>Loading page...</LoadingState>}>
        <Routes>
          <Route path="/" element={<HomeEntry />} />
          <Route path="/register" element={<Register />} />
          <Route path="/login" element={<Login key={location.key} />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/auth/confirmed" element={<AuthConfirmed />} />
          <Route path="/rules" element={<Rules />} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
          <Route path="/locate" element={<ProtectedRoute><Locate /></ProtectedRoute>} />
          <Route path="/search" element={<Search />} />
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
        </Suspense>
      </main>
    </Navbar>
  );
}