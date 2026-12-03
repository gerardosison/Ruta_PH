import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { LoadingState } from "../components/StatusMessage";
import PageHeader from "../components/PageHeader";
import { Link } from "react-router-dom";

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
    <div className="page profile-edit-page">
      <PageHeader title="My profile" subtitle="Keep your commuter profile up to date." />
      <section className="card profile-edit-card">
      <div className="profile-edit-avatar-wrap">
        {profile.avatar_url ? <img className="profile-edit-avatar" src={profile.avatar_url} alt="Your avatar" /> : <span className="profile-edit-avatar profile-edit-avatar-fallback" aria-hidden="true">{(profile.username || "?").slice(0, 1).toUpperCase()}</span>}
        <div><strong>{profile.username}</strong><p>Your public commuter profile</p></div>
        <Link className="btn-secondary" to={`/u/${encodeURIComponent(profile.username)}`}>View profile</Link>
      </div>
      <form onSubmit={save} aria-label="Edit profile">
        <label className="field" htmlFor="profile-username"><span>Username</span><input id="profile-username" autoComplete="username" value={form.username} onChange={set("username")} required /></label>
        <label className="field" htmlFor="profile-full-name"><span>Full name</span><input id="profile-full-name" autoComplete="name" value={form.full_name} onChange={set("full_name")} /></label>
        <label className="field" htmlFor="profile-bio"><span>Bio</span><textarea id="profile-bio" value={form.bio} onChange={set("bio")} rows={4} /><small className="character-hint">{form.bio.length} characters</small></label>
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="success" role="status">{message}</p>}
        <button className="btn profile-save">Save profile</button>
      </form>
      </section>
    </div>
  );
}

export default function Profile() {
  const { profile, refreshProfile } = useAuth();
  if (!profile) return <div className="page"><LoadingState>Loading profile...</LoadingState></div>;
  return <ProfileForm profile={profile} refreshProfile={refreshProfile} />;
}
