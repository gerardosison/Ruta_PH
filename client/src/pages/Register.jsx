import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import AuthBrand from "../components/AuthBrand";
import PasswordField from "../components/PasswordField";

export default function Register() {
  const nav = useNavigate();
  const [form, setForm] = useState({ username: "", full_name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (form.password.length < 8) return setError("Password must be at least 8 characters");
    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: { data: { username: form.username.trim(), full_name: form.full_name } },
    });
    setBusy(false);
    if (error) return setError(error.message);
    nav("/");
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
        <button className="auth-submit" disabled={busy} aria-busy={busy}>{busy ? "Creating..." : "Register"}</button>
      </form>
      <p className="auth-links">Already have an account? <Link to="/login">Log in</Link></p>
    </div>
  );
}
