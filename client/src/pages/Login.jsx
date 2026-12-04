import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AuthBrand from "../components/AuthBrand";
import PasswordField from "../components/PasswordField";
import { api } from "../lib/api";
import { isGmail } from "../lib/email";
import { supabase } from "../lib/supabase";

const EMAIL_REDIRECT = `${window.location.origin}/auth/confirmed`;

function loginErrorMessage(error) {
  const message = String(error?.message || "").toLowerCase();
  if (message.includes("rate") || message.includes("too many") || message.includes("security purposes")) {
    return "Too many attempts. Please wait a while before trying again.";
  }
  if (message.includes("invalid login credentials") || message.includes("invalid credentials")) {
    return "Email or password is incorrect.";
  }
  return "Could not log in right now. Please try again.";
}

function safePath(value) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : null;
}

export default function Login() {
  const nav = useNavigate();
  const location = useLocation();
  const { authMessage, clearAuthMessage } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmationNeeded, setConfirmationNeeded] = useState(false);
  const [message, setMessage] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;
    const timer = setTimeout(() => setResendSeconds((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  // Returns an explicit destination (from a protected page or ?redirect=),
  // or null when the user just opened the login page directly.
  function getRedirect() {
    const from = location.state?.from;
    const fromPath = typeof from === "string"
      ? safePath(from)
      : safePath(from?.pathname ? `${from.pathname}${from.search || ""}${from.hash || ""}` : null);
    const queryPath = safePath(new URLSearchParams(location.search).get("redirect"));
    return fromPath || queryPath || null;
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setConfirmationNeeded(false);
    clearAuthMessage();
    if (!isGmail(email)) {
      setError("Use a valid @gmail.com address.");
      return;
    }

    setBusy(true);
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        const signInMessage = String(signInError.message || "").toLowerCase();
        const unconfirmed = signInError.code === "email_not_confirmed" ||
          signInMessage.includes("email not confirmed") ||
          signInMessage.includes("email not verified");
        setConfirmationNeeded(unconfirmed);
        setError(unconfirmed
          ? "Confirm your email address before logging in."
          : loginErrorMessage(signInError));
        return;
      }
      if (!data.session?.user?.email_confirmed_at) {
        await supabase.auth.signOut();
        setConfirmationNeeded(true);
        setError("Confirm your email address before logging in.");
        return;
      }

      // An explicit destination always wins. Otherwise admins land on the
      // dashboard once, right after login; everyone else goes to Explore.
      let target = getRedirect();
      if (!target) {
        try {
          const me = await api("/profiles/me");
          target = me?.role === "admin" ? "/admin" : "/";
        } catch {
          target = "/"; // if the profile can't load, fall back to Explore
        }
      }
      nav(target, { replace: true });
    } catch (loginError) {
      setError(loginErrorMessage(loginError));
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    if (resendSeconds > 0 || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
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

  return (
    <div className="auth-box auth-page">
      <AuthBrand />
      <h1>Welcome back</h1>
      <p className="auth-subtitle">Log in to find your next route.</p>
      <form onSubmit={submit} aria-label="Log in">
        <label className="field" htmlFor="login-email"><span>Gmail address</span><input id="login-email" name="ruta-login-email" type="email" placeholder="you@gmail.com" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <PasswordField id="login-password" name="ruta-login-password" label="Password" autoComplete={location.state?.loggedOut ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} />
        {authMessage && <p className="error" role="alert">{authMessage}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="success" role="status">{message}</p>}
        <button className="auth-submit" disabled={busy} aria-busy={busy}>{busy ? "Logging in..." : "Log in"}</button>
        {confirmationNeeded && (
          <button type="button" className="btn-secondary auth-submit" disabled={busy || resendSeconds > 0 || !email.trim()} onClick={resendConfirmation}>
            {busy ? "Sending..." : resendSeconds > 0 ? `Resend confirmation in ${resendSeconds}s` : "Resend confirmation email"}
          </button>
        )}
      </form>
      <p className="auth-links"><Link to="/forgot-password">Forgot password?</Link><span>No account yet? <Link to="/register">Register</Link></span></p>
    </div>
  );
}