import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import AuthBrand from "../components/AuthBrand";
import PasswordField from "../components/PasswordField";

export default function ResetPassword() {
  const nav = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("Password must be at least 8 characters");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError("Could not update your password. Request a new reset link and try again.");
    nav("/");
  }

  return (
    <div className="auth-box auth-page">
      <AuthBrand />
      <h1>Choose a new password</h1>
      <p className="auth-subtitle">Use at least 8 characters for your new password.</p>
      <form onSubmit={submit} aria-label="Choose a new password">
        <PasswordField id="reset-password" label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="auth-submit" disabled={busy} aria-busy={busy}>{busy ? "Updating..." : "Update password"}</button>
      </form>
    </div>
  );
}
