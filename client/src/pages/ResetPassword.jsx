import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";

export default function ResetPassword() {
  const nav = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("Password must be at least 8 characters");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return setError(error.message);
    nav("/");
  }

  return (
    <div className="auth-box">
      <h2>Choose a new password</h2>
      <form onSubmit={submit} aria-label="Choose a new password">
        <input aria-label="New password" type="password" placeholder="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="error" role="alert">{error}</p>}
        <button>Update password</button>
      </form>
    </div>
  );
}