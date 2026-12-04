import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import AuthBrand from "../components/AuthBrand";
import PasswordField from "../components/PasswordField";

export default function Register() {
  const nav = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ username: "", full_name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [message, setMessage] = useState("");

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  function getRedirect() {
    const redirect = new URLSearchParams(location.search).get("redirect");
    return redirect?.startsWith("/") && !redirect.startsWith("//") ? redirect : "/";
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (form.password.length < 8) return setError("Password must be at least 8 characters");
    setBusy(true);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: form.email,
        password: form.password,
        options: { data: { username: form.username.trim(), full_name: form.full_name } },
      });
      if (signUpError) {
        setError("Could not create your account. Check the details and try again.");
        return;
      }
      if (data.session?.user?.email_confirmed_at || data.session?.user?.confirmed_at) {
        nav(getRedirect(), { replace: true });
      } else {
        setConfirmationPending(true);
        setMessage("Check your inbox for a confirmation link. You can log in after confirming your email.");
      }
    } catch {
      setError("Could not create your account right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    setBusy(true);
    setError("");
    try {
      const { error: resendError } = await supabase.auth.resend({ type: "signup", email: form.email });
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
      <h1>Create your account</h1>
      <p className="auth-subtitle">Join commuters sharing local know-how.</p>
      <form onSubmit={submit} aria-label="Create account">
        <label className="field" htmlFor="register-username"><span>Username</span><input id="register-username" autoComplete="username" value={form.username} onChange={set("username")} required /></label>
        <label className="field" htmlFor="register-full-name"><span>Full name</span><input id="register-full-name" autoComplete="name" value={form.full_name} onChange={set("full_name")} /></label>
        <label className="field" htmlFor="register-email"><span>Email</span><input id="register-email" type="email" autoComplete="email" value={form.email} onChange={set("email")} required /></label>
        <PasswordField id="register-password" label="Password" placeholder="At least 8 characters" autoComplete="new-password" value={form.password} onChange={set("password")} />
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="success" role="status">{message}</p>}
        <button className="auth-submit" disabled={busy} aria-busy={busy}>{busy ? "Creating..." : "Register"}</button>
        {confirmationPending && <button type="button" className="btn-secondary auth-submit" disabled={busy || !form.email.trim()} onClick={resendConfirmation}>{busy ? "Sending..." : "Resend confirmation email"}</button>}
      </form>
      <p className="auth-links">Already have an account? <Link to="/login">Log in</Link></p>
    </div>
  );
}
