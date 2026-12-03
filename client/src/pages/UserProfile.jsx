import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import RouteCard from "../components/RouteCard";
import UserCard from "../components/UserCard";
import { EmptyState, LoadingState } from "../components/StatusMessage";

export default function UserProfile() {
  const { username } = useParams();
  const { profile: me } = useAuth();
  const myId = me?.id;

  const [version, setVersion] = useState(0);
  const [data, setData] = useState(null);
  const [routes, setRoutes] = useState([]);
  const [following, setFollowing] = useState(false);
  const [error, setError] = useState("");
  const [followingNames, setFollowingNames] = useState({
    userId: null,
    usernames: [],
  });
  const [connectionList, setConnectionList] = useState({
    username: null,
    type: null,
    users: null,
    loading: false,
    error: "",
  });

  useEffect(() => {
    let cancelled = false;
    const u = encodeURIComponent(username);
    Promise.all([
      api(`/profiles/${u}`),
      api(`/profiles/${u}/routes`),
      myId ? api(`/profiles/${u}/follow-status`) : Promise.resolve({ following: false }),
      myId ? api("/me/following") : Promise.resolve([]),
    ])
      .then(([p, r, f, followedUsers]) => {
        if (cancelled) return;
        setData(p);
        setRoutes(r);
        setFollowing(f.following);
        setFollowingNames({ userId: myId, usernames: followedUsers });
        setError("");
      })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [username, myId, version]);

  async function toggle() {
    try {
      await api(`/profiles/${encodeURIComponent(username)}/follow`, {
        method: following ? "DELETE" : "POST",
      });
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e.message);
    }
  }

  async function showConnections(type) {
    if (connectionList.username === username && connectionList.type === type) {
      setConnectionList({
        username: null,
        type: null,
        users: null,
        loading: false,
        error: "",
      });
      return;
    }

    const requestedUsername = username;
    setConnectionList({
      username: requestedUsername,
      type,
      users: null,
      loading: true,
      error: "",
    });
    try {
      const users = await api(
        `/profiles/${encodeURIComponent(requestedUsername)}/${type}`
      );
      setConnectionList((current) =>
        current.username === requestedUsername && current.type === type
          ? { ...current, users, loading: false }
          : current
      );
    } catch (err) {
      setConnectionList((current) =>
        current.username === requestedUsername && current.type === type
          ? { ...current, loading: false, error: err.message }
          : current
      );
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

  if (error && !data) return <div className="page"><p className="error" role="alert">{error}</p></div>;
  if (!data) return <div className="page"><LoadingState>Loading commuter profile...</LoadingState></div>;

  const isMe = myId && data.id === myId;
  const followingReady = !myId || followingNames.userId === myId;

  return (
    <div className="page">
      <h2>{data.username}</h2>
      {data.full_name && <p>{data.full_name}</p>}
      {data.bio && <p>{data.bio}</p>}
      <p>
        <button
          type="button"
          className="text-button"
          onClick={() => showConnections("followers")}
        >
          {data.followers} follower{data.followers === 1 ? "" : "s"}
        </button>
        {" · "}
        <button
          type="button"
          className="text-button"
          onClick={() => showConnections("following")}
        >
          {data.following} following
        </button>
        {" · "}
        <b>{routes.length}</b> route{routes.length === 1 ? "" : "s"}
      </p>

      {connectionList.username === username && connectionList.type && (
        <section>
          <h3>{connectionList.type === "followers" ? "Followers" : "Following"}</h3>
          {connectionList.loading && <LoadingState>Loading commuters...</LoadingState>}
          {connectionList.error && <p className="error" role="alert">{connectionList.error}</p>}
          {connectionList.users?.length === 0 && <EmptyState>No commuters found.</EmptyState>}
          {connectionList.users?.map((user) => (
            <UserCard
              key={user.username}
              user={user}
              following={followingNames.usernames.includes(user.username)}
              followingReady={followingReady}
              onFollowChange={updateFollowing}
            />
          ))}
        </section>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      {isMe && <Link className="btn" to="/profile">Edit my profile</Link>}
      {!isMe && myId && (
        <button
          type="button"
          aria-label={`${following ? "Unfollow" : "Follow"} ${data.username}`}
          onClick={toggle}
        >
          {following ? "Unfollow" : "Follow"}
        </button>
      )}
      {!myId && <p><Link to="/login">Log in</Link> to follow this commuter.</p>}

      <h3>Routes by {data.username}</h3>
      {routes.length === 0 && <EmptyState>No routes posted yet.</EmptyState>}
      {routes.map((r) => <RouteCard key={r.id} route={r} />)}
    </div>
  );
}