import { Routes, Route, Link } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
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

function Navbar() {
  const { session, profile, logout } = useAuth();
  return (
    <nav className="navbar">
      <div>
        <Link to="/" className="brand">Ruta PH</Link>
        <Link to="/search">Search</Link>
        <Link to="/routes">Routes</Link>
        {session && <Link to="/routes/new">Post a route</Link>}
        {session && <Link to="/saved">Saved</Link>}
      </div>
      <div>
        {session ? (
          <>
            <Link to="/profile">{profile?.username || "Profile"}</Link>
            <button onClick={logout}>Log out</button>
          </>
        ) : (
          <>
            <Link to="/login">Log in</Link>
            <Link to="/register">Register</Link>
          </>
        )}
      </div>
    </nav>
  );
}

export default function App() {
  return (
    <>
      <Navbar />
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
      </Routes>
    </>
  );
}