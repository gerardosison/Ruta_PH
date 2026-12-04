import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Camera } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api, apiUpload } from "../lib/api";
import Avatar from "../components/Avatar";
import { LoadingState, EmptyState } from "../components/StatusMessage";
import PageHeader from "../components/PageHeader";
import RouteCard from "../components/RouteCard";

const MAX_SOURCE_AVATAR_SIZE = 20 * 1024 * 1024;
const MAX_AVATAR_SIZE = 2 * 1024 * 1024;
const AVATAR_TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

async function resizeAvatarImage(file) {
  if (!AVATAR_TYPES.has(file.type)) {
    throw new Error("Choose a JPG, PNG or WEBP image.");
  }
  if (file.size === 0 || file.size > MAX_SOURCE_AVATAR_SIZE) {
    throw new Error("Choose an image larger than 0 bytes and no larger than 20 MB.");
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This file is not a readable image.");
  }

  try {
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare this image.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, file.type, file.type === "image/png" ? undefined : 0.88);
    });
    if (!blob) throw new Error("Your browser could not prepare this image.");
    if (!AVATAR_TYPES.has(blob.type)) {
      throw new Error("Your browser could not encode this image as JPG, PNG or WEBP.");
    }
    if (blob.size > MAX_AVATAR_SIZE) {
      throw new Error("The resized image is still over 2 MB. Try a different image.");
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "avatar";
    return new File([blob], `${baseName}.${AVATAR_TYPES.get(blob.type)}`, {
      type: blob.type,
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
}

function ProfileEditor({ profile, refreshProfile, onCancel }) {
  const [form, setForm] = useState({ username: profile.username || "", full_name: profile.full_name || "", bio: profile.bio || "" });
  const [busy, setBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [status, setStatus] = useState({ error: "", success: "" });
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  useEffect(() => {
    if (!previewUrl) return undefined;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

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
      const resizedFile = await resizeAvatarImage(file);
      setPreviewUrl(URL.createObjectURL(resizedFile));
      const body = new FormData();
      body.append("avatar", resizedFile);
      const result = await apiUpload("/profiles/me/avatar", body);
      await refreshProfile();
      setPreviewUrl(null);
      setStatus({ error: "", success: result.warning || "Profile photo updated." });
    } catch (error) {
      setPreviewUrl(null);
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
      setPreviewUrl(null);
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
        <Avatar
          src={previewUrl || profile.avatar_url}
          name={profile.username}
          alt={`${profile.username}'s profile photo`}
          className="self-profile-avatar small"
          fallbackClassName="self-profile-avatar small self-profile-avatar-fallback"
        />
        <div><strong>{profile.username}</strong><p>JPG, PNG or WEBP · Resized to 512 px · Up to 2 MB after resizing</p></div>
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
        <Avatar
          src={profile.avatar_url}
          name={profile.username}
          alt={`${profile.username}'s profile photo`}
          className="self-profile-avatar"
          fallbackClassName="self-profile-avatar self-profile-avatar-fallback"
        />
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
