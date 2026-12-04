import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { LoadingState } from "./StatusMessage";

export default function ProtectedRoute({ children }) {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingState>Loading account...</LoadingState>;
  const redirect = `${location.pathname}${location.search}${location.hash}`;
  return session ? children : <Navigate to={`/login?redirect=${encodeURIComponent(redirect)}`} replace />;
}
