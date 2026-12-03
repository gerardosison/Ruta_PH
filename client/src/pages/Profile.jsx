import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { LoadingState } from "../components/StatusMessage";

function ProfileForm({ profile, refreshProfile }) {
  const [form, setForm] = useState({
    username: profile.username || "",
    full_name: profile.full_name || "",
    bio: profile.bio || "",
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      await api("/profiles/me", { method: "PATCH", body: form });
      await refreshProfile();
      setMessage("Profile saved");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="auth-box">
      <h2>My profile</h2>
      <form onSubmit={save} aria-label="Edit profile">
        <input aria-label="Username" placeholder="Username" autoComplete="username" value={form.username} onChange={set("username")} required />
        <input aria-label="Full name" placeholder="Full name" autoComplete="name" value={form.full_name} onChange={set("full_name")} />
        <textarea aria-label="Bio" placeholder="Bio" value={form.bio} onChange={set("bio")} rows={4} />
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="success" role="status">{message}</p>}
        <button>Save</button>
      </form>
    </div>
  );
}

export default function Profile() {
  const { profile, refreshProfile } = useAuth();
  if (!profile) return <div className="page"><LoadingState>Loading profile...</LoadingState></div>;
  return <ProfileForm profile={profile} refreshProfile={refreshProfile} />;
}