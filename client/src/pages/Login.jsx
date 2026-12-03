import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import AuthBrand from "../components/AuthBrand";
import PasswordField from "../components/PasswordField";

export default function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setError(error.message);
    nav("/");
  }

  return (
    <div className="auth-box auth-page">
      <AuthBrand />
      <h1>Welcome back</h1>
      <p className="auth-subtitle">Log in to find your next route.</p>
      <form onSubmit={submit} aria-label="Log in">
        <label className="field" htmlFor="login-email"><span>Email</span><input id="login-email" type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <PasswordField id="login-password" label="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="auth-submit" disabled={busy} aria-busy={busy}>{busy ? "Logging in..." : "Log in"}</button>
      </form>
      <p className="auth-links"><Link to="/forgot-password">Forgot password?</Link><span>No account yet? <Link to="/register">Register</Link></span></p>
    </div>
  );
}
