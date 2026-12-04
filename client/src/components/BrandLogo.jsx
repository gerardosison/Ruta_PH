import logo from "../assets/rutaph-logo.png";

export default function BrandLogo({ className = "" }) {
  return <img className={`brand-logo ${className}`.trim()} src={logo} alt="" decoding="async" />;
}
