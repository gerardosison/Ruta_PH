import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import AuthBrand from "../components/AuthBrand";
import PasswordField from "../components/PasswordField";

export default function Login() {
  const nav = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmationNeeded, setConfirmationNeeded] = useState(false);
  const [message, setMessage] = useState("");

  function getRedirect() {
    const redirect = new URLSearchParams(location.search).get("redirect");
    return redirect?.startsWith("/") && !redirect.startsWith("//") ? redirect : "/";
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    setConfirmationNeeded(false);
    setBusy(true);
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) {
        const unconfirmed = signInError.code === "email_not_confirmed" || signInError.message.toLowerCase().includes("email not confirmed");
        setConfirmationNeeded(unconfirmed);
        setError(unconfirmed ? "Confirm your email address before logging in." : "Could not log in. Check your email and password and try again.");
        return;
      }
      if (!data.session?.user?.email_confirmed_at && !data.session?.user?.confirmed_at) {
        await supabase.auth.signOut();
        setConfirmationNeeded(true);
        setError("Confirm your email address before logging in.");
        return;
      }
      nav(getRedirect(), { replace: true });
    } catch {
      setError("Could not log in right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { error: resendError } = await supabase.auth.resend({ type: "signup", email });
      if (resendError) setError("Could not resend the confirmation email. Please try again later.");
      else setMessage("If your email needs confirmation, a new link is on its way.");
    } catch {
      setError("Could not resend the confirmation email. Please try again later.");
    } finally {
      setBusy(false);
    }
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
        {message && <p className="success" role="status">{message}</p>}
        <button className="auth-submit" disabled={busy} aria-busy={busy}>{busy ? "Logging in..." : "Log in"}</button>
        {confirmationNeeded && <button type="button" className="btn-secondary auth-submit" disabled={busy || !email.trim()} onClick={resendConfirmation}>{busy ? "Sending..." : "Resend confirmation email"}</button>}
      </form>
      <p className="auth-links"><Link to="/forgot-password">Forgot password?</Link><span>No account yet? <Link to="/register">Register</Link></span></p>
    </div>
  );
}
