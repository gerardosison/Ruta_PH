import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";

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
    <div className="auth-box">
      <h2>Create your Ruta PH account</h2>
      <form onSubmit={submit} aria-label="Create account">
        <input aria-label="Username" placeholder="Username" autoComplete="username" value={form.username} onChange={set("username")} required />
        <input aria-label="Full name" placeholder="Full name" autoComplete="name" value={form.full_name} onChange={set("full_name")} />
        <input aria-label="Email" type="email" placeholder="Email" autoComplete="email" value={form.email} onChange={set("email")} required />
        <input aria-label="Password" type="password" placeholder="Password (min 8 characters)" autoComplete="new-password" value={form.password} onChange={set("password")} required />
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "Creating..." : "Register"}</button>
      </form>
      <p>Already have an account? <Link to="/login">Log in</Link></p>
    </div>
  );
}