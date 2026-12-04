import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import RouteCard from "../components/RouteCard";
import UserCard from "../components/UserCard";
import { EmptyState, LoadingState } from "../components/StatusMessage";

const CLOSED_CONNECTIONS = {
  username: null,
  type: null,
  users: null,
  loading: false,
  error: "",
};

export default function UserProfile() {
  const { username } = useParams();
  const { profile: me, loading: authLoading } = useAuth();
  const myId = me?.id;
  const [version, setVersion] = useState(0);
  const [data, setData] = useState(null);
  const [routes, setRoutes] = useState([]);
  const [following, setFollowing] = useState(false);
  const [error, setError] = useState("");
  const [followingNames, setFollowingNames] = useState({ userId: null, usernames: [] });
  const [connectionList, setConnectionList] = useState(CLOSED_CONNECTIONS);

  useEffect(() => {
    if (authLoading || !me) return undefined;
    let cancelled = false;
    const encodedUsername = encodeURIComponent(username);
    Promise.all([
      api(`/profiles/${encodedUsername}`),
      api(`/profiles/${encodedUsername}/routes`),
      myId ? api(`/profiles/${encodedUsername}/follow-status`) : Promise.resolve({ following: false }),
      myId ? api("/me/following") : Promise.resolve([]),
    ])
      .then(([profileData, routeData, followData, followedUsers]) => {
        if (cancelled) return;
        setData(profileData);
        setRoutes(routeData);
        setFollowing(followData.following);
        setFollowingNames({ userId: myId, usernames: followedUsers });
        setError("");
      })
      .catch((requestError) => { if (!cancelled) setError(requestError.message); });
    return () => { cancelled = true; };
  }, [username, myId, version, authLoading, me]);

  useEffect(() => {
    if (!connectionList.type) return undefined;
    function closeOnEscape(event) {
      if (event.key === "Escape") setConnectionList(CLOSED_CONNECTIONS);
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [connectionList.type]);

  async function toggle() {
    try {
      await api(`/profiles/${encodeURIComponent(username)}/follow`, {
        method: following ? "DELETE" : "POST",
      });
      setVersion((current) => current + 1);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function showConnections(type) {
    if (connectionList.username === username && connectionList.type === type) {
      setConnectionList(CLOSED_CONNECTIONS);
      return;
    }
    const requestedUsername = username;
    setConnectionList({ username: requestedUsername, type, users: null, loading: true, error: "" });
    try {
      const users = await api(`/profiles/${encodeURIComponent(requestedUsername)}/${type}`);
      setConnectionList((current) => current.username === requestedUsername && current.type === type
        ? { ...current, users, loading: false }
        : current);
    } catch (requestError) {
      setConnectionList((current) => current.username === requestedUsername && current.type === type
        ? { ...current, loading: false, error: requestError.message }
        : current);
    }
  }

  function updateFollowing(usernameToUpdate, isFollowing) {
    setFollowingNames((current) => {
      if (current.userId !== myId) return current;
      const usernames = new Set(current.usernames);
      if (isFollowing) usernames.add(usernameToUpdate);
      else usernames.delete(usernameToUpdate);
      return { userId: myId, usernames: [...usernames] };
    });
  }

  if (authLoading) return <div className="page"><LoadingState>Loading account...</LoadingState></div>;
  if (!me) {
    const target = `/u/${encodeURIComponent(username)}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(target)}`} replace />;
  }
  if (error && !data) return <div className="page"><p className="error" role="alert">{error}</p></div>;
  if (!data) return <div className="page"><LoadingState>Loading commuter profile...</LoadingState></div>;

  const isMe = Boolean(myId && data.id === myId);
  const followingReady = !myId || followingNames.userId === myId;
  const displayName = data.full_name || data.username;

  return (
    <div className="page user-profile-page">
      <header className="profile-header">
        {data.avatar_url ? (
          <img className="profile-avatar" src={data.avatar_url} alt={`${displayName}'s avatar`} />
        ) : (
          <span className="profile-avatar profile-avatar-fallback" aria-hidden="true">{displayName.slice(0, 1).toUpperCase()}</span>
        )}
        <div className="profile-heading-copy">
          <h1>{data.username}</h1>
          {data.full_name && <p className="profile-full-name">{data.full_name}</p>}
          {data.bio && <p className="profile-bio">{data.bio}</p>}
        </div>
        <div className="profile-heading-action">
          {isMe ? (
            <Link className="btn-secondary profile-follow-button" to="/profile">Edit profile</Link>
          ) : myId ? (
            <button type="button" className={`profile-follow-button${following ? " secondary" : ""}`} aria-label={`${following ? "Unfollow" : "Follow"} ${data.username}`} onClick={toggle}>
              {following ? "Unfollow" : "Follow"}
            </button>
          ) : (
            <Link className="btn profile-follow-button" to="/login">Log in to follow</Link>
          )}
        </div>
      </header>

      {error && <p className="error" role="alert">{error}</p>}

      <div className="profile-stats" aria-label={`${data.username}'s statistics`}>
        <button type="button" onClick={() => showConnections("followers")}>
          <strong>{data.followers ?? 0}</strong><span>Followers</span>
        </button>
        <button type="button" onClick={() => showConnections("following")}>
          <strong>{data.following ?? 0}</strong><span>Following</span>
        </button>
        <div><strong>{routes.length}</strong><span>Routes</span></div>
      </div>

      <section className="profile-routes">
        <h2>Routes by {data.username}</h2>
        {routes.length === 0 && <EmptyState>No routes posted yet.</EmptyState>}
        <div className="route-card-list">
          {routes.map((route) => <RouteCard key={route.id} route={route} />)}
        </div>
      </section>

      {connectionList.username === username && connectionList.type && (
        <div className="connections-overlay" onClick={() => setConnectionList(CLOSED_CONNECTIONS)}>
          <section
            className="connections-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="connections-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="connections-heading">
              <h2 id="connections-title">{connectionList.type === "followers" ? "Followers" : "Following"}</h2>
              <button type="button" className="connections-close" aria-label="Close list" onClick={() => setConnectionList(CLOSED_CONNECTIONS)}>
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </header>
            {connectionList.loading && <LoadingState>Loading commuters...</LoadingState>}
            {connectionList.error && <p className="error" role="alert">{connectionList.error}</p>}
            {connectionList.users?.length === 0 && <EmptyState>No commuters found.</EmptyState>}
            <div className="user-card-list">
              {connectionList.users?.map((user) => (
                <UserCard
                  key={user.username}
                  user={user}
                  following={followingNames.usernames.includes(user.username)}
                  followingReady={followingReady}
                  onFollowChange={updateFollowing}
                />
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
