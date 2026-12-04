import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Camera } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api, apiUpload } from "../lib/api";
import { LoadingState, EmptyState } from "../components/StatusMessage";
import PageHeader from "../components/PageHeader";
import RouteCard from "../components/RouteCard";

function Avatar({ profile, size = "large" }) {
  const name = profile.username || "User";
  return profile.avatar_url
    ? <img className={`self-profile-avatar ${size}`} src={profile.avatar_url} alt={`${name}'s profile photo`} />
    : <span className={`self-profile-avatar ${size} self-profile-avatar-fallback`} aria-label={`${name}'s profile photo is not set`}>{name.slice(0, 1).toUpperCase()}</span>;
}

function ProfileEditor({ profile, refreshProfile, onCancel }) {
  const [form, setForm] = useState({ username: profile.username || "", full_name: profile.full_name || "", bio: profile.bio || "" });
  const [busy, setBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [status, setStatus] = useState({ error: "", success: "" });
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setStatus({ error: "", success: "" });
    try {
      await api("/profiles/me", { method: "PATCH", body: form });
      await refreshProfile();
      setStatus({ error: "", success: "Profile saved." });
    } catch (error) {
      setStatus({ error: error.message, success: "" });
    } finally {
      setBusy(false);
    }
  }

  async function changeAvatar(file) {
    if (!file) return;
    setAvatarBusy(true);
    setStatus({ error: "", success: "" });
    try {
      const body = new FormData();
      body.append("avatar", file);
      const result = await apiUpload("/profiles/me/avatar", body);
      await refreshProfile();
      setStatus({ error: "", success: result.warning || "Profile photo updated." });
    } catch (error) {
      setStatus({ error: error.message, success: "" });
    } finally {
      setAvatarBusy(false);
    }
  }

  async function removeAvatar() {
    setAvatarBusy(true);
    setStatus({ error: "", success: "" });
    try {
      const result = await api("/profiles/me/avatar", { method: "DELETE" });
      await refreshProfile();
      setStatus({ error: "", success: result.warning || "Profile photo removed." });
    } catch (error) {
      setStatus({ error: error.message, success: "" });
    } finally {
      setAvatarBusy(false);
    }
  }

  return (
    <section className="card profile-edit-card" aria-labelledby="edit-profile-heading">
      <div className="profile-edit-avatar-wrap">
        <Avatar profile={profile} size="small" />
        <div><strong>{profile.username}</strong><p>JPG, PNG or WEBP · Up to 5 MB</p></div>
        <label className="btn-secondary avatar-upload-button">
          <Camera size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>{avatarBusy ? "Updating…" : "Change photo"}</span>
          <input className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose a profile photo" disabled={avatarBusy} onChange={(event) => { void changeAvatar(event.target.files?.[0]); event.target.value = ""; }} />
        </label>
        {profile.avatar_url && <button type="button" className="btn-ghost" disabled={avatarBusy} onClick={removeAvatar}>Remove</button>}
      </div>
      <h2 id="edit-profile-heading">Edit profile</h2>
      <form onSubmit={save} aria-label="Edit profile">
        <label className="field" htmlFor="profile-username"><span>Username</span><input id="profile-username" autoComplete="username" value={form.username} onChange={set("username")} minLength={3} maxLength={30} required /></label>
        <label className="field" htmlFor="profile-full-name"><span>Full name</span><input id="profile-full-name" autoComplete="name" value={form.full_name} onChange={set("full_name")} maxLength={100} /></label>
        <label className="field" htmlFor="profile-bio"><span>Bio</span><textarea id="profile-bio" value={form.bio} onChange={set("bio")} maxLength={500} rows={4} /><small className="character-hint">{form.bio.length}/500 characters</small></label>
        {status.error && <p className="error" role="alert">{status.error}</p>}
        {status.success && <p className="success" role="status">{status.success}</p>}
        <div className="profile-edit-actions"><button className="btn" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button><button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>Cancel</button></div>
      </form>
    </section>
  );
}

export default function Profile() {
  const { profile, refreshProfile, loading } = useAuth();
  const [editing, setEditing] = useState(false);
  const [routesState, setRoutesState] = useState({ username: null, routes: [], loading: true, error: "" });

  useEffect(() => {
    if (!profile?.username) return undefined;
    let cancelled = false;
    const username = profile.username;
    Promise.resolve()
      .then(() => {
        if (!cancelled) setRoutesState({ username, routes: [], loading: true, error: "" });
        return api(`/profiles/${encodeURIComponent(username)}/routes`);
      })
      .then((items) => { if (!cancelled) setRoutesState({ username, routes: items, loading: false, error: "" }); })
      .catch((error) => { if (!cancelled) setRoutesState({ username, routes: [], loading: false, error: error.message }); });
    return () => { cancelled = true; };
  }, [profile?.username]);

  if (loading) return <div className="page"><LoadingState>Loading profile…</LoadingState></div>;
  if (!profile) return <div className="page"><p className="error" role="alert">Your profile could not be loaded. Please sign in again.</p></div>;
  const cancelEdit = () => setEditing(false);

  return (
    <div className="page self-profile-page">
      <PageHeader title="My profile" subtitle="Your public commuter profile." />
      <section className="card self-profile-summary">
        <Avatar profile={profile} />
        <div className="self-profile-copy"><h2>{profile.username}</h2>{profile.full_name && <p className="profile-full-name">{profile.full_name}</p>}{profile.bio && <p className="profile-bio">{profile.bio}</p>}</div>
        <div className="self-profile-actions"><Link className="btn-secondary" to={`/u/${encodeURIComponent(profile.username)}`}>View public profile</Link><button type="button" className="btn" onClick={() => setEditing((current) => !current)}>{editing ? "Close editor" : "Edit profile"}</button></div>
      </section>
      {editing && <ProfileEditor profile={profile} refreshProfile={refreshProfile} onCancel={cancelEdit} />}
      <section className="profile-routes" aria-labelledby="my-routes-heading">
        <h2 id="my-routes-heading">Routes I contributed</h2>
        {(routesState.username !== profile.username || routesState.loading) && <LoadingState>Loading your routes…</LoadingState>}
        {routesState.username === profile.username && routesState.error && <p className="error" role="alert">{routesState.error}</p>}
        {routesState.username === profile.username && !routesState.loading && !routesState.error && routesState.routes.length === 0 && <EmptyState>You have not posted any routes yet.</EmptyState>}
        {routesState.username === profile.username && !routesState.loading && !routesState.error && <div className="route-card-list">{routesState.routes.map((route) => <RouteCard key={route.id} route={route} />)}</div>}
      </section>
    </div>
  );
}
