import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { LoadingState } from "./StatusMessage";

export default function ProtectedRoute({ children }) {
  const { session, loading } = useAuth();
  if (loading) return <LoadingState>Loading account...</LoadingState>;
  return session ? children : <Navigate to="/login" replace />;
}