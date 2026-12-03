import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) return setError(error.message);
    setMessage("If that email has an account, a reset link is on its way.");
  }

  return (
    <div className="auth-box">
      <h2>Reset your password</h2>
      <form onSubmit={submit} aria-label="Request password reset">
        <input aria-label="Email" type="email" placeholder="Your email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="success" role="status">{message}</p>}
        <button>Send reset link</button>
      </form>
      <p><Link to="/login">Back to log in</Link></p>
    </div>
  );
}