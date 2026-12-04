import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import AuthBrand from "../components/AuthBrand";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) return setError("Could not send a reset link right now. Check the email address and try again.");
    setMessage("If that email has an account, a reset link is on its way.");
  }

  return (
    <div className="auth-box auth-page">
      <AuthBrand />
      <h1>Reset your password</h1>
      <p className="auth-subtitle">We'll send you a link to choose a new password.</p>
      <form onSubmit={submit} aria-label="Request password reset">
        <label className="field" htmlFor="forgot-email"><span>Email</span><input id="forgot-email" type="email" placeholder="Your email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="success" role="status">{message}</p>}
        <button className="auth-submit" disabled={busy} aria-busy={busy}>{busy ? "Sending..." : "Send reset link"}</button>
      </form>
      <p className="auth-links"><Link to="/login">Back to log in</Link></p>
    </div>
  );
}
