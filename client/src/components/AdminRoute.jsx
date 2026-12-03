import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { LoadingState } from "./StatusMessage";

export default function AdminRoute({ children }) {
  const { isAdmin, loading } = useAuth();

  if (loading) return <div className="page"><LoadingState>Loading account...</LoadingState></div>;
  return isAdmin ? children : <Navigate to="/" replace />;
}
