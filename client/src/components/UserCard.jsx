import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";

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
      onFollowChange(user.username, nextFollowing);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="card user-card">
      <Link className="user-card-link" to={`/u/${encodeURIComponent(user.username)}`}>
        {user.avatar_url ? (
          <img className="user-avatar" src={user.avatar_url} alt={`${displayName}'s avatar`} />
        ) : (
          <span className="user-avatar user-avatar-fallback" aria-hidden="true">
            {displayName.charAt(0).toUpperCase()}
          </span>
        )}
        <span className="user-card-details">
          <strong>{user.username}</strong>
          {user.full_name && <span>{user.full_name}</span>}
          {user.bio && <span className="user-card-bio">{user.bio}</span>}
          {(user.followers != null || user.routes != null) && (
            <small>
              {user.followers ?? 0} followers · {user.routes ?? 0} routes
            </small>
          )}
        </span>
      </Link>
      {profile && !isMe && (
        <button
          type="button"
          className="secondary"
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
