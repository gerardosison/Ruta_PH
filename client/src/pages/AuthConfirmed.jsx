import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import AuthBrand from "../components/AuthBrand";
import { LoadingState } from "../components/StatusMessage";
import { useAuth } from "../context/AuthContext";
import { isGmail } from "../lib/email";
import { supabase } from "../lib/supabase";

const EMAIL_REDIRECT = `${window.location.origin}/auth/confirmed`;

export default function AuthConfirmed() {
  const { session, loading } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const linkError = hash.get("error_code") || hash.get("error");

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;
    const timer = setTimeout(() => setResendSeconds((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  async function resend(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!isGmail(email)) {
      setError("Enter a valid @gmail.com address.");
      return;
    }
    if (resendSeconds > 0) return;
    setBusy(true);
    setResendSeconds(60);
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: EMAIL_REDIRECT },
      });
      setMessage(resendError
        ? "Could not resend right now. Please wait before trying again."
        : "If this address needs confirmation, a new link is on its way.");
    } catch {
      setMessage("Could not resend right now. Please wait before trying again.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="auth-box auth-page"><LoadingState>Checking confirmation...</LoadingState></div>;

  if (session) {
    return (
      <div className="auth-box auth-page">
        <AuthBrand />
        <h1>Email verified</h1>
        <p className="auth-subtitle">Your email is verified. You can continue to Ruta PH.</p>
        <Link className="btn auth-submit" to="/">Continue</Link>
      </div>
    );
  }

  const expired = linkError === "otp_expired" || linkError === "access_denied";
  return (
    <div className="auth-box auth-page">
      <AuthBrand />
      <h1>{linkError ? "Confirmation link expired" : "Email confirmation"}</h1>
      <p className="auth-subtitle">
        {expired
          ? "This confirmation link has expired or is no longer valid. Request a new link below."
          : linkError
            ? "We could not verify this link. Request a new confirmation email below."
            : "Open the confirmation link from Ruta PH to verify your email."}
      </p>
      <form className="settings-form" onSubmit={resend} aria-label="Resend confirmation email">
        <label className="field" htmlFor="confirmation-email"><span>Gmail address</span><input id="confirmation-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="success" role="status">{message}</p>}
        <button className="btn auth-submit" disabled={busy || resendSeconds > 0 || !email.trim()}>
          {busy ? "Sending..." : resendSeconds > 0 ? `Resend in ${resendSeconds}s` : "Resend confirmation email"}
        </button>
      </form>
      <p className="auth-links"><Link to="/login">Back to log in</Link></p>
    </div>
  );
}
