import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";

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
    <div className="auth-box">
      <h2>Log in</h2>
      <form onSubmit={submit} aria-label="Log in">
        <input aria-label="Email" type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input aria-label="Password" type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "Logging in..." : "Log in"}</button>
      </form>
      <p><Link to="/forgot-password">Forgot password?</Link></p>
      <p>No account yet? <Link to="/register">Register</Link></p>
    </div>
  );
}