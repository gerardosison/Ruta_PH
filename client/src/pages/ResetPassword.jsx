import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AuthBrand from "../components/AuthBrand";
import PasswordField from "../components/PasswordField";
import PasswordRequirements from "../components/PasswordRequirements";
import { useAuth } from "../context/AuthContext";
import { validatePassword } from "../lib/password";
import { supabase } from "../lib/supabase";

export default function ResetPassword() {
  const nav = useNavigate();
  const { profile, session } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    const validation = validatePassword(password, {
      username: profile?.username,
      email: session?.user?.email,
    });
    if (!validation.valid) {
      setError("Meet all password requirements before continuing.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    setBusy(true);
    let updated = false;
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setPassword("");
      setConfirmPassword("");
      updated = true;
      nav("/", { replace: true });
    } catch {
      setError("Could not update your password. Request a new reset link and try again.");
    } finally {
      if (!updated) setBusy(false);
    }
  }

  const validPassword = validatePassword(password, {
    username: profile?.username,
    email: session?.user?.email,
  }).valid;

  return (
    <div className="auth-box auth-page">
      <AuthBrand />
      <h1>Choose a new password</h1>
      <p className="auth-subtitle">Create a password that meets every requirement.</p>
      <form onSubmit={submit} aria-label="Choose a new password">
        <PasswordField id="reset-password" label="New password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        <PasswordRequirements password={password} username={profile?.username} email={session?.user?.email} />
        <PasswordField id="reset-confirm-password" label="Retype new password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
        {confirmPassword && <p className={password === confirmPassword ? "success field-message" : "error field-message"} role="status">{password === confirmPassword ? "Passwords match." : "Passwords do not match."}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="auth-submit" disabled={busy || !validPassword || password !== confirmPassword} aria-busy={busy}>
          {busy ? "Updating..." : "Update password"}
        </button>
      </form>
    </div>
  );
}
