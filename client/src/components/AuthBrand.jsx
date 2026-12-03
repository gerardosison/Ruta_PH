import { Route } from "lucide-react";
import { Link } from "react-router-dom";

export default function AuthBrand() {
  return (
    <Link className="auth-brand" to="/" aria-label="Ruta PH home">
      <span className="auth-brand-mark"><Route size={18} strokeWidth={1.75} aria-hidden="true" /></span>
      <span>Ruta PH</span>
    </Link>
  );
}
