import { Link } from "react-router-dom";
import BrandLogo from "./BrandLogo";

export default function AuthBrand() {
  return (
    <Link className="auth-brand" to="/" aria-label="Ruta PH home">
      <span className="auth-brand-mark"><BrandLogo /></span>
      <span>Ruta PH</span>
    </Link>
  );
}
