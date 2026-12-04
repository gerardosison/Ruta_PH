import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import Avatar from "./Avatar";

export default function UserCard({
  user,
  following = false,
  followingReady = true,
  onFollowChange,
}) {
  const { profile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isMe = profile?.username === user.username;
  const displayName = user.full_name || user.username;

  async function toggleFollow() {
    const nextFollowing = !following;
    setBusy(true);
    setError("");
    try {
      await api(`/profiles/${encodeURIComponent(user.username)}/follow`, {
        method: following ? "DELETE" : "POST",
      });
      onFollowChange(user.username, nextFollowing, user, following);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="card user-card">
      <Link className="user-card-link" to={`/u/${encodeURIComponent(user.username)}`}>
        <Avatar
          src={user.avatar_url}
          name={displayName}
          alt={`${displayName}'s avatar`}
          className="user-avatar"
          fallbackClassName="user-avatar user-avatar-fallback"
        />
        <span className="user-card-details">
          <strong>{user.username}</strong>
          {user.full_name && <span className="user-card-full-name">{user.full_name}</span>}
          {user.bio && <span className="user-card-bio">{user.bio}</span>}
          {user.followers != null && <small>{user.followers} followers</small>}
        </span>
      </Link>
      {profile && !isMe && (
        <button
          type="button"
          className={`follow-button${following ? " secondary" : ""}`}
          disabled={busy || !followingReady}
          onClick={toggleFollow}
        >
          {busy ? "Saving..." : !followingReady ? "Loading..." : following ? "Unfollow" : "Follow"}
        </button>
      )}
      {error && <p className="error user-card-error" role="alert">{error}</p>}
    </article>
  );
}
